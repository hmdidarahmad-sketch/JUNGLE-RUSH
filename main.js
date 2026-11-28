import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { ObstacleManager } from './obstacles.js';
import { CoinManager } from './coins.js';
import { UI } from './ui.js';
import { AudioManager } from './audio.js';
import {
  BASE_SPEED, MAX_SPEED, SPEED_RAMP, STORAGE_KEY,
} from './config.js';

// ---------------------------------------------------------------------------
// Save data
// ---------------------------------------------------------------------------
function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { best: 0, coins: 0, music: true, sfx: true, volume: 70 };
    const parsed = JSON.parse(raw);
    return {
      best: parsed.best || 0,
      coins: parsed.coins || 0,
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      volume: typeof parsed.volume === 'number' ? parsed.volume : 70,
    };
  } catch (e) {
    return { best: 0, coins: 0, music: true, sfx: true, volume: 70 };
  }
}
function writeSave(save) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch (e) { /* storage unavailable */ }
}

const save = loadSave();

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 300);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // scale back render resolution on small/low-power mobile for performance
  const isSmall = Math.min(w, h) < 500;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 2));
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Game systems
// ---------------------------------------------------------------------------
const ui = new UI();
const audio = new AudioManager();
audio.musicOn = save.music;
audio.sfxOn = save.sfx;
audio.volume = save.volume / 100;

const world = new World(scene);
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
const STATE = { MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused', GAMEOVER: 'gameover' };
let state = STATE.MENU;

let distance = 0;
let coinsThisRun = 0;
let elapsedPlaying = 0;
let gameOverTimer = 0;
let pendingGameOver = false;

function currentSpeed() {
  return Math.min(MAX_SPEED, BASE_SPEED + elapsedPlaying * SPEED_RAMP);
}
function speedFactor() {
  return (currentSpeed() - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
}
function currentScore() {
  return Math.floor(distance) * 1 + coinsThisRun * 5;
}

function resetRun() {
  distance = 0;
  coinsThisRun = 0;
  elapsedPlaying = 0;
  gameOverTimer = 0;
  pendingGameOver = false;
  player.reset();
  world.reset();
  obstacleManager.reset();
  coinManager.reset();
}

function startGame() {
  audio.unlock();
  resetRun();
  state = STATE.PLAYING;
  ui.showHud();
}

function goToMenu() {
  state = STATE.MENU;
  ui.showMenu(save.best, save.coins);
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
    if (e.code === 'Space' || e.code === 'Enter') startGame();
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
ui.el.btnPlay.addEventListener('click', startGame);
ui.el.btnSettings.addEventListener('click', () => ui.showSettings());
ui.el.btnSettingsBack.addEventListener('click', () => ui.hideSettings());
ui.el.btnPause.addEventListener('click', togglePause);
ui.el.btnResume.addEventListener('click', togglePause);
ui.el.btnRestartPause.addEventListener('click', () => { ui.hidePause(); startGame(); });
ui.el.btnMenuPause.addEventListener('click', () => { ui.hidePause(); goToMenu(); });
ui.el.btnRestart.addEventListener('click', startGame);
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

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === STATE.PLAYING) togglePause();
});

// ---------------------------------------------------------------------------
// Camera chase rig
// ---------------------------------------------------------------------------
const camOffset = new THREE.Vector3(0, 4.3, 7.6);
const camLookAhead = 6;
let camCurrentX = 0;

function updateCamera(delta) {
  const targetX = player.mesh.position.x * 0.5; // camera trails lane changes a bit, doesn't fully commit
  camCurrentX = THREE.MathUtils.lerp(camCurrentX, targetX, Math.min(1, delta * 6));
  const pz = player.worldZ;
  camera.position.set(camCurrentX, camOffset.y + Math.max(0, player.feetY) * 0.3, pz + camOffset.z);
  const lookTarget = new THREE.Vector3(player.mesh.position.x * 0.3, 1.4, pz - camLookAhead);
  camera.lookAt(lookTarget);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let obstacleBoxesCache = [];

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
    if (!pendingGameOver) {
      elapsedPlaying += delta;
      const speed = currentSpeed();
      distance += speed * delta;

      player.advance(distance);
      player.update(delta, speedFactor());

      world.update(distance);
      obstacleManager.update(distance);
      coinManager.update(delta, distance);

      const collected = coinManager.collect(player.getBoundingBox());
      if (collected > 0) { coinsThisRun += collected; audio.playCoin(); }

      if (player.state !== 'dead' && checkCollisions()) {
        player.die();
        audio.playCollision();
        pendingGameOver = true;
        gameOverTimer = 0.6;
      }

      audio.update(delta, player.state === 'running', speedFactor());
      ui.updateHud(currentScore(), distance, coinsThisRun);
    } else {
      // world is frozen in place while the stumble/fall plays out
      player.updateDeath(delta);
      gameOverTimer -= delta;
      if (gameOverTimer <= 0) endGame();
    }
  }

  updateCamera(delta);
  renderer.render(scene, camera);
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
