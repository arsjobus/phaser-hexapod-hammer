# HEXAPOD HAMMER - Roadmap

Legend: `[x]` done, `[ ]` to do. Each phase should end with a playable build (`npm run build`).

## Phase 1 - TypeScript migration and build pipeline  (DONE)
- [x] Move Phaser to an npm dependency, remove `phaser.min.js`
- [x] Vite build with relative `base: './'` (works from any sub-path, e.g. itch.io)
- [x] Convert `game.js` to TypeScript (strict mode, no `any`)
- [x] Split into modules: `config.ts`, `types.ts`, `scenes/`, `systems/` (`cycle.ts`, `musicClock.ts`)
- [x] `package.json` scripts: `dev`, `typecheck`, `clean`, `assets`, `build`, `preview`, `package`
- [x] Final product builds into `dist/` (index.html at the root, JS in `dist/bundle/`, art/audio in `dist/assets/`)
- [x] `npm run package` zips the contents of `dist/` for itch.io upload
- [x] Sprite generator now writes to `public/assets/`
- [x] Behaviour kept identical to the prototype (hop, mouse aim, 20 s barrage cycle)
- [ ] Browser play-test of the built `dist/` (do this once locally: `npm run build && npm run preview`)
- [x] `entities/` folder (created in Phase 2)
- [ ] `data/` folder (created in Phases 4-6 when there is something to put in it)

## Phase 2 - Core movement rework  (DONE)
- [x] World auto-scrolls left to right; hexapod anchored on the left (28% of screen width, `ANCHOR_X`)
- [x] Remove jump (and the hop input); SPACE only starts/restarts
- [x] `ScrollSystem`: one scroll speed drives backgrounds, ground and enemies (eases to 0 while latched/barraging)
- [x] `BeatClock` (builds on `systems/musicClock.ts`): current beat, bar, phase, next downbeat
- [x] Aim stays on the mouse (forward arc only); A/D is now a small nudge (+-14 px around the anchor, `NUDGE_RANGE`)
- [x] Split `MainScene` into entities (`Hexapod`, `Enemy`, `Bullet`) and systems (`ScrollSystem`, `BeatClock`, `Particles`) + `ui/Hud`
- [x] Enemies spawn just beyond the right edge and move left at scroll speed + their own speed
- [ ] Browser play-test of the Phase 2 build: pacing of enemy approach (they now close at scroll + own speed), aim feel, nudge range

## Phase 3 - New player design  (DONE, pending play-test)
- [x] Bigger hexapod sprite: 72x48 frames, ~66 px wide. Decision: **keep 320x180** (the walker is ~20% of the screen width; no need to rescale backgrounds, HUD and enemies)
- [x] Original futuristic walker design: armored hull, sensor head, hydraulic legs, glowing joints, back turret (3 heavy barrels)
- [x] Layered rig: `hexapod_far.png` (far legs) + `hexapod_hull.png` + `hexapod_near.png` (near legs) share one origin. Legs belong to the ground and are never offset
- [x] Walk cycle: 12 frames, alternating tripod, planted feet move at ground speed (`WALK_CYCLE_PX`); `SCROLL_SPEED` 72 px/s = one walk cycle per beat at 144 BPM
- [x] Latch animation: 4 plant steps over `LATCH_TIME` (legs splay and plant, hull lowers 1-4 px, anchor spikes and glow, armor flares, reactor runs hot)
- [x] No shake lift-off: ground rides the camera shake with the feet; the only hull motion during fire is a 1 px press DOWN onto the legs; scroll only starts after the feet release
- [x] `tools/gen_assets.py` generates all of the above
- [x] Sync fixes found while testing (see "How the sync works" in the README): missing barrage at every loop wrap, frame-quantized/jittery audio clock, hard-coded loop length, opening burst played with no fire
- [ ] Muzzle FX upgrade (smoke, heat shimmer on the barrels) - current flash/casing/recoil kept
- [ ] Browser play-test of the Phase 3 build: foot sliding on latch/release, hull press during the barrage, enemy approach pacing at the faster scroll, mp3 (Safari) offset via `AUDIO_OFFSET`

