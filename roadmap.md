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
- [x] Gates are elite wave scripts (new `heavyPair` wave); the bosses arrived in Phase 7
- [x] 3 distinct tracks and tempo/arrangement variants (done in Phase 9.5): timing constants are per-track live bindings, see below
- [ ] Terrain (L3-5 were meant to add terrain): nothing to schedule until hazards exist
- [ ] Play-test the level lengths, the gate waves and the 1.0 -> 1.2 damage ramp (all numbers live in `LEVELS`)

## Phase 7 - Mini-bosses and bosses  (DONE, pending play-test)
- [x] Beat-driven attack patterns (`data/bosses.ts`, `entities/bossBrain.ts`, no Phaser): every attack sits on a bar and beat of the 12-bar cycle (bars 2-9), is telegraphed by a blink for the beat before and strikes exactly on its beat. Kinds: `aimed` burst, `fan`, `summon` (starts a wave), `lunge` (steps to the dome and back). Bolts are shootable
- [x] 6 mini-bosses (3 rigs x palette swaps, shared by the 10 levels with their own titles/tints) and 10 bosses (3 big rigs), each boss with an enraged script below half health. New sheets `boss_*` / `mini_*` in `tools/gen_assets.py` (drawn light so a multiply tint can recolour them)
- [x] Latch-and-barrage is the damage window: plating is ARMORED while the hexapod walks (`armor` = fraction of damage let through), EXPOSED (full damage, glowing core) during the latch and the barrage. Boss bar + `ARMORED` / `EXPOSED!` tag at the bottom of the screen
- [x] Gate flow: a mini-boss walks in on bar 2 of its cycle and retreats when the NEXT barrage ends if it is still alive; the level boss stays (its script loops every cycle) until it is dead, then the next barrage finishes the level
- [ ] Play-test the numbers: boss `hp` / `armor`, attack density per level, enraged scripts (all in `BOSSES` / `MINIBOSSES`), `hpMul` scaling

### Phase 7 play-test feedback (done in the same patch)
- [x] **No empty space** (`systems/feed.ts`, `FeedDirector`, no Phaser): an empty advance gets a filler after 2 beats; from 8 beats before the drop (the orange latch) the field is topped up to a stock per lesson stage (3 / 4 / 5 / 3), and the barrage keeps being fed all the way through, so the raid fire always has targets. Fodder is only crawlers / drones the lesson already introduced, walks in 1.8x faster and holds
- [x] **Aim keys / gamepad**: UP / DOWN turn the turret (`AIM_RATE`), the last device used wins (moving the mouse hands the turret back). Gamepad (Phaser gamepad plugin, standard mapping): left stick / d-pad move + aim rate, right stick sets the angle, A / Start confirm, Back restart, X mute, LB / RB level select
- [x] **Halo-style shield**: 50 shield (`SHIELD_MAX`) in front of 100 hull. Hits go to the shield first and overflow carries over to the hull; it recharges after 2.5 s without a hit (4 s after a break) at 20/s. Hits burst on a dome (`DOME_RX/RY`) instead of the hull box; with the shield down the smaller hull box is the target again
- [x] **Shield effect** (`systems/shieldFx.ts`): faint cyan rim, honeycomb ripple + arc + flash where anything touches it (even during i-frames), amber and flickering when low, shatter on break (`SHIELD DOWN!`), sweep when it comes back, pulse when full. HUD shield bar above the hull bar
- [x] **Pixel-perfect display** (`systems/display.ts`): integer zoom, crisp canvas, whole-pixel sprites / tiles / shake, always enabled
- [ ] Play-test: shield numbers (`SHIELD_*`), whether the dome should look stronger when idle, fodder density in the barrage

