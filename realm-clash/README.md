# REALM CLASH — 3D 1v1 Fighting Game

Browser-based 3D fighter built on Three.js (WebGL). **Current build: Stages 1–6**:
three arenas and two fighters that two players control locally in best-of-3 matches, with a full
attack set, hitbox/hurtbox hit detection, high/low blocking, perfect guard,
throws, parries, counter hits, chains, juggles, wall splats, combo damage
scaling, three specials per fighter, a special meter and cinematic ultimates. It also has a 3D character select,
60-second rounds, K.O./time-out/PERFECT, a results screen with rematch, and a training mode.
It has music for each arena, crowd and ambience, an announcer, limb trails, impact lighting,
character intro routines and an Options screen. Every sound is synthesised in the browser,
so there are no audio files to download.

## Run it

**Option A, double-click:** open `index.html` in Chrome, Edge or Firefox. You need
an internet connection the first time, because Three.js loads from unpkg.com.

**Option B, local server** (recommended, and needed later for the online mode):

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Then open http://localhost:8080. No Node or Python is required.

## How to play with your friend (same keyboard or two gamepads)

1. **LOCAL VERSUS** → each player picks a fighter and outfit → pick an arena → both press **READY** (or click **FIGHT!**).
   The match is **best of 3 rounds**, each 60 seconds.
2. "Forward" always means *toward your opponent*, so controls flip automatically when you swap sides.

| Action | Player 1 | Player 2 |
|---|---|---|
| Walk forward / back | `A` / `D` | `←` / `→` |
| Jump (hold a direction to jump that way) | `W` | `↑` |
| Crouch | `S` | `↓` |
| Sidestep into / out of the screen | `Q` / `E` | `Num7` / `Num9` (or `O` / `L`) |
| Dash, then hold to run | tap forward twice | tap forward twice |
| Backdash | tap back twice | tap back twice |
| Attack buttons **1 · 2 · 3 · 4** | `F` `G` `C` `V` | `J` `K` `N` `M` (or `Num4` `Num5` `Num1` `Num2`) |

The attack buttons are left punch (1), right punch (2), left kick (3) and right kick (4).
Directions are relative to your opponent: `f` = toward them, `b` = away, `d` = down.

| Move | Input | Hits | Notes |
|---|---|---|---|
| Light Punch | 1 | high | fast (8f); chains into 2, 3 or 4 |
| Heavy Punch | 2 | high | knocks down on counter hit; chains into 3 / 4 |
| Left Kick | 3 | mid | chains into 2 / 4 |
| Right Kick | 4 | high | big damage, slow; knocks down on counter hit |
| High Attack | f+2 | high | lunging hook, long reach |
| Low Kick | d+3 | low | must be crouch-blocked |
| Low Attack (sweep) | d+4 | low | knocks down, very unsafe if blocked |
| Crouch Attack | d+1 / d+2 | mid | blockable standing or crouching; chains into d+4 |
| Jump Attack | any button in the air | mid | |
| Grab | 1+3 | throw | unblockable; ducked by crouching |
| Throw | b+1+3 | throw | throws them over you, swapping sides |
| Counter Attack | 2+4 | — | parry stance: catches a high/mid and auto-counters |
### Specials & ultimates

Specials need no meter. Ultimates need a **full special meter**, which fills as you deal *and* take damage.

| Input | ARIA KADE (Street Kickboxing) | GORAN STAHL (Iron Grappling) | ADAM THIAGO (Pro Wrestling Powerhouse) | ADAM KHUSAIRI (Ashen Realm Grappling) |
|---|---|---|---|---|
| 3+4 | **Cyclone Heel**: spinning kick, knockdown, wall splat | **Forge Uppercut**: launcher | **Thunder Lariat**: charging clothesline, big reach, knockdown, wall splat | **Fang Breaker**: both claws raised and raked down, knockdown, wall splat |
| f+3+4 | **Flash Step Jab**: dash punch, reaches ~2.6 m, chains into 3 / 4 | **Iron Embrace**: command grab; catches crouchers and can't be broken | **Titan Bomb**: command slam (38 damage); can't be broken | **Shadow Pounce**: panther leap across the arena, knockdown |
| d+3+4 | **Skybreaker**: rising kick launcher | **Anvil Drop**: hammer slam, hits opponents lying down and bounces them up | **Crater Knee**: rising knee launcher | **Rising Claw**: upward claw launcher |
| **1+2** (full meter) | **ULT: Tempest Rush**: 9-hit cinematic of her own kicks and knees | **ULT: Meltdown Finisher**: liver blow, headbutt, hammer, uppercut, slam | **ULT: Main Event**: chops, forearm, European uppercut, knee, finishing lariat | **ULT: Ashen Eclipse**: claw rakes, backhand, rising claw, Fang Breaker |

