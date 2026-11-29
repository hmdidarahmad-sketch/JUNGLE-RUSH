import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { ObstacleManager } from './obstacles.js';
import { CoinManager } from './coins.js';
import { UI } from './ui.js';
import { AudioManager } from './audio.js';
import { STORAGE_KEY, LEVELS } from './config.js';
import { getQuality } from './quality.js';

// ---------------------------------------------------------------------------
// Save data
// ---------------------------------------------------------------------------
function defaultSave() {
  return { best: 0, coins: 0, unlockedLevels: 1, music: true, sfx: true, volume: 70, graphics: 'medium' };
}
function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const d = defaultSave();
    return {
      best: parsed.best || 0,
      coins: parsed.coins || 0,
      unlockedLevels: Math.min(LEVELS.length, Math.max(1, parsed.unlockedLevels || 1)),
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      volume: typeof parsed.volume === 'number' ? parsed.volume : d.volume,
      graphics: ['low', 'medium', 'high'].includes(parsed.graphics) ? parsed.graphics : d.graphics,
    };
  } catch (e) {
    return defaultSave();
  }
}
function writeSave(save) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch (e) { /* storage unavailable */ }
}

const save = loadSave();

// ---------------------------------------------------------------------------
// Optional post-processing / environment addons, loaded defensively.
// These all come from three.js's own examples/jsm folder via the same CDN
// already used for the engine itself — nothing new is downloaded from
// elsewhere. They're loaded dynamically (rather than static top-of-file
// imports) so that if one of these addon paths ever doesn't resolve for a
// given three.js build, the game still boots and runs on plain rendering
// instead of the whole module failing to load.
// ---------------------------------------------------------------------------
let EffectComposer = null, RenderPass = null, UnrealBloomPass = null,
  SSAOPass = null, OutputPass = null, RoomEnvironment = null;
let postFXAvailable = false;
try {
  const [composerMod, renderMod, bloomMod, ssaoMod, outputMod, envMod] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/SSAOPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
    import('three/addons/environments/RoomEnvironment.js'),
  ]);
  EffectComposer = composerMod.EffectComposer;
  RenderPass = renderMod.RenderPass;
  UnrealBloomPass = bloomMod.UnrealBloomPass;
  SSAOPass = ssaoMod.SSAOPass;
  OutputPass = outputMod.OutputPass;
  RoomEnvironment = envMod.RoomEnvironment;
  postFXAvailable = !!(EffectComposer && RenderPass && UnrealBloomPass && SSAOPass && OutputPass && RoomEnvironment);
} catch (e) {
  console.warn('Post-processing addons unavailable, falling back to plain rendering:', e);
  postFXAvailable = false;
}

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// ACES filmic response + a touch of exposure for a warmer, less "flat-shaded"
// look — this and the environment map below cost nothing extra at runtime
// (no textures downloaded), they just change how existing lights/materials
// are tonemapped and lit.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 300);

// A generic procedurally-rendered "room" environment map, generated once on
// the GPU via PMREMGenerator — gives every MeshStandardMaterial soft,
// plausible reflections/highlights (coins, wet mud, water, eyes) without any
// downloaded HDRI or texture file. Falls back to no environment map (lights
// alone still shade everything correctly) if the addon didn't load.
if (RoomEnvironment) {
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const envRenderTarget = pmremGen.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRenderTarget.texture;
  pmremGen.dispose();
}

let quality = getQuality(save.graphics);
renderer.shadowMap.enabled = quality.shadows;
let composer = null;
let ssaoPass = null;

function buildComposer() {
  composer?.dispose?.();
  composer = null; ssaoPass = null;
  if (!quality.postFX || !postFXAvailable) return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (quality.ssao) {
    ssaoPass = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
    ssaoPass.kernelRadius = 6;
    ssaoPass.minDistance = 0.001;
    ssaoPass.maxDistance = 0.12;
    composer.addPass(ssaoPass);
  }
  if (quality.bloom) {
    const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.28, 0.6, 0.86);
    composer.addPass(bloom);
  }
  composer.addPass(new OutputPass());
}

