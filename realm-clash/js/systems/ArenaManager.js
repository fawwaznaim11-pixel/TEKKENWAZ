/* =====================================================================
 * ArenaManager — loads/unloads arenas registered in RC.Arenas.
 * An arena definition provides: id, name, subtitle, swatch (CSS for the
 * menu card), bounds ({type:'circle',r} | {type:'box',hx,hz}) and
 * build(scene) → { group, update(frame) }. Optional:
 *   env        — colours for image-based lighting (ArenaKit.environment)
 *   camBounds  — where the camera may stand ({type:'circle',r} | {type:'box',hx,hz,zMin})
 *
 * Also keeps the view clear: any scenery piece that comes between the
 * camera and a fighter (cage panels, posts, pillars, lamps, props) fades
 * out smoothly and comes back once it no longer blocks the shot. Purely
 * visual: no gameplay object is touched.
 * ===================================================================== */
RC.ArenaManager = class {
  constructor(scene) {
    this.scene = scene;
    this.current = null;
    this.def = null;
    this.t = 0;
    this.fadeables = [];
    this.env = null;
  }

  list() { return ['underground', 'rooftop', 'temple'].map(id => RC.Arenas[id]).filter(Boolean); }

  load(id) {
    this.unload();
    const def = RC.Arenas[id] || this.list()[0];
    this.def = def;
    this.current = def.build(this.scene);
    this.scene.add(this.current.group);
    // image-based lighting for believable reflections on skin, leather, metal and floors
    this.env = def.env ? RC.ArenaKit.environment(RC.renderer, def.env) : null;
    this.scene.environment = this.env ? this.env.texture : null;
    // the set reflects its surroundings more softly than the fighters do, so floors don't wash out
    this.current.group.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.isMeshStandardMaterial && m.envMapIntensity === 1) m.envMapIntensity = def.envSet !== undefined ? def.envSet : 0.45; });
    RC.ArenaManager.camBounds = def.camBounds || null;
    this._collectFadeables();
    return def;
  }

  unload() {
    if (!this.current) return;
    this.scene.remove(this.current.group);
    this.current.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => {
        for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]) m[k].dispose();
        m.dispose();
      });
    });
    if (this.env) { this.env.dispose(); this.env = null; }
    this.scene.environment = null;
    this.fadeables = [];
    this.current = null;
  }

  /* ---------------- keeping the fighters in view ---------------- */

  /** Every small-to-medium solid prop can fade. Huge pieces (floors, sky, walls,
   * crowds, skyline) never block the fighting line in practice, and are skipped.
   * A Group flagged userData.fadeGroup (a pillar, a statue) fades as one unit. */
  _collectFadeables() {
    this.fadeables = [];
    const root = this.current.group;
    root.updateMatrixWorld(true);
    const taken = new Set();
    const item = (o) => {
      o.material = o.material.clone();          // own copy, so fading one post doesn't fade them all (textures stay shared)
      taken.add(o);
      return { mesh: o, baseTransparent: o.material.transparent, baseOpacity: o.material.opacity, baseDepthWrite: o.material.depthWrite, baseAlphaTest: o.material.alphaTest };
    };
    const solid = (o) => o.isMesh && !o.isInstancedMesh && !o.userData.noFade && !Array.isArray(o.material);
    const sphere = new THREE.Sphere();
    // groups first
    root.traverse((g) => {
      if (!g.userData.fadeGroup) return;
      const meshes = [];
      g.traverse(o => { if (solid(o)) meshes.push(o); });
      if (!meshes.length) return;
      new THREE.Box3().setFromObject(g).getBoundingSphere(sphere);
      this.fadeables.push({ items: meshes.map(item), center: sphere.center.clone(), r: sphere.radius, op: 1 });
    });
    root.traverse((o) => {
      if (!solid(o) || taken.has(o)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const s = new THREE.Vector3();
      o.getWorldScale(s);
      const r = o.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z);
      if (r > 6.5) return;
      const center = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      this.fadeables.push({ items: [item(o)], center, r, op: 1 });
    });
  }

  /** Fade scenery that sits between the camera and either fighter. Call before rendering. */
  occlude(camera, fighters) {
    if (!this.fadeables.length) return;
    const cam = camera.position;
    const targets = [];
    for (const f of fighters || []) {
      if (!f) continue;
      const h = f.character ? f.character.build.height : 1;
      targets.push(f.pos.clone().setY(f.pos.y + 0.35), f.pos.clone().setY(f.pos.y + 1.1 * h), f.pos.clone().setY(f.pos.y + 1.65 * h));
    }
    if (!targets.length) return;
    const seg = new THREE.Vector3(), rel = new THREE.Vector3();
    for (const F of this.fadeables) {
      let block = F.center.distanceTo(cam) < F.r + 0.3;          // camera inside the prop
      for (let i = 0; i < targets.length && !block; i++) {
        seg.subVectors(targets[i], cam);
        const t = rel.subVectors(F.center, cam).dot(seg) / seg.lengthSq();
        if (t <= 0 || t >= 0.96) continue;                           // behind the camera, or behind the fighter
        if (rel.addScaledVector(seg, -t).length() < F.r * 0.9 + 0.22) block = true;
      }
      const target = block ? 0.1 : 1;
      if (Math.abs(F.op - target) < 0.002) continue;
      F.op += (target - F.op) * (block ? 0.22 : 0.08);              // quick to clear the view, gentle to return
      const fading = F.op < 0.985;
      for (const it of F.items) {
        const mat = it.mesh.material;
        mat.transparent = it.baseTransparent || fading;
        mat.opacity = it.baseOpacity * F.op;
        mat.depthWrite = fading ? false : it.baseDepthWrite;
        // cut-out materials (chain-link) lower their cut-off with the fade so the wires thin out instead of popping
        if (it.baseAlphaTest > 0) mat.alphaTest = Math.max(0.01, it.baseAlphaTest * F.op);
        // fully out of the way at the bottom of the fade (thin bright wires still read at 10%)
        it.mesh.visible = F.op > 0.16;
      }
    }
  }
  /** Crowd excitement 0..1 (big hits, K.O.s); the crowd animation reads it. */
  excite(amount) { RC.ArenaManager.hype = Math.min(1, RC.ArenaManager.hype + amount); }

  update() {
    this.t++;
    RC.ArenaManager.hype *= 0.988;
    if (this.current) this.current.update(this.t);
  }
};

RC.ArenaManager.hype = 0;
