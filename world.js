// World: jungle environment, lighting, fog, endless ground segment recycling.
import * as THREE from 'three';
import {
  LANE_X, SEGMENT_LENGTH, VISIBLE_SEGMENTS, GROUND_WIDTH, PATH_WIDTH,
  FOG_COLOR, SKY_TOP, SKY_BOTTOM
} from './config.js';

let groundTexture = null;
let trunkMaterial, trunkDarkMaterial, canopyMaterials, rockMaterial, fernMaterial, vineMaterial;

// ---------- Procedural textures ----------

function buildGroundTexture() {
  const w = 512, h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Base grass gradient (slightly varied green, matches reference lush path image)
  const grassGrad = ctx.createLinearGradient(0, 0, 0, h);
  grassGrad.addColorStop(0, '#6fbb3f');
  grassGrad.addColorStop(1, '#5aa236');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 0, w, h);

  // Grass speckle noise
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = Math.random();
    ctx.fillStyle = shade > 0.5
      ? `rgba(130,210,90,${0.08 + Math.random() * 0.2})`
      : `rgba(40,90,30,${0.08 + Math.random() * 0.2})`;
    const s = 1.5 + Math.random() * 3.5;
    ctx.fillRect(x, y, s, s);
  }

  // Dirt path down the middle with soft noisy edges
  const pathFrac = PATH_WIDTH / GROUND_WIDTH;
  const pathPxWidth = w * pathFrac;
  const pathLeft = (w - pathPxWidth) / 2;

  ctx.save();
  ctx.beginPath();
  // wavy edges using many small segments for an organic muddy-trail edge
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

  // Dirt texture speckles / pebbles
  for (let i = 0; i < 2200; i++) {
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
  // subtle tire/foot track lines
  ctx.strokeStyle = 'rgba(55,35,18,0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pathLeft + pathPxWidth * 0.3, 0);
  ctx.lineTo(pathLeft + pathPxWidth * 0.3, h);
  ctx.moveTo(pathLeft + pathPxWidth * 0.7, 0);
  ctx.lineTo(pathLeft + pathPxWidth * 0.7, h);
  ctx.stroke();

  ctx.restore();

  // soft shadow blend at path edges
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
  return tex;
}

function buildCanopyMaterials() {
  const shades = [0x3f8a3c, 0x4fa23f, 0x5fae4a, 0x2f6b30, 0x6cc24f];
  return shades.map(c => new THREE.MeshStandardMaterial({
    color: c, roughness: 0.9, metalness: 0,
  }));
}

// ---------- Decoration builders ----------

function makeTree(rng) {
  const group = new THREE.Group();
  const trunkHeight = 3.2 + rng() * 2.4;
  const lean = (rng() - 0.5) * 0.25;

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, trunkHeight, 7);
  const trunk = new THREE.Mesh(trunkGeo, rng() > 0.5 ? trunkMaterial : trunkDarkMaterial);
  trunk.position.y = trunkHeight / 2;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // layered canopy clusters for a dense stylized look
  const clusters = 3 + Math.floor(rng() * 3);
  const topY = trunkHeight + Math.sin(lean) * 0.4;
  for (let i = 0; i < clusters; i++) {
    const mat = canopyMaterials[Math.floor(rng() * canopyMaterials.length)];
    const r = 1.1 + rng() * 1.1;
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const mesh = new THREE.Mesh(geo, mat);
    const angle = rng() * Math.PI * 2;
    const dist = rng() * 0.9;
    mesh.position.set(
      Math.cos(angle) * dist + lean * 1.5,
      topY - 0.3 + rng() * 1.6,
      Math.sin(angle) * dist
    );
    mesh.scale.set(1, 0.72 + rng() * 0.25, 1);
    mesh.rotation.y = rng() * Math.PI;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // occasional hanging vine
  if (rng() > 0.6) {
    const vineLen = 1.5 + rng() * 2;
    const vineGeo = new THREE.CylinderGeometry(0.03, 0.03, vineLen, 4);
    const vine = new THREE.Mesh(vineGeo, vineMaterial);
    vine.position.set((rng() - 0.5) * 1.2, topY - vineLen / 2 - 0.3, (rng() - 0.5) * 1.2);
    group.add(vine);
  }

  group.userData.radius = 0.9;
  return group;
}

