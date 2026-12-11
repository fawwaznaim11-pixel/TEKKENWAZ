/* =====================================================================
 * PadMenu — drives the DOM menus from a game controller.
 * Polled once per rendered frame by RC.Game (also while paused).
 *
 *   Stick / D-pad   move between buttons (spatially), slide volume bars
 *   Cross / A       press the highlighted button
 *   Circle / B      back (Options / Controls close, pause resumes)
 *   Start / Menu    pause / resume a fight · FIGHT! on character select
 *   Select / View   next arena on character select
 * Any connected pad can use the menus. In fights and on the select screen
 * the per-player mapping in InputManager applies instead.
 * ===================================================================== */
RC.PadMenu = class {
  constructor(game) {
    this.game = game;
    this.prev = new Map();          // pad index → previous button snapshot
    this.repeat = new Map();        // pad index → { dir, t } for held-direction auto-repeat
    this.toast = null;

    window.addEventListener('gamepadconnected', (e) => this._notify(e.gamepad, true));
    window.addEventListener('gamepaddisconnected', (e) => this._notify(e.gamepad, false));
    // mouse use hides the controller highlight again
    window.addEventListener('mousemove', () => document.body.classList.remove('pad-nav'));
  }

  _notify(pad, on) {
    const pads = RC.InputManager.pads();
    let who = '';
    if (on) {
      const n = pads.findIndex(p => p.index === pad.index);
      const swap = RC.Settings.data.padSwap;
      who = n === 0 ? (swap ? 'PLAYER 2' : 'PLAYER 1') : n === 1 ? (swap ? 'PLAYER 1' : 'PLAYER 2') : 'MENUS ONLY';
    }
    if (!this.toast) {
      this.toast = document.createElement('div');
      this.toast.id = 'pad-toast';
      document.body.appendChild(this.toast);
    }
    if (this.game.ui.current === 'setup') { this.game.ui._renderPick(0); this.game.ui._renderPick(1); }
    this.toast.textContent = on ? `🎮 CONTROLLER CONNECTED · ${who}` : '🎮 CONTROLLER DISCONNECTED';
    this.toast.classList.add('show');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.toast.classList.remove('show'), 2600);
  }

  /** Snapshot of the buttons this module cares about. */
  _read(pad) {
    const b = (i) => RC.InputManager.btn(pad, i);
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    return {
      up: b(12) || ay < -0.55, down: b(13) || ay > 0.55, left: b(14) || ax < -0.55, right: b(15) || ax > 0.55,
      a: b(0), b: b(1), start: b(9), select: b(8),
    };
  }

  poll() {
    const pads = RC.InputManager.pads();
    for (const pad of pads) {
      const now = this._read(pad);
      const was = this.prev.get(pad.index) || now;
      this.prev.set(pad.index, now);
      const press = (k) => now[k] && !was[k];
      this._handle(pad.index, now, press);
    }
  }

  _handle(id, now, press) {
    const g = this.game, ui = g.ui, cur = ui.current;

    // ---- in a fight: Start pauses (attack buttons skip cutscenes, handled elsewhere) ----
    if (g.mode === 'fight' && !cur) {
      if (press('start')) { g.pause(); this._padNav(); }
      return;
    }
    if (g.mode === 'paused' && cur === 'pause' && press('start')) { g.resume(); return; }

    // ---- character select: players use their own mapping; Start = FIGHT, Select = arena, Circle = back ----
    if (cur === 'setup') {
      if (press('start')) g.onAction('fight');
      if (press('select')) ui.cycleArena(1);
      if (press('b') && !ui.selection.ready.some(Boolean)) g.onAction('title');
      return;
    }
    if (!cur) return;

    // ---- DOM menus ----
    const dir = this._dir(id, now);
    if (dir) this._move(cur, dir);
    if (press('a')) this._activate(cur);
    if (press('b')) {
      if (cur === 'options' || cur === 'controls') ui._action('back');
      else if (cur === 'pause') g.resume();
    }
  }

  /** Direction with auto-repeat while held (first step at once, then every 8 frames after a 22-frame delay). */
  _dir(id, now) {
    const d = now.up ? 'up' : now.down ? 'down' : now.left ? 'left' : now.right ? 'right' : null;
    const r = this.repeat.get(id) || { dir: null, t: 0 };
    if (d !== r.dir) { this.repeat.set(id, { dir: d, t: 0 }); return d; }
    if (!d) return null;
    r.t++;
    if (r.t >= 22 && (r.t - 22) % 8 === 0) return d;
    return null;
  }

  _padNav() { document.body.classList.add('pad-nav'); }

  _items(screen) {
    const root = document.getElementById(screen);
    return [...root.querySelectorAll('button, input[type=range]')].filter(el => el.offsetParent !== null && !el.disabled);
  }

  _move(screen, dir) {
    this._padNav();
    const el = document.activeElement;
    const items = this._items(screen);
    // volume bars slide with left / right
    if (el && el.type === 'range' && items.includes(el) && (dir === 'left' || dir === 'right')) {
      el.value = Math.max(0, Math.min(100, +el.value + (dir === 'right' ? 5 : -5)));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    // the controls page is a long sheet with one button: up / down scrolls it
    if (screen === 'controls' && (dir === 'up' || dir === 'down')) {
      document.getElementById('controls').scrollBy({ top: dir === 'down' ? 140 : -140, behavior: 'smooth' });
      return;
    }
    if (!items.length) return;
    if (!el || !items.includes(el)) { items[0].focus({ preventScroll: false }); return; }
    const next = RC.PadMenu.nearest(el, items, dir);
    if (next) { next.focus(); this.game.audio.play('ui', { volume: 0.4 }); }
  }

  /** The closest item in a direction, favouring ones straight in line. */
  static nearest(from, items, dir) {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 4) continue;
      const score = along + across * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    // wrap around inside a single column / row
    if (!best && items.length > 1) {
      const sorted = items.slice().sort((p, q) => {
        const P = p.getBoundingClientRect(), Q = q.getBoundingClientRect();
        return dir === 'up' || dir === 'down' ? P.top - Q.top : P.left - Q.left;
      });
      best = dir === 'down' || dir === 'right' ? sorted[0] : sorted[sorted.length - 1];
      if (best === from) best = null;
    }
    return best;
  }

  _activate(screen) {
    this._padNav();
    const el = document.activeElement;
    const items = this._items(screen);
    if (el && items.includes(el)) { if (el.tagName === 'BUTTON') el.click(); }
    else if (items[0]) items[0].focus();
  }
};
