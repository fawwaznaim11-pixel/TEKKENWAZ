/* =====================================================================
 * MatchManager — owns the two fighters and advances the deterministic
 * simulation one fixed frame at a time:
 *   hitstop → inputs → fighter state machines → pushbox collision →
 *   arena bounds → screen axis → pose → CombatSystem → K.O. sequence.
 * Presentation reads `events` after each step.
 *
 * Round flow (all inside the deterministic sim, so online play can run
 * the exact same thing):
 *   intro → fight → (ko | timeup) → roundResult → next round … → matchEnd
 * Inputs are ignored outside the 'fight' phase.
 * ===================================================================== */
/** Round-1 entrance cutscene timing (sim frames). Each fighter gets a shot:
 * walk in from behind their mark, then their signature pose. Then a face-off. */
RC.Entrance = {
  SHOT: 170,          // frames per fighter
  WALK: 62,           // walk-in part of the shot
  FACE: 80,           // face-off shot at the end
  BACK: 3.0,          // how far behind the mark they start (m)
  IMPACT: { aria: 30, goran: 40, adam: 45, onyx: 33 },   // pose frame of the big moment (camera punch, crowd pop)
  ease: (k) => 1 - (1 - k) * (1 - k),           // walk slows into the mark
  get total() { return this.SHOT * 2 + this.FACE; },
};

/** Match-winner cutscene timing (sim frames from when the champion starts celebrating). */
RC.Victory = {
  OVER: 100,          // shot 1: low, past the beaten opponent, up at the winner
  HERO: 240,          // shot 2 ends: close orbit on the celebration
  LEN: 360,           // shot 3 ends: crane up over the arena, then the results screen
  TURN_AT: 70,        // the winner turns from the opponent to the crowd
  IMPACT: { aria: 128, goran: 140, adam: 136, onyx: 140 },   // the big beat of each celebration
};