## Phase 4 - Enemy system  (DONE, pending play-test)
- [x] Enemies spawn just beyond the right edge (flyers may drop in from above it) and never pass behind the player: every unit has a `minGap` from the hexapod's x, rammers die on contact first
- [x] Data-driven waves (`src/data/waves.ts`): entry point (`right` / `above`), formation slot (column + row), spawn beat, hold time. Units walk/fly to their slot, then hold it by backpedaling at the scroll speed (legs animate backwards against the scroll, stop when the world is planted)
- [x] Enemy roster (`src/data/enemies.ts`): `crawler` (walker, rushes), `drone` (flyer, homes in), `swooper` (fast flyer, dives), `gunner` (ranged, aimed bolts that can be shot down), `heavy` (28 hp, slow, slams the hull). New sheets for swooper / gunner / heavy / bolt in `tools/gen_assets.py`
- [x] Waves scheduled by beat/bar, not seconds: `WaveDirector` runs on the music's run-beat; the cycle script says which wave starts on which of the 12 bars and from which cycle of the run it appears. Attacks start on a bar line, with a one-beat blink warning; gunners fire on their own beat; heavies slam every 2 beats
- [x] "Firing line" waves arrive during the advance, hold through the latch and are mown down by the barrage
- [x] `data/` folder created; `BootScene` loads and animates every enemy from the data table
- [ ] Browser play-test of the Phase 4 build: wave density per cycle (script in `CYCLE_SCRIPT`), hull damage balance (ram / bolt / slam values live in `ENEMIES`), gunner bolt speed, whether the heavy is too tanky for the light cannon

## Phase 5 - Music-sync overhaul + learning curve  (DONE, pending play-test)
- [x] Beat map per track (`src/data/beatmaps/hexapod_hammer.json`): BPM, cycle length, sections (barrage / advance / latch), accent beats, named fire patterns - all in beats. Parsed and validated at start-up (`src/data/beatmap.ts`); `config.ts` derives its timing constants from it
- [x] Cycle state machine on bar boundaries (`systems/cycle.ts`): ADVANCE -> telegraphed ramp (last bar: world slows to 55%, `LATCH IN n` countdown, edge pulse) -> LATCH -> BARRAGE on the drop. The validator rejects a map whose sections do not start and end on bar lines
- [x] Barrage fire comes from the beat map pattern (36 shots: 28 sixteenths + 8 thirty-seconds) instead of the hard-coded `SHOTS` table
- [x] Sync fix: a run now starts on the map's `startBeat` (bar 2). Before, `START_AT` was 0 although the docs said 3.3 s, so the first run opened over the 0:00 raid-fire burst and the latch clanks (16.7-20 s) played over a walking hexapod. The first cycle is now a normal cycle minus its opening barrage
- [x] Light cannon fires on the 8th notes (was a 0.22 s timer), accent beats get the bigger muzzle flash and recoil
- [x] Beat-reactive visuals (`systems/beatFx.ts`): ground glow and a faint skyline wash pulse every beat and hit hard on the map's accents; latch clanks shake the ground
- [x] Audio-offset calibration scene (press C on the title screen): click track on the Web Audio clock, taps read from DOM events, median error saved to localStorage and applied by `MusicClock`
- [x] Debug overlay (F2): clock source, reported output/base latency, applied offset, effective latency, frame time, beat flash
- [x] Waves start on bar lines (since Phase 4); each lesson now owns its own wave script
- [ ] Hazards on bar lines - nothing to schedule until hazards exist (terrain, later phase)
- [ ] Beat map from audio analysis instead of by hand (the bass peaks in the .ogg sit ~25 ms after the grid, worth measuring in-browser with the calibration scene)

