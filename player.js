// Procedural 3D explorer character: jointed limbs, idle showcase pose,
// lane movement, jump, slide, and a natural running gait.
import * as THREE from 'three';
import { LANE_X, LANE_SWITCH_TIME, JUMP_DURATION, JUMP_HEIGHT, SLIDE_DURATION } from './config.js';
import { buildClothTextureSet, buildSkinTextureSet, buildWoodTextureSet } from './textures.js';
import { loadRealCharacter } from './characterFBX.js';

// Tiny on-screen self-diagnostic badge: whether the real FBX character ended
// up active is otherwise only visible in the browser console, which most
// players (especially on a phone) never open. This shows a small,
// non-interactive label in the corner for a few seconds on load so it can be
// confirmed just by looking at the screen — e.g. after re-uploading the
// assets/character/ folder, this is the fastest way to tell whether it
// actually took effect without needing devtools.
function showCharacterModeBadge(text, color) {
  try {
    let el = document.getElementById('character-mode-badge');
    if (!el) {
      el = document.createElement('div');
      el.id = 'character-mode-badge';
      el.style.cssText = `
        position:fixed; left:10px; bottom:10px; z-index:9999;
        font: 12px/1.4 system-ui, sans-serif; color:#fff; background:rgba(0,0,0,0.55);
        padding:4px 9px; border-radius:6px; pointer-events:none; transition:opacity 0.6s;
      `;
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.borderLeft = `4px solid ${color}`;
    el.style.opacity = '1';
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => { el.style.opacity = '0'; }, 6000);
  } catch (e) { /* non-essential UI, never let this break the game */ }
}

// Built once and reused — the game only ever creates one Player, but caching
// here keeps the pattern consistent with world.js/obstacles.js and makes a
// future second-character case (e.g. a ghost racer) cheap.
let cachedSets = null;
function characterTextureSets() {
  if (cachedSets) return cachedSets;
  cachedSets = {
    skin: buildSkinTextureSet(1, [217, 160, 102]),
    shirt: buildClothTextureSet(2, [63, 107, 58], [40, 70, 36]),
    shirtDark: buildClothTextureSet(3, [47, 85, 48], [28, 55, 30]),
    pants: buildClothTextureSet(4, [74, 58, 40], [48, 38, 26]),
    leather: buildWoodTextureSet(6, false), // reused as a generic worn-leather grain
    scarf: buildClothTextureSet(5, [181, 84, 46], [120, 55, 30]),
  };
  return cachedSets;
}