### Each fighter's own moves and strings

Every fighter has command moves (direction + button) that only they have, and their strings branch from the shared opener into their own follow-ups.
Each ultimate is built from that fighter's own moves.

| | Command moves | Strings |
|---|---|---|
| **ARIA** | **b+1** Elbow Spike (fast mid) · **df+4** Switch Kick (body kick) · **b+4** Crescent Axe (overhead heel, knockdown on counter) · **f+3** Flying Knee (launcher) | **1, 4, 4** · **b+1, 4, 4** · **4, 4** (Spinning Back Kick, wall splat) |
| **GORAN** | **f+1** Liver Breaker · **df+2** Smelter Hammer (overhead fist) · **b+1** Shoulder Tackle (knockdown, wall splat) · **db+3** Rivet Stomp (low) | **1, 1** (Foundry Headbutt) · **f+1, 2** · **2, 2** |
| **ADAM** | **f+1** Knife-Edge Chop · **b+2** Forearm Smash · **f+4** Big Boot (knockdown) · **df+2** European Uppercut (launcher) · **f+3** Dropkick (knockdown, wall splat) | **1, 1, 2** · **f+1, 2** · **2, 4** (Big Boot) |
| **KHUSAIRI** | **df+1** Claw Rake · **b+2** Obsidian Backhand (spinning, wall splat) · **db+4** Panther Tail (low spinning sweep, knockdown) | **1, 1, 2** · **df+1, 2** · **3, 2** |

"f" is toward the opponent, "b" away, "d" down, "df" down-forward, "db" down-back.

Adam is the slowest fighter and hits the hardest. His moves have long startup, so land them as punishes or at the end of a combo.

Ultimates freeze the fight for a close-up and the move's name, and are invincible during startup.
If the opening strike lands, a cinematic combo plays. Blocking it stops the cinematic, though you take a little chip damage.
Ultimate damage doesn't refill the attacker's meter.

### Grabs & throws
Grabs are **paired animations**. Both fighters follow one shared, keyframed choreography, so their bodies, hands and timing stay together.
The attacker's arms use IK to keep their hands on the opponent's body throughout. The throw you get depends on the situation:

| Situation | Throw |
|---|---|
| **1+3** from the front | Signature grab: Aria **Shoulder Throw**, Goran **Knee Breaker** (collar tie, two knees, headbutt, shove), Adam **Body Slam** |
| **b+1+3** | **Spinning Toss**: swings the opponent round in a half circle and lets go behind you (you swap sides) |
| Grab an opponent who has their **back** to you | **Back Suplex** (bridging) — can't be broken |
| Grab an opponent turned **side-on** (e.g. after a sidestep) | **Leg Sweep** takedown |
| Grab an opponent **during their attack's startup or recovery** | **Counter Throw**: arm lock and flip, +25% damage, brief slow motion. Can't be broken |
| Goran f+3+4 / Adam f+3+4 | **Iron Embrace** (bear hug into belly-to-belly) / **Titan Bomb** (shoulder hoist into a powerbomb). Command grabs can't be broken |

- **Escape:** press **1 or 2** in the first 16 frames of a breakable grab.
- **Damage:** applies once, when the opponent hits the mat. They land lying down, then get up as normal.
- **Camera:** during a throw it eases in to a closer three-quarter angle and follows the body through the air.
- **Arena edge:** a throw started near the wall shifts inward, so nobody gets stuck in the wall mid-throw.

All of this runs in the deterministic simulation, so an online server would replay exactly the same throw.

