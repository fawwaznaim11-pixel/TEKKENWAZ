/* =====================================================================
 * ComboSystem — tracks every combo a fighter is suffering:
 *  - hit count and total damage
 *  - damage scaling (each extra hit is worth less: Config.COMBO_SCALING)
 *  - juggle decay (each air hit pops the victim a little lower, so air
 *    combos always end)
 *  - wall-splat limits
 *  - combo end detection → 'comboEnd' event (final hits / damage readout)
 * CombatSystem asks it how much a hit is worth; it never applies damage.
 * ===================================================================== */
RC.ComboSystem = class {
  constructor(match) {
    this.match = match;
    this.state = [this._blank(), this._blank()];  // indexed by the victim
  }

  _blank() {
    return { hits: 0, damage: 0, airHits: 0, wallHits: 0, wallUsed: false, attacker: null, counter: false };
  }

  reset() { this.state = [this._blank(), this._blank()]; }

  /** Is this fighter currently in a combo (i.e. the next hit would continue it)? */
  inCombo(def) {
    return this.state[def.index].hits > 0 && RC.ComboSystem.COMBO_STATES.includes(def.state);
  }

  /**
   * Register a landed hit and return what it is worth.
   * @returns {{ scale:number, hits:number, pop:number }}
   */
  register(att, def, counter, airborne) {
    const C = RC.Config;
    let s = this.state[def.index];
    if (!this.inCombo(def)) {
      s = this.state[def.index] = this._blank();
      s.counter = counter;
    }
    s.attacker = att;
    s.hits++;
    if (airborne) s.airHits++;
    const tbl = C.COMBO_SCALING;
    const scale = tbl[Math.min(s.hits - 1, tbl.length - 1)];
    const pop = Math.max(C.JUGGLE_MIN, 1 - (s.airHits - 1) * C.JUGGLE_DECAY);
    def.comboCount = s.hits;
    return { scale, hits: s.hits, pop };
  }

  addDamage(def, dmg) { this.state[def.index].damage += dmg; }

  /** A wall splat is allowed once per combo. */
  canWallSplat(def) { return !this.state[def.index].wallUsed; }
  markWallSplat(def) { const s = this.state[def.index]; s.wallUsed = true; s.wallHits = 0; }
  /** Count a hit on a splatted fighter; false once the limit is reached (they drop). */
  wallHit(def) { const s = this.state[def.index]; s.wallHits++; return s.wallHits < RC.Config.WALL_SPLAT_HITS; }

  /** Called once per sim frame after combat: finish combos whose victim recovered. */
  update(fighters) {
    for (const f of fighters) {
      const s = this.state[f.index];
      if (s.hits === 0 || RC.ComboSystem.COMBO_STATES.includes(f.state)) continue;
      if (s.hits >= 2) {
        this.match.events.push({ type: 'comboEnd', attacker: s.attacker, defender: f, hits: s.hits, damage: Math.round(s.damage) });
      }
      this.state[f.index] = this._blank();
      f.comboCount = 0;
    }
  }
};

/** States in which a fighter cannot act, so further hits continue the combo. */
RC.ComboSystem.COMBO_STATES = ['hitstun', 'juggle', 'knockdown', 'wallSplat', 'down', 'grabbed'];
