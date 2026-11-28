// Procedurally generated WebAudio sound effects + ambient loop + simple music.
// No external audio files are used (keeps the game fully self-contained).
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.volume = 0.7;
    this._musicNodes = [];
    this._ambientNodes = [];
    this._started = false;
    this._footstepTimer = 0;
  }

  // must be called from a user-gesture handler (click/tap)
  unlock() {
    if (this._started) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    this._started = true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicOn ? 0.35 : 0;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxOn ? 1 : 0;
    this.sfxGain.connect(this.master);

    this._startAmbient();
    this._startMusic();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  setMusicOn(on) {
    this.musicOn = on;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.1);
  }
  setSfxOn(on) {
    this.sfxOn = on;
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.1);
  }

  _startAmbient() {
    // soft filtered noise bed for jungle ambience
    const bufferSize = 2 * this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    noise.connect(filter).connect(gain).connect(this.musicGain);
    noise.start();
    this._ambientNodes.push(noise);

    // occasional bird-like chirps
    const chirpLoop = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (Math.random() < 0.6) this._chirp(t);
      this._chirpTimeout = setTimeout(chirpLoop, 1800 + Math.random() * 3200);
    };
    chirpLoop();
  }

  _chirp(t) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 1400 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.4, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(g).connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  _startMusic() {
    // gentle generative marimba-like loop, adventure vibe
    const scale = [0, 3, 5, 7, 10, 12, 15]; // minor pentatonic-ish, root relative
    const root = 220;
    let step = 0;
    const playStep = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const note = scale[step % scale.length];
      const freq = root * Math.pow(2, note / 12);
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(g).connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.55);
      step++;
      this._musicTimeout = setTimeout(playStep, 420);
    };
    playStep();
  }

  stopMusic() {
    clearTimeout(this._musicTimeout);
    clearTimeout(this._chirpTimeout);
  }

  _tone({ freq = 440, type = 'sine', dur = 0.15, gain = 0.3, slideTo = null, decay = true }) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playJump() {
    this._tone({ freq: 320, slideTo: 640, dur: 0.18, type: 'triangle', gain: 0.25 });
  }
  playSlide() {
    this._tone({ freq: 220, slideTo: 90, dur: 0.22, type: 'sawtooth', gain: 0.15 });
  }
  playCoin() {
    this._tone({ freq: 1200, slideTo: 1800, dur: 0.1, type: 'square', gain: 0.18 });
    setTimeout(() => this._tone({ freq: 1800, dur: 0.08, type: 'square', gain: 0.12 }), 60);
  }
  playCollision() {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    noise.connect(filter).connect(g).connect(this.sfxGain);
    noise.start(t);
    this._tone({ freq: 140, slideTo: 40, dur: 0.3, type: 'sawtooth', gain: 0.3 });
  }
  playFootstep() {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.05;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    const g = this.ctx.createGain();
    g.gain.value = 0.12;
    noise.connect(filter).connect(g).connect(this.sfxGain);
    noise.start(t);
  }

  update(delta, running, speedFactor) {
    if (!running) return;
    this._footstepTimer -= delta;
    if (this._footstepTimer <= 0) {
      this.playFootstep();
      this._footstepTimer = 0.28 / (0.7 + speedFactor * 0.6);
    }
  }
}
