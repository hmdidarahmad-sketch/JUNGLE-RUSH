// Obstacle generation, pooling, recycling and collision box bookkeeping.
import * as THREE from 'three';
import { LANE_X, SEGMENT_LENGTH, VISIBLE_SEGMENTS } from './config.js';
import { buildWoodTextureSet, buildRockTextureSet, buildMudTextureSet } from './textures.js';

const TYPES = ['log', 'rock', 'barrier', 'mud', 'branch'];

// Vertical [min,max] collision extents per type (world Y, ground = 0)
const HEIGHT_RANGE = {
  log:     [0.08, 0.55],
  barrier: [0.0,  1.0],
  mud:     [0.0,  0.22],
  branch:  [1.3,  2.3],
  rock:    [0.0,  2.6],
};
const HALF_WIDTH = { log: 0.8, barrier: 0.8, mud: 0.9, branch: 0.8, rock: 0.9 };
const HALF_DEPTH = { log: 0.35, barrier: 0.22, mud: 0.5, branch: 0.22, rock: 0.5 };

let sharedMaterials = null;
function materials() {
  if (sharedMaterials) return sharedMaterials;
  const wood = buildWoodTextureSet(41, true);
  const woodDark = buildWoodTextureSet(42, false);
  const branch = buildWoodTextureSet(43, false);
  const rock = buildRockTextureSet(44);
  const mud = buildMudTextureSet(45);
  sharedMaterials = {
    wood: new THREE.MeshStandardMaterial({ color: 0x7a4e28, roughness: 0.85, map: wood.map, normalMap: wood.normalMap }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x5a3819, roughness: 0.9, map: woodDark.map, normalMap: woodDark.normalMap }),
    rock: new THREE.MeshStandardMaterial({ color: 0x80837c, roughness: 0.95, map: rock.map, normalMap: rock.normalMap, roughnessMap: rock.roughnessMap }),
    mud: new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1, metalness: 0, map: mud.map }),
    mudWet: new THREE.MeshStandardMaterial({ color: 0x5a4328, roughness: 0.35, metalness: 0.1, map: mud.map }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3f8f3f, roughness: 0.85, side: THREE.DoubleSide }),
    branchWood: new THREE.MeshStandardMaterial({ color: 0x4a3016, roughness: 0.9, map: branch.map, normalMap: branch.normalMap }),
    warn: new THREE.MeshStandardMaterial({ color: 0xd6b23a, roughness: 0.7 }),
  };
  return sharedMaterials;
}

function buildMesh(type, rng) {
  const m = materials();
  const group = new THREE.Group();

  if (type === 'log') {
    const len = 1.5;
    const geo = new THREE.CylinderGeometry(0.34, 0.38, len, 10);
    const log = new THREE.Mesh(geo, m.wood);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.36;
    log.castShadow = true; log.receiveShadow = true;
    group.add(log);
    // bark rings
    for (let i = -1; i <= 1; i += 2) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.04, 6, 12), m.woodDark);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(i * len * 0.45, 0.36, 0);
      group.add(ring);
    }
  } else if (type === 'barrier') {
    const plankGeo = new THREE.BoxGeometry(1.5, 0.18, 0.12);
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? m.wood : m.woodDark);
      plank.position.y = 0.16 + i * 0.22;
      plank.castShadow = true; plank.receiveShadow = true;
      group.add(plank);
    }
    const postGeo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, m.woodDark);
      post.position.set(side * 0.68, 0.5, 0);
      post.castShadow = true;
      group.add(post);
    }
  } else if (type === 'mud') {
    const geo = new THREE.CircleGeometry(0.95, 16);
    geo.rotateX(-Math.PI / 2);
    const pit = new THREE.Mesh(geo, m.mud);
    pit.position.y = 0.01;
    pit.receiveShadow = true;
    group.add(pit);
    const sheenGeo = new THREE.CircleGeometry(0.6, 16);
    sheenGeo.rotateX(-Math.PI / 2);
    const sheen = new THREE.Mesh(sheenGeo, m.mudWet);
    sheen.position.y = 0.02;
    group.add(sheen);
    // a few bubbles
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05 + rng() * 0.05, 6, 6), m.mudWet);
      const a = rng() * Math.PI * 2, d = rng() * 0.6;
      b.position.set(Math.cos(a) * d, 0.05, Math.sin(a) * d);
      group.add(b);
    }
  } else if (type === 'branch') {
    const geo = new THREE.CylinderGeometry(0.12, 0.18, 2.2, 8);
    const branch = new THREE.Mesh(geo, m.branchWood);
    branch.rotation.z = Math.PI / 2;
    branch.position.y = 1.7;
    branch.castShadow = true;
    group.add(branch);
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), m.leaf);
      leaf.position.set((rng() - 0.5) * 2.0, 1.7 + (rng() - 0.3) * 0.5, (rng() - 0.5) * 0.4);
      leaf.castShadow = true;
      group.add(leaf);
    }
    // warning-striped support poles on each side (visual cue it's an overhead hazard)
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), m.branchWood);
      pole.position.set(side * 1.05, 0.85, 0);
      group.add(pole);
    }
  } else if (type === 'rock') {
    const count = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < count; i++) {
      const r = 0.6 + rng() * 0.55;
      const geo = new THREE.DodecahedronGeometry(r, 0);
      const rock = new THREE.Mesh(geo, m.rock);
      rock.position.set((rng() - 0.5) * 0.6, r * 0.7 + i * 0.5, (rng() - 0.5) * 0.4);
      rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      rock.scale.set(1, 1.1 + rng() * 0.4, 1);
      rock.castShadow = true; rock.receiveShadow = true;
      group.add(rock);
    }
  }

  return group;
}