### Combos
- **Chains**: 1→2, 1→3, 1→4, 2→3/4, 3→2/4, d+1→d+4, Flash Step→3/4. Press the next button as the hit lands.
- **Juggles**: after a launcher (Skybreaker, Forge Uppercut) or a ground bounce (Anvil Drop),
  keep hitting the opponent in the air. Example (Aria): **d+3+4, 3, 2**. Example (Goran): **3+4, then d+3+4 as they land**.
- **Damage scaling**: each extra hit in a combo is worth less (100%, 90%, 80% … down to 30%), and every air hit pops the opponent lower, so combos always end.
- **Wall splat**: right kick, heavy punch, f+2, the counter attack and Cyclone Heel pin an opponent who is within half a metre of the wall.
  So does knocking someone into the wall mid-combo. A splatted opponent can take a few more hits before sliding down.
- When a combo ends the HUD shows the total, e.g. **5 HITS · 63 DAMAGE**.

**Defence:**
- Hold **back** to block highs and mids. Hold **down-back** to block lows.
- **Perfect guard**: press back just as the attack arrives (within 5 frames). You take no chip damage, recover faster and push the attacker away. It also fills more meter.
- Crouch to duck highs and grabs, but mids hit you.
- Break a grab by pressing **1 or 2** right after you're grabbed.
- Sidestep to evade straight attacks: attacks don't track you once they've started.
- Hitting an opponent during their attack's startup or recovery is a **COUNTER HIT** (+25% damage, longer stun, some moves knock down).
- Press any button while down to get up sooner.

### Controller (PlayStation / Xbox)
The first controller is P1 and the second is P2. **Options → CONTROLLERS** swaps them, so one player can use the keyboard and the other the only controller.
A notice shows when a controller connects.

| Button (PlayStation / Xbox) | In a fight | In menus |
|---|---|---|
| Left stick or D-pad | move, crouch, jump | move between buttons, slide volumes |
| □ / X, △ / Y, ✕ / A, ○ / B | 1, 2, 3, 4 (left punch, right punch, left kick, right kick) | ✕ / A selects, ○ / B goes back |
| L1 / LB, R1 / RB, right stick up/down | sidestep in / out | rotate fighter (select screen) |
| L2 / LT | 1+3 grab | |
| R2 / RT | 3+4 special | |
| L3 (click left stick) | 1+2 ultimate | |
| R3 (click right stick) | 2+4 parry | |
| START / Menu | pause / resume | FIGHT! on the select screen |
| SELECT / View | | next arena on the select screen |
`Esc` pauses (Resume / Restart / Fighter & Arena Select / Main Menu). `H` hides the controls strip.
`F3` shows hurtboxes (yellow/red/blue by zone), live attack hitboxes (red) and a state readout.
`F4` fills both players' meters, a practice aid for trying the ultimates (training refills them automatically).
The Controls screen has the full move list.

Note: some cheap keyboards can't register many keys at once ("ghosting"). If moves drop,
one player should use a gamepad. Every key can be rebound in `js/core/Config.js → RC.Bindings`.

### Character select
Both players choose at the same time, with the mouse or their own fight keys:

| Action | Player 1 | Player 2 |
|---|---|---|
| Change fighter | `A` / `D` | `←` / `→` |
| Change outfit | `W` / `S` | `↑` / `↓` |
| Rotate your fighter (or drag them with the mouse) | hold `Q` / `E` | hold `O` / `L` |
| Preview the next special (the fighter performs it) | `C` (3) | `N` (3) |
| READY / un-ready | `F` (1) / `G` (2) | `J` (1) / `K` (2) |

You can also click a special in the list to preview it. Ultimates play their whole cinematic string.
When both players are READY the fight starts. Pick the arena by clicking its card. `Enter` starts the fight too, and `Esc` goes back.

### Rounds
- Each round opens with **ROUND 1 / ROUND 2 / FINAL ROUND**, then **FIGHT!**. Nobody can move before FIGHT!.
- **K.O.** ends the round with slow motion. If both fighters drop on the same frame it's a **DOUBLE K.O.** and nobody scores.
- If the 60-second clock runs out (**TIME UP**), more health wins the round. Equal health is a **DRAW**, also with no point.
  The clock turns red under 10 seconds, and it stops during ultimate cinematics.