## Phase 7.5 - Escort, menus and boss art  (DONE, pending play-test)
Design pillar to keep in mind from here on: **the hexapod keeps people safe when they have to move.** Levels are escort
missions: tiny people (and military ambulances, trucks and jeeps) trail behind it, and nothing gets past it.
- [x] Chassis lean: A (backing up) rocks the hull nose-up, D (pushing forward) nose-down, while the legs keep walking (`LEAN_*`, `HULL_PIVOT` in `config.ts`; the turret rides the hull)
- [x] Convoy (`entities/Convoy.ts`, `data/convoy.ts`, per-level `convoy` in `levels.ts`): people and vehicles trail the hexapod, walk / halt / huddle with it, duck when the shield breaks, and cheer in speech bubbles (ambient, kills, barrage start, mini-boss, boss, level clear). 7 of the 10 levels are escort missions with vehicles
- [x] No more spawning once the boss is down: the wave director, the barrage feed and the gate spawner stop, so the final barrage only mows down whoever is left
- [x] Mini-bosses and bosses redrawn (`tools/gen_assets.py`): IK legs, spinning wheels, track links, flapping wings, exhaust, open-plating frames; the minis are re-rasterised at their size, not shrunk. Live effects in `Boss.effects` (steam, sparks, dust, smoke, enraged glow, charge ball, recoil)
- [x] Start menu, level select and credits scenes with mouse / touch, keyboard and gamepad navigation (`ui/Menu.ts`); the credits scene links back to the start scene. End-of-level cards have buttons (NEXT LEVEL / RETRY, LEVEL SELECT, MAIN MENU) instead of LEFT / RIGHT on the title card
- [ ] Play-test: lean angle and feel at the nudge limits, convoy layout on screen (only the first people and part of the first vehicle fit left of the dome), cheer frequency, how the final barrage feels with an empty field, menu navigation on a pad
- [ ] Ideas: enemies that try to slip past the hexapod, convoy health and rescue pick-ups, per-level convoy chatter

## Phase 7.6 - Pause, pace, terrain and rescue  (DONE, pending play-test)
- [x] Pause button / ESC / Start with CONTINUE or MAIN MENU; music and beat clock pause with it
- [x] Touch BRAKE / PUSH buttons; the hexapod's position is a pace lever (scroll x0.6 - x1.4) with a reason on each side: push = kill bonus and more map, brake = time to rescue and faster shield recharge
- [x] Boss death spectacle and a delay before the level-clear card
- [x] Angular terrain per level (hexapod tilts and climbs), destructible props, toppling ruins, rubble, rescue pockets whose survivors join the convoy
- [ ] Play-test: pace range and slope drag feel, slab hit points per level, how often pockets appear on levels 8-10, terrain difficulty for aiming (rounds stop on the ground), touch button size on phones
- [ ] Ideas: enemies that attack survivors while they run, bridges and pits, per-biome props, destructible terrain, airstrike set pieces

## Phase 8 - Progression, unlockables, achievements  (DONE, pending play-test)
- [x] Loading screen: `BootScene` loads only the pixel font, `LoadScene` preloads every sheet, image and the music behind a progress bar with the real hexapod (equipped gun and skin) walking along its head; animations are built when the last file is in, then the full bar and READY are held `LOAD_HOLD` (1 s) before a short fade into the menu. A failed file shows its name and a click reloads
- [x] Turret swivel: a slewing ring and saddle on the hull (fixed half) and `turret_head.png`, a ball that turns with the aim angle over the gun's breech (rotating half); recoil slides the barrels back under the ball. New art in `tools/gen_gear_assets.py` (kept apart from `gen_assets.py`, which only had its hull pedestal changed)
- [x] Save system (`systems/save.ts`): one versioned JSON document, parsed field by field, flushed at level end / barrage end / achievement / pick / page hide, in-memory fallback when storage is missing, corrupt text backed up to `hexapod_save_backup`, the two pre-Phase-8 keys migrated. `systems/progress.ts` sits on top (unlocks, ranks, stats, level records)
- [x] Unlockables (`data/gear.ts`, Armory scene): 3 turrets, 5 leg skins and 4 barrage patterns, each free, opened by clearing a level, or opened by an achievement. Nothing is stored for an unlock, it is read from the save. Barrage patterns only change the aim of the same shots on the same beats, so the music sync is untouched
- [x] Achievements (`data/achievements.ts`): 16 pure tests over the save, toast pop-ups in play and in the pick scene (`ui/Toast.ts`), gallery scene from the start menu
- [x] Upgrade picks (`data/perks.ts`, Upgrade scene): the FIRST clear of a level earns one pick of three perks (7 perks, 2-3 stacks each); the offer is saved, so quitting cannot reroll it; the start menu shows UPGRADE READY! until it is spent
- [x] Alternate tracks: three tracks exist (Phase 9.5) and levels pick one; a gear / jukebox slot to choose a track is still open (see 9.5)
- [ ] Retry from the lesson reached (needs a run-cycle offset in `BeatClock`; the save system is ready for it)
- [ ] Play-test: perk strength (all numbers in `perkEffects()`), the fan / sweep patterns against bosses, unlock pacing (levels 1-6 for the guns), the load screen hold time

