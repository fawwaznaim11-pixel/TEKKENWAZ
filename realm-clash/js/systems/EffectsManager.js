/* =====================================================================
 * EffectsManager — impact visuals: hit sparks, shock rings, debris
 * particles, block flashes, dust puffs on knockdowns. Pooled meshes, all
 * additive-blended and unaffected by fog/tone mapping so they pop.
 * Stage 6 adds impact lights (a small pool of point lights that are always
 * in the scene, so no shader recompiles), sweat spray, dash dust, floor
 * cracks from slams and the K.O. burst. Limb trails and afterimages live in
 * FighterFX.
 * ===================================================================== */
RC.EffectsManager = class {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.live = [];

    this.starTex = this._starTexture();
    this.glowTex = this._glowTexture();
    this.crackTex = this._crackTexture();

    // impact lights: created once with zero intensity, then flashed on hits
    this.lights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 5, 2);
      l.userData.t = 0;
      scene.add(l);
      this.lights.push(l);
    }
    this.lightIndex = 0;
    this.decals = [];
  }

  /** Brief burst of coloured light at an impact point. */
  flashLight(point, color, intensity = 3, frames = 10) {
    const l = this.lights[this.lightIndex++ % this.lights.length];
    // lift it off the body so it lights the scene around the impact instead of blowing out one spot
    l.position.copy(point);
    l.position.y += 0.7;
    intensity *= 0.4;
    l.color.set(color);
    l.userData = { t: frames, life: frames, peak: intensity };
    l.intensity = intensity;
  }

  _crackTexture() {
    return this._canvas(256, (x, s) => {
      x.translate(s / 2, s / 2);
      x.strokeStyle = 'rgba(255,255,255,0.95)';
      x.lineCap = 'round';
      // jagged radial cracks with a few branches
      for (let i = 0; i < 11; i++) {
        let a = (i / 11) * Math.PI * 2 + Math.random() * 0.3, r = 8, px = 0, py = 0;
        x.lineWidth = 5;
        x.beginPath(); x.moveTo(0, 0);
        while (r < s * 0.46) {
          r += 10 + Math.random() * 16; a += (Math.random() - 0.5) * 0.5;
          px = Math.cos(a) * r; py = Math.sin(a) * r;
          x.lineTo(px, py);
          x.lineWidth = Math.max(1, x.lineWidth * 0.85);
          if (Math.random() < 0.18) { x.stroke(); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a + 0.9) * 22, py + Math.sin(a + 0.9) * 22); x.stroke(); x.beginPath(); x.moveTo(px, py); }
        }
        x.stroke();
      }
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 40);
      g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 40, 0, Math.PI * 2); x.fill();
    });
  }

  /** Dark cracked crater left on the floor by a slam; fades out over a few seconds. */
  crack(point, size = 2.4) {
    const mat = new THREE.MeshBasicMaterial({ map: this.crackTex, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false });
    const glowMat = new THREE.MeshBasicMaterial({ map: this.crackTex, color: 0xff7a20, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, toneMapped: false, fog: false });
    const geo = new THREE.PlaneGeometry(size, size);
    const dark = new THREE.Mesh(geo, mat), glow = new THREE.Mesh(geo, glowMat);
    for (const m of [dark, glow]) {
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.random() * Math.PI * 2;
      m.position.set(point.x, 0.02, point.z);
      m.renderOrder = 5;
      this.group.add(m);
    }
    glow.rotation.z = dark.rotation.z;
    this.decals.push({ dark, glow, geo, t: 0, life: 300 });
    if (this.decals.length > 4) this._removeDecal(0);
  }
  _removeDecal(i) {
    const d = this.decals[i];
    this.group.remove(d.dark, d.glow);
    d.geo.dispose(); d.dark.material.dispose(); d.glow.material.dispose();
    this.decals.splice(i, 1);
  }

  _canvas(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    return new THREE.CanvasTexture(c);
  }
  _starTexture() {
    return this._canvas(128, (x, s) => {
      x.translate(s / 2, s / 2);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      for (let i = 0; i < 8; i++) {
        x.rotate(Math.PI / 4);
        x.beginPath(); x.moveTo(0, -4); x.lineTo(s * (i % 2 ? 0.28 : 0.5), 0); x.lineTo(0, 4); x.fill();
      }
      x.beginPath(); x.arc(0, 0, s * 0.16, 0, Math.PI * 2); x.fill();
    });
  }
  _glowTexture() {
    return this._canvas(64, (x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    });
  }

  _sprite(tex, color, size) {
    const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
    const s = new THREE.Sprite(mat);
    s.scale.setScalar(size);
    s.renderOrder = 1000;
    return s;
  }

  /** kind: hit | heavy | counter | block | parry | dust */
  spawn(kind, point, opts = {}) {
    const P = {
      hit:     { color: 0xffe0a0, size: 0.55, ring: 0xffffff, sparks: 10, life: 12 },
      heavy:   { color: 0xffb060, size: 0.9,  ring: 0xffd080, sparks: 18, life: 16 },
      counter: { color: 0xff6a2a, size: 1.2,  ring: 0xff4020, sparks: 26, life: 20 },
      block:   { color: 0x60c0ff, size: 0.6,  ring: 0x80d0ff, sparks: 8,  life: 12 },
      parry:   { color: 0xfff060, size: 1.1,  ring: 0xffffff, sparks: 20, life: 18 },
      dust:    { color: 0x9a8a78, size: 0.9,  ring: null,     sparks: 14, life: 26, dust: true },
      perfect: { color: 0xffffff, size: 1.0,  ring: 0x9ff0ff, sparks: 16, life: 18 },
      wind:    { color: 0x7ff6ff, size: 0.9,  ring: 0x7ff6ff, sparks: 22, life: 18 },
      fire:    { color: 0xff6a10, size: 1.3,  ring: 0xff9a30, sparks: 30, life: 22 },
      ult:     { color: 0xffd040, size: 1.6,  ring: 0xffe080, sparks: 36, life: 26 },
      wall:    { color: 0xffc080, size: 1.3,  ring: 0xffffff, sparks: 28, life: 22 },
      puff:    { color: 0xb0a898, size: 0.5,  ring: null,     sparks: 6,  life: 20, dust: true },
      sweat:   { color: 0xdff4ff, size: 0.0,  ring: null,     sparks: 12, life: 26, sweat: true },
      ko:      { color: 0xffffff, size: 2.4,  ring: 0xffe0a0, sparks: 44, life: 34 },
    }[kind] || {};

    if (kind === 'quake') return this._shockwave(point, 0xff9040);

    const fx = { t: 0, life: P.life, parts: [] };

    if (!P.dust && !P.sweat) {
      const star = this._sprite(this.starTex, P.color, P.size);
      star.position.copy(point);
      star.material.rotation = Math.random() * Math.PI;
      this.group.add(star);
      fx.parts.push({ obj: star, kind: 'star', base: P.size });

      const glow = this._sprite(this.glowTex, P.color, P.size * 1.8);
      glow.position.copy(point);
      this.group.add(glow);
      fx.parts.push({ obj: glow, kind: 'glow', base: P.size * 1.8 });
    }

    if (P.ring) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 32),
        new THREE.MeshBasicMaterial({ color: P.ring, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      ring.position.copy(point);
      ring.renderOrder = 1000;
      ring.lookAt(point.x + (Math.random() - 0.5), point.y + 0.3, point.z + 1);
      ring.scale.setScalar(0.1);
      this.group.add(ring);
      fx.parts.push({ obj: ring, kind: 'ring', base: P.size * 0.9 });
    }

    // spark / dust particles with simple ballistic motion
    for (let i = 0; i < P.sparks; i++) {
      const s = this._sprite(this.glowTex, P.color, P.dust ? P.size * 0.4 : P.sweat ? 0.05 : 0.09);
      s.position.copy(point);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + (P.dust ? 0 : 0.1), Math.random() - 0.5).normalize();
      v.multiplyScalar(P.dust ? 0.02 + Math.random() * 0.02 : 0.05 + Math.random() * 0.08);
      if (P.dust) { v.y *= 0.4; s.material.blending = THREE.NormalBlending; s.material.opacity = 0.5; }
      if (P.sweat) {
        // droplets fly away from the attacker (dir) and fall
        if (opts.dir) v.addScaledVector(opts.dir, 0.06);
        v.y = 0.02 + Math.random() * 0.05;
        s.material.blending = THREE.NormalBlending;
        s.material.depthTest = true;
      }
      this.group.add(s);
      fx.parts.push({ obj: s, kind: P.dust ? 'dust' : P.sweat ? 'drop' : 'spark', vel: v, base: s.scale.x });
    }
    this.live.push(fx);
  }

  /** Flat expanding ring on the floor plus a dust burst (ground slams, command-grab finish). */
  _shockwave(point, color) {
    const fx = { t: 0, life: 30, parts: [] };
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48),
        new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(point.x, 0.04 + i * 0.01, point.z);
      ring.scale.setScalar(0.1);
      ring.renderOrder = 999;
      this.group.add(ring);
      fx.parts.push({ obj: ring, kind: 'ring', base: 2.6 + i * 1.4 });
    }
    this.live.push(fx);
    this.spawn('dust', new THREE.Vector3(point.x, 0.1, point.z));
    this.spawn('fire', new THREE.Vector3(point.x, 0.3, point.z));
    this.crack(point);
    this.flashLight(new THREE.Vector3(point.x, 0.5, point.z), 0xff8030, 6, 18);
  }

  /** Advance one simulation frame. */
  update() {
    for (const l of this.lights) {
      const u = l.userData;
      if (u.t > 0) { u.t--; l.intensity = u.peak * (u.t / u.life) * (u.t / u.life); }
      else l.intensity = 0;
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.t++;
      d.glow.material.opacity = Math.max(0, 1 - d.t / 40);
      if (d.t > d.life - 60) d.dark.material.opacity = 0.75 * Math.max(0, (d.life - d.t) / 60);
      if (d.t >= d.life) this._removeDecal(i);
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const fx = this.live[i];
      fx.t++;
      const k = fx.t / fx.life;
      for (const p of fx.parts) {
        const o = p.obj;
        switch (p.kind) {
          case 'star': o.scale.setScalar(p.base * (0.6 + k * 0.8)); o.material.opacity = 1 - k; o.material.rotation += 0.05; break;
          case 'glow': o.scale.setScalar(p.base * (1 - k * 0.5)); o.material.opacity = (1 - k) * 0.8; break;
          case 'ring': o.scale.setScalar(p.base * (0.2 + k * 1.4)); o.material.opacity = 1 - k; break;
          case 'spark': o.position.add(p.vel); p.vel.y -= 0.006; p.vel.multiplyScalar(0.92); o.material.opacity = 1 - k; break;
          case 'dust': o.position.add(p.vel); p.vel.multiplyScalar(0.94); o.scale.setScalar(p.base * (1 + k * 1.5)); o.material.opacity = 0.5 * (1 - k); break;
          case 'drop': o.position.add(p.vel); p.vel.y -= 0.007; if (o.position.y < 0.02) { o.position.y = 0.02; p.vel.set(0, 0, 0); } o.material.opacity = 0.9 * (1 - k * k); break;
        }
      }
      if (fx.t >= fx.life) {
        for (const p of fx.parts) {
          this.group.remove(p.obj);
          if (p.obj.geometry && p.kind === 'ring') p.obj.geometry.dispose();
          p.obj.material.dispose();
        }
        this.live.splice(i, 1);
      }
    }
  }

  clear() {
    this.live.forEach(fx => fx.parts.forEach(p => { this.group.remove(p.obj); p.obj.material.dispose(); }));
    this.live = [];
    while (this.decals.length) this._removeDecal(0);
    this.lights.forEach(l => { l.intensity = 0; l.userData.t = 0; });
  }
};
