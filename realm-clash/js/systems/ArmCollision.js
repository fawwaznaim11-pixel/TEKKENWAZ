/* =====================================================================
 * ArmCollision â€” keeps a skinned fighter's arms out of its own body.
 *
 * Visual only: it runs on the GLB's skeleton after syncSkin has copied
 * the code bones, so hitboxes and the simulation never see it.
 *
 * Colliders are measured once per GLB from the mesh's bind pose:
 *   - the torso as a stack of ellipsoid slices (hips / spine / chest / neck),
 *   - the head as one ellipsoid,
 *   - thighs and shins as capsules.
 * Each arm is probed at the elbow, mid forearm, wrist and fist. Penetrating
 * probes swing the upper arm about the shoulder (and, for the fist, a little
 * at the elbow) just far enough to rest on the surface. Forearms that cross
 * each other or the other upper arm are pushed apart the same way.
 * ===================================================================== */
RC.ArmCollision = class {
  static _cache = new Map();   // geometry uuid -> measured colliders (bone names + local shapes)

  constructor(skin) {
    this.skin = skin;
    this.bones = {};
    skin.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    let mesh = null;
    skin.traverse((o) => { if (!mesh && o.isSkinnedMesh) mesh = o; });
    this.ok = !!(mesh && this.bones.uArmL && this.bones.chest);
    if (!this.ok) return;
    const key = mesh.geometry.uuid + ':' + mesh.skeleton.bones.length;
    if (!RC.ArmCollision._cache.has(key)) RC.ArmCollision._cache.set(key, RC.ArmCollision.measure(skin));
    this.shape = RC.ArmCollision._cache.get(key);
    // scratch
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._m = new THREE.Matrix3();
    this.enabled = true;
    this.lastMax = 0;
  }

  /** Measure colliders from every skinned primitive, in bone-local rest space. */
  static measure(skin) {
    const TORSO = { hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head', jaw: 'head', earL: null, earR: null,
                    eyeL: 'head', eyeR: 'head', beltPlate: 'hips', ponytail: null };
    const pts = { torso: [], head: [] };
    const limb = {};      // bone -> [local points]
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    const comp = (a, i, k) => (k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i));
    skin.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      const g = m.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const bones = m.skeleton.bones, inv = m.skeleton.boneInverses;
      for (let i = 0; i < pos.count; i++) {
        let best = 0, bw = -1;
        for (let k = 0; k < 4; k++) { const w = comp(sw, i, k); if (w > bw) { bw = w; best = comp(si, i, k); } }
        const name = bones[best].name;
        p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
        if (name in TORSO) {
          const t = TORSO[name];
          if (!t) continue;
          if (t === 'head') pts.head.push(p.clone());
          else pts.torso.push({ p: p.clone(), b: t });
        } else {
          q.copy(p).applyMatrix4(inv[best]);
          (limb[name] = limb[name] || []).push(q.clone());
        }
      }
    });
    // bind-space rest position of a bone (identity rest rotations: bind axes == bone axes)
    const restPos = {};
    skin.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      m.skeleton.bones.forEach((b, i) => { if (!restPos[b.name]) restPos[b.name] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(m.skeleton.boneInverses[i]).invert()); });
    });
    const pct = (arr, f) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))]; };
    const ell = [];
    // torso: 3.5 cm slices, each an ellipse fitted to the slice's 4th..96th percentile extents
    if (restPos.head) pts.torso = pts.torso.filter((o) => o.p.y < restPos.head.y + 0.01);
    const ys = pts.torso.map((o) => o.p.y);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), H = 0.035;
    for (let y = y0; y < y1; y += H) {
      const band = pts.torso.filter((o) => o.p.y >= y && o.p.y < y + H);
      if (band.length < 20) continue;
      const xs = band.map((o) => o.p.x), zs = band.map((o) => o.p.z);
      const xa = pct(xs, 0.04), xb = pct(xs, 0.96), za = pct(zs, 0.04), zb = pct(zs, 0.96);
      const cnt = {}; for (const o of band) cnt[o.b] = (cnt[o.b] || 0) + 1;
      const b = Object.keys(cnt).sort((a, c) => cnt[c] - cnt[a])[0];
      const c = new THREE.Vector3((xa + xb) / 2, y + H / 2, (za + zb) / 2);
      ell.push({ b, slab: true, c: c.clone().sub(restPos[b]), r: [(xb - xa) / 2 * 0.97, H * 0.55, (zb - za) / 2 * 0.97] });
    }
    if (pts.head.length > 50) {
      const xs = pts.head.map((v) => v.x), ys2 = pts.head.map((v) => v.y), zs = pts.head.map((v) => v.z);
      const lo = [pct(xs, 0.03), pct(ys2, 0.03), pct(zs, 0.03)], hi = [pct(xs, 0.97), pct(ys2, 0.97), pct(zs, 0.97)];
      const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      ell.push({ b: 'head', c: c.sub(restPos.head), r: [(hi[0] - lo[0]) / 2 * 0.95, (hi[1] - lo[1]) / 2 * 0.95, (hi[2] - lo[2]) / 2 * 0.95] });
    }
    // radius of a limb bone's mesh around its axis (bones point down their local -Y)
    const radius = (name, f = 0.6) => {
      const a = limb[name]; if (!a || !a.length) return 0.04;
      return pct(a.map((v) => Math.hypot(v.x, v.z)), f);
    };
    const cap = [];
    for (const sd of ['L', 'R']) {
      cap.push({ a: 'thigh' + sd, b: 'shin' + sd, r: radius('thigh' + sd, 0.55) });
      cap.push({ a: 'shin' + sd, b: 'foot' + sd, r: radius('shin' + sd, 0.5) });
    }
    // fist: centre and size of the hand's own vertices
    const arm = {};
    for (const sd of ['L', 'R']) {
      const h = limb['hand' + sd] || [];
      const c = new THREE.Vector3(); h.forEach((v) => c.add(v)); if (h.length) c.divideScalar(h.length);
      arm[sd] = { u: radius('uArm' + sd, 0.5), f: radius('fArm' + sd, 0.6), fistC: c, fistR: h.length ? pct(h.map((v) => v.distanceTo(c)), 0.75) : 0.045 };
    }
    return { ell, cap, arm };
  }

  /* ---------- geometry helpers (world space) ---------- */
  _prepare() {
    this.skin.updateMatrixWorld(true);
    const s = new THREE.Vector3();
    this.skin.getWorldScale(s); this.scale = s.x;
    // floor height in world space: `floorY` if set, else the fighter root's parent origin (the arena ground)
    const holder = this.skin.parent && this.skin.parent.parent;
    this.floor = this.floorY !== undefined ? this.floorY : (holder ? holder.matrixWorld.elements[13] : 0);
    // how much the fighter is lying down near the floor: chest axis close to horizontal and hips low
    const ch = this.bones.chest.matrixWorld.elements, hp = this.bones.hips.matrixWorld.elements;
    const up = Math.abs(ch[5]) / Math.max(1e-6, Math.hypot(ch[4], ch[5], ch[6]));
    const low = 1 - THREE.MathUtils.smoothstep(hp[13] - this.floor, 0.3 * this.scale, 0.55 * this.scale);
    this.lying = (1 - THREE.MathUtils.smoothstep(up, 0.35, 0.65)) * low;
    this.E = this.shape.ell.map((e) => {
      const B = this.bones[e.b];
      return { slab: !!e.slab, c: e.c.clone().applyMatrix4(B.matrixWorld), m: new THREE.Matrix3().setFromMatrix4(B.matrixWorld), r: e.r.map((x) => x * this.scale) };
    });
    this.C = this.shape.cap.map((c) => ({ a: new THREE.Vector3().setFromMatrixPosition(this.bones[c.a].matrixWorld),
                                         b: new THREE.Vector3().setFromMatrixPosition(this.bones[c.b].matrixWorld), r: c.r * this.scale }));
  }

  /** Push vector (world) that takes a sphere (p, r) out of every collider; length = deepest penetration.
   * `lever` (optional, unit, world) is the direction from the pivot that will move p: a swing can't
   * move p along it, so pushes are bent perpendicular to it and sized to still clear the surface. */
  _push(p, r, out, lever = null) {
    out.set(0, 0, 0);
    const d = this._v[3], loc = this._v[4], lv = this._v[2];
    const mt = this._m;
    for (const e of this.E) {
      // e.m holds rotation * scale: (sR)^T v / s = R^T v, the offset in the bone's axes, world units
      mt.copy(e.m).transpose();
      loc.copy(p).sub(e.c).applyMatrix3(mt).divideScalar(this.scale);
      const ax = e.r[0] + r, az = e.r[2] + r;
      if (e.slab) {
        // torso slice: an elliptic cylinder along the bone's Y, pushed only sideways so a probe
        // is never shoved into the next slice
        if (Math.abs(loc.y) > e.r[1]) continue;
        const u = Math.hypot(loc.x / ax, loc.z / az);
        if (u >= 1) continue;
        let mx = loc.x, mz = loc.z;                         // radial exit direction
        if (lever) {
          lv.copy(lever).applyMatrix3(mt).divideScalar(this.scale);
          const h = Math.hypot(lv.x, lv.z);
          if (h > 0.35) {
            // the arm lies across the slice: exit perpendicular to it, on the nearer side (front wins ties)
            const px = -lv.z / h, pz = lv.x / h;
            const exit = (sx, sz) => {     // smallest t>0 with ((x+t sx)/ax)^2 + ((z+t sz)/az)^2 = 1
              const A = (sx * sx) / (ax * ax) + (sz * sz) / (az * az), B = 2 * ((loc.x * sx) / (ax * ax) + (loc.z * sz) / (az * az)), C = u * u - 1;
              return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
            };
            const t1 = exit(px, pz), t2 = exit(-px, -pz);
            const front1 = pz >= 0;
            let pick1 = Math.abs(t1 - t2) < 0.2 * Math.min(t1, t2) ? front1 : t1 < t2;
            if (this.lying > 0.5) {
              // lying down: an arm leaves the body sideways/down onto the mat, never up into the air,
              // unless the downward side is under the floor
              const wy = (e.m.elements[1] * px + e.m.elements[7] * pz) / this.scale;
              const down1 = wy <= 0, t = down1 ? t1 : t2;
              const endY = p.y + Math.abs(wy) * -t;
              pick1 = endY >= this.floor + r * 0.9 ? down1 : !down1;
            }
            const t = pick1 ? t1 : t2, sg = pick1 ? 1 : -1;
            // blend toward the radial direction as the arm turns vertical in this slice
            const w = THREE.MathUtils.smoothstep(h, 0.35, 0.6);
            const rl = Math.max(1e-6, Math.hypot(mx, mz)), rad = (1 / Math.max(u, 1e-3) - 1) * rl;
            mx = THREE.MathUtils.lerp((mx / rl) * rad, sg * px * t, w);
            mz = THREE.MathUtils.lerp((mz / rl) * rad, sg * pz * t, w);
            d.set(mx, 0, mz).applyMatrix3(e.m).divideScalar(this.scale);
            if (d.lengthSq() > out.lengthSq()) out.copy(d);
            continue;
          }
        }
        if (u < 1e-3) { mx = 0; mz = 1e-3 * az; }
        const uu = Math.max(u, 1e-3);
        d.set(mx, 0, mz).multiplyScalar(1 / uu - 1).applyMatrix3(e.m).divideScalar(this.scale);
      } else {
        const ay = e.r[1] + r;
        const u = Math.hypot(loc.x / ax, loc.y / ay, loc.z / az);
        if (u >= 1 || u < 1e-6) continue;
        d.copy(loc).multiplyScalar(1 / u - 1).applyMatrix3(e.m).divideScalar(this.scale);   // radial projection to the inflated surface
        if (lever) this._bend(d, lever);
      }
      if (d.lengthSq() > out.lengthSq()) out.copy(d);
    }
    for (const c of this.C) {
      const ab = d.copy(c.b).sub(c.a), t = THREE.MathUtils.clamp(loc.copy(p).sub(c.a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
      const cp = loc.copy(c.a).addScaledVector(ab, t);
      const v = this._v[1].copy(p).sub(cp), dist = v.length(), need = c.r + r;
      if (dist < need && dist > 1e-6) {
        v.multiplyScalar((need - dist) / dist);
        if (lever) this._bend(v, lever);
        if (v.lengthSq() > out.lengthSq()) out.copy(v);
      }
    }
    // floor: the probe may never end below it, so a body push can't drive an arm into the mat
    // and an arm already on the mat is lifted just onto it (never flipped up into the air)
    const minY = this.floor + r - p.y;
    if (out.y < minY) out.y = minY;
    return out;
  }

  /** Bend a push so it is perpendicular to the lever, scaled so its normal component is kept. */
  _bend(v, lever) {
    const L = v.length(); if (L < 1e-9) return v;
    const nx = v.x / L, ny = v.y / L, nz = v.z / L;
    const k = nx * lever.x + ny * lever.y + nz * lever.z;
    let mx = nx - k * lever.x, my = ny - k * lever.y, mz = nz - k * lever.z;
    const ml = Math.hypot(mx, my, mz);
    if (ml < 1e-3) return v;       // pushing straight along the arm: leave it, the other probes take over
    mx /= ml; my /= ml; mz /= ml;
    const cos = Math.max(0.3, nx * mx + ny * my + nz * mz);
    return v.set(mx, my, mz).multiplyScalar(L / cos);
  }
  /** Rotate `bone` (in world space) about its own origin so world point p moves toward p + push. */
  _swing(bone, p, push, k = 1) {
    const o = this._v[0].setFromMatrixPosition(bone.matrixWorld);
    const a = this._v[1].copy(p).sub(o), b = this._v[2].copy(p).add(push).sub(o);
    if (a.lengthSq() < 1e-8 || b.lengthSq() < 1e-8) return;
    const dq = this._q.setFromUnitVectors(a.normalize(), b.normalize());
    if (k !== 1) dq.slerp(this._q2.identity(), 1 - k);
    // world' = dq * world  ->  local' = parentWorld^-1 * dq * parentWorld * local
    const pw = bone.parent.getWorldQuaternion(this._q2);
    const l = bone.quaternion;
    l.premultiply(pw).premultiply(dq).premultiply(pw.invert());
    bone.updateMatrixWorld(true);
  }

  _arm(sd) {
    const B = this.bones, A = this.shape.arm[sd], s = this.scale;
    const u = B['uArm' + sd], f = B['fArm' + sd], h = B['hand' + sd];
    const E = new THREE.Vector3().setFromMatrixPosition(f.matrixWorld);
    const W = new THREE.Vector3().setFromMatrixPosition(h.matrixWorld);
    const F = A.fistC.clone().applyMatrix4(h.matrixWorld);
    return { u, f, h, E, W, F, M: E.clone().lerp(W, 0.5), rE: A.u * 0.55 * s, rF: A.f * s, rFist: A.fistR * s };
  }

  /** Call after syncSkin. Returns the deepest penetration found before solving (world units). */
  solve(iterations = 12) {
    if (!this.ok || !this.enabled) return 0;
    this._prepare();
    const push = new THREE.Vector3(), best = new THREE.Vector3(), lever = new THREE.Vector3();
    let first = 0;
    if (this.settle !== false && this.lying > 0.02) {
      // a downed fighter's arms rest under their own weight: drop each fist toward the mat
      // (the collision passes below keep it out of the body and the floor clamp keeps it on the mat)
      for (const sd of ['L', 'R']) {
        const a = this._arm(sd);
        const drop = Math.max(0, a.F.y - a.rFist - this.floor) * this.lying;
        if (drop < 1e-3) continue;
        const S = this._v[0].setFromMatrixPosition(a.u.matrixWorld).clone();
        const d = this._bend(push.set(0, -drop, 0), lever.copy(a.F).sub(S).normalize());
        if (d.length() > drop * 2.5) d.setLength(drop * 2.5);
        this._swing(a.u, a.F, d, 1);
      }
    }
    for (let it = 0; it < iterations; it++) {
      let worst = 0;
      for (const sd of ['L', 'R']) {
        const a = this._arm(sd);
        // fix this arm's deepest probe; the others are re-measured next iteration
        const probes = [[a.F, a.rFist, true], [a.W, a.rF * 0.9, false], [a.M, a.rF, false], [a.E, a.rE, false]];
        let pick = null, deep = 1e-4;
        const S = this._v[0].setFromMatrixPosition(a.u.matrixWorld).clone();
        for (const pr of probes) {
          const L = this._push(pr[0], pr[1], push, lever.copy(pr[0]).sub(S).normalize()).length();
          if (L > deep) { deep = L; pick = pr; best.copy(push); }
        }
        if (!pick) continue;
        worst = Math.max(worst, deep);
        const [p, r, isFist] = pick;
        best.multiplyScalar(1.05);
        if (isFist) {
          // mostly the shoulder, a little elbow bend/unbend, so the arm keeps its shape
          this._swing(a.u, p, best, 0.75);
          const a2 = this._arm(sd);
          this._push(a2.F, r, push, lever.copy(a2.F).sub(a2.E).normalize());
          if (push.lengthSq() > 1e-8) this._swing(a2.f, a2.F, push.multiplyScalar(1.05), 1);
        } else this._swing(a.u, p, best, 1);
      }
      // forearms must not pass through each other or the other upper arm
      worst = Math.max(worst, this._armVsArm());
      if (it === 0) first = worst;
      if (worst < 0.002) break;
      this._prepare();
    }
    this.lastMax = first;
    return first;
  }

  _armVsArm() {
    const L = this._arm('L'), R = this._arm('R');
    const S = (a) => new THREE.Vector3().setFromMatrixPosition(a.u.matrixWorld);
    const segs = [
      [L.E, L.F, L.rF, L, R.E, R.F, R.rF, R],          // forearm vs forearm
      [L.E, L.F, L.rF, L, S(R), R.E, R.rE * 1.6, R],   // L forearm vs R upper arm
      [R.E, R.F, R.rF, R, S(L), L.E, L.rE * 1.6, L],   // R forearm vs L upper arm
    ];
    let worst = 0;
    for (const [a0, a1, ra, A, b0, b1, rb, Bm] of segs) {
      const [pa, pb] = RC.ArmCollision.closest(a0, a1, b0, b1);
      const d = pa.distanceTo(pb), need = ra + rb;
      if (d >= need) continue;
      worst = Math.max(worst, need - d);
      const n = d > 1e-6 ? pa.clone().sub(pb).divideScalar(d) : new THREE.Vector3(Math.sign(A.F.x - Bm.F.x) || 1, 0, 0);
      const half = n.multiplyScalar((need - d) * 0.55);
      this._swing(A.u, pa, half, 1);
      if (b1 === Bm.F) this._swing(Bm.u, pb, half.negate(), 1);   // only forearms move both ways; a crossed upper arm stays put
    }
    return worst;
  }

  /** Closest points between segments p0-p1 and q0-q1. */
  static closest(p0, p1, q0, q1) {
    const d1 = p1.clone().sub(p0), d2 = q1.clone().sub(q0), r = p0.clone().sub(q0);
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
    let s, t;
    if (a < 1e-9 && e < 1e-9) return [p0.clone(), q0.clone()];
    if (a < 1e-9) { s = 0; t = THREE.MathUtils.clamp(f / e, 0, 1); }
    else {
      const c = d1.dot(r);
      if (e < 1e-9) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); }
      else {
        const b = d1.dot(d2), den = a * e - b * b;
        s = den > 1e-9 ? THREE.MathUtils.clamp((b * f - c * e) / den, 0, 1) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); }
        else if (t > 1) { t = 1; s = THREE.MathUtils.clamp((b - c) / a, 0, 1); }
      }
    }
    return [p0.clone().addScaledVector(d1, s), q0.clone().addScaledVector(d2, t)];
  }

  /** Test helper: which probe hits which collider, and how deep. */
  detail() {
    this._prepare();
    const out = [], push = new THREE.Vector3();
    const keep = this.E, keepC = this.C;
    for (const sd of ['L', 'R']) {
      const a = this._arm(sd);
      for (const [nm, p, r] of [['fist', a.F, a.rFist], ['wrist', a.W, a.rF * 0.9], ['fore', a.M, a.rF], ['elbow', a.E, a.rE]]) {
        keep.forEach((e, i) => { this.E = [e]; this.C = []; const L = this._push(p, r, push).length(); if (L > 0.01) out.push(`${sd}.${nm}->${this.shape.ell[i].b}#${i} ${(L * 100).toFixed(1)}`); });
        keepC.forEach((c, i) => { this.E = []; this.C = [c]; const L = this._push(p, r, push).length(); if (L > 0.01) out.push(`${sd}.${nm}->${this.shape.cap[i].a} ${(L * 100).toFixed(1)}`); });
        this.E = keep; this.C = keepC;
      }
    }
    const L = this._arm('L'), R = this._arm('R');
    const [pa, pb] = RC.ArmCollision.closest(L.E, L.F, R.E, R.F);
    const d = L.rF + R.rF - pa.distanceTo(pb); if (d > 0.01) out.push('forearms ' + (d * 100).toFixed(1));
    return out;
  }

  /** Deepest current penetration over all probes and arm pairs, without changing anything (for tests). */
  measureNow() {
    if (!this.ok) return 0;
    this._prepare();
    const push = new THREE.Vector3();
    let worst = 0;
    for (const sd of ['L', 'R']) {
      const a = this._arm(sd);
      for (const [p, r] of [[a.F, a.rFist], [a.W, a.rF * 0.9], [a.M, a.rF], [a.E, a.rE]]) worst = Math.max(worst, this._push(p, r, push).length());
    }
    const L = this._arm('L'), R = this._arm('R');
    const [pa, pb] = RC.ArmCollision.closest(L.E, L.F, R.E, R.F);
    worst = Math.max(worst, L.rF + R.rF - pa.distanceTo(pb));
    return worst;
  }
};