function applyQuality(name) {
  save.graphics = name;
  quality = getQuality(name);
  renderer.shadowMap.enabled = quality.shadows;
  if (world.sun) {
    world.sun.castShadow = quality.shadows;
    world.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    world.sun.shadow.map?.dispose();
    world.sun.shadow.map = null;
  }
  world.setQuality(name);
  buildComposer();
  resize();
  writeSave(save);
  ui.setGraphicsQuality(name);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // scale back render resolution on small/low-power mobile for performance
  const isSmall = Math.min(w, h) < 500;
  const cap = isSmall ? Math.min(quality.pixelRatioCap, 1.5) : quality.pixelRatioCap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
  composer?.setSize?.(w, h);
  ssaoPass?.setSize?.(w, h);
}
window.addEventListener('resize', resize);
buildComposer();
resize();

// ---------------------------------------------------------------------------
// Game systems
// ---------------------------------------------------------------------------
const ui = new UI();
const audio = new AudioManager();
audio.musicOn = save.music;
audio.sfxOn = save.sfx;
audio.volume = save.volume / 100;

const world = new World(scene, save.graphics);
const player = new Player(scene);
const coinManager = new CoinManager(scene);
const obstacleManager = new ObstacleManager(scene, (freeLanes, z) => {
  if (freeLanes.length > 0 && Math.random() < 0.75) {
    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    coinManager.spawnTrail(lane, z, 3 + Math.floor(Math.random() * 3), 0.9, 1.0);
  }
});

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const STATE = {
  MENU: 'menu', LEVEL_SELECT: 'level_select', PLAYING: 'playing',
  PAUSED: 'paused', LEVEL_COMPLETE: 'level_complete', GAMEOVER: 'gameover',
};
let state = STATE.MENU;
let currentLevel = LEVELS[0];

let distance = 0;
let coinsThisRun = 0;
let elapsedPlaying = 0;
let gameOverTimer = 0;
let pendingGameOver = false;
let pendingLevelComplete = false;
let levelCompleteTimer = 0;

function currentSpeed() {
  return Math.min(currentLevel.maxSpeed, currentLevel.baseSpeed + elapsedPlaying * currentLevel.speedRamp);
}
function speedFactor() {
  const span = currentLevel.maxSpeed - currentLevel.baseSpeed;
  return span > 0 ? (currentSpeed() - currentLevel.baseSpeed) / span : 0;
}
function currentScore() {
  return Math.floor(distance) * 1 + coinsThisRun * 5;
}

function resetRun(level) {
  currentLevel = level;
  distance = 0;
  coinsThisRun = 0;
  elapsedPlaying = 0;
  gameOverTimer = 0;
  pendingGameOver = false;
  pendingLevelComplete = false;
  levelCompleteTimer = 0;
  player.reset();
  world.reset();
  obstacleManager.density = level.obstacleDensity;
  obstacleManager.reset();
  coinManager.reset();
}

function startLevel(level) {
  audio.unlock();
  resetRun(level);
  state = STATE.PLAYING;
  ui.showHud();
  ui.updateHudLevel(level);
}

function goToMenu() {
  state = STATE.MENU;
  player.standIdle();
  ui.showMenu(save.best, save.coins);
}

function goToLevelSelect() {
  state = STATE.LEVEL_SELECT;
  player.standIdle();
  ui.showLevelSelect(LEVELS, save.unlockedLevels, (level) => startLevel(level));
}

function endGame() {
  state = STATE.GAMEOVER;
  const score = currentScore();
  const isNewBest = score > save.best;
  if (isNewBest) save.best = score;
  save.coins += coinsThisRun;
  writeSave(save);
  ui.showGameOver({ score, distance, coins: coinsThisRun, best: save.best, isNewBest });
}

