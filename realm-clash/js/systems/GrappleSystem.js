/* =====================================================================
 * GrappleSystem — paired grabs and throws.
 *
 * When a grab connects, both fighters are locked into ONE shared
 * timeline from RC.Throws. Each simulation frame this system:
 *   - places the victim relative to the attacker (root motion for both),
 *   - publishes the frame to both fighters (`fighter.pair`), which
 *     AnimationController samples for their poses,
 *   - fires the choreography's timed events (impacts, whooshes, landing),
 *   - applies damage exactly once, on the landing frame.
 *
 * Which throw plays depends on the situation: grabbed from behind →
 * back suplex; from the side → leg sweep; grabbed mid-attack → counter
 * arm-lock throw; back throw input → spinning toss; otherwise the
 * attacker's own signature grab. Command grabs name their own throw.
 *
 * Everything here is deterministic simulation state (no rendering, no
 * randomness), so the online server and both clients play the same throw.
 * ===================================================================== */
RC.GrappleSystem = class {
  constructor(match, combat) {
    this.match = match;
    this.combat = combat;
    this.seq = null;
  }

  reset() { this.seq = null; }
  get active() { return !!this.seq; }

  /* ---------------- curve sampling ---------------- */

  /** Compile a throw once: per-channel key lists for fast sampling. */
  static compile(T) {
    if (T._c) return T._c;
    const side = (keys) => {
      const ch = {};
      for (const [fr, pose] of keys) for (const j in pose) {
        const v = pose[j];
        (ch[j] = ch[j] || []).push([fr, Array.isArray(v) ? v.slice() : [v]]);
      }
      return ch;
    };
    T._c = {
      att: T.att.map(k => [k[0], k.slice(1)]),
      vic: T.vic.map(k => [k[0], k.slice(1)]),
      attPose: side(T.attPose),
      vicPose: side(T.vicPose),
    };
    return T._c;
  }

  /** Smooth (Catmull-Rom / cubic Hermite) sample of a key list at frame t. */
  static sample(keys, t) {
    const n = keys.length;
    if (t <= keys[0][0]) return keys[0][1].slice();
    if (t >= keys[n - 1][0]) return keys[n - 1][1].slice();
    let i = 0;
    while (keys[i + 1][0] < t) i++;
    const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
    const dt = t1 - t0, u = (t - t0) / dt;
    const tan = (k) => {   // value per frame; zero at the ends so motion eases in and out
      if (k <= 0 || k >= n - 1) return null;
      const [ta, pa] = keys[k - 1], [tb, pb] = keys[k + 1];
      return pa.map((v, c) => (pb[c] - v) / (tb - ta));
    };
    const m0 = tan(i), m1 = tan(i + 1);
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return p0.map((v, c) => h00 * v + h10 * dt * (m0 ? m0[c] : 0) + h01 * p1[c] + h11 * dt * (m1 ? m1[c] : 0));
  }

  /** Pose channels of one side at frame t (mirrored for grabs from the other side). */
  static pose(T, role, t, mirror) {
    const ch = RC.GrappleSystem.compile(T)[role === 'att' ? 'attPose' : 'vicPose'];
    const out = {};
    for (const j in ch) {
      const v = RC.GrappleSystem.sample(ch[j], t);
      out[j] = v.length === 1 ? v[0] : v;
    }
    return mirror < 0 ? RC.GrappleSystem.mirrorPose(out) : out;
  }

  static mirrorPose(p) {
    const o = {};
    const swap = (j) => j.endsWith('L') ? j.slice(0, -1) + 'R' : j.endsWith('R') ? j.slice(0, -1) + 'L' : j;
    for (const j in p) {
      const v = p[j];
      if (!Array.isArray(v)) { o[j] = v; continue; }
      const m = v.slice();
      if (j.startsWith('leg')) { m[2] = -m[2]; m[3] = -m[3]; }
      else if (j.startsWith('ov')) { m[1] = -m[1]; m[2] = -m[2]; }
      else { m[1] = -m[1]; m[2] = -m[2]; }
      o[swap(j)] = m;
    }
    return o;
  }

  /* ---------------- choosing the throw ---------------- */
  choose(att, def, move) {
    if (move.paired) return move.paired;                         // command grabs
    // where is the attacker, seen from the defender? 0 = in front, π = behind
    const tx = att.pos.x - def.pos.x, tz = att.pos.z - def.pos.z;
    const d = Math.hypot(tx, tz) || 1;
    const facing = RC.M.clamp((def.fwd.x * tx + def.fwd.z * tz) / d, -1, 1);
    const ang = Math.acos(facing);
    if (ang > 2.1) return 'backSuplex';
    if (ang > 1.0) return 'legSweep';
    if (def.isCounterable) return 'armLock';
    if (move.throwType === 'back') return 'spinToss';
    return att.character.grab || 'kneeBreaker';
  }

  /* ---------------- start ---------------- */
  start(att, def, move) {
    const id = this.choose(att, def, move);
    const T = RC.Throws[id];
    RC.GrappleSystem.compile(T);
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const dir = new THREE.Vector3(dx / d, 0, dz / d);
    const side = new THREE.Vector3(dir.z, 0, -dir.x);         // attacker's left, seen from above
    // side grabs mirror to whichever side the defender is turned toward
    let mirror = 1;
    if (id === 'legSweep' && def.fwd.x * side.x + def.fwd.z * side.z > 0) mirror = -1;

    const s = {
      id, T, att, def, move, dir, side, mirror, frame: 0,
      origin: att.pos.clone(),
      scale: att.character.build.height,
      yaw0: Math.atan2(dir.x, dir.z),
    };
    // keep the whole choreography inside the arena: shift it inward if any key would leave the walls
    this._fitInArena(s);
    // both fighters glide from where they really are into the choreography over the first frames
    const v0 = this._vicPlace(s, 0), a0 = this._attPlace(s, 0);
    s.vicOff = { x: def.pos.x - v0.pos.x, z: def.pos.z - v0.pos.z, yaw: this._wrap(def.yaw - v0.yaw) };
    s.attOff = { x: att.pos.x - a0.pos.x, z: att.pos.z - a0.pos.z, yaw: this._wrap(att.yaw - a0.yaw) };
    this.seq = s;

    att.hitDone = true;
    att.hasContact = true;
    att.move = null;
    att.throwType = move.throwType === 'back' ? 'back' : move.throwType;
    att.throwName = T.name;
    att.forceState('grabbing');
    def.move = null;
    def.visualSpin = 0;
    def.vel.set(0, 0, 0);
    def.forceState('grabbed');
    att.pair = { T, role: 'att', frame: 0, mirror };
    def.pair = { T, role: 'vic', frame: 0, mirror };
    this.match.events.push({ type: 'grab', attacker: att, defender: def, command: move.throwType === 'command', throwId: id, throwName: T.name, counter: !!T.counter, grip: T.grip });
    this._place(s);
  }

  _wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

  _attPlace(s, t) {
    const [f, yaw] = RC.GrappleSystem.sample(s.T._c.att, t);
    const pos = s.origin.clone().addScaledVector(s.dir, f * s.scale);
    return { pos, yaw: s.yaw0 + yaw * s.mirror };
  }

  _vicPlace(s, t) {
    const [f, u, sd, yaw] = RC.GrappleSystem.sample(s.T._c.vic, t);
    const pos = s.origin.clone().addScaledVector(s.dir, f * s.scale).addScaledVector(s.side, sd * s.scale * s.mirror);
    pos.y = Math.max(0, u * s.scale);
    // yaw 0 = facing back toward the attacker's start
    return { pos, yaw: s.yaw0 + Math.PI + yaw * s.mirror };
  }

  _fitInArena(s) {
    const probe = { pos: new THREE.Vector3(), pushRadius: 0.35 };
    const keys = s.T.vic.map(k => k[0]).concat(s.T.att.map(k => k[0]));
    for (let iter = 0; iter < 6; iter++) {
      let worst = null, worstD = 0;
      for (const fr of keys) {
        for (const p of [this._vicPlace(s, fr).pos, this._attPlace(s, fr).pos]) {
          probe.pos.copy(p).setY(0);
          const before = probe.pos.clone();
          this.match._clampToBounds(probe);
          const off = probe.pos.clone().sub(before);
          if (off.length() > worstD) { worstD = off.length(); worst = off; }
        }
      }
      if (!worst || worstD < 0.005) break;
      s.origin.add(worst.multiplyScalar(1.05));
    }
  }

  /* ---------------- per-frame ---------------- */
  update() {
    const s = this.seq;
    if (!s) return;
    const C = RC.Config;
    const { att, def, T } = s;
    // hands onto the body for the frame both fighters were just posed at
    this._applyGrips(s);
    s.frame++;
    att.pair.frame = def.pair.frame = s.frame;

    // grab escape: during the clinch the defender can break a breakable grab with 1 or 2
    if (T.breakable && s.frame <= C.THROW_BREAK_WINDOW && (def.pressed.lp || def.pressed.rp)) {
      this._break(s);
      return;
    }

    this._place(s);

    for (const [fr, type, data] of T.events) {
      if (fr !== s.frame) continue;
      const ev = this.match.events;
      if (type === 'impact') ev.push({ type: 'impact', fighter: def, point: def.pos.clone().setY((data && data.y || 1) * s.scale), sfx: data && data.sfx });
      else if (type === 'whoosh') ev.push({ type: 'throwWhoosh', fighter: att });
      else if (type === 'roar') ev.push({ type: 'throwRoar', fighter: att });
      else if (type === 'quake') ev.push({ type: 'quake', fighter: def, point: def.pos.clone().setY(0.05) });
    }
    if (s.frame >= T.end) this._finish(s);
  }

  /* ---------------- hand contact (2-bone arm IK) ---------------- */
  _applyGrips(s) {
    const T = s.T;
    if (!T.grips) return;
    const t = s.frame, FADE = 4;
    const { att, def } = s;
    att.model.root.updateMatrixWorld(true);
    def.model.root.updateMatrixWorld(true);
    const swap = (n) => n.endsWith('L') ? n.slice(0, -1) + 'R' : n.endsWith('R') ? n.slice(0, -1) + 'L' : n;
    for (const [from, to, hands] of T.grips) {
      if (t < from - FADE || t > to + FADE) continue;
      const w = Math.min(RC.M.smooth(RC.M.clamp((t - from + FADE) / FADE, 0, 1)), RC.M.smooth(RC.M.clamp((to + FADE - t) / FADE, 0, 1)));
      if (w <= 0.001) continue;
      for (const side of ['L', 'R']) {
        const g = hands[side];
        if (!g) continue;
        // grabs from the other side are the mirror image: swap hands, bones and the sideways offset
        const m = s.mirror < 0;
        const vb = def.model.bones[m ? swap(g[0]) : g[0]];
        const target = vb.localToWorld(new THREE.Vector3(g[1][0] * (m ? -1 : 1), g[1][1], g[1][2]));
        RC.GrappleSystem.reach(att.model.bones, m ? swap(side) : side, target, w);
      }
    }
  }

  /** Two-bone IK: turn the upper arm and forearm so the wrist lands on `target`
   * (blended by w), keeping the elbow bending the way it already bends. */
  static reach(B, side, target, w) {
    const ua = B['uArm' + side], fa = B['fArm' + side], hd = B['hand' + side];
    const S = ua.getWorldPosition(new THREE.Vector3());
    const E = fa.getWorldPosition(new THREE.Vector3());
    const H = hd.getWorldPosition(new THREE.Vector3());
    const a = S.distanceTo(E), b = E.distanceTo(H);
    const toT = target.clone().sub(S);
    const d = RC.M.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const dirT = toT.normalize();
    const bend = E.clone().sub(S);
    bend.addScaledVector(dirT, -bend.dot(dirT));
    if (bend.lengthSq() < 1e-8) bend.set(0, -1, 0).addScaledVector(dirT, dirT.y);
    bend.normalize();
    const cosA = RC.M.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const E2 = S.clone().addScaledVector(dirT, a * cosA).addScaledVector(bend, a * Math.sqrt(1 - cosA * cosA));
    RC.GrappleSystem._turn(ua, E.clone().sub(S), E2.sub(S), w);
    const E3 = fa.getWorldPosition(new THREE.Vector3());
    const H3 = hd.getWorldPosition(new THREE.Vector3());
    RC.GrappleSystem._turn(fa, H3.sub(E3), target.clone().sub(E3), w);
  }

  /** Rotate a bone (in world space) so direction `from` points along `to`, blended by w. */
  static _turn(bone, from, to, w) {
    const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
    if (w < 1) q.copy(new THREE.Quaternion().slerp(q, w));
    const parentW = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const boneW = bone.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(parentW.invert().multiply(q.multiply(boneW)));
    bone.updateMatrixWorld(true);
  }

  _place(s) {
    const { att, def } = s;
    const blend = 1 - RC.M.smooth(Math.min(1, s.frame / 10));   // glide-in from the real positions
    const a = this._attPlace(s, s.frame), v = this._vicPlace(s, s.frame);
    att.pos.set(a.pos.x + s.attOff.x * blend, 0, a.pos.z + s.attOff.z * blend);
    att.yaw = a.yaw + s.attOff.yaw * blend;
    def.pos.set(v.pos.x + s.vicOff.x * blend, v.pos.y, v.pos.z + s.vicOff.z * blend);
    def.yaw = v.yaw + s.vicOff.yaw * blend;
    att.vel.set(0, 0, 0);
    def.vel.set(0, 0, 0);
  }

  _break(s) {
    const { att, def } = s;
    att.pair = def.pair = null;
    att.forceState('throwBreak');
    def.forceState('throwBreak');
    att.slide = 0.5;
    def.slide = 0.5;
    const mid = att.pos.clone().lerp(def.pos, 0.5).setY(1.2 * s.scale);
    this.match.events.push({ type: 'throwBreak', attacker: att, defender: def, point: mid });
    this.seq = null;
  }

  _finish(s) {
    const { att, def, move, T } = s;
    const dmg = move.damage * (T.damageScale || 1) * att.dmgOut * def.dmgIn;
    const reg = this.combat.combo.register(att, def, !!T.counter, false);
    this.combat._damage(att, def, dmg, true);
    att.pair = def.pair = null;
    // the victim is already lying on the mat in the choreography: hand straight over to 'down'
    def.pos.y = 0;
    def.vel.set(0, 0, 0);
    def.move = null;
    def.visualSpin = 0;
    if (def.ko) def.launch(0.02, 0.01, 'knockdown');
    else def.forceState('down');
    att.forceState('throwRecover');
    this.match.hitstop = 8;
    const point = def.pos.clone().setY(0.35);
    this.match.events.push({
      type: 'hit', attacker: att, defender: def, point, move,
      dmg: Math.round(dmg), counter: !!T.counter, combo: reg.hits, ko: def.ko, heavy: true, throw: true, throwName: T.name,
    });
    this.match.events.push({ type: 'land', fighter: def, hard: true });
    if (T.counter) this.match.drama(40);
    this.seq = null;
  }
};