function buildCharacter() {
  const group = new THREE.Group();
  const tex = characterTextureSets();

  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.75, map: tex.skin.map, roughnessMap: tex.skin.roughnessMap });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.7, map: tex.shirt.map, roughnessMap: tex.shirt.roughnessMap });
  const shirtDark = new THREE.MeshStandardMaterial({ color: 0x2f5530, roughness: 0.75, map: tex.shirtDark.map, roughnessMap: tex.shirtDark.roughnessMap });
  const pants = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.8, map: tex.pants.map, roughnessMap: tex.pants.roughnessMap });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.65, map: tex.leather.map, normalMap: tex.leather.normalMap });
  const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8, map: tex.leather.map, normalMap: tex.leather.normalMap });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85, map: tex.leather.map, normalMap: tex.leather.normalMap });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2c2117, roughness: 0.75, map: tex.leather.map, normalMap: tex.leather.normalMap });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x24170c, roughness: 0.4 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.8 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.7, map: tex.leather.map, normalMap: tex.leather.normalMap });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.6, roughness: 0.3 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb5542e, roughness: 0.75, map: tex.scarf.map, roughnessMap: tex.scarf.roughnessMap });

  const root = new THREE.Group();
  group.add(root);

  // ---- hips (base of the whole figure; everything else hangs from here) ----
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const hipBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), pants);
  hipBlock.castShadow = true;
  hips.add(hipBlock);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 6, 16), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.08;
  hips.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), buckleMat);
  buckle.position.set(0, 0.08, 0.21);
  hips.add(buckle);

  // ---- spine / torso ----
  const spine = new THREE.Group();
  spine.position.y = 0.16;
  hips.add(spine);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.42, 4, 8), shirt);
  torso.position.y = 0.37;
  torso.castShadow = true;
  spine.add(torso);

  // chest pocket detail + shirt placket
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.02), shirtDark);
  placket.position.set(0, 0.37, 0.25);
  spine.add(placket);
  const pocketL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.02), shirtDark);
  pocketL.position.set(0.14, 0.3, 0.25);
  spine.add(pocketL);

  // scarf around the neck
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 12), scarfMat);
  scarf.rotation.x = Math.PI / 2.3;
  scarf.position.y = 0.66;
  spine.add(scarf);

  // backpack sits on the side facing the chase camera (character's back)
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.42, 0.3);
  const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.2), bagMat);
  bagBody.castShadow = true;
  backpack.add(bagBody);
  const bagPocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), bagMat);
  bagPocket.position.set(0, -0.1, 0.12);
  backpack.add(bagPocket);
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.04), bagMat);
    strap.position.set(side * 0.16, 0.12, -0.05);
    strap.rotation.x = 0.15;
    backpack.add(strap);
  }
  spine.add(backpack);

  // ---- neck + head ----
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 8), skin);
  neck.position.y = 0.72;
  spine.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.84;
  spine.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skin);
  skull.castShadow = true;
  head.add(skull);

  // face: eyes + brows + a small nose so the character reads as "someone", not a blank ball
  for (const side of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfaf6ee, roughness: 0.3 }));
    eyeWhite.position.set(side * 0.08, 0.02, -0.185);
    head.add(eyeWhite);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    pupil.position.set(side * 0.08, 0.02, -0.205);
    head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), browMat);
    brow.position.set(side * 0.08, 0.075, -0.18);
    brow.rotation.z = side * 0.15;
    head.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 6), skin);
  nose.rotation.x = Math.PI / 2.1;
  nose.position.set(0, -0.03, -0.205);
  head.add(nose);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
  jaw.rotation.x = Math.PI;
  jaw.position.set(0, -0.09, 0);
  head.add(jaw);

  // hat
  const hatGroup = new THREE.Group();
  hatGroup.position.y = 0.1;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 16), hatMat);
  hatBrim.position.y = 0.1;
  hatGroup.add(hatBrim);
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.17, 16), hatMat);
  hatTop.position.y = 0.2;
  hatGroup.add(hatTop);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.045, 16), hatBandMat);
  hatBand.position.y = 0.13;
  hatGroup.add(hatBand);
  head.add(hatGroup);

  // ---- arms: shoulder -> upper arm -> elbow -> forearm -> hand ----
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 0.6, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), shirt);
    upperArm.position.y = -0.16;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 4, 8), skin);
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), skin);
    hand.position.y = -0.28;
    elbow.add(hand);

    return { shoulder, elbow };
  }
  const armL = makeArm(1);
  const armR = makeArm(-1);
  spine.add(armL.shoulder, armR.shoulder);

  // ---- legs: hip -> thigh -> knee -> shin -> boot ----
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 4, 8), pants);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.34;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), pants);
    shin.position.y = -0.16;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Group();
    boot.position.y = -0.32;
    const bootMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.24), bootMat);
    bootMesh.position.z = 0.04;
    bootMesh.castShadow = true;
    boot.add(bootMesh);
    knee.add(boot);

    return { hip, knee, boot };
  }
  const legL = makeLeg(1);
  const legR = makeLeg(-1);
  hips.add(legL.hip, legR.hip);

  return {
    group, root, hips, spine, head, torso, backpack,
    armL, armR, legL, legR,
  };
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

    this.state = 'idle'; // idle | running | jumping | sliding | dead
    this.jumpT = 0;
    this.slideT = 0;
    this.runTime = 0;
    this.idleTime = Math.random() * 10;
    this.feetY = 0;
    this.squashT = 0; // 0..1 decaying landing squash

    this.mesh.position.set(LANE_X[1], 0, 0);
    this.worldZ = 0;

    // Optional real-character upgrade (user-provided Mixamo FBX assets). This
    // never blocks or alters the procedural character above, which stays
    // fully active as the fallback: if this fails for any reason (no network
    // to the three.js addon CDN, a bad file, an incompatible rig), useReal
    // simply stays false forever and nothing about existing gameplay changes.
    this.useReal = false;
    this.real = null;
    this._wantState = 'run';
    this._tryUpgradeToRealCharacter();
  }

  async _tryUpgradeToRealCharacter() {
    try {
      const real = await loadRealCharacter();
      const tex = characterTextureSets();
      real.applyClothTexture(tex.shirt.map, tex.shirt.roughnessMap);
      this.real = real;
      this.parts.root.visible = false;
      this.mesh.add(real.model);
      this.useReal = true;
      console.info('[player] real FBX character loaded and active (run/jump/slide).');
      showCharacterModeBadge('3D Character: ON (FBX)', '#2e7d32');
    } catch (err) {
      // Expected in any environment without access to the three.js CDN, and
      // also the deliberate fallback path for an incompatible rig — the
      // procedural character (already visible) simply remains in use.
      console.warn('[player] real FBX character unavailable, using procedural character:', err && err.message ? err.message : err);
      showCharacterModeBadge('3D Character: OFF (check assets/character/*.fbx)', '#8a4b1f');
    }
  }

  reset() {
    this.lane = 1; this.targetLane = 1;
    this.laneFrom = LANE_X[1]; this.laneTo = LANE_X[1]; this.laneT = 1;
    this.state = 'running';
    this.jumpT = 0; this.slideT = 0; this.runTime = 0; this.feetY = 0; this.squashT = 0;
    this.worldZ = 0;
    this.mesh.position.set(LANE_X[1], 0, 0);
    this.mesh.scale.set(1, 1, 1);
    this.parts.root.rotation.set(0, 0, 0);
    this.parts.root.position.set(0, 0, 0);
    this.mesh.rotation.z = 0;
    if (this.useReal && this.real) {
      this.real.model.rotation.set(0, 0, 0);
      this._wantState = 'run';
      this.real.actions.run.reset().play();
      this.real.actions.jump.stop();
      this.real.actions.slide.stop();
    }
  }

  // used on the main menu / level-select screens: character stands facing the
  // camera with a calm idle animation instead of running
  standIdle() {
    this.state = 'idle';
    this.jumpT = 0; this.slideT = 0; this.feetY = 0; this.squashT = 0;
    this.mesh.position.set(LANE_X[1], 0, this.mesh.position.z);
    this.mesh.scale.set(1, 1, 1);
    this.parts.root.rotation.set(0, Math.PI, 0); // face the camera
    this.mesh.rotation.z = 0;
    if (this.useReal && this.real) this.real.model.rotation.set(0, Math.PI, 0);
  }

  moveLeft() {
    if (this.state !== 'running' && this.state !== 'jumping' && this.state !== 'sliding') return;
    if (this.targetLane > 0) this._setLane(this.targetLane - 1);
  }
  moveRight() {
    if (this.state !== 'running' && this.state !== 'jumping' && this.state !== 'sliding') return;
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
    const tiltTarget = this.useReal && this.real ? this.real.model : this.parts.root;
    tiltTarget.rotation.x = THREE.MathUtils.lerp(tiltTarget.rotation.x, 1.3, e * 0.5);
    this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, (Math.random() - 0.5) * 0.3, 0.05);
    this.mesh.position.y = THREE.MathUtils.lerp(this.feetY, 0, e);
  }

  // called once per frame by the game loop with the player's total travelled distance
  advance(travelled) {
    this.worldZ = -travelled;
    this.mesh.position.z = this.worldZ;
  }

  update(delta, speedFactor = 1) {
    if (this.state === 'idle') {
      this._updateIdle(delta);
      return;
    }

    // lane tween
    if (this.laneT < 1) {
      this.laneT = Math.min(1, this.laneT + delta / LANE_SWITCH_TIME);
      const e = 1 - Math.pow(1 - this.laneT, 3);
      this.mesh.position.x = THREE.MathUtils.lerp(this.laneFrom, this.laneTo, e);
      this.mesh.rotation.z = Math.sin(this.laneT * Math.PI) * -0.22 * Math.sign(this.laneTo - this.laneFrom || 1);
      this.mesh.rotation.y = THREE.MathUtils.lerp(0, Math.sign(this.laneTo - this.laneFrom || 1) * -0.18, Math.sin(this.laneT * Math.PI));
    } else {
      this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, 0.2);
      this.mesh.rotation.y = THREE.MathUtils.lerp(this.mesh.rotation.y, 0, 0.2);
    }

    if (this.state === 'dead') return;

    const cadence = 5.3 + speedFactor * 3.2;
    this.runTime += delta * cadence;

    if (this.squashT > 0) this.squashT = Math.max(0, this.squashT - delta / 0.22);

    if (this.state === 'jumping') {
      this.jumpT += delta / JUMP_DURATION;
      if (this.jumpT >= 1) {
        this.jumpT = 0;
        this.state = 'running';
        this.feetY = 0;
        this.squashT = 1; // trigger a landing squash
      } else {
        this.feetY = Math.sin(this.jumpT * Math.PI) * JUMP_HEIGHT;
        if (!this.useReal) {
          this.parts.root.rotation.x = -0.22 * Math.sin(this.jumpT * Math.PI);
          // tuck knees up mid-air for a believable jump shape
          const tuck = Math.sin(this.jumpT * Math.PI);
          this.parts.legL.hip.rotation.x = -0.5 * tuck;
          this.parts.legR.hip.rotation.x = -0.5 * tuck;
          this.parts.legL.knee.rotation.x = 1.1 * tuck;
          this.parts.legR.knee.rotation.x = 1.1 * tuck;
          this.parts.armL.shoulder.rotation.x = -0.6 * tuck;
          this.parts.armR.shoulder.rotation.x = -0.6 * tuck;
        }
      }
    } else if (!this.useReal) {
      this.parts.root.rotation.x = THREE.MathUtils.lerp(this.parts.root.rotation.x, 0, 0.25);
    }

    if (this.state === 'sliding') {
      this.slideT += delta / SLIDE_DURATION;
      if (this.slideT >= 1) {
        this.state = 'running';
        this.slideT = 0;
        if (!this.useReal) {
          this.parts.root.rotation.x = 0;
          this.parts.root.position.y = 0;
        }
      } else if (!this.useReal) {
        const ease = Math.sin(Math.min(this.slideT * 3, 1) * Math.PI / 2);
        const curl = (this.slideT < 0.85 ? ease : (1 - this.slideT) / 0.15);
        this.parts.root.rotation.x = -1.2 * curl;
        this.parts.root.position.y = -0.55 * curl;
        // legs tuck under, arms trail back, for a believable slide silhouette
        this.parts.legL.hip.rotation.x = 0.9 * curl;
        this.parts.legR.hip.rotation.x = 0.5 * curl;
        this.parts.legL.knee.rotation.x = 1.3 * curl;
        this.parts.legR.knee.rotation.x = 0.7 * curl;
        this.parts.armL.shoulder.rotation.x = -0.9 * curl;
        this.parts.armR.shoulder.rotation.x = -0.9 * curl;
        this.parts.armL.elbow.rotation.x = 0.6 * curl;
        this.parts.armR.elbow.rotation.x = 0.6 * curl;
      }
    }

    // real-character animation: cross-fade the matching retargeted Mixamo
    // clip whenever the gameplay state changes, and keep its own clip's
    // playback speed locked to the exact gameplay-driven duration
    // (JUMP_DURATION / SLIDE_DURATION) so the pose always stays in sync with
    // jumpT/slideT — never sync is lost, never a frozen or runaway pose.
    if (this.useReal && this.real) {
      const a = this.real.actions;
      if (this.state === 'jumping' && this._wantState !== 'jump') {
        this._wantState = 'jump';
        a.jump.reset();
        a.jump.timeScale = this.real.durations.jump / JUMP_DURATION;
        a.jump.play();
        a.run.crossFadeTo(a.jump, 0.1, false);
      } else if (this.state === 'sliding' && this._wantState !== 'slide') {
        this._wantState = 'slide';
        a.slide.reset();
        a.slide.timeScale = this.real.durations.slide / SLIDE_DURATION;
        a.slide.play();
        a.run.crossFadeTo(a.slide, 0.1, false);
        a.jump.crossFadeTo(a.slide, 0.1, false);
      } else if (this.state === 'running' && this._wantState !== 'run') {
        this._wantState = 'run';
        a.run.reset();
        a.run.timeScale = 0.75 + speedFactor * 0.5;
        a.run.play();
        a.jump.crossFadeTo(a.run, 0.15, false);
        a.slide.crossFadeTo(a.run, 0.15, false);
      } else if (this.state === 'running') {
        a.run.timeScale = 0.75 + speedFactor * 0.5;
      }
      this.real.mixer.update(delta);
    }

    // running gait animation (skipped while sliding, which poses the limbs itself above)
    if (this.state !== 'sliding') {
      if (!this.useReal) {
        const rightPhase = this.runTime;
        const leftPhase = this.runTime + Math.PI;

        // legs: hip swing + knee bend (knee flexes during the forward lift, straightens on push-off)
        this.parts.legR.hip.rotation.x = Math.sin(rightPhase) * 0.85;
        this.parts.legL.hip.rotation.x = Math.sin(leftPhase) * 0.85;
        this.parts.legR.knee.rotation.x = Math.max(0, Math.sin(rightPhase + Math.PI * 0.55)) * 1.25;
        this.parts.legL.knee.rotation.x = Math.max(0, Math.sin(leftPhase + Math.PI * 0.55)) * 1.25;

        // arms: opposite-leg swing with elbow flex on the backswing
        const armRPhase = leftPhase, armLPhase = rightPhase;
        this.parts.armR.shoulder.rotation.x = Math.sin(armRPhase) * 0.75;
        this.parts.armL.shoulder.rotation.x = Math.sin(armLPhase) * 0.75;
        this.parts.armR.elbow.rotation.x = 0.35 + Math.max(0, -Math.sin(armRPhase)) * 0.55;
        this.parts.armL.elbow.rotation.x = 0.35 + Math.max(0, -Math.sin(armLPhase)) * 0.55;

        // torso: forward lean + counter-rotation twist + vertical bob
        const leanTarget = this.state === 'running' ? 0.12 + speedFactor * 0.08 : 0;
        this.parts.spine.rotation.x = THREE.MathUtils.lerp(this.parts.spine.rotation.x, leanTarget, 0.15);
        this.parts.hips.rotation.y = Math.sin(this.runTime) * 0.1;
        this.parts.spine.rotation.y = -Math.sin(this.runTime) * 0.06;
        this.parts.head.rotation.y = Math.sin(this.runTime) * -0.04;
      }

      const bob = this.state === 'running' ? Math.abs(Math.sin(this.runTime * 2)) * 0.06 : 0;
      const squash = this.squashT > 0 ? this.squashT : 0;
      this.mesh.position.y = this.feetY + bob;
      if (!this.useReal) {
        this.mesh.scale.set(1 + squash * 0.12, 1 - squash * 0.22, 1 + squash * 0.12);
      }
    } else {
      this.mesh.position.y = this.feetY;
    }
  }

  _updateIdle(delta) {
    this.idleTime += delta;
    const t = this.idleTime;

    if (this.useReal && this.real) {
      // gentle slow-motion run loop in place of the procedural breathing pose
      this.real.mixer.update(delta * 0.35);
      this.mesh.position.y = Math.sin(t * 1.3) * 0.008;
      return;
    }
    // gentle breathing + weight shift + a little head-turn, so the character
    // looks alive while standing on the menu rather than frozen mid-stride
    this.parts.spine.rotation.x = Math.sin(t * 1.3) * 0.02;
    this.parts.spine.position.y = 0.16 + Math.sin(t * 1.3) * 0.006;
    this.parts.hips.rotation.z = Math.sin(t * 0.6) * 0.025;
    this.parts.head.rotation.y = Math.sin(t * 0.35) * 0.2;
    this.parts.head.rotation.x = Math.sin(t * 0.5 + 1) * 0.05;

    this.parts.armL.shoulder.rotation.x = Math.sin(t * 1.3 + 0.4) * 0.05;
    this.parts.armR.shoulder.rotation.x = Math.sin(t * 1.3) * 0.05;
    this.parts.armL.elbow.rotation.x = 0.18 + Math.sin(t * 1.3) * 0.03;
    this.parts.armR.elbow.rotation.x = 0.18 + Math.sin(t * 1.3 + 0.4) * 0.03;

    this.parts.legL.hip.rotation.x = 0;
    this.parts.legR.hip.rotation.x = 0;
    this.parts.legL.knee.rotation.x = 0.05;
    this.parts.legR.knee.rotation.x = 0.05;

    this.mesh.position.y = Math.sin(t * 1.3) * 0.008;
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
