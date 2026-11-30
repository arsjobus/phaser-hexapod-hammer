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

## Phase 3 - New player design
- [ ] Bigger hexapod sprite (~56-72 px wide; decide whether to keep 320x180 or move to 480x270)
- [ ] Original futuristic walker design: armored hull, sensor head, hydraulic legs, glowing joints, back turret
- [ ] Walk cycle (alternating tripod), latch animation (legs plant, hull lowers, stabilizers deploy), muzzle FX
- [ ] Update `tools/gen_assets.py` (or move to hand-drawn sheets)

## Phase 4 - Enemy system
- [ ] Enemies spawn off-screen right and never pass behind the player
- [ ] Data-driven waves: entry point, formation slot, then hold position by backpedaling at scroll speed
- [ ] Enemy types: walkers, drones, flyers, ranged, heavies
- [ ] Waves scheduled by beat/bar, not seconds

## Phase 5 - Music-sync overhaul
- [ ] Beat map per track (JSON): sections, drops, barrage windows
- [ ] Cycle state machine on bar boundaries: ADVANCE -> telegraphed LATCH ramp -> BARRAGE on the drop
- [ ] Barrage fires on 16th/32nd notes locked to the track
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