### Phase 5 learning curve (introduction -> practice -> mastery)
- [x] `src/data/curriculum.ts`: every enemy type is met in three steps - INTRO (new enemy alone, one-line tip, damage x0.5), PRACTICE (mixed with what is known, x0.75), MASTERY (full mixes, full damage, loops forever). 10 lessons over 14 cycles: crawlers, drones, practice, gunners, swoopers, practice (2 cycles), heavy, practice (2 cycles), mastery I (4 cycles), mastery II
- [x] Lesson badge under the hull bar (`INTRO DRONES`, `PRACTICE FULL PATROL`, `MASTERY`) and a one-line coach (`ui/Coach.ts`) keyed to bars of the cycle; tips are validated against the pixel font and the screen width
- [x] Difficulty toned down: enemy hp, ram/bolt/slam damage and attack speeds lowered (`data/enemies.ts`), gunners fire every 6 beats instead of 4, heavy slams every 3 beats instead of 2, 0.5 s invulnerability after a hit (was 0.25 s), hull repairs +10 when a barrage ends
- [ ] Play-test the curve: is cycle 0 (16.7 s) a calm enough first minute, are the tips readable, is mastery II too soft/hard after the new numbers (all numbers live in `ENEMIES`, `LESSONS`, `BARRAGE_REPAIR`, `INVULN_TIME`)
- [ ] Retry from the lesson reached instead of from cycle 0 (needs a run-cycle offset in `BeatClock`; do it with the save system in Phase 8)

### Phase 5 follow-up: music/gameplay sync (found while starting Phase 6)
- [x] **Audio ran 3.33 s behind the game.** `seek: START_AT` was given to `sound.add()`, but Phaser's `play()` zeroes it (`resetConfig()`), so the track started at 0:00 while the clock assumed 0:03.3: the brutal raid fire was heard right after the red segment ended. Fixed with `music.play({ seek: START_AT })`; `MusicClock` now also checks the sound's real start position and follows it if the seek is ever ignored
- [x] Latch moved to the END of orange: the world keeps slowing through the whole latch segment and the legs clamp so that the plant animation ends exactly on the drop (`PLANT_BEAT`), where the brutal sound and the raid fire start together. The clank dust and ground slam now happen on the clamp, not at the start of orange
- [ ] Browser check of the drop: with F2 on, the beat box and the first heavy shot should land on the drop; if a device is still late/early, press C to calibrate

## Phase 6 - Level framework (10 levels)  (DONE, pending play-test)
- [x] Level definition format (`src/data/levels.ts`): track id, lessons per level, gates, damage/hp multipliers, backdrop palette; validated at start-up
- [x] Level flow: title card with level select -> waves -> mini-boss gate -> waves -> boss gate -> finishing barrage -> results (kills, hull %, rank) -> next level unlocks
- [x] Difficulty arc across 10 levels (L1-2 tutorial with tips and damage x0.5/0.75, L3-5 pressure, L6-8 escalation, L9-10 finale; `dmgMul` 1.0 -> 1.2, `hpMul` 1.0 -> 1.3, 100 s -> 160 s per level)
- [x] Per-level backdrop palettes (tints on sky / far / mid / ground, pixel art untouched)
- [x] HUD shows `LV n  CYCLE x/y`; gates show a banner and a `MINI-BOSS` / `BOSS` badge
- [x] Gates are elite wave scripts for now (new `heavyPair` wave); the real bosses plug in during Phase 7
- [ ] 3 distinct tracks and tempo/arrangement variants: all levels use the one track today. `config.ts` still derives its timing from the single beat map, so the second track needs those constants made per-track first
- [ ] Terrain (L3-5 were meant to add terrain): nothing to schedule until hazards exist
- [ ] Play-test the level lengths, the gate waves and the 1.0 -> 1.2 damage ramp (all numbers live in `LEVELS`)

## Phase 7 - Mini-bosses and bosses
- [ ] Beat-driven attack patterns (telegraph on the bar, strike on the downbeat)
- [ ] ~6 mini-bosses (reuse rigs with palette swaps/new attacks) and 10 bosses
- [ ] Latch-and-barrage as the boss damage window

## Phase 8 - Progression, unlockables, achievements
- [ ] Save system (localStorage with try/catch fallback)
- [ ] Unlockables: turret variants, leg skins, barrage patterns, alternate tracks
- [ ] Achievement registry + toast popups + gallery screen
- [ ] Between-level upgrade picks

## Phase 9 - Polish and release
- [ ] SFX and hit feedback/juice
- [ ] Leg-by-leg damage and overheat
- [ ] Controller and touch support, pause menu, settings (volume, audio offset)
- [ ] itch.io page, cover art, release packaging
