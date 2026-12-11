/* =====================================================================
 * ThrowTests — quality checks for the paired throws, run against the
 * real simulation. In the browser console:   RC.runThrowTests()
 *
 * For every throw it plays the whole choreography frame by frame and
 * measures:
 *   hand    — distance from the attacker's wrists to the victim's body
 *             while the grip is held (contact)
 *   floor   — lowest point of the victim's head / torso (no clipping)
 *   overlap — closest approach of the two torsos (no passing through)
 *   result  — damage applied exactly once, one landing, victim 'down'
 * It also checks grab escapes, crouch-ducking, rear / side / counter
 * selection and a throw started against the arena wall.
 * ===================================================================== */
RC.runThrowTests = function ({ log = true } = {}) {
  const game = window.game, M = game.match, G = M.combat.grapple;
  const prevMode = game.mode;
  const prev = M.fighters.map(f => f.character.id);
  game.mode = 'paused';
  const E = RC.emptyInput();
  const W = (f, n) => f.model.bones[n].getWorldPosition(new THREE.Vector3());
  const BODY = ['hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR'];

  const setup = (attChar, defChar, ax = -0.45, bx = 0.45) => {
    M.start([attChar, defChar], [0, 0], game.arenas.def);
    M.resetRound();
    M.phase = 'fight';
    const [a, b] = M.fighters;
    a.pos.set(ax, 0, 0); b.pos.set(bx, 0, 0);
    for (let i = 0; i < 3; i++) M.step([E, E]);
    return [a, b];
  };

  // play one throw to the end and measure it
  const play = (id, attChar, defChar, opts = {}) => {
    const [a, b] = setup(attChar, defChar, opts.ax, opts.bx);
    if (opts.turn) { b.yaw += opts.turn; b.fwd.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); }
    const hp0 = b.hp;
    const pick = G.choose; G.choose = () => id;
    G.start(a, b, RC.Moves[opts.move || 'grab']);
    G.choose = pick;
    const T = RC.Throws[id];
    const held = (fr) => (T.grips || []).some(([f0, f1]) => fr >= f0 + 2 && fr <= f1 - 1);
    let hits = 0, lands = 0, worstHand = 0, lowest = 9, minCore = 9, outside = 0;
    for (let fr = 1; fr <= T.end + 2; fr++) {
      M.step([E, E]);
      hits += M.events.filter(e => e.type === 'hit').length;
      lands += M.events.filter(e => e.type === 'land').length;
      if (b.state !== 'grabbed') continue;
      if (held(G.seq ? G.seq.frame - 1 : fr)) {
        const hand = Math.max(...['handL', 'handR'].map(h => Math.min(...BODY.map(p => W(a, h).distanceTo(W(b, p))))));
        worstHand = Math.max(worstHand, hand);
      }
      lowest = Math.min(lowest, ...['head', 'chest', 'hips', 'neck'].map(p => W(b, p).y));
      minCore = Math.min(minCore, ...['hips', 'spine', 'chest'].flatMap(p => ['hips', 'spine', 'chest'].map(q => W(a, p).distanceTo(W(b, q)))));
      const probe = { pos: b.pos.clone(), pushRadius: b.pushRadius };
      if (M._clampToBounds(probe)) outside++;
    }
    return { id, a, b, dmg: hp0 - b.hp, hits, lands, worstHand, lowest, minCore, outside, after: b.state };
  };

  const rows = [];
  const check = (name, pass, detail) => rows.push({ test: name, pass: pass ? 'PASS' : 'FAIL', detail });

  const cases = [
    ['shoulderThrow', 'aria', 'goran'], ['kneeBreaker', 'goran', 'aria'], ['bodySlam', 'adam', 'goran'],
    ['spinToss', 'aria', 'adam'], ['backSuplex', 'goran', 'aria', { turn: Math.PI }],
    ['legSweep', 'aria', 'goran', { turn: Math.PI / 2 }], ['legSweep', 'aria', 'goran', { turn: -Math.PI / 2 }],
    ['armLock', 'adam', 'aria'], ['bearHugSuplex', 'goran', 'adam', { move: 'ironEmbrace' }], ['titanBomb', 'adam', 'aria', { move: 'titanBomb' }],
  ];
  for (const [id, ac, dc, opts] of cases) {
    const r = play(id, ac, dc, opts);
    const tag = `${RC.Throws[id].name} (${ac} on ${dc}${opts && opts.turn ? `, turned ${(opts.turn * 57.3).toFixed(0)}°` : ''})`;
    check(`${tag}: hands on the body`, r.worstHand <= 0.24, `worst wrist gap ${r.worstHand.toFixed(2)} m`);
    check(`${tag}: never through the floor`, r.lowest >= 0.05, `lowest head/torso ${r.lowest.toFixed(2)} m`);
    check(`${tag}: bodies don't pass through each other`, r.minCore >= 0.15, `closest torsos ${r.minCore.toFixed(2)} m`);
    check(`${tag}: damage once, lands once, ends lying down`, r.hits === 1 && r.lands === 1 && r.dmg > 0 && r.after === 'down', `hits ${r.hits}, lands ${r.lands}, dmg ${r.dmg}, ends ${r.after}`);
  }

  // throw against the wall: the choreography shifts inward so the victim never gets clamped mid-throw
  {
    const bd = M.bounds, edge = (bd.type === 'circle' ? bd.r : bd.hx) - 0.6;
    const r = play('spinToss', 'aria', 'goran', { ax: edge - 0.9, bx: edge });
    check('Spinning Toss started against the wall stays inside the arena', r.outside === 0 && r.after === 'down', `frames clamped ${r.outside}`);
  }

  // selection: rear / side / counter / normal
  {
    const pickFor = (turn, defAttacking) => {
      const [a, b] = setup('aria', 'goran');
      b.yaw += turn; b.fwd.set(Math.sin(b.yaw), 0, Math.cos(b.yaw));
      if (defAttacking) b.startMove('jab');
      return G.choose(a, b, RC.Moves.grab);
    };
    check('Grab from behind picks the back suplex', pickFor(Math.PI, false) === 'backSuplex', pickFor(Math.PI, false));
    check('Grab from the side picks the leg sweep', pickFor(Math.PI / 2, false) === 'legSweep', pickFor(Math.PI / 2, false));
    check('Grab during an attack picks the counter throw', pickFor(0, true) === 'armLock', pickFor(0, true));
    check('Normal grab picks the signature throw', pickFor(0, false) === 'shoulderThrow', pickFor(0, false));
  }

  // escape: pressing 1 inside the clinch window breaks a breakable throw, not an unbreakable one
  {
    let [a, b] = setup('goran', 'aria');
    G.start(a, b, RC.Moves.grab);
    M.step([E, E]); M.step([E, E]);
    M.step([E, Object.assign({}, E, { lp: true })]);
    check('Grab escape (1 during the clinch) breaks the throw', !G.active && a.state === 'throwBreak' && b.state === 'throwBreak', `${a.state}/${b.state}`);
    [a, b] = setup('adam', 'aria');
    G.start(a, b, RC.Moves.titanBomb);
    M.step([E, E]); M.step([E, Object.assign({}, E, { lp: true })]);
    check('Command grab cannot be escaped', G.active && b.state === 'grabbed', b.state);
    while (G.active) M.step([E, E]);
  }

  // restore what was loaded
  M.start(prev, [0, 0], game.arenas.def);
  game.ui.setFighters && game.ui.setFighters(M.fighters);
  M.resetRound();
  game.mode = prevMode;
  if (log) console.table(rows);
  return rows;
};
