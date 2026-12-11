/* Arena 2 — Rooftop Showdown: helipad roof above a city at sunset. */
RC.Arenas = RC.Arenas || {};
RC.Arenas.rooftop = {
  id: 'rooftop',
  name: 'ROOFTOP SHOWDOWN',
  subtitle: 'Sunset over the skyline, nowhere to run',
  swatch: 'linear-gradient(180deg,#3a1d5a,#ff7a3a 60%,#ffc36b)',
  bounds: { type: 'box', hx: 7.7, hz: 6.0 },
  // camera stays on the roof: never past the back parapet or out over the edge
  camBounds: { type: 'box', hx: 11.5, hz: 9.2, zMin: -5.6 },
  // reflections: warm low sun on one side, violet sky above, city glow below
  env: {
    sky: 0x5a4a8a, ground: 0x3a2a2a,
    lights: [
      { color: 0xffb070, intensity: 3.0, pos: [-20, 5, -30], size: [10, 6] },
      { color: 0xff8a5a, intensity: 1.0, pos: [0, 4, -40], size: [60, 6] },
      { color: 0x7a8aff, intensity: 0.6, pos: [12, 8, 18], size: [14, 8] },
    ],
  },

  build(scene) {
    const K = RC.ArenaKit;
    const g = new THREE.Group();
    const updaters = [];
    scene.background = new THREE.Color(0xe08a5a);
    scene.fog = new THREE.Fog(0xd8875e, 60, 330);

    // ---- sky dome ----
    const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: new THREE.Vector3(-0.55, 0.09, -0.83).normalize() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform vec3 sunDir;
        void main(){
          float h = vDir.y;
          vec3 top = vec3(0.14,0.09,0.32);
          vec3 mid = vec3(0.95,0.45,0.30);
          vec3 hor = vec3(1.0,0.78,0.45);
          vec3 c = mix(hor, mid, smoothstep(0.0,0.18,h));
          c = mix(c, top, smoothstep(0.15,0.65,h));
          if (h < 0.0) c = mix(hor, vec3(0.35,0.2,0.25), smoothstep(0.0,-0.2,h));
          float s = max(dot(vDir, sunDir), 0.0);
          c += vec3(1.0,0.75,0.4) * pow(s, 400.0) * 3.0;   // sun disc
          c += vec3(1.0,0.5,0.25) * pow(s, 8.0) * 0.45;     // glow
          gl_FragColor = vec4(c,1.0);
        }`,
    }));
    g.add(sky);

    // ---- roof ----
    // weathered roofing concrete: cracks in relief, damp patches a little glossier
    const roofMat = K.surface(K.concrete('#55545a', 5), { normal: 3, rough: [0.5, 0.95] });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(26, 1, 20), roofMat);
    roof.position.y = -0.5;
    roof.receiveShadow = true;
    g.add(roof);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(11, 11),
      K.surface(K.helipad(), { normal: 2, rough: [0.45, 0.9] }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.005;
    pad.receiveShadow = true;
    g.add(pad);
    // puddles from the last rain: thin, mirror-smooth, reflecting the sky
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x1a1820, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.55, depthWrite: false });
    for (const [x, z, sx, sz, rot] of [[-5.2, 2.6, 1.6, 0.9, 0.4], [4.4, -3.6, 1.2, 0.7, -0.3], [6.1, 3.8, 0.8, 0.5, 1.1], [-3.0, -4.4, 0.9, 0.6, 0.2]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
      p.scale.set(sx, sz, 1);
      p.rotation.set(-Math.PI / 2, 0, rot);
      p.position.set(x, 0.008, z);
      p.userData.noFade = true;
      g.add(p);
    }
    // building body below the roof
    const body = new THREE.Mesh(new THREE.BoxGeometry(25.6, 80, 19.6),
      new THREE.MeshStandardMaterial({ color: 0x3a3440, emissive: 0xffffff, emissiveMap: K.windows(), emissiveIntensity: 0.6, roughness: 0.8 }));
    body.position.y = -41;
    g.add(body);

    // ---- parapet walls (the arena walls for wall combos) ----
    const wallMat = K.surface(K.concrete('#6b6870', 1.5), { normal: 3, rough: [0.7, 0.95] });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8a8790, roughness: 0.55, metalness: 0.3 });
    const b = this.bounds;
    const walls = [
      [0, -(b.hz + 0.15), 2 * b.hx + 0.6, 0.3, 1.0],  // back
      [-(b.hx + 0.15), 0, 0.3, 2 * b.hz + 0.6, 1.0],  // left
      [(b.hx + 0.15), 0, 0.3, 2 * b.hz + 0.6, 1.0],   // right
      [0, (b.hz + 0.15), 2 * b.hx + 0.6, 0.3, 0.55],  // front (low so the camera sees over it)
    ];
    for (const [x, z, w, d, h] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.08, d + 0.1), capMat);
      cap.position.set(x, h + 0.04, z);
      g.add(cap);
    }
    // safety railing on the back wall
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd8b030, metalness: 0.5, roughness: 0.4 });
    for (let i = -7; i <= 7; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), railMat);
      p.position.set(i * (b.hx / 7), 1.4, -(b.hz + 0.15));
      g.add(p);
    }
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2 * b.hx, 8), railMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set(0, 1.8, -(b.hz + 0.15));
    g.add(topRail);

    // ---- rooftop props ----
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.6, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.4, roughness: 0.6 });
    const ac = (x, z) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), metal);
      box.position.set(x, 0.55, z); box.castShadow = true; g.add(box);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20), dark);
      fan.position.set(x, 1.13, z); g.add(fan);
      const blades = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.1), metal);
      blades.position.set(x, 1.17, z); g.add(blades);
      updaters.push((t) => { blades.rotation.y = t * 0.4; });
    };
    ac(-10.5, -6); ac(-10.5, -3.5); ac(10.5, 5); ac(10.5, -7.5);
    // water tank on stilts
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.6, 24), new THREE.MeshStandardMaterial({ color: 0x6a4a35, roughness: 0.9 }));
    tank.position.set(9.5, 4.2, -8.2); tank.castShadow = true; g.add(tank);
    const tankTop = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 24), dark);
    tankTop.position.set(9.5, 5.85, -8.2); g.add(tankTop);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 6), dark);
      leg.position.set(9.5 + dx, 1.45, -8.2 + dz); g.add(leg);
    }
    // antenna with blinking beacon
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 9, 6), metal);
    mast.position.set(-9.5, 4.5, -8.5); g.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }));
    beacon.position.set(-9.5, 9.1, -8.5); g.add(beacon);
    updaters.push((t) => { beacon.visible = (t % 90) < 12; });
    // stairwell housing with a lit door
    const house = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3, 2.6), wallMat);
    house.position.set(-10.6, 1.5, 6.5); house.castShadow = true; g.add(house);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }));
    door.position.set(-8.89, 1, 6.5); door.rotation.y = Math.PI / 2; g.add(door);

    // ---- skyline ----
    const N = 260;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    bGeo.translate(0, 0.5, 0);
    const winTex = K.windows();
    winTex.repeat.set(2, 3);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x2c2638, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.85, roughness: 0.7, metalness: 0.2 });
    const city = new THREE.InstancedMesh(bGeo, bMat, N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const ang = K.rand() * Math.PI * 2;
      const r = 32 + Math.pow(K.rand(), 0.7) * 150;
      const w = 6 + K.rand() * 12;
      // near buildings stay below the roofline so the sunset sky stays visible
      const top = r < 70 ? -32 + K.rand() * 22 : -24 + K.rand() * (r / 5);
      const h = top + 70;
      p.set(Math.sin(ang) * r, -70, Math.cos(ang) * r);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), K.rand() * Math.PI);
      s.set(w, h, w * (0.6 + K.rand() * 0.8));
      m4.compose(p, q, s);
      city.setMatrixAt(i, m4);
      col.setHSL(0.72 + K.rand() * 0.1, 0.15, 0.12 + K.rand() * 0.1);
      city.setColorAt(i, col);
    }
    g.add(city);
    // a hero tower with a neon billboard
    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 140, 14), bMat);
    tower.position.set(-34, -40, -58);
    g.add(tower);
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(16, 4),
      new THREE.MeshBasicMaterial({ map: K.text('REALM CLASH', { color: '#ff3a8a' }), transparent: true, toneMapped: false }));
    bill.position.set(-34, 24, -50.9);
    g.add(bill);
    const bill2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5),
      new THREE.MeshBasicMaterial({ map: K.text('NEO KAIRO', { color: '#3af0ff' }), transparent: true, toneMapped: false }));
    bill2.position.set(30, 14, -55); bill2.rotation.y = -0.4;
    g.add(bill2);

    // ---- lighting ----
    const sun = K.keyLight(g, { color: 0xffb070, intensity: 1.35, pos: [-9, 6, -12], size: 11 });
    sun.target.position.set(0, 0, 0);
    g.add(new THREE.HemisphereLight(0x8a6ab0, 0x6a4030, 0.75));
    const fill = new THREE.DirectionalLight(0x7a8aff, 0.35);
    fill.position.set(6, 5, 10);
    g.add(fill);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false });
    for (const [x, z] of [[-7.7, 6.2], [7.7, 6.2]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), dark);
      pole.position.set(x, 1.6, z); g.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lampMat);
      bulb.position.set(x, 3.25, z); g.add(bulb);
      const pl = new THREE.PointLight(0xffd090, 0.8, 10, 2); pl.position.set(x, 3.1, z); g.add(pl);
    }

    // drifting dust in the warm light
    const motes = K.particles(150, { color: 0xffd0a0, size: 0.06, area: [16, 5, 12], mode: 'dust', opacity: 0.4 });
    g.add(motes.points);
    updaters.push(motes.update);

    return { group: g, update: (t) => updaters.forEach(u => u(t)) };
  },
};
