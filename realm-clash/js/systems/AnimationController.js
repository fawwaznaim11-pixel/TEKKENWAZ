/* =====================================================================
 * AnimationController — procedural placeholder animation.
 *
 * Each fighter state maps to a pose function returning joint rotations
 * (upper body), foot targets (legs, solved with 2-bone IK so feet stay
 * planted) and optional leg overrides (kicks, lying down). Poses are
 * blended every frame for smooth transitions.
 *
 * Attack poses are driven by the move's own frame data (startup →
 * active → recovery), so changing a move's speed in moves.js retimes its
 * animation automatically.
 *
 * When real animation clips exist, replace `_targetPose` with an
 * AnimationMixer that plays a clip per state / move.anim. See README.
 * ===================================================================== */
RC.AnimationController = class {
  static ROT_JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'fArmL', 'handL', 'uArmR', 'fArmR', 'handR'];
  static LEGS = ['legL', 'legR']; // [forward z, lift, spread, toe yaw]
  static OVR = ['ovL', 'ovR'];    // [thighX, thighY, thighZ, shinX, weight] direct leg control
  // attack animations that script their own wind-up (skip the generic anticipation)
  static OWN_WINDUP = ['uppercut', 'slam', 'lariat', 'axeKick', 'headbutt', 'hammerFist', 'stomp', 'chop', 'forearm', 'euroUpper', 'clawRake', 'clawSlam', 'risingClaw'];

  constructor(model) {
    this.model = model;
    this.reset();
    this.thighLen = 0.44;
    this.shinLen = 0.44;
    this.ankleH = 0.072;
  }

  /** Back to a fresh stance. Poses drive the hitboxes, so this is part of
   * the deterministic simulation state and must reset with the fighter. */
  reset() {
    this.pose = this._stance(0);
    this.time = 0;
  }

  /* ---------------- base poses ---------------- */
  _stance(t) {
    const br = Math.sin(t * 0.09);
    const bounce = Math.sin(t * 0.11);
    return {
      hipsY: -0.06 + bounce * 0.012,
      hips: [0, -0.55, 0],
      spine: [0.08, 0.12, 0],
      chest: [0.07 + br * 0.015, 0.16, 0],
      neck: [0.0, 0.1, 0],
      head: [-0.08, 0.17, 0],
      uArmL: [-1.2 + br * 0.03, 0.0, -0.35],
      fArmL: [-1.5, 0, 0],
      handL: [0, 0, 0],
      uArmR: [-0.8 + br * 0.03, 0, 0.4],
      fArmR: [-2.15, 0, 0],
      handR: [0, 0, 0],
      legL: [0.2, 0, 0.05, 0.45],
      legR: [-0.17, 0, -0.08, 0.45],
      ovL: [0, 0, 0, 0, 0],
      ovR: [0, 0, 0, 0, 0],
    };
  }

  _crouchBase(p) {
    p.hipsY = -0.4;
    p.spine[0] += 0.25;
    p.chest[0] += 0.18;
    p.head[0] -= 0.3;
    p.uArmL = [-1.35, 0, -0.3];
    p.uArmR = [-1.0, 0, 0.35];
    p.legL = [0.26, 0, 0.12, 0.45];
    p.legR = [-0.18, 0, -0.12, 0.45];
    return p;
  }

  _lying(p) {
    p.hips = [-1.45, -0.1, 0];
    p.hipsY = -0.83;
    p.spine = [0.05, 0, 0];
    p.chest = [0.0, 0, 0];
    p.neck = [0.2, 0, 0];
    p.head = [0.25, 0.3, 0];
    p.uArmL = [-0.2, 0, 1.1];     // arms splayed out on the mat (not folded through the chest)
    p.fArmL = [-0.4, 0, 0];
    p.uArmR = [-0.1, 0, -1.0];
    p.fArmR = [-0.3, 0, 0];
    p.ovL = [-0.05, 0, 0.12, 0.15, 1];
    p.ovR = [-0.25, 0, -0.1, 0.6, 1];
    return p;
  }

  /** Extension curve for an attack: 0 → 1 over startup, 1 while active, back to 0 in recovery. */
  _ext(f) {
    const m = f.move, t = f.moveFrame;
    if (t < m.startup) return RC.M.smooth(t / m.startup);
    if (t < m.startup + m.active) return 1;
    return 1 - RC.M.smooth(Math.min(1, (t - m.startup - m.active) / Math.max(1, m.recovery)));
  }

  _targetPose(f) {
    const C = RC.Config;
    const t = f.stateFrame;
    const g = this.time;
    const p = this._stance(g);
    const L = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

    // paired throws: both fighters sample the same choreography timeline (GrappleSystem)
    if (f.pair && (f.state === 'grabbing' || f.state === 'grabbed')) {
      const q = RC.GrappleSystem.pose(f.pair.T, f.pair.role, f.pair.frame, f.pair.mirror);
      for (const j in q) p[j] = q[j];
      return p;
    }

    switch (f.state) {
      case 'idle':
      case 'throwRecover':
        break;

      case 'walkF':
      case 'walkB': {
        const ph = f.walkPhase;
        const dir = f.state === 'walkF' ? 1 : -1;
        p.legL[0] += Math.sin(ph) * 0.09;
        p.legL[1] = Math.max(0, Math.cos(ph)) * 0.045;
        p.legR[0] += Math.sin(ph + Math.PI) * 0.09;
        p.legR[1] = Math.max(0, Math.cos(ph + Math.PI)) * 0.045;
        p.chest[0] += 0.04 * dir;
        p.hipsY += Math.abs(Math.sin(ph)) * 0.01 - 0.01;
        break;
      }

      case 'dash': {
        const ph = f.walkPhase;
        p.hipsY -= 0.06;
        p.spine[0] += 0.18;
        p.chest[0] += 0.12;
        p.legL[0] = 0.25 + Math.sin(ph) * 0.18;
        p.legL[1] = Math.max(0, Math.cos(ph)) * 0.1;
        p.legR[0] = -0.1 + Math.sin(ph + Math.PI) * 0.18;
        p.legR[1] = Math.max(0, Math.cos(ph + Math.PI)) * 0.1;
        break;
      }

      case 'run': {
        const ph = f.walkPhase;
        p.hips = [0, -0.12, 0];
        p.hipsY = -0.04 + Math.abs(Math.cos(ph)) * 0.035;
        p.spine = [0.28, 0.04, 0];
        p.chest = [0.12, 0.04, 0];
        p.head = [-0.3, 0.05, 0];
        p.uArmL = [-0.35 + Math.sin(ph) * 0.85, 0, -0.18];
        p.fArmL = [-1.55, 0, 0];
        p.uArmR = [-0.35 - Math.sin(ph) * 0.85, 0, 0.18];
        p.fArmR = [-1.55, 0, 0];
        p.legL = [Math.sin(ph) * 0.36, Math.max(0, Math.cos(ph)) * 0.24, 0.03, 0];
        p.legR = [-Math.sin(ph) * 0.36, Math.max(0, -Math.cos(ph)) * 0.24, -0.03, 0];
        break;
      }

      case 'backdash': {
        const k = t / C.BACKDASH_FRAMES;
        const hop = Math.sin(Math.min(1, k * 1.6) * Math.PI);
        p.hipsY += 0.02 - hop * 0.05;
        p.spine[0] -= 0.18;
        p.chest[0] -= 0.1;
        p.head[0] += 0.12;
        p.legL = [0.05 - hop * 0.1, hop * 0.1, 0.05, 0.3];
        p.legR = [-0.25, hop * 0.04, -0.08, 0.3];
        break;
      }

      case 'crouch':
        this._crouchBase(p);
        break;

      case 'jumpSquat':
        p.hipsY -= 0.14;
        p.spine[0] += 0.12;
        p.uArmL[0] += 0.3;
        p.uArmR[0] += 0.3;
        break;

      case 'air':
        this._airPose(p, f, t);
        break;

      case 'land': {
        const k = 1 - t / C.LANDING_FRAMES;
        p.hipsY -= 0.16 * k;
        p.spine[0] += 0.12 * k;
        break;
      }

      case 'sidestep': {
        const k = t / C.SIDESTEP_FRAMES;
        const arc = Math.sin(k * Math.PI);
        const s = f.sidestepDir * f.screenSide;
        p.hipsY -= 0.08 * arc;
        p.chest[2] += 0.12 * arc * s;
        p.spine[1] += 0.25 * arc * s;
        p.legL[1] = Math.max(0, Math.sin(k * Math.PI * 2)) * 0.1;
        p.legR[1] = Math.max(0, -Math.sin(k * Math.PI * 2)) * 0.1;
        p.legL[2] += 0.12 * arc * s;
        p.legR[2] += 0.12 * arc * s;
        break;
      }

      /* ---------------- combat ---------------- */
      case 'attack':
        this._attackPose(p, f, L);
        break;

      case 'blockstun': {
        if (f.crouchStun) this._crouchBase(p);
        const a = Math.min(1, t / 2) * (1 - RC.M.smooth(Math.min(1, t / Math.max(1, f.stun))));
        p.uArmL = [-1.4, 0, -0.12];
        p.fArmL = [-2.15, 0, 0];
        p.uArmR = [-1.25, 0, 0.12];
        p.fArmR = [-2.25, 0, 0];
        p.head[0] += 0.25;
        p.spine[0] -= 0.12 * a;
        p.hipsY -= 0.04 * a;
        break;
      }

      case 'hitstun':
        this._hitPose(p, f, t);
        break;

      case 'grabbed': {
        const a = 0.8;
        p.spine[0] += 0.35 * a;
        p.chest[0] += 0.2;
        p.head[0] += 0.25;
        p.uArmL = [-0.4, 0, -0.5];
        p.fArmL = [-0.6, 0, 0];
        p.uArmR = [-0.4, 0, 0.5];
        p.fArmR = [-0.6, 0, 0];
        if (f.pos.y > 0.05) { // being thrown overhead
          p.hips = [-1.0, 0, 0];
          p.ovL = [-0.6, 0, 0.1, 0.9, 0.9];
          p.ovR = [-0.3, 0, -0.1, 0.6, 0.9];
        }
        break;
      }

      case 'grabbing': {
        p.hips[1] = -0.2;
        p.spine[0] += 0.12;
        p.uArmL = [-1.45, 0, 0.3];
        p.fArmL = [-0.7, 0, 0];
        p.uArmR = [-1.45, 0, -0.3];
        p.fArmR = [-0.7, 0, 0];
        // knee strikes during the front grab
        if (f.throwType === 'front' && t > 16 && t < 34) {
          const k = Math.max(0, Math.sin(((t - 16) / 8) * Math.PI));
          p.ovR = [-1.5 * k, 0, 0, 1.6, k];
        }
        // command grab: crushing bear hug before the hoist
        if (f.throwType === 'command' && t <= 34) {
          const sq = 0.5 + 0.5 * Math.sin(t * 0.5);
          p.spine[0] -= 0.3;
          p.hipsY -= 0.08;
          p.uArmL = [-1.35, 0, 0.75 + 0.15 * sq];
          p.uArmR = [-1.35, 0, -0.75 - 0.15 * sq];
          p.fArmL = [-1.2, 0, 0];
          p.fArmR = [-1.2, 0, 0];
        }
        // overhead hoist for the back throw / command grab
        const hoistAt = f.throwType === 'command' ? 34 : 16;
        if (f.throwType !== 'front' && t > hoistAt) {
          const k = Math.min(1, (t - hoistAt) / 14);
          p.uArmL = [-1.45 - 1.2 * k, 0, 0.3];
          p.uArmR = [-1.45 - 1.2 * k, 0, -0.3];
          p.spine[0] -= 0.4 * k;
          p.hips[1] = -0.2 - 1.2 * RC.M.smooth(k);
        }
        break;
      }

      case 'wallSplat': {
        // pinned flat against the wall, slowly slumping
        const k = Math.min(1, t / 6);
        const slump = Math.min(1, t / Math.max(1, f.stun));
        p.hips[1] = 0;
        p.hipsY = -0.05 - 0.2 * slump;
        p.spine = [-0.3 * k + 0.25 * slump, 0, 0];
        p.chest = [-0.15 * k, 0, 0];
        p.head = [-0.35 * k + 0.4 * slump, 0.25, 0];
        p.uArmL = [-0.4, 0, -1.25 * k];
        p.uArmR = [-0.4, 0, 1.25 * k];
        p.fArmL = [-0.3, 0, 0];
        p.fArmR = [-0.3, 0, 0];
        p.legL = [0.12, 0, 0.14, 0.2];
        p.legR = [0.05, 0, -0.14, 0.2];
        break;
      }

      case 'cine':
        if (f.move) this._attackPose(p, f, L);
        break;

      case 'victory': {
        // square up to the camera side and celebrate
        const k = Math.min(1, t / 20);
        const bob = Math.sin(g * 0.12);
        p.hips[1] = RC.M.lerp(p.hips[1], 0, k);
        p.spine[1] = 0; p.chest[1] = 0;
        p.head = [-0.15 * k, 0, 0];
        if (f.character.build.gender === 'm') {
          // both fists thrown overhead in a roar
          p.hipsY = -0.06 + bob * 0.012;
          p.chest[0] = -0.16 * k;
          p.head = [-0.3 * k, 0, 0];
          p.uArmL = L(p.uArmL, [-2.65, 0, 0.6 + bob * 0.05], k);
          p.uArmR = L(p.uArmR, [-2.65, 0, -0.6 - bob * 0.05], k);
          p.fArmL = L(p.fArmL, [-0.55, 0, 0], k);
          p.fArmR = L(p.fArmR, [-0.55, 0, 0], k);
          p.legL = [0.08, 0, 0.16, 0.3];
          p.legR = [-0.08, 0, -0.16, 0.3];
        } else {
          // fist raised high, little bounce on the toes
          p.hipsY = -0.03 + Math.max(0, bob) * 0.03;
          p.spine[0] = -0.08 * k;
          p.uArmR = L(p.uArmR, [-2.9, 0, 0.25], k);
          p.fArmR = L(p.fArmR, [-0.35, 0, 0], k);
          p.uArmL = L(p.uArmL, [-0.3, 0, -0.5], k);
          p.fArmL = L(p.fArmL, [-1.9, 0, 0], k);
          p.legL = [0.12, Math.max(0, bob) * 0.03, 0.08, 0.3];
          p.legR = [-0.1, 0, -0.1, 0.3];
        }
        break;
      }

      case 'intro':
        this._introPose(p, f, t, L);
        break;

      case 'entrance':
        this._entrancePose(p, f, L);
        break;

      case 'champion':
        this._championPose(p, f, t, L);
        break;

      case 'defeat': {
        // lost on time: hands on knees, catching their breath
        const k = Math.min(1, t / 25);
        const heave = Math.sin(g * 0.16) * 0.04;
        p.hips[1] = RC.M.lerp(p.hips[1], -0.2, k);
        p.spine[1] = 0; p.chest[1] = 0; p.head[1] = 0;
        p.hipsY = RC.M.lerp(p.hipsY, -0.22, k);
        p.spine[0] = RC.M.lerp(p.spine[0], 0.55 + heave, k);
        p.chest[0] = RC.M.lerp(p.chest[0], 0.3 + heave, k);
        p.head = [0.15 * k, 0, 0];
        p.uArmL = L(p.uArmL, [-0.55, 0, 0.05], k);
        p.uArmR = L(p.uArmR, [-0.55, 0, -0.05], k);
        p.fArmL = L(p.fArmL, [-0.35, 0, 0], k);
        p.fArmR = L(p.fArmR, [-0.35, 0, 0], k);
        p.legL = [0.12, 0, 0.12, 0.3];
        p.legR = [-0.12, 0, -0.12, 0.3];
        break;
      }

      case 'throwBreak': {
        const a = 1 - t / 20;
        p.spine[0] -= 0.25 * a;
        p.uArmL = [-1.0, 0, -0.9 * a - 0.2];
        p.uArmR = [-1.0, 0, 0.9 * a + 0.2];
        break;
      }

      case 'juggle': {
        // launched: curled up and tumbling, torso stays over the root so follow-ups can reach it
        const k = Math.min(1, t / 6);
        const flail = Math.sin(g * 0.35) * 0.15;
        p.hips = [-0.55 * k, -0.15, 0];
        // the body rides at the launch height (root), not a full leg-length above it
        p.hipsY = -0.72 * k;
        p.spine = [0.35 * k, 0, 0];
        p.chest = [0.15, 0, 0];
        p.head = [0.4 * k, 0, 0];
        p.uArmL = [-2.0 + flail, 0, -0.7];
        p.fArmL = [-0.7, 0, 0];
        p.uArmR = [-1.8 - flail, 0, 0.7];
        p.fArmR = [-0.7, 0, 0];
        p.ovL = [-1.0, 0, 0.15, 1.3, 0.9 * k];
        p.ovR = [-0.6, 0, -0.15, 1.0, 0.9 * k];
        break;
      }

      case 'knockdown': {
        const k = Math.min(1, t / 12);
        p.hips = [-1.25 * k, -0.2, 0];
        p.hipsY = 0;
        p.spine = [-0.15, 0, 0];
        p.head = [0.35, 0, 0];
        p.uArmL = [-2.2, 0, 0.9];     // arms fly up and out, clear of the head and chest
        p.fArmL = [-0.6, 0, 0];
        p.uArmR = [-2.0, 0, -0.9];
        p.fArmR = [-0.6, 0, 0];
        p.ovL = [-0.7, 0, 0.15, 0.9, 0.9 * k];
        p.ovR = [-0.3, 0, -0.15, 0.5, 0.9 * k];
        break;
      }

      case 'down':
      case 'koDown':
        this._lying(p);
        if (f.state === 'down') p.head[0] += Math.sin(g * 0.08) * 0.03;
        break;

      case 'getup': {
        const k = t / C.GETUP_FRAMES;
        if (k < 0.5) {
          // sit up, plant the feet
          p.hips = [-0.7, -0.2, 0];
          p.hipsY = -0.6;
          p.spine[0] += 0.5;
          p.uArmL = [0.4, 0, -0.5];
          p.uArmR = [0.4, 0, 0.5];
          p.legL = [0.3, 0, 0.12, 0.3];
          p.legR = [0.15, 0, -0.12, 0.3];
        } else {
          this._crouchBase(p);
          p.hipsY = -0.25;
        }
        break;
      }
    }

    // ponytail sways a little (purely cosmetic)
    if (this.model.ponytail) {
      this.model.ponytail.rotation.x = 0.45 + Math.sin(g * 0.15) * 0.08 + (f.state === 'run' ? 0.5 : 0) - Math.min(0.4, f.vel.y * 3);
    }
    return p;
  }

  _airPose(p, f, t) {
    const rising = f.vel.y > 0;
    const tuck = rising ? Math.min(1, t / 8) : Math.max(0.15, 1 - (t - 12) / 18);
    p.hips = [0, -0.3, 0];
    p.hipsY = 0.0;
    p.spine[0] += 0.1 * tuck;
    p.uArmL = [-1.6, 0, -0.45];
    p.fArmL = [-1.2, 0, 0];
    p.uArmR = [-1.1, 0, 0.5];
    p.fArmR = [-1.9, 0, 0];
    p.legL = [0.22, 0.38 * tuck, 0.06, 0.2];
    p.legR = [0.0, 0.2 * tuck + 0.05, -0.06, 0.2];
  }

  /* ---------------- entrance cutscene ---------------- */

  /** Walk in from behind the mark, hit a signature pose, then settle into the fight
   * stance while the other fighter has their moment. Driven by f.entranceT (frames
   * into this fighter's shot; negative while still waiting to come in). */
  _entrancePose(p, f, L) {
    const E = RC.Entrance, t = f.entranceT == null ? E.SHOT : f.entranceT;
    const M = RC.M;
    const stance = {};
    for (const j in p) stance[j] = Array.isArray(p[j]) ? p[j].slice() : p[j];
    const id = f.character.id;
    const male = f.character.build.gender === 'm';
    const kind = RC.AnimationController.POSE_KINDS.includes(id) ? id : male ? 'goran' : 'aria';
    const set = (j, v, k = 1) => { p[j] = k >= 1 ? v.slice() : L(p[j], v, k); };
    const r = (u, a, b) => M.smooth(M.clamp((u - a) / (b - a), 0, 1));

    // relaxed, upright: arms hanging, square to the opponent
    p.hips = [0, 0, 0]; p.hipsY = -0.01;
    p.spine = [0.02, 0, 0]; p.chest = [-0.02, 0, 0]; p.neck = [0, 0, 0]; p.head = [0, 0, 0];
    p.uArmL = [0.05, 0, -0.2]; p.fArmL = [-0.3, 0, 0]; p.handL = [0, 0, 0];
    p.uArmR = [0.05, 0, 0.2]; p.fArmR = [-0.3, 0, 0]; p.handR = [0, 0, 0];
    p.legL = [0.03, 0, 0.11, 0.1]; p.legR = [-0.03, 0, -0.11, 0.1];
    p.ovL = [0, 0, 0, 0, 0]; p.ovR = [0, 0, 0, 0, 0];
    const g = this.time;
    p.chest[0] += Math.sin(g * 0.08) * 0.015;   // breathing

    if (t >= 0 && t < E.WALK) {
      // ---- the walk in: stride distance matches ground covered, so the feet don't skate ----
      const k = t / E.WALK;
      const ph = E.BACK * E.ease(k) * Math.PI * 2;      // one full stride cycle per metre
      const amp = 0.25 * (1 - r(k, 0.82, 1));
      const s = Math.sin(ph), cA = Math.cos(ph);
      p.legL[0] += s * amp; p.legL[1] = Math.max(0, cA) * 0.08 * amp / 0.25;
      p.legR[0] -= s * amp; p.legR[1] = Math.max(0, -cA) * 0.08 * amp / 0.25;
      p.hips[1] = s * 0.1 * amp / 0.25;
      p.hipsY += Math.abs(s) * 0.018 - 0.01;
      p.uArmL[0] -= s * 1.3 * amp; p.uArmR[0] += s * 1.3 * amp;
      p.head = [-0.05, 0, 0];
      if (kind === 'goran') {           // heavy stomp, shoulders rolling side to side
        p.legL[2] += 0.06; p.legR[2] -= 0.06;
        p.chest[2] = s * 0.09; p.spine[0] += 0.08; p.head = [0.12, 0, 0];
        p.uArmL[2] -= 0.18; p.uArmR[2] += 0.18; p.fArmL[0] = p.fArmR[0] = -0.55;
      } else if (kind === 'onyx') {     // the prowl: hunched low, claws hanging forward, head low and level, eyes on the lens
        p.hipsY -= 0.07; p.spine[0] += 0.3; p.chest[0] += 0.12; p.chest[1] = s * 0.1;
        p.head = [-0.38, s * 0.06, 0];
        p.uArmL = [-0.55 - s * 0.35 * amp, 0, -0.22]; p.uArmR = [-0.55 + s * 0.35 * amp, 0, 0.22];
        p.fArmL[0] = p.fArmR[0] = -0.75; p.handL = [-0.5, 0, 0]; p.handR = [-0.5, 0, 0];
        p.legL[2] += 0.05; p.legR[2] -= 0.05;
        f.model.eyeGlow = 0.25;
      } else if (kind === 'adam') {     // swagger: lats spread, chest out, chin up
        p.chest[0] -= 0.1; p.chest[1] = s * 0.12; p.head = [-0.15, 0, 0];
        p.uArmL[2] -= 0.38; p.uArmR[2] += 0.38; p.fArmL[0] = p.fArmR[0] = -0.4;
      } else {                          // light on her feet, taped fists up by the chest
        p.hipsY += Math.abs(s) * 0.02;
        p.uArmL = [-0.55 - s * 0.25 * amp, 0, -0.15]; p.fArmL = [-1.9, 0, 0];
        p.uArmR = [-0.55 + s * 0.25 * amp, 0, 0.15]; p.fArmR = [-1.9, 0, 0];
        p.head = [0.05, 0, 0];
      }
    } else if (t >= E.WALK) {
      const u = t - E.WALK;
      if (kind === 'aria') this._entranceAria(p, u, set, r, g);
      else if (kind === 'goran') this._entranceGoran(p, u, set, r, g);
      else if (kind === 'onyx') this._entranceOnyx(p, u, set, r, g, f);
      else this._entranceAdam(p, u, set, r, g);
    }

    // after their own shot, ease into the fighting stance (ready while the other one poses)
    const w = M.smooth(M.clamp((t - (E.SHOT - 18)) / 30, 0, 1));
    if (w > 0) for (const j in p) p[j] = Array.isArray(p[j]) ? L(p[j], stance[j], w) : M.lerp(p[j], stance[j], w);
  }

  /** Aria: springs on her toes, a head-high kick straight up, lands in a deep stance and waves the opponent in. */
  _entranceAria(p, u, set, r, g) {
    const bounce = Math.max(0, Math.sin(u * 0.4)) * (1 - r(u, 12, 18));
    p.hipsY = -0.03 + bounce * 0.035;
    set('uArmL', [-1.2, 0, -0.25]); set('fArmL', [-1.75, 0, 0]);
    set('uArmR', [-0.9, 0, 0.3]); set('fArmR', [-2.1, 0, 0]);
    p.hips[1] = -0.3;
    p.chest[2] = (u < 16 ? Math.sin(u * 0.4) : 0) * 0.1;
    p.legL = [0.08, 0, 0.07, 0.35]; p.legR = [-0.1, 0, -0.08, 0.35];
    // the kick: chamber, snap up past head height, hold a beat, re-chamber, set down
    const lift = r(u, 14, 20) * 1.0 + r(u, 20, 27) * 1.15;
    const down = 1 - r(u, 38, 48);
    const thigh = -lift * down;
    const shin = 0.15 + 1.5 * (1 - r(u, 19, 27)) * r(u, 14, 18) + 1.4 * r(u, 36, 41) * down;
    const wgt = r(u, 13, 17) * (1 - r(u, 44, 50));
    if (wgt > 0) {
      p.ovR = [thigh, 0, 0.12 * lift, shin, wgt];
      const up = r(u, 20, 27) * down;
      p.chest[0] = -0.22 * up; p.spine[0] = -0.1 * up;
      p.hips[1] = -0.3 - 0.25 * up;
      set('uArmR', [0.35, 0, 0.45], up);         // rear arm swings back for balance
      set('fArmR', [-0.6, 0, 0], up);
      p.legL = [0.0, 0, 0.04, 0.4];
      p.head = [0.05 * up, 0, 0];
    }
    // deep stance, beckoning hand: 'come on'
    const c = r(u, 46, 58);
    if (c > 0) {
      p.hipsY = -0.03 + (-0.1 + 0.03) * c;
      set('legL', [0.34, 0, 0.09, 0.45], c); set('legR', [-0.3, 0, -0.11, 0.55], c);
      p.hips[1] = -0.3 - 0.35 * c;
      const wave = u > 60 ? Math.max(0, Math.sin((u - 60) * 0.42)) * (1 - r(u, 96, 104)) : 0;
      set('uArmL', [-1.35, 0, -0.05], c); set('fArmL', [-0.35 - 0.95 * wave, 0, 0], c);
      set('handL', [-0.6 * wave, 0, 0], c);
      set('uArmR', [-0.85, 0, 0.32], c); set('fArmR', [-2.2, 0, 0], c);
      set('head', [0.1, 0.22, 0.12], c);
      p.chest[0] = 0.04 * c;
    }
  }

  /** Goran: rolls his neck, winds up and snaps both arms into a flex, then a trembling crab-pose flex. */
  _entranceGoran(p, u, set, r, g) {
    p.hipsY = -0.07;
    p.legL = [0.12, 0, 0.2, 0.35]; p.legR = [-0.12, 0, -0.2, 0.35];
    const roll = 1 - r(u, 22, 30);
    p.head = [Math.cos(u * 0.26) * 0.18 * roll, 0, Math.sin(u * 0.26) * 0.38 * roll];
    p.neck = [0, 0, Math.sin(u * 0.26) * 0.15 * roll];
    p.chest[1] = Math.sin(u * 0.13) * 0.08 * roll;
    set('uArmL', [0.0, 0, -0.38]); set('uArmR', [0.0, 0, 0.38]);
    set('fArmL', [-0.5, 0, 0]); set('fArmR', [-0.5, 0, 0]);
    // wind up wide... and snap both arms up into a flex beside the head
    const wind = r(u, 28, 35) * (1 - r(u, 35, 40));
    const slam = r(u, 35, 40);
    set('uArmL', [-1.15, 0, -1.0], wind); set('uArmR', [-1.15, 0, 1.0], wind);
    set('uArmL', [-1.45, 0, 0.42], slam); set('uArmR', [-1.45, 0, -0.42], slam);
    set('fArmL', [-1.6, 0, 0], slam); set('fArmR', [-1.6, 0, 0], slam);
    p.chest[0] = -0.12 * wind - 0.1 * slam;
    p.head[0] -= 0.2 * slam * (1 - r(u, 50, 60));
    // the crab: weight down, everything clenched, glaring up from under the brow
    const c = r(u, 50, 62);
    if (c > 0) {
      const shake = Math.sin(g * 2.3) * 0.012 * c;
      p.hipsY = -0.07 - 0.08 * c;
      set('legL', [0.14, 0, 0.26, 0.4], c); set('legR', [-0.14, 0, -0.26, 0.4], c);
      p.spine[0] = 0.02 + 0.3 * c; p.chest[0] = 0.18 * c + shake;
      set('uArmL', [-0.55, 0, 0.55], c); set('uArmR', [-0.55, 0, -0.55], c);
      set('fArmL', [-1.95, 0, 0], c); set('fArmR', [-1.95, 0, 0], c);
      set('head', [-0.42, 0, 0], c);
      p.neck = [0.1 * c, 0, 0];
    }
  }

  /** Adam: points to the sky, throws his arms wide in a roar, then drops into a wrestler's crouch. */
  _entranceAdam(p, u, set, r, g) {
    const a = r(u, 4, 16) * (1 - r(u, 38, 44));
    set('uArmR', [-2.95, 0, 0.12], a); set('fArmR', [-0.12, 0, 0], a);
    set('uArmL', [-0.1, 0, -0.65], a); set('fArmL', [-1.5, 0, 0], a);   // other hand on the hip
    p.head = [-0.22 * a, 0, 0]; p.chest[0] = -0.1 * a;
    p.legL = [0.06, 0, 0.14, 0.15]; p.legR = [-0.06, 0, -0.14, 0.15];
    // arms flung wide, chest up: the roar
    const b = r(u, 40, 46) * (1 - r(u, 72, 82));
    if (b > 0) {
      set('uArmL', [-0.3, 0, -1.35], b); set('uArmR', [-0.3, 0, 1.35], b);
      set('fArmL', [-0.45, 0, 0], b); set('fArmR', [-0.45, 0, 0], b);
      p.chest[0] = -0.28 * b + Math.sin(g * 1.7) * 0.01 * b; p.spine[0] = -0.08 * b;
      set('head', [-0.12, 0, 0], b);
      p.hipsY = -0.01 - 0.06 * b;
      set('legL', [0.08, 0, 0.22, 0.25], b); set('legR', [-0.08, 0, -0.22, 0.25], b);
    }
    // the lock-up crouch: hands open and forward, ready to grab
    const c = r(u, 74, 86);
    if (c > 0) {
      p.hipsY = -0.07 - 0.1 * c;
      p.hips[1] = -0.2 * c;
      p.spine[0] = 0.32 * c; p.chest[0] = 0.12 * c;
      set('uArmL', [-1.1, 0, -0.32], c); set('uArmR', [-1.1, 0, 0.32], c);
      set('fArmL', [-0.85, 0, 0], c); set('fArmR', [-0.85, 0, 0], c);
      set('head', [-0.38, 0, 0], c);
      set('legL', [0.22, 0, 0.2, 0.35], c); set('legR', [-0.2, 0, -0.2, 0.35], c);
    }
  }

  /** Onyx Fang: sinks into a panther crouch, coils, then rears up with both claws raised and roars,
   * jaw open and eyes flaring; finally sinks into a stalking crouch, head cocked like a big cat. */
  _entranceOnyx(p, u, set, r, g, f) {
    p.legL = [0.1, 0, 0.18, 0.3]; p.legR = [-0.12, 0, -0.18, 0.3];
    // 1) the crouch: low, spine bent, claws hanging near the floor, head up to stare down the lens
    const low = r(u, 0, 12);
    p.hipsY = -0.02 - 0.2 * low;
    p.spine[0] = 0.02 + 0.42 * low; p.chest[0] = 0.18 * low;
    set('head', [-0.55, Math.sin(g * 0.05) * 0.08, 0], low);
    set('uArmL', [-0.75, 0, -0.18], low); set('uArmR', [-0.75, 0, 0.18], low);
    set('fArmL', [-0.45, 0, 0], low); set('fArmR', [-0.45, 0, 0], low);
    set('handL', [-0.6, 0, 0], low); set('handR', [-0.6, 0, 0], low);
    set('legL', [0.2, 0, 0.22, 0.35], low); set('legR', [-0.16, 0, -0.2, 0.35], low);
    // 2) coil: sinks lower, arms sweep back
    const coil = r(u, 18, 28) * (1 - r(u, 29, 34));
    p.hipsY -= 0.06 * coil; p.spine[0] += 0.08 * coil;
    set('uArmL', [0.45, 0, -0.35], coil); set('uArmR', [0.45, 0, 0.35], coil);
    set('fArmL', [-0.2, 0, 0], coil); set('fArmR', [-0.2, 0, 0], coil);
    // 3) the rear-up roar (the beat): tall, chest thrown back, claws raised wide, jaw open, eyes blazing
    const roar = r(u, 29, 35) * (1 - r(u, 62, 72));
    if (roar > 0) {
      const tremble = Math.sin(g * 2.1) * 0.012 * roar;
      p.hipsY = RC.M.lerp(p.hipsY, 0.0, roar);
      p.spine[0] = RC.M.lerp(p.spine[0], -0.06, roar); p.chest[0] = RC.M.lerp(p.chest[0], -0.22 + tremble, roar);
      set('uArmL', [-1.9, 0, 0.9], roar); set('uArmR', [-1.9, 0, -0.9], roar);      // claws up and wide, elbows bent
      set('fArmL', [-1.1, 0, 0], roar); set('fArmR', [-1.1, 0, 0], roar);
      set('handL', [-0.8, 0, 0], roar); set('handR', [-0.8, 0, 0], roar);
      set('head', [-0.05, 0, 0], roar);                                           // level, so the open jaw faces the lens
      set('legL', [0.12, 0, 0.24, 0.3], roar); set('legR', [-0.12, 0, -0.24, 0.3], roar);
    }
    // 4) the stalk: drops low and wide, lead claw reaching out, head cocked, waiting
    const st = r(u, 66, 80);
    if (st > 0) {
      p.hipsY = RC.M.lerp(p.hipsY, -0.3, st);
      p.spine[0] = RC.M.lerp(p.spine[0], 0.5, st); p.chest[0] = RC.M.lerp(p.chest[0], 0.1, st);
      p.hips[1] = -0.25 * st;
      set('uArmL', [-1.0, 0, 0.35], st); set('fArmL', [-0.5, 0, 0], st); set('handL', [-0.7, 0, 0], st);
      set('uArmR', [-0.55, 0, -0.45], st); set('fArmR', [-1.1, 0, 0], st); set('handR', [-0.7, 0, 0], st);
      set('head', [-0.5, 0.12, 0.3 + Math.sin(g * 0.06) * 0.04], st);
      set('legL', [0.3, 0, 0.2, 0.4], st); set('legR', [-0.26, 0, -0.2, 0.45], st);
    }
    if (f.model) {
      f.model.jawOpen = roar;
      f.model.eyeGlow = 0.3 + 0.7 * roar;
    }
  }

  /* ---------------- match winner's cutscene ---------------- */

  /** Catches their breath over the beaten opponent, turns to the crowd, then a
   * character-specific celebration (timed against RC.Victory). */
  _championPose(p, f, t, L) {
    const M = RC.M, g = this.time;
    const id = f.character.id;
    const kind = RC.AnimationController.POSE_KINDS.includes(id) ? id : f.character.build.gender === 'm' ? 'goran' : 'aria';
    const set = (j, v, k = 1) => { p[j] = k >= 1 ? v.slice() : L(p[j], v, k); };
    const r = (a, b) => M.smooth(M.clamp((t - a) / (b - a), 0, 1));

    // 1) standing over the opponent: upright, chest heaving, arms loose
    const heave = Math.sin(g * 0.14);
    const up = r(0, 20);
    set('hips', [0, 0, 0], up); p.hipsY = M.lerp(p.hipsY, -0.03 + heave * 0.008, up);
    set('spine', [0.08 + heave * 0.03, 0, 0], up); set('chest', [0.04 + heave * 0.04, 0, 0], up);
    set('head', [0.12, 0, 0], up); set('neck', [0.05, 0, 0], up);
    set('uArmL', [0.05, 0, -0.25], up); set('fArmL', [-0.45, 0, 0], up);
    set('uArmR', [0.05, 0, 0.25], up); set('fArmR', [-0.45, 0, 0], up);
    set('legL', [0.06, 0, 0.13, 0.15], up); set('legR', [-0.06, 0, -0.13, 0.15], up);
    // 2) the turn to the crowd: a little walk-around step while the body rotates
    const turn = r(70, 100) * (1 - r(100, 112));
    p.legL[1] = Math.max(0, Math.sin(t * 0.5)) * 0.05 * turn;
    p.legR[1] = Math.max(0, -Math.sin(t * 0.5)) * 0.05 * turn;
    p.head[0] = M.lerp(p.head[0], -0.05, r(70, 90));

    if (kind === 'aria') {
      // fist punched to the sky with a hop on the beat, then points right down the lens, then a V on her toes
      const pump = r(110, 128) * (1 - r(178, 190));
      const hop = Math.max(0, Math.sin(M.clamp((t - 122) / 14, 0, 1) * Math.PI));
      set('uArmR', [-2.9, 0, 0.25], pump); set('fArmR', [-0.3, 0, 0], pump);
      set('uArmL', [-0.15, 0, -0.55], pump); set('fArmL', [-1.6, 0, 0], pump);   // other hand on the hip
      p.hipsY += hop * 0.08; p.chest[0] -= 0.12 * pump;
      set('head', [-0.25, 0, 0], pump);
      const point = r(180, 192) * (1 - r(232, 244));
      set('uArmR', [-1.5, 0, 0.08], point); set('fArmR', [-0.08, 0, 0], point);
      set('head', [0.02, 0.15, 0.14], point);
      const v = r(236, 250);
      const bounce = Math.max(0, Math.sin(g * 0.2)) * v;
      set('uArmL', [-2.75, 0, 0.55], v); set('uArmR', [-2.75, 0, -0.55], v);
      set('fArmL', [-0.35, 0, 0], v); set('fArmR', [-0.35, 0, 0], v);
      set('head', [-0.15, 0, 0], v);
      p.hipsY += bounce * 0.03;
    } else if (kind === 'goran') {
      // pounds his chest, then the crab flex on the beat, then both fists overhead in a roar
      const pound = r(105, 112) * (1 - r(132, 138));
      const side = Math.floor(t / 7) % 2;
      const hit = Math.max(0, Math.sin(t * 0.45)) * pound;
      set('uArmL', [-0.55 - (side ? 0 : 0.2 * hit), 0, side ? 0.2 : 0.55], pound);
      set('uArmR', [-0.55 - (side ? 0.2 * hit : 0), 0, side ? -0.55 : -0.2], pound);
      set('fArmL', [side ? -0.8 : -2.3, 0, 0], pound); set('fArmR', [side ? -2.3 : -0.8, 0, 0], pound);
      p.chest[0] -= 0.12 * pound;
      const crab = r(134, 146) * (1 - r(200, 212));
      const shake = Math.sin(g * 2.3) * 0.012 * crab;
      p.hipsY -= 0.12 * crab;
      set('legL', [0.14, 0, 0.26, 0.4], crab); set('legR', [-0.14, 0, -0.26, 0.4], crab);
      p.spine[0] += 0.26 * crab; p.chest[0] += 0.14 * crab + shake;
      set('uArmL', [-0.55, 0, 0.55], crab); set('uArmR', [-0.55, 0, -0.55], crab);
      set('fArmL', [-1.95, 0, 0], crab); set('fArmR', [-1.95, 0, 0], crab);
      set('head', [-0.42, 0, 0], crab);
      const roar = r(206, 220);
      set('uArmL', [-2.65, 0, 0.6], roar); set('uArmR', [-2.65, 0, -0.6], roar);
      set('fArmL', [-0.55, 0, 0], roar); set('fArmR', [-0.55, 0, 0], roar);
      set('head', [-0.3, 0, 0], roar); p.chest[0] -= 0.16 * roar;
      set('legL', [0.08, 0, 0.18, 0.3], roar); set('legR', [-0.08, 0, -0.18, 0.3], roar);
    } else if (kind === 'onyx') {
      // the fallen champion takes it back: touches the fang of his mask, drops to one knee and drives
      // a fist into the mat on the beat (eyes flare), then rises and roars with both claws up
      const mask = r(104, 118) * (1 - r(124, 130));
      set('uArmR', [-1.35, 0, 0.4], mask); set('fArmR', [-2.2, 0, 0], mask); set('handR', [-0.3, 0, 0], mask);
      set('head', [0.3, 0, 0], mask); p.chest[0] += 0.08 * mask;
      const kneel = r(124, 136) * (1 - r(190, 204));
      if (kneel > 0) {
        p.hipsY -= 0.4 * kneel;
        p.hips[1] = -0.15 * kneel;
        set('legL', [0.32, 0, 0.16, 0.25], kneel);
        p.ovR = [0.35 * kneel, 0, -0.05 * kneel, 1.65 * kneel, kneel];   // right knee down on the mat
        const punch = r(134, 140);
        p.spine[0] += (0.2 + 0.35 * punch) * kneel; p.chest[0] += 0.2 * punch * kneel;
        set('uArmR', [-1.0 + 0.55 * punch, 0, 0.12], kneel); set('fArmR', [-1.9 + 1.75 * punch, 0, 0], kneel);
        set('handR', [0, 0, 0], kneel);
        set('uArmL', [-0.6, 0, -0.3], kneel); set('fArmL', [-1.2, 0, 0], kneel);    // forearm across the raised knee
        set('head', [0.4 - 0.15 * punch, 0, 0], kneel);
      }
      const roar = r(200, 216);
      if (roar > 0) {
        const tremble = Math.sin(g * 2.1) * 0.012 * roar;
        set('uArmL', [-1.9, 0, 0.9], roar); set('uArmR', [-1.9, 0, -0.9], roar);
        set('fArmL', [-1.1, 0, 0], roar); set('fArmR', [-1.1, 0, 0], roar);
        set('handL', [-0.8, 0, 0], roar); set('handR', [-0.8, 0, 0], roar);
        set('head', [-0.05, 0, 0], roar); p.chest[0] -= (0.22 + tremble) * roar; p.spine[0] -= 0.08 * roar;
        set('legL', [0.1, 0, 0.24, 0.3], roar); set('legR', [-0.1, 0, -0.24, 0.3], roar);
      }
      if (f.model) {
        const beat = t >= 138 ? Math.max(0, 1 - (t - 138) / 40) : 0;
        f.model.jawOpen = Math.max(roar, beat * 0.6);
        f.model.eyeGlow = Math.max(0.3 * r(100, 120), beat, roar);
      }
    } else {
      // shows off the invisible title belt round his waist, arms flung wide on the beat, then 'number one' to the sky
      const belt = r(108, 120) * (1 - r(132, 138));
      set('uArmL', [-0.35, 0, -0.35], belt); set('uArmR', [-0.35, 0, 0.35], belt);
      set('fArmL', [-1.7, 0, 0], belt); set('fArmR', [-1.7, 0, 0], belt);
      p.head[0] += 0.25 * belt; p.chest[0] += 0.05 * belt;
      const wide = r(132, 140) * (1 - r(196, 208));
      set('uArmL', [-0.3, 0, -1.35], wide); set('uArmR', [-0.3, 0, 1.35], wide);
      set('fArmL', [-0.45, 0, 0], wide); set('fArmR', [-0.45, 0, 0], wide);
      p.chest[0] -= 0.26 * wide; p.hipsY -= 0.05 * wide;
      set('head', [-0.12, 0, 0], wide);
      set('legL', [0.08, 0, 0.22, 0.25], wide); set('legR', [-0.08, 0, -0.22, 0.25], wide);
      const one = r(200, 214);
      set('uArmR', [-2.95, 0, 0.12], one); set('fArmR', [-0.1, 0, 0], one);
      set('uArmL', [-0.15, 0, -0.6], one); set('fArmL', [-1.55, 0, 0], one);
      set('head', [-0.2, 0, 0], one); p.chest[0] -= 0.1 * one;
    }
  }

  /** Round intro: a short character-specific routine that settles into the stance. */
  _introPose(p, f, t, L) {
    const settle = 1 - RC.M.smooth(RC.M.clamp((t - 85) / 25, 0, 1));   // 1 → 0 back into the stance
    if (settle <= 0) return;
    const S = (target, cur) => L(cur, target, settle);
    p.hips[1] *= 1 - settle * 0.6;
    p.spine[1] *= 1 - settle; p.chest[1] *= 1 - settle;
    if (f.character.build.gender === 'm') {
      // pounds his chest twice, then cracks his neck
      const pound = t < 55 ? Math.max(0, Math.sin(t * 0.21)) : 0;
      const side = Math.floor(t / 15) % 2;
      p.hipsY = RC.M.lerp(p.hipsY, -0.03, settle);
      p.chest[0] = RC.M.lerp(p.chest[0], -0.12 - pound * 0.06, settle);
      const hit = [-0.55, 0, side ? -0.55 : 0.55], rest = [-0.35, 0, side ? 0.4 : -0.4];
      p.uArmL = S(side === 0 ? L(rest, hit, pound) : [-0.3, 0, 0.35], p.uArmL);
      p.uArmR = S(side === 1 ? L(rest, hit, pound) : [-0.3, 0, -0.35], p.uArmR);
      p.fArmL = S([side === 0 ? -2.3 : -0.6, 0, 0], p.fArmL);
      p.fArmR = S([side === 1 ? -2.3 : -0.6, 0, 0], p.fArmR);
      const crack = t >= 55 ? Math.sin(RC.M.clamp((t - 55) / 30, 0, 1) * Math.PI * 2) : 0;
      p.head = S([-0.25, 0, crack * 0.45], p.head);
      p.neck = S([0, 0, crack * 0.25], p.neck);
      p.legL = S([0.1, 0, 0.15, 0.3], p.legL);
      p.legR = S([-0.1, 0, -0.15, 0.3], p.legR);
    } else {
      // springs on her toes, rolls the shoulders, flicks two jabs
      const hop = Math.max(0, Math.sin(t * 0.32));
      p.hipsY = RC.M.lerp(p.hipsY, -0.02 + hop * 0.035, settle);
      const roll = t < 45 ? Math.sin(t * 0.25) : 0;
      p.chest[2] = roll * 0.12 * settle;
      const jab = t >= 48 && t < 80 ? Math.max(0, Math.sin((t - 48) * 0.39)) : 0;
      p.uArmL = S([-0.6 - jab * 0.9, 0, 0.2 + roll * 0.15], p.uArmL);
      p.fArmL = S([-1.6 + jab * 1.4, 0, 0], p.fArmL);
      p.uArmR = S([-0.6, 0, -0.2 - roll * 0.15], p.uArmR);
      p.fArmR = S([-1.9, 0, 0], p.fArmR);
      p.head = S([-0.05, 0.1, roll * 0.1], p.head);
      p.legL = S([0.14, hop * 0.04, 0.08, 0.35], p.legL);
      p.legR = S([-0.12, hop * 0.04, -0.08, 0.35], p.legR);
    }
  }

  _hitPose(p, f, t) {
    if (f.crouchStun) this._crouchBase(p);
    // long stuns (heavy hits) get a bigger reaction and a stumble step
    const hi = f.hitInfo || {};
    // strength: light jabs flick the body, heavy hits and specials rock it, counter hits throw it
    const heavy = hi.counter ? 1.6 : (hi.heavy || (f.stun >= 24 && f.stun < 999)) ? 1.35 : 0.8;
    // fast snap into the reaction (impact frame), then a slower ease back to guard
    const a = heavy * Math.min(1, t / (heavy > 1 ? 3 : 2)) * (1 - RC.M.smooth(Math.min(1, t / Math.max(1, f.stun))));
    // twist away from the side that was struck (alternates in combos when the side is unknown)
    const side = hi.side || (f.hitCount % 2 ? 1 : -1);
    const tw = -side * 0.28 * a;
    p.chest[1] += tw; p.spine[1] += tw * 0.5; p.head[2] += tw * 0.6;
    if (heavy > 1) {
      // heavy hits knock the weight back: rear foot steps back to catch it, hips drop
      p.legL[0] -= 0.12 * a; p.legR[0] -= 0.22 * a;
      p.hipsY -= 0.05 * a;
    }
    if (hi.counter) {
      // counter hit: the whole upper body is spun and the arms fly loose
      p.chest[1] += -side * 0.3 * a; p.head[1] += -side * 0.35 * a;
      p.uArmL[2] -= 0.4 * a; p.uArmR[2] += 0.4 * a;
    }
    if (hi.kick && f.reaction === 'low' && !f.crouchStun) {
      // low kick to the leg: the struck knee buckles and the body tips toward it
      const leg = side > 0 ? p.legL : p.legR;
      leg[1] += 0.07 * a; leg[0] += 0.08 * a;
      p.hipsY -= 0.06 * a;
      p.chest[2] += side * 0.18 * a; p.spine[2] += side * 0.1 * a;
    }
    switch (f.reaction) {
      case 'high':
        p.head[0] -= 0.65 * a;
        p.neck[0] -= 0.3 * a;
        p.spine[0] -= 0.35 * a;
        p.chest[0] -= 0.2 * a;
        p.head[1] += 0.4 * a;
        p.uArmL[0] += 0.7 * a;
        p.uArmR[0] += 0.6 * a;
        break;
      case 'low':
        p.hipsY -= 0.18 * a;
        p.spine[0] += 0.3 * a;
        p.legL[0] -= 0.1 * a;
        p.head[0] += 0.2 * a;
        break;
      case 'parried':
        p.spine[0] -= 0.4 * a;
        p.head[0] -= 0.3 * a;
        p.uArmL = [-2.2 * a - 0.4, 0, -1.0 * a];
        p.uArmR = [-2.0 * a - 0.4, 0, 1.0 * a];
        p.fArmL = [-0.3, 0, 0];
        p.fArmR = [-0.3, 0, 0];
        break;
      default: // mid
        p.spine[0] += 0.5 * a;
        p.chest[0] += 0.3 * a;
        p.head[0] += 0.25 * a;
        p.hipsY -= 0.1 * a;
        p.uArmL = [-0.6, 0, -0.1];
        p.uArmR = [-0.7, 0, 0.1];
        p.fArmL = [-1.9, 0, 0];
        p.fArmR = [-1.9, 0, 0];
    }
  }

  /* Square the body toward the opponent during a strike. The stance is
   * bladed ~40°, so without this, limbs would extend off to the side.
   * Values are absolute yaw for hips / spine / chest, blended in by e. */
  _aim(p, e, hips, spine = 0, chest = 0) {
    p.hips[1] = RC.M.lerp(p.hips[1], hips, e);
    p.spine[1] = RC.M.lerp(p.spine[1], spine, e);
    p.chest[1] = RC.M.lerp(p.chest[1], chest, e);
    p.head[1] = RC.M.lerp(p.head[1], -(hips + spine + chest) * 0.8, e);
    p.neck[1] = RC.M.lerp(p.neck[1], 0, e);
  }

  _attackPose(p, f, L) {
    const m = f.move;
    const e = this._ext(f);
    const w = Math.min(1, e * 1.6);   // leg-override weight rises faster than extension
    switch (m.anim) {
      case 'jab':
        this._aim(p, e, -0.22, 0.05, 0.0);
        p.uArmL = L(p.uArmL, [-1.72, 0, -0.12], e);
        p.fArmL = L(p.fArmL, [-0.05, 0, 0], e);
        p.head[0] += 0.1 * e;
        break;

      case 'crouchJab':
        this._crouchBase(p);
        this._aim(p, e, -0.3, 0.05, 0.0);
        p.uArmL = L(p.uArmL, [-1.55, 0, -0.12], e);
        p.fArmL = L(p.fArmL, [-0.05, 0, 0], e);
        break;

      case 'cross':
      case 'palm':
        this._aim(p, e, 0.2, 0.05, 0.1);
        p.spine[0] += 0.12 * e;
        p.uArmR = L(p.uArmR, [-1.72, 0, 0.12], e);
        p.fArmR = L(p.fArmR, [-0.05, 0, 0], e);
        p.uArmL = L(p.uArmL, [-1.3, 0, -0.2], e);
        p.fArmL = L(p.fArmL, [-2.2, 0, 0], e);
        p.legR[0] -= 0.06 * e;
        p.legR[1] += 0.03 * e;
        if (m.anim === 'palm') { p.handR = [0.9 * e, 0, 0]; p.hipsY -= 0.08 * e; }
        break;

      case 'hook':
        this._aim(p, e, 0.12, 0.05, 0.05);
        p.spine[0] += 0.18 * e;
        p.hipsY -= 0.06 * e;
        p.uArmR = L(p.uArmR, [-1.75, 0, 0.2], e);
        p.fArmR = L(p.fArmR, [-0.45, 0, 0], e);
        p.legL[0] += 0.12 * e;
        break;

      case 'frontKick':
        this._aim(p, e, -0.1, 0.0, -0.1);
        p.spine[0] -= 0.25 * e;
        p.uArmL = [-1.35, 0, -0.25];
        p.uArmR = [-1.0, 0, 0.35];
        p.ovL = [-1.55 * e, 0, -0.1 * e, 1.7 * (1 - e) + 0.05, w];
        p.legR[0] -= 0.05 * e;
        break;

      case 'roundhouse':
        this._aim(p, e, 0.15, 0.05, 0.0);
        p.spine[0] -= 0.4 * e;
        p.spine[2] += 0.25 * e;
        p.head[0] += 0.25 * e;
        p.uArmL = [-1.0, 0, -0.9 * e - 0.3];
        p.uArmR = [-1.2, 0, 0.5];
        p.ovR = [-2.25 * e, 0, 0.15 * e, 1.9 * (1 - e) + 0.08, w];
        p.legL[0] -= 0.05;
        break;

      case 'lowKick':
        this._crouchBase(p);
        this._aim(p, e, -0.1, 0.0, -0.1);
        p.spine[0] -= 0.05 * e;
        p.ovL = [-1.3 * e, 0, -0.1 * e, 1.4 * (1 - e) + 0.05, w];
        break;

      case 'sweep':
        this._crouchBase(p);
        this._aim(p, e, 0.15, 0.0, -0.2);
        p.hipsY = -0.5;
        p.spine[0] += 0.35 * e;
        p.uArmL = [-1.2, 0, -0.75];   // hand planted forward and outside the knee, clear of the thighs
        p.fArmL = [-0.2, 0, 0];
        p.ovR = [-1.42 * e, 0, 0.15 * e, 0.05 + 1.2 * (1 - e), w];
        break;

      case 'jumpKick':
        this._airPose(p, f, 10);
        this._aim(p, e, -0.1, 0.0, -0.1);
        p.spine[0] -= 0.25 * e;
        p.ovL = [-1.55 * e - 0.2, 0, -0.1 * e, 0.1 + 1.4 * (1 - e), Math.max(0.5, w)];
        break;

      case 'grab':
        this._aim(p, e, 0, 0, 0);
        p.spine[0] += 0.15 * e;
        p.uArmL = L(p.uArmL, [-1.5, 0, 0.3], e);
        p.fArmL = L(p.fArmL, [-0.35, 0, 0], e);
        p.uArmR = L(p.uArmR, [-1.5, 0, -0.3], e);
        p.fArmR = L(p.fArmR, [-0.35, 0, 0], e);
        break;

      case 'parryStance':
        p.hipsY -= 0.08 * e;
        p.spine[0] -= 0.15 * e;
        p.uArmL = L(p.uArmL, [-1.45, 0, 0.35], e);
        p.fArmL = L(p.fArmL, [-1.35, 0, 0], e);
        p.uArmR = L(p.uArmR, [-1.45, 0, -0.35], e);
        p.fArmR = L(p.fArmR, [-1.35, 0, 0], e);
        p.handL = [0, 0, 0.5 * e];
        p.handR = [0, 0, -0.5 * e];
        break;

      case 'spinKick':
        p.spine[0] -= 0.3 * e;
        p.uArmL = [-0.8, 0, -1.1 * e - 0.2];
        p.uArmR = [-0.8, 0, 1.1 * e + 0.2];
        p.ovR = [-1.7 * e, 0, 0.3 * e, 1.6 * (1 - e) + 0.05, w];
        p.legL[0] = 0.0;
        break;

      case 'dashPunch':
        // low, long lunging straight punch
        this._aim(p, e, -0.25, 0.05, 0.0);
        p.hipsY -= 0.14 * e;
        p.spine[0] += 0.3 * e;
        p.head[0] -= 0.15 * e;
        p.uArmL = L(p.uArmL, [-1.62, 0, -0.1], e);
        p.fArmL = L(p.fArmL, [-0.05, 0, 0], e);
        p.uArmR = L(p.uArmR, [-0.5, 0, 0.3], e);
        p.legL[0] += 0.28 * e;
        p.legR[0] -= 0.22 * e;
        break;

      case 'risingKick':
        // vertical rising kick that lifts the opponent
        this._aim(p, e, -0.1, 0.0, -0.1);
        p.hipsY += 0.05 * e;
        p.spine[0] -= 0.45 * e;
        p.head[0] += 0.3 * e;
        p.uArmL = [-0.6, 0, -0.9 * e - 0.3];
        p.uArmR = [-0.6, 0, 0.9 * e + 0.3];
        p.ovL = [-1.95 * e, 0, -0.08 * e, 0.9 * (1 - e) + 0.05, w];
        p.legR[0] -= 0.08 * e;
        break;

      case 'slam': {
        // arms raised overhead, then a two-fisted hammer slam into the floor
        const raise = f.moveFrame < m.startup * 0.65 ? Math.min(1, f.moveFrame / (m.startup * 0.5)) : 0;
        const strike = f.moveFrame >= m.startup * 0.65 ? e : 0;
        this._aim(p, Math.max(raise, strike), 0.0, 0.0, 0.0);
        p.uArmL = L(p.uArmL, [-3.0, 0, 0.25], raise);
        p.uArmR = L(p.uArmR, [-3.0, 0, -0.25], raise);
        p.fArmL = L(p.fArmL, [-0.7, 0, 0], raise);
        p.fArmR = L(p.fArmR, [-0.7, 0, 0], raise);
        p.spine[0] -= 0.25 * raise;
        p.hipsY += 0.04 * raise;
        if (strike > 0) {
          // fists driven down into the floor in front of him
          p.uArmL = L(p.uArmL, [-0.75, 0, 0.32], strike);
          p.uArmR = L(p.uArmR, [-0.75, 0, -0.32], strike);
          p.fArmL = L(p.fArmL, [-0.1, 0, 0], strike);
          p.fArmR = L(p.fArmR, [-0.1, 0, 0], strike);
          p.spine[0] += 0.85 * strike;
          p.chest[0] += 0.35 * strike;
          p.head[0] -= 0.4 * strike;
          p.hipsY -= 0.5 * strike;
          p.legL[0] += 0.3 * strike;
          p.legR[0] -= 0.15 * strike;
        }
        break;
      }

      case 'lariat': {
        // charge in with the arm cocked out wide, then whip it across at neck height
        const cock = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, 0.15, 0.05, 0.05);
        p.hipsY -= 0.1 * e;
        p.spine[0] += 0.3 * e + 0.1 * cock;
        p.chest[1] -= 0.35 * cock;
        p.uArmR = L(L(p.uArmR, [-1.1, 0, 1.25], cock), [-1.6, 0, 0.5], e);
        p.fArmR = L(L(p.fArmR, [-0.4, 0, 0], cock), [-0.08, 0, 0], e);
        p.uArmL = L(p.uArmL, [-0.9, 0, -0.45], e);
        p.fArmL = L(p.fArmL, [-1.6, 0, 0], e);
        p.legL[0] += 0.3 * e;
        p.legR[0] -= 0.24 * e;
        p.legR[1] += 0.04 * e;
        break;
      }

      case 'kneeLift':
        // hands pull the opponent down onto a rising knee
        this._aim(p, e, 0.0, 0.0, -0.05);
        p.hipsY += 0.06 * e;
        p.spine[0] -= 0.1 * e;
        p.uArmL = L(p.uArmL, [-1.55, 0, -0.2], e);
        p.uArmR = L(p.uArmR, [-1.55, 0, 0.2], e);
        p.fArmL = L(p.fArmL, [-0.7, 0, 0], e);
        p.fArmR = L(p.fArmR, [-0.7, 0, 0], e);
        p.ovR = [-1.7 * e, 0, 0.05 * e, 1.9 * e + 0.05, w];
        p.legL[0] -= 0.05 * e;
        break;

      case 'uppercut': {
        const wind = f.moveFrame < m.startup ? 1 - e : 0;
        p.hipsY -= 0.3 * wind - 0.05 * e;
        this._aim(p, e, 0.2, 0.05, 0.1);
        p.spine[0] += 0.4 * wind + 0.1 * e;
        // fist drives up into the opponent's chin, finishing forward at head height
        p.uArmR = L([-0.3, 0, 0.3], [-1.5, 0, 0.15], e);
        p.fArmR = L([-1.9, 0, 0], [-1.2, 0, 0], e);
        p.head[0] -= 0.15 * e;
        break;
      }

      /* ---------------- ARIA ---------------- */
      case 'elbow':
        // short left elbow driven straight through the chest
        this._aim(p, e, -0.6, 0.05, -0.1);
        p.spine[0] += 0.22 * e;
        p.hipsY -= 0.05 * e;
        p.uArmL = L(p.uArmL, [-1.75, 0, 0.15], e);
        p.fArmL = L(p.fArmL, [-2.5, 0, 0], e);
        p.uArmR = L(p.uArmR, [-1.1, 0, 0.45], e);
        p.legL[0] += 0.14 * e;
        break;

      case 'switchKick':
        // quick body roundhouse off the rear leg, turning the hips over
        this._aim(p, e, 0.2, 0.08, 0.05);
        p.spine[0] -= 0.3 * e;
        p.spine[2] += 0.22 * e;
        p.head[0] += 0.2 * e;
        p.uArmL = L(p.uArmL, [-1.3, 0, -0.6], e);
        p.uArmR = L(p.uArmR, [-0.6, 0, 0.9], e);
        p.fArmR = L(p.fArmR, [-1.2, 0, 0], e);
        p.ovR = [-1.62 * e, 0, 0.1 * e, 1.8 * (1 - e) + 0.08, w];
        p.legL[0] -= 0.08 * e;
        p.legL[3] += 0.6 * e;                 // pivot on the standing toe
        break;

      case 'backKick':
        // spins round (visualSpin) and pistons the heel out from a chamber
        this._aim(p, e, 0.05, 0, 0);
        p.spine[0] -= 0.55 * e;
        p.spine[2] -= 0.2 * e;
        p.head[0] += 0.4 * e;
        p.uArmL = [-0.9, 0, -0.8];
        p.uArmR = [-0.9, 0, 0.8];
        p.fArmL = [-1.8, 0, 0];
        p.fArmR = [-1.8, 0, 0];
        p.ovR = [-1.52 * e, 0, -0.1 * e, 2.0 * (1 - e) + 0.02, w];
        p.hipsY -= 0.05 * e;
        break;

      case 'axeKick': {
        // straight leg swings up past the head, then the heel chops down
        const tUp = m.startup * 0.8;
        const up = Math.min(1, f.moveFrame / Math.max(1, tUp));
        const down = f.moveFrame >= tUp ? Math.min(1, (f.moveFrame - tUp) / (m.startup - tUp + 2)) : 0;
        const k = f.moveFrame < m.startup + m.active ? 1 : e;
        this._aim(p, k, 0.1, 0, 0);
        p.spine[0] -= (0.45 * up - 0.55 * down) * k;
        p.head[0] += (0.3 * up - 0.2 * down) * k;
        p.uArmL = L(p.uArmL, [-0.7, 0, -1.0], k);
        p.uArmR = L(p.uArmR, [-0.7, 0, 1.0], k);
        p.ovR = [(-2.75 * up + 1.25 * down) * k, 0, 0.1 * k, 0.05, Math.min(1, k * 1.6)];
        p.hipsY += (0.04 * up - 0.1 * down) * k;
        break;
      }

      case 'flyingKnee': {
        // leaps in with the lead knee up and the rear fist cocked overhead
        const air = Math.sin(Math.min(1, f.moveFrame / (m.startup + m.active)) * Math.PI);
        this._aim(p, e, -0.1, 0, -0.1);
        p.hipsY += 0.3 * air;
        p.spine[0] -= 0.12 * e;
        p.head[0] += 0.1 * e;
        p.uArmL = L(p.uArmL, [-0.4, 0, -0.7], e);
        p.uArmR = L(p.uArmR, [-2.6, 0, 0.3], e);
        p.fArmR = L(p.fArmR, [-1.0, 0, 0], e);
        p.ovL = [-1.85 * e, 0, -0.05 * e, 2.3 * e + 0.05, w];
        p.ovR = [0.35 * e, 0, 0.05 * e, 1.5 * e, w * 0.85];
        break;
      }

      /* ---------------- GORAN ---------------- */
      case 'headbutt': {
        // grabs the collar, rears back, then drives the forehead in
        const pull = f.moveFrame < m.startup ? Math.sin((f.moveFrame / m.startup) * Math.PI) : 0;
        this._aim(p, e, 0, 0, 0);
        p.spine[0] += 0.42 * e - 0.3 * pull;
        p.chest[0] += 0.22 * e - 0.15 * pull;
        p.neck[0] += 0.3 * e - 0.2 * pull;
        p.head[0] += 0.35 * e - 0.3 * pull;
        p.uArmL = L(p.uArmL, [-1.5, 0, 0.35], e);
        p.fArmL = L(p.fArmL, [-1.0, 0, 0], e);
        p.uArmR = L(p.uArmR, [-1.5, 0, -0.35], e);
        p.fArmR = L(p.fArmR, [-1.0, 0, 0], e);
        p.legL[0] += 0.18 * e;
        p.hipsY -= 0.06 * e;
        break;
      }

      case 'bodyBlow':
        // dips under and buries a left hook in the ribs
        this._aim(p, e, -0.3, 0.1, -0.05);
        p.hipsY -= 0.16 * e;
        p.spine[0] += 0.35 * e;
        p.spine[2] -= 0.15 * e;
        p.head[0] -= 0.25 * e;
        p.uArmL = L(p.uArmL, [-1.3, 0, 0.22], e);
        p.fArmL = L(p.fArmL, [-0.8, 0, 0], e);
        p.uArmR = L(p.uArmR, [-1.3, 0, 0.3], e);
        p.legL[0] += 0.22 * e;
        break;

      case 'hammerFist': {
        // right fist raised like a forge hammer, then brought straight down
        const raise = f.moveFrame < m.startup * 0.6 ? Math.min(1, f.moveFrame / (m.startup * 0.45)) : 0;
        const strike = f.moveFrame >= m.startup * 0.6 ? e : 0;
        this._aim(p, Math.max(raise, strike), 0.25, 0.05, 0.1);
        p.uArmR = L(p.uArmR, [-3.0, 0, -0.1], raise);
        p.fArmR = L(p.fArmR, [-1.2, 0, 0], raise);
        p.spine[0] -= 0.2 * raise;
        p.uArmL = L(p.uArmL, [-1.1, 0, -0.5], Math.max(raise, strike));
        if (strike > 0) {
          p.uArmR = L(p.uArmR, [-1.6, 0, 0.1], strike);
          p.fArmR = L(p.fArmR, [-0.3, 0, 0], strike);
          p.spine[0] += 0.35 * strike;
          p.chest[0] += 0.2 * strike;
          p.hipsY -= 0.12 * strike;
          p.legL[0] += 0.15 * strike;
        }
        break;
      }

      case 'shoulderCharge':
        // turns the lead shoulder in and runs through the opponent
        this._aim(p, e, -0.9, -0.2, -0.2);
        p.hipsY -= 0.12 * e;
        p.spine[0] += 0.55 * e;
        p.uArmL = L(p.uArmL, [-0.45, 0, -0.3], e);
        p.fArmL = L(p.fArmL, [-2.2, 0, 0], e);
        p.uArmR = L(p.uArmR, [-0.9, 0, 0.3], e);
        p.fArmR = L(p.fArmR, [-2.2, 0, 0], e);
        p.legL[0] += 0.3 * e;
        p.legR[0] -= 0.3 * e;
        break;

      case 'stomp': {
        // knee lifts high, then the heel stamps down onto the shin
        const lift = f.moveFrame < m.startup ? e : 0;
        const k = f.moveFrame < m.startup ? 0 : e;
        const g2 = Math.max(lift, k);
        this._aim(p, g2, -0.1, 0, -0.05);
        p.ovL = [-1.3 * lift - 0.9 * k, 0, 0, 1.6 * lift + 0.2 * k, Math.min(1, g2 * 1.4)];
        p.spine[0] += 0.22 * k - 0.1 * lift;
        p.hipsY -= 0.16 * k;
        p.uArmL = L(p.uArmL, [-0.9, 0, -0.6], g2);
        p.uArmR = L(p.uArmR, [-1.2, 0, 0.5], g2);
        break;
      }

      /* ---------------- ADAM ---------------- */
      case 'chop': {
        // open right hand cocked out wide, whipped across the chest
        const cock = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, 0.2, 0.08, 0.1);
        p.chest[1] -= 0.4 * cock;
        p.uArmR = L(L(p.uArmR, [-1.4, 0, 1.3], cock), [-1.6, 0, -0.1], e);
        p.fArmR = L(p.fArmR, [-0.15, 0, 0], e);
        p.handR = [0, 0, -0.6 * e];
        p.uArmL = L(p.uArmL, [-1.2, 0, -0.5], e);
        p.fArmL = L(p.fArmL, [-1.6, 0, 0], e);
        p.legR[0] -= 0.05 * e;
        break;
      }

      case 'forearm': {
        // bent right arm swung down across the jaw
        const cock = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, 0.3, 0.1, 0.1);
        p.uArmR = L(L(p.uArmR, [-2.4, 0, 0.8], cock), [-1.65, 0, 0.15], e);
        p.fArmR = L(p.fArmR, [-1.35, 0, 0], e);
        p.spine[0] += 0.3 * e;
        p.hipsY -= 0.08 * e;
        p.legL[0] += 0.2 * e;
        break;
      }

      case 'bigBoot':
        // tall straight-leg kick to the face, leaning back
        this._aim(p, e, 0.1, 0, 0);
        p.spine[0] -= 0.4 * e;
        p.head[0] += 0.3 * e;
        p.uArmL = L(p.uArmL, [-0.6, 0, -0.7], e);
        p.uArmR = L(p.uArmR, [-0.4, 0, 0.6], e);
        p.fArmR = L(p.fArmR, [-0.6, 0, 0], e);
        p.ovR = [-1.95 * e, 0, 0.05 * e, 1.6 * (1 - e) + 0.03, w];
        p.legL[0] -= 0.1 * e;
        break;

      case 'euroUpper': {
        // dips, then the right forearm drives up under the chin
        const wind = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, 0.25, 0.05, 0.1);
        p.hipsY -= 0.18 * wind - 0.04 * e;
        p.spine[0] += 0.35 * wind - 0.1 * e;
        p.uArmR = L([-0.2, 0, 0.4], [-1.45, 0, 0.1], e);
        p.fArmR = L([-0.8, 0, 0], [-0.9, 0, 0], e);
        p.spine[0] += 0.12 * e;
        p.uArmL = L(p.uArmL, [-1.0, 0, -0.5], e);
        p.legR[0] += 0.1 * e;
        break;
      }

      case 'dropKick': {
        // springs up, tips back and drives both feet forward
        const air = Math.sin(Math.min(1, f.moveFrame / (m.startup + m.active)) * Math.PI);
        this._aim(p, e, 0, 0, 0);
        p.hipsY += 0.45 * air;
        p.hips[0] = RC.M.lerp(p.hips[0], -0.9, e);
        p.spine[0] += 0.25 * e;
        p.head[0] += 0.3 * e;
        p.uArmL = L(p.uArmL, [-0.3, 0, -1.2], e);
        p.uArmR = L(p.uArmR, [-0.3, 0, 1.2], e);
        p.fArmL = L(p.fArmL, [-0.4, 0, 0], e);
        p.fArmR = L(p.fArmR, [-0.4, 0, 0], e);
        p.ovL = [-0.72 * e, 0, -0.05 * e, 0.5 * (1 - e) + 0.05, w];
        p.ovR = [-0.72 * e, 0, 0.05 * e, 0.5 * (1 - e) + 0.05, w];
        break;
      }

      /* ---------------- ONYX ---------------- */
      case 'clawRake': {
        // left claw swept wide and raked across at chest height
        const cock = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, -0.45, -0.1, -0.15);
        p.chest[1] += 0.45 * cock;
        p.uArmL = L(L(p.uArmL, [-1.3, 0, -1.2], cock), [-1.62, 0, 0.25], e);
        p.fArmL = L(p.fArmL, [-0.3, 0, 0], e);
        p.handL = [-0.6 * e, 0, 0.3 * e];
        p.spine[0] += 0.25 * e;
        p.hipsY -= 0.12 * e;
        p.legL[0] += 0.2 * e;
        break;
      }

      case 'backfist':
        // spins round (visualSpin) and whips the back of the right fist out
        this._aim(p, e, 0.3, 0.08, 0.1);
        p.uArmR = L(p.uArmR, [-1.62, 0, 0.2], e);
        p.fArmR = L(p.fArmR, [-0.15, 0, 0], e);
        p.uArmL = L(p.uArmL, [-0.9, 0, -0.5], e);
        p.fArmL = L(p.fArmL, [-1.9, 0, 0], e);
        p.spine[2] += 0.15 * e;
        break;

      case 'tailSweep':
        // drops onto the hands and spins a low sweeping leg
        this._crouchBase(p);
        this._aim(p, e, 0.1, 0, 0);
        p.hipsY = -0.58;
        p.spine[0] += 0.55 * e;
        p.uArmL = [-1.6, 0, -0.5];    // hands planted in front of the knees, not between the thighs
        p.fArmL = [-0.1, 0, 0];
        p.uArmR = [-1.6, 0, 0.5];
        p.fArmR = [-0.1, 0, 0];
        p.ovR = [-1.45 * e, 0, 0.12 * e, 0.05 + 1.2 * (1 - e), w];
        break;

      case 'clawSlam': {
        // both claws rise high, then rake down through the guard
        const raise = f.moveFrame < m.startup * 0.65 ? Math.min(1, f.moveFrame / (m.startup * 0.5)) : 0;
        const strike = f.moveFrame >= m.startup * 0.65 ? e : 0;
        this._aim(p, Math.max(raise, strike), 0, 0, 0);
        p.uArmL = L(p.uArmL, [-2.9, 0, -0.45], raise);
        p.uArmR = L(p.uArmR, [-2.9, 0, 0.45], raise);
        p.fArmL = L(p.fArmL, [-0.6, 0, 0], raise);
        p.fArmR = L(p.fArmR, [-0.6, 0, 0], raise);
        p.handL = [0.5 * raise, 0, 0];
        p.handR = [0.5 * raise, 0, 0];
        p.spine[0] -= 0.25 * raise;
        p.head[0] += 0.2 * raise;
        if (strike > 0) {
          p.uArmL = L(p.uArmL, [-1.55, 0, 0.15], strike);
          p.uArmR = L(p.uArmR, [-1.55, 0, -0.15], strike);
          p.fArmL = L(p.fArmL, [-0.3, 0, 0], strike);
          p.fArmR = L(p.fArmR, [-0.3, 0, 0], strike);
          p.handL = [-0.7 * strike, 0, 0];
          p.handR = [-0.7 * strike, 0, 0];
          p.spine[0] += 0.35 * strike;
          p.head[0] -= 0.25 * strike;
          p.hipsY -= 0.12 * strike;
          p.legL[0] += 0.25 * strike;
          p.legR[0] -= 0.12 * strike;
        }
        break;
      }

      case 'pounce': {
        // panther leap: low, long, both claws reaching
        const air = Math.sin(Math.min(1, f.moveFrame / (m.startup + m.active)) * Math.PI);
        this._aim(p, e, 0, 0, 0);
        p.hipsY += 0.25 * air - 0.05 * e;
        p.spine[0] += 0.55 * e;
        p.chest[0] += 0.15 * e;
        p.head[0] -= 0.45 * e;
        p.uArmL = L(p.uArmL, [-1.75, 0, 0.15], e);
        p.uArmR = L(p.uArmR, [-1.75, 0, -0.15], e);
        p.fArmL = L(p.fArmL, [-0.3, 0, 0], e);
        p.fArmR = L(p.fArmR, [-0.3, 0, 0], e);
        p.handL = [-0.7 * e, 0, 0];
        p.handR = [-0.7 * e, 0, 0];
        p.ovL = [-1.2 * air, 0, -0.05 * air, 1.6 * air, w * 0.7 * air];
        p.ovR = [0.4 * air, 0, 0.05 * air, 1.3 * air, w * 0.7 * air];
        break;
      }

      case 'risingClaw': {
        // coils low, then rips the right claw up through the chin
        const wind = f.moveFrame < m.startup ? 1 - e : 0;
        this._aim(p, e, 0.3, 0.05, 0.1);
        p.hipsY -= 0.35 * wind - 0.08 * e;
        p.spine[0] += 0.45 * wind - 0.15 * e;
        p.head[0] -= 0.1 * e;
        p.uArmR = L([-0.3, 0, 0.4], [-2.0, 0, 0.15], e);
        p.fArmR = L([-0.6, 0, 0], [-0.35, 0, 0], e);
        p.handR = [-0.8 * e, 0, 0];
        p.uArmL = L(p.uArmL, [-0.8, 0, -0.6], e);
        break;
      }
    }
    this._anticipate(p, f, e);
  }

  /** Wind-up before a strike snaps out: the striking limb draws back and the
   * body loads, so attacks read as weight transfer instead of a slide
   * between two poses. Only affects startup frames; active poses are exact. */
  _anticipate(p, f, e) {
    const m = f.move;
    if (!m || m.stance || m.level === 'throw' || f.moveFrame >= m.startup) return;
    if (RC.AnimationController.OWN_WINDUP.includes(m.anim)) return;   // these have their own wind-up
    const k = f.moveFrame / Math.max(1, m.startup);
    const wind = Math.sin(Math.min(1, k / 0.6) * Math.PI) * (1 - e);
    if (wind <= 0) return;
    const bone = m.hitbox && m.hitbox[0] ? m.hitbox[0].bone : '';
    if (/hand|fArm|uArm/.test(bone)) {
      const left = bone.endsWith('L');
      const arm = left ? p.uArmL : p.uArmR;
      arm[0] += 0.4 * wind;                    // elbow draws back
      p.chest[1] += (left ? -0.14 : 0.14) * wind;
      p.spine[1] += (left ? -0.08 : 0.08) * wind;
      p.hipsY -= 0.03 * wind;
    } else {
      // kicks: sink the hips and load the body over the standing leg
      p.hipsY -= 0.05 * wind;
      p.spine[0] += 0.1 * wind;
      p.head[0] -= 0.05 * wind;
    }
  }

  /* ---------------- per-frame update ---------------- */
  update(fighter) {
    this.time++;
    const target = this._targetPose(fighter);
    const s = fighter.state;
    let k = 0.25;
    if (s === 'attack' || s === 'cine') k = 0.6;
    else if (['hitstun', 'blockstun', 'wallSplat', 'grabbed', 'grabbing', 'jumpSquat', 'land', 'sidestep', 'backdash', 'dash'].includes(s)) k = 0.45;
    else if (s === 'down' || s === 'koDown') k = 0.22;
    else if (s === 'getup') k = 0.18;
    if (fighter.pair) k = 0.85;            // paired throws are already smooth curves: track them closely so hands stay on the body
    const pose = this.pose;
    // a throw can leave the body rotated a full turn (flips); fold it back so the next pose doesn't unwind it
    if (!fighter.pair) for (let i = 0; i < 3; i++) {
      const d = pose.hips[i] - target.hips[i];
      if (Math.abs(d) > Math.PI) pose.hips[i] -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    }

    pose.hipsY = RC.M.lerp(pose.hipsY, target.hipsY, k);
    for (const j of RC.AnimationController.ROT_JOINTS) {
      for (let i = 0; i < 3; i++) pose[j][i] = RC.M.lerp(pose[j][i], target[j][i], k);
    }
    for (const j of RC.AnimationController.LEGS) {
      for (let i = 0; i < 4; i++) pose[j][i] = RC.M.lerp(pose[j][i], target[j][i], Math.min(1, k * 1.4));
    }
    for (const j of RC.AnimationController.OVR) {
      for (let i = 0; i < 5; i++) pose[j][i] = RC.M.lerp(pose[j][i], target[j][i], Math.min(1, k * 1.3));
    }
    this._apply();
  }

  _apply() {
    const B = this.model.bones, P = this.pose;
    B.hips.position.y = this.model.hipsRestY + P.hipsY;
    for (const j of RC.AnimationController.ROT_JOINTS) B[j].rotation.set(P[j][0], P[j][1], P[j][2]);
    // keep the arms' slight outward rest offset
    B.uArmL.rotation.z += -0.12;
    B.uArmR.rotation.z += 0.12;
    this._solveLeg('L', P.legL, P.ovL);
    this._solveLeg('R', P.legR, P.ovR);
  }

  /* Analytic 2-bone IK in the leg's sagittal plane, then blended toward a
   * direct override (kicks, lying down).
   * leg = [foot forward offset, foot lift above ground, spread, toe yaw]
   * ov  = [thighX, thighY, thighZ, shinX, weight] */
  _solveLeg(side, leg, ov) {
    const B = this.model.bones;
    const thigh = B['thigh' + side], shin = B['shin' + side], foot = B['foot' + side];
    const a = this.thighLen, b = this.shinLen;

    // height of the hip joint above the ground, in root-local units
    const pivotY = B.hips.position.y + thigh.position.y;
    const dy = Math.max(0.05, pivotY - this.ankleH - leg[1]);
    const dz = leg[0];
    let D = Math.hypot(dy, dz);
    D = Math.min(D, a + b - 0.001);

    const knee = Math.PI - Math.acos(RC.M.clamp((a * a + b * b - D * D) / (2 * a * b), -1, 1));
    const phi = Math.atan2(dz, dy);
    const alpha = Math.acos(RC.M.clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1));

    let tx = -(phi + alpha), ty = 0, tz = leg[2], sx = knee;
    const w = ov ? ov[4] : 0;
    if (w > 0.001) {
      tx = RC.M.lerp(tx, ov[0], w);
      ty = RC.M.lerp(ty, ov[1], w);
      tz = RC.M.lerp(tz, ov[2], w);
      sx = RC.M.lerp(sx, ov[3], w);
    }
    thigh.rotation.set(tx, ty, tz);
    shin.rotation.set(sx, 0, 0);
    // keep the sole flat (pointed when kicking), toes turned toward the opponent
    foot.rotation.set(-(tx + sx) * (1 - w) + 0.5 * w, leg[3] * (1 - w), 0);
  }
};

/** Fighters with their own entrance and victory routines (others borrow Goran's or Aria's). */
RC.AnimationController.POSE_KINDS = ['aria', 'goran', 'adam', 'onyx'];
