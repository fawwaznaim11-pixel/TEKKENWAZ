/* =====================================================================
 * main.js — bootstraps the renderer and systems and runs the game loop.
 * The simulation runs at a fixed 60 Hz (deterministic, ready for online
 * play); rendering runs at the display's refresh rate.
 * ===================================================================== */
RC.Game = class {
  constructor() {
    const canvas = document.getElementById('game');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    this.renderer = renderer;
    RC.renderer = renderer;              // arenas build their reflection environment with it

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(RC.Config.CAM_FOV, window.innerWidth / window.innerHeight, 0.1, 900);

    this.input = new RC.InputManager();
    this.audio = new RC.AudioManager();
    this.fx = new RC.EffectsManager(this.scene);
    this.hitboxes = new RC.HitboxSystem(this.scene);
    this.arenas = new RC.ArenaManager(this.scene);
    this.match = new RC.MatchManager(this.scene, this.hitboxes);
    this.cam = new RC.CameraController(this.camera);
    this.ui = new RC.UIManager(this);
    this.padMenu = new RC.PadMenu(this);   // controller navigation for the menus

    this.mode = 'attract';          // attract (title menus) | select | fight | paused | results
    this.matchType = 'versus';      // versus | training
    this.attractAngle = 0;
    this.debug = false;
    this.menuPrev = [RC.emptyInput(), RC.emptyInput()];
    this.drag = null;

    this.fighterFX = [];            // presentation layer per fighter (trails, flashes…)
    this.cues = [{}, {}];           // last seen state per fighter, for footstep/dash cues
    this.overlay = {
      speed: document.querySelector('#fx-overlay .speed'),
      danger: document.querySelector('#fx-overlay .danger'),
      vignette: document.querySelector('#fx-overlay .vignette'),
      letterbox: document.querySelector('#fx-overlay .letterbox'),
    };
    this.lastTimeLeft = 0;

    const sel = this.ui.selection;
    this.arenas.load(sel.arena);
    this.match.start(sel.chars, sel.outfits, this.arenas.def);
    this.ui.show('title');
    this._applyQuality();
    RC.Settings.onChange((key) => {
      if (key === 'quality') this._applyQuality();
      else this.audio.applySettings();
    });

    window.addEventListener('resize', () => this._resize());
    window.addEventListener('keydown', (e) => this._hotkeys(e));
    // drag a fighter on the select screen to turn them around
    canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'select') return;
      this.drag = { side: e.clientX < window.innerWidth / 2 ? 0 : 1, x: e.clientX };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.ui.rotate(this.drag.side, (e.clientX - this.drag.x) * 0.012);
      this.drag.x = e.clientX;
    });
    const endDrag = () => { this.drag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    this.acc = 0;
    this.last = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  /* ---------------- actions from UI ---------------- */
  onAction(a) {
    switch (a) {
      case 'local':
        this.matchType = 'versus';
        this._toSelect();
        break;
      case 'training':
        this.matchType = 'training';
        this._toSelect();
        break;
      case 'fight':
        if (this.mode === 'select') this.startFight();
        break;
      case 'restart':
        this.startFight();
        break;
      case 'resume':
        this.resume();
        break;
      case 'setup':
        this._toSelect();
        break;
      case 'back':
      case 'title':
        this._toAttract();
        this.ui.show('title');
        break;
    }
  }

  previewArena(id) {
    this.arenas.load(id);
    this.previewFighters();
  }
  previewFighters() {
    const s = this.ui.selection;
    this.match.start(s.chars, s.outfits, this.arenas.def);
    if (this.mode === 'select') this._selectPose();
  }
  /** Select screen: play one of a fighter's specials (an ultimate plays its whole string). */
  previewSpecial(i, moveId) {
    const f = this.match.fighters[i];
    if (!f) return;
    if (!f.isActionable) { f.forceState('idle'); f.move = null; f.previewQueue = null; }
    f.previewMove(moveId);
    this.audio.play(RC.Moves[moveId].ultimate ? 'ult' : 'special', { volume: 0.6 });
  }

  startFight() {
    const s = this.ui.selection;
    this.vicCine = false;
    if (!this.arenas.def || this.arenas.def.id !== s.arena) this.arenas.load(s.arena);
    this.match.start(s.chars, s.outfits, this.arenas.def);
    this.fx.clear();
    this.mode = 'fight';
    this.input.enabled = true;
    this.ui.hideScreens();
    this.ui.showHUD(true);
    this.ui.setFighters(this.match.fighters);
    this.ui.resetHealth();
    const training = this.matchType === 'training';
    // the first round of a real match opens with the entrance cutscene (skippable)
    this.match.startMatch({ training, entrance: !training });
    this.ui.updatePips(this.match.roundWins, this.match.rules.winsNeeded, training);
    this.ui.updateTimer(this.match);
    const [a, b] = this.match.fighters;
    this.cam.snap(a, b, this.match.R);
    if (training) {
      this.ui.banner('TRAINING', 1300, true);
    } else {
      // the VS card waits for the face-off at the end of the entrances
      this.audio.play('meter', { volume: 0.8 });
    }
    this._handleEvents(this.match.events);
  }

  pause() {
    if (this.mode !== 'fight') return;
    this.mode = 'paused';
    this.input.enabled = false;
    this.ui.show('pause');
  }
  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'fight';
    this.input.enabled = true;
    this.ui.hideScreens();
  }

  _toAttract() {
    this.ui.hideVsSplash();
    this.mode = 'attract';
    this.input.enabled = true;
    this.ui.showHUD(false);
    this.fx.clear();
    this.previewFighters();
  }

  _toSelect() {
    this.mode = 'select';
    this.input.enabled = true;
    this.ui.showHUD(false);
    this.fx.clear();
    this.previewFighters();
    // menus are sampled from the gamepad/keys: don't let a held button fire straight away
    this.menuPrev = [this.input.sample(0), this.input.sample(1)];
    this.ui.resetSelect(this.matchType === 'training' ? 'TRAINING · NO TIMER · AUTO REFILL' : 'VERSUS · BEST OF 3 · 60s ROUNDS');
    this.ui.show('setup');
    // keyboard on this screen is the players' fight keys, not button focus
    if (document.activeElement) document.activeElement.blur();
  }

  /** Where the fighters stand on the select screen (facing the camera). */
  _selectPose() {
    this.match.fighters.forEach((f, i) => {
      f.pos.set(i === 0 ? -1.05 : 1.05, 0, 0);
      f.vel.set(0, 0, 0);
    });
  }

  /** Select screen frame: menu input for both players + idle/preview animation. */
  _selectTick() {
    const ui = this.ui;
    for (let i = 0; i < 2; i++) {
      const inp = this.input.sample(i), prev = this.menuPrev[i];
      const press = (k) => inp[k] && !prev[k];
      if (press('left')) ui.cycleChar(i, -1);
      if (press('right')) ui.cycleChar(i, 1);
      if (press('up')) ui.cycleOutfit(i, -1);
      if (press('down')) ui.cycleOutfit(i, 1);
      if (press('lk')) ui.previewNext(i);
      if (press('lp')) ui.toggleReady(i);
      if (press('rp') && ui.selection.ready[i]) ui.toggleReady(i);
      if (inp.ssIn) ui.rotate(i, -0.045);
      if (inp.ssOut) ui.rotate(i, 0.045);
      this.menuPrev[i] = inp;
    }
    const fs = this.match.fighters;
    if (fs.length < 2) return;
    const R = this.match.R, E = RC.emptyInput();
    fs.forEach((f, i) => {
      f.step(E, fs[1 - i], R);
      f.events.length = 0;
      // stay on the mark (specials lunge), face the camera, turned by the player
      f.pos.set(i === 0 ? -1.05 : 1.05, 0, 0);
      f.vel.set(0, 0, 0);
      f.yaw = ui.selection.yaw[i];
      f.animate();
    });
    this.hitboxes.update();
  }

  _selectCamera() {
    const t = performance.now() * 0.0003;
    this.camera.position.set(Math.sin(t) * 0.25, 1.3, 6.6);
    this.camera.lookAt(0, 1.0, 0);
  }

  /** Match winner's cutscene: camera shots from MatchManager.victoryShot, skippable
   * with an attack button, then the results screen. */
  _victoryCine() {
    const M = this.match, s = M.victoryShot;
    if (!s) { this._endVictoryCine(); return; }
    this.cam.victory(s, M.R);
    // skip: a fresh attack press from either player, after the first moment
    const btn = ['lp', 'rp', 'lk', 'rk'];
    const now = [this.input.sample(0), this.input.sample(1)];
    const press = now.some((inp, i) => btn.some(b => inp[b] && !(this.vicPrev[i] || {})[b]));
    this.vicPrev = now;
    this.vicT = (this.vicT || 0) + 1;
    if (s.done || (press && this.vicT > 30)) this._endVictoryCine();
  }

  _endVictoryCine() {
    if (!this.vicCine) return;
    this.vicCine = false;
    const UI = this.ui;
    UI.entranceCard(null);
    UI.cinema(false);
    UI.showHUD(false);
    if (this.mode === 'results') UI.showResults(this.vicEvent, this.match.fighters);
  }

  /** After the match: slow orbit around the winner. */
  _victoryCamera() {
    const w = this.match.matchWinner || this.match.fighters[0];
    this.attractAngle += 0.003;
    // gentle sway in front of the winner (who faces their beaten opponent)
    const a = w.yaw + Math.sin(this.attractAngle) * 0.45;
    const p = w.pos;
    const dx = Math.sin(a), dz = Math.cos(a);
    this.camera.position.set(p.x + dx * 4.9, 1.45, p.z + dz * 4.9);
    // aim to the side so the winner stands in the left third, clear of the results panel
    const rx = dz, rz = -dx;
    this.camera.lookAt(p.x + rx * 1.45, 1.35, p.z + rz * 1.45);
  }

  _hotkeys(e) {
    if (e.code === 'Escape') {
      // Options / Controls overlays close first, back to whatever opened them
      if (this.ui.current === 'options' || this.ui.current === 'controls') this.ui._action('back');
      else if (this.mode === 'fight') this.pause();
      else if (this.mode === 'paused') this.resume();
      else if (this.mode === 'select') this.onAction('title');
    } else if (e.code === 'Enter' && this.mode === 'select' && document.activeElement.tagName !== 'BUTTON') {
      this.onAction('fight');
    } else if (e.code === 'KeyH' && this.mode === 'fight') {
      this.ui.toggleControlsStrip();
    } else if (e.code === 'F3') {
      e.preventDefault();
      this.debug = this.hitboxes.toggleDebug();
      this.ui.setDebug(this.debug);
    } else if (e.code === 'F4' && this.mode === 'fight') {
      // practice aid: fill both players' meters to try the ultimates
      e.preventDefault();
      this.match.fighters.forEach(f => f.gainMeter(RC.Config.METER_MAX));
    }
  }

  /* ---------------- loop ---------------- */
  _frame(now) {
    // K.O. slow motion: the sim runs at a third of normal speed
    const step = (1 / RC.Config.SIM_HZ) * this.match.timeScale;
    this.acc += Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.padMenu.poll();
    let n = 0;
    while (this.acc >= step && n < RC.Config.MAX_STEPS_PER_FRAME) {
      this._tick();
      this.acc -= step;
      n++;
    }
    if (n === RC.Config.MAX_STEPS_PER_FRAME) this.acc = 0;
    if (this.debug) this.ui.debugText(this.match.debugText());
    this.arenas.occlude(this.camera, this.match.fighters);   // fade scenery that blocks the shot
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this._frame(t));
  }

  _tick() {
    this._updateMusic();
    if (this.mode === 'paused') return;
    this.arenas.update();
    this.fx.update();
    if (this.mode === 'select') {
      this._selectTick();
      this._selectCamera();
      this._present();
      return;
    }
    const empty = RC.emptyInput();
    const inputs = this.mode === 'fight' ? [this.input.sample(0), this.input.sample(1)] : [empty, empty];

    this.match.step(inputs);
    this._handleEvents(this.match.events);
    this.hitboxes.drawAttacks(this.match.fighters);

    const M = this.match;
    const [a, b] = M.fighters;
    // K.O. slow motion: the camera swings in on the fighter going down
    this.cam.setFocus(M.phase === 'ko' && M.slowMotion && M.loser ? M.loser.pos : null);
    if (this.mode === 'attract') this._attractCamera(a, b);
    else if (M.phase === 'matchEnd') { if (this.vicCine) this._victoryCine(); else this._victoryCamera(); }
    else {
      const cin = M.cinematic, ent = M.entranceShot;
      if (ent) this.cam.entrance(ent, a, b, M.R);
      else if (cin) this.cam.cinematic(cin);
      else { this.cam.grapple = M.combat.throwSeq; this.cam.update(a, b, M.R); }
    }
    if (this.mode === 'fight') {
      this.ui.updateHealth(M.fighters);
      this.ui.updateMeter(M.fighters);
      this.ui.updateTimer(M);
      // last ten seconds: the clock ticks
      const tl = M.timeLeft;
      if (M.phase === 'fight' && !M.rules.training && tl !== this.lastTimeLeft && tl <= 10 && tl > 0) this.audio.play('tick');
      this.lastTimeLeft = tl;
    }
    this._present();
  }

  /* ---------------- presentation layer ---------------- */
  /** Per-fighter visual extras + full-screen overlays, after the sim step. */
  _present() {
    const fs = this.match.fighters;
    if (this.fighterFX.length !== fs.length || this.fighterFX.some((x, i) => x.f !== fs[i])) {
      this.fighterFX.forEach(x => x.dispose());
      this.fighterFX = fs.map(f => new RC.FighterFX(f, this.scene));
      this.fighterFX.forEach((x, i) => { x.opponent = fs[1 - i] || null; });
      this.cues = [{}, {}];
    }
    this.fighterFX.forEach(x => x.present());
    fs.forEach((f, i) => this._stateCues(f, i));

    const M = this.match, O = this.overlay;
    const fighting = this.mode === 'fight' || this.mode === 'paused';
    const low = fighting && !M.rules.training && M.phase === 'fight' && fs.some(f => f.hp > 0 && f.hp <= RC.Config.MAX_HP * 0.2);
    O.danger.classList.toggle('on', low);
    O.letterbox.classList.toggle('on', fighting && !!(M.combat.cine || M.ultFlash));
    O.vignette.classList.toggle('on', this.mode === 'paused' || this.mode === 'results' || !!M.combat.cine);
  }

  /** Footsteps, dash dust and landing puffs, from fighters' state changes. */
  _stateCues(f, i) {
    const c = this.cues[i];
    const s = f.state;
    if (s !== c.state) {
      if (s === 'dash' || s === 'backdash' || s === 'sidestep') {
        this.audio.play('dash', { volume: 0.8 });
        this.fx.spawn('puff', f.pos.clone().setY(0.08));
      } else if (s === 'getup') this.audio.play('step', { volume: 1.4 });
      c.state = s;
    }
    // footsteps on the walk/run cycle
    if (s === 'walkF' || s === 'walkB' || s === 'run') {
      const step = Math.floor((f.walkPhase || 0) / Math.PI);
      if (step !== c.step) {
        c.step = step;
        this.audio.play('step', { volume: s === 'run' ? 1 : 0.5 });
        if (s === 'run') this.fx.spawn('puff', f.pos.clone().setY(0.05));
      }
    }
  }

  /** Arena music in fights, menu music elsewhere; more layers when it's tense. */
  _updateMusic() {
    const A = this.audio, M = this.match;
    const fighting = this.mode === 'fight' || this.mode === 'paused';
    A.setTheme(fighting ? this.arenas.def.id : 'menu');
    A.setAmbience(this.arenas.def ? this.arenas.def.id : null);
    const tense = fighting && !M.rules.training && (M.finalRound || M.fighters.some(f => f.hp <= RC.Config.MAX_HP * 0.3) || (M.phase === 'fight' && M.timeLeft <= 15));
    A.setIntensity(tense ? 1 : 0);
  }

  _speedLines() {
    if (!RC.Settings.data.flash) return;
    const el = this.overlay.speed;
    el.classList.remove('on');
    void el.offsetWidth;            // restart the CSS animation
    el.classList.add('on');
  }

  _applyQuality() {
    const high = RC.Settings.data.quality === 'high';
    this.renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1) * 0.75);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.renderer.shadowMap.enabled !== high) {
      this.renderer.shadowMap.enabled = high;
      // materials must recompile to add/remove shadow sampling
      this.scene.traverse(o => {
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach(m => { m.needsUpdate = true; });
      });
    }
  }

  /* Presentation reacts to simulation events: sound, sparks, shake, callouts. */
  _handleEvents(events) {
    // (the match winner's cutscene runs after the mode has switched to 'results')
    if (this.mode !== 'fight' && this.mode !== 'paused' && !this.vicCine) return;
    const A = this.audio, FX = this.fx, UI = this.ui;
    const voice = (f) => (f.character.build.gender === 'f' ? 1.45 : 0.85);
    const fxOf = (f) => this.fighterFX.find(x => x.f === f);
    const crowd = this.arenas.def && this.arenas.def.id === 'underground';
    for (const e of events) {
      switch (e.type) {
        case 'attackStart':
          if (e.move.special && !e.move.ultimate && e.move.level !== 'throw') {
            A.play('special');
            UI.popup(e.fighter.index, e.move.name.toUpperCase(), 'special');
          }
          break;
        case 'whoosh': {
          const big = e.move.hitstop >= 9;
          A.play('whoosh', { long: big, volume: big ? 1 : 0.7 });
          if (big || e.move.special) A.play('grunt', { pitch: voice(e.fighter), volume: 0.8 });
          if (e.move.fx === 'wind') FX.spawn('wind', e.fighter.pos.clone().setY(1.0).addScaledVector(e.fighter.fwd, 0.5));
          break;
        }
        case 'hit': {
          const kind = e.finish ? 'ult' : e.counter ? 'counter' : e.heavy ? 'heavy' : 'hit';
          FX.spawn(kind, e.point);
          if (e.move.fx && e.move.fx !== 'quake') FX.spawn(e.move.fx, e.point);
          if (e.move.fx === 'quake') { FX.spawn('quake', e.defender.pos.clone()); A.play('quake'); }
          A.play(e.move.sfx || 'punch');
          if (e.counter) A.play('counter');
          A.play('hurt', { pitch: voice(e.defender), volume: e.heavy ? 1 : 0.6 });
          this.cam.shake(0.02 + e.dmg * 0.004 + (e.counter ? 0.05 : 0) + (e.finish ? 0.15 : 0));
          // presentation extras: body flash + flinch, impact light, sweat, zoom punch
          { const dfx = fxOf(e.defender); if (dfx) dfx.onHit(e); }
          FX.flashLight(e.point, e.finish ? 0xffd040 : e.counter ? 0xff6a2a : 0xffe0b0, e.heavy || e.counter || e.finish ? 4 : 2, e.heavy ? 12 : 8);
          if (e.heavy || e.counter || e.dmg >= 12) FX.spawn('sweat', e.point, { dir: e.defender.pos.clone().sub(e.attacker.pos).setY(0).normalize() });
          if (e.heavy || e.counter) this.cam.punch(e.counter ? 3.5 : 2);
          if (e.counter || e.finish) this._speedLines();
          if (crowd && (e.heavy || e.counter || e.combo >= 4)) { this.arenas.excite(0.35); if (e.combo >= 4 || e.counter) A.play('cheer', { volume: 0.7 }); }
          if (e.finish) { UI.whiteFlash(); A.play('ko', { volume: 0.6 }); }
          const side = e.attacker.index;
          if (e.counter) UI.popup(side, 'COUNTER HIT!', 'counter');
          if (e.combo >= 2) UI.combo(side, e.combo);
          break;
        }
        case 'comboEnd':
          if (e.attacker) UI.comboEnd(e.attacker.index, e.hits, e.damage);
          break;
        case 'meterFull':
          A.play('meter');
          UI.popup(e.fighter.index, 'ULTIMATE READY', 'ready');
          break;
        case 'ultStart':
          A.play('ult');
          this._speedLines();
          if (crowd) { this.arenas.excite(0.6); A.play('gasp'); }
          A.play('grunt', { pitch: voice(e.fighter) * 0.9, volume: 1 });
          FX.spawn('ult', e.fighter.pos.clone().setY(1.2));
          UI.ultFlash(e.fighter, e.move, (RC.Config.ULT_FREEZE / 60) * 1000 + 250);
          this.cam.shake(0.05);
          break;
        case 'wallSplat':
          FX.spawn('wall', e.point);
          FX.flashLight(e.point, 0xffc080, 4, 12);
          A.play('wall');
          this.cam.shake(0.12);
          this.cam.punch(2.5);
          this._speedLines();
          if (crowd) { this.arenas.excite(0.5); A.play('cheer', { volume: 0.6 }); }
          if (e.attacker) UI.popup(e.attacker.index, 'WALL SPLAT!', 'wall');
          break;
        case 'perfectGuard':
          FX.spawn('perfect', e.point);
          FX.flashLight(e.point, 0x9ff0ff, 3, 10);
          A.play('perfect');
          UI.popup(e.defender.index, 'PERFECT GUARD', 'perfect');
          this.cam.shake(0.02);
          break;
        case 'quake':
          FX.spawn('quake', e.point);
          A.play('quake');
          this.cam.shake(0.15);
          break;
        case 'block':
          FX.spawn('block', e.point);
          { const dfx = fxOf(e.defender); if (dfx) dfx.onBlock(); }
          A.play('block');
          this.cam.shake(0.012);
          break;
        case 'parry':
          FX.spawn('parry', e.point);
          FX.flashLight(e.point, 0xfff060, 4, 12);
          this._speedLines();
          A.play('parry');
          UI.popup(e.defender.index, 'PARRY!', 'parry');
          this.cam.shake(0.04);
          break;
        case 'grab':
          A.play('grab');
          UI.popup(e.attacker.index, e.throwName.toUpperCase() + '!', e.command || e.counter ? 'counter' : '');
          if (e.counter) { A.play('counter'); this._speedLines(); }
          this.cam.punch(1.5);
          break;
        case 'throwBreak':
          FX.spawn('block', e.point);
          A.play('break');
          UI.popup(e.defender.index, 'BREAK!', 'break');
          break;
        case 'throwWhoosh':
          A.play('whoosh', { long: true });
          A.play('grunt', { pitch: voice(e.fighter), volume: 0.9 });
          break;
        case 'throwRoar':
          A.play('grunt', { pitch: voice(e.fighter) * 0.85, volume: 1 });
          this.cam.shake(0.03);
          break;
        case 'impact':
          FX.spawn('hit', e.point);
          A.play(e.sfx || 'punch', { volume: 0.8 });
          this.cam.shake(0.025);
          break;
        case 'land':
          FX.spawn('dust', e.fighter.pos.clone().setY(0.1));
          A.play('land');
          this.cam.shake(0.05);
          break;
        case 'ko': {
          const dbl = this.match.fighters.every(f => f.ko);
          A.play('ko');
          A.duckMusic(3, 0.15);
          A.announce(dbl ? 'Double K. O.!' : 'K. O.!', { rate: 0.8 });
          this.cam.shake(0.2);
          this.cam.punch(5);
          this._speedLines();
          UI.whiteFlash();
          FX.spawn('ko', e.loser.pos.clone().setY(1.1));
          FX.flashLight(e.loser.pos.clone().setY(1.2), 0xffffff, 7, 30);
          if (crowd) { this.arenas.excite(1); A.play('cheer', { big: true }); }
          UI.banner(dbl ? 'DOUBLE K.O.' : 'K.O.', 1700, false, true);
          break;
        }
        case 'timeUp':
          A.play('ko', { volume: 0.5 });
          A.play('bell', { count: 3 });
          A.announce('Time!');
          UI.banner('TIME UP', 1300, false, true);
          break;
        case 'roundResult': {
          const name = e.winner ? (e.winner.character.short || e.winner.character.name.split(' ')[0]) : '';
          const text = e.draw ? 'DRAW' : e.perfect ? 'PERFECT!' : `${name} WINS`;
          UI.banner(text, 2000, true);
          if (e.perfect) A.play('perfect');
          if (e.perfect) A.announce('Perfect!', { rate: 0.85 });
          else if (e.draw) A.announce('Draw.');
          if (crowd && !e.draw) A.play('cheer', { volume: 0.6 });
          UI.updatePips(e.wins, this.match.rules.winsNeeded);
          break;
        }
        case 'roundStart':
          if (e.round > 1) {
            UI.resetHealth();
            FX.clear();
            const [a, b] = this.match.fighters;
            this.cam.snap(a, b, this.match.R);
            this.cam.startIntro(60);
          }
          break;
        case 'entranceStart':
          UI.cinema(true);
          break;
        case 'entranceShot': {
          const ch = e.fighter.character;
          UI.entranceCard(e.fighter);
          A.play('whoosh', { volume: 0.7 });
          A.announce(ch.name.toLowerCase().replace(/\b\w/g, m => m.toUpperCase()) + '!', { rate: 0.95 });
          this.arenas.excite(0.35);
          break;
        }
        case 'entrancePose':
          // the big moment of the pose: punch-in, a thud, the crowd pops
          this.cam.punch(2.2);
          this.cam.shake(0.035);
          A.play('kick', { volume: 0.9 });
          A.play('grunt', { pitch: voice(e.fighter) * 0.9, volume: 0.9 });
          this.arenas.excite(0.9);
          break;
        case 'entranceFaceoff':
          UI.entranceCard(null);
          UI.vsSplash(this.match.fighters, this.arenas.def.name, 1250);
          A.play('meter', { volume: 0.8 });
          break;
        case 'entranceEnd':
          UI.entranceCard(null);
          UI.cinema(false);
          if (e.skipped) UI.hideVsSplash();
          break;
        case 'roundIntro':
          UI.banner(e.final ? 'FINAL ROUND' : `ROUND ${e.round}`, 1050, false, true);
          A.play('meter', { volume: 0.7 });
          A.announce(e.final ? 'Final round.' : 'Round ' + (['one', 'two', 'three', 'four', 'five'][e.round - 1] || e.round) + '.');
          break;
        case 'fightStart':
          UI.banner('FIGHT!', 850, false, true);
          A.play('bell');
          A.announce('Fight!', { rate: 1.05 });
          this._speedLines();
          break;
        case 'matchEnd':
          this.mode = 'results';
          if (e.winner) {
            // the winner gets a cutscene first; the results screen follows it
            this.vicCine = true; this.vicEvent = e; this.vicT = 0;
            this.vicPrev = [this.input.sample(0), this.input.sample(1)];
            setTimeout(() => { if (this.vicCine) UI.cinema(true); }, 900);
          } else {
            setTimeout(() => { if (this.mode === 'results') { UI.showHUD(false); UI.showResults(e, this.match.fighters); } }, 1200);
            setTimeout(() => A.announce('Draw game.'), 600);
          }
          if (crowd) A.play('cheer', { big: true });
          break;
        case 'victoryStart': {
          UI.cinema(true);
          const w = this.vicEvent.wins, i = e.winner.index;
          setTimeout(() => { if (this.vicCine) UI.entranceCard(e.winner, `MATCH WINNER · ${w[i]}–${w[1 - i]}`); }, 1500);
          this.arenas.excite(0.6);
          break;
        }
        case 'victoryPose': {
          const ch = e.winner.character;
          this.cam.punch(2.4);
          this.cam.shake(0.03);
          A.play('kick', { volume: 0.8 });
          A.play('grunt', { pitch: voice(e.winner) * 0.9, volume: 1 });
          A.announce(ch.name.toLowerCase().replace(/\b\w/g, m => m.toUpperCase()) + ' wins!', { rate: 0.95 });
          this.arenas.excite(1);
          break;
        }
      }
    }
  }

  _attractCamera(a, b) {
    this.attractAngle += 0.0025;
    const mid = new THREE.Vector3().addVectors(a.pos, b.pos).multiplyScalar(0.5);
    const r = 6.2;
    const ang = Math.sin(this.attractAngle) * 0.9;
    this.camera.position.set(mid.x + Math.sin(ang) * r, 1.9 + Math.sin(this.attractAngle * 1.7) * 0.3, mid.z + Math.cos(ang) * r);
    this.camera.lookAt(mid.x, 1.15, mid.z);
  }

  _resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
};

window.addEventListener('DOMContentLoaded', () => {
  if (!window.THREE) {
    const el = document.getElementById('boot-error');
    el.classList.remove('hidden');
    el.innerHTML = 'Could not load the 3D engine (Three.js).<br>Check your internet connection and reload — the engine is loaded from unpkg.com.<br>' +
      '<small>To play fully offline, see README → "Offline play".</small>';
    return;
  }
  try {
    window.game = new RC.Game();
  } catch (err) {
    console.error(err);
    const el = document.getElementById('boot-error');
    el.classList.remove('hidden');
    el.textContent = 'Failed to start: ' + err.message;
  }
});
