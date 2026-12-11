/* Arena 3 — Abandoned Temple: pillars, a guardian statue, braziers, light shafts. */
RC.Arenas = RC.Arenas || {};
RC.Arenas.temple = {
  id: 'temple',
  name: 'ABANDONED TEMPLE',
  subtitle: 'Firelight, moonbeams and ancient stone',
  swatch: 'linear-gradient(160deg,#0b1a1e,#2a3a2a 50%,#a0541a)',
  bounds: { type: 'box', hx: 7.2, hz: 5.4 },
  // camera never goes into the back wall
  camBounds: { type: 'box', hx: 12, hz: 12, zMin: -8.0 },
  // reflections: cold moonlight from above, firelight low on both sides
  env: {
    sky: 0x1a2a38, ground: 0x0e0c08,
    lights: [
      { color: 0x9ab8ff, intensity: 1.6, pos: [8, 20, 6], size: [8, 8] },
      { color: 0xff8a3a, intensity: 1.8, pos: [-14, 2, 8], size: [3, 3] },
      { color: 0xff8a3a, intensity: 1.8, pos: [14, 2, 8], size: [3, 3] },
      { color: 0xff8a3a, intensity: 1.2, pos: [0, 2, -16], size: [6, 3] },
    ],
  },

  build(scene) {
    const K = RC.ArenaKit;
    const g = new THREE.Group();
    const updaters = [];
    scene.background = new THREE.Color(0x0b1216);
    scene.fog = new THREE.FogExp2(0x101a1e, 0.03);

    // carved stone: chisel marks, cracks and moss lines in relief
    const stone = K.surface(K.stoneTiles('#6a665c', 1), { normal: 4, rough: [0.75, 1] });
    const stoneDark = K.surface(K.concrete('#4a473f', 2), { normal: 4, rough: [0.8, 1] });

    // ---- ground + raised fighting platform ----
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90),
      K.surface(K.concrete('#283024', 14), { normal: 3, rough: [0.85, 1] }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6; ground.receiveShadow = true;
    g.add(ground);
    const platTex = K.stoneTiles('#7a7568', 6);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(18, 0.6, 14),
      [stoneDark, stoneDark, K.surface(platTex, { normal: 4, rough: [0.55, 0.95] }), stoneDark, stoneDark, stoneDark]);
    plat.position.y = -0.3; plat.receiveShadow = true;
    g.add(plat);
    // front steps
    for (let i = 0; i < 2; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(10 + i * 1.2, 0.2, 0.6), stoneDark);
      st.position.set(0, -0.3 - i * 0.2, 7.3 + i * 0.6);
      st.receiveShadow = true;
      g.add(st);
    }

    // ---- pillars ----
    const pillar = (x, z, h = 6.5, broken = false) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 1.2), stoneDark);
      base.position.y = 0.2; grp.add(base);
      const segs = Math.ceil(h / 1.3);
      for (let i = 0; i < segs; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.45, 1.25, 16), stone);
        seg.position.y = 0.4 + 0.65 + i * 1.3;
        seg.rotation.y = K.rand() * 3;
        seg.castShadow = true; seg.receiveShadow = true;
        if (broken && i === segs - 1) { seg.rotation.z = 0.12; seg.position.x += 0.05; }
        grp.add(seg);
      }
      if (!broken) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), stoneDark);
        cap.position.y = 0.4 + segs * 1.3 + 0.1; grp.add(cap);
      }
      grp.position.set(x, 0, z);
      grp.userData.fadeGroup = true;      // fades as one column when it blocks the shot
      g.add(grp);
    };
    for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) pillar(x, -6.6, 7, x === 4.2);
    for (const z of [-3, 1.5]) { pillar(-8.6, z, 7, z === 1.5); pillar(8.6, z, 7); }
    // fallen pillar
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.45, 1.25, 16), stone);
      seg.rotation.z = Math.PI / 2; seg.rotation.y = 0.5 + i * 0.05;
      seg.position.set(10.5 + i * 1.1, 0.0, 4.5 + i * 0.65);
      seg.castShadow = true; g.add(seg);
    }

    // ---- back wall with arch and guardian statue ----
    const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 1.5), stoneDark);
    wall.position.set(0, 6.4, -9.5); wall.receiveShadow = true;
    g.add(wall);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.45, 10, 32, Math.PI), stone);
    arch.position.set(0, 5.2, -8.7); g.add(arch);
    const niche = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 8.6), new THREE.MeshBasicMaterial({ color: 0x050708 }));
    niche.position.set(0, 4.3, -8.74); g.add(niche);
    // statue
    const statueMat = K.surface(K.concrete('#7c8270', 1), { normal: 3, rough: [0.7, 1] });
    const S = new THREE.Group();
    const part = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, statueMat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; S.add(m); return m; };
    part(new THREE.BoxGeometry(3.2, 0.8, 2), 0, 0.4, 0);                     // plinth
    part(new THREE.CapsuleGeometry(0.75, 1.4, 6, 12), 0, 2.4, 0);             // torso
    part(new THREE.SphereGeometry(0.55, 16, 12), 0, 4.0, 0.1);                // head
    part(new THREE.ConeGeometry(0.6, 0.9, 6), 0, 4.75, 0.05);                 // crown
    part(new THREE.CapsuleGeometry(0.28, 1.2, 4, 8), 1.0, 2.5, 0.35, -0.9, 0, 0.5);
    part(new THREE.CapsuleGeometry(0.28, 1.2, 4, 8), -1.0, 2.5, 0.35, -0.9, 0, -0.5);
    part(new THREE.CapsuleGeometry(0.33, 1.0, 4, 8), 0.5, 1.15, 0.7, -1.4);   // crossed legs
    part(new THREE.CapsuleGeometry(0.33, 1.0, 4, 8), -0.5, 1.15, 0.7, -1.4);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x40ffd0, toneMapped: false });
    for (const ex of [-0.18, 0.18]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), eyeMat); e.position.set(ex, 4.08, 0.6); S.add(e); }
    S.position.set(0, 0, -8.2);
    S.scale.setScalar(1.15);
    S.userData.fadeGroup = true;
    g.add(S);
    const eyeLight = new THREE.PointLight(0x40ffd0, 0.8, 8, 2);
    eyeLight.position.set(0, 4.8, -6.8); g.add(eyeLight);
    updaters.push((t) => { eyeLight.intensity = 0.6 + Math.sin(t * 0.03) * 0.3; });

    // ---- braziers ----
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.6, roughness: 0.5 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
    for (const [x, z] of [[-6.8, -5.2], [6.8, -5.2], [-6.8, 5.2], [6.8, 5.2]]) {
      const bx = x * 1.17, bz = z * 1.17;
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 1.2, 8), ironMat);
      stand.position.set(bx, 0.6, bz); g.add(stand);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ironMat);
      bowl.position.set(bx, 1.45, bz); g.add(bowl);
      const coal = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), fireMat);
      coal.rotation.x = -Math.PI / 2; coal.position.set(bx, 1.42, bz); g.add(coal);
      const fire = K.particles(70, { color: 0xff8a2a, size: 0.32, area: [0.5, 1.1, 0.5], origin: [bx, 1.45, bz], mode: 'fire', opacity: 0.85 });
      g.add(fire.points); updaters.push(fire.update);
      const light = new THREE.PointLight(0xff8a3a, 1.6, 11, 2);
      light.position.set(bx, 2.1, bz); g.add(light);
      const ph = K.rand() * 10;
      updaters.push((t) => { light.intensity = 1.4 + Math.sin(t * 0.3 + ph) * 0.15 + Math.sin(t * 0.83 + ph * 2) * 0.12; });
    }

    // ---- moonlight + light shafts ----
    const moon = K.keyLight(g, { color: 0x9ab8ff, intensity: 0.75, pos: [5, 14, 4], size: 10 });
    moon.target.position.set(0, 0, 0);
    g.add(new THREE.HemisphereLight(0x4a6a80, 0x201a10, 0.45));
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0xb0d0ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, z, r] of [[-3, -1, 1.6], [3.5, 1, 1.2], [0, -4, 2]]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r, 16, 20, 1, true), shaftMat);
      shaft.position.set(x + 2, 8, z + 1.6);
      shaft.rotation.z = 0.25; shaft.rotation.x = -0.1;
      g.add(shaft);
    }
    // canopy fragments overhead (ruined roof)
    for (let i = 0; i < 6; i++) {
      if (i === 2 || i === 4) continue;   // gaps let the moonlight in
      const beam = new THREE.Mesh(new THREE.BoxGeometry(18, 0.6, 0.8), stoneDark);
      beam.position.set(0, 7.6, -6 + i * 2.4);
      beam.rotation.z = (K.rand() - 0.5) * 0.06;
      beam.castShadow = true;
      g.add(beam);
    }

    const embers = K.particles(120, { color: 0xffa050, size: 0.05, area: [16, 7, 12], mode: 'embers', opacity: 0.8 });
    g.add(embers.points); updaters.push(embers.update);
    const motes = K.particles(260, { color: 0xb0d0ff, size: 0.04, area: [16, 6, 12], mode: 'dust', opacity: 0.45 });
    g.add(motes.points); updaters.push(motes.update);

    return { group: g, update: (t) => updaters.forEach(u => u(t)) };
  },
};