RC.MatchManager = class {
  constructor(scene, hitboxes) {
    this.scene = scene;
    this.hitboxes = hitboxes;
    this.combat = new RC.CombatSystem(this, hitboxes);
    this.fighters = [];
    this.R = new THREE.Vector3(1, 0, 0);   // "screen right" axis
    this.bounds = { type: 'circle', r: 6.5 };
    this.frame = 0;
    this.events = [];
    this.hitstop = 0;
    this.phase = 'fight';                  // intro | fight | ko | timeup | matchEnd
    this.phaseFrame = 0;
    this.koFrame = 0;
    this.ultFlash = null;                  // { fighter, t } while an ultimate's activation freeze plays
    this.rules = { winsNeeded: 2, time: RC.Config.ROUND_TIME, training: false };
    this.round = 1;
    this.roundWins = [0, 0];
    this.timer = this.rules.time * RC.Config.SIM_HZ;
    this.stats = [this._blankStats(), this._blankStats()];
  }

  _blankStats() { return { damage: 0, maxCombo: 0, ultimates: 0, perfects: 0, rounds: 0 }; }

  /* ---------------- match / round flow ---------------- */
  /** Begin a full match (best-of-3 by default) with the current fighters. */
  startMatch(rules = {}) {
    this.rules = Object.assign({ winsNeeded: 2, time: RC.Config.ROUND_TIME, training: false }, rules);
    this.round = 1;
    this.roundWins = [0, 0];
    this.stats = [this._blankStats(), this._blankStats()];
    this.fighters.forEach(f => { f.meter = 0; });
    this.startRound();
  }

  startRound() {
    this.resetRound(true);
    this.timer = this.rules.time * RC.Config.SIM_HZ;
    this.introShort = false;
    // first round of a match: the entrance cutscene plays before ROUND 1
    if (this.round === 1 && this.rules.entrance && !this.rules.training) { this._startEntrance(); return; }
    if (this.rules.training) {
      this.phase = 'fight';
      this.events.push({ type: 'roundStart', round: 0, training: true });
      return;
    }
    this.phase = 'intro';
    this.phaseFrame = 0;
    // both fighters play their intro routine until FIGHT!
    this.fighters.forEach(f => f.forceState('intro'));
    this.events.push({ type: 'roundStart', round: this.round });
  }

  /* ---------------- entrance cutscene ---------------- */
  _startEntrance() {
    this.phase = 'entrance';
    this.phaseFrame = 0;
    this.skipPrev = [{}, {}];
    this.entMarks = this.fighters.map(f => f.pos.clone());
    this.fighters.forEach(f => { f.forceState('entrance'); f.entranceT = -1; });
    this._placeEntrance();
    this.fighters.forEach(f => f.animate());
    this.events.push({ type: 'entranceStart' });
    this.events.push({ type: 'entranceShot', fighter: this.fighters[0] });
  }

  /** Where each fighter is during the cutscene (pure function of the frame, so it's deterministic). */
  _placeEntrance() {
    const E = RC.Entrance;
    this.fighters.forEach((f, i) => {
      const mark = this.entMarks[i], other = this.entMarks[1 - i];
      const dir = new THREE.Vector3(other.x - mark.x, 0, other.z - mark.z).normalize();
      const local = this.phaseFrame - i * E.SHOT;
      const k = RC.M.clamp(local / E.WALK, 0, 1);
      f.pos.copy(mark).addScaledVector(dir, -E.BACK * (1 - E.ease(local < 0 ? 0 : k)));
      f.vel.set(0, 0, 0);
      f.yaw = Math.atan2(dir.x, dir.z);
      f.fwd.copy(dir);
      f.entranceT = local;
    });
  }

  _endEntrance(skipped) {
    this.fighters.forEach((f, i) => { f.pos.copy(this.entMarks[i]); f.entranceT = null; f.forceState('intro'); });
    this.phase = 'intro';
    this.phaseFrame = 0;
    this.introShort = true;          // the cutscene already introduced everyone: shorter ROUND 1 lead-in
    this.events.push({ type: 'entranceEnd', skipped });
    this.events.push({ type: 'roundStart', round: this.round, afterEntrance: true });
  }

  /** Victory cutscene shot for the camera (null when there's no winner, e.g. a draw). */
  get victoryShot() {
    if (this.phase !== 'matchEnd' || !this.matchWinner) return null;
    const V = RC.Victory, t = Math.max(0, this.champFrame);
    const winner = this.matchWinner, loser = this.fighters[1 - winner.index];
    const type = t < V.OVER ? 'over' : t < V.HERO ? 'hero' : 'crane';
    return { type, t, winner, loser, started: this.champFrame >= 0, done: t >= V.LEN };
  }

  /** What the camera should show during the cutscene, or null. */
  get entranceShot() {
    if (this.phase !== 'entrance') return null;
    const E = RC.Entrance, pf = this.phaseFrame;
    if (pf >= E.SHOT * 2) return { type: 'faceoff', t: pf - E.SHOT * 2, len: E.FACE };
    const i = pf < E.SHOT ? 0 : 1;
    return { type: 'hero', fighter: this.fighters[i], t: pf - i * E.SHOT, len: E.SHOT };
  }

  /** The deciding round: both players are one win away. */
  get finalRound() { return this.roundWins.every(w => w === this.rules.winsNeeded - 1); }
  get timeLeft() { return Math.ceil(this.timer / RC.Config.SIM_HZ); }

  _roundResult(winner, how) {
    const C = RC.Config;
    const loser = winner ? this.fighters[1 - winner.index] : null;
    // a PERFECT is a K.O. without taking a single point of damage
    const perfect = !!winner && how === 'ko' && winner.hp === C.MAX_HP;
    if (winner) {
      this.roundWins[winner.index]++;
      this.stats[winner.index].rounds++;
      if (perfect) this.stats[winner.index].perfects++;
      this.celebrant = winner;
      // beaten on the clock: the loser is left gasping, hands on knees
      if (how === 'time' && loser && loser.isActionable) loser.forceState('defeat');
    }
    this.events.push({ type: 'roundResult', winner, loser, perfect, draw: !winner, how, wins: this.roundWins.slice(), round: this.round });
  }

  _nextRound() {
    const need = this.rules.winsNeeded;
    const champ = this.roundWins.findIndex(w => w >= need);
    if (champ >= 0 || this.round >= RC.Config.MAX_ROUNDS) {
      this.phase = 'matchEnd';
      this.phaseFrame = 0;
      const winner = champ >= 0 ? this.fighters[champ]
        : this.roundWins[0] === this.roundWins[1] ? null : this.fighters[this.roundWins[0] > this.roundWins[1] ? 0 : 1];
      this.matchWinner = winner;
      this.celebrant = winner;
      this.champFrame = -1;           // victory cutscene starts once the winner is back on their feet
      this.events.push({ type: 'matchEnd', winner, wins: this.roundWins.slice(), stats: this.stats });
      return;
    }
    this.round++;
    this.startRound();
  }

  /** Runs once per frame before the fighters move; returns false to skip the rest of the step. */
  _updateFlow(inputs) {
    const C = RC.Config;
    this.phaseFrame++;
    // the round's winner celebrates as soon as they're back on their feet
    if (this.celebrant && this.celebrant.isActionable) this.celebrant.forceState('victory');
    switch (this.phase) {
      case 'matchEnd': {
        const w = this.matchWinner;
        if (!w) break;
        // the champion takes over from the round-win celebration as soon as they're standing
        if (this.champFrame < 0 && (w.state === 'victory' || w.isActionable)) {
          this.champFrame = 0;
          w.forceState('champion');
          const l = this.fighters[1 - w.index];
          if (l.isActionable) l.forceState('defeat');
          this.events.push({ type: 'victoryStart', winner: w });
        } else if (this.champFrame >= 0) {
          this.champFrame++;
          const V = RC.Victory;
          // turn from the beaten opponent to face the crowd and the camera
          if (this.champFrame > V.TURN_AT) w.yaw = RC.M.angleLerp(w.yaw, Math.atan2(-this.R.z, this.R.x), 0.06);
          if (this.champFrame === (V.IMPACT[w.character.id] || 130)) this.events.push({ type: 'victoryPose', winner: w });
          if (this.champFrame === V.LEN) this.events.push({ type: 'victoryEnd', winner: w });
        }
        break;
      }
      case 'entrance': {
        const E = RC.Entrance, pf = this.phaseFrame;
        // either player can skip with an attack button (a fresh press, after the first moment)
        const btn = ['lp', 'rp', 'lk', 'rk'];
        const skip = (inputs || []).some((inp, i) => inp && btn.some(b => inp[b] && !this.skipPrev[i][b]));
        this.skipPrev = (inputs || [{}, {}]).map(inp => Object.assign({}, inp));
        if (skip && pf > 20) { this._endEntrance(true); break; }
        this.fighters.forEach((f, i) => {
          const local = pf - i * E.SHOT;
          if (local === 0) this.events.push({ type: 'entranceShot', fighter: f });
          if (local === E.WALK + (E.IMPACT[f.character.id] || 40)) this.events.push({ type: 'entrancePose', fighter: f });
        });
        if (pf === E.SHOT * 2) this.events.push({ type: 'entranceFaceoff' });
        this._placeEntrance();
        if (pf >= E.total) this._endEntrance(false);
        break;
      }
      case 'intro': {
        const len = this.round === 1 && !this.introShort ? C.INTRO_FRAMES_FIRST : C.INTRO_FRAMES;
        if (this.phaseFrame === len - 70) this.events.push({ type: 'roundIntro', round: this.round, final: this.finalRound });
        if (this.phaseFrame >= len) {
          this.phase = 'fight';
          this.phaseFrame = 0;
          this.fighters.forEach(f => { if (f.state === 'intro') f.forceState('idle'); });
          this.events.push({ type: 'fightStart', round: this.round });
        }
        break;
      }
      case 'fight':
        // the clock stops during freezes and ultimate cinematics
        if (this.rules.time > 0 && !this.rules.training && this.hitstop === 0 && !this.combat.cine) {
          this.timer--;
          if (this.timer <= 0) {
            this.timer = 0;
            this.phase = 'timeup';
            this.phaseFrame = 0;
            const [a, b] = this.fighters;
            this.timeupWinner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
            this.events.push({ type: 'timeUp' });
          }
        }
        break;
      case 'ko':
        this.koFrame++;
        if (this.koFrame === 110) {
          const bothDown = this.fighters.every(f => f.ko);
          this._roundResult(bothDown ? null : this.winner, bothDown ? 'doubleKO' : 'ko');
        }
        if (this.koFrame >= C.KO_FRAMES) { this._nextRound(); return false; }
        break;
      case 'timeup':
        if (this.phaseFrame === 70) this._roundResult(this.timeupWinner, 'time');
        if (this.phaseFrame >= C.TIMEUP_FRAMES) { this._nextRound(); return false; }
        break;
    }
    return true;
  }

  /** Training: health and meter refill once a combo is over and the fighter is back on their feet. */
  _trainingRefill() {
    const C = RC.Config;
    for (const f of this.fighters) {
      const needs = f.hp < C.MAX_HP || f.meter < C.METER_MAX;
      if (needs && f.isActionable && !this.combat.combo.inCombo(f) && !this.combat.cine) {
        f.refillWait = (f.refillWait || 0) + 1;
        if (f.refillWait > 50) { f.hp = C.MAX_HP; f.gainMeter(C.METER_MAX); f.refillWait = 0; }
      } else f.refillWait = 0;
    }
  }

  _collectStats() {
    for (const e of this.events) {
      // (damage dealt is counted in CombatSystem._damage, so overkill isn't included)
      if (e.type === 'hit') {
        const s = this.stats[e.attacker.index];
        s.maxCombo = Math.max(s.maxCombo, e.combo || 1);
      } else if (e.type === 'cineStart') this.stats[e.attacker.index].ultimates++;
    }
  }

  /** What the camera should frame specially right now (ultimate flash / cinematic), or null. */
  get cinematic() {
    const c = this.combat.cine;
    if (c) return { type: 'cine', attacker: c.att, defender: c.def, t: c.t };
    if (this.ultFlash) return { type: 'flash', attacker: this.ultFlash.fighter, t: RC.Config.ULT_FREEZE - this.ultFlash.t };
    return null;
  }

  /** Load the fighters. Until startMatch() is called the match is a free sandbox (no clock, no K.O.). */
  start(charIds, outfits, arena) {
    this.end();
    this.bounds = arena.bounds;
    this.frame = 0;
    this.rules = { winsNeeded: 2, time: 0, training: true };
    this.round = 1;
    this.roundWins = [0, 0];
    charIds.forEach((id, i) => {
      const f = new RC.PlayerController(i, RC.getCharacter(id), outfits[i] || 0);
      this.scene.add(f.model.root);
      this.hitboxes.register(f);
      this.fighters.push(f);
    });
    this.resetRound();
  }

  /** Put both fighters back at their marks with full health (meter carries over between rounds if asked). */
  resetRound(keepMeter = false) {
    const half = RC.Config.START_DISTANCE / 2;
    this.R.set(1, 0, 0);
    this.fighters.forEach((f, i) => {
      const meter = f.meter || 0;
      f.reset(new THREE.Vector3(i === 0 ? -half : half, 0, 0), i === 0 ? Math.PI / 2 : -Math.PI / 2);
      if (keepMeter) f.meter = meter;
    });
    this.combat.reset();
    this.hitstop = 0;
    this.dramaFrames = 0;
    this.phase = 'fight';
    this.phaseFrame = 0;
    this.celebrant = null;
    this.koFrame = 0;
    this.ultFlash = null;
    this.events.length = 0;
    this.fighters.forEach(f => f.animate());
    this.hitboxes.update();
  }

  end() {
    this.fighters.forEach(f => { this.scene.remove(f.model.root); f.dispose(); });
    this.fighters = [];
    this.hitboxes.clear();
  }

  onKO(winner, loser) {
    if (this.phase !== 'fight') return;
    this.phase = 'ko';
    this.koFrame = 0;
    this.winner = winner;
    this.loser = loser;
    this.events.push({ type: 'ko', winner, loser, perfect: winner.hp === RC.Config.MAX_HP });
  }

  /** True while the K.O. slow-motion is playing (main loop slows the sim). */
  get slowMotion() { return this.phase === 'ko' && this.koFrame < RC.Config.KO_SLOWMO_FRAMES; }

  /** Brief dramatic slow motion (counter throws, ultimate finishers) for this many sim frames. */
  drama(frames) { this.dramaFrames = Math.max(this.dramaFrames || 0, frames); }

  /** How much slower than real time the sim should run right now (1 = normal).
   * Only the wall-clock pacing changes: the simulation still advances frame by
   * frame, so timers, physics and online sync are unaffected. */
  get timeScale() {
    if (this.slowMotion) return 3;
    if (this.dramaFrames > 0) return 1 + RC.M.smooth(Math.min(1, this.dramaFrames / 12)) * 1.2;
    return 1;
  }

  /** Advance exactly one simulation frame with the given input objects. */
  step(inputs) {
    this.events.length = 0;
    if (this.fighters.length < 2) return;
    this.frame++;
    if (this.dramaFrames > 0) this.dramaFrames--;
    const [a, b] = this.fighters;

    // inputs count only if the round was already live at the start of this frame
    const live = this.phase === 'fight';
    if (!this._updateFlow(inputs)) return;
    if (!live || this.phase !== 'fight') inputs = [RC.emptyInput(), RC.emptyInput()];
    if (this.rules.training) this._trainingRefill();

    // impact freeze: nothing moves, but the frame still counts for presentation
    if (this.hitstop > 0) {
      this.hitstop--;
      if (this.ultFlash && --this.ultFlash.t <= 0) this.ultFlash = null;
      a.bufferInput(inputs[0]);
      b.bufferInput(inputs[1]);
      return;
    }

    a.step(inputs[0], b, this.R);
    b.step(inputs[1], a, this.R);

    const locked = (f) => ['grabbed', 'grabbing', 'cine'].includes(f.state) || !!this.combat.cine;
    a.touchingWall = b.touchingWall = false;
    for (let i = 0; i < 2; i++) {
      if (!locked(a) && !locked(b)) this._resolvePush(a, b);
      a.touchingWall = this._clampToBounds(a) || a.touchingWall;
      b.touchingWall = this._clampToBounds(b) || b.touchingWall;
    }
    // fighters knocked into the wall mid-combo get splatted against it
    if (a.touchingWall) this.combat.tryWallSplat(a);
    if (b.touchingWall) this.combat.tryWallSplat(b);

    this._updateScreenAxis(a, b);

    a.animate();
    b.animate();
    this.hitboxes.update();

    this.combat.update(a, b);

    for (const f of this.fighters) {
      for (const e of f.events) {
        this.events.push(e);
        if (e.type === 'ultStart') {
          // the whole fight freezes while the ultimate is announced
          this.hitstop = RC.Config.ULT_FREEZE;
          this.ultFlash = { fighter: e.fighter, t: RC.Config.ULT_FREEZE };
        }
      }
      f.events.length = 0;
    }
    this._collectStats();
  }

  _resolvePush(a, b) {
    // let a jumping fighter pass over a crouching/grounded one's head
    // (juggled fighters keep their pushbox so attackers can't run underneath them)
    const jumping = (f) => f.state === 'air' || f.state === 'jumpSquat' || (f.state === 'attack' && f.move.air);
    if (Math.abs(a.pos.y - b.pos.y) > 1.1 && (jumping(a) || jumping(b))) return;
    // fighters lying on the floor don't block movement
    if (a.state === 'down' || b.state === 'down' || a.state === 'koDown' || b.state === 'koDown') return;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    let d = Math.hypot(dx, dz);
    const minD = a.pushRadius + b.pushRadius;
    if (d >= minD) return;
    let nx, nz;
    if (d < 1e-4) { nx = this.R.x; nz = this.R.z; d = 0; }
    else { nx = dx / d; nz = dz / d; }
    const overlap = minD - d;

    // a fighter already against the wall doesn't move; the other takes it all
    const aw = a.touchingWall ? 0 : b.touchingWall ? 1 : 0.5;
    const bw = 1 - aw;
    a.pos.x -= nx * overlap * aw;  a.pos.z -= nz * overlap * aw;
    b.pos.x += nx * overlap * bw;  b.pos.z += nz * overlap * bw;
  }

  _clampToBounds(f) {
    const bd = this.bounds;
    const r = f.pushRadius;
    // also records how far the fighter is from the wall (wall splats)
    if (bd.type === 'circle') {
      const max = bd.r - r;
      const d = Math.hypot(f.pos.x, f.pos.z);
      f.wallDist = Math.max(0, max - d);
      if (d > max) { f.pos.x *= max / d; f.pos.z *= max / d; return true; }
      return false;
    }
    let hit = false;
    const mx = bd.hx - r, mz = bd.hz - r;
    if (f.pos.x > mx) { f.pos.x = mx; hit = true; }
    if (f.pos.x < -mx) { f.pos.x = -mx; hit = true; }
    if (f.pos.z > mz) { f.pos.z = mz; hit = true; }
    if (f.pos.z < -mz) { f.pos.z = -mz; hit = true; }
    f.wallDist = Math.min(mx - Math.abs(f.pos.x), mz - Math.abs(f.pos.z));
    return hit;
  }

  /* R follows the P1→P2 line but never flips sign abruptly, so when the
   * fighters cross (jump-over, back throw) they swap screen sides,
   * exactly like a traditional 3D fighter. */
  _updateScreenAxis(a, b) {
    const d = new THREE.Vector3(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z);
    if (d.lengthSq() < 0.04) return;
    d.normalize();
    if (d.dot(this.R) < 0) d.negate();
    this.R.copy(d);
  }

  debugText() {
    return this.fighters.map((f, i) => {
      const s = f.snapshot();
      return `P${i + 1} ${f.character.name.padEnd(12)} hp ${String(s.hp).padStart(3)} mtr ${String(Math.floor(f.meter)).padStart(3)}  ${s.state.padEnd(18)} f${String(s.f).padStart(3)}  ` +
        `pos(${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)})${f.touchingWall ? '  WALL' : ''}${f.comboCount ? '  combo ' + f.comboCount : ''}`;
    }).join('\n') + `\nframe ${this.frame}  hitstop ${this.hitstop}  phase ${this.phase}`;
  }
};
