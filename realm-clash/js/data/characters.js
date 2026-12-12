/* =====================================================================
 * Character roster. To add a fighter, append an entry here — the model
 * builder, controller and (later) select screen all read from this.
 *
 *  build:    body proportions for the procedural placeholder rig
 *  outfits:  colour sets; index 0 is default (outfit picker = Stage 5)
 *  stats:    1–10 scale. speed scales movement, size scales the body.
 *  specials: move list shown on the select screen (implemented Stage 4)
 * ===================================================================== */
RC.Characters = [
  {
    id: 'aria',
    glb: 'assets/characters/aria.glb',   // Blender model on the FighterModel skeleton (built to this build; keep the numbers)
    glbOutfit: true,                     // recolour the GLB from the selected outfit
    name: 'ARIA KADE',
    style: 'Street Kickboxing',
    bio: 'A rooftop prodigy who fights like the wind between buildings.',
    stats: { strength: 6, speed: 9, defence: 5 },
    special: 'Cyclone Heel',
    specialMove: 'cycloneHeel',
    grab: 'shoulderThrow',
    // input → move id. 'n' = 3+4, 'f' = f+3+4, 'd' = d+3+4, 'ult' = 1+2 with full meter
    moveset: { n: 'cycloneHeel', f: 'flashStep', d: 'skybreaker', ult: 'tempestRush' },
    specials: ['Cyclone Heel (spinning kick)', 'Flash Step Jab (dash punch)', 'Skybreaker (launcher)', 'ULT: Tempest Rush'],
    build: {
      height: 0.97, shoulders: 0.92, hips: 0.95, limbs: 0.88, torso: 0.9, headSize: 1.0,
      hair: 'ponytail', pads: false, gender: 'f', top: 'crop', legs: 'joggers',
    },
    outfits: [
      { name: 'Crimson', skin: 0xd9a07a, top: 0x1b1b22, bottoms: 0xb3122b, gloves: 0xe8e8e8, accent: 0xff2a4a, hair: 0x1a0f0c, shoes: 0x222226, wraps: 0xffffff },
      { name: 'Jade',    skin: 0xd9a07a, top: 0x123a30, bottoms: 0x0e7a5a, gloves: 0x111111, accent: 0x29ffb0, hair: 0x2b1a12, shoes: 0xf0f0f0, wraps: 0x29ffb0 },
    ],
  },
  {
    id: 'goran',
    glb: 'assets/characters/goran.glb',   // Blender model on the FighterModel skeleton (built to this build; keep the numbers)
    glbOutfit: true,                     // recolour the GLB from the selected outfit
    grab: 'kneeBreaker',
    name: 'GORAN STAHL',
    style: 'Iron Grappling',
    bio: 'A former foundry worker whose throws hit like falling steel.',
    stats: { strength: 9, speed: 5, defence: 8 },
    special: 'Forge Uppercut',
    specialMove: 'forgeUppercut',
    moveset: { n: 'forgeUppercut', f: 'ironEmbrace', d: 'anvilDrop', ult: 'meltdown' },
    specials: ['Anvil Drop (ground slam)', 'Forge Uppercut (powerful uppercut)', 'Iron Embrace (command grab)', 'ULT: Meltdown Finisher'],
    build: {
      height: 1.07, shoulders: 1.22, hips: 1.1, limbs: 1.12, torso: 1.15, headSize: 1.05,
      hair: 'mohawk', pads: true, gender: 'm', top: 'tank', legs: 'cargo',
    },
    outfits: [
      { name: 'Foundry', skin: 0xb5764e, top: 0x2a2a30, bottoms: 0x1e3a6e, gloves: 0x2a2a2a, accent: 0x3aa0ff, hair: 0x111111, shoes: 0x3a2a1a, wraps: 0x888888 },
      { name: 'Molten',  skin: 0xb5764e, top: 0x3a1a0a, bottoms: 0x5a1a08, gloves: 0x1a1a1a, accent: 0xff7a1a, hair: 0x111111, shoes: 0x1a1a1a, wraps: 0xff7a1a },
    ],
  },
  {
    id: 'adam',
    glb: 'assets/characters/adam.glb',   // Blender model on the FighterModel skeleton (built to this build; keep the numbers)
    glbOutfit: true,                     // recolour the GLB from the selected outfit
    grab: 'bodySlam',
    name: 'ADAM THIAGO',
    style: 'Pro Wrestling Powerhouse',
    bio: 'A masked main-eventer. His lariat has ended more matches than the bell.',
    stats: { strength: 10, speed: 4, defence: 7 },
    special: 'Thunder Lariat',
    specialMove: 'thunderLariat',
    moveset: { n: 'thunderLariat', f: 'titanBomb', d: 'craterKnee', ult: 'mainEvent' },
    specials: ['Thunder Lariat (running clothesline)', 'Titan Bomb (command slam)', 'Crater Knee (launcher)', 'ULT: Main Event'],
    pushWidth: 1.12,                      // at his full 1.3 width, two Adams held each other out of punching range
    build: {
      height: 1.1, shoulders: 1.3, hips: 1.12, limbs: 1.2, torso: 1.2, headSize: 1.03,
      hair: 'mask', pads: false, gender: 'm', top: 'bare', legs: 'tights',
    },
    outfits: [
      { name: 'Storm', skin: 0x8d5b3d, top: 0x111111, bottoms: 0x16161e, gloves: 0x1a1a1a, accent: 0xffc21a, hair: 0x12121a, shoes: 0x111111, wraps: 0xf2f2f2, sole: 0x2a2a2a },
      { name: 'Royal', skin: 0x8d5b3d, top: 0x111111, bottoms: 0x3a0f5a, gloves: 0x222222, accent: 0x40e0ff, hair: 0x2a0a40, shoes: 0x1a1a1a, wraps: 0xffffff, sole: 0x2a2a2a },
    ],
  },
  {
    id: 'onyx',
    grab: 'backSuplex',
    name: 'ADAM KHUSAIRI',
    short: 'KHUSAIRI',                    // roster button / win banner: 'ADAM' alone would clash with Adam Thiago
    style: 'Ashen Realm Grappling',
    bio: 'A disgraced arena champion who fights in a rune-bound obsidian panther mask.',
    stats: { strength: 9, speed: 5, defence: 8 },
    special: 'Fang Breaker',
    specialMove: 'fangBreaker',
    moveset: { n: 'fangBreaker', f: 'shadowPounce', d: 'risingClaw', ult: 'ashenEclipse' },
    specials: ['Fang Breaker (overhead claw slam)', 'Shadow Pounce (leaping claws)', 'Rising Claw (launcher)', 'ULT: Ashen Eclipse'],
    glb: 'assets/characters/onyx.glb',   // skinned to the FighterModel skeleton; the build numbers line the joints up with it
    pushWidth: 1.15,                      // his 1.47 shoulders on a 1.0 frame kept jabs out of reach both ways
    build: {
      height: 1.0, shoulders: 1.47, hips: 1.16, limbs: 1.15, torso: 1.2, headSize: 1.05,
      hair: 'mask', pads: false, gender: 'm', top: 'bare', legs: 'tights',
    },
    outfits: [
      { name: 'Obsidian', skin: 0x8a5a3c, top: 0x14110f, bottoms: 0x9e1b32, gloves: 0x5b6168, accent: 0xe8572a, hair: 0x14110f, shoes: 0x14110f, wraps: 0xede4d3, sole: 0x14110f },
    ],
  },
];

RC.getCharacter = (id) => RC.Characters.find(c => c.id === id) || RC.Characters[0];
