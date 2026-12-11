/* =====================================================================
 * CameraController — side-view 3D fighting camera.
 * Sits perpendicular to the line between the fighters, frames both,
 * pulls back as they separate, follows jumps and rotates smoothly when
 * they circle each other with sidesteps. Also exposes shake() for
 * Stage 3+ impacts and an intro orbit for round starts.
 * ===================================================================== */
RC.CameraController = class {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 2, 6);
    this.look = new THREE.Vector3(0, 1, 0);
    this.N = new THREE.Vector3(0, 0, 1);   // smoothed camera-side normal
    this.shakeAmt = 0;
    this.introT = 0;                        // >0 while the intro orbit plays
    this.baseFov = camera.fov;
    this.fovKick = 0;                       // zoom punch on big hits (degrees)
    this.focus = null;                      // { target: Vector3, k } close-up (K.O.)
    this.focusK = 0;
  }

  /** Screen shake (off if the player disabled it in Options). */
  shake(amount) { if (RC.Settings.data.shake) this.shakeAmt = Math.max(this.shakeAmt, amount); }

  /** Quick zoom-in that springs back: sells heavy and counter hits. */
  punch(deg) { if (RC.Settings.data.shake) this.fovKick = Math.max(this.fovKick, deg); }

  /** Blend toward a close-up of a point (e.g. the K.O.'d fighter); null to release. */
  setFocus(target) { this.focus = target; }

  startIntro(frames = 120) { this.introT = frames; this.introLen = frames; }

  /** Snap without smoothing (used when a match starts). */
  snap(f1, f2, R) { this.update(f1, f2, R, true); }

  /**
   * Ultimate camera work (from MatchManager.cinematic):
   *  flash — close-up on the attacker's face while the fight freezes
   *  cine  — low orbit around both fighters during the ultimate's combo
   * Returns to the normal fighting camera smoothly afterwards.
   */
  cinematic(c) {
    const a = c.attacker;
    const h = a.character.build.height;
    const tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
    if (c.type === 'flash') {
      const k = Math.min(1, c.t / 30);
      tPos.copy(a.pos).addScaledVector(a.fwd, 2.0 - 0.3 * k).addScaledVector(this.N, 1.2);
      tPos.y = 1.45 * h;
      tLook.copy(a.pos).addScaledVector(a.fwd, 0.1);
      tLook.y = 1.3 * h;
    } else {
      const d = c.defender;
      const mid = new THREE.Vector3().addVectors(a.pos, d.pos).multiplyScalar(0.5);
      // start slightly toward the attacker's front, then sweep across the action
      const sgn = a.screenSide > 0 ? 1 : -1;
      const side = this.N.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sgn * (0.4 - c.t * 0.01));
      tPos.copy(mid).addScaledVector(side, 3.4);
      tPos.y = 0.9 + Math.sin(c.t * 0.03) * 0.15 + d.pos.y * 0.6;
      tLook.copy(mid);
      tLook.y = 1.1 + d.pos.y * 0.55;
    }
    this._limit(tPos, c.type === 'flash' ? a.pos : new THREE.Vector3().addVectors(a.pos, c.defender.pos).multiplyScalar(0.5));
    this.pos.lerp(tPos, c.type === 'flash' ? 0.25 : 0.14);
    this.look.lerp(tLook, 0.25);
    this._place();
  }

  /**
   * Entrance cutscene camera (MatchManager.entranceShot):
   *  hero    — low tracking shot looking up as the fighter walks in, then a slow
   *            arc from three-quarter to the front, pushing in on the pose
   *  faceoff — starts low between the two, rises and pulls back to the fight camera
   * Hard cut between shots, smooth movement within one.
   */
  entrance(s, a, b, R) {
    this.N.set(-R.z, 0, R.x);
    const N = this.N;
    const key = s.type + (s.fighter ? s.fighter.index : '');
    const cut = key !== this.entKey;
    this.entKey = key;
    const tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
    const mid = new THREE.Vector3().addVectors(a.pos, b.pos).multiplyScalar(0.5);
    let focus = mid;
    if (s.type === 'hero') {
      const f = s.fighter, h = f.character.build.height, dir = f.fwd;
      focus = f.pos;
      const E = RC.Entrance;
      if (s.t < E.WALK) {
        // ground-level, in front and to the side, tracking with them: they look huge
        tPos.copy(f.pos).addScaledVector(dir, 2.7).addScaledVector(N, 1.5);
        tPos.y = 0.42;
        tLook.copy(f.pos); tLook.y = 1.05 * h;
      } else {
        const k = RC.M.smooth(Math.min(1, (s.t - E.WALK) / (s.len - E.WALK)));
        const ang = RC.M.lerp(1.0, 0.38, k);
        const off = dir.clone().multiplyScalar(Math.cos(ang)).addScaledVector(N, Math.sin(ang));
        tPos.copy(f.pos).addScaledVector(off, RC.M.lerp(3.2, 2.35, k));
        tPos.y = RC.M.lerp(0.7, 1.3, k) * h;
        tLook.copy(f.pos); tLook.y = RC.M.lerp(1.1, 1.28, k) * h;
      }
    } else {
      const k = RC.M.smooth(Math.min(1, s.t / s.len));
      tPos.copy(mid).addScaledVector(N, RC.M.lerp(2.4, 5.4, k));
      tPos.y = RC.M.lerp(0.32, 1.6, k);
      tLook.copy(mid); tLook.y = RC.M.lerp(1.35, 1.05, k);
    }
    this._limit(tPos, focus);
    if (cut) { this.pos.copy(tPos); this.look.copy(tLook); this.fovWide = this.baseFov; }
    else { this.pos.lerp(tPos, 0.09); this.look.lerp(tLook, 0.14); }
    this._place();
  }

  /**
   * Victory cutscene camera (MatchManager.victoryShot):
   *  over  — down low behind the beaten opponent, looking up at the winner, creeping in
   *  hero  — close arc in front of the winner as they celebrate to the crowd
   *  crane — rises and pulls back over the arena, the winner small against the crowd
   * Hard cut between shots.
   */
  victory(s, R) {
    this.N.set(-R.z, 0, R.x);
    const N = this.N, w = s.winner, l = s.loser, h = w.character.build.height;
    const cut = s.type !== this.vicKey;
    this.vicKey = s.type;
    const tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
    const V = RC.Victory, M = RC.M;
    if (s.type === 'over') {
      const k = M.smooth(s.t / V.OVER);
      const away = new THREE.Vector3(l.pos.x - w.pos.x, 0, l.pos.z - w.pos.z);
      if (away.lengthSq() < 1e-4) away.set(1, 0, 0);
      away.normalize();
      tPos.copy(l.pos).addScaledVector(away, M.lerp(1.5, 0.9, k)).addScaledVector(N, 0.9);
      tPos.y = M.lerp(0.35, 0.55, k);
      tLook.copy(w.pos); tLook.y = 1.15 * h;
    } else if (s.type === 'hero') {
      const k = M.smooth((s.t - V.OVER) / (V.HERO - V.OVER));
      const ang = M.lerp(0.75, -0.35, k);
      const off = N.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      // follow the winner down (and ease back) when the celebration kneels or crouches, so it stays in frame
      const m = w.model, drop = m ? Math.max(0, (m.hipsRestY - m.bones.hips.position.y) * h) : 0;
      tPos.copy(w.pos).addScaledVector(off, M.lerp(3.1, 2.4, k) + drop * 1.2);
      tPos.y = M.lerp(0.85, 1.35, k) * h - drop * 0.5;
      tLook.copy(w.pos); tLook.y = M.lerp(1.2, 1.3, k) * h - drop * 1.2;
    } else {
      const k = M.smooth(Math.min(1, (s.t - V.HERO) / (V.LEN - V.HERO)));
      const off = N.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), M.lerp(-0.2, 0.25, k));
      tPos.copy(w.pos).addScaledVector(off, M.lerp(3.0, 7.0, k));
      tPos.y = M.lerp(1.4, 4.6, k);
      tLook.copy(w.pos); tLook.y = M.lerp(1.3, 0.9, k);
    }
    this._limit(tPos, w.pos);
    if (cut) { this.pos.copy(tPos); this.look.copy(tLook); this.fovWide = this.baseFov; }
    else { this.pos.lerp(tPos, 0.1); this.look.lerp(tLook, 0.14); }
    this._place();
  }

  /** Keep the camera inside the arena's camera zone (out of the stands, walls and
   * scenery behind it). If it has to come in closer, widen the lens to compensate
   * so both fighters stay framed. */
  _limit(tPos, mid) {
    const B = RC.ArenaManager.camBounds;
    let s = 1;
    if (B) {
      const inside = (x, z) => B.type === 'circle' ? Math.hypot(x, z) <= B.r : (Math.abs(x) <= B.hx && z <= B.hz && z >= (B.zMin !== undefined ? B.zMin : -B.hz));
      if (!inside(tPos.x, tPos.z)) {
        let lo = 0, hi = 1;
        for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; inside(mid.x + (tPos.x - mid.x) * m, mid.z + (tPos.z - mid.z) * m) ? lo = m : hi = m; }
        s = Math.max(0.35, lo);
        tPos.x = mid.x + (tPos.x - mid.x) * s;
        tPos.z = mid.z + (tPos.z - mid.z) * s;
      }
    }
    const want = s < 0.999 ? Math.min(this.baseFov + 24, 2 * Math.atan(Math.tan(this.baseFov * Math.PI / 360) / s) * 180 / Math.PI) : this.baseFov;
    this.fovWide = RC.M.lerp(this.fovWide || this.baseFov, want, 0.08);
  }

  _place() {
    // FOV: widened when the camera is held in close, minus the zoom punch (which eases back)
    const wide = this.fovWide || this.baseFov;
    if (this.fovKick > 0.01 || Math.abs(this.camera.fov - (wide - this.fovKick)) > 0.01) {
      this.camera.fov = wide - this.fovKick;
      this.camera.updateProjectionMatrix();
      this.fovKick *= 0.8;
      if (this.fovKick < 0.01) this.fovKick = 0;
    }
    this.camera.position.copy(this.pos);
    if (this.shakeAmt > 0.0005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= 0.86;
    }
    this.camera.lookAt(this.look);
  }

  update(f1, f2, R, snap = false) {
    const C = RC.Config;
    const mid = new THREE.Vector3().addVectors(f1.pos, f2.pos).multiplyScalar(0.5);
    const dx = f2.pos.x - f1.pos.x, dz = f2.pos.z - f1.pos.z;
    const sep = Math.hypot(dx, dz);

    // camera side = normal of the screen-right axis (see MatchManager)
    const targetN = new THREE.Vector3(-R.z, 0, R.x);
    if (snap) this.N.copy(targetN);
    else this.N.lerp(targetN, 0.08).normalize();

    // narrow (portrait-ish) windows need the camera further back to keep both fighters in frame
    const aspectK = Math.max(1, 1.6 / this.camera.aspect);
    const dist = RC.M.clamp(sep * 0.78 + 2.6, C.CAM_MIN_DIST, C.CAM_MAX_DIST) * aspectK + 0.6;
    const airY = Math.max(f1.pos.y, f2.pos.y) * 0.45;

    const tPos = mid.clone().addScaledVector(this.N, dist);
    tPos.y = C.CAM_HEIGHT + airY + (dist - C.CAM_MIN_DIST) * 0.08;
    const tLook = mid.clone();
    tLook.y = C.CAM_LOOK_HEIGHT + airY * 0.8;

    // intro: slow orbit swinging in from the side
    if (this.introT > 0) {
      const k = this.introT / this.introLen;          // 1 → 0
      const ang = k * k * 1.6;
      const off = tPos.clone().sub(mid);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      off.multiplyScalar(1 + k * 0.6);
      tPos.copy(mid).add(off);
      tPos.y += k * 1.2;
      this.introT--;
      snap = true;
    }

    // paired throws: ease in closer, swing to a three-quarter angle on the attacker's
    // open side and follow the thrown body up and down. Released smoothly afterwards.
    this.grabK = RC.M.lerp(this.grabK || 0, this.grapple ? 1 : 0, this.grapple ? 0.07 : 0.05);
    if (this.grapple) this.lastGrab = this.grapple;
    if (this.grabK > 0.001 && this.lastGrab) {
      const g = this.lastGrab, att = g.att, def = g.def;
      const gm = att.pos.clone().lerp(def.pos, 0.5);
      const sgn = att.screenSide > 0 ? 1 : -1;
      const off = this.N.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sgn * 0.42);
      const gDist = RC.M.clamp(gm.distanceTo(att.pos) * 1.6 + 2.5, 2.7, 3.6) + def.pos.y * 0.9;
      const gPos = gm.clone().addScaledVector(off, gDist);
      gPos.y = 1.25 + def.pos.y * 0.75;
      const gLook = gm.clone(); gLook.y = 0.95 + def.pos.y * 0.9;
      const k = RC.M.smooth(this.grabK) * 0.9;
      tPos.lerp(gPos, k);
      tLook.lerp(gLook, k);
    }

    // K.O. close-up: swing in low toward the falling fighter
    this.focusK = RC.M.lerp(this.focusK, this.focus ? 1 : 0, 0.06);
    if (this.focusK > 0.001) {
      const p = this.focus || this.lastFocus;
      if (this.focus) this.lastFocus = this.focus.clone();
      // follow the body up when it's launched, so it stays in frame
      const cPos = p.clone().addScaledVector(this.N, 3.2);
      cPos.y = 0.95 + p.y * 0.7;
      const cLook = p.clone(); cLook.y = 0.65 + p.y * 0.95;
      tPos.lerp(cPos, this.focusK * 0.85);
      tLook.lerp(cLook, this.focusK * 0.85);
    }

    this._limit(tPos, mid);
    if (snap) { this.pos.copy(tPos); this.look.copy(tLook); }
    else {
      this.pos.lerp(tPos, 0.12);
      this.look.lerp(tLook, 0.18);
    }
    this._place();
  }
};
