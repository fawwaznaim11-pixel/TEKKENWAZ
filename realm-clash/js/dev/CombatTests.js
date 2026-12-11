/* =====================================================================
 * CombatTests — deterministic combat checks run against the real
 * simulation (no rendering involved). Open the game, start a fight with
 * ARIA (P1) vs GORAN (P2), then in the browser console run:
 *     RC.runCombatTests()
 * Each case scripts both players' inputs frame by frame and checks the
 * resulting event log. Results print as a table and are returned.
 * ===================================================================== */
RC.runCombatTests = function () {
  const game = window.game;
  const M = game.match;
  const prevMode = game.mode;
  const prevRules = Object.assign({}, M.rules);
  game.mode = 'paused';                     // stop the live loop from stepping
  // the cases are written for ARIA (P1) vs GORAN (P2): swap them in if another matchup is loaded
  const prevFighters = M.fighters.map(f => [f.character.id, f.model.outfit]);
  const swapped = prevFighters[0][0] !== 'aria' || prevFighters[1][0] !== 'goran';
  if (swapped) M.start(['aria', 'goran'], [0, 0], game.arenas.def);
  const E = RC.emptyInput();

  const run = (p1, p2, dist, frames = 100, setup) => {
    M.resetRound();
    const [a, b] = M.fighters;
    a.pos.set(-dist / 2, 0, 0);
    b.pos.set(dist / 2, 0, 0);
    if (setup) setup(a, b);
    const log = [];
    const seenA = new Set(), seenB = new Set();
    for (let i = 0; i < frames; i++) {
      M.step([Object.assign({}, E, p1(i)), Object.assign({}, E, p2(i))]);
      seenA.add(a.state); seenB.add(b.state);
      for (const e of M.events) {
        if (e.type === 'attackStart' || e.type === 'whoosh') continue;
        let s = e.type;
        if (e.type === 'hit') s += `(${e.attacker.index === 0 ? 'P1' : 'P2'}:${e.move.id}${e.counter ? ',CH' : ''},c${e.combo},d${e.dmg})`;
        if (e.type === 'comboEnd') s += `(${e.hits}h,${e.damage})`;
        if (e.type === 'block') s += `(${e.move.id})`;
        log.push(s);
      }
    }
    return { log: log.join(' '), a, b, seenA, seenB };
  };
  // input helpers (P1 is on the left: forward = right. P2 on the right: back = right)
  const tap = (btns, at = 0, extra = {}) => (i) => {
    const o = Object.assign({}, typeof extra === 'function' ? extra(i) : extra);
    if (i >= at && i < at + 2) btns.forEach(k => { o[k] = true; });
    return o;
  };
  const hold = (o) => () => o;
  const idle = () => ({});
  // Aria: Skybreaker launcher, then jabs while the opponent is in the air
  // Aria: Skybreaker (d+3+4) launcher, then 3 and 2 while the opponent is airborne
  const juggle = (i) => ({ down: i < 3, lk: i < 2 || (i >= 46 && i < 48), rk: i < 2, rp: i >= 60 && i < 62 });

  const cases = [
    ['Light Punch hits',            () => run(tap(['lp']), idle, 1.2), r => /hit\(P1:jab/.test(r.log)],
    ['Heavy Punch hits',            () => run(tap(['rp']), idle, 1.2), r => /hit\(P1:heavyPunch/.test(r.log)],
    ['Left Kick hits',              () => run(tap(['lk']), idle, 1.3), r => /hit\(P1:leftKick/.test(r.log)],
    ['Right Kick hits',             () => run(tap(['rk']), idle, 1.3), r => /hit\(P1:rightKick/.test(r.log)],
    ['Low Attack (sweep) knocks down', () => run(tap(['rk'], 0, { down: true }), idle, 1.3), r => /hit\(P1:sweep/.test(r.log) && /land/.test(r.log)],
    ['Low Kick hits',               () => run(tap(['lk'], 0, { down: true }), idle, 1.2), r => /hit\(P1:lowKick/.test(r.log)],
    ['Crouch Attack hits',          () => run(tap(['lp'], 0, { down: true }), idle, 1.2), r => /hit\(P1:crouchJab/.test(r.log)],
    ['High Attack (f+2) hits',      () => run(tap(['rp'], 0, (i) => ({ right: i < 3 })), idle, 1.3), r => /hit\(P1:highAttack/.test(r.log)],
    ['Jump Attack hits',            () => run((i) => Object.assign({ up: i < 3, right: i < 3 }, i >= 14 && i < 16 ? { lk: true } : {}), idle, 1.6), r => /hit\(P1:jumpKick/.test(r.log)],
    ['Special (Cyclone Heel) hits', () => run(tap(['lk', 'rk']), idle, 1.3), r => /hit\(P1:cycloneHeel/.test(r.log)],
    ['P2 special launches (juggle)', () => run(idle, tap(['lk', 'rk']), 1.2, 30), r => /hit\(P2:forgeUppercut/.test(r.log) && ['juggle', 'knockdown'].includes(r.a.state)],
    // (holding back also walks away, so blocking tests start a little closer)
    ['Stand block stops a high',    () => run(tap(['lp']), hold({ right: true }), 1.0), r => /block\(jab/.test(r.log) && r.b.hp === RC.Config.MAX_HP],
    ['Stand block stops a mid',     () => run(tap(['lk']), hold({ right: true }), 1.05), r => /block\(leftKick/.test(r.log)],
    ['Low hits a standing guard',   () => run(tap(['lk'], 0, { down: true }), hold({ right: true }), 1.2), r => /hit\(P1:lowKick/.test(r.log)],
    ['Low block stops a low',       () => run(tap(['lk'], 0, { down: true }), hold({ right: true, down: true }), 1.2), r => /block\(lowKick/.test(r.log)],
    ['Mid hits a crouching guard',  () => run(tap(['lk']), hold({ right: true, down: true }), 1.3), r => /hit\(P1:leftKick/.test(r.log)],
    ['Crouching ducks a high',      () => run(tap(['rp']), hold({ down: true }), 1.2), r => !/hit|block/.test(r.log)],
    ['Special chips through block', () => run(tap(['lk', 'rk']), hold({ right: true }), 1.0), r => /block\(cycloneHeel/.test(r.log) && r.b.hp < RC.Config.MAX_HP],
    ['Grab connects',               () => run(tap(['lp', 'lk']), idle, 1.0), r => /grab/.test(r.log) && /hit\(P1:grab/.test(r.log)],
    ['Throw swaps sides',           () => run(tap(['lp', 'lk'], 0, { left: true }), idle, 1.0, 110), r => /hit\(P1:throw/.test(r.log) && r.b.pos.x < r.a.pos.x],
    ['Grab can be broken',          () => run(tap(['lp', 'lk']), tap(['lp'], 16), 1.0), r => /throwBreak/.test(r.log) && r.b.hp === RC.Config.MAX_HP],
    ['Crouching ducks a grab',      () => run(tap(['lp', 'lk']), hold({ down: true }), 1.0), r => !/grab/.test(r.log)],
    ['Parry → Counter Attack',      () => run(tap(['lp'], 3), tap(['rp', 'rk']), 1.2), r => /parry/.test(r.log) && /hit\(P2:counterStrike/.test(r.log)],
    // P1's mid kick (14f) lands while P2's high kick (17f) is still starting up
    ['Counter hit on startup',      () => run(tap(['lk'], 0), tap(['rk']), 1.2), r => /hit\(P1:leftKick,CH/.test(r.log)],
    ['High kick whiffs, gets punished', () => run(tap(['lp'], 2), tap(['rk']), 1.2), r => /hit\(P2:rightKick,CH/.test(r.log)],
    ['Chain 1 → 2 combo',           () => run((i) => ({ lp: i < 2, rp: i >= 10 && i < 12 }), idle, 1.1), r => /hit\(P1:jab.*hit\(P1:heavyPunch[^)]*c2,/.test(r.log)],
    ['Chain 3 → 2 combo',           () => run((i) => ({ lk: i < 2, rp: i >= 16 && i < 18 }), idle, 1.2), r => /hit\(P1:leftKick.*hit\(P1:heavyPunch[^)]*c2,/.test(r.log)],
    ['Knockdown → get up',          () => run(tap(['rk'], 0, { down: true }), idle, 1.3, 160), r => r.b.state === 'idle'],
    /* ---------------- Stage 4: specials, combos, meter, ultimates ---------------- */
    ['Flash Step Jab (f+3+4) reaches far', () => run(tap(['lk', 'rk'], 0, (i) => ({ right: i < 3 })), idle, 2.6, 60), r => /hit\(P1:flashStep/.test(r.log)],
    ['Skybreaker (d+3+4) launches',  () => run(tap(['lk', 'rk'], 0, { down: true }), idle, 1.1, 30), r => /hit\(P1:skybreaker/.test(r.log) && r.seenB.has('juggle')],
    ['Juggle combo after a launcher', () => run(juggle, idle, 1.1, 220), r => /comboEnd\((\d+)h/.test(r.log) && +r.log.match(/comboEnd\((\d+)h/)[1] >= 3],
    ['Combo damage is scaled',       () => run(juggle, idle, 1.1, 140), r => {
      // every hit after the first must be worth less than the same move on its own
      const later = [...r.log.matchAll(/hit\(P1:(\w+),c(\d+),d(\d+)\)/g)].filter(m => +m[2] >= 2);
      return later.length >= 2 && later.every(m => +m[3] < Math.round(RC.Moves[m[1]].damage * r.a.dmgOut * r.b.dmgIn));
    }],
    ['Simulation is deterministic',  () => { const x = run(juggle, idle, 1.1, 140).log; const y = run(juggle, idle, 1.1, 140); y.log = y.log === x ? y.log : 'MISMATCH ' + x + ' vs ' + y.log; return y; }, r => !/MISMATCH/.test(r.log)],
    ['Combo end shows hits & damage', () => run((i) => ({ lp: i < 2, rp: i >= 10 && i < 12 }), idle, 1.1), r => /comboEnd\(2h,\d+\)/.test(r.log)],
    ['Anvil Drop hits a downed foe (bounce)', () => run(idle, tap(['lk', 'rk'], 0, { down: true }), 1.0, 40, (a) => { a.forceState('down'); }), r => /hit\(P2:anvilDrop/.test(r.log) && r.seenA.has('juggle')],
    ['Forge Uppercut → juggle → Anvil Drop', () => run(idle, (i) => ({ lk: (i < 2) || (i >= 56 && i < 58), rk: (i < 2) || (i >= 56 && i < 58), down: i >= 54 }), 1.2, 120), r => /hit\(P2:forgeUppercut.*hit\(P2:anvilDrop[^)]*c2,/.test(r.log)],
    ['Iron Embrace catches crouchers', () => run(hold({ down: true }), tap(['lk', 'rk'], 0, (i) => ({ left: i < 3 })), 1.2, 110), r => /grab.*hit\(P2:ironEmbrace/.test(r.log)],
    ['Iron Embrace cannot be broken', () => run(tap(['lp'], 20), tap(['lk', 'rk'], 0, (i) => ({ left: i < 3 })), 1.2, 110), r => /hit\(P2:ironEmbrace/.test(r.log) && !/throwBreak/.test(r.log)],
    ['Wall splat near the wall',     () => run(tap(['rp']), idle, 1.1, 60, (a, b) => { a.pos.x = 4.75; b.pos.x = 5.9; }), r => /wallSplat/.test(r.log) && r.seenB.has('wallSplat')],
    ['Perfect guard (back just in time)', () => run(tap(['lp']), (i) => ({ right: i >= 6 }), 1.0, 40), r => /perfectGuard/.test(r.log) && r.b.hp === RC.Config.MAX_HP],
    ['Holding back early = normal block', () => run(tap(['lp'], 3), hold({ right: true }), 0.95, 40), r => /block\(jab/.test(r.log) && !/perfectGuard/.test(r.log)],
    ['Meter fills when hitting & hit', () => run(tap(['rk']), idle, 1.3, 50), r => r.a.meter > 0 && r.b.meter > 0 && r.a.meter > r.b.meter],
    ['1+2 without meter is not an ultimate', () => run(tap(['lp', 'rp']), idle, 1.2, 60), r => !/ultStart|cineStart/.test(r.log)],
    ['ARIA ultimate: Tempest Rush',  () => run(tap(['lp', 'rp']), idle, 1.8, 420, (a) => { a.meter = 100; }), r => /ultStart.*cineStart.*cineEnd/.test(r.log) && r.b.hp < RC.Config.MAX_HP - 60 && r.a.meter < 5],
    ['GORAN ultimate: Meltdown Finisher', () => run(idle, tap(['lp', 'rp']), 1.6, 420, (a, b) => { b.meter = 100; }), r => /ultStart.*cineStart.*cineEnd/.test(r.log) && r.a.hp < RC.Config.MAX_HP - 55],
    ['Ultimate startup is invincible', () => run(tap(['lp', 'rp']), tap(['lp'], 1), 1.4, 420, (a) => { a.meter = 100; }), r => /cineStart/.test(r.log) && !/hit\(P2/.test(r.log)],
    ['Ultimate can be blocked',      () => run(tap(['lp', 'rp']), hold({ right: true }), 1.6, 200, (a) => { a.meter = 100; }), r => /block\(tempestRush/.test(r.log) && !/cineStart/.test(r.log)],

    ['K.O. at zero health',         () => run(tap(['rp']), idle, 1.2, 60, (a, b) => { b.hp = 5; }), r => /\bko\b/.test(r.log) && r.b.ko],

    // ---- Stage 5: rounds, timer, match flow ----
    ['Round intro: no control until FIGHT!', () => flow((log, step) => {
      M.startMatch();
      for (let i = 0; i < 400 && M.phase !== 'fight'; i++) step({ rp: i % 8 < 2 });
      log.push(`state:${M.fighters[0].state}`);
    }), r => /roundIntro.*fightStart/.test(r.log) && !/attackStart/.test(r.log) && /state:idle/.test(r.log)],
    ['Timer counts down at 60 frames a second', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      const t0 = M.timeLeft;
      for (let i = 0; i < 60; i++) step();
      log.push(`t:${t0}->${M.timeLeft}`);
    }), r => /t:60->59/.test(r.log)],
    ['Time up: more health wins the round', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      M.fighters[1].hp = 100;
      M.timer = 3;
      for (let i = 0; i < 400 && M.round === 1; i++) step();
      log.push(`wins:${M.roundWins} round:${M.round} p2hp:${M.fighters[1].hp}`);
    }), r => /timeUp.*roundResult\(P1,time\)/.test(r.log) && /wins:1,0 round:2 p2hp:180/.test(r.log)],
    ['Time up with equal health is a draw', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      M.timer = 2;
      for (let i = 0; i < 400 && M.round === 1; i++) step();
      log.push(`wins:${M.roundWins}`);
    }), r => /roundResult\(draw,time\)/.test(r.log) && /wins:0,0/.test(r.log)],
    ['K.O. wins the round; meter carries over', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      const [a, b] = M.fighters;
      place(1.2); b.hp = 5; a.meter = 40;
      for (let i = 0; i < 600 && M.round === 1; i++) step(i < 2 ? { rp: true } : {});
      log.push(`wins:${M.roundWins} hp:${a.hp},${b.hp} meter:${Math.round(a.meter)} phase:${M.phase}`);
    }), r => /ko.*roundResult\(P1,ko/.test(r.log) && /wins:1,0 hp:180,180/.test(r.log) && /phase:intro/.test(r.log) && +/meter:(\d+)/.exec(r.log)[1] >= 40],
    ['Perfect round is flagged', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      place(1.2); M.fighters[1].hp = 5;
      for (let i = 0; i < 300 && !M.roundWins[0]; i++) step(i < 2 ? { rp: true } : {});
      log.push(`perfects:${M.stats[0].perfects}`);
    }), r => /roundResult\(P1,ko,perfect\)/.test(r.log) && /perfects:1/.test(r.log)],
    ['Round winner strikes a victory pose', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      place(1.2); M.fighters[1].hp = 5;
      for (let i = 0; i < 200; i++) step(i < 2 ? { rp: true } : {});
      log.push(`p1:${M.fighters[0].state}`);
    }), r => /p1:victory/.test(r.log)],
    ['Best of 3: two round wins end the match', () => flow((log, step) => {
      M.startMatch();
      for (let round = 0; round < 2; round++) {
        toFight(step);
        place(1.2); M.fighters[1].hp = 5;
        for (let i = 0; i < 700 && M.phase !== 'intro' && M.phase !== 'matchEnd'; i++) step(i < 2 ? { rp: true } : {});
      }
      log.push(`phase:${M.phase} wins:${M.roundWins} winner:${M.matchWinner && M.matchWinner.index} dmg:${M.stats[0].damage}`);
    }), r => /matchEnd/.test(r.log) && /phase:matchEnd wins:2,0 winner:0/.test(r.log) && +/dmg:(\d+)/.exec(r.log)[1] > 0],
    ['Match winner gets the victory cutscene, facing the crowd', () => flow((log, step) => {
      M.startMatch();
      M.roundWins = [1, 0];
      toFight(step);
      place(1.2); M.fighters[1].hp = 5;
      const seen = [];
      for (let i = 0; i < 1000 && !(M.phase === 'matchEnd' && M.champFrame >= RC.Victory.LEN); i++) {
        step(i < 2 ? { rp: true } : {});
        for (const e of M.events) if (/^victory/.test(e.type)) seen.push(e.type);
      }
      const w = M.matchWinner, faceCam = Math.abs(RC.M.angleLerp(w.yaw, Math.atan2(-M.R.z, M.R.x), 1) - w.yaw) < 0.2;
      log.push(`winner:${w.index} state:${w.state} ev:${seen.join(',')} faceCam:${faceCam}`);
    }), r => /winner:0 state:champion ev:victoryStart,victoryPose,victoryEnd faceCam:true/.test(r.log)],
    ['Third round is the FINAL ROUND', () => flow((log, step) => {
      M.startMatch();
      M.roundWins = [1, 1]; M.round = 3;
      M.startRound();
      log.push(`final:${M.finalRound}`);
      for (let i = 0; i < 200 && M.phase === 'intro'; i++) step();
    }), r => /final:true/.test(r.log) && /roundIntro\(3,final\)/.test(r.log)],
    ['Clock stops during an ultimate cinematic', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      place(1.8); M.fighters[0].meter = 100;
      let tStart = -1, tEnd = -1;
      for (let i = 0; i < 420; i++) {
        step(i < 2 ? { lp: true, rp: true } : {});
        if (M.events.some(e => e.type === 'cineStart')) tStart = M.timer;
        if (M.events.some(e => e.type === 'cineEnd')) tEnd = M.timer;
      }
      log.push(`clock:${tStart}->${tEnd}`);
    }), r => { const m = /clock:(-?\d+)->(-?\d+)/.exec(r.log); return m && +m[1] > 0 && m[1] === m[2]; }],
    ['Training: no K.O., no clock, health refills', () => flow((log, step) => {
      M.startMatch({ training: true });
      const [a, b] = M.fighters;
      place(1.2); b.hp = 5;
      const t0 = M.timer;
      for (let i = 0; i < 200; i++) step(i < 2 ? { rp: true } : {});
      log.push(`ko:${b.ko} phase:${M.phase} hp:${b.hp} clock:${M.timer === t0}`);
    }), r => /ko:false phase:fight hp:180 clock:true/.test(r.log)],

    // ---- Stage 6: animation & presentation ----
    ['Fighters play their intro until FIGHT!', () => flow((log, step) => {
      M.startMatch();
      step(); log.push(`during:${M.fighters.map(f => f.state)}`);
      toFight(step); log.push(`after:${M.fighters.map(f => f.state)}`);
    }), r => /during:intro,intro/.test(r.log) && /after:idle,idle/.test(r.log)],
    ['Entrance cutscene plays, hands over to ROUND 1, and can be skipped', () => flow((log, step) => {
      M.startMatch({ entrance: true });
      log.push(`p:${M.phase}`);
      for (let i = 0; i < RC.Entrance.total + 5 && M.phase === 'entrance'; i++) step();
      log.push(`after:${M.phase} pos:${M.fighters.map(f => f.pos.x.toFixed(1))}`);
      M.startMatch({ entrance: true });
      for (let i = 0; i < 30; i++) step();
      step({ lp: true });
      log.push(`skip:${M.phase}`);
    }), r => /p:entrance/.test(r.log) && /after:intro pos:-1\.6,1\.6/.test(r.log) && /skip:intro/.test(r.log)],
    ['Time-up loser is left gasping (defeat pose)', () => flow((log, step) => {
      M.startMatch(); toFight(step);
      M.fighters[1].hp = 100; M.timer = 2;
      for (let i = 0; i < 120; i++) step();
      log.push(`p1:${M.fighters[0].state} p2:${M.fighters[1].state}`);
    }), r => /p1:victory p2:defeat/.test(r.log)],
    ['Visual effects never change the fight', () => {
      // the same scripted exchange, with and without the presentation layer running
      const script = (i) => (i < 2 ? { rp: true } : i >= 30 && i < 32 ? { lk: true, rk: true } : i >= 70 && i < 72 ? { lp: true } : {});
      const once = (present) => {
        M.resetRound();
        const [a, b] = M.fighters;
        a.pos.set(-0.6, 0, 0); b.pos.set(0.6, 0, 0);
        for (let i = 0; i < 160; i++) {
          M.step([Object.assign({}, E, script(i)), E]);
          if (present) { game._present(); game.fighterFX.forEach(x => x.onHit({ dmg: 10, heavy: true })); }
        }
        return `${a.pos.x.toFixed(5)},${b.pos.x.toFixed(5)},${b.hp},${b.state}`;
      };
      const plain = once(false), withFx = once(true);
      return { log: `plain:${plain} fx:${withFx}`, same: plain === withFx };
    }, r => r.same],
    ['Options are saved between visits', () => {
      const S = RC.Settings, before = Object.assign({}, S.data);
      S.set('music', 0.25); S.set('trails', false);
      const reloaded = Object.assign({}, S.load());
      Object.keys(before).forEach(k => S.set(k, before[k]));   // put the player's settings back
      return { log: `music:${reloaded.music} trails:${reloaded.trails}` };
    }, r => /music:0.25 trails:false/.test(r.log)],
    ['Every arena has its own music + menu theme', () => {
      const ids = game.arenas.list().map(a => a.id).concat('menu');
      return { log: ids.map(id => `${id}:${!!RC.AudioManager.THEMES[id]}`).join(' ') };
    }, r => !/false/.test(r.log)],
    ['Every matchup: a heavy punch reaches at body contact', () => {
      // bodies pressed together, the pushboxes set the gap: a fighter too wide for their reach can't be hit (or can't hit)
      const ids = RC.Characters.map(c => c.id), out = [];
      try {
        for (const x of ids) for (const y of ids) {
          M.start([x, y], [0, 0], game.arenas.def);
          M.resetRound(); M.phase = 'fight';
          place(0.6);
          for (let i = 0; i < 6; i++) M.step([E, E]);
          let hit = false;
          for (let i = 0; i < 45; i++) { M.step([Object.assign({}, E, i < 2 ? { rp: true } : {}), E]); if (M.events.some(e => e.type === 'hit')) hit = true; }
          if (!hit) out.push(`${x}>${y}:miss`);
        }
      } finally { M.start(['aria', 'goran'], [0, 0], game.arenas.def); }
      return { log: out.join(' ') || 'all connect' };
    }, r => r.log === 'all connect'],

    /* ---- per-fighter command moves, strings and ultimates ---- */
    ['Every command move comes out from its input and connects', () => {
      const out = [];
      const dirIn = { f: { right: true }, b: { left: true }, d: { down: true }, df: { down: true, right: true }, db: { down: true, left: true } };
      const btn = { 1: 'lp', 2: 'rp', 3: 'lk', 4: 'rk' };
      try {
        for (const ch of RC.Characters) {
          for (const m of Object.values(RC.Moves).filter(x => x.owner === ch.id && x.cmd)) {
            const [d, b] = m.cmd.split('+');
            for (const dist of [0.6, 1.1]) {
              M.start([ch.id, 'goran'], [0, 0], game.arenas.def);
              M.resetRound(); M.phase = 'fight';
              place(dist);
              for (let i = 0; i < 6; i++) M.step([E, E]);
              let started = false, hit = false;
              for (let i = 0; i < 70; i++) {
                const inp = Object.assign({}, E, i < 4 ? dirIn[d] : {}, i >= 1 && i < 3 ? { [btn[b]]: true } : {});
                M.step([inp, E]);
                for (const e of M.events) {
                  if (e.type === 'attackStart' && e.move.id === m.id) started = true;
                  if (e.type === 'hit' && e.move.id === m.id) hit = true;
                }
              }
              if (!started) out.push(`${m.id}:no-start`);
              else if (!hit) out.push(`${m.id}@${dist}:miss`);
            }
          }
        }
      } finally { M.start(['aria', 'goran'], [0, 0], game.arenas.def); }
      return { log: out.join(' ') || 'all connect' };
    }, r => r.log === 'all connect'],
    ['Every fighter string chains into its own follow-up', () => {
      const out = [];
      const btnOf = { jab: 'lp', heavyPunch: 'rp', leftKick: 'lk', rightKick: 'rk' };
      const dirIn = { f: { right: true }, b: { left: true }, d: { down: true }, df: { down: true, right: true }, db: { down: true, left: true } };
      const num = { 1: 'lp', 2: 'rp', 3: 'lk', 4: 'rk' };
      try {
        for (const ch of RC.Characters) {
          const pairs = [];
          for (const [op, ch2] of Object.entries(RC.CharacterChains[ch.id] || {})) for (const [b, nx] of Object.entries(ch2)) pairs.push([op, b, nx]);
          for (const m of Object.values(RC.Moves).filter(x => x.owner === ch.id && x.cmd && x.chains)) for (const [b, nx] of Object.entries(m.chains)) pairs.push([m.id, b, nx]);
          for (const [op, b, nx] of pairs) {
            M.start([ch.id, 'goran'], [0, 0], game.arenas.def);
            M.resetRound(); M.phase = 'fight';
            place(1.0);
            for (let i = 0; i < 6; i++) M.step([E, E]);
            const om = RC.Moves[op];
            const [d, ob] = om.cmd ? om.cmd.split('+') : ['', null];
            const first = ob ? num[ob] : btnOf[op];
            const log = [];
            for (let i = 0; i < 90; i++) {
              const inp = Object.assign({}, E, i < 4 && d ? dirIn[d] : {}, i >= 1 && i < 3 ? { [first]: true } : {}, i >= 7 && i < 9 ? { [b]: true } : {});
              M.step([inp, E]);
              for (const e of M.events) if (e.type === 'hit') log.push(`${e.move.id}:c${e.combo}`);
            }
            if (!log.includes(`${op}:c1`) || !log.includes(`${nx}:c2`)) out.push(`${ch.id} ${op}>${nx} [${log.join(',')}]`);
          }
        }
      } finally { M.start(['aria', 'goran'], [0, 0], game.arenas.def); }
      return { log: out.join(' ') || 'all chain' };
    }, r => r.log === 'all chain'],
    ['Every ultimate plays its own cinematic', () => {
      const out = [];
      try {
        for (const ch of RC.Characters) {
          M.start([ch.id, 'goran'], [0, 0], game.arenas.def);
          M.resetRound(); M.phase = 'fight';
          place(1.6);
          for (let i = 0; i < 6; i++) M.step([E, E]);
          M.fighters[0].meter = 100;
          let end = false, dealt = 0;
          // (M.start puts the match in training, which refills health: add up the hits instead)
          for (let i = 0; i < 480; i++) {
            M.step([Object.assign({}, E, i < 2 ? { lp: true, rp: true } : {}), E]);
            for (const e of M.events) { if (e.type === 'cineEnd') end = true; if (e.type === 'hit' && e.attacker.index === 0) dealt += e.dmg; }
          }
          if (!end || dealt < 45) out.push(`${ch.id}:${end ? 'end' : 'no-end'},${dealt}dmg`);
        }
      } finally { M.start(['aria', 'goran'], [0, 0], game.arenas.def); }
      return { log: out.join(' ') || 'all ultimates' };
    }, r => r.log === 'all ultimates'],
    ['No two fighters share a special or ultimate', () => {
      const seen = {}, dup = [];
      for (const ch of RC.Characters) for (const k of ['n', 'f', 'd', 'ult']) {
        const id = ch.moveset[k];
        if (seen[id]) dup.push(`${id}:${seen[id]}+${ch.id}`); else seen[id] = ch.id;
      }
      return { log: dup.join(' ') || 'all unique' };
    }, r => r.log === 'all unique'],
  ];

  // ---- helpers for the match-flow tests ----
  function place(dist) {
    const [a, b] = M.fighters;
    a.pos.set(-dist / 2, 0, 0); b.pos.set(dist / 2, 0, 0);
  }
  function toFight(step) { for (let i = 0; i < 400 && M.phase !== 'fight'; i++) step(); }
  function flow(body) {
    const log = [];
    const step = (p1 = {}) => {
      M.step([Object.assign({}, E, p1), E]);
      for (const e of M.events) {
        let s = e.type;
        if (e.type === 'roundResult') s += `(${e.draw ? 'draw' : 'P' + (e.winner.index + 1)},${e.how}${e.perfect ? ',perfect' : ''})`;
        if (e.type === 'roundIntro') s += `(${e.round}${e.final ? ',final' : ''})`;
        if (['roundStart', 'roundIntro', 'fightStart', 'timeUp', 'roundResult', 'matchEnd', 'ko', 'attackStart', 'cineStart', 'cineEnd'].includes(e.type)) log.push(s);
      }
    };
    body(log, step);
    return { log: log.join(' ') };
  }

  const results = cases.map(([name, fn, check]) => {
    // the combat cases run on a clean sandbox round: no clock, K.O. allowed
    M.rules = { winsNeeded: 2, time: 0, training: false };
    M.round = 1; M.roundWins = [0, 0];
    let r, pass = false, err = '';
    try { r = fn(); pass = !!check(r); } catch (e) { err = e.message; }
    return { test: name, pass: pass ? 'PASS' : 'FAIL', log: err || (r && r.log) || '' };
  });

  // leave a fresh match behind (a full versus match if we were mid-fight)
  if (swapped) {
    M.start(prevFighters.map(p => p[0]), prevFighters.map(p => RC.getCharacter(p[0]).outfits.indexOf(p[1])), game.arenas.def);
    game.ui.setFighters(M.fighters);
  }
  if (prevMode === 'fight') { M.startMatch(prevRules); game.ui.resetHealth(); game.ui.updatePips(M.roundWins, M.rules.winsNeeded, M.rules.training); }
  else { M.resetRound(); M.rules = prevRules; }
  game.mode = prevMode;
  console.table(results);
  const failed = results.filter(r => r.pass === 'FAIL').length;
  console.log(`${results.length - failed}/${results.length} combat tests passed`);
  return results;
};
