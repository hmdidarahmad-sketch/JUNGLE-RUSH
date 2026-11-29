// Procedural "PBR-style" texture generation — everything here is drawn with
// Canvas2D at startup (no network, no downloaded images). Each builder returns
// plain HTMLCanvasElements / THREE.Textures that the other modules combine
// into MeshStandardMaterial maps (color + normal + roughness) to give flat
// primitive geometry real surface detail: wood grain, leaf mottling, rock
// speckle, fabric weave, skin micro-variation, wet mud sheen, etc.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Seamless periodic noise — a sum of sine/cosine waves is tileable by
// construction (sin/cos repeat every 2π), so every texture below wraps
// cleanly with THREE.RepeatWrapping and no visible seam, without needing a
// proper tiling value-noise grid.
// ---------------------------------------------------------------------------
function makeRng(seed) {
  let s = seed | 0;
  return function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function periodicNoiseHeight(w, h, seed, octaves = 4) {
  const rng = makeRng(seed);
  const terms = [];
  for (let i = 0; i < octaves; i++) {
    terms.push({
      fx: 1 + Math.floor(rng() * (3 + i * 3)),
      fy: 1 + Math.floor(rng() * (3 + i * 3)),
      px: rng() * Math.PI * 2,
      py: rng() * Math.PI * 2,
      amp: 1 / (i + 1.4),
    });
  }
  const data = new Float32Array(w * h);
  let maxAbs = 0;
  for (let y = 0; y < h; y++) {
    const v = (y / h) * Math.PI * 2;
    for (let x = 0; x < w; x++) {
      const u = (x / w) * Math.PI * 2;
      let val = 0;
      for (const t of terms) {
        val += Math.sin(u * t.fx + t.px) * Math.cos(v * t.fy + t.py) * t.amp;
      }
      data[y * w + x] = val;
      if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
    }
  }
  if (maxAbs > 0) for (let i = 0; i < data.length; i++) data[i] /= maxAbs;
  return data; // range roughly [-1, 1]
}

// Converts a height field (Float32Array, range ~[-1,1]) into an RGB normal
// map canvas using a central-difference slope estimate. Wraps at the edges
// so it tiles seamlessly alongside the color map it was derived from.
function heightFieldToNormalCanvas(heightData, w, h, strength = 2.2) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const at = (x, y) => heightData[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = at(x - 1, y), hR = at(x + 1, y), hU = at(x, y - 1), hD = at(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const i = (y * w + x) * 4;
      img.data[i] = Math.round((dx / len * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((dz / len * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function heightFieldToGrayCanvas(heightData, w, h, lo = 0.3, hi = 1.0) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = (heightData[i] * 0.5 + 0.5); // 0..1
    const g = Math.round((lo + v * (hi - lo)) * 255);
    img.data[i * 4] = g; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = g; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function toTexture(canvas, { srgb = true, repeat = [1, 1], anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function mix(a, b, t) { return a + (b - a) * t; }

// ---------------------------------------------------------------------------
// Bark
// ---------------------------------------------------------------------------
export function buildBarkTextureSet(seed = 1, baseColor = [92, 63, 38], darkColor = [58, 38, 22]) {
  const w = 128, h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);

  ctx.fillStyle = `rgb(${baseColor.join(',')})`;
  ctx.fillRect(0, 0, w, h);

  // vertical bark ridges
  const ridgeCount = 10 + Math.floor(rng() * 4);
  for (let i = 0; i < ridgeCount; i++) {
    const cx = (i / ridgeCount) * w + (rng() - 0.5) * 6;
    const wobbleFreq = 0.02 + rng() * 0.02;
    ctx.strokeStyle = `rgba(${darkColor.join(',')},${0.35 + rng() * 0.3})`;
    ctx.lineWidth = 2 + rng() * 3;
    ctx.beginPath();
    for (let y = 0; y <= h; y += 4) {
      const x = cx + Math.sin(y * wobbleFreq + i) * 5;
      if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // fine speckle for micro-detail
  for (let i = 0; i < 2600; i++) {
    const x = rng() * w, y = rng() * h;
    const shade = rng() > 0.5 ? darkColor : baseColor;
    ctx.fillStyle = `rgba(${shade.join(',')},${0.08 + rng() * 0.18})`;
    ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 3);
  }

  const map = toTexture(canvas, { repeat: [3, 2] });
  const heightData = periodicNoiseHeight(64, 96, seed * 7 + 3, 5);
  const normalMap = toTexture(heightFieldToNormalCanvas(heightData, 64, 96, 2.6), { srgb: false, repeat: [3, 2] });
  const roughnessMap = toTexture(heightFieldToGrayCanvas(heightData, 64, 96, 0.55, 1.0), { srgb: false, repeat: [3, 2] });
  return { map, normalMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// Leaf cluster card — an alpha-cutout cluster of leaves painted on a
// transparent square, used on double-sided billboard planes for canopy
// and vines instead of solid icosahedron blobs.
// ---------------------------------------------------------------------------
export function buildLeafCardTexture(seed = 1, hue = 112) {
  const w = 256, h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const rng = makeRng(seed);

  function leaf(cx, cy, len, ang, l1, l2) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const grad = ctx.createLinearGradient(0, -len * 0.5, 0, len * 0.5);
    grad.addColorStop(0, `hsl(${hue + rng() * 14 - 7},${l1}%,${l2 + 8}%)`);
    grad.addColorStop(1, `hsl(${hue + rng() * 14 - 7},${l1}%,${l2 - 6}%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.55);
    ctx.quadraticCurveTo(len * 0.26, -len * 0.1, 0, len * 0.55);
    ctx.quadraticCurveTo(-len * 0.26, -len * 0.1, 0, -len * 0.55);
    ctx.fill();
    ctx.strokeStyle = `hsla(${hue},40%,${Math.max(8, l2 - 20)}%,0.5)`;
    ctx.lineWidth = Math.max(1, len * 0.02);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.5); ctx.lineTo(0, len * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  const clusters = 46 + Math.floor(rng() * 18);
  for (let i = 0; i < clusters; i++) {
    const cx = rng() * w, cy = rng() * h;
    const len = 34 + rng() * 54;
    const ang = rng() * Math.PI * 2;
    const sat = 38 + rng() * 22;
    const light = 24 + rng() * 22;
    leaf(cx, cy, len, ang, sat, light);
  }
  // soften overall silhouette with a radial alpha falloff so cards blend at
  // the edges instead of showing a hard square
  const fade = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.52);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(10,20,8,0.9)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Grass / fern blade card
// ---------------------------------------------------------------------------
export function buildGrassBladeTexture(seed = 1) {
  const w = 128, h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const rng = makeRng(seed);
  const blades = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < blades; i++) {
    const baseX = w * 0.5 + (rng() - 0.5) * w * 0.7;
    const lean = (rng() - 0.5) * 28;
    const bh = h * (0.55 + rng() * 0.4);
    const bw = 6 + rng() * 10;
    const hue = 96 + rng() * 26;
    const grad = ctx.createLinearGradient(0, h, 0, h - bh);
    grad.addColorStop(0, `hsl(${hue},45%,22%)`);
    grad.addColorStop(1, `hsl(${hue + 8},55%,42%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - bw / 2, h);
    ctx.quadraticCurveTo(baseX + lean * 0.5, h - bh * 0.6, baseX + lean, h - bh);
    ctx.quadraticCurveTo(baseX + lean * 0.5 + bw * 0.4, h - bh * 0.6, baseX + bw / 2, h);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Rock
// ---------------------------------------------------------------------------
export function buildRockTextureSet(seed = 1) {
  const w = 128, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);
  ctx.fillStyle = '#86877f';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1800; i++) {
    const x = rng() * w, y = rng() * h;
    const shade = 90 + rng() * 70;
    ctx.fillStyle = `rgba(${shade},${shade},${shade * 0.95},${0.08 + rng() * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + rng() * 3, 1 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // moss patches near the base-ish (random blobs, cheap "nature touch")
  for (let i = 0; i < 5; i++) {
    const x = rng() * w, y = h * (0.6 + rng() * 0.4);
    ctx.fillStyle = `rgba(70,96,46,${0.15 + rng() * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + rng() * 14, 5 + rng() * 8, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = toTexture(canvas, { repeat: [1, 1] });
  const heightData = periodicNoiseHeight(64, 64, seed * 11 + 5, 6);
  const normalMap = toTexture(heightFieldToNormalCanvas(heightData, 64, 64, 2.0), { srgb: false, repeat: [1, 1] });
  const roughnessMap = toTexture(heightFieldToGrayCanvas(heightData, 64, 64, 0.7, 1.0), { srgb: false, repeat: [1, 1] });
  return { map, normalMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// Wood plank (barrier / log cross-cut)
// ---------------------------------------------------------------------------
export function buildWoodTextureSet(seed = 1, light = false) {
  const w = 128, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);
  const base = light ? [168, 122, 74] : [110, 74, 42];
  const dark = light ? [120, 82, 46] : [72, 46, 24];
  ctx.fillStyle = `rgb(${base.join(',')})`;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const y = (i / 26) * h + (rng() - 0.5) * 3;
    ctx.strokeStyle = `rgba(${dark.join(',')},${0.3 + rng() * 0.35})`;
    ctx.lineWidth = 1 + rng() * 1.6;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const yy = y + Math.sin(x * 0.08 + i) * 2.4;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // the occasional knot
  for (let i = 0; i < 2; i++) {
    const x = rng() * w, y = rng() * h;
    const r = 4 + rng() * 5;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${dark.join(',')},0.8)`);
    grad.addColorStop(1, `rgba(${dark.join(',')},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const map = toTexture(canvas, { repeat: [2, 1] });
  const heightData = periodicNoiseHeight(64, 64, seed * 13 + 9, 4);
  const normalMap = toTexture(heightFieldToNormalCanvas(heightData, 64, 64, 1.6), { srgb: false, repeat: [2, 1] });
  return { map, normalMap };
}

// ---------------------------------------------------------------------------
// Mud
// ---------------------------------------------------------------------------
export function buildMudTextureSet(seed = 1) {
  const w = 128, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);
  const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.6);
  grad.addColorStop(0, '#4a3420');
  grad.addColorStop(1, '#2c2013');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = rng() * w, y = rng() * h;
    ctx.fillStyle = `rgba(${60 + rng() * 40},${40 + rng() * 25},${20 + rng() * 15},${0.1 + rng() * 0.2})`;
    ctx.beginPath(); ctx.ellipse(x, y, 1 + rng() * 3, 1 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  const map = toTexture(canvas, { repeat: [1, 1] });
  return { map };
}

// ---------------------------------------------------------------------------
// Fabric weave (player's shirt / pants / hat)
// ---------------------------------------------------------------------------
export function buildClothTextureSet(seed, rgb, weaveRgb) {
  const w = 96, h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `rgb(${rgb.join(',')})`;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = `rgba(${weaveRgb.join(',')},0.35)`;
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 3) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  const rng = makeRng(seed);
  for (let i = 0; i < 300; i++) {
    const x = rng() * w, y = rng() * h;
    ctx.fillStyle = `rgba(0,0,0,${0.03 + rng() * 0.05})`;
    ctx.fillRect(x, y, 1, 1);
  }
  const map = toTexture(canvas, { repeat: [3, 3] });
  const heightData = periodicNoiseHeight(48, 48, seed * 5 + 2, 3);
  const roughnessMap = toTexture(heightFieldToGrayCanvas(heightData, 48, 48, 0.55, 0.95), { srgb: false, repeat: [3, 3] });
  return { map, roughnessMap };
}

// ---------------------------------------------------------------------------
// Skin — subtle tonal variation so it doesn't read as flat plastic
// ---------------------------------------------------------------------------
export function buildSkinTextureSet(seed, rgb) {
  const w = 64, h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `rgb(${rgb.join(',')})`;
  ctx.fillRect(0, 0, w, h);
  const rng = makeRng(seed);
  for (let i = 0; i < 500; i++) {
    const x = rng() * w, y = rng() * h;
    const warm = rng() > 0.5;
    ctx.fillStyle = warm ? `rgba(180,90,70,${0.03 + rng() * 0.05})` : `rgba(60,40,30,${0.02 + rng() * 0.04})`;
    ctx.beginPath(); ctx.arc(x, y, 0.6 + rng() * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  const map = toTexture(canvas, { repeat: [1, 1] });
  const heightData = periodicNoiseHeight(32, 32, seed * 3 + 1, 3);
  const roughnessMap = toTexture(heightFieldToGrayCanvas(heightData, 32, 32, 0.55, 0.85), { srgb: false, repeat: [1, 1] });
  return { map, roughnessMap };
}

// ---------------------------------------------------------------------------
// Coin engraving
// ---------------------------------------------------------------------------
export function buildCoinTextureSet(seed = 1) {
  const w = 128, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(140,96,0,0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 44px serif';
  ctx.fillStyle = 'rgba(140,96,0,0.55)';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('J', w / 2, h / 2 + 2);
  const rng = makeRng(seed);
  for (let i = 0; i < 60; i++) {
    const a = rng() * Math.PI * 2, r = w * 0.3 + rng() * w * 0.12;
    ctx.fillStyle = 'rgba(100,70,0,0.25)';
    ctx.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 2, 2);
  }
  const map = toTexture(canvas, { repeat: [1, 1] });
  const heightData = periodicNoiseHeight(48, 48, seed * 17 + 4, 3);
  const roughnessMap = toTexture(heightFieldToGrayCanvas(heightData, 48, 48, 0.12, 0.4), { srgb: false, repeat: [1, 1] });
  return { map, roughnessMap };
}

// ---------------------------------------------------------------------------
// Water — a scrolling two-layer ripple normal, animated purely by offsetting
// UVs each frame (no shader authoring needed).
// ---------------------------------------------------------------------------
export function buildWaterNormalTexture(seed = 1) {
  const w = 128, h = 128;
  const heightData = periodicNoiseHeight(w, h, seed * 23 + 6, 5);
  const canvas = heightFieldToNormalCanvas(heightData, w, h, 1.4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 6);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Soft radial gradient sprite — used for sunbeam shafts and the rim-glow on
// water/mud highlights. A single reusable texture (additive blending gives
// the color).
// ---------------------------------------------------------------------------
export function buildSoftGlowTexture() {
  const w = 128, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export { mix, periodicNoiseHeight, heightFieldToNormalCanvas, heightFieldToGrayCanvas, toTexture };