function makeRockCluster(rng, scale = 1) {
  const group = new THREE.Group();
  const count = 1 + Math.floor(rng() * 3);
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

function makeFern(rng) {
  const group = new THREE.Group();
  const bladeCount = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < bladeCount; i++) {
    const h = 0.5 + rng() * 0.5;
    const geo = new THREE.ConeGeometry(0.16, h, 4);
    const mesh = new THREE.Mesh(geo, fernMaterial);
    const angle = (i / bladeCount) * Math.PI * 2 + rng() * 0.4;
    mesh.position.set(Math.cos(angle) * 0.15, h / 2, Math.sin(angle) * 0.15);
    mesh.rotation.z = Math.cos(angle) * 0.5;
    mesh.rotation.x = Math.sin(angle) * 0.5;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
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
      map: groundTexture, roughness: 1, metalness: 0,
    }));
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);
    this.decor = new THREE.Group();
    this.group.add(this.decor);
  }

  populate(index) {
    // clear old decoration
    while (this.decor.children.length) {
      const c = this.decor.children.pop();
      c.geometry?.dispose?.();
    }
    const rng = mulberry32(index * 97 + 13);
    const sideMargin = (GROUND_WIDTH - PATH_WIDTH) / 2;
    const count = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < count; i++) {
      const side = rng() > 0.5 ? 1 : -1;
      const edgeX = (PATH_WIDTH / 2 + 0.6) + rng() * (sideMargin - 1.0);
      const x = side * edgeX;
      const z = -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH;
      const roll = rng();
      let deco;
      if (roll < 0.55) deco = makeTree(rng);
      else if (roll < 0.8) deco = makeRockCluster(rng, 0.8 + rng() * 0.8);
      else deco = makeFern(rng);
      deco.position.set(x, 0, z);
      deco.rotation.y = rng() * Math.PI * 2;
      this.decor.add(deco);
    }
    // occasional rock right at path edge for visual interest (non-colliding, behind obstacle plane)
    if (rng() > 0.7) {
      const side = rng() > 0.5 ? 1 : -1;
      const deco = makeRockCluster(rng, 0.5);
      deco.position.set(side * (PATH_WIDTH / 2 + 0.15), 0, -SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH);
      this.decor.add(deco);
    }
  }

  setZ(z) {
    this.group.position.z = z;
  }
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this._initMaterials();
    this._initLighting();
    this.segments = [];
    this.nextIndex = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegment();
  }

  _initMaterials() {
    groundTexture = buildGroundTexture();
    trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.95 });
    trunkDarkMaterial = new THREE.MeshStandardMaterial({ color: 0x53331c, roughness: 0.95 });
    canopyMaterials = buildCanopyMaterials();
    rockMaterial = new THREE.MeshStandardMaterial({ color: 0x8c8f85, roughness: 0.95 });
    fernMaterial = new THREE.MeshStandardMaterial({ color: 0x3f9a44, roughness: 0.85, side: THREE.DoubleSide });
    vineMaterial = new THREE.MeshStandardMaterial({ color: 0x4a6b2a, roughness: 0.9 });
  }

  _initLighting() {
    this.scene.background = new THREE.Color(SKY_TOP);
    this.scene.fog = new THREE.Fog(FOG_COLOR, SEGMENT_LENGTH * 0.9, SEGMENT_LENGTH * (VISIBLE_SEGMENTS * 0.52));

    const hemi = new THREE.HemisphereLight(SKY_TOP, SKY_BOTTOM, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.35);
    sun.position.set(-18, 28, -10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0015;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0xbfe3ff, 0.35);
    fill.position.set(10, 10, 15);
    this.scene.add(fill);
  }

  _spawnSegment() {
    const seg = new Segment();
    seg.populate(this.nextIndex);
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
  update(playerTravelled) {
    // recycle the furthest-behind segment once the player has fully passed it
    for (const seg of this.segments) {
      if (-seg.group.position.z + SEGMENT_LENGTH / 2 < playerTravelled - SEGMENT_LENGTH * 1.5) {
        // move this segment to the front of the queue
        seg.setZ(-this.nextIndex * SEGMENT_LENGTH);
        seg.populate(this.nextIndex);
        this.nextIndex++;
        // keep sun roughly tracking the player for consistent shadow coverage
      }
    }
    if (this.sun) {
      this.sun.position.z = -playerTravelled - 10;
      this.sun.target.position.set(0, 0, -playerTravelled);
      this.scene.add(this.sun.target);
    }
  }
}
