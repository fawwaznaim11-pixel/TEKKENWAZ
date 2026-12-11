/* =====================================================================
 * FighterModel — builds a jointed humanoid rig and sculpts a body on it
 * from smooth procedural shapes (tapered limbs, shaped torso, fists,
 * face, hair and clothing). No downloaded assets.
 *
 * The SKELETON is the contract: bone names (hips, spine, chest, neck,
 * head, uArmL, fArmL, handL, ..., thighR, shinR, footR) and their offsets
 * are what the AnimationController drives and what the hurtboxes hang
 * from. Only the meshes are cosmetic, so restyling a fighter never
 * changes how a fight plays out. To use a real skinned GLTF model, map
 * these names onto its skeleton (see README).
 * Local space: the fighter faces +Z, its left side is +X.
 * ===================================================================== */
/* ---------------------------------------------------------------------
 * Surface detail, generated once and shared by every fighter: normal +
 * roughness maps for skin pores, woven fabric and grained leather, so
 * light breaks up across surfaces instead of sliding over flat plastic.
 * (Skipped where there is no DOM, e.g. a headless simulation server.)
 * --------------------------------------------------------------------- */
RC.SurfaceKit = (() => {
  const cache = {};
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // height field → tangent-space normal map
  function normalTex(size, height, strength, repeat) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    return t;
  }
  // tiling value noise
  function noise(size, cells) {
    const g = [];
    for (let i = 0; i < cells * cells; i++) g.push(rnd());
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * cells, fy = y / size * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const sx = fx - x0, sy = fy - y0;
      const u = sx * sx * (3 - 2 * sx), v = sy * sy * (3 - 2 * sy);
      const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * u;
      const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * u;
      out[y * size + x] = top + (bot - top) * v;
    }
    return out;
  }

  function build() {
    if (cache.built || typeof document === 'undefined') return cache;
    const S = 256;
    // skin: fine pores + soft large-scale variation
    const pores = noise(S, 64), soft = noise(S, 8);
    const skin = new Float32Array(S * S);
    for (let i = 0; i < skin.length; i++) skin[i] = soft[i] * 0.35 - Math.pow(pores[i], 6) * 0.9;
    cache.skin = normalTex(S, skin, 2.2, [4, 4]);
    // fabric: an over-under weave with fibre noise
    const fib = noise(S, 128);
    const weave = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const cx = Math.floor(x / 8), cy = Math.floor(y / 8);
      const over = (cx + cy) % 2 === 0;
      const t = over ? Math.sin((x % 8) / 8 * Math.PI) : Math.sin((y % 8) / 8 * Math.PI);
      weave[y * S + x] = t * 0.8 + fib[y * S + x] * 0.25;
    }
    cache.fabric = normalTex(S, weave, 1.6, [10, 10]);
    // leather: pebbled grain with creases
    const peb = noise(S, 40), crease = noise(S, 6);
    const leather = new Float32Array(S * S);
    for (let i = 0; i < leather.length; i++) leather[i] = Math.pow(peb[i], 2) * 0.8 + Math.abs(crease[i] - 0.5) * 0.6;
    cache.leather = normalTex(S, leather, 2.6, [3, 3]);
    cache.built = true;
    return cache;
  }
  return { build };
})();

