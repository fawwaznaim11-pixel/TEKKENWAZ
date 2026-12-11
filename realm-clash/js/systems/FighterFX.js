/* =====================================================================
 * FighterFX — per-fighter presentation that sits on top of the
 * simulation and never feeds back into it:
 *
 *   limb trails     a glowing ribbon behind the striking hand/foot
 *   afterimages     fading ghost copies for dashes and ultimates
 *   hit flash       the body flashes white for a few frames when struck
 *   flinch          extra head/torso jolt on impact
 *   blink           eyes blink every few seconds
 *   ponytail        springy hair that swings with the head
 *
 * present() runs after each simulation frame. The bone tweaks it makes are
 * overwritten by the next AnimationController.update(), before hitboxes
 * are measured, so hit detection stays deterministic.
 * ===================================================================== */
RC.FighterFX = class {
  static TRAIL_N = 16;

  constructor(fighter, scene) {
    this.f = fighter;
    this.scene = scene;
    this.model = fighter.model;
    this.color = new THREE.Color(fighter.model.outfit.accent);
    this.flashT = 0;
    this.flinch = 0;
    this.flinchDir = 1;
    this.blinkT = 0;
    this.nextBlink = 120 + Math.random() * 180;
    this.tail = { x: 0, z: 0, vx: 0, vz: 0, prev: null };
    this.ghosts = [];
    this.ghostTimer = 0;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();

    // remember each material's own glow so the hit flash can restore it
    this.mats = Object.values(this.model.materials).map(m => ({ m, e: m.emissive.clone(), i: m.emissiveIntensity }));

    this._buildTrail();
  }

  /* ---------------- limb trail ribbon ---------------- */
  _buildTrail() {
    const N = RC.FighterFX.TRAIL_N;
    const pos = new Float32Array(N * 2 * 3);
    const col = new Float32Array(N * 2 * 4);
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.trail = new THREE.Mesh(g, mat);
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 900;
    this.trail.visible = false;
    this.scene.add(this.trail);
    this.tip = [];      // [{a: Vector3, b: Vector3}] newest first
    this.trailLife = 0;
  }

  /** Which limb a move strikes with: [tip bone, joint bone]. */
  _limb(move) {
    if (!move || !move.hitbox || !move.hitbox.length) return null;
    const bone = move.hitbox[0].bone;
    const map = { handL: 'fArmL', handR: 'fArmR', fArmL: 'uArmL', fArmR: 'uArmR', footL: 'shinL', footR: 'shinR', shinL: 'thighL', shinR: 'thighR' };
    return map[bone] ? [bone, map[bone]] : null;
  }

  _updateTrail() {
    const f = this.f, B = this.model.bones;
    const on = RC.Settings.data.trails;
    const m = f.move;
    // draw from late startup until shortly after the active frames
    const swinging = on && (f.state === 'attack' || f.state === 'cine') && m && !m.stance &&
      f.moveFrame >= m.startup * 0.45 && f.moveFrame <= m.startup + m.active + 3;
    const limb = swinging ? this._limb(m) : null;
    if (limb) {
      if (this.limbKey !== limb[0]) { this.tip.length = 0; this.limbKey = limb[0]; }
      B[limb[0]].getWorldPosition(this._v1);
      B[limb[1]].getWorldPosition(this._v2);
      const a = this._v1.clone().addScaledVector(this._v1.clone().sub(this._v2).normalize(), 0.08);
      const b = this._v2.lerp(this._v1, 0.45).clone();
      this.tip.unshift({ a, b });
      if (this.tip.length > RC.FighterFX.TRAIL_N) this.tip.pop();
      this.trailLife = 1;
      this.trailColor = m.ultimate || (f.state === 'cine') ? new THREE.Color(0xffd040) : m.special ? new THREE.Color(0xffffff).lerp(this.color, 0.4) : this.color;
    } else if (this.tip.length) {
      // let the ribbon shrink away
      this.trailLife -= 0.18;
      this.tip.pop();
      if (this.trailLife <= 0) { this.tip.length = 0; this.limbKey = null; }
    }
    const n = this.tip.length;
    this.trail.visible = n >= 2;
    if (n < 2) return;
    const pos = this.trail.geometry.attributes.position.array;
    const col = this.trail.geometry.attributes.color.array;
    const c = this.trailColor || this.color;
    const N = RC.FighterFX.TRAIL_N;
    for (let i = 0; i < N; i++) {
      const s = this.tip[Math.min(i, n - 1)];
      pos.set([s.a.x, s.a.y, s.a.z], i * 6);
      pos.set([s.b.x, s.b.y, s.b.z], i * 6 + 3);
      const k = i < n ? Math.pow(1 - i / n, 1.6) * Math.max(0, this.trailLife) : 0;
      col.set([c.r, c.g, c.b, 0.85 * k], i * 8);
      col.set([c.r, c.g, c.b, 0.0], i * 8 + 4);   // soft inner edge
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.color.needsUpdate = true;
  }

  /* ---------------- afterimages ---------------- */
  _updateGhosts() {
    const f = this.f, m = f.move;
    const fast = RC.Settings.data.trails && m && ((f.state === 'attack' && (m.afterimage || m.ultimate)) || f.state === 'cine');
    if (fast && ++this.ghostTimer % 3 === 0 && this.ghosts.length < 8) this._spawnGhost(m.ultimate || f.state === 'cine' ? 0xffd040 : this.color);
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.t++;
      g.mat.opacity = 0.35 * (1 - g.t / g.life);
      if (g.t >= g.life) { this.scene.remove(g.obj); g.mat.dispose(); this.ghosts.splice(i, 1); }
    }
  }

  _spawnGhost(color) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const obj = this.model.root.clone(true);       // shares geometry with the real model
    obj.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
    this.scene.add(obj);
    this.ghosts.push({ obj, mat, t: 0, life: 16 });
  }

  /* ---------------- reactions ---------------- */
  onHit(e) {
    if (RC.Settings.data.flash) this.flashT = e.heavy || e.counter || e.finish ? 7 : 4;
    this.flinch = Math.min(1.4, 0.5 + e.dmg * 0.04 + (e.counter ? 0.4 : 0));
    this.flinchDir = Math.random() < 0.5 ? -1 : 1;
    this.shake = e.heavy || e.counter || e.finish ? 0.07 : 0.035;
  }
  onBlock() { this.flinch = Math.max(this.flinch, 0.25); this.shake = 0.02; }

  _updateFlash() {
    if (this.flashT > 0) {
      this.flashT--;
      // a brief brighten, not a white-out: the body must stay readable
      const k = this.flashT > 0 ? Math.min(1, this.flashT / 3) : 0;
      for (const o of this.mats) {
        o.m.emissive.copy(o.e).lerp(RC.FighterFX.FLASH, k);
        o.m.emissiveIntensity = RC.M.lerp(o.i, 0.14, k);
      }
    }
  }

  /* ---------------- secondary motion (cosmetic only) ----------------
   * Personality on top of the sim pose: each fighter's stance rhythm,
   * breathing (heavier when hurt), arm swing, momentum lean and eyes
   * on the opponent. Fades out during attacks so strikes stay crisp. */
  _secondary(B, frozen) {
    const f = this.f;
    if (!frozen) this.t = (this.t || 0) + 1;
    const t = this.t || 0;
    const s = f.state;
    const neutral = RC.FighterFX.LIVELY.includes(s);
    this.w = RC.M.lerp(this.w || 0, neutral ? 1 : 0, 0.15);
    const w = this.w;
    const hurt = f.hp > 0 && f.hp <= RC.Config.MAX_HP * 0.3 && !f.ko;
    this.tired = RC.M.lerp(this.tired || 0, hurt ? 1 : 0, 0.03);
    const tired = this.tired;

    // breathing: chest rises, shoulders follow; faster and deeper when tired
    const br = Math.sin(t * (0.075 + tired * 0.09));
    B.chest.rotation.x -= br * (0.012 + tired * 0.035) * w;
    B.uArmL.rotation.x -= br * (0.015 + tired * 0.03) * w;
    B.uArmR.rotation.x -= br * (0.015 + tired * 0.03) * w;
    // tired: a slight slump, guard sagging
    B.spine.rotation.x += 0.07 * tired * w;
    B.head.rotation.x += 0.06 * tired * w;
    B.uArmL.rotation.x += 0.12 * tired * w;
    B.uArmR.rotation.x += 0.12 * tired * w;

    if (s === 'idle' || s === 'walkF' || s === 'walkB' || s === 'intro' || s === 'victory' || s === 'champion') {
      if (f.character.build.gender === 'f') {
        // kickboxer's bounce: quick rhythm on the balls of the feet
        const b = Math.sin(t * 0.17);
        B.hips.position.y += Math.abs(b) * 0.014 * w;
        B.uArmL.rotation.x += Math.sin(t * 0.17 + 0.6) * 0.04 * w;
        B.uArmR.rotation.x += Math.sin(t * 0.17 + 2.2) * 0.04 * w;
        B.head.rotation.z += b * 0.025 * w;
      } else {
        // heavyweight: slow weight shift, shoulders rolling, chin tucked
        const sw = Math.sin(t * 0.045);
        B.hips.rotation.z += sw * 0.015 * w;
        B.chest.rotation.y += sw * 0.06 * w;
        B.chest.rotation.z -= sw * 0.025 * w;
        B.uArmL.rotation.z += Math.sin(t * 0.045 + 1) * 0.04 * w;
        B.uArmR.rotation.z -= Math.sin(t * 0.045 + 1) * 0.04 * w;
        B.head.rotation.x += 0.06 * w;
      }
    }
    // walking: shoulders swing against the legs, body leans with the motion
    if (s === 'walkF' || s === 'walkB' || s === 'dash' || s === 'backdash') {
      const ph = f.walkPhase || 0;
      B.uArmL.rotation.x += Math.sin(ph) * 0.07 * w;
      B.uArmR.rotation.x -= Math.sin(ph) * 0.07 * w;
      B.chest.rotation.y += Math.sin(ph) * 0.05 * w;
    }
    const yaw = f.yaw;
    const fwdVel = f.vel.x * Math.sin(yaw) + f.vel.z * Math.cos(yaw);
    this.lean = RC.M.lerp(this.lean || 0, RC.M.clamp(fwdVel * 2.2, -0.12, 0.16), 0.2);
    B.spine.rotation.x += this.lean * w;

    // eyes on the opponent: tilt the head toward their head (down when they're on the floor)
    const opp = this.opponent;
    if (opp && neutral) {
      B.head.getWorldPosition(this._v1);
      opp.model.bones.head.getWorldPosition(this._v2);
      const dy = this._v2.y - this._v1.y;
      const d = Math.max(0.5, Math.hypot(this._v2.x - this._v1.x, this._v2.z - this._v1.z));
      this.look = RC.M.lerp(this.look || 0, RC.M.clamp(-Math.atan2(dy, d) * 0.7, -0.35, 0.45), 0.12);
      B.head.rotation.x += this.look * w;
    }
  }

  /** Called once per simulation frame, after the sim step. */  present() {
    const B = this.model.bones;
    this._updateTrail();
    this._updateGhosts();
    this._updateFlash();

    // The sim poses the body only on frames it advances; during hit-freeze it
    // doesn't. Keep the pure sim pose of every joint this layer touches, and
    // rebuild "sim pose + extras" from it each frame so nothing accumulates.
    const anim = this.f.anim;
    const J = RC.FighterFX.JOINTS;
    const frozen = anim.time === this.animSeen;
    if (!frozen || !this.base) {
      this.animSeen = anim.time;
      this.base = J.map(j => B[j].rotation.clone());
      this.baseHipsY = B.hips.position.y;
      this.baseRoot = this.model.root.position.clone();
    } else {
      J.forEach((j, i) => B[j].rotation.copy(this.base[i]));
      B.hips.position.y = this.baseHipsY;
      this.model.root.position.copy(this.baseRoot);
    }
    this._secondary(B, frozen);

    // flinch: a quick decaying jolt layered on the hit pose
    if (this.flinch > 0.01) {
      const s = Math.sin(this.flinch * 14) * this.flinch;
      B.head.rotation.z += 0.18 * s * this.flinchDir;
      B.head.rotation.x -= 0.12 * this.flinch;
      B.chest.rotation.z += 0.06 * s * this.flinchDir;
      this.flinch *= 0.82;
    }
    // smooth transitions (landing, getting up, stance changes) by easing the
    // displayed rotation toward the sim pose; strikes and hit reactions stay
    // exact so they keep their snap. Purely visual: hitboxes were measured already.
    if (!this.disp || anim.time < (this.lastAnimTime || 0)) this.disp = J.map(j => B[j].quaternion.clone());
    this.lastAnimTime = anim.time;
    const crisp = RC.FighterFX.CRISP.includes(this.f.state);
    this.ease = RC.M.lerp(this.ease || 1, crisp ? 1 : 0.42, crisp ? 1 : 0.2);
    // (not the hips: the legs' IK planted the feet relative to the exact hip pose)
    J.forEach((j, i) => { if (j === 'hips') return; this.disp[i].slerp(B[j].quaternion, this.ease); B[j].quaternion.copy(this.disp[i]); });

    // hit-stop shake: the struck body vibrates while the impact freeze holds
    if (frozen && this.shake > 0) {
      const r = this.model.root.position;
      r.x += (Math.random() - 0.5) * this.shake;
      r.z += (Math.random() - 0.5) * this.shake;
      this.shake *= 0.86;
    } else if (!frozen) this.shake = 0;
    // blink (eyes squash shut for a few frames)
    if (--this.nextBlink <= 0) { this.blinkT = 7; this.nextBlink = 150 + Math.random() * 220; }
    const shut = this.f.ko || this.f.state === 'koDown' ? 1 : this.blinkT > 0 ? Math.sin((this.blinkT / 7) * Math.PI) : 0;
    if (this.blinkT > 0) this.blinkT--;
    for (const e of this.model.eyes) e.scale.y = 1 - shut * 0.85;

    // ponytail: a damped spring pulled by the head's movement
    const tail = this.model.ponytail;
    if (tail) {
      B.head.getWorldPosition(this._v1);
      const T = this.tail;
      if (!T.prev) T.prev = this._v1.clone();
      const vel = this._v1.clone().sub(T.prev);
      T.prev.copy(this._v1);
      // into head-local axes (approx.: the fighter's facing)
      const yaw = this.f.yaw + this.f.visualSpin;
      const fwd = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw);
      const side = vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw);
      T.vx += (-T.x * 0.12) + fwd * 2.2 - vel.y * 1.5;
      T.vz += (-T.z * 0.12) - side * 2.2;
      T.vx *= 0.82; T.vz *= 0.82;
      T.x = RC.M.clamp(T.x + T.vx, -0.6, 0.9);
      T.z = RC.M.clamp(T.z + T.vz, -0.7, 0.7);
      tail.rotation.x = 0.45 + T.x;
      tail.rotation.z = T.z;
    }
  }

  dispose() {
    this.scene.remove(this.trail);
    this.trail.geometry.dispose();
    this.trail.material.dispose();
    this.ghosts.forEach(g => { this.scene.remove(g.obj); g.mat.dispose(); });
    this.ghosts = [];
    for (const o of this.mats) { o.m.emissive.copy(o.e); o.m.emissiveIntensity = o.i; }
  }
};
RC.FighterFX.FLASH = new THREE.Color(0xfff0d8);
RC.FighterFX.JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'uArmR', 'fArmL', 'fArmR'];
RC.FighterFX.CRISP = ['attack', 'cine', 'hitstun', 'blockstun', 'grabbing', 'grabbed', 'wallSplat', 'throwBreak'];
RC.FighterFX.LIVELY = ['idle', 'walkF', 'walkB', 'crouch', 'dash', 'backdash', 'run', 'land', 'intro', 'victory', 'champion', 'defeat'];
