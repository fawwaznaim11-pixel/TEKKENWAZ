/* =====================================================================
 * UIManager — DOM screens (title, setup, controls, pause) and the HUD.
 * Buttons carry data-action attributes; UIManager forwards them to the
 * game's onAction(name) handler, so wiring a new button is one line.
 * ===================================================================== */
RC.UIManager = class {
  constructor(game) {
    this.game = game;
    this.$ = (id) => document.getElementById(id);
    this.screens = ['title', 'setup', 'controls', 'pause', 'results', 'options'];
    // yaw: how each preview model is turned on the select screen; preview: which special is highlighted
    this.selection = { chars: ['aria', 'goran'], outfits: [0, 0], arena: 'underground', yaw: [0.45, -0.45], ready: [false, false], preview: [-1, -1] };
    this.prevScreen = 'title';
    this.bannerTimer = null;

    document.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => this._action(btn.dataset.action));
    });
    this._buildSetup();
    this._buildMoveList();
    this._buildOptions();
  }

  _buildMoveList() {
    const t = this.$('movelist');
    for (const id of RC.MoveListOrder) {
      const m = RC.Moves[id];
      const tr = document.createElement('tr');
      const info = m.level === 'throw' ? 'unblockable' : m.stance ? 'parries high/mid' : `${m.level === 'smid' ? 'mid' : m.level} · ${m.damage} dmg`;
      tr.innerHTML = `<td>${m.name}</td><td><kbd>${m.input}</kbd></td><td class="dim">${info}</td>`;
      t.appendChild(tr);
    }
    // character specials & ultimates
    for (const ch of RC.Characters) {
      const head = document.createElement('tr');
      head.innerHTML = `<th colspan="3">${ch.name}: SPECIALS, COMMANDS &amp; STRINGS</th>`;
      t.appendChild(head);
      for (const key of ['n', 'f', 'd', 'ult']) {
        const m = RC.Moves[ch.moveset[key]];
        const info = m.ultimate ? 'needs full meter · cinematic' : m.level === 'throw' ? 'unbreakable command grab' : `${m.level} · ${m.damage} dmg · ${m.onHit === 'launch' ? 'launcher' : m.onHit === 'bounce' ? 'ground bounce, hits downed foes' : m.onHit}`;
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${m.ultimate ? '<b>' + m.name + '</b>' : m.name}</td><td><kbd>${m.input}</kbd></td><td class="dim">${info}</td>`;
        t.appendChild(tr);
      }
      // this fighter's own command moves and strings
      for (const m of Object.values(RC.Moves).filter(x => x.owner === ch.id)) {
        const tr = document.createElement('tr');
        tr.className = 'movelist-char';
        const effect = m.onHit === 'launch' ? 'launcher' : m.onHit === 'knockdown' ? 'knockdown' : m.onCounter ? 'knockdown on counter' : 'stagger';
        tr.innerHTML = `<td>${m.name}</td><td><kbd>${m.input}</kbd></td><td class="dim">${m.level} · ${m.damage} dmg · ${effect}</td>`;
        t.appendChild(tr);
      }
      for (const s of RC.CharacterStrings[ch.id] || []) {
        const tr = document.createElement('tr');
        tr.className = 'movelist-char';
        tr.innerHTML = `<td class="dim">String</td><td colspan="2"><kbd>${s}</kbd></td>`;
        t.appendChild(tr);
      }
    }
  }

  _action(a) {
    if (this.game.audio) this.game.audio.play('ui');
    // controls & options are overlays: BACK returns to whichever screen opened them
    if (a === 'controls' || a === 'options') {
      this.prevScreen = this.current || 'title';
      if (a === 'options') this._syncOptions();
      this.show(a);
      return;
    }
    if (a === 'back' && (this.current === 'controls' || this.current === 'options')) { this.show(this.prevScreen); return; }
    if (a === 'back') { this.game.onAction('title'); return; }
    if (a === 'opt-reset') { RC.Settings.reset(); this._syncOptions(); return; }
    if (a === 'opt-test') {
      const A = this.game.audio;
      A.play('heavy'); A.play('hurt', { pitch: 0.85 });
      setTimeout(() => A.play('cheer', { big: true }), 150);
      A.announce('Realm Clash');
      return;
    }
    this.game.onAction(a);
  }

  /* ---------------- options screen ---------------- */
  _buildOptions() {
    const S = RC.Settings;
    document.querySelectorAll('[data-opt]').forEach(input => {
      input.addEventListener('input', () => {
        S.set(input.dataset.opt, input.value / 100);
        this._syncOptions();
      });
    });
    document.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.toggle;
        if (k === 'quality') S.set(k, S.data.quality === 'high' ? 'low' : 'high');
        else if (k === 'padSwap') { S.set(k, !S.data[k]); this._renderPick(0); this._renderPick(1); }
        else S.set(k, !S.data[k]);
        this.game.audio.play('ui');
        this._syncOptions();
      });
    });
    const note = this.$('opt-voice-note');
    note.textContent = window.speechSynthesis ? 'The announcer uses your browser\'s built-in voice.' : 'This browser has no speech voice, so the announcer is silent.';
  }

  _syncOptions() {
    const D = RC.Settings.data;
    document.querySelectorAll('[data-opt]').forEach(i => { i.value = Math.round(D[i.dataset.opt] * 100); });
    document.querySelectorAll('[data-val]').forEach(b => { b.textContent = Math.round(D[b.dataset.val] * 100); });
    document.querySelectorAll('[data-toggle]').forEach(btn => {
      const k = btn.dataset.toggle, v = D[k];
      const on = k === 'quality' ? v === 'high' : v;
      btn.querySelector('b').textContent = k === 'quality' ? v.toUpperCase() : k === 'padSwap' ? (v ? 'PAD 1 → P2' : 'PAD 1 → P1') : (v ? 'ON' : 'OFF');
      btn.classList.toggle('on', on);
    });
  }

  show(name) {
    this.current = name;
    for (const s of this.screens) this.$(s).classList.toggle('hidden', s !== name);
    const first = name && this.$(name) && this.$(name).querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  hideScreens() { this.current = null; for (const s of this.screens) this.$(s).classList.add('hidden'); }

  showHUD(on) { this.$('hud').classList.toggle('hidden', !on); }

  /* ---------------- setup screen ---------------- */
  _buildSetup() {
    this._renderPick(0);
    this._renderPick(1);
    const list = this.$('arena-list');
    list.innerHTML = '';
    for (const a of this.game.arenas.list()) {
      const card = document.createElement('div');
      card.className = 'arena-card' + (a.id === this.selection.arena ? ' sel' : '');
      card.style.background = a.swatch;
      card.innerHTML = `<div class="an">${a.name}</div><div class="as">${a.subtitle}</div>`;
      card.addEventListener('click', () => {
        this.selection.arena = a.id;
        list.querySelectorAll('.arena-card').forEach(c => c.classList.remove('sel'));
        card.classList.add('sel');
        this.game.previewArena(a.id);
      });
      list.appendChild(card);
    }
  }

  _renderPick(i) {
    const el = this.$(i === 0 ? 'pick-p1' : 'pick-p2');
    const sel = this.selection;
    const ch = RC.getCharacter(sel.chars[i]);
    const stat = (label, v) => `<div class="stat"><span>${label}</span><div class="track"><div style="width:${v * 10}%"></div></div></div>`;
    const B = RC.Bindings[i === 0 ? 'p1' : 'p2'];
    const k = (a) => `<kbd>${B[a][B[a].length - 1].replace('Key', '').replace('Arrow', '')}</kbd>`;
    const keys = i === 0
      ? `${k('left')}${k('right')} fighter · ${k('up')}${k('down')} outfit · ${k('ssIn')}${k('ssOut')} rotate · ${k('lk')} preview special · ${k('lp')} READY`
      : `←→ fighter · ↑↓ outfit · ${k('ssIn')}${k('ssOut')} rotate · ${k('lk')} preview special · ${k('lp')} READY`;
    const padKeys = this.game.input && this.game.input.padFor(i)
      ? `<div class="padkeys">🎮 stick fighter / outfit · <kbd>□</kbd> READY · <kbd>△</kbd> un-ready · <kbd>✕</kbd> preview · <kbd>L1</kbd><kbd>R1</kbd> rotate · <kbd>SELECT</kbd> arena · <kbd>START</kbd> fight</div>` : '';
    el.classList.toggle('is-ready', sel.ready[i]);
    el.innerHTML = `
      <div class="who">PLAYER ${i + 1}<span class="ready ${sel.ready[i] ? 'on' : ''}" data-ready="1">${sel.ready[i] ? 'READY!' : 'READY?'}</span></div>
      <div class="roster">${RC.Characters.map(c => `<button data-char="${c.id}" class="${c.id === ch.id ? 'sel' : ''}">${c.short || c.name.split(' ')[0]}</button>`).join('')}</div>
      <div class="cname">${ch.name}</div>
      <div class="style">${ch.style}</div>
      <div class="bio">${ch.bio}</div>
      ${stat('STRENGTH', ch.stats.strength)}${stat('SPEED', ch.stats.speed)}${stat('DEFENCE', ch.stats.defence)}
      <div class="outfits">OUTFIT ${ch.outfits.map((o, n) => `<button data-outfit="${n}" class="${n === sel.outfits[i] ? 'sel' : ''}">${o.name}</button>`).join('')}</div>
      <div class="rot">ROTATE <button data-rot="-1">⟲</button><button data-rot="1">⟳</button></div>
      <div class="specials">${RC.UIManager.SPECIAL_KEYS.map((key, n) => {
        const m = RC.Moves[ch.moveset[key]];
        return `<div class="sp ${sel.preview[i] === n ? 'on' : ''}" data-preview="${n}" title="Click to preview"><span>▶ ${m.ultimate ? '<b>ULTIMATE</b> ' : ''}${m.name}</span><kbd>${m.input}</kbd></div>`;
      }).join('')}</div>
      <div class="keys">${keys}</div>${padKeys}`;
    el.querySelectorAll('[data-char]').forEach(b => b.addEventListener('click', () => this.setChar(i, b.dataset.char)));
    el.querySelectorAll('[data-outfit]').forEach(b => b.addEventListener('click', () => this.setOutfit(i, +b.dataset.outfit)));
    el.querySelectorAll('[data-rot]').forEach(b => b.addEventListener('click', () => this.rotate(i, +b.dataset.rot * 0.6)));
    el.querySelectorAll('[data-preview]').forEach(b => b.addEventListener('click', () => this.preview(i, +b.dataset.preview)));
    el.querySelector('[data-ready]').addEventListener('click', () => this.toggleReady(i));
  }

  /* select-screen actions (mouse buttons, keyboard and gamepads all end up here) */
  setChar(i, id) {
    const sel = this.selection;
    if (sel.chars[i] === id) return;
    sel.chars[i] = id;
    sel.outfits[i] = 0;
    sel.ready[i] = false;
    sel.preview[i] = -1;
    this.game.audio.play('select');
    this.game.audio.announce(RC.getCharacter(id).name, { rate: 0.95 });
    this._renderPick(i);
    this.game.previewFighters();
  }
  cycleChar(i, dir) {
    const list = RC.Characters;
    const n = list.findIndex(c => c.id === this.selection.chars[i]);
    this.setChar(i, list[(n + dir + list.length) % list.length].id);
  }
  setOutfit(i, n) {
    const sel = this.selection;
    sel.outfits[i] = n;
    this.game.audio.play('ui');
    this._renderPick(i);
    this.game.previewFighters();
  }
  cycleOutfit(i, dir) {
    const count = RC.getCharacter(this.selection.chars[i]).outfits.length;
    this.setOutfit(i, (this.selection.outfits[i] + dir + count) % count);
  }
  rotate(i, amount) { this.selection.yaw[i] += amount; }
  /** Next / previous arena (controller Select button). */
  cycleArena(dir) {
    const list = this.game.arenas.list();
    const n = list.findIndex(a => a.id === this.selection.arena);
    const a = list[(n + dir + list.length) % list.length];
    this.selection.arena = a.id;
    this.$('arena-list').querySelectorAll('.arena-card').forEach((c, k) => c.classList.toggle('sel', k === list.indexOf(a)));
    this.game.audio.play('ui');
    this.game.previewArena(a.id);
  }
  preview(i, n) {
    const sel = this.selection;
    sel.preview[i] = n;
    const ch = RC.getCharacter(sel.chars[i]);
    this.game.previewSpecial(i, ch.moveset[RC.UIManager.SPECIAL_KEYS[n]]);
    this._renderPick(i);
  }
  previewNext(i) { this.preview(i, (this.selection.preview[i] + 1) % RC.UIManager.SPECIAL_KEYS.length); }
  toggleReady(i) {
    const sel = this.selection;
    sel.ready[i] = !sel.ready[i];
    this.game.audio.play(sel.ready[i] ? 'ready' : 'ui');
    this._renderPick(i);
    if (sel.ready.every(Boolean)) {
      clearTimeout(this.readyT);
      this.readyT = setTimeout(() => { if (this.current === 'setup' && sel.ready.every(Boolean)) this.game.onAction('fight'); }, 650);
    }
  }
  resetSelect(modeLabel) {
    this.selection.ready = [false, false];
    this.selection.preview = [-1, -1];
    this._renderPick(0);
    this._renderPick(1);
    this.$('sel-mode').textContent = modeLabel;
  }

  /* ---------------- HUD ---------------- */
  setFighters(fighters) {
    this.$('p1-name').textContent = fighters[0].character.name;
    this.$('p2-name').textContent = fighters[1].character.name;
    this.resetHealth();
    this.updateMeter(fighters);
  }

  /** Round clock + label under it. */
  updateTimer(match) {
    const t = this.$('timer'), lbl = this.$('timer-label');
    const training = match.rules.training;
    const txt = training ? '∞' : String(match.timeLeft);
    if (t.textContent !== txt) t.textContent = txt;
    t.classList.toggle('low', !training && match.phase === 'fight' && match.timeLeft <= 10);
    const label = training ? 'TRAINING' : match.finalRound ? 'FINAL ROUND' : `ROUND ${match.round}`;
    if (lbl.textContent !== label) { lbl.textContent = label; lbl.classList.toggle('final', match.finalRound && !training); }
  }

  /** Round-win diamonds under each health bar. */
  updatePips(wins, needed = 2, hidden = false) {
    [0, 1].forEach(i => {
      const box = this.$(`p${i + 1}-pips`);
      box.style.visibility = hidden ? 'hidden' : '';
      if (box.children.length !== needed) box.innerHTML = '<i></i>'.repeat(needed);
      // P2's pips fill from the centre outwards, like P1's
      [...box.children].forEach((pip, n) => pip.classList.toggle('won', (i === 0 ? n : needed - 1 - n) < wins[i]));
    });
  }

  /** End-of-match screen: winner, score and per-player stats. */
  showResults(e, fighters) {
    const w = e.winner;
    this.$('res-title').textContent = w ? `${w.character.name} WINS` : 'DRAW';
    this.$('res-score').textContent = `${e.wins[0]} – ${e.wins[1]}`;
    const rows = [
      ['DAMAGE DEALT', s => s.damage],
      ['BEST COMBO', s => s.maxCombo ? `${s.maxCombo} hits` : '-'],
      ['ULTIMATES LANDED', s => s.ultimates],
      ['PERFECT ROUNDS', s => s.perfects],
    ];
    const num = (v) => parseInt(v, 10) || 0;
    this.$('res-stats').innerHTML =
      `<tr><th>${fighters[0].character.name}</th><td class="lbl"></td><th>${fighters[1].character.name}</th></tr>` +
      rows.map(([label, get]) => {
        const a = get(e.stats[0]), b = get(e.stats[1]);
        return `<tr><td class="${num(a) > num(b) ? 'best' : ''}">${a}</td><td class="lbl">${label}</td><td class="${num(b) > num(a) ? 'best' : ''}">${b}</td></tr>`;
      }).join('');
    this.show('results');
  }

  updateMeter(fighters) {
    fighters.forEach((f, i) => {
      const pct = (100 * f.meter / RC.Config.METER_MAX).toFixed(1) + '%';
      const fill = this.$(`p${i + 1}-meter`);
      if (fill.style.width !== pct) fill.style.width = pct;
      const full = f.meterFull;
      if (fill.classList.contains('full') !== full) {
        fill.classList.toggle('full', full);
        this.$(`p${i + 1}-ready`).classList.toggle('show', full);
      }
    });
  }

  /** Ultimate activation overlay: darkened vignette + move name. */
  ultFlash(fighter, move, ms = 900) {
    const el = this.$('ult-flash');
    this.$('ult-who').textContent = fighter.character.name;
    this.$('ult-name').textContent = move.name.toUpperCase();
    el.classList.remove('white');
    el.classList.add('show');
    clearTimeout(this.ultT);
    this.ultT = setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Brief white flash (ultimate finishing blow). */
  whiteFlash() {
    const el = this.$('ult-flash');
    this.$('ult-name').textContent = '';
    this.$('ult-who').textContent = '';
    el.classList.add('show', 'white');
    clearTimeout(this.ultT);
    this.ultT = setTimeout(() => el.classList.remove('show', 'white'), 90);
  }

  /** Final combo readout: hits + total damage. */
  comboEnd(side, hits, damage) {
    const el = this.$(`combo-${side}`);
    el.innerHTML = `<b>${hits}</b> HITS<span class="dmg">${damage} DAMAGE</span>`;
    el.classList.add('show');
    clearTimeout(this['comboT' + side]);
    this['comboT' + side] = setTimeout(() => el.classList.remove('show'), 1800);
  }

  updateHealth(fighters) {
    fighters.forEach((f, i) => {
      const pct = (100 * f.hp / RC.Config.MAX_HP).toFixed(1) + '%';
      const fill = this.$(`p${i + 1}-hp`);
      if (fill.style.width !== pct) {
        fill.style.width = pct;
        this.$(`p${i + 1}-hp-lag`).style.width = pct;
        fill.classList.toggle('low', f.hp < RC.Config.MAX_HP * 0.25);
      }
    });
  }

  resetHealth() {
    for (const id of ['p1-hp', 'p2-hp', 'p1-hp-lag', 'p2-hp-lag']) {
      const el = this.$(id);
      el.style.transition = 'none';
      el.style.width = '100%';
      el.classList.remove('low');
      void el.offsetWidth;
      el.style.transition = '';
    }
  }

  /** Short callout under a player's health bar (COUNTER HIT!, 3 HITS, PARRY!...). */
  popup(side, text, cls = '') {
    const box = this.$(`pop-${side}`);
    const el = document.createElement('div');
    el.className = 'pop ' + cls;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => el.classList.add('out'), 900);
    setTimeout(() => el.remove(), 1300);
  }

  /** Live combo counter for the attacking side; 0 hides it. */
  combo(side, hits) {
    const el = this.$(`combo-${side}`);
    if (hits >= 2) {
      el.innerHTML = `<b>${hits}</b> HITS`;
      el.classList.add('show');
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      clearTimeout(this['comboT' + side]);
      this['comboT' + side] = setTimeout(() => el.classList.remove('show'), 1400);
    }
  }

  banner(text, ms = 1100, gold = false, ko = false) {
    const b = this.$('banner');
    b.textContent = text;
    b.classList.toggle('gold', gold);
    b.classList.toggle('ko', ko);
    b.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => b.classList.remove('show'), ms);
  }

  /** Match intro card: both fighters' names slam in from the sides. */
  vsSplash(fighters, arenaName, ms = 1550) {
    const el = this.$('vs-splash');
    fighters.forEach((f, i) => {
      this.$(`vs-n${i + 1}`).textContent = f.character.name;
      this.$(`vs-s${i + 1}`).textContent = f.character.style;
      el.style.setProperty(`--c${i + 1}`, '#' + new THREE.Color(f.model.outfit.accent).getHexString());
    });
    this.$('vs-arena').textContent = arenaName.toUpperCase();
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.vsT);
    this.vsT = setTimeout(() => el.classList.remove('show'), ms);
  }
  /** Entrance cutscene: cinema bars, HUD hidden, a skip hint. */
  cinema(on) {
    let el = document.getElementById('cinema');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cinema';
      el.innerHTML = '<div class="bar top"></div><div class="bar bottom"><span class="skip">Press any attack button to skip</span></div><div id="ent-card"><div class="ent-style"></div><div class="ent-name"></div><div class="ent-line"></div></div>';
      document.body.appendChild(el);
    }
    el.classList.toggle('show', on);
    this.showHUD(!on);
    this.$('controls-strip').style.visibility = on ? 'hidden' : '';
  }

  /** Lower-third name card for the fighter making their entrance (null hides it). */
  entranceCard(f, caption) {
    const card = document.getElementById('ent-card');
    if (!card) return;
    if (!f) { card.classList.remove('show'); return; }
    card.querySelector('.ent-name').textContent = f.character.name;
    card.querySelector('.ent-style').textContent = caption || (f.index === 0 ? '1P · ' : '2P · ') + f.character.style.toUpperCase();
    card.style.setProperty('--acc', '#' + new THREE.Color(f.model.outfit.accent).getHexString());
    card.classList.toggle('right', f.index === 1);
    card.classList.remove('show'); void card.offsetWidth; card.classList.add('show');
  }

  hideVsSplash() { clearTimeout(this.vsT); this.$('vs-splash').classList.remove('show'); }

  toggleControlsStrip() { this.$('controls-strip').classList.toggle('hidden'); }
  setDebug(on) { this.$('debug').classList.toggle('hidden', !on); }
  debugText(t) { this.$('debug').textContent = t; }
};

/** Order of the specials shown on the select screen (keys into character.moveset). */
RC.UIManager.SPECIAL_KEYS = ['n', 'f', 'd', 'ult'];
