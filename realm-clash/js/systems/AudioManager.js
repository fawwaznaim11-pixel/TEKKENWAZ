/* =====================================================================
 * AudioManager — all game audio, synthesised live with the Web Audio API
 * (zero asset files, nothing to download):
 *
 *   sfx bus       impacts, whooshes, voices (grunts), UI blips
 *   music bus     a step sequencer playing one theme per arena + menus,
 *                 with an intensity layer for the final round / low health
 *   ambience bus  per-arena bed (crowd murmur, rooftop wind, temple drips)
 *                 and crowd reactions (cheers, gasps)
 *   announcer     browser speech synthesis ("ROUND ONE… FIGHT!")
 *
 * Every bus has its own volume (Options screen, saved in localStorage via
 * RC.Settings). A shared convolution reverb gives the space some depth.
 * To use recorded samples instead, decode them into AudioBuffers and add a
 * case to play() that starts a BufferSource on this.sfx.
 *
 * Browsers only allow audio after a user gesture; the first key press or
 * click unlocks it.
 * ===================================================================== */
RC.AudioManager = class {
  constructor() {
    this.ctx = null;
    this.theme = null;          // music theme that should be playing
    this.ambienceId = null;     // arena ambience that should be playing
    this.intensity = 0;         // 0 normal, 1 final round / low health
    this.duckUntil = 0;
    const unlock = () => {
      if (!this.ctx) this._init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    };
    window.addEventListener('keydown', unlock);
    window.addEventListener('pointerdown', unlock);
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();

    // --- buses ---
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.duck = ctx.createGain();        // music ducking (ultimates, K.O.)
    this.sfx.connect(this.master);
    this.musicBus.connect(this.duck);
    this.duck.connect(this.master);
    this.ambBus.connect(this.master);

    // shared reverb send
    this.verb = ctx.createConvolver();
    this.verb.buffer = this._impulse(2.2, 2.8);
    this.verbIn = ctx.createGain();
    this.verbIn.gain.value = 0.35;
    this.verbIn.connect(this.verb);
    this.verb.connect(this.master);

    // soft-clip used to give heavy impacts some crunch
    this.crunch = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); }
    this.crunch.curve = curve;
    this.crunch.connect(this.sfx);

    // one second of white noise reused by every noisy sound
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.applySettings();
    this._startScheduler();
    this._ambienceStart();
  }

  /** Decaying-noise impulse response for the reverb. */
  _impulse(seconds, decay) {
    const rate = this.ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Push RC.Settings volumes onto the buses. */
  applySettings() {
    if (!this.ctx) return;
    const S = RC.Settings.data, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(S.master, t, 0.03);
    this.sfx.gain.setTargetAtTime(S.sfx, t, 0.03);
    this.musicBus.gain.setTargetAtTime(S.music * 0.55, t, 0.03);
    this.ambBus.gain.setTargetAtTime(S.ambience * 0.8, t, 0.03);
  }

  /* ---------------- primitive voices ---------------- */
  _env(gainNode, t, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  _noise(t, { dur = 0.1, type = 'lowpass', freq = 1500, q = 0.7, peak = 0.5, attack = 0.002, sweepTo = null, dest = null, verb = 0 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this.ctx.createGain();
    this._env(g, t, peak, attack, dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfx);
    if (verb) { const s = this.ctx.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verbIn); }
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + dur + 0.05);
  }

  _tone(t, { type = 'sine', from = 120, to = 50, dur = 0.12, peak = 0.6, attack = 0.002, filter = null, ftype = 'bandpass', q = 2, dest = null, verb = 0, detune = 0 }) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = this.ctx.createGain();
    this._env(g, t, peak, attack, dur);
    let node = o;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = ftype; f.frequency.value = filter; f.Q.value = q;
      o.connect(f); node = f;
    }
    node.connect(g); g.connect(dest || this.sfx);
    if (verb) { const s = this.ctx.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verbIn); }
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  /* ---------------- sound effects ---------------- */
  /** name: punch | kick | heavy | block | whoosh | grunt | hurt | land | parry | grab | break | ko | counter | ui | meter | ult | wall | quake | special | perfect | bell | tick | step | dash | ready | select | cheer | gasp */
  play(name, opts = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.001;
    const v = opts.volume == null ? 1 : opts.volume;
    // small random pitch spread so repeated hits never sound identical
    const vary = 0.92 + Math.random() * 0.16;
    const pitch = (opts.pitch || 1);
    const X = this.crunch;
    switch (name) {
      case 'punch':
        this._tone(t, { from: 170 * vary, to: 60, dur: 0.09, peak: 0.7 * v });
        this._noise(t, { dur: 0.06, freq: 2400 * vary, peak: 0.5 * v });
        this._noise(t, { dur: 0.03, type: 'highpass', freq: 5000, peak: 0.2 * v });
        break;
      case 'kick':
        this._tone(t, { from: 115 * vary, to: 42, dur: 0.15, peak: 0.85 * v });
        this._noise(t, { dur: 0.1, freq: 1500 * vary, peak: 0.55 * v, verb: 0.15 });
        this._noise(t, { dur: 0.05, type: 'bandpass', freq: 600, q: 1.5, peak: 0.4 * v, dest: X });
        break;
      case 'heavy':
        this._tone(t, { from: 150 * vary, to: 36, dur: 0.24, peak: 1.0 * v });
        this._tone(t, { type: 'triangle', from: 320, to: 80, dur: 0.1, peak: 0.35 * v, dest: X });
        this._noise(t, { dur: 0.18, freq: 1900 * vary, peak: 0.7 * v, verb: 0.25 });
        this._noise(t, { dur: 0.05, type: 'bandpass', freq: 450, q: 1, peak: 0.6 * v, dest: X });
        break;
      case 'counter':
        this._tone(t, { type: 'square', from: 880, to: 440, dur: 0.12, peak: 0.12 * v });
        this._noise(t, { dur: 0.3, type: 'highpass', freq: 3000, peak: 0.25 * v, verb: 0.4 });
        this._tone(t, { from: 60, to: 30, dur: 0.3, peak: 0.6 * v });
        break;
      case 'block':
        this._noise(t, { dur: 0.05, type: 'highpass', freq: 2800 * vary, peak: 0.55 * v });
        this._tone(t, { type: 'square', from: 1100 * vary, to: 700, dur: 0.04, peak: 0.12 * v });
        this._tone(t, { from: 220, to: 120, dur: 0.06, peak: 0.3 * v });
        break;
      case 'whoosh':
        this._noise(t, { dur: 0.14 * (opts.long ? 1.6 : 1), type: 'bandpass', freq: 500 * vary, sweepTo: 2400 * vary, q: 1.5, peak: 0.22 * v, attack: 0.03 });
        break;
      case 'grunt':
      case 'hurt': {
        const base = (name === 'hurt' ? 230 : 180) * pitch * vary;
        const dur = name === 'hurt' ? 0.18 : 0.12;
        this._tone(t, { type: 'sawtooth', from: base * 1.15, to: base * 0.8, dur, peak: 0.18 * v, attack: 0.01, filter: 750 * pitch });
        this._tone(t, { type: 'sawtooth', from: base * 1.16, to: base * 0.81, dur, peak: 0.1 * v, attack: 0.01, filter: 1500 * pitch });
        this._noise(t, { dur: dur * 0.8, type: 'bandpass', freq: 1200 * pitch, q: 3, peak: 0.05 * v, attack: 0.01 });
        break;
      }
      case 'land':
        this._tone(t, { from: 90, to: 35, dur: 0.25, peak: 0.9 * v });
        this._noise(t, { dur: 0.25, freq: 600, peak: 0.5 * v, verb: 0.2 });
        break;
      case 'parry':
        this._tone(t, { from: 1320, to: 1300, dur: 0.35, peak: 0.25 * v, verb: 0.4 });
        this._tone(t, { from: 1980, to: 1950, dur: 0.25, peak: 0.15 * v });
        this._noise(t, { dur: 0.05, type: 'highpass', freq: 4000, peak: 0.4 * v });
        break;
      case 'grab':
        this._noise(t, { dur: 0.12, type: 'bandpass', freq: 900, q: 0.8, peak: 0.4 * v, attack: 0.01 });
        this._tone(t, { from: 140, to: 90, dur: 0.08, peak: 0.3 * v });
        break;
      case 'break':
        this._noise(t, { dur: 0.08, type: 'highpass', freq: 2000, peak: 0.5 * v });
        this._tone(t, { type: 'square', from: 600, to: 900, dur: 0.1, peak: 0.1 * v });
        break;
      case 'ko':
        this._tone(t, { from: 70, to: 25, dur: 1.2, peak: 1.0 * v, attack: 0.005 });
        this._noise(t, { dur: 0.9, freq: 900, sweepTo: 120, peak: 0.6 * v, verb: 0.6 });
        this._noise(t, { dur: 0.08, type: 'bandpass', freq: 500, peak: 0.7 * v, dest: X });
        break;
      case 'ui':
        this._tone(t, { type: 'triangle', from: 660, to: 880, dur: 0.06, peak: 0.15 * v });
        break;
      case 'select':     // character change on the select screen
        this._tone(t, { type: 'triangle', from: 440, to: 660, dur: 0.08, peak: 0.18 * v });
        this._noise(t, { dur: 0.08, type: 'bandpass', freq: 2500, sweepTo: 5000, peak: 0.1 * v });
        break;
      case 'ready':
        this._tone(t, { type: 'square', from: 523, to: 523, dur: 0.07, peak: 0.08 * v, filter: 2000, ftype: 'lowpass' });
        this._tone(t + 0.07, { type: 'square', from: 784, to: 784, dur: 0.18, peak: 0.09 * v, filter: 2500, ftype: 'lowpass', verb: 0.3 });
        break;
      case 'meter':     // meter full: bright rising chime
        this._tone(t, { type: 'triangle', from: 660, to: 990, dur: 0.12, peak: 0.2 * v });
        this._tone(t + 0.1, { type: 'triangle', from: 990, to: 1480, dur: 0.22, peak: 0.2 * v, verb: 0.4 });
        break;
      case 'ult':       // ultimate activation: charge-up rush and boom
        this._noise(t, { dur: 0.6, type: 'bandpass', freq: 300, sweepTo: 5000, q: 2, peak: 0.45 * v, attack: 0.25 });
        this._tone(t, { type: 'sawtooth', from: 80, to: 320, dur: 0.6, peak: 0.12 * v, attack: 0.2, filter: 900 });
        this._tone(t + 0.6, { from: 120, to: 30, dur: 0.8, peak: 1.0 * v });
        this._noise(t + 0.6, { dur: 0.5, freq: 1200, sweepTo: 200, peak: 0.6 * v, verb: 0.6 });
        this.duckMusic(1.6);
        break;
      case 'wall':      // wall splat crash
        this._tone(t, { from: 75, to: 30, dur: 0.4, peak: 1.0 * v });
        this._noise(t, { dur: 0.35, freq: 2500, sweepTo: 400, peak: 0.7 * v, verb: 0.4 });
        this._tone(t, { type: 'square', from: 180, to: 120, dur: 0.08, peak: 0.15 * v, dest: X });
        break;
      case 'quake':     // ground slam shockwave
        this._tone(t, { from: 60, to: 22, dur: 0.7, peak: 1.0 * v });
        this._noise(t, { dur: 0.6, freq: 400, sweepTo: 80, peak: 0.8 * v, verb: 0.5 });
        break;
      case 'special':   // special-move flare
        this._noise(t, { dur: 0.25, type: 'bandpass', freq: 800, sweepTo: 3200, q: 1.2, peak: 0.3 * v, attack: 0.04, verb: 0.2 });
        break;
      case 'perfect':   // perfect guard: crisp metallic ring
        this._tone(t, { from: 1760, to: 1740, dur: 0.4, peak: 0.22 * v, verb: 0.5 });
        this._tone(t, { from: 2640, to: 2600, dur: 0.3, peak: 0.12 * v });
        this._noise(t, { dur: 0.04, type: 'highpass', freq: 5000, peak: 0.5 * v });
        break;
      case 'bell':      // round start: boxing-ring bell
        for (let i = 0; i < (opts.count || 1); i++) {
          const s = t + i * 0.22;
          this._tone(s, { from: 1180, to: 1170, dur: 0.9, peak: 0.22 * v, verb: 0.5 });
          this._tone(s, { from: 1770, to: 1760, dur: 0.6, peak: 0.12 * v });
          this._tone(s, { from: 2950, to: 2940, dur: 0.3, peak: 0.06 * v });
          this._noise(s, { dur: 0.02, type: 'highpass', freq: 4000, peak: 0.3 * v });
        }
        break;
      case 'tick':      // last ten seconds of the clock
        this._tone(t, { type: 'square', from: 1500, to: 1500, dur: 0.03, peak: 0.06 * v, filter: 3000, ftype: 'lowpass' });
        break;
      case 'step':
        this._noise(t, { dur: 0.04, freq: 700 * vary, peak: 0.12 * v });
        break;
      case 'dash':
        this._noise(t, { dur: 0.1, type: 'bandpass', freq: 400 * vary, sweepTo: 1200, q: 1, peak: 0.15 * v, attack: 0.01 });
        this._noise(t, { dur: 0.05, freq: 600, peak: 0.12 * v });
        break;
      case 'cheer':     // crowd roar (underground club)
        this._crowd(t, opts.big ? 2.6 : 1.4, (opts.big ? 0.55 : 0.3) * v);
        break;
      case 'gasp':      // crowd "ooh"
        for (let i = 0; i < 3; i++) this._noise(t + i * 0.02, { dur: 0.7, type: 'bandpass', freq: 500 + i * 180, q: 6, peak: 0.08 * v, attack: 0.12, sweepTo: 380 + i * 120, dest: this.ambBus });
        break;
    }
  }

  /** Many bandpassed noise "voices" swelling together sounds like a crowd. */
  _crowd(t, dur, peak) {
    for (let i = 0; i < 6; i++) {
      const f = 420 + i * 170 + Math.random() * 80;
      this._noise(t + Math.random() * 0.12, { dur, type: 'bandpass', freq: f, q: 2.5, peak: peak * 0.4, attack: dur * 0.25, sweepTo: f * 1.15, dest: this.ambBus, verb: 0.4 });
    }
    // claps / whistles on top
    for (let i = 0; i < 14; i++) this._noise(t + 0.1 + Math.random() * dur * 0.8, { dur: 0.03, type: 'bandpass', freq: 1800 + Math.random() * 1500, q: 1, peak: peak * 0.25, dest: this.ambBus });
  }

  /** Lower the music for a moment (ultimate cinematics, K.O.). */
  duckMusic(seconds = 1.2, depth = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.05);
    g.setTargetAtTime(1, t + seconds, 0.4);
  }

  /* ---------------- music ---------------- */
  /** theme: 'menu' | 'underground' | 'rooftop' | 'temple' | null (silence) */
  setTheme(theme) {
    if (theme === this.theme) return;
    this.theme = theme;
    this.step = 0;
    this.bar = 0;
    if (this.ctx) this.nextStep = this.ctx.currentTime + 0.12;
  }
  setIntensity(level) { this.intensity = level; }

  _startScheduler() {
    this.nextStep = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.bar = 0;
    // look-ahead scheduler: wakes often, schedules notes slightly ahead of time
    this.timer = setInterval(() => this._schedule(), 25);
  }

  _schedule() {
    if (!this.ready) return;
    const th = RC.AudioManager.THEMES[this.theme];
    if (!th) { this.nextStep = this.ctx.currentTime + 0.05; return; }
    const stepDur = 60 / th.bpm / 4;            // 16th notes
    // don't try to catch up after the tab was in the background
    if (this.nextStep < this.ctx.currentTime - 0.2) this.nextStep = this.ctx.currentTime + 0.05;
    while (this.nextStep < this.ctx.currentTime + 0.12) {
      this._playStep(th, this.step, this.bar, this.nextStep, stepDur);
      this.nextStep += stepDur;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar = (this.bar + 1) % 64;
    }
  }

  _midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  _playStep(th, s, bar, t, sd) {
    const M = this.musicBus;
    const hot = this.intensity > 0;
    const chord = th.chords[Math.floor(bar / th.barsPerChord) % th.chords.length];
    const has = (pat, i = s) => pat && pat[i] === 'x';

    // --- drums ---
    if (has(th.kick)) {
      if (th.taiko) {
        this._tone(t, { from: 110, to: 48, dur: 0.45, peak: 0.9, dest: M, verb: 0.3 });
        this._noise(t, { dur: 0.08, freq: 500, peak: 0.25, dest: M });
      } else {
        this._tone(t, { from: 150, to: 42, dur: 0.22, peak: 0.95, dest: M });
        this._noise(t, { dur: 0.015, type: 'highpass', freq: 3000, peak: 0.08, dest: M });
      }
    }
    if (has(th.snare)) {
      this._noise(t, { dur: th.taiko ? 0.25 : 0.16, type: 'bandpass', freq: th.taiko ? 900 : 1800, q: 0.8, peak: 0.35, dest: M, verb: 0.35 });
      this._tone(t, { from: th.taiko ? 220 : 190, to: 140, dur: 0.08, peak: 0.25, dest: M });
    }
    const hats = hot && th.hatsHot ? th.hatsHot : th.hats;
    if (has(hats)) this._noise(t, { dur: s % 4 === 2 ? 0.07 : 0.03, type: 'highpass', freq: 7000, peak: s % 4 === 2 ? 0.12 : 0.07, dest: M });
    if (th.shaker && s % 2 === 1) this._noise(t, { dur: 0.05, type: 'bandpass', freq: 5000, q: 1.5, peak: 0.05, dest: M });

    // --- bass ---
    if (has(th.bassPat)) {
      const n = chord[0] - 24 + (th.bassOct && th.bassOct[s] ? 12 : 0);
      this._tone(t, { type: th.bassWave || 'sawtooth', from: this._midi(n), to: this._midi(n), dur: sd * (th.bassLen || 1.6), peak: 0.32, attack: 0.005, filter: hot ? 900 : 600, ftype: 'lowpass', q: 4, dest: M });
    }

    // --- pad: a long chord at the start of each chord change ---
    if (s === 0 && bar % th.barsPerChord === 0 && th.pad) {
      const len = sd * 16 * th.barsPerChord;
      for (const n of chord) {
        for (const det of [-8, 8]) this._tone(t, { type: th.pad, from: this._midi(n), to: this._midi(n), dur: len * 0.9, peak: 0.045, attack: len * 0.3, filter: 1400, ftype: 'lowpass', q: 0.7, dest: M, detune: det, verb: 0.5 });
      }
    }
    if (th.drone && s === 0 && bar % 2 === 0) {
      const n = th.chords[0][0] - 12;
      for (const det of [-6, 6]) this._tone(t, { type: 'sawtooth', from: this._midi(n), to: this._midi(n), dur: sd * 32, peak: 0.05, attack: sd * 8, filter: 380, ftype: 'lowpass', q: 1, dest: M, detune: det });
    }

    // --- arpeggio / lead (only when hot, unless the theme always has it) ---
    if (th.arp && (hot || th.arpAlways) && has(th.arpPat)) {
      const notes = th.arp === 'chord' ? chord : th.scale;
      const n = notes[(s + bar * 3) % notes.length] + 12;
      this._tone(t, { type: th.arpWave || 'square', from: this._midi(n), to: this._midi(n), dur: sd * 0.9, peak: 0.05, attack: 0.004, filter: 2600, ftype: 'lowpass', q: 1, dest: M, verb: 0.35 });
    }
    // temple flute: a slow pentatonic phrase every other bar
    if (th.flute && bar % 2 === 1 && (s === 0 || s === 6 || s === 10)) {
      const n = th.scale[(bar + s) % th.scale.length] + 12;
      this._tone(t, { type: 'sine', from: this._midi(n), to: this._midi(n) * 0.995, dur: sd * (s === 10 ? 6 : 4), peak: 0.07, attack: 0.08, dest: M, verb: 0.7 });
    }
  }

  /* ---------------- arena ambience ---------------- */
  setAmbience(id) {
    if (id === this.ambienceId) return;      // called every frame: only restart on a change
    this.ambienceId = id;
    if (this.ctx) this._ambienceStart();
  }

  _ambienceStart() {
    if (this.ambNodes) { this.ambNodes.forEach(n => { try { n.stop(); } catch (e) { /* already stopped */ } }); this.ambNodes = null; }
    clearInterval(this.ambTimer);
    const id = this.ambienceId;
    if (!id) return;
    const ctx = this.ctx, nodes = [];
    const loop = (type, freq, q, gain, lfoRate, lfoDepth) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      const lfo = ctx.createOscillator(); lfo.frequency.value = lfoRate;
      const lg = ctx.createGain(); lg.gain.value = lfoDepth;
      lfo.connect(lg); lg.connect(type === 'lowpass' ? f.frequency : g.gain);
      src.connect(f); f.connect(g); g.connect(this.ambBus);
      src.start(); lfo.start();
      nodes.push(src, lfo);
    };
    if (id === 'underground') {
      loop('bandpass', 520, 1.2, 0.09, 0.13, 0.03);       // murmuring crowd
      loop('bandpass', 900, 2, 0.04, 0.21, 0.02);
      // the room hum of the lighting rig
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 50;
      const g = ctx.createGain(); g.gain.value = 0.02; o.connect(g); g.connect(this.ambBus); o.start(); nodes.push(o);
    } else if (id === 'rooftop') {
      loop('lowpass', 500, 0.8, 0.12, 0.07, 350);          // gusting wind
      loop('bandpass', 180, 0.7, 0.05, 0.05, 0.02);        // distant traffic rumble
      this.ambTimer = setInterval(() => {                  // far-off car horn now and then
        if (this.ready && Math.random() < 0.08) { const t = ctx.currentTime; const f = 330 + Math.random() * 80; this._tone(t, { type: 'square', from: f, to: f, dur: 0.25, peak: 0.012, filter: 900, ftype: 'lowpass', dest: this.ambBus, verb: 0.6 }); }
      }, 1000);
    } else if (id === 'temple') {
      loop('lowpass', 380, 0.8, 0.1, 0.05, 200);           // wind through the ruins
      this.ambTimer = setInterval(() => {                  // water drips, insects
        if (!this.ready) return;
        const t = ctx.currentTime;
        if (Math.random() < 0.35) { const f = 1400 + Math.random() * 1600; this._tone(t, { from: f, to: f * 0.6, dur: 0.05, peak: 0.04, dest: this.ambBus, verb: 0.8 }); }
        if (Math.random() < 0.15) for (let i = 0; i < 6; i++) this._tone(t + i * 0.05, { type: 'triangle', from: 4200, to: 4100, dur: 0.02, peak: 0.008, dest: this.ambBus });
      }, 600);
    }
    this.ambNodes = nodes;
  }

  /* ---------------- announcer ---------------- */
  /** Speak a line with the browser's speech synthesiser (if it has one). */
  announce(text, { rate = 0.92, pitch = 0.55 } = {}) {
    const S = RC.Settings.data;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance || S.voice <= 0 || !this.ready) return;
    const synth = window.speechSynthesis;
    synth.cancel();                     // never let lines queue up behind the action
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate; u.pitch = pitch;
    u.volume = Math.min(1, S.voice * S.master * 1.2);
    const v = this._voice();
    if (v) u.voice = v;
    synth.speak(u);
  }

  _voice() {
    if (this.voicePick !== undefined) return this.voicePick;
    const list = window.speechSynthesis.getVoices();
    if (!list.length) return null;     // voices load asynchronously; try again next time
    const en = list.filter(v => /^en/i.test(v.lang));
    // prefer a deep male English voice
    this.voicePick = en.find(v => /male|david|daniel|guy|george|fred|alex/i.test(v.name) && !/female/i.test(v.name)) || en[0] || list[0];
    return this.voicePick;
  }
};

