// Coin spawning, rotation animation, collection and pooling.
import * as THREE from 'three';
import { LANE_X, SEGMENT_LENGTH, VISIBLE_SEGMENTS } from './config.js';
import { buildCoinTextureSet } from './textures.js';

let coinGeo, coinMat, coinMatRim;
function materials() {
  if (!coinGeo) {
    const tex = buildCoinTextureSet(7);
    coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16);
    coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd34d, metalness: 0.75, roughness: 0.3, emissive: 0x5a3e00, emissiveIntensity: 0.15,
      map: tex.map, roughnessMap: tex.roughnessMap,
    });
    coinMatRim = new THREE.MeshStandardMaterial({ color: 0xffb800, metalness: 0.8, roughness: 0.2 });
  }
  return { coinGeo, coinMat, coinMatRim };
}

class Coin {
  constructor() {
    const { coinGeo, coinMat, coinMatRim } = materials();
    this.mesh = new THREE.Group();
    const disc = new THREE.Mesh(coinGeo, coinMat);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 16), coinMatRim);
    this.mesh.add(disc, rim);
    this.active = false;
    this.lane = 1;
    this.bobOffset = Math.random() * Math.PI * 2;
  }
  place(lane, z, y = 1.0) {
    this.lane = lane;
    this.mesh.position.set(LANE_X[lane], y, z);
    this.mesh.visible = true;
    this.active = true;
  }
  get box() {
    const p = this.mesh.position;
    return new THREE.Box3(
      new THREE.Vector3(p.x - 0.32, p.y - 0.32, p.z - 0.15),
      new THREE.Vector3(p.x + 0.32, p.y + 0.32, p.z + 0.15)
    );
  }
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CoinManager {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.active = [];
    this.nextIndex = 0;
    this.time = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegmentCoins(i);
  }

  _getFromPool() {
    let c = this.pool.pop();
    if (!c) { c = new Coin(); this.scene.add(c.mesh); }
    return c;
  }

  spawnTrail(lane, zCenter, count = 5, spacing = 1.0, y = 1.0) {
    if (lane == null) return;
    const start = zCenter - ((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const c = this._getFromPool();
      c.place(lane, start + i * spacing, y);
      this.active.push(c);
    }
  }

  _spawnSegmentCoins(index) {
    const segCenterZ = -index * SEGMENT_LENGTH;
    const rng = mulberry32(index * 311 + 71);
    const trails = 1 + Math.floor(rng() * 2);
    for (let t = 0; t < trails; t++) {
      if (rng() < 0.25) continue; // leave some stretches coin-free
      const lane = Math.floor(rng() * 3);
      const z = segCenterZ - SEGMENT_LENGTH / 2 + rng() * SEGMENT_LENGTH;
      const arched = rng() < 0.3;
      const count = 4 + Math.floor(rng() * 4);
      if (arched) {
        // small jump arc of coins, slightly elevated in a dome shape
        for (let i = 0; i < count; i++) {
          const c = this._getFromPool();
          const tt = i / (count - 1);
          const y = 1.0 + Math.sin(tt * Math.PI) * 1.3;
          c.place(lane, z - (count * 0.9) / 2 + i * 0.9, y);
          this.active.push(c);
        }
      } else {
        this.spawnTrail(lane, z, count, 1.0, 1.0);
      }
    }
    this.nextIndex = Math.max(this.nextIndex, index + 1);
  }

  reset() {
    for (const c of this.active) { c.active = false; c.mesh.visible = false; this.pool.push(c); }
    this.active.length = 0;
    this.nextIndex = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegmentCoins(i);
  }

  update(delta, playerTravelled) {
    this.time += delta;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const c = this.active[i];
      c.mesh.rotation.y = this.time * 3.2;
      c.mesh.position.y += Math.sin(this.time * 4 + c.bobOffset) * 0.002;
      if (-c.mesh.position.z < playerTravelled - SEGMENT_LENGTH * 1.3) {
        c.active = false; c.mesh.visible = false;
        this.pool.push(c);
        this.active.splice(i, 1);
      }
    }
    const aheadNeeded = playerTravelled + SEGMENT_LENGTH * (VISIBLE_SEGMENTS - 1);
    while (this.nextIndex * SEGMENT_LENGTH < aheadNeeded) {
      this._spawnSegmentCoins(this.nextIndex);
    }
  }

  // returns collected coins this frame (removes them), given player box
  collect(playerBox) {
    let collected = 0;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const c = this.active[i];
      if (playerBox.intersectsBox(c.box)) {
        collected++;
        c.active = false; c.mesh.visible = false;
        this.pool.push(c);
        this.active.splice(i, 1);
      }
    }
    return collected;
  }
}
