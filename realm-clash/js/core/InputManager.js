/* =====================================================================
 * InputManager — keyboard + gamepad sampling for two local players.
 * Produces plain {action: bool} objects once per simulation frame.
 * Gamepad 0 -> P1, gamepad 1 -> P2 (merged with that player's keys).
 * ===================================================================== */
RC.InputManager = class {
  constructor() {
    this.keys = new Set();
    this.enabled = true;

    // every bound key, so we can stop the browser scrolling on arrows etc.
    this.gameKeys = new Set();
    for (const p of ['p1', 'p2']) {
      for (const a of RC.INPUT_ACTIONS) (RC.Bindings[p][a] || []).forEach(k => this.gameKeys.add(k));
    }

    window.addEventListener('keydown', (e) => {
      if (this.gameKeys.has(e.code) && this.enabled) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    // releasing keys while the tab is unfocused would otherwise leave them stuck
    window.addEventListener('blur', () => this.keys.clear());
  }

  _gamepad(index) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let n = 0;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (n === index) return p;
      n++;
    }
    return null;
  }

  /** Sample the current input for player 0 or 1. */
  sample(playerIndex) {
    const b = RC.Bindings[playerIndex === 0 ? 'p1' : 'p2'];
    const inp = {};
    for (const a of RC.INPUT_ACTIONS) inp[a] = (b[a] || []).some(k => this.keys.has(k));

    const pad = this._gamepad(playerIndex);
    if (pad) {
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, dz = 0.45;
      const btn = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      inp.left  = inp.left  || ax < -dz || btn(14);
      inp.right = inp.right || ax >  dz || btn(15);
      inp.up    = inp.up    || ay < -dz || btn(12);
      inp.down  = inp.down  || ay >  dz || btn(13);
      inp.ssIn  = inp.ssIn  || btn(4);   // LB
      inp.ssOut = inp.ssOut || btn(5);   // RB
      inp.lp = inp.lp || btn(2);         // X / Square
      inp.rp = inp.rp || btn(3);         // Y / Triangle
      inp.lk = inp.lk || btn(0);         // A / Cross
      inp.rk = inp.rk || btn(1);         // B / Circle
    }
    if (!this.enabled) return RC.emptyInput();
    return inp;
  }

  wasPressed(code) { return this.keys.has(code); }
};