- **PERFECT!** means a K.O. without taking any damage.
- Round wins show as diamonds under each health bar. The round winner strikes a victory pose.
- Your special meter carries over between rounds, but health refills.
- First to 2 round wins takes the match. If draws drag it out, the match is capped at 5 rounds.
- **Results screen:** winner, score and stats (damage dealt, best combo, ultimates landed, perfect rounds),
  then **REMATCH** (same fighters and arena), **CHARACTER SELECT** or **MAIN MENU**.

### Training mode
**TRAINING** on the title screen: no clock, no K.O., and health and meter refill a moment after each combo ends.
Both players can still control their fighter, so a friend can act as the dummy or practise against you.

### Sound, effects & options
- **Music:** each arena has its own theme: club techno in the Underground Club, synthwave on the Rooftop, and taiko drums with a drone in the Temple. The menus have a calmer track.
  Extra layers kick in for the final round, the last 15 seconds and when someone is low on health.
- **Ambience:** a murmuring crowd in the club, which cheers big combos and K.O.s and jumps when the action is hot. Rooftop wind and traffic, temple wind and dripping water.
- **Announcer:** "Round one… Fight!", "K.O.!", "Perfect!", "Time!", the winner's name, and fighter names on the select screen.
  It uses your browser's built-in speech voice, which varies by browser and operating system. Turn it down or off in Options.
- **Round bell** at FIGHT!, and a ticking clock in the last 10 seconds.
- **Visual effects:**
  - **Limb trails:** glowing ribbons behind strikes, gold for ultimates.
  - **Afterimages:** for Flash Step and ultimates.
  - **Hits:** a brief body flash, a head jolt on impact, coloured impact light and sweat spray on heavy hits.
  - **Camera:** a zoom punch on heavy hits and speed lines on counters.
  - **Slams:** floor cracks.
  - **Ultimates:** letterbox bars.
  - **Low health:** a red pulse around the screen.
  - **K.O.:** slow motion with a close-up camera.
- **Animation:** each fighter has a round-intro routine. Aria springs on her toes and flicks jabs, and Goran pounds his chest and cracks his neck.
  The loser on time ends up hands on knees. Hit reactions rock the body side to side through a combo, heavy hits make the defender stumble, fighters blink and Aria's ponytail swings.
- **Options** (title screen or pause menu):
  - **Volume sliders:** master, music, effects, crowd/ambience and announcer.
  - **On/off toggles:** screen shake, hit flashes and motion trails.
  - **Graphics:** HIGH, or LOW for weaker computers (no shadows, lower resolution).
  - **Buttons:** TEST SOUND and RESET TO DEFAULTS.

  Settings are saved in the browser. `Esc` closes the Options and Controls screens.

Audio starts after your first key press or click, because browsers require that.

## Project layout

```
index.html               page, HUD and menus
css/style.css            fighting-game UI styling
serve.ps1                zero-dependency local web server
js/core/Config.js        all tuning numbers, key bindings, input packing (for netcode)
js/core/Settings.js      player options (volumes, effects, quality), saved in localStorage
js/core/InputManager.js  keyboard + gamepad → per-player input each frame
js/core/PadMenu.js       controller navigation for the menus, Start to pause
js/data/characters.js    roster: name, style, stats, outfits, specials, body build
js/data/moves.js         every attack as data: frames, damage, level, hitboxes, chains,
                         specials and ultimates (with their cinematic scripts)
js/systems/
  PlayerController.js    fighter state machine: movement, attacks, input buffer, chains,
                         hitstun/blockstun, knockdown/juggle/get-up, throws
  CombatSystem.js        hit detection, block / perfect guard, counter hits, parry, throws,
                         command grabs, wall splats, meter, ultimate cinematics, K.O.
  ComboSystem.js         combo counter, damage scaling, juggle decay, wall-splat limits, combo end
  AnimationController.js procedural animation for every state & move + 2-bone leg IK
  FighterModel.js        placeholder jointed body built from primitives (bone contract)
  ArmCollision.js        visual only: keeps a fighter's arms out of their own body and each other
  HitboxSystem.js        bone-attached hurtboxes (high/mid/low) + debug view
  EffectsManager.js      hit sparks, shock rings, impact lights, sweat, dust, floor cracks, K.O. burst
  FighterFX.js           per-fighter visuals: limb trails, afterimages, hit flash, flinch, blink, ponytail
                         (runs after each sim step, so it never changes hit detection)
  AudioManager.js        Web Audio engine: SFX, music sequencer (one theme per arena), ambience,
                         crowd reactions, reverb, mixer buses, speech-synthesis announcer
  CameraController.js    side-view camera: frames both, zooms, rotates on sidesteps, shake
  MatchManager.js        fixed 60 Hz sim: hitstop → fighters → push → walls → combat → K.O.
  ArenaManager.js        loads/unloads arenas
  UIManager.js           screens + HUD (health, combo counter, callouts, banners)
js/dev/CombatTests.js    run RC.runCombatTests() in the console: 64 scripted combat, round-flow and presentation checks
js/arenas/
  ArenaKit.js            procedural textures, particles and lights (no downloaded assets)
  UndergroundClub.js     octagon cage, neon signs, animated crowd, overhead rig
  RooftopShowdown.js     helipad roof, sunset sky shader, instanced skyline, walls
  AbandonedTemple.js     pillars, guardian statue, flickering braziers, light shafts
js/main.js               bootstrap and fixed-timestep game loop
```