class Obstacle {
  constructor() {
    this.mesh = new THREE.Group();
    this.active = false;
    this.type = null;
    this.lane = 1;
  }
  configure(type, lane, z, rng) {
    this.type = type;
    this.lane = lane;
    while (this.mesh.children.length) this.mesh.remove(this.mesh.children[0]);
    this.mesh.add(buildMesh(type, rng));
    this.mesh.position.set(LANE_X[lane], 0, z);
    this.active = true;
  }
  get box() {
    const [yMin, yMax] = HEIGHT_RANGE[this.type];
    const hw = HALF_WIDTH[this.type];
    const hd = HALF_DEPTH[this.type];
    const x = this.mesh.position.x;
    const z = this.mesh.position.z;
    return new THREE.Box3(
      new THREE.Vector3(x - hw, yMin, z - hd),
      new THREE.Vector3(x + hw, yMax, z + hd)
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

export class ObstacleManager {
  constructor(scene, onFreeLaneSlot) {
    this.scene = scene;
    this.pool = [];
    this.active = [];
    this.nextIndex = 0;
    this.density = 1; // level difficulty multiplier, set by the game before reset()
    this.onFreeLaneSlot = onFreeLaneSlot; // callback(lane, zCenter) used by CoinManager
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegment(i);
  }

  _getFromPool() {
    let ob = this.pool.pop();
    if (!ob) {
      ob = new Obstacle();
      this.scene.add(ob.mesh);
    }
    return ob;
  }

  _spawnSegment(index) {
    const segCenterZ = -index * SEGMENT_LENGTH;
    const rng = mulberry32(index * 733 + 5);

    if (index < 2) { this.nextIndex = Math.max(this.nextIndex, index + 1); return; } // safe start zone

    const baseSlots = 2 + Math.floor(rng() * 2); // 2-3 obstacle "beats" per segment
    const slots = Math.max(1, Math.round(baseSlots * this.density));
    for (let s = 0; s < slots; s++) {
      const z = segCenterZ - SEGMENT_LENGTH / 2 + ((s + 0.5) / slots) * SEGMENT_LENGTH + (rng() - 0.5) * 3;
      const twoLaneChance = Math.min(0.85, 0.4 * this.density);
      const laneCount = rng() < (1 - twoLaneChance) ? 1 : 2; // how many lanes occupied this beat
      const lanesUsed = new Set();
      while (lanesUsed.size < Math.min(laneCount, 2)) lanesUsed.add(Math.floor(rng() * 3));
      // guarantee at least one lane stays completely open
      if (lanesUsed.size >= 3) lanesUsed.delete([...lanesUsed][0]);

      for (const lane of lanesUsed) {
        const type = TYPES[Math.floor(rng() * TYPES.length)];
        const ob = this._getFromPool();
        ob.configure(type, lane, z + (rng() - 0.5) * 0.6, rng);
        this.active.push(ob);
      }
      if (this.onFreeLaneSlot) {
        const freeLanes = [0, 1, 2].filter(l => !lanesUsed.has(l));
        this.onFreeLaneSlot(freeLanes, z, index, s);
      }
    }
    this.nextIndex = Math.max(this.nextIndex, index + 1);
  }

  reset() {
    for (const ob of this.active) { ob.active = false; this.pool.push(ob); ob.mesh.position.set(0, -50, 0); }
    this.active.length = 0;
    this.nextIndex = 0;
    for (let i = 0; i < VISIBLE_SEGMENTS; i++) this._spawnSegment(i);
  }

  update(playerTravelled) {
    // recycle obstacles that are well behind the player
    for (let i = this.active.length - 1; i >= 0; i--) {
      const ob = this.active[i];
      if (-ob.mesh.position.z < playerTravelled - SEGMENT_LENGTH * 1.3) {
        ob.active = false;
        ob.mesh.position.set(0, -50, 0);
        this.pool.push(ob);
        this.active.splice(i, 1);
      }
    }
    // spawn ahead to keep the pipeline full
    const aheadNeeded = playerTravelled + SEGMENT_LENGTH * (VISIBLE_SEGMENTS - 1);
    while (this.nextIndex * SEGMENT_LENGTH < aheadNeeded) {
      this._spawnSegment(this.nextIndex);
    }
  }

  // obstacles within collision-check range of the player
  nearby(playerTravelled, range = 6) {
    const pz = -playerTravelled;
    return this.active.filter(ob => Math.abs(ob.mesh.position.z - pz) < range);
  }
}
