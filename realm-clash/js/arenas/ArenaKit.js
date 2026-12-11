/* =====================================================================
 * ArenaKit — procedural textures and reusable set pieces so arenas need
 * no downloaded assets. Swap any of these for real textures/GLTF props
 * later without touching gameplay code.
 * ===================================================================== */
RC.ArenaKit = (() => {
  const rand = (() => { let s = 1337; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  }
  function tex(c, repeatX = 1, repeatY = 1) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }
  function speckle(ctx, w, h, n, alpha, light) {
    for (let i = 0; i < n; i++) {
      const v = light ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${rand() * alpha})`;
      const s = rand() * 3 + 0.5;
      ctx.fillRect(rand() * w, rand() * h, s, s);
    }
  }

  const K = {};

  K.concrete = (base = '#3a3a40', repeat = 6) => {
    const [c, x] = canvas(512, 512);
    x.fillStyle = base; x.fillRect(0, 0, 512, 512);
    speckle(x, 512, 512, 9000, 0.18, false);
    speckle(x, 512, 512, 5000, 0.08, true);
    for (let i = 0; i < 14; i++) {           // stains
      const g = x.createRadialGradient(rand() * 512, rand() * 512, 0, rand() * 512, rand() * 512, 120);
      g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2;
    for (let i = 0; i < 6; i++) {            // cracks
      x.beginPath(); let px = rand() * 512, py = rand() * 512; x.moveTo(px, py);
      for (let j = 0; j < 8; j++) { px += (rand() - 0.5) * 60; py += (rand() - 0.5) * 60; x.lineTo(px, py); }
      x.stroke();
    }
    return tex(c, repeat, repeat);
  };

  K.stoneTiles = (base = '#5d5a52', repeat = 4) => {
    const [c, x] = canvas(512, 512);
    x.fillStyle = '#2b2925'; x.fillRect(0, 0, 512, 512);
    const n = 4, s = 512 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const l = 0.85 + rand() * 0.3;
      x.fillStyle = shade(base, l);
      x.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    }
    speckle(x, 512, 512, 12000, 0.2, false);
    speckle(x, 512, 512, 4000, 0.1, true);
    x.fillStyle = 'rgba(60,90,40,0.35)';     // moss in the cracks
    for (let i = 0; i < 400; i++) {
      const gx = Math.floor(rand() * n) * s + (rand() < 0.5 ? 0 : s) - 4 + rand() * 8;
      x.fillRect(gx, rand() * 512, 4 + rand() * 6, 4 + rand() * 10);
    }
    return tex(c, repeat, repeat);
  };

  K.chainLink = () => {
    // galvanised diamond mesh: thin wires with a slight bend at each crossing
    const [c, x] = canvas(256, 256);
    x.clearRect(0, 0, 256, 256);
    x.lineCap = 'round';
    for (const [w, col] of [[3.2, 'rgba(120,125,135,1)'], [1.6, 'rgba(225,230,238,1)']]) {
      x.strokeStyle = col; x.lineWidth = w;
      for (let i = -256; i < 512; i += 32) {
        x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke();
        x.beginPath(); x.moveTo(i + 256, 0); x.lineTo(i, 256); x.stroke();
      }
    }
    return tex(c, 9, 3);
  };

  K.text = (text, { color = '#ff2a6a', glow = color, font = 'bold 120px Impact, Arial Black, sans-serif', w = 1024, h = 256, bg = null } = {}) => {
    const [c, x] = canvas(w, h);
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = glow; x.shadowBlur = 40;
    x.fillStyle = color;
    for (let i = 0; i < 3; i++) x.fillText(text, w / 2, h / 2);
    x.shadowBlur = 0; x.fillStyle = '#ffffff'; x.globalAlpha = 0.6;
    x.fillText(text, w / 2, h / 2);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  K.fightMat = (ring = '#d01a3a', logo = 'REALM CLASH') => {
    const [c, x] = canvas(1024, 1024);
    const g = x.createRadialGradient(512, 512, 50, 512, 512, 520);
    g.addColorStop(0, '#20232c'); g.addColorStop(1, '#0d0e13');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    speckle(x, 1024, 1024, 8000, 0.15, false);
    x.strokeStyle = ring; x.lineWidth = 18;
    x.beginPath(); x.arc(512, 512, 470, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.arc(512, 512, 180, 0, Math.PI * 2); x.stroke();
    x.font = 'bold 110px Impact, Arial Black, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(255,255,255,0.13)';
    x.fillText(logo, 512, 512);
    x.fillStyle = 'rgba(255,255,255,0.06)';
    x.font = 'bold 44px Arial'; x.fillText('UNDERGROUND CIRCUIT', 512, 610);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  K.helipad = () => {
    const [c, x] = canvas(1024, 1024);
    x.fillStyle = '#4a4a50'; x.fillRect(0, 0, 1024, 1024);
    speckle(x, 1024, 1024, 15000, 0.22, false);
    speckle(x, 1024, 1024, 6000, 0.08, true);
    x.strokeStyle = '#e8c23a'; x.lineWidth = 22;
    x.beginPath(); x.arc(512, 512, 380, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(240,240,240,0.85)';
    x.fillRect(372, 312, 60, 400); x.fillRect(592, 312, 60, 400); x.fillRect(432, 482, 160, 60);
    x.strokeStyle = 'rgba(240,240,240,0.7)'; x.lineWidth = 10;
    x.strokeRect(30, 30, 964, 964);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  K.windows = (seed = 1) => {
    const [c, x] = canvas(256, 512);
    x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512);
    for (let r = 0; r < 32; r++) for (let col = 0; col < 8; col++) {
      if (rand() < 0.42) {
        const warm = rand();
        x.fillStyle = warm < 0.6 ? `rgba(255,${190 + rand() * 50 | 0},${110 + rand() * 60 | 0},${0.5 + rand() * 0.5})`
          : `rgba(${150 + rand() * 80 | 0},${200 + rand() * 50 | 0},255,${0.4 + rand() * 0.5})`;
        x.fillRect(col * 32 + 6, r * 16 + 4, 20, 9);
      }
    }
    void seed;
    return tex(c, 1, 1);
  };

  function shade(hex, l) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * l) | 0, g = Math.min(255, ((n >> 8) & 255) * l) | 0, b = Math.min(255, (n & 255) * l) | 0;
    return `rgb(${r},${g},${b})`;
  }

  /* ---------- set pieces ---------- */

  K.keyLight = (group, { color = 0xffffff, intensity = 1, pos = [4, 10, 6], size = 10 } = {}) => {
    const l = new THREE.DirectionalLight(color, intensity);
    l.position.set(...pos);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    const sc = l.shadow.camera;
    sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 0.5; sc.far = 60;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    group.add(l); group.add(l.target);
    return l;
  };

  /** Additive particle cloud. mode: 'fire' | 'dust' | 'embers' */
  K.particles = (count, { color = 0xffaa55, size = 0.08, area = [10, 4, 10], origin = [0, 0, 0], mode = 'dust', opacity = 0.7 } = {}) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = origin[0] + (rand() - 0.5) * area[0];
      pos[i * 3 + 1] = origin[1] + rand() * area[1];
      pos[i * 3 + 2] = origin[2] + (rand() - 0.5) * area[2];
      seed[i] = rand();
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const [c, x] = canvas(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const mat = new THREE.PointsMaterial({
      color, size, map: new THREE.CanvasTexture(c), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    const update = (t) => {
      const p = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const s = seed[i];
        if (mode === 'fire') {
          const life = ((t * 0.02 + s) % 1);
          p[i * 3] = origin[0] + Math.sin(s * 50 + t * 0.1) * 0.12 * (1 - life);
          p[i * 3 + 1] = origin[1] + life * area[1];
          p[i * 3 + 2] = origin[2] + Math.cos(s * 70 + t * 0.1) * 0.12 * (1 - life);
        } else if (mode === 'embers') {
          const life = ((t * 0.004 + s) % 1);
          p[i * 3] = origin[0] + (s - 0.5) * area[0] + Math.sin(t * 0.02 + s * 20) * 0.4;
          p[i * 3 + 1] = origin[1] + life * area[1];
          p[i * 3 + 2] = origin[2] + ((s * 7.3) % 1 - 0.5) * area[2];
        } else {
          p[i * 3] += Math.sin(t * 0.01 + s * 30) * 0.003;
          p[i * 3 + 1] += Math.cos(t * 0.013 + s * 20) * 0.002;
        }
      }
      geo.attributes.position.needsUpdate = true;
    };
    return { points: pts, update };
  };

  /* ---------- realism helpers ---------- */

  /** Normal map derived from a canvas texture's brightness (dark = recessed), so
   * grout, cracks, weave and scuffs catch the light instead of being flat paint. */
  K.normalMap = (src, strength = 2.5) => {
    const img = src.image, w = img.width, h = img.height;
    const ctx = img.getContext('2d');
    const d = ctx.getImageData(0, 0, w, h).data;
    const hgt = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) hgt[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    const [c, x] = canvas(w, h);
    const out = x.createImageData(w, h);
    const H = (px, py) => hgt[((py + h) % h) * w + ((px + w) % w)];
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const dx = (H(px + 1, py) - H(px - 1, py)) * strength, dy = (H(px, py + 1) - H(px, py - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (py * w + px) * 4;
      out.data[i] = (-dx / l * 0.5 + 0.5) * 255;
      out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = src.wrapS; t.wrapT = src.wrapT;
    t.repeat.copy(src.repeat);
    t.anisotropy = 8;
    return t;
  };

  /** Roughness map from brightness: worn/polished patches shine a little, the rest stays matte. */
  K.roughnessMap = (src, lo = 0.55, hi = 0.95) => {
    const img = src.image, w = img.width, h = img.height;
    const d = img.getContext('2d').getImageData(0, 0, w, h).data;
    const [c, x] = canvas(w, h);
    const out = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765;
      const r = (lo + (hi - lo) * (1 - v)) * 255;   // roughness lives in the green channel
      out.data[i * 4] = r; out.data[i * 4 + 1] = r; out.data[i * 4 + 2] = r; out.data[i * 4 + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = src.wrapS; t.wrapT = src.wrapT;
    t.repeat.copy(src.repeat);
    return t;
  };

  /** A PBR surface material from one generated colour texture: colour + relief + roughness. */
  K.surface = (map, { normal = 2.5, rough = [0.6, 0.95], ...rest } = {}) => new THREE.MeshStandardMaterial(Object.assign({
    map, normalMap: K.normalMap(map, normal), roughnessMap: K.roughnessMap(map, rough[0], rough[1]), roughness: 1,
    normalScale: new THREE.Vector2(0.8, 0.8),
  }, rest));

  /** Image-based lighting: a tiny procedural "room" (sky/ground gradient plus a few
   * glowing panels standing in for the arena's lights), prefiltered with PMREM.
   * Gives skin, leather, metal and wet concrete believable reflections. */
  K.environment = (renderer, { sky = 0x202028, ground = 0x0a0a0c, lights = [] } = {}) => {
    if (!renderer) return null;
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sky: { value: new THREE.Color(sky) }, ground: { value: new THREE.Color(ground) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; uniform vec3 sky; uniform vec3 ground; void main(){ gl_FragColor = vec4(mix(ground, sky, smoothstep(-0.2, 0.5, vP.y)), 1.0); }',
    }));
    env.add(dome);
    for (const L of lights) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L.size[0], L.size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(L.color).multiplyScalar(L.intensity || 1), side: THREE.DoubleSide }));
      m.position.set(...L.pos);
      m.lookAt(0, 0, 0);
      env.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(env, 0.035);
    pm.dispose();
    env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt;
  };

  K.rand = rand;
  return K;
})();
