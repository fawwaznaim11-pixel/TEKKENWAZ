# Character asset pipeline: from code-built fighters to artist-made ones

## Where the fighters stand today
REALM CLASH builds its fighters in code (`js/systems/FighterModel.js`). Each fighter is
about 120 smooth lathe and ellipsoid pieces hung on a 20-bone skeleton. The pieces include
muscle groups, kneecaps, elbows, knuckles, a face with eyes, lids and brows, hair or a mask,
and clothing parts. The materials are physical (PBR): skin has a procedural pore normal map
and a warm sheen in place of subsurface scattering, cloth has a woven normal map and fabric
sheen, and leather has grain with clear-coat.

**Honest limits.** That is as far as code-built geometry can go. It is not Tekken 8 or
Street Fighter 6 quality, and adding more primitives won't close the gap. That level needs:
- sculpted, skinned meshes of 40–80k triangles;
- 2–4K painted textures: albedo, normal, roughness, AO and thickness;
- hair cards;
- facial blend-shapes;
- motion-captured or hand-keyed animation.

Those are produced in Blender, ZBrush, Substance and similar tools by artists. They cannot be
written as code. The engine is ready to take such assets, described below.

## The contract an imported character must meet
The fight never looks at meshes, only at **bones**. Hurtboxes, hitboxes, IK and the camera
all hang off these names, so a GLB that provides them works without any combat changes:

```
root
└─ hips
   ├─ spine ─ chest ─┬─ neck ─ head
   │                 ├─ uArmL ─ fArmL ─ handL
   │                 └─ uArmR ─ fArmR ─ handR
   ├─ thighL ─ shinL ─ footL
   └─ thighR ─ shinR ─ footR
```

- **Units:** metres. The character faces **+Z** and stands at the origin, about 1.75 m tall.
- **Rest pose:** A-pose or T-pose. The animation code poses bones by their local rotation,
  so either retarget clips onto this hierarchy or keep the procedural poser.
- **Finger bones** (`index_01…`) and twist bones may be added. Combat ignores them, and they
  can carry hand poses (fist / open / grab).

## Recommended steps (per fighter)
1. **Model and sculpt** in Blender or ZBrush.
   - Body about 50k tris, head about 15k with eyes and teeth as separate meshes.
   - Hair as cards with alpha.
   - Design each fighter from their own concept art. Don't trace existing games' characters,
     outfits or logos.
2. **Texture** in Substance Painter or Blender.
   - Skin: albedo, normal (pores), roughness (oily T-zone, rough cheeks) and thickness for SSS.
   - Cloth: normal maps with seams, stitching and folds.
   - Export at 2K. Use KTX2/Basis compression for the web.
3. **Rig** with the bone names above. Rigify or Auto-Rig Pro work; rename on export.
   - Weight-paint the shoulders, elbows and hips carefully. Corrective blend-shapes help
     elbows and knees.
4. **Facial blend-shapes:** `neutral, angry, fight, pain, victory, defeat`, plus blink and
   jaw-open. The `FighterFX` layer already knows the fighter's state each frame and can drive
   these weights.
5. **Export** as `assets/characters/<id>.glb` (glTF binary).
   - Run `gltf-transform optimize --compress meshopt --texture-compress ktx2` on it.
   - Add a LOD1 at about 40% of the triangles for the select screen and far camera.
6. **Animations.** Two options:
   - Keep the procedural poser. It already handles every move with frame-accurate timing,
     plus IK feet. The imported skin simply follows the bones.
   - Or use clips per state. Mixamo is fine for prototyping, but fighting games need custom
     keyed or mocap clips. Name them after `fighter.state`/`move.anim`. An `AnimationMixer`
     cross-fades into them, and each clip's length must match the move's
     startup + active + recovery frames, or hitboxes desync.

## Loading in Three.js (where the code goes)
```js
// js/systems/FighterModel.js: after the procedural skeleton is built
const gltf = await new THREE.GLTFLoader().loadAsync(`assets/characters/${character.id}.glb`);
const skinned = gltf.scene;
skinned.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
// make the procedural bones drive the skin: copy rotations each frame (the bone names match)
const map = {}; skinned.traverse(o => { if (o.isBone && this.bones[o.name]) map[o.name] = o; });
this.root.add(skinned);
this.syncSkin = () => { for (const n in map) map[n].quaternion.copy(this.bones[n].quaternion); };
// then hide the code-built meshes: this.root.traverse(o => o.isMesh && !skinned.getObjectById(o.id) && (o.visible = false))
```
The simulation server for online play never loads meshes. It only needs the skeleton,
which stays code-built, so online matches stay in sync whatever the art looks like.

## Where to get artist-quality fighters
- Commission a character artist (ArtStation, Fiverr pro tier). Give them this document as
  the technical spec.
- AI 3D generators (e.g. Meshy, Tripo) can make rigged textured humanoids from concept
  images. Quality is mid-tier, below AAA, but it's a large step up from code-built primitives.
- Free or paid humanoid bases (e.g. MakeHuman / MPFB in Blender, CC0 licence) can be
  costumed and exported to this rig.
