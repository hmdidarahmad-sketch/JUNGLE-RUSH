// World: jungle environment, lighting, fog, endless ground segment recycling.
//
// Visual upgrade notes (procedural-realism pass): every surface now carries a
// canvas-generated color + normal(+roughness) map instead of a flat color
// (see textures.js), canopy foliage is built from alpha-cutout leaf-card
// billboards merged into a single draw call per tree instead of solid
// icosahedra, ferns/grass use the same billboard-card technique, and a
// handful of purely-decorative touches (streams, wooden bridges, fallen-leaf
// decals, sunbeam shafts, wind sway) were added for the "cinematic" brief.
// None of this changes path width, lane positions, obstacle/coin placement,
// or collision — all gameplay-relevant geometry (PATH_WIDTH, LANE_X,
// SEGMENT_LENGTH) is untouched and imported exactly as before.
import * as THREE from 'three';
import {
  LANE_X, SEGMENT_LENGTH, VISIBLE_SEGMENTS, GROUND_WIDTH, PATH_WIDTH,
  FOG_COLOR, SKY_TOP, SKY_BOTTOM
} from './config.js';
import {
  buildBarkTextureSet, buildLeafCardTexture, buildGrassBladeTexture,
  buildRockTextureSet, buildWoodTextureSet, buildWaterNormalTexture,
  buildSoftGlowTexture, periodicNoiseHeight, heightFieldToNormalCanvas,
  heightFieldToGrayCanvas, toTexture,
} from './textures.js';
import { getQuality } from './quality.js';

// Merges several same-attribute indexed BufferGeometries (position/normal/uv)
// into one, so a tree's whole leaf canopy is a single draw call instead of
// one per card. Written locally (rather than importing three/addons'
// BufferGeometryUtils) so its behavior doesn't depend on guessing that
// addon's exact export name/signature for this three.js build.
function mergeSimpleGeometries(geometries) {
  let posLen = 0, idxLen = 0;
  for (const g of geometries) {
    posLen += g.attributes.position.count * 3;
    idxLen += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(posLen);
  const normals = new Float32Array(posLen);
  const uvs = new Float32Array((posLen / 3) * 2);
  const indices = new Uint32Array(idxLen);

  let posOffset = 0, uvOffset = 0, idxOffset = 0, vertOffset = 0;
  for (const g of geometries) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal ? g.attributes.normal.array : null;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    positions.set(p, posOffset);
    if (n) normals.set(n, posOffset);
    if (uv) uvs.set(uv, uvOffset);
    const vertCount = g.attributes.position.count;
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) indices[idxOffset + i] = g.index.array[i] + vertOffset;
      idxOffset += g.index.count;
    } else {
      for (let i = 0; i < vertCount; i++) indices[idxOffset + i] = i + vertOffset;
      idxOffset += vertCount;
    }
    posOffset += p.length;
    uvOffset += uv ? uv.length : vertCount * 2;
    vertOffset += vertCount;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

let groundTexture, groundNormal, groundRoughness;
let trunkMaterials, leafMaterials, rockMaterial, grassMaterial, vineMaterial;
let plankMaterial, plankDarkMaterial, waterNormalTex, glowTexture;
let leafGeoTemplates = []; // a few pre-built leaf-card geometry layouts, reused via merge

// ---------- Real-photo foliage (user-provided Poly Haven-style shrub /
// dandelion / weed texture packs). Only the .blend mesh in those packs is
// unusable here (Three.js cannot load .blend and this sandbox has no
// Blender/converter available — see README "Asset Inventory"), but each
// pack's diffuse+alpha photo was cut into individual leaf/flower sprites
// (scripted crop from the supplied 4K sheets, downscaled — see
// assets/foliage/) and is used exactly like the existing procedural
// leaf-card billboards: a flat alpha-cutout plane. This is purely additive —
// it never replaces makeTree/makeFern/makeRockCluster, it only adds a few
// more billboard varieties alongside them, and a missing/failed texture file
// just leaves that one card blank (TextureLoader fails async, never throws),
// so it can never crash the game or block any other asset from loading. ----------
const REAL_FOLIAGE_SPRITES = [
  { file: 'shrub_leaf_2.png', aspect: 0.3359, kind: 'leaf' },
  { file: 'shrub_leaf_3.png', aspect: 0.4516, kind: 'leaf' },
  { file: 'shrub_leaf_4.png', aspect: 0.4516, kind: 'leaf' },
  { file: 'shrub_leaf_5.png', aspect: 0.2719, kind: 'leaf' },
  { file: 'shrub_leaf_6.png', aspect: 0.4203, kind: 'leaf' },
  { file: 'dandelion_leaf_2.png', aspect: 0.8953, kind: 'flower' },
  { file: 'dandelion_leaf_3.png', aspect: 0.8187, kind: 'flower' },
  { file: 'dandelion_leaf_6.png', aspect: 0.6094, kind: 'flower' },
  { file: 'weed_leaf_2.png', aspect: 2.7706, kind: 'lowleaf' },
];
let realFoliageMaterials = null; // lazily built, one MeshStandardMaterial per sprite (shares its own baked-alpha texture)

