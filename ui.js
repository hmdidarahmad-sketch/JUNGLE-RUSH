// DOM-based UI: menu, level select, HUD, pause, level complete, game over, settings.
export class UI {
  constructor() {
    this.el = {
      loading: document.getElementById('loading-screen'),
      loaderFill: document.getElementById('loader-fill'),
      loaderText: document.getElementById('loader-text'),

      mainMenu: document.getElementById('main-menu'),
      levelSelect: document.getElementById('level-select'),
      levelGrid: document.getElementById('level-grid'),
      settingsPanel: document.getElementById('settings-panel'),
      hud: document.getElementById('hud'),
      pauseMenu: document.getElementById('pause-menu'),
      gameOver: document.getElementById('game-over'),
      levelComplete: document.getElementById('level-complete'),

      menuBest: document.getElementById('menu-best'),
      menuCoins: document.getElementById('menu-coins'),

      hudScore: document.getElementById('hud-score'),
      hudDistance: document.getElementById('hud-distance'),
      hudCoins: document.getElementById('hud-coins'),
      hudLevelName: document.getElementById('hud-level-name'),
      hudProgressFill: document.getElementById('hud-progress-fill'),
      hudProgressTrack: document.getElementById('hud-progress-track'),

      overScore: document.getElementById('over-score'),
      overDistance: document.getElementById('over-distance'),
      overCoins: document.getElementById('over-coins'),
      overBest: document.getElementById('over-best'),
      newBestBadge: document.getElementById('new-best-badge'),

      completeLevelName: document.getElementById('complete-level-name'),
      completeScore: document.getElementById('complete-score'),
      completeDistance: document.getElementById('complete-distance'),
      completeCoins: document.getElementById('complete-coins'),
      completeUnlockBadge: document.getElementById('complete-unlock-badge'),
      btnCompleteNext: document.getElementById('btn-complete-next'),
      btnCompleteReplay: document.getElementById('btn-complete-replay'),
      btnCompleteLevels: document.getElementById('btn-complete-levels'),

      btnPlay: document.getElementById('btn-play'),
      btnSettings: document.getElementById('btn-settings'),
      btnSettingsBack: document.getElementById('btn-settings-back'),
      btnLevelSelectBack: document.getElementById('btn-level-select-back'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPause: document.getElementById('btn-restart-pause'),
      btnLevelSelectPause: document.getElementById('btn-level-select-pause'),
      btnMenuPause: document.getElementById('btn-menu-pause'),
      btnRestart: document.getElementById('btn-restart'),
      btnLevelSelectOver: document.getElementById('btn-level-select-over'),
      btnMenu: document.getElementById('btn-menu'),

      toggleMusic: document.getElementById('toggle-music'),
      toggleSfx: document.getElementById('toggle-sfx'),
      volumeSlider: document.getElementById('volume-slider'),
      graphicsGroup: document.getElementById('graphics-group'),
    };
    this.el.graphicsButtons = Array.from(this.el.graphicsGroup.querySelectorAll('.segmented-btn'));
  }

  // qualityName: 'low' | 'medium' | 'high'
  setGraphicsQuality(qualityName) {
    for (const btn of this.el.graphicsButtons) {
      btn.classList.toggle('active', btn.dataset.quality === qualityName);
    }
  }

  // fn(qualityName) fires when the user taps a Low/Medium/High button
  onGraphicsChange(fn) {
    for (const btn of this.el.graphicsButtons) {
      btn.addEventListener('click', () => fn(btn.dataset.quality));
    }
  }

  setLoading(pct, text) {
    this.el.loaderFill.style.width = `${Math.round(pct * 100)}%`;
    if (text) this.el.loaderText.textContent = text;
  }
  hideLoading() {
    this.el.loading.style.opacity = '0';
    setTimeout(() => this.el.loading.classList.add('hidden'), 500);
  }

  showMenu(best, coins) {
    this.el.menuBest.textContent = best;
    this.el.menuCoins.textContent = coins;
    this._show(this.el.mainMenu);
    this._hide(this.el.hud, this.el.pauseMenu, this.el.gameOver, this.el.settingsPanel, this.el.levelSelect, this.el.levelComplete);
  }

  showSettings() { this._show(this.el.settingsPanel); }
  hideSettings() { this._hide(this.el.settingsPanel); }

  // levels: array from config.js; unlockedCount: how many are playable; onSelect(level) fires on tap
  showLevelSelect(levels, unlockedCount, onSelect) {
    this.el.levelGrid.innerHTML = '';
    levels.forEach((level, i) => {
      const locked = i >= unlockedCount;
      const card = document.createElement('button');
      card.className = 'level-card' + (locked ? ' locked' : '');
      card.disabled = locked;
      const targetLabel = Number.isFinite(level.targetDistance) ? `${level.targetDistance} m` : 'Endless';
      card.innerHTML = `
        <span class="level-card-num">${locked ? '🔒' : i + 1}</span>
        <span class="level-card-name">${level.name}</span>
        <span class="level-card-sub">${level.subtitle}</span>
        <span class="level-card-target">${targetLabel}</span>
      `;
      if (!locked) card.addEventListener('click', () => onSelect(level));
      this.el.levelGrid.appendChild(card);
    });
    this._show(this.el.levelSelect);
    this._hide(this.el.mainMenu, this.el.hud, this.el.pauseMenu, this.el.gameOver, this.el.settingsPanel, this.el.levelComplete);
  }

  showHud() {
    this._show(this.el.hud);
    this._hide(this.el.mainMenu, this.el.pauseMenu, this.el.gameOver, this.el.settingsPanel, this.el.levelSelect, this.el.levelComplete);
  }

  updateHudLevel(level) {
    this.el.hudLevelName.textContent = level.name;
    const endless = !Number.isFinite(level.targetDistance);
    this.el.hudProgressTrack.classList.toggle('endless', endless);
  }

  updateHud(score, distance, coins, targetDistance) {
    this.el.hudScore.textContent = Math.floor(score);
    this.el.hudDistance.textContent = Math.floor(distance);
    this.el.hudCoins.textContent = coins;
    if (Number.isFinite(targetDistance) && targetDistance > 0) {
      const pct = Math.min(100, (distance / targetDistance) * 100);
      this.el.hudProgressFill.style.width = `${pct}%`;
    } else {
      this.el.hudProgressFill.style.width = '100%';
    }
  }

  showPause() { this._show(this.el.pauseMenu); }
  hidePause() { this._hide(this.el.pauseMenu); }

  showGameOver({ score, distance, coins, best, isNewBest }) {
    this.el.overScore.textContent = Math.floor(score);
    this.el.overDistance.textContent = `${Math.floor(distance)} m`;
    this.el.overCoins.textContent = coins;
    this.el.overBest.textContent = best;
    this.el.newBestBadge.classList.toggle('hidden', !isNewBest);
    this._show(this.el.gameOver);
    this._hide(this.el.hud);
  }

  // stats: {levelName, score, distance, coins, unlockedNext, nextLevel}
  // callbacks: {onNext, onReplay, onLevelSelect}
  showLevelComplete(stats, callbacks) {
    this.el.completeLevelName.textContent = stats.levelName;
    this.el.completeScore.textContent = Math.floor(stats.score);
    this.el.completeDistance.textContent = `${Math.floor(stats.distance)} m`;
    this.el.completeCoins.textContent = stats.coins;
    this.el.completeUnlockBadge.classList.toggle('hidden', !stats.unlockedNext);

    this.el.btnCompleteNext.classList.toggle('hidden', !callbacks.onNext);
    this._setClickHandler(this.el.btnCompleteNext, callbacks.onNext);
    this._setClickHandler(this.el.btnCompleteReplay, callbacks.onReplay);
    this._setClickHandler(this.el.btnCompleteLevels, callbacks.onLevelSelect);

    this._show(this.el.levelComplete);
    this._hide(this.el.hud);
  }

  // these buttons' target level changes between runs, so each call must replace
  // the previous listener rather than stack another one on top of it
  _setClickHandler(el, fn) {
    if (el._currentClickHandler) el.removeEventListener('click', el._currentClickHandler);
    el._currentClickHandler = fn || null;
    if (fn) el.addEventListener('click', fn);
  }

  _show(el) { el.classList.remove('hidden'); }
  _hide(...els) { els.forEach(e => e.classList.add('hidden')); }
}
