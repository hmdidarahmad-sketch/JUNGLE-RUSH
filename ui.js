// DOM-based UI: menu, HUD, pause, game over, settings.
export class UI {
  constructor() {
    this.el = {
      loading: document.getElementById('loading-screen'),
      loaderFill: document.getElementById('loader-fill'),
      loaderText: document.getElementById('loader-text'),

      mainMenu: document.getElementById('main-menu'),
      settingsPanel: document.getElementById('settings-panel'),
      hud: document.getElementById('hud'),
      pauseMenu: document.getElementById('pause-menu'),
      gameOver: document.getElementById('game-over'),

      menuBest: document.getElementById('menu-best'),
      menuCoins: document.getElementById('menu-coins'),

      hudScore: document.getElementById('hud-score'),
      hudDistance: document.getElementById('hud-distance'),
      hudCoins: document.getElementById('hud-coins'),

      overScore: document.getElementById('over-score'),
      overDistance: document.getElementById('over-distance'),
      overCoins: document.getElementById('over-coins'),
      overBest: document.getElementById('over-best'),
      newBestBadge: document.getElementById('new-best-badge'),

      btnPlay: document.getElementById('btn-play'),
      btnSettings: document.getElementById('btn-settings'),
      btnSettingsBack: document.getElementById('btn-settings-back'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPause: document.getElementById('btn-restart-pause'),
      btnMenuPause: document.getElementById('btn-menu-pause'),
      btnRestart: document.getElementById('btn-restart'),
      btnMenu: document.getElementById('btn-menu'),

      toggleMusic: document.getElementById('toggle-music'),
      toggleSfx: document.getElementById('toggle-sfx'),
      volumeSlider: document.getElementById('volume-slider'),
    };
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
    this._hide(this.el.hud, this.el.pauseMenu, this.el.gameOver, this.el.settingsPanel);
  }

  showSettings() { this._show(this.el.settingsPanel); }
  hideSettings() { this._hide(this.el.settingsPanel); }

  showHud() {
    this._show(this.el.hud);
    this._hide(this.el.mainMenu, this.el.pauseMenu, this.el.gameOver, this.el.settingsPanel);
  }

  updateHud(score, distance, coins) {
    this.el.hudScore.textContent = Math.floor(score);
    this.el.hudDistance.textContent = Math.floor(distance);
    this.el.hudCoins.textContent = coins;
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

  _show(el) { el.classList.remove('hidden'); }
  _hide(...els) { els.forEach(e => e.classList.add('hidden')); }
}
