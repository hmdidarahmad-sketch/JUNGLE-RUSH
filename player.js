// Procedural 3D explorer character: lane movement, jump, slide, run animation.
import * as THREE from 'three';
import { LANE_X, LANE_SWITCH_TIME, JUMP_DURATION, JUMP_HEIGHT, SLIDE_DURATION } from './config.js';

function buildCharacter() {
  const group = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.75 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.7 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2c2117, roughness: 0.8 });

  const root = new THREE.Group();
  group.add(root);

  // torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.55, 4, 8), shirt);
  torso.position.y = 1.15;
  torso.castShadow = true;
  root.add(torso);

  // backpack
  // backpack sits on the side facing the chase camera (character's back)
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.22), bagMat);
  backpack.position.set(0, 1.2, 0.28);
  backpack.castShadow = true;
  root.add(backpack);

  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skin);
  head.position.y = 1.72;
  head.castShadow = true;
  root.add(head);

  // hat
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), hatMat);
  hatBrim.position.y = 1.82;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 16), hatMat);
  hatTop.position.y = 1.92;
  root.add(hatBrim, hatTop);

  // arms (pivoted at shoulder for swing animation)
  function makeLimb(mat, len, radius) {
    const pivot = new THREE.Group();
    const geo = new THREE.CapsuleGeometry(radius, len, 4, 8);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -len / 2 - radius;
    mesh.castShadow = true;
    pivot.add(mesh);
    return pivot;
  }

  const armL = makeLimb(shirt, 0.42, 0.09);
  armL.position.set(0.32, 1.42, 0);
  const armR = makeLimb(shirt, 0.42, 0.09);
  armR.position.set(-0.32, 1.42, 0);
  root.add(armL, armR);

  const legL = makeLimb(pants, 0.46, 0.11);
  legL.position.set(0.13, 0.86, 0);
  const legR = makeLimb(pants, 0.46, 0.11);
  legR.position.set(-0.13, 0.86, 0);
  root.add(legL, legR);

  // simple boots
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), bootMat);
  bootL.position.set(0.13, 0.08, 0.05);
  const bootR = bootL.clone();
  bootR.position.x = -0.13;
  root.add(bootL, bootR);

  return { group, root, torso, head, armL, armR, legL, legR, backpack };
}

export class Player {
  constructor(scene) {
    this.parts = buildCharacter();
    this.mesh = this.parts.group;
    scene.add(this.mesh);

    this.lane = 1;
    this.targetLane = 1;
    this.laneFrom = LANE_X[1];
    this.laneTo = LANE_X[1];
    this.laneT = 1;

    this.state = 'running'; // running | jumping | sliding | dead
    this.jumpT = 0;
    this.slideT = 0;
    this.runTime = 0;
    this.feetY = 0;

    this.mesh.position.set(LANE_X[1], 0, 0);
    this.worldZ = 0;
  }

  reset() {
    this.lane = 1; this.targetLane = 1;
    this.laneFrom = LANE_X[1]; this.laneTo = LANE_X[1]; this.laneT = 1;
    this.state = 'running';
    this.jumpT = 0; this.slideT = 0; this.runTime = 0; this.feetY = 0;
    this.worldZ = 0;
    this.mesh.position.set(LANE_X[1], 0, 0);
    this.parts.root.rotation.set(0, 0, 0);
    this.parts.root.position.set(0, 0, 0);
    this.mesh.rotation.z = 0;
  }

  moveLeft() {
    if (this.state === 'dead') return;
    if (this.targetLane > 0) this._setLane(this.targetLane - 1);
  }
  moveRight() {
    if (this.state === 'dead') return;
    if (this.targetLane < 2) this._setLane(this.targetLane + 1);
  }
  _setLane(lane) {
    this.targetLane = lane;
    this.laneFrom = this.mesh.position.x;
    this.laneTo = LANE_X[lane];
    this.laneT = 0;
    this.lane = lane;
  }

  jump() {
    if (this.state === 'running') {
      this.state = 'jumping';
      this.jumpT = 0;
    }
  }
  slide() {
    if (this.state === 'running') {
      this.state = 'sliding';
      this.slideT = 0;
    }
  }

