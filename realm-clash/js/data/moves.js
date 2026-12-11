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

  // ONYX
  fangBreaker: {
    name: 'Fang Breaker', input: '3+4', anim: 'clawSlam', special: true, fx: 'fire',
    // both claws raised, then raked down through the guard
    startup: 20, active: 5, recovery: 28, damage: 21, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.24 }, { bone: 'handL', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.16 }],
    advance: 0.8, hitstun: 30, blockstun: 20, onHit: 'knockdown', push: 0.8, hitstop: 14, sfx: 'heavy', wallSplat: true,
  },
  shadowPounce: {
    name: 'Shadow Pounce', input: 'f+3+4', anim: 'pounce', special: true, fx: 'wind', afterimage: true,
    // a panther leap across the arena, claws first
    startup: 18, active: 5, recovery: 26, damage: 18, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.24 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.24 }, { bone: 'chest', off: [0, 0.15, 0.1], r: 0.2 }],
    advance: 2.1, hitstun: 30, blockstun: 18, onHit: 'knockdown', push: 0.7, hitstop: 12, sfx: 'heavy',
  },
  risingClaw: {
    name: 'Rising Claw', input: 'd+3+4', anim: 'risingClaw', special: true, fx: 'fire',
    startup: 16, active: 5, recovery: 20, damage: 15, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.18 }],
    advance: 0.6, hitstun: 30, blockstun: 18, onHit: 'launch', push: 0.15, hitstop: 12, sfx: 'heavy',
  },

  /* ---- character command moves and string enders ----
   * owner: only that fighter has the move.  cmd: '<dir>+<button>' where
   * dir is f, b, d, df or db relative to the opponent and the button is 1-4.
   * Moves without a cmd are reached only through a chain (a string). */
  // ARIA: fast kickboxing strings
  elbowSpike: {
    owner: 'aria', cmd: 'b+1', name: 'Elbow Spike', input: 'b+1', anim: 'elbow',
    startup: 10, active: 3, recovery: 14, damage: 9, level: 'mid',
    hitbox: [{ bone: 'fArmL', off: [0, 0.02, 0], r: 0.36 }, { bone: 'uArmL', off: [0, -0.28, 0], r: 0.3 }],
    advance: 0.95, hitstun: 19, blockstun: 12, onHit: 'stagger', push: 0.2, hitstop: 6, sfx: 'punch',
    chains: { rk: 'switchKick' },
  },
  switchKick: {
    owner: 'aria', cmd: 'df+4', name: 'Switch Kick', input: 'df+4', anim: 'switchKick',
    startup: 12, active: 3, recovery: 18, damage: 13, level: 'mid',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.18 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.14 }],
    advance: 0.55, hitstun: 22, blockstun: 13, onHit: 'stagger', push: 0.35, hitstop: 9, sfx: 'kick',
    chains: { rk: 'spinningBackKick' },
  },
  spinningBackKick: {
    owner: 'aria', name: 'Spinning Back Kick', input: '4 after 4 / df+4', anim: 'backKick', spin: true, spinEnd: 15,
    startup: 16, active: 4, recovery: 26, damage: 18, level: 'mid',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.23 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.15 }],
    advance: 0.9, hitstun: 28, blockstun: 16, onHit: 'knockdown', push: 0.8, hitstop: 12, sfx: 'kick', wallSplat: true,
  },
  crescentAxe: {
    owner: 'aria', cmd: 'b+4', name: 'Crescent Axe', input: 'b+4', anim: 'axeKick',
    // heel rises above the head and chops down: an overhead mid
    startup: 19, active: 4, recovery: 24, damage: 17, level: 'mid',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.21 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.15 }],
    advance: 0.45, hitstun: 26, blockstun: 16, onHit: 'stagger', onCounter: 'knockdown', push: 0.4, hitstop: 12, sfx: 'kick',
  },
  flyingKnee: {
    owner: 'aria', cmd: 'f+3', name: 'Flying Knee', input: 'f+3', anim: 'flyingKnee',
    startup: 16, active: 4, recovery: 24, damage: 16, level: 'mid',
    hitbox: [{ bone: 'thighL', off: [0, -0.48, 0], r: 0.31 }, { bone: 'shinL', off: [0, -0.06, 0], r: 0.18 }],
    advance: 1.3, hitstun: 30, blockstun: 16, onHit: 'launch', push: 0.15, hitstop: 12, sfx: 'heavy',
  },

  // GORAN: slow, crushing foundry strikes
  foundryHeadbutt: {
    owner: 'goran', name: 'Foundry Headbutt', input: '1 after 1', anim: 'headbutt',
    startup: 12, active: 3, recovery: 20, damage: 14, level: 'high',
    hitbox: [{ bone: 'head', off: [0, 0.12, 0.15], r: 0.26 }],
    advance: 0.7, hitstun: 24, blockstun: 14, onHit: 'stagger', onCounter: 'knockdown', push: 0.4, hitstop: 11, sfx: 'heavy',
  },
  liverBreaker: {
    owner: 'goran', cmd: 'f+1', name: 'Liver Breaker', input: 'f+1', anim: 'bodyBlow',
    startup: 13, active: 3, recovery: 18, damage: 12, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.21 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.14 }],
    advance: 0.75, hitstun: 26, blockstun: 13, onHit: 'stagger', push: 0.25, hitstop: 10, sfx: 'heavy',
    chains: { rp: 'smelterHammer' },
  },
  smelterHammer: {
    owner: 'goran', cmd: 'df+2', name: 'Smelter Hammer', input: 'df+2 · or f+1, 2', anim: 'hammerFist',
    startup: 17, active: 4, recovery: 22, damage: 16, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.22 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.15 }],
    advance: 0.75, hitstun: 26, blockstun: 16, onHit: 'stagger', onCounter: 'knockdown', push: 0.45, hitstop: 12, sfx: 'heavy',
  },
  shoulderTackle: {
    owner: 'goran', cmd: 'b+1', name: 'Shoulder Tackle', input: 'b+1', anim: 'shoulderCharge',
    startup: 18, active: 5, recovery: 26, damage: 18, level: 'mid',
    hitbox: [{ bone: 'uArmL', off: [0, -0.04, 0], r: 0.5 }, { bone: 'chest', off: [0, 0.05, 0.3], r: 0.34 }],
    advance: 1.3, hitstun: 28, blockstun: 18, onHit: 'knockdown', push: 0.9, hitstop: 13, sfx: 'heavy', wallSplat: true,
  },
  rivetStomp: {
    owner: 'goran', cmd: 'db+3', name: 'Rivet Stomp', input: 'db+3', anim: 'stomp',
    startup: 15, active: 3, recovery: 22, damage: 11, level: 'low',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.21 }, { bone: 'shinL', off: [0, -0.25, 0], r: 0.14 }],
    advance: 0.45, hitstun: 22, blockstun: 12, onHit: 'stagger', onCounter: 'knockdown', push: 0.2, hitstop: 9, sfx: 'kick',
  },

  // ADAM: pro-wrestling strikes
  knifeChop: {
    owner: 'adam', cmd: 'f+1', name: 'Knife-Edge Chop', input: 'f+1 · or 1, 1', anim: 'chop',
    startup: 12, active: 3, recovery: 18, damage: 12, level: 'high',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.25 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.15 }],
    advance: 0.65, hitstun: 22, blockstun: 13, onHit: 'stagger', push: 0.3, hitstop: 10, sfx: 'heavy',
    chains: { rp: 'forearmSmash' },
  },
  forearmSmash: {
    owner: 'adam', cmd: 'b+2', name: 'Forearm Smash', input: 'b+2 · or f+1, 2', anim: 'forearm',
    startup: 15, active: 4, recovery: 22, damage: 15, level: 'high',
    hitbox: [{ bone: 'fArmR', off: [0, -0.14, 0], r: 0.26 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.18 }],
    advance: 0.75, hitstun: 26, blockstun: 15, onHit: 'stagger', onCounter: 'knockdown', push: 0.5, hitstop: 12, sfx: 'heavy', wallSplat: true,
  },
  bigBoot: {
    owner: 'adam', cmd: 'f+4', name: 'Big Boot', input: 'f+4', anim: 'bigBoot',
    startup: 16, active: 4, recovery: 24, damage: 18, level: 'high',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.22 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.16 }],
    advance: 0.7, hitstun: 28, blockstun: 16, onHit: 'knockdown', push: 0.7, hitstop: 13, sfx: 'kick', wallSplat: true,
  },
  europeanUppercut: {
    owner: 'adam', cmd: 'df+2', name: 'European Uppercut', input: 'df+2', anim: 'euroUpper',
    startup: 15, active: 4, recovery: 24, damage: 14, level: 'mid',
    hitbox: [{ bone: 'fArmR', off: [0, -0.1, 0], r: 0.28 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.27 }],
    advance: 0.75, hitstun: 30, blockstun: 16, onHit: 'launch', push: 0.15, hitstop: 12, sfx: 'heavy',
  },
  dropKick: {
    owner: 'adam', cmd: 'f+3', name: 'Dropkick', input: 'f+3', anim: 'dropKick',
    startup: 20, active: 5, recovery: 34, damage: 20, level: 'mid',
    hitbox: [{ bone: 'footL', off: [0, -0.02, 0.06], r: 0.22 }, { bone: 'footR', off: [0, -0.02, 0.06], r: 0.22 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.16 }],
    advance: 1.2, hitstun: 30, blockstun: 20, onHit: 'knockdown', push: 0.9, hitstop: 14, sfx: 'kick', wallSplat: true,
  },

  // ONYX: panther claws
  clawRake: {
    owner: 'onyx', cmd: 'df+1', name: 'Claw Rake', input: 'df+1', anim: 'clawRake',
    startup: 11, active: 4, recovery: 16, damage: 11, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.22 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.15 }],
    advance: 0.5, hitstun: 22, blockstun: 13, onHit: 'stagger', push: 0.3, hitstop: 9, sfx: 'punch', fx: 'fire',
    chains: { rp: 'obsidianBackhand' },
  },
  obsidianBackhand: {
    owner: 'onyx', cmd: 'b+2', name: 'Obsidian Backhand', input: 'b+2 · or df+1, 2', anim: 'backfist', spin: true, spinEnd: 14,
    startup: 15, active: 4, recovery: 22, damage: 16, level: 'high',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.22 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.16 }],
    advance: 0.7, hitstun: 26, blockstun: 15, onHit: 'stagger', onCounter: 'knockdown', push: 0.6, hitstop: 12, sfx: 'heavy', wallSplat: true,
  },
  pantherTail: {
    owner: 'onyx', cmd: 'db+4', name: 'Panther Tail', input: 'db+4', anim: 'tailSweep', crouch: true, spin: true, spinEnd: 17,
    startup: 17, active: 5, recovery: 30, damage: 14, level: 'low',
    hitbox: [{ bone: 'footR', off: [0, -0.02, 0.06], r: 0.24 }, { bone: 'shinR', off: [0, -0.25, 0], r: 0.15 }],
    advance: 0.4, hitstun: 22, blockstun: 12, onHit: 'knockdown', push: 0.3, hitstop: 10, sfx: 'kick',
  },

  /* ---- ultimates: 1+2 with a full meter. Startup is invulnerable.
   * Each cinematic is built from that fighter's own moves. ---- */
  tempestRush: {
    name: 'Tempest Rush', input: '1+2 (full meter)', anim: 'dashPunch', ultimate: true, special: true,
    startup: 10, active: 5, recovery: 40, damage: 12, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmL', off: [0, -0.12, 0], r: 0.16 }],
    advance: 1.6, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 8, sfx: 'heavy',
    // cinematic once the opening strike lands: pose, speed (anim frames per sim frame), damage
    cine: [
      { pose: 'elbowSpike', speed: 2.2, dmg: 6 },
      { pose: 'switchKick', speed: 2.2, dmg: 7 },
      { pose: 'jab', speed: 2.6, dmg: 5 },
      { pose: 'flashStep', speed: 2.4, dmg: 7 },
      { pose: 'crescentAxe', speed: 2.0, dmg: 8 },
      { pose: 'spinningBackKick', speed: 1.8, dmg: 9 },
      { pose: 'flyingKnee', speed: 1.6, dmg: 8, lift: 1.4 },
      { pose: 'cycloneHeel', speed: 1.3, dmg: 14, finish: [0.06, 0.09] },
    ],
  },
  meltdown: {
    name: 'Meltdown Finisher', input: '1+2 (full meter)', anim: 'cross', ultimate: true, special: true,
    startup: 12, active: 5, recovery: 44, damage: 14, level: 'mid',
    hitbox: [{ bone: 'handR', off: [0, -0.05, 0], r: 0.24 }, { bone: 'fArmR', off: [0, -0.12, 0], r: 0.16 }],
    advance: 1.1, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 10, sfx: 'heavy',
    cine: [
      { pose: 'liverBreaker', speed: 1.7, dmg: 8 },
      { pose: 'foundryHeadbutt', speed: 1.6, dmg: 9 },
      { pose: 'smelterHammer', speed: 1.6, dmg: 9 },
      { pose: 'forgeUppercut', speed: 1.5, dmg: 11, lift: 2.2 },
      { pose: 'anvilDrop', speed: 1.4, dmg: 20, drop: true, finish: [0.05, 0.03] },
    ],
  },
  mainEvent: {
    name: 'Main Event', input: '1+2 (full meter)', anim: 'lariat', ultimate: true, special: true,
    startup: 12, active: 5, recovery: 44, damage: 14, level: 'mid',
    hitbox: [{ bone: 'fArmR', off: [0, -0.12, 0], r: 0.28 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.29 }],
    advance: 1.3, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 10, sfx: 'heavy',
    cine: [
      { pose: 'knifeChop', speed: 1.7, dmg: 7 },
      { pose: 'knifeChop', speed: 1.9, dmg: 7 },
      { pose: 'forearmSmash', speed: 1.6, dmg: 9 },
      { pose: 'europeanUppercut', speed: 1.5, dmg: 9, lift: 1.6 },
      { pose: 'craterKnee', speed: 1.5, dmg: 10, lift: 1.9 },
      { pose: 'thunderLariat', speed: 1.2, dmg: 18, finish: [0.08, 0.05] },
    ],
  },
  ashenEclipse: {
    name: 'Ashen Eclipse', input: '1+2 (full meter)', anim: 'pounce', ultimate: true, special: true, fx: 'fire',
    startup: 12, active: 5, recovery: 44, damage: 14, level: 'mid',
    hitbox: [{ bone: 'handL', off: [0, -0.05, 0], r: 0.25 }, { bone: 'handR', off: [0, -0.05, 0], r: 0.25 }],
    advance: 1.5, hitstun: 30, blockstun: 22, onHit: 'stagger', push: 0.6, hitstop: 10, sfx: 'heavy',
    cine: [
      { pose: 'clawRake', speed: 1.9, dmg: 7 },
      { pose: 'obsidianBackhand', speed: 1.6, dmg: 9 },
      { pose: 'clawRake', speed: 2.1, dmg: 7 },
      { pose: 'risingClaw', speed: 1.5, dmg: 10, lift: 2.0 },
      { pose: 'fangBreaker', speed: 1.3, dmg: 21, drop: true, finish: [0.06, 0.05] },
    ],
  },
};
for (const [id, m] of Object.entries(RC.Moves)) m.id = id;

