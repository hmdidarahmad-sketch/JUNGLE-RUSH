// Optional real-character upgrade: loads the user-provided Mixamo FBX files
// (fast run / jump / running slide — all three confirmed, by directly
// inspecting each file's binary FBX header and embedded bone names before
// this module was finalized, to share an identical 66-bone "mixamorig:"
// skeleton and to each carry a real "mixamo.com" animation stack alongside
// the usual empty "Take 001" stub) and retargets all three animation clips
// onto one shared skeleton.
//
// This module is entirely optional and defensive on purpose: player.js only
// swaps the procedural rig out for this real character if everything here
// resolves AND passes the validation checks in loadRealCharacter(). If the
// addon fails to load (no network to the three.js CDN, a bad path, a future
// three.js version that changed FBXLoader's export), if a file 404s, or if
// the skeleton/clip shape isn't what we expect, this throws and player.js
// simply keeps the existing procedural character — the game must not break
// just because this enhancement couldn't be verified.
//
// NOTE ON TESTING: this module cannot be exercised in a live browser from
// the sandbox that wrote it (no network access to fetch the three.js module
// or its FBXLoader addon from the CDN at all, even to a local cache — see
// README "Known limitations"). The logic below follows the standard,
// well-documented three.js/Mixamo multi-clip retargeting recipe (same bone
// names across clips -> load one file for mesh+skeleton, lift animations
// out of the other two) and was checked only for ES-module syntax
// correctness and by reading the FBX files' own binary structure, not by
// running it.

import * as THREE from 'three';

const ASSET_BASE = './assets/character/';
const TARGET_HEIGHT = 2.0; // world units; close to the previous procedural rig's visual height

async function loadFBXAsync(loader, url) {
  return await new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function pickRealClip(clips, fallbackName) {
  if (!clips || clips.length === 0) return null;
  // Mixamo FBX exports carry two AnimationStacks: an essentially-empty
  // "Take 001" and the real authored clip named "mixamo.com". Prefer the
  // one actually named that; otherwise fall back to whichever clip is
  // longest (the real clip always has far more duration than the stub).
  let clip = clips.find(c => c.name === 'mixamo.com');
  if (!clip) {
    clip = clips.reduce((best, c) => (!best || c.duration > best.duration ? c : best), null);
  }
  if (clip && fallbackName) clip.name = fallbackName;
  return clip;
}

// Removes baked-in forward/sideways root motion from a Mixamo Hips track so
// the character animates "in place" (the game already moves the world/ground
// past a stationary-on-Z character group), while leaving the natural
// up/down hip bounce intact.
function stripHorizontalRootMotion(clip) {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position')) continue;
    if (!/Hips/i.test(track.name)) continue;
    const values = track.values; // flat [x0,y0,z0, x1,y1,z1, ...]
    const x0 = values[0];
    const z0 = values[2];
    for (let i = 0; i < values.length; i += 3) {
      values[i] = x0;
      values[i + 2] = z0;
    }
  }
}

export async function loadRealCharacter() {
  const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
  const loader = new FBXLoader();

  const [runModel, jumpModel, slideModel] = await Promise.all([
    loadFBXAsync(loader, ASSET_BASE + 'fast_run.fbx'),
    loadFBXAsync(loader, ASSET_BASE + 'jump.fbx'),
    loadFBXAsync(loader, ASSET_BASE + 'running_slide.fbx'),
  ]);

  // --- validate the skeleton we're actually going to keep (runModel's) ---
  let skinnedBody = null;
  let skinnedJoints = null;
  runModel.traverse((o) => {
    if (o.isSkinnedMesh) {
      if (/Joints/i.test(o.name)) skinnedJoints = o;
      else skinnedBody = o;
    }
  });
  if (!skinnedBody || !skinnedBody.skeleton || !skinnedBody.skeleton.bones.length) {
    throw new Error('FBX character: no usable skinned mesh/skeleton found in fast_run.fbx');
  }
  const hasHips = skinnedBody.skeleton.bones.some(b => /Hips$/i.test(b.name));
  if (!hasHips) {
    throw new Error('FBX character: skeleton missing an expected Hips bone — treating as incompatible rig');
  }

  // the bundled joint-visualization mesh (little spheres at every bone) is a
  // Mixamo preview artifact, not part of the character — never render it.
  if (skinnedJoints) skinnedJoints.visible = false;

  const runClip = pickRealClip(runModel.animations, 'run');
  const jumpClip = pickRealClip(jumpModel.animations, 'jump');
  const slideClip = pickRealClip(slideModel.animations, 'slide');
  if (!runClip || !jumpClip || !slideClip || runClip.duration < 0.05 || jumpClip.duration < 0.05 || slideClip.duration < 0.05) {
    throw new Error('FBX character: one or more animation clips are missing or empty');
  }
  // sanity-check skeleton compatibility between files before trusting the
  // retarget: every track the jump/slide clips reference must exist as a
  // bone name in the run skeleton (same rig family), per the user's explicit
  // "verify skeleton compatibility before attaching" requirement.
  const boneNames = new Set(skinnedBody.skeleton.bones.map(b => b.name));
  for (const clip of [jumpClip, slideClip]) {
    for (const track of clip.tracks) {
      const nodeName = track.name.split('.')[0];
      if (!boneNames.has(nodeName)) {
        throw new Error(`FBX character: incompatible rig — bone "${nodeName}" from an animation clip is not present in the base skeleton`);
      }
    }
  }

  stripHorizontalRootMotion(runClip);
  stripHorizontalRootMotion(jumpClip);
  stripHorizontalRootMotion(slideClip);

  // --- normalize scale + ground contact so the model matches the game's
  // existing scale and always has its feet exactly at local y = 0 ---
  const rawBox = new THREE.Box3().setFromObject(runModel);
  const rawHeight = Math.max(0.01, rawBox.max.y - rawBox.min.y);
  const scale = TARGET_HEIGHT / rawHeight;
  runModel.scale.setScalar(scale);
  runModel.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(runModel);
  runModel.position.y -= scaledBox.min.y; // feet to y=0

  // the placeholder body has one material for the whole mesh (no separate
  // skin/clothing regions in this rig), so give it one cohesive "jungle
  // explorer suit" look using the same procedural cloth texture already
  // used elsewhere in the game, rather than guessing at UV regions we can't
  // verify without a 3D viewer.
  if (skinnedBody.material) {
    const mats = Array.isArray(skinnedBody.material) ? skinnedBody.material : [skinnedBody.material];
    for (const mat of mats) {
      mat.roughness = 0.8;
      mat.metalness = 0;
      mat.needsUpdate = true;
    }
  }

  const mixer = new THREE.AnimationMixer(runModel);
  const actions = {
    run: mixer.clipAction(runClip),
    jump: mixer.clipAction(jumpClip),
    slide: mixer.clipAction(slideClip),
  };
  actions.jump.setLoop(THREE.LoopOnce, 1);
  actions.jump.clampWhenFinished = true;
  actions.slide.setLoop(THREE.LoopOnce, 1);
  actions.slide.clampWhenFinished = true;
  actions.run.play();

  return {
    model: runModel,
    mixer,
    actions,
    durations: { run: runClip.duration, jump: jumpClip.duration, slide: slideClip.duration },
    applyClothTexture(texture, roughnessTexture) {
      const mats = Array.isArray(skinnedBody.material) ? skinnedBody.material : [skinnedBody.material];
      for (const mat of mats) {
        if (texture) mat.map = texture;
        if (roughnessTexture) mat.roughnessMap = roughnessTexture;
        mat.needsUpdate = true;
      }
    },
  };
}