function completeLevel() {
  state = STATE.LEVEL_COMPLETE;
  player.standIdle();
  const score = currentScore();
  save.coins += coinsThisRun;
  if (score > save.best) save.best = score;
  const nextIndex = currentLevel.id + 1;
  const unlockedNext = nextIndex < LEVELS.length && nextIndex + 1 > save.unlockedLevels;
  if (unlockedNext) save.unlockedLevels = nextIndex + 1;
  writeSave(save);
  const nextLevel = LEVELS[nextIndex] || null;
  ui.showLevelComplete({
    levelName: currentLevel.name, score, distance, coins: coinsThisRun,
    unlockedNext, nextLevel,
  }, {
    onNext: nextLevel ? () => startLevel(nextLevel) : null,
    onReplay: () => startLevel(currentLevel),
    onLevelSelect: goToLevelSelect,
  });
}

function togglePause() {
  if (state === STATE.PLAYING) {
    state = STATE.PAUSED;
    ui.showPause();
  } else if (state === STATE.PAUSED) {
    state = STATE.PLAYING;
    ui.hidePause();
  }
}

// ---------------------------------------------------------------------------
// Input: keyboard
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (state === STATE.PLAYING) {
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': player.moveLeft(); break;
      case 'ArrowRight': case 'KeyD': player.moveRight(); break;
      case 'ArrowUp': case 'KeyW': case 'Space': player.jump(); audio.playJump(); e.preventDefault(); break;
      case 'ArrowDown': case 'KeyS': player.slide(); audio.playSlide(); break;
      case 'Escape': togglePause(); break;
    }
  } else if (state === STATE.PAUSED) {
    if (e.code === 'Escape') togglePause();
  } else if (state === STATE.MENU) {
    if (e.code === 'Space' || e.code === 'Enter') goToLevelSelect();
  }
});

// ---------------------------------------------------------------------------
// Input: touch swipes
// ---------------------------------------------------------------------------
const touchLayer = document.getElementById('touch-layer');
let touchStart = null;
const SWIPE_THRESHOLD = 32;

touchLayer.addEventListener('pointerdown', (e) => {
  touchStart = { x: e.clientX, y: e.clientY, t: performance.now() };
});
touchLayer.addEventListener('pointerup', (e) => {
  if (!touchStart) return;
  const dx = e.clientX - touchStart.x;
  const dy = e.clientY - touchStart.y;
  touchStart = null;
  if (state !== STATE.PLAYING) return;
  if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0) player.moveRight(); else player.moveLeft();
  } else {
    if (dy < 0) { player.jump(); audio.playJump(); }
    else { player.slide(); audio.playSlide(); }
  }
});

// ---------------------------------------------------------------------------
// UI button wiring
// ---------------------------------------------------------------------------
ui.el.btnPlay.addEventListener('click', goToLevelSelect);
ui.el.btnSettings.addEventListener('click', () => ui.showSettings());
ui.el.btnSettingsBack.addEventListener('click', () => ui.hideSettings());
ui.el.btnLevelSelectBack.addEventListener('click', goToMenu);
ui.el.btnPause.addEventListener('click', togglePause);
ui.el.btnResume.addEventListener('click', togglePause);
ui.el.btnRestartPause.addEventListener('click', () => { ui.hidePause(); startLevel(currentLevel); });
ui.el.btnLevelSelectPause.addEventListener('click', () => { ui.hidePause(); goToLevelSelect(); });
ui.el.btnMenuPause.addEventListener('click', () => { ui.hidePause(); goToMenu(); });
ui.el.btnRestart.addEventListener('click', () => startLevel(currentLevel));
ui.el.btnLevelSelectOver.addEventListener('click', goToLevelSelect);
ui.el.btnMenu.addEventListener('click', goToMenu);

ui.el.toggleMusic.checked = save.music;
ui.el.toggleSfx.checked = save.sfx;
ui.el.volumeSlider.value = save.volume;
ui.el.toggleMusic.addEventListener('change', (e) => {
  save.music = e.target.checked; audio.setMusicOn(save.music); writeSave(save);
});
ui.el.toggleSfx.addEventListener('change', (e) => {
  save.sfx = e.target.checked; audio.setSfxOn(save.sfx); writeSave(save);
});
ui.el.volumeSlider.addEventListener('input', (e) => {
  save.volume = Number(e.target.value); audio.setVolume(save.volume / 100); writeSave(save);
});

ui.setGraphicsQuality(save.graphics);
ui.onGraphicsChange((name) => applyQuality(name));

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === STATE.PLAYING) togglePause();
});

