/* =====================================================================
 * Settings — player options (volumes, effects toggles, graphics quality),
 * saved in localStorage so they survive a reload. Presentation only:
 * nothing here changes the simulation, so two players with different
 * settings still play the exact same fight online.
 * ===================================================================== */
RC.Settings = {
  KEY: 'realmclash.settings.v1',
  DEFAULTS: {
    master: 0.8, music: 0.6, sfx: 0.9, ambience: 0.6, voice: 0.8,
    shake: true,        // camera shake on impacts
    flash: true,        // white hit flash on fighters and screen flashes
    trails: true,       // limb trails and afterimages
    quality: 'high',    // high: shadows + full resolution · low: faster on weak GPUs
    padSwap: false,     // true: the first controller plays P2 (keyboard P1 + one pad)
  },
  data: null,
  listeners: [],

  load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { saved = {}; }
    this.data = Object.assign({}, this.DEFAULTS);
    for (const k of Object.keys(this.DEFAULTS)) {
      if (k in saved && typeof saved[k] === typeof this.DEFAULTS[k]) this.data[k] = saved[k];
    }
    return this.data;
  },

  set(key, value) {
    if (!(key in this.DEFAULTS)) return;
    this.data[key] = value;
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* private mode: settings just won't persist */ }
    this.listeners.forEach(fn => fn(key, value));
  },

  reset() {
    for (const k of Object.keys(this.DEFAULTS)) this.set(k, this.DEFAULTS[k]);
  },

  onChange(fn) { this.listeners.push(fn); },
};
RC.Settings.load();
