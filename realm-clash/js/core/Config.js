/* =====================================================================
 * REALM CLASH — global namespace, tuning constants and key bindings.
 * Every gameplay number lives here so balancing never means hunting
 * through systems code.
 * ===================================================================== */
window.RC = window.RC || {};

RC.Config = {
  SIM_HZ: 60,                 // fixed simulation rate (frames per second)
  MAX_STEPS_PER_FRAME: 5,     // spiral-of-death guard

  // --- physics (units: metres, per simulation frame) ---
  GRAVITY: 0.0080,
  JUMP_VELOCITY: 0.135,
  JUMP_HORIZONTAL: 0.040,
  JUMP_SQUAT_FRAMES: 4,
  LANDING_FRAMES: 7,

  WALK_FORWARD: 0.027,
  WALK_BACK: 0.022,
  DASH_SPEED: 0.11,
  DASH_FRAMES: 12,
  RUN_SPEED: 0.075,
  BACKDASH_SPEED: 0.13,
  BACKDASH_FRAMES: 18,

  SIDESTEP_FRAMES: 16,
  SIDESTEP_DISTANCE: 0.85,    // metres travelled along the arc
  SIDESTEP_MAX_ANGLE: 0.5,    // radians of orbit around the opponent, max

  DOUBLE_TAP_WINDOW: 12,      // frames between taps for dash / backdash
  TURN_RATE: 0.35,            // 0..1 lerp factor for auto-facing per frame

  PUSHBOX_RADIUS: 0.42,       // collision cylinder radius (scaled per fighter)
  START_DISTANCE: 3.2,

  // --- combat ---
  MAX_HP: 180,
  SIMUL_PRESS_WINDOW: 3,      // frames in which two buttons count as pressed together
  INPUT_BUFFER: 6,            // frames an early attack press is remembered
  KARA_WINDOW: 3,             // a single-button move can upgrade to a 2-button move this early
  COUNTER_HIT_MULT: 1.25,
  CHIP_DAMAGE: 0.12,          // fraction of special-move damage taken on block
  THROW_RANGE: 1.25,
  THROW_BREAK_WINDOW: 16,
  DOWN_FRAMES: 50,
  QUICK_GETUP_AFTER: 16,
  GETUP_FRAMES: 26,
  JUGGLE_POP: 0.052,          // vertical bump when hit while airborne
  KO_FRAMES: 270,             // K.O. sequence length before the reset
  KO_SLOWMO_FRAMES: 80,

  // --- rounds (Stage 5) ---
  ROUND_TIME: 60,             // seconds per round
  INTRO_FRAMES_FIRST: 170,    // round 1 intro (camera sweep, arena name, ROUND 1, FIGHT!)
  INTRO_FRAMES: 120,          // later rounds
  TIMEUP_FRAMES: 240,         // TIME UP → result → next round
  MAX_ROUNDS: 5,              // draws give no point; after this many rounds the match ends anyway

  // --- combos, meter, ultimates (Stage 4) ---
  COMBO_SCALING: [1, 0.9, 0.8, 0.7, 0.62, 0.55, 0.5, 0.45, 0.4, 0.36, 0.33, 0.3], // damage of hit N in a combo
  JUGGLE_GRAVITY: 0.4,        // gravity multiplier while juggled (floatier air combos)
  JUGGLE_DECAY: 0.13,        // each extra air hit pops the opponent this much less high
  JUGGLE_MIN: 0.35,
  WALL_SPLAT_FRAMES: 46,      // stuck against the wall, open to a follow-up
  WALL_SPLAT_HITS: 3,         // hits allowed on a splatted opponent before they drop
  PERFECT_GUARD_WINDOW: 5,    // block within this many frames of pressing back = perfect guard
  METER_MAX: 100,
  METER_ON_HIT: 0.9,          // meter gained per damage dealt
  METER_ON_HURT: 0.55,        // meter gained per damage taken (comeback)
  METER_ON_BLOCK: 1.5,        // attacker gain when the opponent blocks
  METER_ON_GUARD: 1,          // defender gain per blocked attack (perfect guard: ×6)
  ULT_FREEZE: 42,             // dramatic freeze when an ultimate is activated

  // --- camera ---
  CAM_MIN_DIST: 3.6,
  CAM_MAX_DIST: 8.5,
  CAM_HEIGHT: 1.45,
  CAM_LOOK_HEIGHT: 1.05,
  CAM_FOV: 42,
};

/* Key codes use KeyboardEvent.code so layouts (QWERTY/AZERTY) map by
 * physical position. Each action may list several keys. */
RC.Bindings = {
  p1: {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    ssIn: ['KeyQ'], ssOut: ['KeyE'],
    // reserved for Stage 3 (combat)
    lp: ['KeyF'], rp: ['KeyG'], lk: ['KeyC'], rk: ['KeyV'],
  },
  p2: {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    ssIn: ['Numpad7', 'KeyO'], ssOut: ['Numpad9', 'KeyL'],
    // reserved for Stage 3 (combat)
    lp: ['Numpad4', 'KeyJ'], rp: ['Numpad5', 'KeyK'], lk: ['Numpad1', 'KeyN'], rk: ['Numpad2', 'KeyM'],
  },
};

/* Order matters: it defines the bit layout used to pack inputs, which the
 * online mode (Stage 7) will send over the wire. */
RC.INPUT_ACTIONS = ['left', 'right', 'up', 'down', 'ssIn', 'ssOut', 'lp', 'rp', 'lk', 'rk'];

RC.packInput = function (inp) {
  let bits = 0;
  RC.INPUT_ACTIONS.forEach((a, i) => { if (inp[a]) bits |= (1 << i); });
  return bits;
};
RC.unpackInput = function (bits) {
  const inp = {};
  RC.INPUT_ACTIONS.forEach((a, i) => { inp[a] = !!(bits & (1 << i)); });
  return inp;
};
RC.emptyInput = function () { return RC.unpackInput(0); };

/* Small math helpers shared by systems (flat XZ-plane vectors). */
RC.M = {
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  angleLerp(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  },
  smooth: (t) => t * t * (3 - 2 * t),
};
