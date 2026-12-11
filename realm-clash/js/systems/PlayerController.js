/* =====================================================================
 * PlayerController — one fighter's simulation state machine.
 * Pure logic driven by one input object per fixed frame, so the same
 * code runs for local play and (Stage 7) networked play.
 *
 * Movement states:  idle walkF walkB dash run backdash crouch
 *                   jumpSquat air land sidestep
 * Combat states:    attack hitstun blockstun knockdown juggle down getup
 *                   grabbing grabbed throwBreak koDown wallSplat cine
 * Hits, blocks and throws are applied from outside by CombatSystem.
 * ===================================================================== */
RC.PlayerController = class {
  static NEUTRAL = ['idle', 'walkF', 'walkB', 'crouch', 'run'];
  static BUTTONS = ['lp', 'rp', 'lk', 'rk'];

  constructor(index, character, outfitIndex = 0) {
    this.index = index;               // 0 = P1, 1 = P2
    this.character = character;
    this.model = new RC.FighterModel(character, outfitIndex);
    this.anim = new RC.AnimationController(this.model);

    const s = character.stats;
    this.speedMul = 0.75 + s.speed * 0.045;                    // speed 5 → 0.98, 9 → 1.16
    this.dmgOut = 0.82 + s.strength * 0.03;                     // strength 9 → 1.09
    this.dmgIn = 1.18 - s.defence * 0.03;                       // defence 8 → 0.94
    // pushWidth overrides the shoulder width for body collision (a broad-shouldered model would otherwise hold everyone out of jab range)
    this.pushRadius = RC.Config.PUSHBOX_RADIUS * (character.pushWidth || character.build.shoulders) * character.build.height;
    this.events = [];

    this.reset(new THREE.Vector3(), 0);
  }

  reset(pos, yaw) {
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = yaw;
    this.fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.state = 'idle';
    this.stateFrame = 0;
    this.prev = RC.emptyInput();
    this.frame = 0;
    this.lastTap = { right: -99, left: -99 };
    this.jumpDir = 0;
    this.sidestepDir = 0;
    this.sidestepSign = 1;
    this.walkPhase = 0;
    this.screenSide = 1;              // +1 if I'm on the left of the screen
    this.touchingWall = false;
    this.wallDist = 99;               // distance to the arena wall (set by MatchManager)

    // combat
    this.hp = RC.Config.MAX_HP;
    this.move = null;
    this.moveFrame = 0;
    this.hasContact = false;          // this move touched the opponent (hit or block)
    this.hitDone = false;             // this move already dealt its hit
    this.stun = 0;
    this.reaction = 'mid';
    this.slide = 0;
    this.comboCount = 0;              // hits taken in the current combo
    this.ko = false;
    this.visualSpin = 0; this.pair = null;
    this.buf = { lp: -99, rp: -99, lk: -99, rk: -99 };
    this.used = { lp: -1, rp: -1, lk: -1, rk: -1 };
    this.pressed = { lp: false, rp: false, lk: false, rk: false };
    this.holdBack = false;
    this.holdDown = false;
    this.airAttackUsed = false;
    this.backFrame = -99;             // frame 'back' was last pressed (perfect guard)
    this.meter = 0;                   // special meter, 0..METER_MAX
    this.previewQueue = null;
    this.refillWait = 0;
    this.hitCount = 0;            // alternates hit-reaction twist (pose → hitboxes: part of the sim)
    this.events.length = 0;
    if (this.anim) this.anim.reset();
    this._syncModel();
  }

  setState(s) {
    if (this.state !== s) { this.state = s; this.stateFrame = 0; }
  }
  forceState(s) { this.state = s; this.stateFrame = 0; }

  /* ---------------- queries used by CombatSystem / animation ---------------- */
  get isActionable() { return RC.PlayerController.NEUTRAL.includes(this.state); }
  get isAirborne() {
    return ['air', 'juggle', 'knockdown'].includes(this.state) || (this.state === 'attack' && !!this.move.air);
  }
  get isCrouching() {
    return this.state === 'crouch' || (this.state === 'attack' && !!this.move.crouch) ||
      ((this.state === 'blockstun' || this.state === 'hitstun') && this.crouchStun);
  }
  get canGuard() { return ['idle', 'walkF', 'walkB', 'crouch', 'blockstun', 'land'].includes(this.state); }
  get isInvulnerable() {
    if (this.state === 'attack' && this.move.ultimate && this.moveFrame < this.move.startup) return true; // ultimate startup
    return ['down', 'getup', 'grabbed', 'grabbing', 'koDown', 'throwBreak', 'cine'].includes(this.state) || this.ko;
  }
  get meterFull() { return this.meter >= RC.Config.METER_MAX; }

  gainMeter(n) {
    if (n <= 0 || this.ko) return;
    const was = this.meterFull;
    this.meter = Math.min(RC.Config.METER_MAX, this.meter + n);
    if (!was && this.meterFull) this.events.push({ type: 'meterFull', fighter: this });
  }
  /** Being hit now would be a counter hit (caught during an attack's startup or recovery). */
  get isCounterable() {
    if (this.state !== 'attack' || this.move.stance) return false;
    const m = this.move;
    return this.moveFrame < m.startup || this.moveFrame >= m.startup + m.active;
  }
  get attackActive() {
    if (this.state !== 'attack') return false;
    const m = this.move;
    return this.moveFrame >= m.startup && this.moveFrame < m.startup + m.active;
  }

  /**
   * Advance one simulation frame.
   * @param inp   input object for this frame
   * @param opp   the opposing PlayerController
   * @param R     shared "screen-right" axis (THREE.Vector3, flat, unit)
   */
  step(inp, opp, R) {
    const C = RC.Config;
    this.frame++;
    this.stateFrame++;

    // --- relative directions ---
    const toOpp = new THREE.Vector3(opp.pos.x - this.pos.x, 0, opp.pos.z - this.pos.z);
    const dist = Math.max(0.0001, toOpp.length());
    const fwd = toOpp.clone().divideScalar(dist);
    this.screenSide = toOpp.dot(R) >= 0 ? 1 : -1;
    const onLeft = this.screenSide > 0;

    const holdF = onLeft ? inp.right : inp.left;
    const holdB = onLeft ? inp.left : inp.right;
    if (holdB && !this.holdBack) this.backFrame = this.frame;
    this.holdBack = holdB;
    this.holdDown = inp.down;
    const pressedRight = inp.right && !this.prev.right;
    const pressedLeft = inp.left && !this.prev.left;

    let dashF = false, dashB = false;
    if (pressedRight) {
      if (this.frame - this.lastTap.right <= C.DOUBLE_TAP_WINDOW) { if (onLeft) dashF = true; else dashB = true; this.lastTap.right = -99; }
      else this.lastTap.right = this.frame;
    }
    if (pressedLeft) {
      if (this.frame - this.lastTap.left <= C.DOUBLE_TAP_WINDOW) { if (onLeft) dashB = true; else dashF = true; this.lastTap.left = -99; }
      else this.lastTap.left = this.frame;
    }

    let anyPress = false;
    for (const b of RC.PlayerController.BUTTONS) {
      this.pressed[b] = inp[b] && !this.prev[b];
      if (this.pressed[b]) { this.buf[b] = this.frame; anyPress = true; }
    }

    const pressSsIn = inp.ssIn && !this.prev.ssIn;
    const pressSsOut = inp.ssOut && !this.prev.ssOut;
    const sp = this.speedMul;
    const ctx = { inp, holdF, holdB, dashF, dashB, pressSsIn, pressSsOut, fwd, R };

    // --- state machine ---
    switch (this.state) {
      case 'idle': case 'walkF': case 'walkB': case 'crouch':
        this._neutral(ctx, true);
        break;
      case 'run':
        if (!this._tryAttack(ctx) && (!holdF || inp.down || inp.up || pressSsIn || pressSsOut)) this._neutral(ctx, false);
        break;
      case 'land':
        if (this.stateFrame >= 2 && this._tryAttack(ctx)) break;
        if (this.stateFrame >= C.LANDING_FRAMES) this._neutral(ctx, true);
        break;
      case 'dash':
        if (this._tryAttack(ctx)) break;
        if (this.stateFrame >= C.DASH_FRAMES) {
          if (holdF) this.setState('run'); else this._neutral(ctx, true);
        }
        break;
      case 'backdash':
        if (this.stateFrame >= C.BACKDASH_FRAMES) this._neutral(ctx, true);
        break;
      case 'sidestep':
        if (this.stateFrame >= C.SIDESTEP_FRAMES) this._neutral(ctx, true);
        break;
      case 'jumpSquat':
        if (this.stateFrame >= C.JUMP_SQUAT_FRAMES) {
          this.vel.set(0, C.JUMP_VELOCITY, 0);
          this.vel.addScaledVector(fwd, this.jumpDir * C.JUMP_HORIZONTAL * sp);
          this.airAttackUsed = false;
          this.setState('air');
        }
        break;
      case 'air':
        if (!this.airAttackUsed && anyPress) { this.airAttackUsed = true; this.startMove('jumpKick'); }
        break;
      case 'attack':
        this._updateAttack(ctx);
        break;
      case 'hitstun':
      case 'blockstun':
        if (this.stateFrame >= this.stun) { this.crouchStun = false; this._neutral(ctx, true); }
        break;
      case 'down':
        if (this.stateFrame >= C.DOWN_FRAMES || (this.stateFrame >= C.QUICK_GETUP_AFTER && (anyPress || inp.up))) this.setState('getup');
        break;
      case 'getup':
        if (this.stateFrame >= C.GETUP_FRAMES) this.setState('idle');
        break;
      case 'throwBreak':
        if (this.stateFrame >= 20) this.setState('idle');
        break;
      case 'throwRecover':
        if (this.stateFrame >= 22) this.setState('idle');
        break;
      case 'wallSplat':
        // pinned to the wall; then slide down to the floor
        if (this.stateFrame >= this.stun) { this.forceState('down'); this.events.push({ type: 'land', fighter: this, hard: true }); }
        break;
      // knockdown / juggle / grabbing / grabbed / koDown / victory / intro / defeat: driven by physics, CombatSystem or MatchManager
    }

    // --- apply movement for the (possibly new) state ---
    switch (this.state) {
      case 'walkF':
        this.pos.addScaledVector(fwd, C.WALK_FORWARD * sp);
        this.walkPhase += 0.22 * sp;
        break;
      case 'walkB':
        this.pos.addScaledVector(fwd, -C.WALK_BACK * sp);
        this.walkPhase -= 0.2 * sp;
        break;
      case 'dash': {
        const k = 1 - this.stateFrame / C.DASH_FRAMES;
        this.pos.addScaledVector(fwd, C.DASH_SPEED * sp * (0.35 + 0.65 * k));
        this.walkPhase += 0.45;
        break;
      }
      case 'run':
        this.pos.addScaledVector(fwd, C.RUN_SPEED * sp * Math.min(1, 0.6 + this.stateFrame / 20));
        this.walkPhase += 0.32 * sp;
        break;
      case 'backdash': {
        const k = 1 - this.stateFrame / C.BACKDASH_FRAMES;
        this.pos.addScaledVector(fwd, -C.BACKDASH_SPEED * sp * k * k);
        break;
      }
      case 'sidestep': {
        // orbit the opponent; total travel is capped by an angle so point-blank sidesteps don't spin wildly
        const total = Math.min(C.SIDESTEP_DISTANCE * sp, dist * C.SIDESTEP_MAX_ANGLE);
        const step = (total / C.SIDESTEP_FRAMES) * Math.sin((this.stateFrame / C.SIDESTEP_FRAMES) * Math.PI) * (Math.PI / 2);
        const lateral = new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(this.sidestepSign);
        this.pos.addScaledVector(lateral, step);
        const nd = new THREE.Vector3(this.pos.x - opp.pos.x, 0, this.pos.z - opp.pos.z);
        if (nd.lengthSq() > 0.0001) {
          nd.setLength(dist);
          this.pos.x = opp.pos.x + nd.x;
          this.pos.z = opp.pos.z + nd.z;
        }
        break;
      }
      case 'attack': {
        const m = this.move;
        if (m.advance && this.moveFrame <= m.startup + m.active) {
          // ease the lunge so it peaks just before the hit
          const n = m.startup + m.active;
          const w = Math.sin((this.moveFrame / n) * Math.PI) * (Math.PI / 2) / n;
          this.pos.addScaledVector(this.attackDir, m.advance * w);
        }
        if (m.air) this._airPhysics('land');
        break;
      }
      case 'air':
        this._airPhysics('land');
        break;
      case 'knockdown':
      case 'juggle':
        this._airPhysics('down');
        break;
    }

    // pushback slide from hits/blocks (positive = away from the opponent)
    if (this.slide !== 0) {
      this.pos.addScaledVector(fwd, -this.slide * 0.3);
      this.slide *= 0.7;
      if (Math.abs(this.slide) < 0.002) this.slide = 0;
    }

    // --- auto-face the opponent (not airborne or mid-attack, so sidesteps can evade) ---
    const tracking = ['idle', 'walkF', 'walkB', 'crouch', 'run', 'dash', 'backdash', 'sidestep', 'land', 'blockstun', 'getup', 'throwBreak', 'throwRecover'];
    if (tracking.includes(this.state)) {
      const targetYaw = Math.atan2(fwd.x, fwd.z);
      this.yaw = RC.M.angleLerp(this.yaw, targetYaw, C.TURN_RATE);
    }
    this.fwd.copy(fwd);
    this.prev = Object.assign({}, inp);
  }

  /** During hit-freeze nothing moves, but button presses must still be
   * remembered so chains and punishes typed during the freeze come out. */
  bufferInput(inp) {
    for (const b of RC.PlayerController.BUTTONS) {
      if (inp[b] && !this.prev[b]) { this.buf[b] = this.frame; this.pressed[b] = true; }
      this.prev[b] = inp[b];
    }
  }

  _airPhysics(landState) {
    const C = RC.Config;
    // juggled fighters fall a little slower so air combos are possible
    this.vel.y -= C.GRAVITY * (this.state === 'juggle' ? C.JUGGLE_GRAVITY : 1);
    this.pos.add(this.vel);
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      const wasHard = landState === 'down';
      this.vel.set(0, 0, 0);
      this.move = null;
      if (wasHard) {
        this.forceState(this.ko ? 'koDown' : 'down');
        this.events.push({ type: 'land', fighter: this, hard: true });
      } else {
        this.forceState('land');
      }
    }
  }

  /* ---------------- neutral: movement or attack ---------------- */
  _neutral(c, allowAttack) {
    if (allowAttack && this._tryAttack(c)) return;
    const { inp, holdF, holdB, dashF, dashB, pressSsIn, pressSsOut, fwd, R } = c;
    if (inp.up) {
      this.jumpDir = holdF ? 1 : holdB ? -1 : 0;
      this.setState('jumpSquat');
    } else if (pressSsIn || pressSsOut) {
      this._startSidestep(pressSsIn ? 1 : -1, fwd, R);
    } else if (dashF) {
      this.setState('dash');
    } else if (dashB) {
      this.setState('backdash');
    } else if (inp.down) {
      this.setState('crouch');
    } else if (holdF) {
      this.setState(this.state === 'run' ? 'run' : 'walkF');
    } else if (holdB) {
      this.setState('walkB');
    } else {
      this.setState('idle');
    }
  }

  _recent(b, raw = false) {
    const fresh = this.frame - this.buf[b] <= RC.Config.INPUT_BUFFER;
    return fresh && (raw || this.used[b] !== this.buf[b]);
  }
  _together(a, b, raw = false) {
    return this._recent(a, raw) && this._recent(b, raw) && Math.abs(this.buf[a] - this.buf[b]) <= RC.Config.SIMUL_PRESS_WINDOW;
  }
  _consumeButtons() { for (const b of RC.PlayerController.BUTTONS) this.used[b] = this.buf[b]; }

  /** Two-button moves: grab/throw, counter stance, specials, ultimate. */
  _comboMove(c, raw) {
    const set = this.character.moveset;
    if (this.meterFull && this._together('lp', 'rp', raw)) return set.ult;
    if (this._together('lp', 'lk', raw)) return c.holdB ? 'throw' : 'grab';
    if (this._together('rp', 'rk', raw)) return 'counterStance';
    if (this._together('lk', 'rk', raw)) return c.inp.down ? set.d : c.holdF ? set.f : set.n;
    return null;
  }

  /** This fighter's own command moves (df+4, b+1 ...), most specific direction first. */
  get commands() {
    if (!this._cmds) {
      const btn = { 1: 'lp', 2: 'rp', 3: 'lk', 4: 'rk' };
      this._cmds = Object.values(RC.Moves)
        .filter(m => m.owner === this.character.id && m.cmd)
        .map(m => { const [dir, b] = m.cmd.split('+'); return { dir, btn: btn[b], id: m.id }; })
        .sort((a, b) => b.dir.length - a.dir.length);
    }
    return this._cmds;
  }

  /** Direction the stick is held relative to the opponent: f b d df db or '' (neutral / up). */
  _dirOf(c) {
    const d = c.inp.down;
    if (d && c.holdF) return 'df';
    if (d && c.holdB) return 'db';
    if (d) return 'd';
    if (c.holdF) return 'f';
    if (c.holdB) return 'b';
    return '';
  }

  _chooseAttack(c) {
    const r = (b) => this._recent(b);
    let id = this._comboMove(c, false);
    if (!id) {
      const dir = this._dirOf(c);
      const cmd = dir && this.commands.find(k => k.dir === dir && r(k.btn));
      if (cmd) id = cmd.id;
    }
    if (!id) {
      if (c.inp.down && (r('lp') || r('rp'))) id = 'crouchJab';
      else if (c.inp.down && r('lk')) id = 'lowKick';
      else if (c.inp.down && r('rk')) id = 'sweep';
      else if (c.holdF && r('rp')) id = 'highAttack';
      else if (r('lp')) id = 'jab';
      else if (r('rp')) id = 'heavyPunch';
      else if (r('lk')) id = 'leftKick';
      else if (r('rk')) id = 'rightKick';
    }
    return id;
  }

  _tryAttack(c) {
    const id = this._chooseAttack(c);
    if (!id) return false;
    this.startMove(id);
    return true;
  }

  /** Character-select preview: perform a move (an ultimate plays its whole cinematic string) with no meter or events. */
  previewMove(id) {
    const m = RC.Moves[id];
    if (!m || !RC.PlayerController.NEUTRAL.includes(this.state)) return;
    this.previewQueue = m.cine ? m.cine.map(s => s.pose) : [];
    this.startMove(m.cine ? this.previewQueue.shift() : id, true);
  }

  startMove(id, silent = false) {
    const m = RC.Moves[id];
    if (!m) return;
    this._consumeButtons();
    this.move = m;
    this.moveFrame = 0;
    this.hasContact = false;
    this.hitDone = false;
    this.moveStart = this.frame;
    this.visualSpin = 0; this.pair = null;
    this.attackDir = this.fwd.clone();
    // snap to face the opponent as the attack starts
    this.yaw = Math.atan2(this.fwd.x, this.fwd.z);
    this.forceState('attack');
    if (m.ultimate && !silent) {
      this.meter = 0;
      this.events.push({ type: 'ultStart', fighter: this, move: m });
    }
    this.events.push({ type: 'attackStart', fighter: this, move: m });
  }

  _updateAttack(c) {
    const C = RC.Config;
    const m = this.move;
    this.moveFrame++;

    // kara: a single-button move pressed a frame before its partner upgrades to the 2-button move
    if (this.moveFrame <= C.KARA_WINDOW && (m.cmd || ['jab', 'heavyPunch', 'leftKick', 'rightKick', 'crouchJab', 'lowKick', 'sweep', 'highAttack'].includes(m.id))) {
      const up = this._comboMove(c, true);
      if (up) { this.startMove(up); return; }
    }

    if (this.moveFrame === m.startup && !m.stance) this.events.push({ type: 'whoosh', fighter: this, move: m });

    // chain into a follow-up once the move has connected; any press since
    // the move started counts, so fast "1,2" input works
    const own = RC.CharacterChains[this.character.id];
    const chains = (own && own[m.id]) || m.chains;
    if (chains && this.hasContact && this.moveFrame >= m.startup + m.active) {
      for (const [btn, next] of Object.entries(chains)) {
        if (this.buf[btn] > this.moveStart && this.used[btn] !== this.buf[btn]) { this.startMove(next); return; }
      }
    }

    // spinning strikes turn a full circle; spinEnd makes the turn finish by that frame so the blow lands facing forward
    if (m.spin) this.visualSpin = Math.PI * 2 * RC.M.smooth(Math.min(1, this.moveFrame / (m.spinEnd || (m.startup + m.active))));

    const total = m.startup + m.active + m.recovery;
    // preview strings (select screen) flow straight into the next move
    if (this.previewQueue && this.previewQueue.length && this.moveFrame >= m.startup + m.active + 4) {
      this.startMove(this.previewQueue.shift(), true);
      return;
    }
    if (this.moveFrame >= total) {
      this.move = null;
      this.visualSpin = 0;
      if (m.air) { this.forceState('air'); return; }
      this.forceState(c.inp.down ? 'crouch' : 'idle');
      this._neutral(c, true);
    }
  }

  _startSidestep(dir, fwd, R) {
    // "into the screen" is away from the camera. Camera sits on +N where
    // N = (-R.z, 0, R.x); into-screen I = -N.
    const I = new THREE.Vector3(R.z, 0, -R.x);
    const lateral = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const sign = lateral.dot(I) >= 0 ? 1 : -1;
    this.sidestepDir = dir;
    this.sidestepSign = sign * dir;
    this.setState('sidestep');
  }

  /* ---------------- reactions (called by CombatSystem) ---------------- */
  takeStun(state, frames, reaction) {
    this.hitCount++;
    this.crouchStun = this.isCrouching;   // read before the move is cleared
    this.move = null;
    this.visualSpin = 0;
    this.stun = frames;
    this.reaction = reaction;
    if (state === 'blockstun') this.hitInfo = null;
    this.forceState(state);
  }

  /** Knocked into the arena wall: pinned there, open to a follow-up. */
  wallSplat(frames) {
    this.move = null;
    this.visualSpin = 0;
    this.vel.set(0, 0, 0);
    this.pos.y = 0;
    this.crouchStun = false;
    this.stun = frames;
    this.forceState('wallSplat');
  }

  launch(vy, back, state) {
    this.move = null;
    this.visualSpin = 0;
    this.vel.set(0, vy, 0);
    this.vel.addScaledVector(this.fwd, -back);
    this.pos.y = Math.max(this.pos.y, 0.02);
    this.forceState(state);
  }

  /** Copy simulation state onto the visual model and advance animation. */
  _syncModel() {
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw + this.visualSpin;
  }

  animate() {
    this._syncModel();
    this.anim.update(this);
    if (this.model.syncSkin) this.model.syncSkin();
  }

  /** Serialisable snapshot (used by debug overlay now, netcode later). */
  snapshot() {
    return {
      x: +this.pos.x.toFixed(3), y: +this.pos.y.toFixed(3), z: +this.pos.z.toFixed(3),
      yaw: +this.yaw.toFixed(3), state: this.state === 'attack' ? 'atk:' + this.move.id : this.state, f: this.stateFrame, hp: this.hp,
    };
  }

  dispose() { this.model.dispose(); }
};
