/* Arena 1 — Underground Fighting Club: octagon cage, neon, crowd. */
RC.Arenas = RC.Arenas || {};
RC.Arenas.underground = {
  id: 'underground',
  name: 'UNDERGROUND CLUB',
  subtitle: 'Neon, sweat and a chain-link cage',
  swatch: 'linear-gradient(135deg,#2a0614,#0a0a1a 55%,#00303a)',
  bounds: { type: 'circle', r: 6.8 },
  // the camera stays in front of the first row of seats
  camBounds: { type: 'circle', r: 9.4 },
  // reflections: dark hall, a hot white light rig overhead, pink and cyan neon on the walls
  env: {
    sky: 0x120e18, ground: 0x050406,
    lights: [
      { color: 0xfff0dd, intensity: 2.4, pos: [0, 9, 0], size: [8, 6] },
      { color: 0xff2a6a, intensity: 1.6, pos: [-16, 5, -8], size: [7, 1.6] },
      { color: 0x20e8ff, intensity: 1.6, pos: [16, 5, -8], size: [7, 1.6] },
      { color: 0xffd020, intensity: 0.8, pos: [0, 6, -18], size: [9, 2] },
    ],
  },

  build(scene) {
    const K = RC.ArenaKit;
    const g = new THREE.Group();
    const updaters = [];
    scene.background = new THREE.Color(0x040408);
    scene.fog = new THREE.Fog(0x06050b, 14, 38);

    // ---- floor ----
    // sealed concrete: cracks and stains in relief, slightly glossy where it's worn smooth
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), K.surface(K.concrete('#2a2a30', 10), { normal: 3, rough: [0.45, 0.9] }));
    floor.userData.noFade = true;
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    // ---- octagon platform ----
    const R = 7.4;
    const matSide = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.6 });
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.2, R + 0.4, 0.14, 8), matSide);
    oct.userData.noFade = true;
    oct.position.y = -0.07;
    oct.receiveShadow = true;
    g.add(oct);
    // printed canvas mat on its own plane so the logo is never mirrored
    // vinyl canvas mat: printed graphics, scuffed weave, a soft sheen under the lights
    const mat = new THREE.Mesh(new THREE.CircleGeometry(R + 0.15, 8), K.surface(K.fightMat('#d01a3a'), { normal: 1.2, rough: [0.6, 0.85] }));
    mat.userData.noFade = true;
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = 0.002;
    mat.receiveShadow = true;
    g.add(mat);

    // ---- cage ----
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, metalness: 0.6, roughness: 0.35 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0xb0102a, roughness: 0.5, emissive: 0x300008 });
    const fenceMat = new THREE.MeshStandardMaterial({
      map: K.chainLink(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.85, roughness: 0.35, color: 0xb4bac4,
    });
    const H = 2.3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const a2 = ((i + 1) / 8) * Math.PI * 2;
      const p1 = new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R);
      const p2 = new THREE.Vector3(Math.sin(a2) * R, 0, Math.cos(a2) * R);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, H + 0.2, 10), postMat);
      post.position.set(p1.x, (H + 0.2) / 2, p1.z);
      post.castShadow = true;
      g.add(post);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 12), padMat);
      pad.position.set(p1.x, 0.9, p1.z);
      g.add(pad);

      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const w = p1.distanceTo(p2);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, H), fenceMat);
      panel.position.set(mid.x, H / 2 + 0.05, mid.z);
      panel.lookAt(0, H / 2, 0);
      g.add(panel);

      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, w, 8), padMat);
      rail.position.set(mid.x, H + 0.05, mid.z);
      rail.lookAt(p2.x, H + 0.05, p2.z);
      rail.rotateX(Math.PI / 2);
      g.add(rail);
    }

    // ---- tiered stands + crowd ----
    const standMat = new THREE.MeshStandardMaterial({ color: 0x18171c, roughness: 0.9 });
    standMat.userData = { noFadeMat: true };
    for (let t = 0; t < 4; t++) {
      const r = 10.5 + t * 1.6;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.8, r + 0.8, 0.5 + t * 0.55, 8, 1, true), standMat);
      ring.position.y = (0.5 + t * 0.55) / 2;
      g.add(ring);
      const top = new THREE.Mesh(new THREE.RingGeometry(r - 0.8, r + 0.8, 8), standMat);
      top.rotation.x = -Math.PI / 2;
      top.rotation.z = Math.PI / 8;
      top.position.y = 0.5 + t * 0.55;
      g.add(top);
    }
    const crowdN = 320;
    const bodyGeo = new THREE.CapsuleGeometry(0.22, 0.5, 4, 8);
    const headGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat, crowdN);
    const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), crowdN);
    const crowd = [];
    const col = new THREE.Color();
    for (let i = 0; i < crowdN; i++) {
      const tier = Math.floor(K.rand() * 4);
      const ang = K.rand() * Math.PI * 2;
      // skip the camera-side gap so the crowd never blocks the view... keep them all around but sparse in front
      const r = 10.5 + tier * 1.6 + (K.rand() - 0.5) * 0.9;
      const base = 0.5 + tier * 0.55;
      crowd.push({ x: Math.sin(ang) * r, z: Math.cos(ang) * r, y: base, ph: K.rand() * 10, sp: 0.05 + K.rand() * 0.08, hype: K.rand() });
      // spectators sit in the dark: muted clothing, real skin tones, the odd bright shirt
      if (K.rand() < 0.12) col.setHSL(K.rand(), 0.45, 0.16); else col.setHSL(K.rand(), 0.12, 0.035 + K.rand() * 0.07);
      bodies.setColorAt(i, col);
      col.setHSL(0.06 + K.rand() * 0.03, 0.35 + K.rand() * 0.2, 0.1 + K.rand() * 0.22);
      heads.setColorAt(i, col);
      crowd[i].s = 0.88 + K.rand() * 0.26;
    }
    bodies.castShadow = false;
    g.add(bodies, heads);
    const m4 = new THREE.Matrix4();
    const updateCrowd = (t) => {
      for (let i = 0; i < crowdN; i++) {
        const c = crowd[i];
        // the crowd jumps higher and faster after big moments (RC.ArenaManager.hype)
        const h = RC.ArenaManager.hype;
        const jump = Math.max(0, Math.sin(t * c.sp * (1 + h * 1.6) + c.ph)) * (0.08 + c.hype * 0.15 + h * (0.12 + c.hype * 0.25));
        m4.makeScale(c.s, c.s, c.s).setPosition(c.x, c.y + 0.47 * c.s + jump, c.z);
        bodies.setMatrixAt(i, m4);
        m4.makeScale(c.s, c.s, c.s).setPosition(c.x, c.y + 1.02 * c.s + jump, c.z);
        heads.setMatrixAt(i, m4);
      }
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    };
    updateCrowd(0);
    updaters.push(updateCrowd);

    // ---- outer walls ----
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 12, 8, 1, true),
      K.surface(K.concrete('#1e1d22', 6), { normal: 3, rough: [0.8, 1], side: THREE.BackSide }));
    wall.userData.noFade = true;
    wall.position.y = 6;
    g.add(wall);

    // ---- neon signs ----
    const signs = [
      { text: 'REALM CLASH', color: '#ff2a6a', ang: 0.0, y: 6.5, w: 10 },
      { text: 'NO RULES', color: '#20e8ff', ang: Math.PI * 0.75, y: 5.5, w: 7 },
      { text: 'BLOOD & NEON', color: '#ff2a6a', ang: Math.PI * 1.25, y: 5.5, w: 8 },
      { text: 'LAST ONE STANDING', color: '#ffd020', ang: Math.PI, y: 6, w: 11 },
      { text: 'PIT 09', color: '#20e8ff', ang: Math.PI * 0.4, y: 4.8, w: 5 },
      { text: 'PIT 09', color: '#20e8ff', ang: -Math.PI * 0.4, y: 4.8, w: 5 },
    ];
    const neonLights = [];
    for (const s of signs) {
      const tx = K.text(s.text, { color: s.color });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.w / 4),
        new THREE.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false, depthWrite: false }));
      const r = 18.4;
      mesh.position.set(Math.sin(s.ang) * r, s.y, Math.cos(s.ang) * r);
      mesh.lookAt(0, s.y, 0);
      g.add(mesh);
      const light = new THREE.PointLight(new THREE.Color(s.color), 1.4, 22, 2);
      light.position.set(Math.sin(s.ang) * 15, s.y - 1, Math.cos(s.ang) * 15);
      g.add(light);
      neonLights.push({ light, mesh, base: 1.4, ph: K.rand() * 10 });
    }
    // neon tube strips running around the walls
    for (const [c, y] of [[0xff2a6a, 2.2], [0x20e8ff, 9.0]]) {
      const tube = new THREE.Mesh(new THREE.TorusGeometry(19.6, 0.05, 6, 8),
        new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
      tube.rotation.x = Math.PI / 2;
      tube.rotation.z = Math.PI / 8;
      tube.position.y = y;
      g.add(tube);
    }
    updaters.push((t) => {
      for (const n of neonLights) {
        // occasional buzz/flicker like a cheap neon tube
        const f = Math.sin(t * 0.7 + n.ph) > 0.985 ? 0.25 : 1;
        n.light.intensity = n.base * f;
        n.mesh.material.opacity = f;
      }
    });

    // ---- overhead light rig ----
    const rigMat = new THREE.MeshStandardMaterial({ color: 0x111114, metalness: 0.7, roughness: 0.4 });
    for (const [x, z, w, d] of [[0, 3, 8, 0.25], [0, -3, 8, 0.25], [3.9, 0, 0.25, 6], [-3.9, 0, 0.25, 6]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), rigMat);
      bar.position.set(x, 8, z);
      g.add(bar);
    }
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2dd, toneMapped: false });
    for (const [x, z] of [[-2.5, 3], [2.5, 3], [-2.5, -3], [2.5, -3]]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.3, 12), lampMat);
      lamp.position.set(x, 7.8, z);
      g.add(lamp);
    }

    const key = K.keyLight(g, { color: 0xfff0e0, intensity: 1.15, pos: [1.5, 12, 3], size: 9 });
    key.target.position.set(0, 0, 0);
    const spot = new THREE.SpotLight(0xffffff, 1.2, 30, 0.75, 0.6, 1.2);
    spot.position.set(0, 9, 0);
    spot.target.position.set(0, 0, 0);
    g.add(spot, spot.target);
    g.add(new THREE.HemisphereLight(0x5a3a7a, 0x0a0a10, 0.35));
    const rimA = new THREE.PointLight(0xff2a6a, 0.9, 14, 2); rimA.position.set(-6, 3, -5); g.add(rimA);
    const rimB = new THREE.PointLight(0x20e8ff, 0.9, 14, 2); rimB.position.set(6, 3, -5); g.add(rimB);

    // volumetric-looking light cone + haze
    const cone = new THREE.Mesh(new THREE.ConeGeometry(6.5, 8, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.y = 4;
    cone.userData.noFade = true;
    g.add(cone);
    const dust = K.particles(400, { color: 0xffe6c0, size: 0.05, area: [14, 8, 14], mode: 'dust', opacity: 0.5 });
    g.add(dust.points);
    updaters.push(dust.update);

    return { group: g, update: (t) => updaters.forEach(u => u(t)) };
  },
};