RC.FighterModel = class {
  constructor(character, outfitIndex = 0) {
    this.character = character;
    const b = character.build;
    const o = character.outfits[outfitIndex] || character.outfits[0];
    this.outfit = o;

    const mat = (color, rough = 0.65, metal = 0.0, extra = {}) =>
      new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
    const SK = RC.SurfaceKit.build();
    const tex = (n, scale) => (SK[n] ? { normalMap: SK[n], normalScale: new THREE.Vector2(scale, scale) } : {});
    const lip = new THREE.Color(o.skin).multiplyScalar(0.62);
    // skin: pores in the normal map, a warm sheen standing in for subsurface scattering
    const skinSheen = new THREE.Color(o.skin).lerp(new THREE.Color(0xff6040), 0.35);
    const fabric = (color, rough) => mat(color, rough, 0, Object.assign({ sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).multiplyScalar(1.6).addScalar(0.08) }, tex('fabric', 0.55)));
    const M = {
      skin: mat(o.skin, 0.56, 0, Object.assign({ sheen: 0.35, sheenRoughness: 0.5, sheenColor: skinSheen }, tex('skin', 0.28))),
      lip: mat(lip, 0.45),
      top: fabric(o.top, 0.82),
      bottoms: fabric(o.bottoms, 0.85),
      gloves: mat(o.gloves, 0.42, 0.0, Object.assign({ clearcoat: 0.35, clearcoatRoughness: 0.45 }, tex('leather', 0.6))),
      accent: mat(o.accent, 0.35, 0.2, { emissive: o.accent, emissiveIntensity: 0.25 }),
      hair: b.hair === 'mask'
        ? mat(o.hair, 0.4, 0.0, Object.assign({ clearcoat: 0.6, clearcoatRoughness: 0.3 }, tex('leather', 0.25)))   // glossy spandex mask
        : mat(o.hair, 0.7, 0, Object.assign({ sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(o.hair).addScalar(0.25) }, tex('fabric', 0.3))),
      shoes: mat(o.shoes, 0.5, 0, Object.assign({ clearcoat: 0.25, clearcoatRoughness: 0.5 }, tex('leather', 0.5))),
      sole: mat(o.sole !== undefined ? o.sole : 0xeeeeee, 0.7),
      wraps: mat(o.wraps, 0.9),
      eyeWhite: mat(0xf4f1ec, 0.25),
      iris: mat(o.eyes !== undefined ? o.eyes : 0x2a1a10, 0.2),
    };
    this.materials = M;

    const root = new THREE.Group();
    root.name = character.id;
    const bones = {};
    this.root = root;
    this.bones = bones;

    const bone = (name, parent, x, y, z) => {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      parent.add(g);
      bones[name] = g;
      return g;
    };
    const add = (parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const V2 = THREE.Vector2;
    const sph = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 12);
    /* A smooth limb hanging down -Y from its joint: radii are control
     * points from top to bottom (muscle bulges), with rounded ends. */
    const taper = (len, radii, segs = 18) => {
      const pts = [];
      const rAt = (t) => {
        const x = t * (radii.length - 1);
        const i = Math.min(radii.length - 2, Math.floor(x));
        const f = x - i, s = f * f * (3 - 2 * f);
        return radii[i] + (radii[i + 1] - radii[i]) * s;
      };
      const rt = radii[0], rb = radii[radii.length - 1], n = 16;
      for (let k = 0; k <= 5; k++) { const a = (k / 5) * Math.PI / 2; pts.push(new V2(Math.sin(a) * rb, -len - Math.cos(a) * rb * 0.7)); }
      for (let k = n - 1; k >= 1; k--) { const t = k / n; pts.push(new V2(rAt(t), -t * len)); }
      for (let k = 0; k <= 5; k++) { const a = (1 - k / 5) * Math.PI / 2; pts.push(new V2(Math.sin(a) * rt, Math.cos(a) * rt * 0.7)); }
      return new THREE.LatheGeometry(pts, segs);
    };
    /* Solid of revolution from [radius, y] pairs listed bottom → top. */
    const lathe = (pairs, segs = 24) => new THREE.LatheGeometry(pairs.map(([r, y]) => new V2(r, y)), segs);

    const L = b.limbs, S = b.shoulders, T = b.torso, H = b.hips, hs = b.headSize;
    const fem = b.gender === 'f';

    // ---------- skeleton (unchanged contract: hurtboxes hang off these) ----------
    const hips = bone('hips', root, 0, 0.99, 0);
    const spine = bone('spine', hips, 0, 0.1, 0);
    const chest = bone('chest', spine, 0, 0.2, 0);
    const neck = bone('neck', chest, 0, 0.31, 0);
    const head = bone('head', neck, 0, 0.08, 0);

    const sx = 0.19 * S;
    const uArmL = bone('uArmL', chest, sx, 0.25, 0);
    bone('fArmL', uArmL, 0, -0.29, 0);
    bone('handL', bones.fArmL, 0, -0.26, 0);
    const uArmR = bone('uArmR', chest, -sx, 0.25, 0);
    bone('fArmR', uArmR, 0, -0.29, 0);
    bone('handR', bones.fArmR, 0, -0.26, 0);

    const hx = 0.095 * H;
    const thighL = bone('thighL', hips, hx, -0.04, 0);
    bone('shinL', thighL, 0, -0.44, 0);
    bone('footL', bones.shinL, 0, -0.44, 0);
    const thighR = bone('thighR', hips, -hx, -0.04, 0);
    bone('shinR', thighR, 0, -0.44, 0);
    bone('footR', bones.shinR, 0, -0.44, 0);

    /* ================= TORSO ================= */
    const chestW = (fem ? 1.12 : 1.34) * S, chestD = 0.74 * T;
    // pelvis: hips flare then narrow into the waist
    add(hips, lathe([[0, -0.17], [0.11, -0.16], [0.15, -0.1], [0.165, -0.03], [0.155, 0.04], [0.14, 0.1], [0.13, 0.13]]), M.bottoms, 0, 0, 0, 1.12 * H, 1, 0.8);
    // belt + buckle
    const belt = add(hips, new THREE.TorusGeometry(0.148, 0.02, 8, 32), b.top === 'tank' ? M.wraps : M.accent, 0, 0.085, 0, 1.12 * H, 0.8, 1);
    belt.rotation.x = Math.PI / 2;
    add(hips, new THREE.BoxGeometry(0.06, 0.042, 0.02), b.top === 'tank' ? M.accent : M.top, 0, 0.085, 0.122);

    // abdomen: bare midriff under a crop top or shirtless, covered by a tank top
    const bare = b.top === 'bare';
    const belly = b.top === 'crop' || bare ? M.skin : M.top;
    add(spine, lathe([[0.135, -0.07], [0.126, 0.02], [0.12, 0.09], [0.126, 0.16], [0.134, 0.22]]), belly, 0, 0, 0, (fem ? 0.98 : 1.1) * T, 1, 0.74);
    if (b.top === 'crop') {
      // a hint of abdominal definition
      add(spine, sph(0.05, 12, 8), M.skin, 0, 0.06, 0.07, 1.3, 1.2, 0.45);
    }
    if (bare) {
      // six-pack: three rows of paired muscle pads, plus obliques
      for (let r = 0; r < 3; r++) for (const s of [1, -1]) {
        add(spine, sph(0.034, 14, 10), M.skin, s * 0.03, 0.165 - r * 0.058, 0.07 * T, 1.0, 0.85, 0.24);
      }
      for (const s of [1, -1]) add(spine, sph(0.05, 12, 8), M.skin, s * 0.1 * T, 0.06, 0.03, 0.6, 1.5, 0.9);
    }

    // ribcage / chest
    add(chest, lathe([[0.1, -0.1], [0.118, -0.05], [0.14, 0.02], [0.158, 0.12], [0.16, 0.2], [0.146, 0.26], [0.11, 0.305], [0.05, 0.33], [0, 0.335]]), bare ? M.skin : M.top, 0, 0, 0, chestW, 1, chestD);
    // shoulder blades give the back some shape
    for (const s of [1, -1]) add(chest, sph(0.06, 12, 8), bare ? M.skin : M.top, s * 0.075 * S, 0.19, -0.085 * T, 1.1, 1.3, 0.45);
    if (bare) {
      // heavy pecs and collarbones
      for (const s of [1, -1]) {
        add(chest, sph(0.08, 18, 12), M.skin, s * 0.075, 0.18, 0.072 * T, 1.3, 0.78, 0.62);
        add(chest, cap(0.011, 0.11), M.skin, s * 0.075 * S, 0.29, 0.075 * T).rotation.set(0, 0, s * (Math.PI / 2 - 0.15));
      }
    } else if (fem) {
      for (const s of [1, -1]) add(chest, sph(0.06, 16, 12), M.top, s * 0.058, 0.15, 0.072 * T, 1, 0.85, 0.85);
      // crop-top hem
      const hem = add(chest, new THREE.TorusGeometry(0.13, 0.012, 6, 32), M.accent, 0, -0.035, 0, chestW * 0.99, chestD, 1);
      hem.rotation.x = Math.PI / 2;
    } else {
      // pecs under the vest, and a chest stripe
      for (const s of [1, -1]) add(chest, sph(0.075, 16, 12), M.top, s * 0.072, 0.175, 0.07 * T, 1.25, 0.72, 0.6);
      add(chest, new THREE.BoxGeometry(0.045, 0.24, 0.012), M.accent, 0.07, 0.13, 0.125 * T).rotation.z = 0.5;
    }
    // trapezius slope from neck to shoulders (skin: the shoulders are bare)
    add(chest, sph(0.1, 20, 12), M.skin, 0, 0.275, -0.015, 1.55 * S, 0.5, 0.72);

    // neck
    add(neck, taper(0.15, [0.052, 0.056, 0.068].map(r => r * (fem ? 0.95 : S))), M.skin, 0, 0.1, 0);

    /* ================= HEAD ================= */
    // a wrestling mask covers the head down to the mouth; the chin stays bare
    const masked = b.hair === 'mask';
    const face = masked ? M.hair : M.skin;
    add(head, sph(0.108, 24, 18), face, 0, 0.122, -0.006, 0.88 * hs, 1.0 * hs, 1.0 * hs);   // cranium
    add(head, sph(0.085, 20, 14), face, 0, 0.07, 0.022, (fem ? 0.9 : 1.02) * hs, 1.0 * hs, 0.95 * hs); // cheeks & jaw
    add(head, sph(0.032, 12, 8), M.skin, 0, 0.012, 0.058, fem ? 0.9 : 1.2, 0.9, 1.0);         // chin
    add(head, sph(0.013, 10, 8), face, 0, 0.1, 0.1 * hs, 0.75, 1.3, 0.9);                     // nose
    for (const s of [1, -1]) add(head, sph(0.025, 10, 8), face, s * 0.094 * hs, 0.11, -0.005, 0.45, 1, 0.75); // ears
    if (masked) {
      // original mask design: a gold crest over the crown, angular eye frames and temple bolts
      const crest = add(head, new THREE.TorusGeometry(0.109, 0.011, 6, 32, Math.PI), M.accent, 0, 0.122, -0.006, 0.88 * hs, 1.0 * hs, 1.0 * hs);
      crest.rotation.y = Math.PI / 2;
      for (const s of [1, -1]) {
        const frame = add(head, new THREE.TorusGeometry(0.023, 0.0045, 6, 3), M.accent, s * 0.035 * hs, 0.126, 0.092 * hs, 1.25, 0.9, 1);
        frame.rotation.z = s > 0 ? Math.PI / 2 + 0.25 : -Math.PI / 2 - 0.25;
        const bolt = add(head, new THREE.BoxGeometry(0.008, 0.05, 0.012), M.accent, s * 0.085 * hs, 0.14, 0.045 * hs);
        bolt.rotation.set(0, s * 0.9, s * 0.45);
      }
      // the mouth opening, trimmed
      const lipRing = add(head, new THREE.TorusGeometry(0.03, 0.004, 6, 20), M.accent, 0, 0.05, 0.098 * hs, 1.1, 0.75, 1);
      lipRing.rotation.x = -0.2;
    }
    // eyes: white + iris, grouped so blinking can squash them
    this.eyes = [1, -1].map(s => {
      const g = new THREE.Group();
      g.position.set(s * 0.035 * hs, 0.124, 0.087 * hs);
      add(g, sph(0.017, 14, 10), M.eyeWhite, 0, 0, 0, 1.1, 0.75, 0.6);
      add(g, sph(0.0095, 10, 8), M.iris, 0, 0, 0.0075);
      head.add(g);
      return g;
    });
    // brows: a determined slant
    for (const s of [1, -1]) {
      add(head, new THREE.BoxGeometry(0.036, fem ? 0.005 : 0.008, 0.006), masked ? M.accent : M.hair, s * 0.035 * hs, 0.146, 0.1 * hs).rotation.z = s * (fem ? 0.14 : 0.22);
    }
    add(head, new THREE.BoxGeometry(0.032, 0.006, 0.008), M.lip, 0, 0.052, 0.104 * hs);       // mouth

    if (b.hair === 'ponytail') {
      // hair cap set back from the forehead, side-swept bangs, ponytail on a pivot
      const capGeo = new THREE.SphereGeometry(0.117, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const capM = add(head, capGeo, M.hair, 0, 0.122, -0.008, 0.93 * hs, 1.03 * hs, 1.04 * hs);
      capM.rotation.x = -0.38;
      // side-swept fringe lying on the forehead
      add(head, sph(0.05, 16, 10), M.hair, 0.028 * hs, 0.178, 0.066 * hs, 1.45, 0.38, 0.7).rotation.set(0.5, 0, 0.32);
      for (const s of [1, -1]) add(head, cap(0.014, 0.07), M.hair, s * 0.086 * hs, 0.1, 0.045 * hs).rotation.x = 0.15;
      const band = add(head, new THREE.TorusGeometry(0.106, 0.011, 6, 32), M.accent, 0, 0.17, -0.01, 0.93 * hs, 1, 1.05 * hs);
      band.rotation.x = Math.PI / 2 - 0.3;
      const tail = new THREE.Group();
      tail.position.set(0, 0.17, -0.105 * hs);
      head.add(tail);
      add(tail, new THREE.TorusGeometry(0.026, 0.01, 6, 16), M.accent, 0, -0.01, 0).rotation.x = Math.PI / 2;
      add(tail, taper(0.27, [0.032, 0.046, 0.038, 0.014]), M.hair, 0, -0.01, 0, 1, 1, 0.8);
      tail.rotation.x = 0.45;
      this.ponytail = tail;
    } else if (b.hair === 'mohawk') {
      // crest running front to back with short spikes, plus a full beard
      add(head, sph(0.05, 16, 10), M.hair, 0, 0.205, -0.012, 0.34, 0.62, 2.2);
      for (let i = 0; i < 6; i++) {
        const fin = add(head, new THREE.ConeGeometry(0.02, 0.07, 6), M.hair, 0, 0.225 - Math.abs(i - 2.5) * 0.01, 0.075 - i * 0.034);
        fin.rotation.x = -0.3 - i * 0.12;
      }
      add(head, sph(0.075, 20, 12), M.hair, 0, 0.042, 0.045, 1.18 * hs, 0.82, 0.82);          // beard
      add(head, cap(0.009, 0.04), M.hair, 0, 0.067, 0.104 * hs).rotation.z = Math.PI / 2;    // moustache
    }

    /* ================= ARMS ================= */
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const ua = bones['uArm' + side], fa = bones['fArm' + side], hd = bones['hand' + side];
      add(ua, sph(0.076 * L, 16, 12), M.skin, s * 0.01, -0.02, 0, 1.05, 1.0, 1.1);            // deltoid
      add(ua, taper(0.27, [0.07, 0.07, 0.06, 0.049].map(r => r * L)), M.skin, 0, -0.01, 0, 1, 1, 0.94);  // upper arm (bicep bulge)
      add(fa, sph(0.051 * L, 14, 10), M.skin, 0, 0, 0);                                       // elbow joint
      add(fa, sph(0.026 * L, 10, 8), M.skin, 0, 0.005, -0.036 * L, 1, 1.2, 0.8);               // point of the elbow
      add(ua, sph(0.045 * L, 12, 8), M.skin, 0, -0.17, -0.032 * L, 1.0, 2.0, 0.8);             // triceps
      add(fa, taper(0.235, [0.05, 0.056, 0.046, 0.037].map(r => r * L)), M.skin, 0, -0.005, 0, 1, 1, 0.9); // forearm
      add(fa, new THREE.CylinderGeometry(0.045 * L, 0.041 * L, 0.08, 14), M.wraps, 0, -0.2, 0);          // hand wraps
      if (b.pads) {
        // armoured shoulder pad with a glowing rim
        const pad = add(ua, sph(0.095 * L, 20, 14), M.gloves, s * 0.012, -0.005, 0, 1.2, 0.78, 1.2);
        pad.rotation.z = -s * 0.3;
        // trim ring lying on the dome's surface, a little above its widest point
        const ty = 0.035 * L, tr = Math.sqrt((0.095 * L) ** 2 - ty * ty);
        add(pad, new THREE.TorusGeometry(tr, 0.006, 6, 28), M.accent, 0, ty, 0).rotation.x = Math.PI / 2;
      }
      // fist: padded glove, rolled fingers, thumb, cuff
      add(hd, new THREE.CylinderGeometry(0.046 * L, 0.048 * L, 0.05, 14), M.gloves, 0, -0.012, 0);
      add(hd, sph(0.05 * L, 16, 12), M.gloves, 0, -0.065, 0.004, 0.86, 1.12, 1.06);
      const fingers = add(hd, cap(0.027 * L, 0.05), M.gloves, -s * 0.012, -0.1, 0.004);
      fingers.rotation.x = Math.PI / 2;
      // knuckle row, so the fist reads as a hand
      for (let k = 0; k < 4; k++) add(hd, sph(0.012 * L, 8, 6), M.gloves, -s * 0.004, -0.112, (k - 1.5) * 0.017 * L);
      const thumb = add(hd, cap(0.016 * L, 0.03), M.gloves, -s * 0.03, -0.07, 0.036);
      thumb.rotation.set(0.5, 0, s * 0.6);
      add(hd, new THREE.TorusGeometry(0.046 * L, 0.006, 6, 18), M.accent, 0, -0.035, 0).rotation.x = Math.PI / 2;
    }

    /* ================= LEGS ================= */
    const baggy = b.legs === 'cargo';
    const boots = b.legs !== 'joggers';            // cargo and wrestling tights go with boots
    const heavyLeg = b.legs === 'tights';
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const th = bones['thigh' + side], sh = bones['shin' + side], ft = bones['foot' + side];
      add(th, sph(0.105 * L, 16, 12), M.bottoms, 0, -0.02, 0);                                 // hip joint
      add(th, taper(0.42, (baggy ? [0.112, 0.114, 0.104, 0.09] : heavyLeg ? [0.108, 0.106, 0.09, 0.07] : [0.102, 0.098, 0.084, 0.068]).map(r => r * L)), M.bottoms, 0, -0.01, 0);
      add(sh, sph((baggy ? 0.088 : 0.068) * L, 14, 10), M.bottoms, 0, 0, 0);                  // knee
      add(sh, taper(0.41, (baggy ? [0.088, 0.09, 0.084, 0.076] : heavyLeg ? [0.07, 0.078, 0.064, 0.05] : [0.066, 0.072, 0.058, 0.046]).map(r => r * L)), M.bottoms, 0, -0.005, 0);
      if (baggy) {
        // cargo pockets
        add(th, new THREE.BoxGeometry(0.03, 0.1, 0.085), M.bottoms, s * 0.108 * L, -0.24, 0.005);
        add(th, new THREE.BoxGeometry(0.032, 0.012, 0.088), M.accent, s * 0.109 * L, -0.19, 0.005);
      } else {
        // side stripe (a lightning bolt of colour on the wrestler's tights)
        const stripe = add(th, new THREE.BoxGeometry(0.012, 0.34, 0.03), M.accent, s * 0.093 * L * (heavyLeg ? 0.98 : 1), -0.2, 0);
        stripe.rotation.z = s * 0.035;
      }
      if (boots) {
        // knee pads and boots up the shin, with laces
        add(sh, sph(0.07 * L, 14, 10), M.gloves, 0, -0.02, 0.05 * L, 1.05, 1.1, 0.7);
        add(sh, new THREE.CylinderGeometry(0.074 * L, 0.066 * L, 0.15, 16), M.shoes, 0, -0.36, 0.0);
        for (let k = 0; k < 4; k++) add(sh, new THREE.BoxGeometry(0.05 * L, 0.006, 0.01), M.wraps, 0, -0.31 - k * 0.03, 0.068 * L);
      } else {
        // kneecap under the fabric, sock cuff at the ankle
        add(sh, sph(0.03 * L, 10, 8), M.bottoms, 0, -0.01, 0.052 * L, 1.2, 1.1, 0.6);
        add(sh, new THREE.CylinderGeometry(0.05 * L, 0.052 * L, 0.045, 14), M.accent, 0, -0.395, 0);
      }
      // shoe: upper, sole and laces
      const boot = boots ? 1.12 : 1;
      add(ft, sph(0.06, 18, 12), M.shoes, 0, -0.028, 0.05, 0.86 * L * boot, 0.7 * boot, 2.0);
      add(ft, sph(0.06, 18, 10), M.sole, 0, -0.06, 0.05, 0.92 * L * boot, 0.24, 2.08);
      if (!boots) add(ft, new THREE.BoxGeometry(0.04, 0.012, 0.08), M.accent, 0, 0.008, 0.09).rotation.x = -0.35;
    }

    // overall size
    root.scale.setScalar(b.height);

    // rest pose: arms hang slightly out from the body
    bones.uArmL.rotation.z = -0.12;
    bones.uArmR.rotation.z = 0.12;

    // cache rest positions (hips height is animated as an offset)
    this.hipsRestY = hips.position.y;

    if (character.glb) this._attachGLB(character.glb);
  }

  /** Skin a GLB on the code-built skeleton: combat keeps reading the code bones, the GLB copies them each frame. */
  _attachGLB(url) {
    if (typeof document === 'undefined') return;           // headless sim server: skeleton only
    const cache = RC.FighterModel._glbCache || (RC.FighterModel._glbCache = {});
    const load = () => (cache[url] = cache[url] || new Promise((ok, fail) => new THREE.GLTFLoader().load(url, ok, undefined, fail)));
    const go = () => load().then((gltf) => {
      if (this.disposed) return;
      const skin = RC.FighterModel._cloneSkinned(gltf.scene);
      const map = {};
      const glow = [];          // this fighter's own copies of the glowing materials (eyes, runes), so mirror matches flare separately
      const own = {};
      skin.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          // GLB materials named after the outfit keys (skin, top, gloves...) take this fighter's outfit colours
          if (this.character.glbOutfit && o.material && this.materials[o.material.name]) o.material = this.materials[o.material.name];
          if (o.material && o.material.emissiveIntensity > 0 && o.material.emissive && o.material.emissive.getHex() !== 0) {
            const src = o.material;
            if (!own[src.uuid]) { own[src.uuid] = src.clone(); glow.push({ m: own[src.uuid], base: src.emissiveIntensity }); }
            o.material = own[src.uuid];
          }
        }
        if (o.isBone && this.bones[o.name]) map[o.name] = o;
      });
      const jaw = skin.getObjectByName('jaw');
      const tailB = skin.getObjectByName('ponytail');                                   // Aria: follows the code tail's spring + sway
      const eyeB = [skin.getObjectByName('eyeL'), skin.getObjectByName('eyeR')];         // follow the code eyes' blink
      // the code-built meshes stay as the (invisible) reference body; bones and hitboxes are untouched
      this.root.traverse((o) => { if (o.isMesh) o.visible = false; });
      this.root.add(skin);
      this.skin = skin;
      this.armCol = RC.ArmCollision ? new RC.ArmCollision(skin) : null;   // visual only: keeps fists/arms out of the body
      this.glowMats = glow.map((g) => g.m);
      this.syncSkin = () => {
        for (const n in map) map[n].quaternion.copy(this.bones[n].quaternion);
        if (map.hips) map.hips.position.copy(this.bones.hips.position);   // crouch, slam, knockdown move the hips
        if (tailB && this.ponytail) tailB.rotation.set(this.ponytail.rotation.x - 0.45, 0, this.ponytail.rotation.z);   // 0.45 = rest tilt baked into the mesh
        if (this.eyes) eyeB.forEach((b, i) => { if (b) b.scale.y = this.eyes[i].scale.y; });
        // face extras, set per frame by poses (visual only): jaw open 0..1, eye/rune flare 0..1; both ease back to rest
        this.jawK = RC.M.lerp(this.jawK || 0, this.jawOpen || 0, 0.25);
        this.glowK = RC.M.lerp(this.glowK || 0, this.eyeGlow || 0, 0.18);
        this.jawOpen = 0; this.eyeGlow = 0;
        if (jaw) jaw.rotation.x = 0.45 * this.jawK;
        for (const g of glow) g.m.emissiveIntensity = g.base * (1 + 1.3 * this.glowK);
        if (this.armCol) this.armCol.solve();
      };
      this.syncSkin();
    }).catch((e) => console.warn('GLB failed, keeping the code-built body:', url, e));
    if (THREE.GLTFLoader) go(); else addEventListener('gltf-loader-ready', go, { once: true });
  }

  /** Clone a skinned glTF scene so each fighter (mirror matches too) gets its own skeleton. */
  static _cloneSkinned(src) {
    const clone = src.clone(true);
    const bones = {};
    clone.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    clone.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const sk = o.skeleton;
      o.bind(new THREE.Skeleton(sk.bones.map((b) => bones[b.name]), sk.boneInverses.map((m) => m.clone())), o.bindMatrix);
    });
    return clone;
  }

  dispose() {
    this.disposed = true;
    this.root.traverse((o) => { if (o.geometry && !o.isSkinnedMesh) o.geometry.dispose(); });   // GLB geometry is shared via the cache
    Object.values(this.materials).forEach(m => m.dispose());
    (this.glowMats || []).forEach(m => m.dispose());
  }
};