### Design choices that matter for later stages
- **Deterministic fixed-step simulation.** Gameplay runs at exactly 60 Hz from
  input objects only, and rendering is separate. Inputs pack into a 10-bit
  integer (`RC.packInput`). Stage 7's online mode sends only those bits, and the
  server runs the same `MatchManager` as the authority.
- **Hurtboxes are separate from the meshes.** Attack hitbox spheres ride on the
  attacking limb's bones and are tested against `HitboxSystem` hurtboxes, never
  against the models, so a high attack really does pass over a crouching head.
- **The sim emits events, presentation reacts.** `CombatSystem` never plays
  sounds or spawns sparks. It pushes `hit` / `block` / `parry` / `ko` … events
  that `main.js` turns into effects, audio and HUD updates. An online server can
  run the same sim with no graphics.
- **Balancing** is editing numbers in `moves.js` (frames, damage, reach,
  pushback) and `Config.js` (health, counter-hit bonus, throw-break window…).
  After any change, run `RC.runCombatTests()` in the browser console.
- **Adding a fighter** means appending an entry to `RC.Characters`. **Adding an
  arena** means a new file registering `RC.Arenas.<id>` with `bounds` and
  `build(scene)`, plus its id in `ArenaManager.list()`.

## Entrance cutscene

The first round of every Local Versus match opens with a cutscene. Training mode skips it.
- **Each fighter's shot:** they walk in from behind their mark under a low camera that tracks them looking up. Their name card slides in and the announcer calls their name. Then the camera arcs around and pushes in on their signature pose:
  - **Aria:** a head-high kick, then a deep stance and a "come on" wave.
  - **Goran:** a neck roll, both arms snapped up into a flex, then a trembling crab pose.
  - **Adam:** points to the sky, throws his arms wide in a roar, then drops into a wrestler's crouch.
  - **Adam Khusairi:** prowls in hunched low, sinks into a panther crouch, coils, then rears up roaring with claws raised: his jaw drops open and his eyes and runes flare. He finishes in a low stalking crouch, head cocked.