function initRealFoliage() {
  if (realFoliageMaterials) return realFoliageMaterials;
  const loader = new THREE.TextureLoader();
  realFoliageMaterials = REAL_FOLIAGE_SPRITES.map((sprite) => {
    const map = loader.load(
      `./assets/foliage/${sprite.file}`,
      undefined,
      undefined,
      () => console.warn(`[world] real foliage texture missing/failed to load, that card renders blank: assets/foliage/${sprite.file}`)
    );
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return new THREE.MeshStandardMaterial({
      map, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.92,
    });
  });
  return realFoliageMaterials;
}

// ---------- Procedural ground texture (color unchanged from original look,
// now paired with a derived normal/roughness map for real surface shading) ----------

function buildGroundTexture() {
  // Canvas width is scaled up from the original 512 because GROUND_WIDTH grew
  // (16 -> 40, for the denser backdrop forest below) — keeping the canvas at
  // 512 would have stretched the same pixel detail across a much wider strip
  // and made the actual dirt path look blurrier than before despite the path
  // itself (PATH_WIDTH) being unchanged.
  const w = 896, h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grassGrad = ctx.createLinearGradient(0, 0, 0, h);
  grassGrad.addColorStop(0, '#6fbb3f');
  grassGrad.addColorStop(1, '#5aa236');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 15750; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = Math.random();
    ctx.fillStyle = shade > 0.5
      ? `rgba(130,210,90,${0.08 + Math.random() * 0.2})`
      : `rgba(40,90,30,${0.08 + Math.random() * 0.2})`;
    const s = 1.5 + Math.random() * 3.5;
    ctx.fillRect(x, y, s, s);
  }

  const pathFrac = PATH_WIDTH / GROUND_WIDTH;
  const pathPxWidth = w * pathFrac;
  const pathLeft = (w - pathPxWidth) / 2;

  ctx.save();
  ctx.beginPath();
  const steps = 40;
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * h;
    const wobble = Math.sin(t * Math.PI * 7.3) * 10 + Math.sin(t * Math.PI * 2.1) * 14;
    leftPts.push([pathLeft + wobble, y]);
    rightPts.push([pathLeft + pathPxWidth + wobble, y]);
  }
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  leftPts.forEach(p => ctx.lineTo(p[0], p[1]));
  for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  ctx.closePath();
  ctx.clip();

  const dirtGrad = ctx.createLinearGradient(pathLeft, 0, pathLeft + pathPxWidth, 0);
  dirtGrad.addColorStop(0, '#8a6134');
  dirtGrad.addColorStop(0.5, '#a9794a');
  dirtGrad.addColorStop(1, '#876035');
  ctx.fillStyle = dirtGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 3850; i++) {
    const x = pathLeft + Math.random() * pathPxWidth;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(60,38,18,${0.15 + Math.random() * 0.2})`
      : `rgba(170,140,100,${0.12 + Math.random() * 0.2})`;
    const s = 2 + Math.random() * 4;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(55,35,18,0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pathLeft + pathPxWidth * 0.3, 0);
  ctx.lineTo(pathLeft + pathPxWidth * 0.3, h);
  ctx.moveTo(pathLeft + pathPxWidth * 0.7, 0);
  ctx.lineTo(pathLeft + pathPxWidth * 0.7, h);
  ctx.stroke();

  // a few puddle/wet-sheen patches — these get a glossier roughness-map value
  // below so they actually catch a highlight instead of just being painted on
  const puddles = [];
  for (let i = 0; i < 9; i++) {
    const px = pathLeft + Math.random() * pathPxWidth;
    const py = Math.random() * h;
    const pr = 14 + Math.random() * 30;
    puddles.push([px, py, pr]);
    const pg = ctx.createRadialGradient(px, py, 0, px, py, pr);
    pg.addColorStop(0, 'rgba(70,55,35,0.55)');
    pg.addColorStop(1, 'rgba(70,55,35,0)');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }

  // "broken trail" detail: dry branching crack lines in the hard-packed dirt,
  // plus a few exposed tree-root ridges crossing the path — this is what
  // turns a flat clean dirt strip into a worn, damaged jungle trail
  ctx.strokeStyle = 'rgba(40,24,10,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    let x = pathLeft + Math.random() * pathPxWidth;
    let y = Math.random() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const branches = 3 + Math.floor(Math.random() * 3);
    for (let b = 0; b < branches; b++) {
      x += (Math.random() - 0.5) * 36;
      y += (Math.random() - 0.5) * 36;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const ry = Math.random() * h;
    const rootGrad = ctx.createLinearGradient(pathLeft, ry, pathLeft + pathPxWidth, ry);
    rootGrad.addColorStop(0, 'rgba(90,62,32,0)');
    rootGrad.addColorStop(0.5, 'rgba(120,88,52,0.55)');
    rootGrad.addColorStop(1, 'rgba(90,62,32,0)');
    ctx.strokeStyle = rootGrad;
    ctx.lineWidth = 5 + Math.random() * 4;
    ctx.beginPath();
    ctx.moveTo(pathLeft - 4, ry);
    const midX = pathLeft + pathPxWidth * (0.3 + Math.random() * 0.4);
    const midY = ry + (Math.random() - 0.5) * 30;
    ctx.quadraticCurveTo(midX, midY, pathLeft + pathPxWidth + 4, ry + (Math.random() - 0.5) * 20);
    ctx.stroke();
  }

  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.filter = 'blur(6px)';
  ctx.strokeStyle = '#2d4a1c';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  leftPts.forEach(p => ctx.lineTo(p[0], p[1]));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rightPts[0][0], rightPts[0][1]);
  rightPts.forEach(p => ctx.lineTo(p[0], p[1]));
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  // roughness map: puddle spots glossy (low roughness), everything else matte
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w; rCanvas.height = h;
  const rctx = rCanvas.getContext('2d');
  rctx.fillStyle = '#e6e6e6';
  rctx.fillRect(0, 0, w, h);
  for (const [px, py, pr] of puddles) {
    const pg = rctx.createRadialGradient(px, py, 0, px, py, pr);
    pg.addColorStop(0, '#303030');
    pg.addColorStop(1, '#e6e6e6');
    rctx.fillStyle = pg;
    rctx.beginPath(); rctx.ellipse(px, py, pr, pr * 0.55, 0, 0, Math.PI * 2); rctx.fill();
  }
  const roughTex = new THREE.CanvasTexture(rCanvas);
  roughTex.needsUpdate = true;

  const heightData = periodicNoiseHeight(128, 256, 42, 5);
  const normalTex = toTexture(heightFieldToNormalCanvas(heightData, 128, 256, 1.6), { srgb: false, repeat: [1, 1] });

  return { map: tex, roughnessMap: roughTex, normalMap: normalTex };
}

// ---------- Shared materials / texture atlas (built once) ----------

function initMaterials() {
  const g = buildGroundTexture();
  groundTexture = g.map; groundNormal = g.normalMap; groundRoughness = g.roughnessMap;

  trunkMaterials = [0, 1].map(i => {
    const set = buildBarkTextureSet(i + 1, i === 0 ? [96, 66, 40] : [70, 48, 28]);
    return new THREE.MeshStandardMaterial({
      map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
      roughness: 1, normalScale: new THREE.Vector2(1, 1),
    });
  });

  leafMaterials = [112, 96, 128, 84].map((hue, i) => {
    const tex = buildLeafCardTexture(i * 17 + 3, hue);
    return new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85,
      transparent: false,
    });
  });

  const rockSet = buildRockTextureSet(5);
  rockMaterial = new THREE.MeshStandardMaterial({
    map: rockSet.map, normalMap: rockSet.normalMap, roughnessMap: rockSet.roughnessMap, roughness: 1,
  });

  grassMaterial = new THREE.MeshStandardMaterial({
    map: buildGrassBladeTexture(9), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8,
  });

  vineMaterial = new THREE.MeshStandardMaterial({ color: 0x4a6b2a, roughness: 0.9 });

  const plank = buildWoodTextureSet(21, true);
  plankMaterial = new THREE.MeshStandardMaterial({ map: plank.map, normalMap: plank.normalMap, roughness: 0.85 });
  const plankDark = buildWoodTextureSet(22, false);
  plankDarkMaterial = new THREE.MeshStandardMaterial({ map: plankDark.map, normalMap: plankDark.normalMap, roughness: 0.9 });

  waterNormalTex = buildWaterNormalTexture(31);
  glowTexture = buildSoftGlowTexture();

  // a few reusable leaf-card single-plane geometries (varied sizes) that get
  // rotated/merged per tree so every tree is still unique despite sharing
  // one draw call's worth of geometry data
  leafGeoTemplates = [0.9, 1.1, 1.35, 0.75].map(s => new THREE.PlaneGeometry(1.5 * s, 1.5 * s));
}

// ---------- Decoration builders ----------

function makeTree(rng, quality) {
  const group = new THREE.Group();
  const trunkHeight = 3.2 + rng() * 2.4;
  const lean = (rng() - 0.5) * 0.25;

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, trunkHeight, 7);
  const trunk = new THREE.Mesh(trunkGeo, trunkMaterials[rng() > 0.5 ? 0 : 1]);
  trunk.position.y = trunkHeight / 2;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // canopy: merge several leaf-card billboards (crossed/fanned around a
  // point) into one BufferGeometry so a dense-looking canopy costs one draw
  // call instead of one per cluster
  const cardCount = Math.max(2, quality.leafCardsPerCanopy);
  const topY = trunkHeight + Math.sin(lean) * 0.4;
  const matIndex = Math.floor(rng() * leafMaterials.length);
  const parts = [];
  const clusterCenters = 2 + Math.floor(rng() * 2);
  for (let c = 0; c < clusterCenters; c++) {
    const angle0 = rng() * Math.PI * 2;
    const dist = rng() * 0.9;
    const cx = Math.cos(angle0) * dist + lean * 1.5;
    const cz = Math.sin(angle0) * dist;
    const cy = topY - 0.3 + rng() * 1.5;
    const scale = 1.0 + rng() * 0.6;
    for (let i = 0; i < Math.ceil(cardCount / clusterCenters); i++) {
      const geo = leafGeoTemplates[Math.floor(rng() * leafGeoTemplates.length)].clone();
      const m = new THREE.Matrix4();
      const rotY = (i / cardCount) * Math.PI * 2 + rng() * 0.6;
      const rotX = (rng() - 0.5) * 0.6;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0));
      m.compose(
        new THREE.Vector3(cx + (rng() - 0.5) * 0.3, cy + (rng() - 0.5) * 0.5, cz + (rng() - 0.5) * 0.3),
        q,
        new THREE.Vector3(scale, scale, scale)
      );
      geo.applyMatrix4(m);
      parts.push(geo);
    }
  }
  const merged = mergeSimpleGeometries(parts);
  const canopy = new THREE.Mesh(merged, leafMaterials[matIndex]);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  group.add(canopy);
  group.userData.canopy = canopy;
  group.userData.swayPhase = rng() * Math.PI * 2;
  group.userData.swaySpeed = 0.5 + rng() * 0.4;

  if (rng() > 0.6) {
    const vineLen = 1.5 + rng() * 2;
    const vineGeo = new THREE.CylinderGeometry(0.03, 0.03, vineLen, 4);
    const vine = new THREE.Mesh(vineGeo, vineMaterial);
    vine.position.set((rng() - 0.5) * 1.2, topY - vineLen / 2 - 0.3, (rng() - 0.5) * 1.2);
    group.add(vine);
  }

  group.userData.radius = 0.9;
  group.userData.isTree = true;
  return group;
}

function makeRockCluster(rng, scale = 1, quality) {
  const group = new THREE.Group();
  const count = 1 + Math.floor(rng() * Math.max(1, quality.rockClusterMax - 1));
  for (let i = 0; i < count; i++) {
    const r = (0.5 + rng() * 0.8) * scale;
    const geo = new THREE.DodecahedronGeometry(r, 0);
    const mesh = new THREE.Mesh(geo, rockMaterial);
    mesh.position.set((rng() - 0.5) * 1.4 * scale, r * 0.45, (rng() - 0.5) * 1.0 * scale);
    mesh.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    mesh.scale.set(1, 0.65 + rng() * 0.3, 0.9 + rng() * 0.3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function makeFern(rng, quality) {
  const group = new THREE.Group();
  const bladeCount = Math.max(2, quality.fernBlades);
  for (let i = 0; i < bladeCount; i++) {
    const h = 0.6 + rng() * 0.6;
    const geo = new THREE.PlaneGeometry(0.4, h);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, grassMaterial);
    const angle = (i / bladeCount) * Math.PI * 2 + rng() * 0.4;
    mesh.position.set(Math.cos(angle) * 0.12, 0, Math.sin(angle) * 0.12);
    mesh.rotation.y = angle;
    mesh.rotation.x = (rng() - 0.5) * 0.3;
    mesh.castShadow = false;
    group.add(mesh);
  }
  group.userData.isFern = true;
  group.userData.swayPhase = rng() * Math.PI * 2;
  return group;
}

// a small upright cluster of real-photo shrub/dandelion/weed cards, built
// the same way as makeFern (billboards fanned around a center point) so it
// slots into the same sway animation and density scaling
function makeRealFoliageCluster(rng, quality) {
  const materials = initRealFoliage();
  const group = new THREE.Group();
  const spriteIdx = Math.floor(rng() * REAL_FOLIAGE_SPRITES.length);
  const sprite = REAL_FOLIAGE_SPRITES[spriteIdx];
  const mat = materials[spriteIdx];
  const cardCount = Math.max(1, Math.min(3, Math.round(quality.fernBlades / 2)));
  const h = sprite.kind === 'flower' ? 0.3 + rng() * 0.2 : 0.4 + rng() * 0.45;
  const w = h * sprite.aspect;
  for (let i = 0; i < cardCount; i++) {
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, mat);
    const angle = (i / cardCount) * Math.PI * 2 + rng() * 0.6;
    mesh.position.set(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
    mesh.rotation.y = angle;
    mesh.rotation.x = (rng() - 0.5) * 0.12;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.userData.isFern = true; // reuses the procedural ferns' gentle wind-sway handling
  group.userData.swayPhase = rng() * Math.PI * 2;
  return group;
}

// a flat alpha-cutout leaf decal scattered on the ground
function makeLeafDecal(rng) {
  const mat = leafMaterials[Math.floor(rng() * leafMaterials.length)];
  const geo = new THREE.PlaneGeometry(0.3 + rng() * 0.25, 0.3 + rng() * 0.25);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.y = rng() * Math.PI * 2;
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  return mesh;
}

// ground-lying decal cut from a real photographed leaf, laid flat — mixed in
// with the procedural leaf decals above for extra natural variety
function makeRealLeafDecal(rng) {
  const materials = initRealFoliage();
  const leafSprites = REAL_FOLIAGE_SPRITES
    .map((s, i) => ({ s, i }))
    .filter((e) => e.s.kind === 'leaf');
  const pick = leafSprites[Math.floor(rng() * leafSprites.length)];
  const h = 0.22 + rng() * 0.18;
  const w = h * pick.s.aspect;
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, materials[pick.i]);
  mesh.rotation.y = rng() * Math.PI * 2;
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  return mesh;
}

// occasional decorative stream + plank crossing, placed entirely in the side
// margin (never over the path) — purely cosmetic, no collision involved
function makeStreamFeature(rng, quality) {
  const group = new THREE.Group();
  const len = 5 + rng() * 3;
  const streamGeo = new THREE.PlaneGeometry(1.6, len, 1, 1);
  streamGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2f6f73, roughness: 0.18, metalness: 0.05,
    normalMap: waterNormalTex, transparent: true, opacity: 0.88,
  });
  const water = new THREE.Mesh(streamGeo, waterMat);
  water.position.y = -0.03;
  water.userData.isWater = true;
  group.add(water);

  // mossy bank stones along the edges
  for (let i = 0; i < 4; i++) {
    const r = 0.18 + rng() * 0.2;
    const bank = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMaterial);
    const side = i % 2 === 0 ? -1 : 1;
    bank.position.set(side * (0.85 + rng() * 0.2), r * 0.4, -len / 2 + rng() * len);
    bank.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    bank.receiveShadow = true; bank.castShadow = true;
    group.add(bank);
  }

  if (quality.waterEnabled && rng() > 0.2) {
    // small wooden footbridge across it
    const bridge = new THREE.Group();
    const deckGeo = new THREE.BoxGeometry(1.9, 0.08, 1.3);
    const deck = new THREE.Mesh(deckGeo, plankMaterial);
    deck.position.y = 0.22;
    deck.castShadow = true; deck.receiveShadow = true;
    bridge.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.06), plankDarkMaterial);
      rail.position.set(0, 0.5, side * 0.6);
      bridge.add(rail);
      for (let p = -1; p <= 1; p++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), plankDarkMaterial);
        post.position.set(p * 0.7, 0.36, side * 0.6);
        bridge.add(post);
      }
    }
    bridge.position.z = (rng() - 0.5) * len * 0.4;
    group.add(bridge);
  }

  group.userData.water = waterMat;
  group.userData.isStream = true;
  return group;
}

// soft additive light-shaft sprite, angled through canopy gaps
function makeSunbeam(rng) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture, color: 0xfff2c8, transparent: true, opacity: 0.12 + rng() * 0.08,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const h = 4 + rng() * 3;
  sprite.scale.set(h * 0.55, h, 1);
  sprite.position.y = h * 0.4;
  sprite.userData.isSunbeam = true;
  return sprite;
}

// ---------- Distant backdrop forest (InstancedMesh) ----------
// The near-zone decorations above (makeTree/makeRockCluster/makeFern) only
// cover the strip right next to the path; without something filling the rest
// of the now-much-wider ground apron out to the horizon, the jungle reads as
// a thin row of trees with empty space behind it. This adds a second, much
// cheaper layer: two InstancedMesh draw calls per segment (one for trunks,
// one for canopies — simple low-poly cylinder+cone, no textures, no
// per-instance geometry) covering the outer band all the way to the new
// ground edge. This is exactly the "Instancing for repeated trees" + "lighter
// distant-tree models" mobile-performance guidance from the brief: visual
// density at near-zero extra draw-call cost, and its instance count is
// capped per graphics-quality tier (see quality.js backdropTreeCount).
const MAX_BACKDROP_TREES = 26; // matches the 'high' quality preset; lower tiers just use fewer of the allocated instances
let backdropTrunkGeo = null, backdropCanopyGeo = null, backdropTrunkMat = null, backdropCanopyMat = null;
const BACKDROP_CANOPY_HUES = [0x3d7a3a, 0x356b35, 0x4a8a42, 0x316030];

function initBackdropForest() {
  if (backdropTrunkGeo) return;
  backdropTrunkGeo = new THREE.CylinderGeometry(0.09, 0.16, 2.6, 5);
  backdropTrunkGeo.translate(0, 1.3, 0);
  backdropCanopyGeo = new THREE.ConeGeometry(1.05, 3.1, 6);
  backdropCanopyGeo.translate(0, 2.6 + 3.1 * 0.42, 0);
  backdropTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 });
  backdropCanopyMat = new THREE.MeshStandardMaterial({ color: 0x3d7a3a, roughness: 0.95 });
}

function makeBackdropForest() {
  initBackdropForest();
  const trunks = new THREE.InstancedMesh(backdropTrunkGeo, backdropTrunkMat, MAX_BACKDROP_TREES);
  const canopies = new THREE.InstancedMesh(backdropCanopyGeo, backdropCanopyMat, MAX_BACKDROP_TREES);
  trunks.castShadow = false; trunks.receiveShadow = false;
  canopies.castShadow = false; canopies.receiveShadow = false;
  trunks.count = 0; canopies.count = 0; // populate() sets the real count each time
  return { trunks, canopies };
}

function updateBackdropForest(forest, rng, quality, sideMargin) {
  const n = Math.min(MAX_BACKDROP_TREES, quality.backdropTreeCount);
  const innerEdge = sideMargin * 0.55;
  const outerEdge = sideMargin * 0.99;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    const x = side * (innerEdge + rng() * (outerEdge - innerEdge));
    const z = -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH;
    const scale = 0.8 + rng() * 0.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2);
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(scale, scale, scale));
    forest.trunks.setMatrixAt(i, m);
    forest.canopies.setMatrixAt(i, m);
    col.setHex(BACKDROP_CANOPY_HUES[Math.floor(rng() * BACKDROP_CANOPY_HUES.length)]);
    forest.canopies.setColorAt(i, col);
  }
  forest.trunks.count = n;
  forest.canopies.count = n;
  forest.trunks.instanceMatrix.needsUpdate = true;
  forest.canopies.instanceMatrix.needsUpdate = true;
  if (forest.canopies.instanceColor) forest.canopies.instanceColor.needsUpdate = true;
}

// simple deterministic PRNG so segment decoration is stable per index
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Segment pool ----------

class Segment {
  constructor() {
    this.group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(GROUND_WIDTH, SEGMENT_LENGTH, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: groundTexture, normalMap: groundNormal, roughnessMap: groundRoughness,
      roughness: 1, metalness: 0,
    }));
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);
    this.decor = new THREE.Group();
    this.group.add(this.decor);
    this.backdrop = makeBackdropForest();
    this.group.add(this.backdrop.trunks, this.backdrop.canopies);
    this.swaying = []; // { obj, phase, speed, kind } refreshed each populate()
  }

  populate(index, quality) {
    while (this.decor.children.length) {
      const c = this.decor.children.pop();
      // geometries are always unique per decoration instance and must be
      // freed; materials are normally shared pool materials (never disposed
      // here) except water, which gets a fresh MeshStandardMaterial per
      // stream — flagged so only that one is cleaned up.
      c.traverse?.((o) => {
        o.geometry?.dispose?.();
        if (o.userData?.isWater) o.material?.dispose?.();
      });
    }
    this.swaying.length = 0;

    const rng = mulberry32(index * 97 + 13);
    const sideMargin = (GROUND_WIDTH - PATH_WIDTH) / 2;
    updateBackdropForest(this.backdrop, rng, quality, sideMargin);
    const density = quality.decorDensity ?? 1;
    const count = Math.round((12 + rng() * 8) * density);
    for (let i = 0; i < count; i++) {
      const side = rng() > 0.5 ? 1 : -1;
      const edgeX = (PATH_WIDTH / 2 + 0.6) + rng() * (sideMargin * 0.55 - 1.0);
      const x = side * edgeX;
      const z = -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH;
      const roll = rng();
      let deco;
      if (roll < 0.5) deco = makeTree(rng, quality);
      else if (roll < 0.72) deco = makeRockCluster(rng, 0.8 + rng() * 0.8, quality);
      else if (roll < 0.88) deco = makeFern(rng, quality);
      else deco = makeRealFoliageCluster(rng, quality);
      deco.position.set(x, 0, z);
      deco.rotation.y = rng() * Math.PI * 2;
      this.decor.add(deco);
      if (deco.userData.isTree) this.swaying.push({ obj: deco, phase: deco.userData.swayPhase, speed: deco.userData.swaySpeed, kind: 'tree' });
      if (deco.userData.isFern) this.swaying.push({ obj: deco, phase: deco.userData.swayPhase, speed: 1.6, kind: 'fern' });
    }
    if (rng() > 0.7) {
      const side = rng() > 0.5 ? 1 : -1;
      const deco = makeRockCluster(rng, 0.5, quality);
      deco.position.set(side * (PATH_WIDTH / 2 + 0.15), 0, -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH);
      this.decor.add(deco);
    }

    // fallen leaf decals scattered near the path edges
    const leafDecalCount = 3 + Math.floor(rng() * 4);
    for (let i = 0; i < leafDecalCount; i++) {
      const side = rng() > 0.5 ? 1 : -1;
      const x = side * (PATH_WIDTH / 2 - 0.3 + rng() * 1.2);
      const z = -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH;
      const decal = rng() > 0.6 ? makeRealLeafDecal(rng) : makeLeafDecal(rng);
      decal.position.x = x; decal.position.z = z;
      this.decor.add(decal);
    }

    // occasional side stream + bridge, kept well clear of the running lanes
    if (quality.waterEnabled && rng() > 0.5) {
      const side = rng() > 0.5 ? 1 : -1;
      const stream = makeStreamFeature(rng, quality);
      stream.rotation.y = Math.PI / 2;
      stream.position.set(side * (PATH_WIDTH / 2 + 2.2 + rng() * 1.5), 0, -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH);
      this.decor.add(stream);
      this.swaying.push({ obj: stream, phase: rng() * 10, speed: 0, kind: 'water' });
    }

    // sunbeam shafts through canopy gaps
    if (quality.godraysEnabled && rng() > 0.55) {
      const side = rng() > 0.5 ? 1 : -1;
      const beam = makeSunbeam(rng);
      beam.position.set(side * (PATH_WIDTH / 2 + 1.5 + rng() * 2), beam.position.y, -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH);
      this.decor.add(beam);
    }
  }

  setZ(z) {
    this.group.position.z = z;
  }

  updateSway(time) {
    for (const s of this.swaying) {
      if (s.kind === 'tree') {
        const canopy = s.obj.userData.canopy;
        if (canopy) {
          canopy.rotation.z = Math.sin(time * s.speed + s.phase) * 0.035;
          canopy.rotation.x = Math.cos(time * s.speed * 0.8 + s.phase) * 0.025;
        }
      } else if (s.kind === 'fern') {
        s.obj.rotation.z = Math.sin(time * s.speed + s.phase) * 0.08;
      } else if (s.kind === 'water') {
        const mat = s.obj.userData.water;
        if (mat && mat.normalMap) {
          mat.normalMap.offset.x = time * 0.015;
          mat.normalMap.offset.y = time * 0.025;
        }
      }
    }
  }
}

export class World {
  constructor(scene, qualityName = 'medium') {
    this.scene = scene;
    this.quality = getQuality(qualityName);
    this._initMaterials();
    this._initLighting();
    this.segments = [];
    this.nextIndex = 0;
    this.time = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegment();
  }

  setQuality(qualityName) {
    this.quality = getQuality(qualityName);
    // re-populate existing segments so the new density/feature set applies
    for (const seg of this.segments) {
      // recover this segment's original index from its current z position
      const index = Math.round(-seg.group.position.z / SEGMENT_LENGTH);
      seg.populate(index, this.quality);
    }
  }

  _initMaterials() {
    initMaterials();
  }

  _initLighting() {
    this.scene.background = new THREE.Color(SKY_TOP);
    this.scene.fog = new THREE.Fog(FOG_COLOR, SEGMENT_LENGTH * 0.9, SEGMENT_LENGTH * (VISIBLE_SEGMENTS * this.quality.fogFar));

    const hemi = new THREE.HemisphereLight(SKY_TOP, SKY_BOTTOM, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.35);
    sun.position.set(-18, 28, -10);
    sun.castShadow = this.quality.shadows;
    sun.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0xbfe3ff, 0.35);
    fill.position.set(10, 10, 15);
    this.scene.add(fill);
  }

  _spawnSegment() {
    const seg = new Segment();
    seg.populate(this.nextIndex, this.quality);
    seg.setZ(-this.nextIndex * SEGMENT_LENGTH);
    this.segments.push(seg);
    this.scene.add(seg.group);
    this.nextIndex++;
  }

  reset() {
    for (const seg of this.segments) this.scene.remove(seg.group);
    this.segments.length = 0;
    this.nextIndex = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegment();
  }

  // playerTravelled: total +z distance travelled (positive, grows over time)
  update(playerTravelled, delta = 0) {
    this.time += delta;
    for (const seg of this.segments) {
      if (-seg.group.position.z + SEGMENT_LENGTH / 2 < playerTravelled - SEGMENT_LENGTH * 1.5) {
        seg.setZ(-this.nextIndex * SEGMENT_LENGTH);
        seg.populate(this.nextIndex, this.quality);
        this.nextIndex++;
      }
      seg.updateSway(this.time);
    }
    if (this.sun) {
      this.sun.position.z = -playerTravelled - 10;
      this.sun.target.position.set(0, 0, -playerTravelled);
      this.scene.add(this.sun.target);
    }
  }
}