/* Music themes. Patterns are 16 steps ('x' = hit). Chords are MIDI notes. */
RC.AudioManager.THEMES = {
  menu: {
    bpm: 96, barsPerChord: 2,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],          // Am F C G
    kick: 'x.......x.......', snare: '....x.......x...', hats: '..x...x...x...x.',
    bassPat: 'x.....x...x.....', bassWave: 'triangle', bassLen: 3,
    pad: 'sawtooth', arp: 'chord', arpPat: 'x.x.x.x.x.x.x.x.', arpWave: 'triangle', arpAlways: true,
  },
  underground: {                                     // dark club techno
    bpm: 128, barsPerChord: 4,
    chords: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 58, 62]],
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: '..x...x...x...x.', hatsHot: 'x.xxx.xxx.xxx.xx',
    bassPat: '..x.xx..x.x.xx.x', bassOct: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], bassLen: 1.2,
    pad: 'sawtooth', arp: 'chord', arpPat: 'x..x..x.x..x..x.',
  },
  rooftop: {                                         // sunset synthwave
    bpm: 110, barsPerChord: 2,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    kick: 'x.......x.......', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.', hatsHot: 'xxxxxxxxxxxxxxxx',
    bassPat: 'x.x.x.x.x.x.x.x.', bassOct: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], bassLen: 1.4,
    pad: 'sawtooth', arp: 'chord', arpPat: 'xxxxxxxxxxxxxxxx', arpAlways: true, arpWave: 'square',
  },
  temple: {                                          // taiko drums, drone and flute
    bpm: 92, barsPerChord: 4, taiko: true, shaker: true, drone: true, flute: true,
    chords: [[50, 53, 57]],
    scale: [62, 65, 67, 69, 72, 74],                 // D minor pentatonic
    kick: 'x.....x...x.....', snare: '........x.....x.', hats: null,
    bassPat: 'x...............', bassWave: 'sine', bassLen: 6,
    arp: 'scale', arpPat: 'x..x..x...x..x..', arpWave: 'triangle',
  },
};