/* Strings that differ per fighter: the shared opener branches into that
 * fighter's own follow-ups (fighter id → chains, replacing the default). */
RC.CharacterChains = {
  aria:  { jab: { rp: 'heavyPunch', lk: 'leftKick', rk: 'switchKick' }, rightKick: { rk: 'spinningBackKick' }, heavyPunch: { rk: 'rightKick', lk: 'leftKick' } },
  goran: { jab: { lp: 'foundryHeadbutt', rp: 'heavyPunch', lk: 'leftKick' }, heavyPunch: { rp: 'smelterHammer', rk: 'rightKick' } },
  adam:  { jab: { lp: 'knifeChop', rp: 'heavyPunch', lk: 'leftKick' }, heavyPunch: { rk: 'bigBoot', lk: 'leftKick' } },
  onyx:  { jab: { lp: 'clawRake', rp: 'heavyPunch', lk: 'leftKick' }, leftKick: { rp: 'obsidianBackhand', rk: 'rightKick' } },
};
/** Human-readable strings per fighter for the move list / select screen. */
RC.CharacterStrings = {
  aria:  ['1, 4, 4  (jab → Switch Kick → Spinning Back Kick)', 'b+1, 4, 4', '4, 4  (Spinning Back Kick finisher)'],
  goran: ['1, 1  (jab → Foundry Headbutt)', 'f+1, 2  (Liver Breaker → Smelter Hammer)', '2, 2  (heavy → Smelter Hammer)'],
  adam:  ['1, 1, 2  (jab → Knife-Edge Chop → Forearm Smash)', 'f+1, 2', '2, 4  (heavy → Big Boot)'],
  onyx:  ['1, 1, 2  (jab → Claw Rake → Obsidian Backhand)', 'df+1, 2', '3, 2  (kick → Obsidian Backhand)'],
};

/** Ordered move list for the controls screen. */
// moves that can wall-splat a fighter backed against the arena edge
for (const id of ['rightKick', 'highAttack', 'counterStrike', 'heavyPunch']) RC.Moves[id].wallSplat = true;

RC.MoveListOrder =['jab', 'heavyPunch', 'leftKick', 'rightKick', 'sweep', 'lowKick', 'highAttack', 'crouchJab', 'jumpKick', 'grab', 'throw', 'counterStance'];
