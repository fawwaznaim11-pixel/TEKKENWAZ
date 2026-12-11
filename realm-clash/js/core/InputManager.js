/* =====================================================================
 * InputManager — keyboard + gamepad sampling for two local players.
 * Produces plain {action: bool} objects once per simulation frame.
 * Gamepad 1 -> P1, gamepad 2 -> P2 (merged with that player's keys);
 * Options → CONTROLLERS swaps them, so a lone pad can play P2.
 *
 * Gamepad layout (standard mapping; PlayStation names / Xbox names):
 *   Square / X  = 1 (left punch)     Triangle / Y = 2 (right punch)
 *   Cross / A   = 3 (left kick)      Circle / B   = 4 (right kick)
 *   L1 / LB, R1 / RB  sidestep in / out (right stick up/down too)
 *   L2 / LT  = 1+3 (grab)            R2 / RT      = 3+4 (special)
 *   L3       = 1+2 (ultimate)        R3           = 2+4 (parry)
 *   Start / Menu = pause             stick or D-pad = move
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

  /** All connected pads, in connection order. */
  static pads() {
    const out = [];
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of list) if (p && p.connected) out.push(p);
    return out;
  }

  /** The pad playing as player 0 or 1 (null if none). */
  padFor(player) {
    const swap = RC.Settings && RC.Settings.data.padSwap;
    return RC.InputManager.pads()[swap ? 1 - player : player] || null;
  }

  static btn(pad, i) {
    const b = pad.buttons[i];
    return !!(b && (b.pressed || b.value > 0.5));
  }

  /** Sample the current input for player 0 or 1. */
  sample(playerIndex) {
    const b = RC.Bindings[playerIndex === 0 ? 'p1' : 'p2'];
    const inp = {};
    for (const a of RC.INPUT_ACTIONS) inp[a] = (b[a] || []).some(k => this.keys.has(k));

    const pad = this.padFor(playerIndex);
    if (pad) {
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, ry = pad.axes[3] || 0, dz = 0.45;
      const btn = (i) => RC.InputManager.btn(pad, i);
      inp.left  = inp.left  || ax < -dz || btn(14);
      inp.right = inp.right || ax >  dz || btn(15);
      inp.up    = inp.up    || ay < -dz || btn(12);
      inp.down  = inp.down  || ay >  dz || btn(13);
      inp.ssIn  = inp.ssIn  || btn(4) || ry < -0.6;    // L1 / LB, right stick up
      inp.ssOut = inp.ssOut || btn(5) || ry >  0.6;    // R1 / RB, right stick down
      const l2 = btn(6), r2 = btn(7), l3 = btn(10), r3 = btn(11);
      inp.lp = inp.lp || btn(2) || l2 || l3;           // Square / X
      inp.rp = inp.rp || btn(3) || l3 || r3;           // Triangle / Y
      inp.lk = inp.lk || btn(0) || l2 || r2;           // Cross / A
      inp.rk = inp.rk || btn(1) || r2 || r3;           // Circle / B
    }
    if (!this.enabled) return RC.emptyInput();
    return inp;
  }

  wasPressed(code) { return this.keys.has(code); }
};