## Phase 8.5 - Gear rework  (DONE, pending play-test)
- [x] Walker skins are whole sets: legs (tint) and chassis (its own recoloured hull sheet per skin); the Armory row is "WALKER SKIN: HULL AND LEGS"
- [x] Turret ladder by barrel count: LONG LANCE (1, free) -> TWIN REAPER (2, level 3) -> TRIPLE HAMMER (3, level 6). One round per barrel from that barrel's tip, damage split between them (wider spread, same damage)
- [x] Barrage ladder from wild to precise: SCATTER (free) -> FAN (level 2) -> STREAM (level 4) -> FOCUS (level 8); SWEEP stays an achievement side-grade
- [x] Old saves naming now-locked gear fall back to the starters; the Armory marks what is really equipped
- [ ] Play-test: scatter width against bosses on levels 1-3, whether the Lance can clear the early waves, unlock pacing (levels 2, 3, 4, 6, 8)

## Phase 9 - Polish and release  (DONE, pending play-test)
- [x] SFX and hit feedback: synthesised sounds (`systems/sfx.ts`), kill pops, hull-hit pulse, sparks and tinks on bosses, muzzle smoke (the Phase 3 leftover), hot-gun glow
- [x] Overheat: gun heat bar, light cannon locks at 100 and resumes at 40; brake / planted legs cool, pushing heats; the barrage is exempt; COOLANT LINES perk
- [x] Settings: volume (music, SFX), mute, audio offset and calibration, shake, flashes, touch; from the start menu
- [x] Touch support and the pause menu (done in 7.6)
- [x] Release: `npm run package` checks and zips to `release/`, cover and banner art (`npm run cover`), itch.io page text and upload steps (`release/itch-page.md`), version 1.0.0 shown on the start menu
- [ ] Play-test: heat numbers (`HEAT_*`), leg slow (`LEG_*`), SFX balance against the music on a few devices, settings on touch and pad
- [ ] After 1.0: retry from the lesson reached, hazards on bar lines, bridges and pits, airstrike set pieces

