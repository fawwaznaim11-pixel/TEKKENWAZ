/* =====================================================================
 * Move data. Every attack is a plain record, so balancing is editing
 * numbers here. Frame counts are at 60 fps.
 *
 *  startup / active / recovery   frames before / during / after the hitbox
 *  damage                        base damage (scaled by attacker strength
 *                                and defender defence)
 *  level   high | mid | low | smid (blockable standing or crouching) | throw
 *  hitbox  spheres on bones, only live during active frames
 *  advance metres the attacker moves forward during startup+active
 *  hitstun / blockstun           frames the defender is stuck
 *  onHit   stagger | knockdown | launch     (onCounter overrides on CH)
 *  push    metres the defender slides back
 *  hitstop freeze frames on contact (impact weight)
 *  chains  button â†’ move id that can be cancelled into after contact
 *  sfx     impact sound: punch | kick | heavy
 * ===================================================================== */
RC.Moves = {
  jab: {
    name: 'Light Punch', input: '1', anim: 'jab',
    startup: 8, active: 3, recovery: 13, damage: 6, level: 'high',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.17 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.11 }],
    advance: 0.38, hitstun: 18, blockstun: 12, onHit: 'stagger', push: 0.14, hitstop: 5, sfx: 'punch',
    chains: { rp: 'heavyPunch', lk: 'leftKick', rk: 'rightKick' },
  },
  heavyPunch: {
    name: 'Heavy Punch', input: '2', anim: 'cross',
    startup: 13, active: 3, recovery: 20, damage: 13, level: 'high',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.18 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.12 }],
    advance: 0.48, hitstun: 22, blockstun: 14, onHit: 'stagger', onCounter: 'knockdown', push: 0.3, hitstop: 8, sfx: 'heavy',
    chains: { rk: 'rightKick', lk: 'leftKick' },
  },
  leftKick: {
    name: 'Left Kick', input: '3', anim: 'frontKick',
    startup: 14, active: 3, recovery: 20, damage: 12, level: 'mid',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.16 }, { bone: 'shinL', off: [0, -0.25, 0], r: 0.12 }],
    advance: 0.35, hitstun: 22, blockstun: 14, onHit: 'stagger', push: 0.35, hitstop: 8, sfx: 'kick',
    chains: { rp: 'heavyPunch', rk: 'rightKick' },
  },
  rightKick: {
    name: 'Right Kick', input: '4', anim: 'roundhouse',
    startup: 17, active: 4, recovery: 26, damage: 17, level: 'high',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.17 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.13 }],
    advance: 0.4, hitstun: 26, blockstun: 15, onHit: 'stagger', onCounter: 'knockdown', push: 0.55, hitstop: 10, sfx: 'kick',
  },
  lowKick: {
    name: 'Low Kick', input: 'd+3', anim: 'lowKick', crouch: true,
    startup: 13, active: 3, recovery: 20, damage: 8, level: 'low',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.16 }, { bone: 'shinL', off: [0, -0.25, 0], r: 0.12 }],
    advance: 0.3, hitstun: 18, blockstun: 12, onHit: 'stagger', push: 0.18, hitstop: 6, sfx: 'kick',
  },
  sweep: {
    name: 'Low Attack (Sweep)', input: 'd+4', anim: 'sweep', crouch: true,
    startup: 16, active: 4, recovery: 30, damage: 13, level: 'low',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.17 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.13 }],
    advance: 0.35, hitstun: 20, blockstun: 10, onHit: 'knockdown', push: 0.3, hitstop: 9, sfx: 'kick',
  },
  crouchJab: {
    name: 'Crouch Attack', input: 'd+1 / d+2', anim: 'crouchJab', crouch: true,
    startup: 9, active: 3, recovery: 14, damage: 7, level: 'smid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.14 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.1 }],
    advance: 0.38, hitstun: 17, blockstun: 11, onHit: 'stagger', push: 0.15, hitstop: 5, sfx: 'punch',
    chains: { rk: 'sweep' },
  },
  highAttack: {
    name: 'High Attack', input: 'f+2', anim: 'hook',
    startup: 18, active: 4, recovery: 24, damage: 18, level: 'high',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.19 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.13 }],
    advance: 0.75, hitstun: 28, blockstun: 16, onHit: 'stagger', onCounter: 'knockdown', push: 0.6, hitstop: 11, sfx: 'heavy',
  },
  jumpKick: {
    name: 'Jump Attack', input: 'any button in the air', anim: 'jumpKick', air: true,
    startup: 6, active: 9, recovery: 6, damage: 14, level: 'mid',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.18 }, { bone: 'shinL', off: [0, -0.25, 0], r: 0.14 }],
    advance: 0, hitstun: 24, blockstun: 14, onHit: 'stagger', push: 0.4, hitstop: 9, sfx: 'kick',
  },
  grab: {
    name: 'Grab', input: '1+3', anim: 'grab', level: 'throw', throwType: 'front',
    startup: 11, active: 3, recovery: 28, damage: 26,
    hitbox: [], advance: 0.15, hitstop: 0, sfx: 'heavy',
  },
  throw: {
    name: 'Throw', input: 'b+1+3', anim: 'grab', level: 'throw', throwType: 'back',
    startup: 12, active: 3, recovery: 30, damage: 30,
    hitbox: [], advance: 0.15, hitstop: 0, sfx: 'heavy',
  },
  counterStance: {
    name: 'Counter Attack (parry stance)', input: '2+4', anim: 'parryStance', stance: true,
    // the parry window is the "active" part; nothing is hit by the stance itself
    startup: 3, active: 20, recovery: 16, damage: 0, level: 'none',
    hitbox: [], advance: 0, hitstop: 0,
  },
  counterStrike: {
    name: 'Counter Attack', input: '(automatic after a parry)', anim: 'palm',
    startup: 5, active: 4, recovery: 20, damage: 20, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.2 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.14 }],
    advance: 0.35, hitstun: 30, blockstun: 16, onHit: 'knockdown', push: 0.6, hitstop: 12, sfx: 'heavy',
  },

  /* ---- character specials: 3+4, f+3+4, d+3+4 (no meter needed) ---- */
  // ARIA
  cycloneHeel: {
    name: 'Cyclone Heel', input: '3+4', anim: 'spinKick', special: true, spin: true, fx: 'wind',
    startup: 20, active: 5, recovery: 28, damage: 22, level: 'mid',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.2 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.15 }],
    advance: 0.55, hitstun: 30, blockstun: 18, onHit: 'knockdown', push: 0.8, hitstop: 13, sfx: 'kick', wallSplat: true,
  },
  flashStep: {
    name: 'Flash Step Jab', input: 'f+3+4', anim: 'dashPunch', special: true, fx: 'wind', afterimage: true,
    startup: 14, active: 4, recovery: 22, damage: 16, level: 'high',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.2 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.14 }],
    advance: 2.0, hitstun: 26, blockstun: 14, onHit: 'stagger', onCounter: 'knockdown', push: 0.5, hitstop: 10, sfx: 'heavy',
    chains: { rk: 'rightKick', lk: 'leftKick' },
  },
  skybreaker: {
    name: 'Skybreaker', input: 'd+3+4', anim: 'risingKick', special: true, fx: 'wind',
    startup: 16, active: 5, recovery: 16, damage: 15, level: 'mid',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.2 }, { bone: 'shinL', off: [0, -0.25, 0], r: 0.15 }],
    advance: 0.4, hitstun: 30, blockstun: 18, onHit: 'launch', push: 0.15, hitstop: 12, sfx: 'kick',
  },
  // GORAN
  forgeUppercut: {
    name: 'Forge Uppercut', input: '3+4', anim: 'uppercut', special: true, fx: 'fire',
    startup: 18, active: 5, recovery: 24, damage: 18, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.2 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.15 }],
    advance: 0.45, hitstun: 30, blockstun: 18, onHit: 'launch', push: 0.2, hitstop: 13, sfx: 'heavy',
  },
  ironEmbrace: {
    name: 'Iron Embrace', input: 'f+3+4', anim: 'grab', special: true, level: 'throw', throwType: 'command', paired: 'bearHugSuplex',
    // command grab: longer reach, catches crouchers, cannot be broken
    startup: 16, active: 4, recovery: 34, damage: 34,
    hitbox: [], advance: 0.55, hitstop: 0, sfx: 'heavy',
  },
  anvilDrop: {
    name: 'Anvil Drop', input: 'd+3+4', anim: 'slam', special: true, fx: 'quake',
    // overhead double-fist slam: hits opponents lying on the floor and bounces them up
    startup: 24, active: 5, recovery: 30, damage: 20, level: 'mid', otg: true,
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.3 }, { bone: 'handL', off: [0, -0.05, 0], r: 0.3 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.18 }],
    advance: 0.95, hitstun: 30, blockstun: 20, onHit: 'bounce', push: 0.3, hitstop: 14, sfx: 'heavy',
  },

  // ADAM
  thunderLariat: {
    name: 'Thunder Lariat', input: '3+4', anim: 'lariat', special: true, fx: 'wind',
    // charging clothesline: covers ground fast and flattens whatever it meets
    startup: 19, active: 5, recovery: 28, damage: 24, level: 'mid',
    hitbox: [{ bone: 'fArmR', off: [0, -0.12, 0], r: 0.2 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.2 }, { bone: 'uArmR', off: [0, -0.14, 0], r: 0.16 }],
    advance: 1.35, hitstun: 30, blockstun: 20, onHit: 'knockdown', push: 0.9, hitstop: 15, sfx: 'heavy', wallSplat: true,
  },
  titanBomb: {
    name: 'Titan Bomb', input: 'f+3+4', anim: 'grab', special: true, level: 'throw', throwType: 'command', paired: 'titanBomb',
    // command grab: lifts the opponent overhead and drives them into the mat; cannot be broken
    startup: 18, active: 4, recovery: 36, damage: 38,
    hitbox: [], advance: 0.6, hitstop: 0, sfx: 'heavy',
  },
  craterKnee: {
    name: 'Crater Knee', input: 'd+3+4', anim: 'kneeLift', special: true,
    startup: 15, active: 4, recovery: 22, damage: 17, level: 'mid',
    hitbox: [{ bone: 'thighR', off: [0, -0.54, 0], r: 0.28 }, { bone: 'shinR', off: [0, -0.08, 0], r: 0.18 }],
    advance: 0.55, hitstun: 30, blockstun: 18, onHit: 'launch', push: 0.15, hitstop: 13, sfx: 'heavy',
  },

  /* ---- ultimates: 1+2 with a full meter. Startup is invulnerable. ---- */
  tempestRush: {
    name: 'Tempest Rush', input: '1+2 (full meter)', anim: 'dashPunch', ultimate: true, special: true,
    startup: 10, active: 5, recovery: 40, damage: 12, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.16 }],
    advance: 1.6, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 8, sfx: 'heavy',
    // cinematic once the opening strike lands: pose, speed (anim frames per sim frame), damage
    cine: [
      { pose: 'jab', speed: 2.2, dmg: 6 },
      { pose: 'heavyPunch', speed: 2.2, dmg: 7 },
      { pose: 'leftKick', speed: 2.2, dmg: 7 },
      { pose: 'jab', speed: 2.6, dmg: 5 },
      { pose: 'heavyPunch', speed: 2.6, dmg: 6 },
      { pose: 'rightKick', speed: 1.8, dmg: 9 },
      { pose: 'skybreaker', speed: 1.6, dmg: 8, lift: 1.4 },
      { pose: 'cycloneHeel', speed: 1.3, dmg: 14, finish: [0.06, 0.09] },
    ],
  },
  meltdown: {
    name: 'Meltdown Finisher', input: '1+2 (full meter)', anim: 'cross', ultimate: true, special: true,
    startup: 12, active: 5, recovery: 44, damage: 14, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.16 }],
    advance: 1.1, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 10, sfx: 'heavy',
    cine: [
      { pose: 'heavyPunch', speed: 1.6, dmg: 9 },
      { pose: 'highAttack', speed: 1.7, dmg: 10 },
      { pose: 'forgeUppercut', speed: 1.5, dmg: 11, lift: 2.2 },
      { pose: 'anvilDrop', speed: 1.4, dmg: 22, drop: true, finish: [0.05, 0.03] },
    ],
  },
  mainEvent: {
    name: 'Main Event', input: '1+2 (full meter)', anim: 'lariat', ultimate: true, special: true,
    startup: 12, active: 5, recovery: 44, damage: 14, level: 'mid',
    hitbox: [{ bone: 'fArmR', off: [0, -0.12, 0], r: 0.24 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.24 }],
    advance: 1.3, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 10, sfx: 'heavy',
    cine: [
      { pose: 'heavyPunch', speed: 1.6, dmg: 8 },
      { pose: 'highAttack', speed: 1.6, dmg: 9 },
      { pose: 'craterKnee', speed: 1.5, dmg: 10, lift: 1.8 },
      { pose: 'anvilDrop', speed: 1.4, dmg: 14, drop: true },
      { pose: 'thunderLariat', speed: 1.2, dmg: 18, finish: [0.08, 0.05] },
    ],
  },
};
for (const [id, m] of Object.entries(RC.Moves)) m.id = id;

/** Ordered move list for the controls screen. */
// moves that can wall-splat a fighter backed against the arena edge
for (const id of ['rightKick', 'highAttack', 'counterStrike', 'heavyPunch']) RC.Moves[id].wallSplat = true;

RC.MoveListOrder =['jab', 'heavyPunch', 'leftKick', 'rightKick', 'sweep', 'lowKick', 'highAttack', 'crouchJab', 'jumpKick', 'grab', 'throw', 'counterStance'];