// ---------------------------------------------------------------------------
// Camera rigs: chase camera during gameplay, slow orbiting showcase on menus
// ---------------------------------------------------------------------------
const camOffset = new THREE.Vector3(0, 4.3, 7.6);
const camLookAhead = 6;
let camCurrentX = 0;

function updateChaseCamera(delta) {
  const targetX = player.mesh.position.x * 0.5; // camera trails lane changes a bit, doesn't fully commit
  camCurrentX = THREE.MathUtils.lerp(camCurrentX, targetX, Math.min(1, delta * 6));
  const pz = player.worldZ;
  camera.position.set(camCurrentX, camOffset.y + Math.max(0, player.feetY) * 0.3, pz + camOffset.z);
  const lookTarget = new THREE.Vector3(player.mesh.position.x * 0.3, 1.4, pz - camLookAhead);
  camera.lookAt(lookTarget);
}

let showcaseAngle = 0;
function updateShowcaseCamera(delta) {
  showcaseAngle += delta * 0.22;
  const cx = player.mesh.position.x;
  const cz = player.mesh.position.z;
  const radius = 3.4;
  camera.position.set(
    cx + Math.sin(showcaseAngle) * 0.9,
    1.55 + Math.sin(showcaseAngle * 0.6) * 0.06,
    cz + radius
  );
  camera.lookAt(cx, 1.25, cz);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();

function checkCollisions() {
  const pBox = player.getBoundingBox();
  const nearby = obstacleManager.nearby(distance, 5.5);
  for (const ob of nearby) {
    if (pBox.intersectsBox(ob.box)) return true;
  }
  return false;
}

function animate() {
  requestAnimationFrame(animate);
  const rawDelta = clock.getDelta();
  const delta = Math.min(rawDelta, 1 / 30); // clamp for tab-switch / lag spikes

  if (state === STATE.PLAYING) {
    if (!pendingGameOver && !pendingLevelComplete) {
      elapsedPlaying += delta;
      const speed = currentSpeed();
      distance += speed * delta;

      player.advance(distance);
      player.update(delta, speedFactor());

      world.update(distance, delta);
      obstacleManager.update(distance);
      coinManager.update(delta, distance);

      const collected = coinManager.collect(player.getBoundingBox());
      if (collected > 0) { coinsThisRun += collected; audio.playCoin(); }

      if (player.state !== 'dead' && checkCollisions()) {
        player.die();
        audio.playCollision();
        pendingGameOver = true;
        gameOverTimer = 0.6;
      } else if (distance >= currentLevel.targetDistance) {
        pendingLevelComplete = true;
        levelCompleteTimer = 0.5;
      }

      audio.update(delta, player.state === 'running', speedFactor());
      ui.updateHud(currentScore(), distance, coinsThisRun, currentLevel.targetDistance);
    } else if (pendingGameOver) {
      // world is frozen in place while the stumble/fall plays out
      player.updateDeath(delta);
      gameOverTimer -= delta;
      if (gameOverTimer <= 0) endGame();
    } else {
      levelCompleteTimer -= delta;
      if (levelCompleteTimer <= 0) completeLevel();
    }
    updateChaseCamera(delta);
  } else if (state === STATE.MENU || state === STATE.LEVEL_SELECT || state === STATE.LEVEL_COMPLETE) {
    player.update(delta, 0);
    updateShowcaseCamera(delta);
  } else {
    // paused / gameover: hold the last chase-camera framing, keep idle secondary motion still
    updateChaseCamera(0);
  }

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function boot() {
  ui.setLoading(1, 'Ready!');
  setTimeout(() => {
    ui.hideLoading();
    goToMenu();
    animate();
  }, 300);
}

// fake a short progressive loading bar since all assets are procedural/instant
let p = 0;
const loadTimer = setInterval(() => {
  p += 0.18 + Math.random() * 0.22;
  if (p >= 1) { p = 1; clearInterval(loadTimer); boot(); }
  ui.setLoading(p, p < 0.5 ? 'Growing trees...' : p < 0.85 ? 'Placing coins...' : 'Almost there...');
}, 90);
