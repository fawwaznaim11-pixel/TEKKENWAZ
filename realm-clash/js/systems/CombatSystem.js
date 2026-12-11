/* =====================================================================
 * CombatSystem — runs after both fighters have moved and been posed.
 *  - strike hitboxes (bone spheres) vs hurtboxes (HitboxSystem)
 *  - high attacks whiff over crouchers, lows must be crouch-blocked
 *  - block / perfect guard / hit / counter hit / parry decisions
 *  - damage with combo scaling (ComboSystem), hitstun, pushback,
 *    knockdowns, launches, juggles, ground bounces, wall splats
 *  - special meter gain
 *  - grabs, throws (breakable) and command grabs (unbreakable)
 *  - ultimate cinematics once an ultimate's opening strike lands
 *  - K.O. detection
 * Emits presentation events (hit, block, parry, wallSplat, ult...) that
 * effects, audio, camera and UI consume. No rendering happens here.
 * ===================================================================== */
RC.CombatSystem = class {
  constructor(match, hitboxes) {
    this.match = match;
    this.hitboxes = hitboxes;
    this.combo = new RC.ComboSystem(match);
    this.grapple = new RC.GrappleSystem(match, this);   // paired grabs & throws
    this.cine = null;
  }

  /** The active paired throw (null when nobody is grabbed). */
  get throwSeq() { return this.grapple.seq; }

  reset() { this.grapple.reset(); this.cine = null; this.combo.reset(); }

  update(a, b) {
    if (this.cine) this._updateCine();
    if (this.throwSeq) this.grapple.update();

    // test both first so simultaneous hits trade fairly
    const ra = this._checkStrike(a, b);
    const rb = this._checkStrike(b, a);
    if (ra) this._applyStrike(a, b, ra);
    if (rb && !this.cine) this._applyStrike(b, a, rb);

    if (!this.throwSeq && !this.cine) this._checkThrow(a, b);
    if (!this.throwSeq && !this.cine) this._checkThrow(b, a);

    this.combo.update([a, b]);
  }

  /* ---------------- strikes ---------------- */
  _checkStrike(att, def) {
    if (!att.attackActive || att.hitDone) return null;
    const m = att.move;
    if (m.level === 'throw' || m.stance || !m.hitbox.length) return null;
    const otg = m.otg && def.state === 'down' && !def.ko;    // hits fighters lying down
    if (def.isInvulnerable && !otg) return null;
    if (m.level === 'high' && def.isCrouching) return null;  // ducked under it
    const scale = att.character.build.height;
    for (const hb of m.hitbox) {
      const p = new THREE.Vector3(hb.off[0], hb.off[1], hb.off[2]);
      att.model.bones[hb.bone].localToWorld(p);
      const zone = this.hitboxes.query(def, p, hb.r * scale);
      if (zone) return { point: p, zone };
    }
    return null;
  }

  _applyStrike(att, def, res) {
    const C = RC.Config;
    const m = att.move;
    const ev = this.match.events;
    att.hitDone = true;
    att.hasContact = true;

    // ---- parry: defender is in the counter stance's active window ----
    if (def.state === 'attack' && def.move.stance && def.attackActive && ['high', 'mid', 'smid'].includes(m.level) && !m.ultimate) {
      att.takeStun('hitstun', 42, 'parried');
      def.startMove('counterStrike');
      def.gainMeter(8);
      this.match.hitstop = 10;
      ev.push({ type: 'parry', attacker: att, defender: def, point: res.point });
      return;
    }

    // ---- block ----
    const crouch = def.isCrouching;
    let blocked = false;
    if (def.canGuard && def.holdBack && !def.isAirborne) {
      if (m.level === 'smid') blocked = true;
      else if (m.level === 'low') blocked = crouch;
      else blocked = !crouch;                    // high & mid need a standing guard
    }
    if (blocked) {
      // perfect guard: back was pressed just before the hit (not held from earlier blockstun)
      const perfect = def.state !== 'blockstun' && def.frame - def.backFrame <= C.PERFECT_GUARD_WINDOW;
      if (perfect) {
        def.takeStun('blockstun', Math.max(4, Math.round(m.blockstun * 0.4)), crouch ? 'low' : 'mid');
        def.slide = m.push * 0.4;
        att.slide = m.push * 0.8 + 0.25;         // the attacker is knocked back instead
        def.gainMeter(C.METER_ON_GUARD * 6);
        this.match.hitstop = 8;
        ev.push({ type: 'perfectGuard', attacker: att, defender: def, point: res.point, move: m });
        return;
      }
      def.takeStun('blockstun', m.blockstun, crouch ? 'low' : 'mid');
      def.slide = m.push * 1.1;
      if (def.touchingWall) att.slide = m.push * 0.9;
      if (m.special) this._damage(att, def, Math.round(m.damage * C.CHIP_DAMAGE * att.dmgOut), false);
      att.gainMeter(C.METER_ON_BLOCK);
      def.gainMeter(C.METER_ON_GUARD);
      this.match.hitstop = Math.max(3, Math.round(m.hitstop * 0.6));
      ev.push({ type: 'block', attacker: att, defender: def, point: res.point, move: m });
      return;
    }

    // ---- hit ----
    const counter = def.isCounterable;
    const airborne = def.isAirborne;
    const wasDown = def.state === 'down';
    const wasSplat = def.state === 'wallSplat';
    const c = this.combo.register(att, def, counter, airborne);
    const dmg = m.damage * att.dmgOut * def.dmgIn * (counter ? C.COUNTER_HIT_MULT : 1) * c.scale;
    this._damage(att, def, dmg, true, !!m.ultimate);

    let onHit = (counter && m.onCounter) || m.onHit;
    if (airborne && onHit !== 'launch') onHit = 'airHit';
    if (wasDown) onHit = 'bounce';
    if (wasSplat && onHit !== 'launch') onHit = this.combo.wallHit(def) ? 'wallHold' : 'knockdown';
    // a strong hit on a fighter backed against the wall pins them there
    if (!wasSplat && m.wallSplat && def.wallDist < 0.45 && ['stagger', 'knockdown'].includes(onHit) && this.combo.canWallSplat(def)) onHit = 'wallSplat';
    if (def.ko) onHit = 'koHit';
    const reaction = crouch ? 'low' : res.zone;
    // how the body should react: strength, counter, kick vs punch, and which side was struck
    {
      const rx = Math.cos(def.yaw), rz = -Math.sin(def.yaw);   // defender's local +x (their left)
      const sx = (res.point.x - def.pos.x) * rx + (res.point.z - def.pos.z) * rz;
      def.hitInfo = {
        counter, heavy: m.hitstop >= 10 || !!m.special || !!m.ultimate,
        kick: /kick|heel|knee|sweep/i.test(m.anim || '') || m.sfx === 'kick',
        side: sx >= 0 ? 1 : -1,
      };
    }
    let wallEvent = false;

    switch (onHit) {
      case 'stagger':
        def.takeStun('hitstun', m.hitstun + (counter ? 8 : 0), reaction);
        def.slide = m.push;
        if (def.touchingWall) att.slide = m.push * 0.7;
        break;
      case 'knockdown':
        def.launch(0.085, 0.022 + m.push * 0.025, 'knockdown');
        break;
      case 'launch':
        def.launch(0.078 * (airborne ? c.pop : 1), 0.005, 'juggle');
        break;
      case 'bounce':           // ground bounce: popped off the floor into a juggle
        def.launch(0.07, 0.004, 'juggle');
        break;
      case 'airHit':
        def.launch(Math.max(def.vel.y * 0.5, C.JUGGLE_POP * c.pop), 0.002 + m.push * 0.006, 'juggle');
        break;
      case 'wallSplat':
        this.combo.markWallSplat(def);
        def.wallSplat(C.WALL_SPLAT_FRAMES);
        wallEvent = true;
        break;
      case 'wallHold':
        def.wallSplat(Math.round(C.WALL_SPLAT_FRAMES * 0.6));
        break;
      case 'koHit':
        def.launch(0.11, 0.045, 'knockdown');
        break;
    }

    this.match.hitstop = m.hitstop + (counter ? 4 : 0) + (def.ko ? 10 : 0);
    ev.push({
      type: 'hit', attacker: att, defender: def, point: res.point, move: m,
      dmg: Math.round(dmg), counter, combo: c.hits, ko: def.ko, heavy: m.hitstop >= 9,
    });
    if (wallEvent) ev.push({ type: 'wallSplat', attacker: att, defender: def, point: def.pos.clone().setY(1.1) });

    // an ultimate's opening strike leads into its cinematic
    if (m.cine && !def.ko) this._startCine(att, def, m);
  }

  /** Apply damage (and meter) to the defender. combo=true adds to the running combo total. */
  _damage(att, def, dmg, combo, noMeter = false) {
    if (def.ko) return;
    const C = RC.Config;
    const d = Math.max(1, Math.round(dmg));
    const before = def.hp;
    def.hp = Math.max(0, def.hp - d);
    const dealt = before - def.hp;
    if (combo) this.combo.addDamage(def, dealt);
    if (this.match.stats) this.match.stats[att.index].damage += dealt;   // match results screen
    // ultimates don't feed the attacker's meter back (the victim still gains)
    if (!noMeter) att.gainMeter(dealt * C.METER_ON_HIT);
    def.gainMeter(dealt * C.METER_ON_HURT);
    if (def.hp <= 0) {
      // only a live round can end in a K.O.; training never does
      // (a trade on the K.O. frame itself still counts: double K.O.)
      const sameFrameKO = this.match.phase === 'ko' && this.match.koFrame === 0;
      if ((this.match.phase !== 'fight' && !sameFrameKO) || this.match.rules.training) { def.hp = 1; return; }
      def.ko = true;
      this.match.onKO(att, def);
    }
  }

  /** Called by MatchManager when a fighter flying back hits the arena wall. */
  tryWallSplat(f) {
    if (!['knockdown', 'juggle'].includes(f.state) || f.ko || f.pos.y > 1.8) return false;
    if (!this.combo.inCombo(f) || !this.combo.canWallSplat(f)) return false;
    if (Math.hypot(f.vel.x, f.vel.z) < 0.01) return false;
    this.combo.markWallSplat(f);
    f.wallSplat(RC.Config.WALL_SPLAT_FRAMES);
    this.match.hitstop = Math.max(this.match.hitstop, 8);
    this.match.events.push({ type: 'wallSplat', defender: f, attacker: this.combo.state[f.index].attacker, point: f.pos.clone().setY(1.1) });
    return true;
  }

  /* ---------------- ultimate cinematics ---------------- */
  _startCine(att, def, m) {
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z;
    const d = Math.max(0.001, Math.hypot(dx, dz));
    this.cine = { att, def, move: m, seg: -1, t: 0, dir: new THREE.Vector3(dx / d, 0, dz / d), segHit: false };
    att.forceState('cine');
    att.yaw = Math.atan2(dx, dz);
    def.takeStun('hitstun', 9999, 'mid');
    def.yaw = Math.atan2(-dx, -dz);
    this._nextCineSeg();
    this.match.events.push({ type: 'cineStart', attacker: att, defender: def, move: m });
  }

  _nextCineSeg() {
    const c = this.cine;
    c.seg++;
    c.segHit = false;
    const s = c.move.cine[c.seg];
    const pose = RC.Moves[s.pose];
    c.att.move = pose;
    c.att.moveFrame = 0;
    c.att.visualSpin = 0;
  }

  _updateCine() {
    const c = this.cine;
    const { att, def, dir } = c;
    const s = c.move.cine[c.seg];
    const pose = att.move;
    c.t++;
    att.moveFrame += s.speed;
    att.stateFrame++;
    if (pose.spin) att.visualSpin = Math.PI * 2 * RC.M.smooth(Math.min(1, att.moveFrame / (pose.spinEnd || (pose.startup + pose.active))));

    // hold the victim in front of the attacker (lifted / slammed as scripted)
    const front = att.pos.clone().addScaledVector(dir, 0.85 * att.character.build.height);
    let y = def.pos.y;
    if (s.lift && c.segHit) y = RC.M.lerp(y, s.lift, 0.12);
    else if (s.drop) y = RC.M.lerp(y, 0, 0.25);
    else if (!s.lift) y = RC.M.lerp(y, 0, 0.2);
    def.pos.set(front.x, Math.max(0, y), front.z);
    def.vel.set(0, 0, 0);

    if (!c.segHit && att.moveFrame >= pose.startup) {
      c.segHit = true;
      const ev = this.match.events;
      const reg = this.combo.register(att, def, false, false);
      const dmg = s.dmg * att.dmgOut * def.dmgIn;         // ultimate damage is not combo-scaled
      this._damage(att, def, dmg, true, true);
      const point = new THREE.Vector3(0, 0.05, 0);
      def.model.bones.chest.localToWorld(point);
      def.takeStun('hitstun', 9999, pose.level === 'low' ? 'low' : pose.level === 'high' ? 'high' : 'mid');
      this.match.hitstop = s.finish ? 16 : 4;
      ev.push({
        type: 'hit', attacker: att, defender: def, point, move: pose, dmg: Math.round(dmg),
        counter: false, combo: reg.hits, ko: def.ko, heavy: !!s.finish || pose.hitstop >= 10, ult: true, finish: !!s.finish,
      });
      if (s.finish) {
        def.pos.y = Math.max(def.pos.y, 0.02);
        def.launch(s.finish[0], s.finish[1], 'knockdown');
        att.move = null;
        att.visualSpin = 0;
        att.forceState('throwRecover');
        ev.push({ type: 'cineEnd', attacker: att, defender: def, move: c.move });
        this.cine = null;
        return;
      }
    }
    if (c.segHit && att.moveFrame >= pose.startup + pose.active + 3) this._nextCineSeg();
  }

  /* ---------------- grabs & throws ---------------- */
  // range / eligibility check here; the throw itself is a paired animation run by GrappleSystem
  _checkThrow(att, def) {
    const C = RC.Config;
    if (!att.attackActive || att.hitDone || att.move.level !== 'throw') return;
    const command = att.move.throwType === 'command';
    const d = Math.hypot(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    if (d > C.THROW_RANGE * att.character.build.height * (command ? 1.25 : 1)) return;
    // crouching ducks normal throws (not command grabs); can't grab airborne or knocked-down fighters
    if (def.isAirborne || def.isInvulnerable || (def.isCrouching && !command)) return;
    this.grapple.start(att, def, att.move);
  }
};