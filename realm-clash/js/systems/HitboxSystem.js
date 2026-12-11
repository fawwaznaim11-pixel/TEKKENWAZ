/* =====================================================================
 * HitboxSystem — hurtboxes (where a fighter can be hit) as spheres
 * attached to skeleton bones. Stage 3 adds attack hitboxes that are
 * tested against these, never against the visual meshes.
 * Press F3 in game to visualise them.
 * ===================================================================== */
RC.HitboxSystem = class {
  // bone, radius, local offset along the bone, zone (high/mid/low)
  static HURTBOXES = [
    { bone: 'head',   r: 0.13, off: [0, 0.11, 0],  zone: 'high' },
    // fills the gap between head and chest, where a taller fighter's straight punches arrive
    { bone: 'neck',   r: 0.1,  off: [0, 0.04, 0],  zone: 'high' },
    { bone: 'chest',  r: 0.19, off: [0, 0.16, 0],  zone: 'mid' },
    { bone: 'spine',  r: 0.16, off: [0, 0.06, 0],  zone: 'mid' },
    { bone: 'hips',   r: 0.16, off: [0, 0, 0],     zone: 'mid' },
    { bone: 'thighL', r: 0.1,  off: [0, -0.22, 0], zone: 'low' },
    { bone: 'thighR', r: 0.1,  off: [0, -0.22, 0], zone: 'low' },
    { bone: 'shinL',  r: 0.08, off: [0, -0.25, 0], zone: 'low' },
    { bone: 'shinR',  r: 0.08, off: [0, -0.25, 0], zone: 'low' },
  ];

  constructor(scene) {
    this.scene = scene;
    this.debug = false;
    this.debugGroup = new THREE.Group();
    this.debugGroup.visible = false;
    scene.add(this.debugGroup);
    this.entries = []; // {fighter, boxes:[{def, world:Vector3, r, mesh}]}
    this._tmp = new THREE.Vector3();
  }

  register(fighter) {
    const colors = { high: 0xff4060, mid: 0xffc040, low: 0x40c0ff };
    const boxes = RC.HitboxSystem.HURTBOXES.map(def => {
      const r = def.r * fighter.character.build.height;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 8),
        new THREE.MeshBasicMaterial({ color: colors[def.zone], wireframe: true, transparent: true, opacity: 0.6, depthTest: false })
      );
      mesh.scale.setScalar(r);
      mesh.renderOrder = 999;
      this.debugGroup.add(mesh);
      return { def, world: new THREE.Vector3(), r, mesh };
    });
    this.entries.push({ fighter, boxes });
  }

  clear() {
    this.debugGroup.children.slice().forEach(m => { m.geometry.dispose(); m.material.dispose(); this.debugGroup.remove(m); });
    this.entries = [];
    this.attackMeshes = null;
  }

  /** Debug-draw live attack hitboxes (solid red while active, faint during startup). */
  drawAttacks(fighters) {
    if (!this.debug) return;
    if (!this.attackMeshes) {
      this.attackMeshes = [];
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8),
          new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5, depthTest: false }));
        m.renderOrder = 1000;
        this.debugGroup.add(m);
        this.attackMeshes.push(m);
      }
    }
    let n = 0;
    for (const f of fighters) {
      if (f.state !== 'attack') continue;
      for (const hb of f.move.hitbox) {
        if (n >= this.attackMeshes.length) break;
        const m = this.attackMeshes[n++];
        m.position.set(hb.off[0], hb.off[1], hb.off[2]);
        f.model.bones[hb.bone].localToWorld(m.position);
        m.scale.setScalar(hb.r * f.character.build.height);
        m.material.opacity = f.attackActive ? 0.65 : 0.15;
        m.visible = true;
      }
    }
    for (; n < this.attackMeshes.length; n++) this.attackMeshes[n].visible = false;
  }

  toggleDebug() { this.debug = !this.debug; this.debugGroup.visible = this.debug; return this.debug; }

  /** Recompute world positions after animation has posed the skeleton. */
  update() {
    for (const e of this.entries) {
      e.fighter.model.root.updateMatrixWorld(true);
      for (const b of e.boxes) {
        const bone = e.fighter.model.bones[b.def.bone];
        b.world.set(b.def.off[0], b.def.off[1], b.def.off[2]);
        bone.localToWorld(b.world);
        b.mesh.position.copy(b.world);
      }
    }
  }

  /** Sphere-vs-hurtbox query used by Stage 3 attacks. Returns the zone hit, or null. */
  query(fighter, center, radius) {
    const e = this.entries.find(x => x.fighter === fighter);
    if (!e) return null;
    for (const b of e.boxes) {
      if (b.world.distanceTo(center) <= b.r + radius) return b.def.zone;
    }
    return null;
  }
};