## Phase 9.5 - Tracks, breakdown, boss clean-up and secret codes  (DONE, pending play-test)
- [x] **Alternate tracks made possible.** The timing constants in `config.ts` (`BPM`, `BEAT`, `BAR`, `STEP`, `CYC`, `TRACK`, `START_AT`, `BARRAGE_END`, `LATCH_START`, ...) are live bindings recomputed by `selectTrack(id)`; `data/beatmap.ts` holds a registry (`BEATMAPS`, `beatMapById`, `musicKey`) and validates that every track keeps the same cycle shape (the waves, lessons and boss scripts are in bars, so they work unchanged at any tempo); `MainScene` selects the level's track before it builds a clock; `LoadScene` preloads every track's audio under its own key; `cycle.ts` no longer freezes the plant beat at import
- [x] **Two new tracks, and the tool to make more.** `tools/synth_track.py` synthesises a track from a preset (tempo, key, wobble speed, bass progression, distortion, gun tone, ...) and writes the ogg + mp3 and the beat map. `hexapod_hammer` 144 BPM (levels 1-3, 10), `iron_dirge` 132 BPM (4-6, slower and grindier), `neon_siege` 152 BPM (7-9, faster and brighter). `npm run tracks` regenerates all three
- [x] **Walker breakdown on game over** (`Hexapod.updateCollapse`, `MainScene.updateCollapse`): when the hull is gone the far legs fold, then the near legs, the hull sags and noses down, the gun slumps, everything chars, blasts walk over the hull and the wreck smoulders; the SYSTEM FAILURE card follows the final thud (`COLLAPSE_*` in `config.ts`). The feet never move, only the hull shudders
- [x] **Mini-boss clean-up bug.** A gate that spawned while the previous boss was still dying or retreating overwrote `MainScene.boss`, so the old sprite was never updated or destroyed and stayed on screen. A dying boss now blows up on the spot, a live one walks off and is removed (`leavers`), and a per-frame sweep (`allBosses`) destroys any boss that is neither current nor leaving
- [x] **Secret codes** (`systems/cheats.ts`): arrow-key combinations on the start menu, nothing on screen, a sound when one is accepted. The first code gives god mode and unlocks and upgrades everything; the reverse code undoes it. Session-only flags are read where they matter (gear, level unlocks, perk stacks, `hitHexapod`), so reloads reset cheats and no real progress, record or achievement is touched
- [ ] Play-test: how the three tracks feel on the 10 levels (tempo ramp 144 -> 132 -> 152 -> 144), the collapse length, level lengths in seconds now that the cycle is 18.9 - 21.8 s
- [ ] A jukebox / gear slot to pick the track (unlock a track per level cleared), per-track level-select blurbs, more presets (a half-time or a 3/4 variant needs `cycleBeats` kept at 48, so 12 bars of 4 beats)

## Phase 9.6 - Five tracks in five styles  (DONE, pending play-test)
- [x] **`tools/synth_track.py` has styles.** A preset's `style` picks how bars 0-1 (barrage backing), 2-9 (advance) and 10-11 (latch) are written; `dubstep` is the original code path, untouched, so `hexapod_hammer` is bit-identical. New voices: clap, rim, tuned 808 with slides, plucks, bells, supersaw chords, a lead bus with delay + reverb and its own sidechain
- [x] **`scrapyard_trap`** (140 BPM, F#): 808 with slides, snare on beat 3, hi-hat 32nd and triplet rolls, snare roll every 4th bar, cold bell motif that thickens in later cycles
- [x] **`iron_dirge` reworked** (132 BPM, D#): industrial doom. Long reese notes whose filter opens then slams shut, anvil stomps, tritone-ish pad, chugged power-note barrage
- [x] **`neon_siege` reworked** (152 -> 140 BPM, G): electronica. Four on the floor, clap, offbeat open hats, offbeat saw bass under a sidechained sub, 16th ping-pong arp, pumping supersaw chords from bar 6
- [x] **`steel_rain`** (160 BPM, F): drum and bass. Two-step break with ghost snares and a fill every 4th bar, rolling neuro bass under a clean sub, chord stabs; the fastest track, kept for levels 8-9
- [x] Levels: 1-2 HAMMER, 3 TRAP, 4 and 6 DIRGE, 5 and 7 SIEGE, 8-9 RAIN, 10 HAMMER (the finale comes home)
- [ ] Play-test: tempo ramp 144 -> 144 -> 140 -> 132 -> 140 -> 132 -> 140 -> 160 -> 160 -> 144 against the difficulty curve (steel_rain's 18.0 s cycle is the tightest; if levels 8-9 feel too fast, drop its BPM in `PRESETS`, re-run `npm run tracks` and nothing else changes), and the mix on laptop speakers (the 808 and reese carry harmonics for that, but check)
- [ ] Jukebox / gear slot to choose a track, per-track blurbs on the level select