- **The big moment of each pose** gets a camera punch-in, a thud and a crowd pop.
- **Face-off:** the VS card shows over a low shot that rises into the fight camera, then ROUND 1 → FIGHT!
- **Skipping:** either player presses an attack button (a fresh press; holding a key doesn't count).
- **Determinism:** the cutscene runs on sim frames like everything else, so it's deterministic.
- **Placeholder animation:** the poses are procedural keyframes, like the rest of the animation. They're not motion capture.
## Victory cutscene

The match winner gets a cutscene of about 6 seconds before the results screen. A draw goes straight to results.
1. **Over the fallen:** the camera sits low behind the beaten opponent, looking up at the winner, who stands catching their breath.
2. **To the crowd:** the winner turns to the audience and celebrates. A close camera arcs around them. Their name card reads "MATCH WINNER · 2–0", and the announcer calls the winner.
   - **Aria:** a fist pumped to the sky with a hop, points straight at the camera, then both arms up, bouncing on her toes.
   - **Goran:** pounds his chest, holds a trembling crab flex, then roars with both fists overhead.
   - **Adam:** shows off an invisible title belt, flings his arms wide, then a "number one" finger to the sky.
   - **Adam Khusairi:** touches the fang of his mask, drops to one knee and drives a fist into the mat on the beat (his eyes flare), then rises and roars with both claws up. The camera dips with him while he kneels.
3. **Crane shot:** the camera rises and pulls back over the arena, then the results screen comes up.

The big beat of each celebration gets a punch-in and a crowd pop. Either player can skip to the results with an attack button.

## Character models

All four fighters use Blender-made models (`assets/characters/*.glb`) skinned to the game's own skeleton. The game still poses that skeleton, and each model copies its bones every frame, so moves, throws and hitboxes are exactly as before.
- **Aria, Goran, Adam** (`glbOutfit: true`): the model's parts take the selected outfit's colours, so every outfit still works.
- **Adam Khusairi** keeps his own materials, with a jaw and glowing eyes and runes that his cutscenes drive.
- **Eyes and hair:** the models have extra bones for blinking (all three) and Aria's ponytail, driven by the same blink and sway as before.
- **Old look:** remove `glb` from a fighter's entry in `js/data/characters.js` to go back to the built-in body.
- **Offline:** if a model can't load, that fighter falls back to the built-in body.

## Arenas & camera

- **Nothing blocks the shot.** Any cage panel, post, pillar, statue or prop that comes between the camera and a fighter fades out, then comes back once it's out of the way. A pillar fades as one piece.
- **The camera stays in the arena.** Each arena has a camera zone (in front of the first row of seats, on the roof, out of the temple's back wall). When the camera has to come in closer, the lens widens so both fighters stay in frame.
- **Surfaces.** Concrete, stone, the canvas mat and the helipad get relief (normal maps) and varied shine (roughness maps) built from their own generated textures. Each arena also has its own reflection lighting: neon in the club, sunset on the roof, moon and firelight in the temple. The rooftop has rain puddles.
- All of this is procedural, so there are no downloaded textures. Photo-scanned materials would still look better: swap them in through `js/arenas/ArenaKit.js`.
## Models, materials & artist-made characters
The fighters are built in code from smooth lathe and ellipsoid parts on a 20-bone skeleton. They have defined muscles, joints, faces, hair or a mask, and clothing.
Materials are physical (PBR) with generated normal maps for skin pores, woven fabric and leather grain.
Animation is procedural and frame-accurate. A visual-only layer (`FighterFX`) adds breathing, weight shifts, look-at, hit shake and smooth blending between stances, without touching the fight.

Hit reactions depend on the hit. Light hits flick the body, heavy hits make it stagger back a step, and counter hits spin it. Low kicks buckle the struck knee, and the body twists away from the side that was hit.

Dev checks: in the browser console run `RC.runCombatTests()` (64 combat checks) and `RC.runThrowTests()` (47 throw checks). The throw checks cover hand contact, floor clipping, body overlap, single damage, escapes, choice of throw and the arena wall.

Code-built models have a ceiling well below Tekken or Street Fighter quality. **[ASSET_PIPELINE.md](ASSET_PIPELINE.md)** explains how to replace them with sculpted, textured and rigged `.glb` characters without changing any combat code.

## Offline play
Download `three.min.js` (r149) into `vendor/` and change the `<script src>` in
`index.html` to `vendor/three.min.js`.

## Roadmap
- [x] **Stage 1** — 3D arenas, two controllable fighters, fighting camera
- [x] **Stage 2** — local 2-player (keyboard + gamepad), collision, walls, sidesteps, dashes
- [x] **Stage 3** — attacks, hitboxes, blocking (high/low), damage, hitstun, throws, parry, K.O.
- [x] **Stage 4** — combos, launchers, wall/air combos, specials, meter, ultimates
- [x] **Stage 5** — 3D select screen (rotate model, preview specials, READY), best-of-3 rounds, 60s timer, K.O./time-up/PERFECT, results & rematch, training
- [x] **Stage 6** — music, ambience & announcer, limb trails, impact lights, hit flash, K.O. camera, intro/defeat animations, options
- [ ] **Stage 7** — online private rooms (Node.js + WebSocket server, room codes, authoritative sim)
- [ ] **Stage 8** — polish, performance and full testing
