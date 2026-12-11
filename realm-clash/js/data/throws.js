/* =====================================================================
 * Paired throw choreography. Each throw is one timeline that BOTH
 * fighters follow, keyframed in the attacker's frame of reference:
 *   f = metres along the attacker's original facing, s = metres to the
 *   attacker's left (mirrored for grabs from the other side), u = height.
 *
 *   att:  [frame, f, yaw]            attacker root motion + turn (radians)
 *   vic:  [frame, f, u, s, yaw]      victim root; yaw 0 = facing back at
 *                                    the attacker's original position
 *   attPose / vicPose: [frame, {joints}]  partial poses; a joint keeps its
 *       last keyed value until keyed again. Joints use the same units as
 *       AnimationController (hips pitch < 0 leans back; -1.45 + hipsY
 *       -0.83 is lying on the back).
 *   events: [frame, type, data]      impact / whoosh / land / quake
 *   end:    frame the victim hits the mat (damage applies here)
 *   breakable: the clinch (frames 0..THROW_BREAK_WINDOW) can be broken
 *
 * Everything is sampled with smooth Catmull-Rom curves by GrappleSystem,
 * so motion carries momentum between keys instead of stopping at each.
 * ===================================================================== */
(() => {
  // --- shared building blocks ---
  const STAND = { hips: [0, 0, 0], hipsY: -0.05, legL: [0.12, 0, 0.09, 0.2], legR: [-0.12, 0, -0.09, 0.2], ovL: [0, 0, 0, 0, 0], ovR: [0, 0, 0, 0, 0] };
  // the grabbed fighter's first reaction: jolted, hands up to fight the grip
  const CAUGHT = Object.assign({}, STAND, {
    spine: [0.28, 0, 0], chest: [0.12, 0, 0], neck: [0.1, 0, 0], head: [0.18, 0, 0],
    uArmL: [-1.1, 0, -0.1], fArmL: [-1.3, 0, 0], uArmR: [-1.0, 0, 0.1], fArmR: [-1.4, 0, 0],
  });
  // the grabbing fighter's clinch: squared up, both hands on the opponent
  const CLINCH = {
    hips: [0, 0, 0], hipsY: -0.1, spine: [0.16, 0, 0], chest: [0.08, 0, 0], neck: [0, 0, 0], head: [0.05, 0, 0],
    uArmL: [-1.4, 0, 0.12], fArmL: [-0.8, 0, 0], uArmR: [-1.4, 0, -0.12], fArmR: [-0.8, 0, 0],
    legL: [0.24, 0, 0.1, 0.2], legR: [-0.24, 0, -0.1, 0.2], ovL: [0, 0, 0, 0, 0], ovR: [0, 0, 0, 0, 0],
  };
  const REACH = Object.assign({}, CLINCH, { uArmL: [-1.5, 0, 0.35], fArmL: [-0.3, 0, 0], uArmR: [-1.5, 0, -0.35], fArmR: [-0.3, 0, 0], spine: [0.22, 0, 0] });
  // lying on the back: identical to AnimationController._lying, so the hand-off to 'down' is seamless
  const LYING = {
    hips: [-1.45, -0.1, 0], hipsY: -0.83, spine: [0.05, 0, 0], chest: [0, 0, 0], neck: [0.2, 0, 0], head: [0.25, 0.3, 0],
    uArmL: [-0.2, 0, 1.1], fArmL: [-0.4, 0, 0], uArmR: [-0.1, 0, -1.0], fArmR: [-0.3, 0, 0],
    ovL: [-0.05, 0, 0.12, 0.15, 1], ovR: [-0.25, 0, -0.1, 0.6, 1],
  };
  // airborne victim: legs loose, arms flung out
  const FLUNG = { hipsY: 0, ovL: [-0.35, 0, 0.15, 0.5, 1], ovR: [-0.1, 0, -0.15, 0.3, 1], uArmL: [-2.3, 0, 0.6], fArmL: [-0.3, 0, 0], uArmR: [-2.1, 0, -0.6], fArmR: [-0.4, 0, 0] };
  const RECOVER = Object.assign({}, CLINCH, { hipsY: -0.12, spine: [0.3, 0, 0], uArmL: [-0.9, 0, 0.3], fArmL: [-1.2, 0, 0], uArmR: [-0.9, 0, -0.3], fArmR: [-1.2, 0, 0] });
  const X = (...o) => Object.assign({}, ...o);

  RC.Throws = {
    /* ---------- ARIA's grab: turn in, load the opponent across the back, flip them over ---------- */
    shoulderThrow: {
      name: 'Shoulder Throw', grip: 'arm', breakable: true, end: 52,
      att: [[0, 0, 0], [16, 0.05, 0], [28, 0.3, Math.PI], [52, 0.25, Math.PI], [58, 0.2, Math.PI]],
      vic: [[0, 0.62, 0, 0, 0], [16, 0.6, 0, 0, 0], [28, 0.5, 0.02, 0, 0], [36, 0.25, 0.42, 0, 0], [44, -0.4, 0.38, 0, 0], [52, -0.95, 0, 0, 0]],
      attPose: [
        [0, REACH], [8, CLINCH],
        [16, X(CLINCH, { uArmR: [-1.6, 0, -0.05], fArmR: [-1.2, 0, 0] })],
        // back against the opponent's chest, knees bent, pulling their arm over the shoulder
        [28, X(CLINCH, { hipsY: -0.3, spine: [0.45, 0, 0], chest: [0.1, 0, 0], uArmR: [-2.5, 0, -0.1], fArmR: [-1.9, 0, 0], uArmL: [-2.2, 0, 0.3], fArmL: [-1.6, 0, 0], legL: [0.3, 0, 0.16, 0.2], legR: [-0.3, 0, -0.16, 0.2] })],
        // drive up and pull down through the throw
        [40, X(CLINCH, { hipsY: -0.15, spine: [0.85, 0, 0], chest: [0.3, 0, 0], head: [0.3, 0, 0], uArmR: [-1.4, 0, -0.2], fArmR: [-0.9, 0, 0], uArmL: [-1.2, 0, 0.3], fArmL: [-1.0, 0, 0] })],
        [52, X(CLINCH, { hipsY: -0.3, spine: [0.75, 0, 0], chest: [0.25, 0, 0], head: [0.4, 0, 0], uArmR: [-0.8, 0, -0.2], fArmR: [-0.5, 0, 0], uArmL: [-0.9, 0, 0.3], fArmL: [-0.8, 0, 0] })],
        [58, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        [16, X(CAUGHT, { uArmL: [-1.7, 0, 0.1], fArmL: [-0.2, 0, 0] })],
        [28, X(CAUGHT, { hips: [0.5, 0, 0], spine: [0.3, 0, 0], uArmL: [-2.0, 0, 0.1], fArmL: [-0.2, 0, 0], ovL: [0, 0, 0, 0, 0] })],
        [36, X(FLUNG, { hips: [1.9, 0, 0], spine: [0.1, 0, 0], chest: [0, 0, 0], head: [0.1, 0, 0], uArmL: [-2.2, 0, 0.1], fArmL: [-0.2, 0, 0], ovL: [-0.2, 0, 0.1, 0.2, 1], ovR: [-0.1, 0, -0.1, 0.1, 1] })],
        [44, X(FLUNG, { hips: [3.5, 0, 0], spine: [-0.1, 0, 0], head: [-0.2, 0, 0], ovL: [-0.3, 0, 0.12, 0.4, 1], ovR: [-0.2, 0, -0.12, 0.3, 1] })],
        [52, X(LYING, { hips: [Math.PI * 2 - 1.45, -0.1, 0] })],
      ],
      events: [[28, 'whoosh'], [52, 'land']],
    },

    /* ---------- GORAN's grab: collar tie, two knees, headbutt, shove down ---------- */
    kneeBreaker: {
      name: 'Knee Breaker', grip: 'neck', breakable: true, end: 60,
      att: [[0, 0, 0], [16, 0.05, 0], [40, 0.1, 0], [46, 0.2, 0], [60, 0.3, 0.2]],
      vic: [[0, 0.58, 0, 0, 0], [16, 0.55, 0, 0, 0], [22, 0.55, 0.06, 0, 0], [26, 0.56, 0, 0, 0], [32, 0.55, 0.06, 0, 0], [38, 0.56, 0, 0, 0], [42, 0.6, 0, 0, 0], [46, 0.66, 0, 0, 0], [52, 1.02, 0.1, 0, 0], [60, 1.25, 0, 0, 0]],
      attPose: [
        [0, REACH],
        // both hands behind the opponent's neck
        [10, X(CLINCH, { uArmL: [-1.85, 0, 0.05], fArmL: [-1.35, 0, 0], uArmR: [-1.85, 0, -0.05], fArmR: [-1.35, 0, 0], spine: [0.1, 0, 0] })],
        [18, X(CLINCH, { uArmL: [-1.7, 0, 0.05], fArmL: [-1.45, 0, 0], uArmR: [-1.7, 0, -0.05], fArmR: [-1.45, 0, 0], ovR: [-0.2, 0, 0, 0.6, 1] })],
        [22, X(CLINCH, { uArmL: [-1.55, 0, 0.05], fArmL: [-1.5, 0, 0], uArmR: [-1.55, 0, -0.05], fArmR: [-1.5, 0, 0], spine: [0.3, 0, 0], ovR: [-1.6, 0, 0, 1.7, 1] })],
        [27, X(CLINCH, { uArmL: [-1.7, 0, 0.05], fArmL: [-1.45, 0, 0], uArmR: [-1.7, 0, -0.05], fArmR: [-1.45, 0, 0], ovR: [-0.2, 0, 0, 0.6, 1] })],
        [32, X(CLINCH, { uArmL: [-1.55, 0, 0.05], fArmL: [-1.5, 0, 0], uArmR: [-1.55, 0, -0.05], fArmR: [-1.5, 0, 0], spine: [0.3, 0, 0], ovR: [-1.6, 0, 0, 1.7, 1] })],
        // pull back for the headbutt
        [37, X(CLINCH, { uArmL: [-1.7, 0, 0.05], fArmL: [-1.4, 0, 0], uArmR: [-1.7, 0, -0.05], fArmR: [-1.4, 0, 0], spine: [-0.15, 0, 0], head: [-0.3, 0, 0], ovR: [0, 0, 0, 0, 0] })],
        [41, X(CLINCH, { uArmL: [-1.6, 0, 0.05], fArmL: [-1.4, 0, 0], uArmR: [-1.6, 0, -0.05], fArmR: [-1.4, 0, 0], spine: [0.4, 0, 0], head: [0.45, 0, 0] })],
        // two-handed shove
        [46, X(CLINCH, { spine: [0.35, 0, 0], uArmL: [-1.55, 0, 0.2], fArmL: [-0.1, 0, 0], uArmR: [-1.55, 0, -0.2], fArmR: [-0.1, 0, 0], legL: [0.4, 0, 0.1, 0.2] })],
        [60, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        [12, X(CAUGHT, { spine: [0.45, 0, 0], head: [0.35, 0, 0] })],
        [22, X(CAUGHT, { spine: [0.75, 0, 0], chest: [0.3, 0, 0], head: [0.2, 0, 0], uArmL: [-0.6, 0, -0.1], uArmR: [-0.6, 0, 0.1], fArmL: [-1.8, 0, 0], fArmR: [-1.8, 0, 0], legL: [0.1, 0.05, 0.09, 0.2] })],
        [27, X(CAUGHT, { spine: [0.5, 0, 0], head: [0.3, 0, 0] })],
        [32, X(CAUGHT, { spine: [0.8, 0, 0], chest: [0.3, 0, 0], head: [0.2, 0, 0], uArmL: [-0.6, 0, -0.1], uArmR: [-0.6, 0, 0.1], fArmL: [-1.8, 0, 0], fArmR: [-1.8, 0, 0], legR: [-0.1, 0.05, -0.09, 0.2] })],
        [38, X(CAUGHT, { spine: [0.55, 0, 0], head: [0.35, 0, 0] })],
        // headbutt snaps the head back
        [42, X(CAUGHT, { spine: [-0.2, 0, 0], chest: [-0.2, 0, 0], head: [-0.6, 0, 0], uArmL: [-0.4, 0, -0.5], uArmR: [-0.4, 0, 0.5] })],
        [50, X(FLUNG, { hips: [-0.8, 0, 0], hipsY: -0.2, spine: [-0.1, 0, 0], head: [0.2, 0, 0], ovL: [-0.7, 0, 0.15, 0.6, 1], ovR: [-0.4, 0, -0.15, 0.4, 1] })],
        [60, LYING],
      ],
      events: [[22, 'impact', { sfx: 'heavy', y: 1.0 }], [32, 'impact', { sfx: 'heavy', y: 1.0 }], [41, 'impact', { sfx: 'punch', y: 1.55 }], [46, 'whoosh'], [60, 'land']],
    },

    /* ---------- ADAM's grab: scoop the opponent up crosswise and slam them flat ---------- */
    bodySlam: {
      name: 'Body Slam', grip: 'body', breakable: true, end: 54,
      att: [[0, 0, 0], [16, 0.08, 0], [36, 0.1, 0], [54, 0.2, 0]],
      vic: [[0, 0.6, 0, 0, 0], [16, 0.55, 0, 0, 0], [24, 0.5, 0.04, 0, 0.3], [36, 0.42, 0.55, 0, Math.PI / 2], [44, 0.45, 0.62, 0, Math.PI / 2], [54, 0.75, 0, 0, Math.PI / 2]],
      attPose: [
        [0, REACH],
        // arms around the waist, knees bent
        [12, X(CLINCH, { hipsY: -0.2, spine: [0.35, 0, 0], uArmL: [-1.25, 0, 0.55], fArmL: [-1.5, 0, 0], uArmR: [-1.25, 0, -0.55], fArmR: [-1.5, 0, 0] })],
        [24, X(CLINCH, { hipsY: -0.32, spine: [0.45, 0, 0], uArmL: [-1.2, 0, 0.5], fArmL: [-1.4, 0, 0], uArmR: [-1.2, 0, -0.5], fArmR: [-1.4, 0, 0], legL: [0.3, 0, 0.18, 0.2], legR: [-0.3, 0, -0.18, 0.2] })],
        // up high, the opponent across the chest and shoulders
        [36, X(CLINCH, { hipsY: -0.04, spine: [-0.15, 0, 0], chest: [-0.1, 0, 0], head: [-0.15, 0, 0], uArmL: [-2.2, 0, 0.45], fArmL: [-1.0, 0, 0], uArmR: [-2.2, 0, -0.45], fArmR: [-1.0, 0, 0] })],
        [44, X(CLINCH, { hipsY: -0.02, spine: [-0.2, 0, 0], chest: [-0.1, 0, 0], head: [-0.2, 0, 0], uArmL: [-2.4, 0, 0.45], fArmL: [-0.9, 0, 0], uArmR: [-2.4, 0, -0.45], fArmR: [-0.9, 0, 0] })],
        // slam: drop down with it
        [54, X(CLINCH, { hipsY: -0.42, spine: [0.75, 0, 0], chest: [0.25, 0, 0], head: [0.3, 0, 0], uArmL: [-1.2, 0, 0.4], fArmL: [-0.5, 0, 0], uArmR: [-1.2, 0, -0.4], fArmR: [-0.5, 0, 0], legL: [0.4, 0, 0.2, 0.2], legR: [-0.35, 0, -0.2, 0.2] })],
        [60, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        [16, X(CAUGHT, { spine: [0.2, 0, 0], uArmL: [-0.5, 0, -0.6], uArmR: [-0.5, 0, 0.6] })],
        [26, X(FLUNG, { hips: [-0.5, 0, 0], spine: [0.1, 0, 0], ovL: [-0.5, 0, 0.1, 0.5, 1], ovR: [-0.4, 0, -0.1, 0.5, 1] })],
        [36, X(FLUNG, { hips: [-1.45, 0, 0], spine: [0.05, 0, 0], head: [0.3, 0, 0], ovL: [-0.3, 0, 0.12, 0.6, 1], ovR: [-0.2, 0, -0.12, 0.5, 1] })],
        [44, X(FLUNG, { hips: [-1.5, 0, 0], spine: [0, 0, 0], head: [0.35, 0, 0] })],
        [54, LYING],
      ],
      events: [[26, 'whoosh'], [54, 'land'], [54, 'quake']],
    },

    /* ---------- every fighter's back throw: swing them around in a half circle and let go ---------- */
    spinToss: {
      name: 'Spinning Toss', grip: 'arm', breakable: true, end: 56,
      att: [[0, 0, 0], [16, 0, 0], [22, 0, 0.5], [28, 0, 1.6], [34, 0, 2.5], [40, 0, Math.PI], [56, -0.1, Math.PI + 0.15]],   // turns with the victim's orbit
      // victim orbits the attacker (f/s on a widening circle) facing them, then flies off
      vic: [
        [0, 0.62, 0, 0, 0], [16, 0.62, 0, 0, 0],
        [22, 0.58 * Math.cos(0.5), 0.03, 0.58 * Math.sin(0.5), 0.5],
        [28, 0.6 * Math.cos(1.6), 0.1, 0.6 * Math.sin(1.6), 1.6],
        [34, 0.6 * Math.cos(2.5), 0.14, 0.6 * Math.sin(2.5), 2.5],
        [40, -0.66, 0.18, 0.06, Math.PI],
        [48, -1.55, 0.38, -0.2, Math.PI + 0.2],
        [56, -2.0, 0, -0.35, Math.PI + 0.3],
      ],
      attPose: [
        [0, REACH], [10, CLINCH],
        // lean back against the swing, arms locked out
        [22, X(CLINCH, { hipsY: -0.2, spine: [0.05, 0, 0], uArmL: [-1.45, 0, 0.1], fArmL: [-0.2, 0, 0], uArmR: [-1.45, 0, -0.1], fArmR: [-0.2, 0, 0], legL: [0.3, 0, 0.18, 0.2], legR: [-0.3, 0, -0.18, 0.2] })],
        [34, X(CLINCH, { hipsY: -0.22, spine: [0.0, 0, 0], chest: [0.05, 0, 0], uArmL: [-1.3, 0, 0.1], fArmL: [-0.1, 0, 0], uArmR: [-1.3, 0, -0.1], fArmR: [-0.1, 0, 0], legL: [0.3, 0, 0.18, 0.2], legR: [-0.3, 0, -0.18, 0.2] })],
        // release: arms fling out
        [42, X(CLINCH, { hipsY: -0.15, spine: [0.3, 0, 0], uArmL: [-1.4, 0, 0.9], fArmL: [-0.1, 0, 0], uArmR: [-1.6, 0, -0.5], fArmR: [-0.1, 0, 0] })],
        [56, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        [16, X(CAUGHT, { uArmL: [-1.6, 0, 0.1], fArmL: [-0.2, 0, 0], uArmR: [-1.6, 0, -0.1], fArmR: [-0.2, 0, 0] })],
        // leaning out against the spin, feet coming off the floor
        [28, X(CAUGHT, { hips: [-0.12, 0, 0], spine: [-0.05, 0, 0], uArmL: [-1.3, 0, 0.1], fArmL: [-0.2, 0, 0], uArmR: [-1.3, 0, -0.1], fArmR: [-0.2, 0, 0], ovL: [0.2, 0, 0.3, 0.3, 0.8], ovR: [0.3, 0, -0.2, 0.4, 0.8] })],
        [40, X(FLUNG, { hips: [-0.3, 0, 0.2], spine: [-0.05, 0, 0], head: [0.3, 0, 0], uArmL: [-1.2, 0, 0.1], fArmL: [-0.2, 0, 0], uArmR: [-1.2, 0, -0.1], fArmR: [-0.2, 0, 0], ovL: [0.1, 0, 0.4, 0.4, 1], ovR: [0.3, 0, -0.3, 0.5, 1] })],
        [48, X(FLUNG, { hips: [-1.2, 0, 0.1], head: [0.3, 0, 0] })],
        [56, LYING],
      ],
      events: [[22, 'whoosh'], [40, 'whoosh'], [56, 'land']],
    },

    /* ---------- any grab from behind: waist lock and a bridging back suplex ---------- */
    backSuplex: {
      name: 'Back Suplex', grip: 'body', breakable: false, end: 46,
      att: [[0, 0, 0], [12, 0.05, 0], [46, 0.0, 0], [58, 0.05, 0]],
      vic: [[0, 0.45, 0, 0, Math.PI], [12, 0.42, 0, 0, Math.PI], [24, 0.4, 0.15, 0, Math.PI], [32, 0.1, 0.72, 0, Math.PI], [40, -0.6, 0.55, 0, Math.PI], [46, -0.95, 0.02, 0, Math.PI], [56, -1.05, 0, 0, Math.PI]],
      attPose: [
        [0, REACH],
        // arms locked round the waist
        [10, X(CLINCH, { hipsY: -0.15, spine: [0.25, 0, 0], uArmL: [-1.3, 0, 0.7], fArmL: [-1.6, 0, 0], uArmR: [-1.3, 0, -0.7], fArmR: [-1.6, 0, 0] })],
        [24, X(CLINCH, { hipsY: -0.3, spine: [0.2, 0, 0], uArmL: [-1.3, 0, 0.7], fArmL: [-1.6, 0, 0], uArmR: [-1.3, 0, -0.7], fArmR: [-1.6, 0, 0], legL: [0.3, 0, 0.2, 0.2], legR: [-0.25, 0, -0.2, 0.2] })],
        // arch all the way back into a bridge
        [36, X(CLINCH, { hips: [-0.5, 0, 0], hipsY: -0.2, spine: [-0.7, 0, 0], chest: [-0.45, 0, 0], head: [-0.6, 0, 0], uArmL: [-2.3, 0, 0.6], fArmL: [-1.4, 0, 0], uArmR: [-2.3, 0, -0.6], fArmR: [-1.4, 0, 0], legL: [0.35, 0, 0.22, 0.2], legR: [-0.15, 0, -0.22, 0.2] })],
        [46, X(CLINCH, { hips: [-0.6, 0, 0], hipsY: -0.35, spine: [-0.75, 0, 0], chest: [-0.5, 0, 0], head: [-0.6, 0, 0], uArmL: [-2.7, 0, 0.6], fArmL: [-0.8, 0, 0], uArmR: [-2.7, 0, -0.6], fArmR: [-0.8, 0, 0], legL: [0.4, 0, 0.22, 0.2], legR: [-0.1, 0, -0.22, 0.2] })],
        [58, RECOVER],
      ],
      vicPose: [
        [0, X(CAUGHT, { spine: [-0.1, 0, 0], head: [-0.2, 0, 0], uArmL: [-1.9, 0, -0.5], uArmR: [-1.9, 0, 0.5] })],
        [24, X(FLUNG, { hips: [0, 0, 0], spine: [-0.1, 0, 0], head: [-0.25, 0, 0], ovL: [-0.15, 0, 0.12, 0.3, 1], ovR: [0.1, 0, -0.12, 0.4, 1] })],
        [32, X(FLUNG, { hips: [-1.6, 0, 0], spine: [-0.1, 0, 0], head: [0.2, 0, 0], ovL: [-0.3, 0, 0.12, 0.3, 1], ovR: [-0.1, 0, -0.12, 0.2, 1] })],
        [40, X(FLUNG, { hips: [-2.7, 0, 0], spine: [0.1, 0, 0], head: [0.4, 0, 0], ovL: [-0.2, 0, 0.12, 0.2, 1], ovR: [-0.1, 0, -0.12, 0.1, 1] })],
        // shoulders hit the mat upside down...
        [46, X(FLUNG, { hips: [-3.0, 0, 0], hipsY: -0.2, spine: [0.3, 0, 0], head: [0.5, 0, 0], ovL: [-0.4, 0, 0.12, 0.4, 1], ovR: [-0.3, 0, -0.12, 0.4, 1] })],
        // ...then the legs flop back down
        [56, LYING],
      ],
      events: [[24, 'whoosh'], [46, 'impact', { sfx: 'heavy', y: 0.2 }], [56, 'land']],
    },

    /* ---------- grabbed from the side: hook the leg out and drive them down ---------- */
    legSweep: {
      name: 'Leg Sweep', grip: 'arm', breakable: true, end: 42,
      att: [[0, 0, 0], [16, 0.08, 0], [26, 0.15, 0], [42, 0.2, 0]],
      vic: [[0, 0.55, 0, 0, Math.PI / 2], [16, 0.55, 0, 0, Math.PI / 2], [26, 0.6, 0.06, 0, Math.PI / 2], [32, 0.65, 0.15, 0, Math.PI / 2], [42, 0.7, 0, 0, Math.PI / 2]],
      attPose: [
        [0, REACH], [10, X(CLINCH, { uArmL: [-1.5, 0, 0.0], fArmL: [-1.1, 0, 0], uArmR: [-1.3, 0, -0.25], fArmR: [-1.2, 0, 0] })],
        // reap the near leg
        [22, X(CLINCH, { spine: [0.1, 0, 0], ovR: [-0.9, 0, 0, 0.3, 1], uArmL: [-1.5, 0, 0], fArmL: [-1.1, 0, 0], uArmR: [-1.3, 0, -0.25], fArmR: [-1.2, 0, 0] })],
        [28, X(CLINCH, { spine: [0.35, 0, 0], ovR: [0.45, 0, 0, 0.2, 1], uArmL: [-1.2, 0, 0.1], fArmL: [-0.9, 0, 0], uArmR: [-1.1, 0, -0.25], fArmR: [-1.0, 0, 0] })],
        // follow them down
        [42, X(CLINCH, { hipsY: -0.32, spine: [0.7, 0, 0], head: [0.3, 0, 0], uArmL: [-0.9, 0, 0.2], fArmL: [-0.4, 0, 0], uArmR: [-0.8, 0, -0.25], fArmR: [-0.4, 0, 0], legL: [0.35, 0, 0.18, 0.2], legR: [-0.3, 0, -0.18, 0.2] })],
        [50, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT], [16, X(CAUGHT, { head: [0.05, 0, 0] })],
        [28, X(FLUNG, { hips: [-0.6, 0, 0], spine: [-0.1, 0, 0], ovL: [-0.9, 0, 0.1, 0.2, 1], ovR: [-0.7, 0, -0.1, 0.3, 1] })],
        [34, X(FLUNG, { hips: [-1.1, 0, 0], hipsY: -0.3, ovL: [-0.6, 0, 0.12, 0.3, 1], ovR: [-0.5, 0, -0.1, 0.4, 1] })],
        [42, LYING],
      ],
      events: [[28, 'impact', { sfx: 'kick', y: 0.3 }], [42, 'land']],
    },

    /* ---------- grabbing an opponent mid-attack: catch the arm, wrench it, flip them ---------- */
    armLock: {
      name: 'Counter Throw', grip: 'arm', breakable: false, counter: true, damageScale: 1.25, end: 42,
      att: [[0, 0, 0], [10, 0.05, 0], [22, 0.05, -0.5], [42, 0.1, -0.3]],
      vic: [[0, 0.6, 0, 0, 0], [12, 0.62, 0, 0, 0], [22, 0.66, 0, 0, 0.4], [30, 0.78, 0.48, 0, 0.3], [42, 0.95, 0, 0, 0]],
      attPose: [
        [0, REACH],
        // trap the punching arm against the chest
        [10, X(CLINCH, { uArmL: [-1.55, 0, 0.15], fArmL: [-0.4, 0, 0], uArmR: [-1.1, 0, -0.7], fArmR: [-1.7, 0, 0] })],
        [20, X(CLINCH, { hipsY: -0.18, spine: [0.35, 0, 0], uArmL: [-1.2, 0, 0.3], fArmL: [-0.6, 0, 0], uArmR: [-1.0, 0, -0.5], fArmR: [-1.5, 0, 0] })],
        // drive the arm down; they flip over it
        [32, X(CLINCH, { hipsY: -0.25, spine: [0.65, 0, 0], head: [0.3, 0, 0], uArmL: [-0.8, 0, 0.3], fArmL: [-0.3, 0, 0], uArmR: [-0.8, 0, -0.4], fArmR: [-0.8, 0, 0] })],
        [42, X(CLINCH, { hipsY: -0.3, spine: [0.6, 0, 0], head: [0.35, 0, 0], uArmL: [-0.7, 0, 0.3], fArmL: [-0.3, 0, 0], uArmR: [-0.7, 0, -0.4], fArmR: [-0.6, 0, 0] })],
        [50, RECOVER],
      ],
      vicPose: [
        // caught mid-punch, arm still out
        [0, X(CAUGHT, { uArmR: [-1.55, 0, 0.15], fArmR: [-0.1, 0, 0], spine: [0.15, 0, 0] })],
        [12, X(CAUGHT, { uArmR: [-1.6, 0, 0.2], fArmR: [0, 0, 0], spine: [0.4, 0, 0], head: [0.3, 0, 0] })],
        [22, X(CAUGHT, { hipsY: -0.2, uArmR: [-1.3, 0, 0.3], fArmR: [0, 0, 0], spine: [0.7, 0, 0], chest: [0.2, 0, 0], head: [0.1, 0, 0] })],
        [30, X(FLUNG, { hips: [2.6, 0, 0], spine: [0.2, 0, 0], uArmR: [-1.4, 0, 0.3], fArmR: [0, 0, 0], ovL: [-0.4, 0, 0.12, 0.5, 1], ovR: [-0.3, 0, -0.12, 0.4, 1] })],
        [42, X(LYING, { hips: [Math.PI * 2 - 1.45, -0.1, 0] })],
      ],
      events: [[20, 'impact', { sfx: 'heavy', y: 1.3 }], [24, 'whoosh'], [42, 'land']],
    },

    /* ---------- GORAN's command grab (Iron Embrace): crushing bear hug, then belly-to-belly over the head ---------- */
    bearHugSuplex: {
      name: 'Iron Embrace', grip: 'body', breakable: false, end: 54, quake: true,
      att: [[0, 0, 0], [34, 0.05, 0], [54, 0.0, 0], [62, 0.05, 0]],
      vic: [[0, 0.5, 0, 0, 0], [10, 0.46, 0.2, 0, 0], [34, 0.46, 0.3, 0, 0], [44, 0.0, 0.66, 0, 0], [50, -0.75, 0.15, 0, 0], [54, -0.95, 0, 0, 0]],
      attPose: [
        [0, REACH],
        // bear hug: arms wrapped tight, leaning back to lift
        [10, X(CLINCH, { hipsY: -0.08, spine: [-0.25, 0, 0], head: [-0.1, 0, 0], uArmL: [-1.35, 0, 0.8], fArmL: [-1.3, 0, 0], uArmR: [-1.35, 0, -0.8], fArmR: [-1.3, 0, 0] })],
        [14, X(CLINCH, { hipsY: -0.1, spine: [-0.32, 0, 0], head: [-0.1, 0, 0], uArmL: [-1.35, 0, 0.62], fArmL: [-1.45, 0, 0], uArmR: [-1.35, 0, -0.62], fArmR: [-1.45, 0, 0] })],
        [19, X(CLINCH, { hipsY: -0.08, spine: [-0.25, 0, 0], head: [-0.1, 0, 0], uArmL: [-1.35, 0, 0.8], fArmL: [-1.3, 0, 0], uArmR: [-1.35, 0, -0.8], fArmR: [-1.3, 0, 0] })],
        [24, X(CLINCH, { hipsY: -0.1, spine: [-0.32, 0, 0], head: [-0.1, 0, 0], uArmL: [-1.35, 0, 0.62], fArmL: [-1.45, 0, 0], uArmR: [-1.35, 0, -0.62], fArmR: [-1.45, 0, 0] })],
        [34, X(CLINCH, { hipsY: -0.25, spine: [-0.2, 0, 0], head: [-0.1, 0, 0], uArmL: [-1.35, 0, 0.7], fArmL: [-1.35, 0, 0], uArmR: [-1.35, 0, -0.7], fArmR: [-1.35, 0, 0], legL: [0.3, 0, 0.2, 0.2], legR: [-0.25, 0, -0.2, 0.2] })],
        // heave back over the head
        [44, X(CLINCH, { hips: [-0.5, 0, 0], hipsY: -0.2, spine: [-0.7, 0, 0], chest: [-0.4, 0, 0], head: [-0.6, 0, 0], uArmL: [-2.6, 0, 0.5], fArmL: [-1.0, 0, 0], uArmR: [-2.6, 0, -0.5], fArmR: [-1.0, 0, 0] })],
        [54, X(CLINCH, { hips: [-0.55, 0, 0], hipsY: -0.35, spine: [-0.6, 0, 0], chest: [-0.4, 0, 0], head: [-0.5, 0, 0], uArmL: [-2.8, 0, 0.5], fArmL: [-0.4, 0, 0], uArmR: [-2.8, 0, -0.5], fArmR: [-0.4, 0, 0] })],
        [62, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        // crushed: back bent, arms pinned and flailing
        [10, X(FLUNG, { hips: [0, 0, 0], spine: [-0.3, 0, 0], chest: [-0.15, 0, 0], head: [-0.45, 0, 0], uArmL: [-0.4, 0, -0.5], fArmL: [-1.2, 0, 0], uArmR: [-0.4, 0, 0.5], fArmR: [-1.2, 0, 0], ovL: [0.1, 0, 0.1, 0.4, 1], ovR: [0.15, 0, -0.1, 0.5, 1] })],
        [14, X(FLUNG, { hips: [0, 0, 0], spine: [-0.45, 0, 0], chest: [-0.2, 0, 0], head: [-0.6, 0, 0], uArmL: [-0.3, 0, -0.7], fArmL: [-0.9, 0, 0], uArmR: [-0.3, 0, 0.7], fArmR: [-0.9, 0, 0], ovL: [0.2, 0, 0.1, 0.6, 1], ovR: [0.05, 0, -0.1, 0.3, 1] })],
        [34, X(FLUNG, { hips: [0, 0, 0], spine: [-0.3, 0, 0], chest: [-0.15, 0, 0], head: [-0.45, 0, 0], uArmL: [-0.4, 0, -0.5], fArmL: [-1.2, 0, 0], uArmR: [-0.4, 0, 0.5], fArmR: [-1.2, 0, 0], ovL: [0.1, 0, 0.1, 0.4, 1], ovR: [0.15, 0, -0.1, 0.5, 1] })],
        // carried over the top head-first...
        [44, X(FLUNG, { hips: [1.9, 0, 0], spine: [0.1, 0, 0], head: [0.2, 0, 0], ovL: [-0.2, 0, 0.12, 0.3, 1], ovR: [-0.1, 0, -0.12, 0.2, 1] })],
        [50, X(FLUNG, { hips: [3.3, 0, 0], hipsY: -0.15, spine: [0.2, 0, 0], head: [0.4, 0, 0] })],
        // ...and flattened on the back
        [54, X(LYING, { hips: [Math.PI * 2 - 1.45, -0.1, 0] })],
      ],
      events: [[14, 'impact', { sfx: 'heavy', y: 1.2 }], [24, 'impact', { sfx: 'heavy', y: 1.2 }], [36, 'whoosh'], [54, 'land'], [54, 'quake']],
    },

    /* ---------- ADAM's command grab (Titan Bomb): hoist onto the shoulders, drive down back-first ---------- */
    titanBomb: {
      name: 'Titan Bomb', grip: 'body', breakable: false, end: 56, quake: true,
      att: [[0, 0, 0], [14, 0.05, 0], [42, 0.05, 0], [56, 0.15, 0]],
      vic: [[0, 0.6, 0, 0, 0], [14, 0.62, 0, 0, 0], [24, 0.42, 0.35, 0, 0], [34, 0.16, 0.74, 0, 0], [42, 0.16, 0.8, 0, 0], [48, 0.5, 0.5, 0, 0], [56, 0.95, 0, 0, 0]],
      attPose: [
        [0, REACH],
        // bend over the opponent, arms round the waist from above
        [12, X(CLINCH, { hipsY: -0.18, spine: [0.55, 0, 0], chest: [0.15, 0, 0], head: [0.3, 0, 0], uArmL: [-1.0, 0, 0.5], fArmL: [-1.5, 0, 0], uArmR: [-1.0, 0, -0.5], fArmR: [-1.5, 0, 0], legL: [0.3, 0, 0.2, 0.2], legR: [-0.3, 0, -0.2, 0.2] })],
        // stand up with them, then press them up onto the shoulders
        [24, X(CLINCH, { hipsY: -0.22, spine: [0.3, 0, 0], head: [0.2, 0, 0], uArmL: [-1.8, 0, 0.45], fArmL: [-1.2, 0, 0], uArmR: [-1.8, 0, -0.45], fArmR: [-1.2, 0, 0], legL: [0.3, 0, 0.2, 0.2], legR: [-0.3, 0, -0.2, 0.2] })],
        [34, X(CLINCH, { hipsY: -0.04, spine: [-0.05, 0, 0], head: [0.25, 0, 0], uArmL: [-2.6, 0, 0.35], fArmL: [-0.9, 0, 0], uArmR: [-2.6, 0, -0.35], fArmR: [-0.9, 0, 0] })],
        [42, X(CLINCH, { hipsY: -0.06, spine: [-0.1, 0, 0], head: [0.25, 0, 0], uArmL: [-2.7, 0, 0.35], fArmL: [-0.8, 0, 0], uArmR: [-2.7, 0, -0.35], fArmR: [-0.8, 0, 0] })],
        // sit-out drive into the mat
        [56, X(CLINCH, { hipsY: -0.5, spine: [0.7, 0, 0], chest: [0.3, 0, 0], head: [0.3, 0, 0], uArmL: [-1.3, 0, 0.35], fArmL: [-0.4, 0, 0], uArmR: [-1.3, 0, -0.35], fArmR: [-0.4, 0, 0], legL: [0.45, 0, 0.25, 0.2], legR: [-0.35, 0, -0.25, 0.2] })],
        [62, RECOVER],
      ],
      vicPose: [
        [0, CAUGHT],
        // folded over, head down
        [12, X(CAUGHT, { hips: [1.0, 0, 0], hipsY: -0.1, spine: [0.2, 0, 0], head: [0.1, 0, 0], uArmL: [-0.4, 0, -0.3], fArmL: [-0.6, 0, 0], uArmR: [-0.4, 0, 0.3], fArmR: [-0.6, 0, 0] })],
        [24, X(FLUNG, { hips: [0.6, 0, 0], spine: [0.1, 0, 0], ovL: [-1.0, 0, 0.35, 1.0, 1], ovR: [-1.0, 0, -0.35, 1.0, 1] })],
        // up on the shoulders, legs either side of the head
        [34, X(FLUNG, { hips: [0.0, 0, 0], spine: [0.2, 0, 0], head: [0.3, 0, 0], uArmL: [-0.6, 0, -0.4], fArmL: [-1.4, 0, 0], uArmR: [-0.6, 0, 0.4], fArmR: [-1.4, 0, 0], ovL: [-1.5, 0, 0.4, 1.4, 1], ovR: [-1.5, 0, -0.4, 1.4, 1] })],
        [42, X(FLUNG, { hips: [-0.15, 0, 0], spine: [0.15, 0, 0], head: [0.2, 0, 0], uArmL: [-1.9, 0, -0.6], fArmL: [-0.4, 0, 0], uArmR: [-1.9, 0, 0.6], fArmR: [-0.4, 0, 0], ovL: [-1.5, 0, 0.4, 1.3, 1], ovR: [-1.5, 0, -0.4, 1.3, 1] })],
        [48, X(FLUNG, { hips: [-0.9, 0, 0], ovL: [-1.2, 0, 0.3, 0.9, 1], ovR: [-1.2, 0, -0.3, 0.9, 1] })],
        [56, LYING],
      ],
      events: [[24, 'whoosh'], [36, 'roar'], [56, 'land'], [56, 'quake']],
    },
  };
  /* Grip points: where the attacker's hands hold the victim. Each entry is
   * [fromFrame, toFrame, { L: [victimBone, [x, y, z]], R: ... }] with the
   * offset in the victim bone's own space (+x = victim's left, +z = their
   * front). GrappleSystem solves the attacker's arms with 2-bone IK onto
   * these points every frame, so the hands stay on the body however it moves. */
  const G = RC.Throws;
  G.shoulderThrow.grips = [
    [2, 16, { L: ['uArmR', [-0.02, -0.14, 0.06]], R: ['chest', [-0.07, 0.26, 0.14]] }],
    [16, 46, { L: ['uArmR', [0.0, -0.13, 0.06]], R: ['chest', [-0.17, 0.2, 0.0]] }],
  ];
  G.kneeBreaker.grips = [
    [4, 42, { L: ['neck', [-0.07, 0.04, -0.07]], R: ['neck', [0.07, 0.04, -0.07]] }],
    [43, 46, { L: ['chest', [-0.1, 0.16, 0.17]], R: ['chest', [0.1, 0.16, 0.17]] }],
  ];
  G.bodySlam.grips = [[6, 50, { L: ['spine', [-0.17, 0.02, -0.08]], R: ['spine', [0.17, 0.02, -0.08]] }]];
  G.spinToss.grips = [[3, 35, { L: ['chest', [-0.18, 0.22, 0.04]], R: ['chest', [0.02, 0.27, 0.15]] }]];   // sleeve-and-collar grip
  G.backSuplex.grips = [[4, 44, { L: ['spine', [0.15, 0.0, 0.12]], R: ['spine', [-0.15, 0.0, 0.12]] }]];
  G.legSweep.grips = [[3, 32, { L: ['chest', [-0.12, 0.2, -0.12]], R: ['chest', [-0.12, 0.2, 0.13]] }]];
  G.armLock.grips = [[1, 29, { L: ['fArmR', [0.0, -0.14, 0.05]], R: ['uArmR', [0.0, -0.12, 0.05]] }]];
  G.bearHugSuplex.grips = [[4, 37, { L: ['spine', [-0.13, 0.12, -0.13]], R: ['spine', [0.13, 0.12, -0.13]] }]];
  G.titanBomb.grips = [[5, 50, { L: ['spine', [-0.18, 0.0, 0.0]], R: ['spine', [0.18, 0.0, 0.0]] }]];
})();