  die() {
    this.state = 'dead';
    this.deathT = 0;
  }

  // small stumble/fall animation played during the brief pause before Game Over
  updateDeath(delta) {
    this.deathT = Math.min(1, (this.deathT || 0) + delta / 0.6);
    const e = this.deathT * this.deathT;
    this.parts.root.rotation.x = THREE.MathUtils.lerp(this.parts.root.rotation.x, 1.3, e * 0.5);
    this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, (Math.random() - 0.5) * 0.3, 0.05);
    this.mesh.position.y = THREE.MathUtils.lerp(this.feetY, 0, e);
  }

  // called once per frame by the game loop with the player's total travelled distance
  advance(travelled) {
    this.worldZ = -travelled;
    this.mesh.position.z = this.worldZ;
  }

  update(delta, speedFactor = 1) {
    // lane tween
    if (this.laneT < 1) {
      this.laneT = Math.min(1, this.laneT + delta / LANE_SWITCH_TIME);
      const e = 1 - Math.pow(1 - this.laneT, 3);
      this.mesh.position.x = THREE.MathUtils.lerp(this.laneFrom, this.laneTo, e);
      this.mesh.rotation.z = Math.sin(this.laneT * Math.PI) * -0.18 * Math.sign(this.laneTo - this.laneFrom || 1);
    } else {
      this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, 0.2);
    }

    if (this.state === 'dead') return;

    this.runTime += delta * (5.5 + speedFactor * 3.5);

    if (this.state === 'jumping') {
      this.jumpT += delta / JUMP_DURATION;
      if (this.jumpT >= 1) {
        this.jumpT = 0;
        this.state = 'running';
        this.feetY = 0;
      } else {
        this.feetY = Math.sin(this.jumpT * Math.PI) * JUMP_HEIGHT;
        this.parts.root.rotation.x = -0.15 * Math.sin(this.jumpT * Math.PI);
      }
    } else {
      this.parts.root.rotation.x = THREE.MathUtils.lerp(this.parts.root.rotation.x, 0, 0.25);
    }

    if (this.state === 'sliding') {
      this.slideT += delta / SLIDE_DURATION;
      if (this.slideT >= 1) {
        this.state = 'running';
        this.slideT = 0;
        this.parts.root.rotation.x = 0;
        this.parts.root.position.y = 0;
      } else {
        const ease = Math.sin(Math.min(this.slideT * 3, 1) * Math.PI / 2);
        this.parts.root.rotation.x = -1.15 * (this.slideT < 0.85 ? ease : (1 - this.slideT) / 0.15);
        this.parts.root.position.y = -0.55 * (this.slideT < 0.85 ? ease : (1 - this.slideT) / 0.15);
      }
    }

    // running limb animation (skip heavy swing while sliding)
    if (this.state !== 'sliding') {
      const swing = Math.sin(this.runTime) * 0.9;
      this.parts.armL.rotation.x = -swing;
      this.parts.armR.rotation.x = swing;
      this.parts.legL.rotation.x = swing;
      this.parts.legR.rotation.x = -swing;
      this.parts.torso.rotation.x = Math.abs(Math.sin(this.runTime)) * 0.04;
      this.mesh.position.y = this.feetY + (this.state === 'running' ? Math.abs(Math.sin(this.runTime * 2)) * 0.05 : 0);
    } else {
      this.mesh.position.y = this.feetY;
    }
  }

  // world-space bounding box used for collision against obstacles / coins
  getBoundingBox() {
    const x = this.mesh.position.x;
    const z = this.worldZ;
    const halfW = 0.42;
    let yMin, yMax;
    if (this.state === 'sliding') {
      yMin = this.feetY + 0.0;
      yMax = this.feetY + 0.85;
    } else {
      yMin = this.feetY + 0.05;
      yMax = this.feetY + 1.95;
    }
    return new THREE.Box3(
      new THREE.Vector3(x - halfW, yMin, z - 0.35),
      new THREE.Vector3(x + halfW, yMax, z + 0.35)
    );
  }
}
