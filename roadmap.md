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

## Phase 5 - Music-sync overhaul
- [ ] Beat map per track (JSON): sections, drops, barrage windows
- [ ] Cycle state machine on bar boundaries: ADVANCE -> telegraphed LATCH ramp -> BARRAGE on the drop
- [ ] Barrage fires on 16th/32nd notes locked to the track (already firing from the `SHOTS` table with a one-frame lead; move it to the beat map)
- [ ] Beat-reactive visuals (screen shake, ground glow, muzzle flash on kicks)
- [ ] Audio-offset calibration screen and a debug overlay showing effective latency
- [ ] Waves and hazards trigger on bar lines

## Phase 6 - Level framework (10 levels)
- [ ] Level definition format: track, BPM, backgrounds, wave script, mini-boss slot, boss
- [ ] Level flow: intro -> waves -> mini-boss -> waves -> boss -> results
- [ ] 3 distinct tracks and backgrounds first, tempo/arrangement variants across the 10 levels
- [ ] Difficulty arc: L1-2 tutorial, L3-5 terrain and pressure, L6-8 escalation, L9-10 finale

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
