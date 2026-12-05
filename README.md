# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom with pixel-perfect rendering always enabled.
The world auto-scrolls and the hexapod stays anchored on the left.
Controls: mouse or UP/DOWN aim, A/D small nudge, SPACE start, M mute, R restart, C audio calibration (title screen), F2 debug overlay.
Gamepad: left stick or d-pad move + aim, right stick aims, A/Start confirm, Back restart, X mute, LB/RB level select.
The hexapod is a three-layer walker rig (far legs / hull / near legs) with a 3-barrel back turret.

## Develop
Requires Node 20+.

    npm install
    npm run dev          # Vite dev server on http://localhost:8000
    npm run typecheck    # tsc --noEmit

## Build
    npm run build        # clean + typecheck + vite build -> dist/
    npm run preview      # serve dist/ locally to test the production build

`dist/` layout: `index.html`, `bundle/` (JS), `assets/` (sprites + audio).

## Ship to itch.io
    npm run package      # build, check dist/, zip its CONTENTS -> release/hexapod-hammer-v<version>-itch.zip
    npm run cover        # redraw release/cover_630x500.png and banner_1280x720.png from the game's own sprites

Upload the zip as "HTML", tick "This file will be played in the browser", set viewport to 960x540 (3x zoom). The packager refuses to
zip a build with absolute URLs, source maps or missing audio/art. Page text, tags and the upload steps: `release/itch-page.md`.

## Project layout
    src/main.ts               game bootstrap + integer zoom
    src/config.ts             constants (timing derived from the beat map, AUDIO_OFFSET, difficulty knobs)
    src/types.ts              shared interfaces
    src/scenes/               BootScene (loading, anims, font), StartScene (start menu), LevelSelectScene, CreditsScene, MainScene (gameplay
                              orchestration), CalibrationScene (audio offset)
    src/entities/             Hexapod (layered rig: legs stay on the ground, only the hull moves), Enemy (sprite) +
                              enemyBrain (state machine, no Phaser), EnemyShot (gunner bolts), Bullet, Boss (sprite, open plating, live effects) + bossBrain (beat-timed attacks, no Phaser),
                              Convoy (the tiny people and vehicles trailing the hexapod, their speech bubbles)
    src/data/                 bosses.ts (rigs, 6 mini-bosses, 10 bosses, attack scripts), enemies.ts (roster + stats), waves.ts (formation slots, waves), convoy.ts (vehicle kinds, cheer lines, per-level convoy
                              checks), credits.ts (credits screen text), curriculum.ts (lessons: wave scripts,
                              tips, damage scale), levels.ts (10 levels built from lessons, gates, palettes),
                              beatmap.ts + beatmaps/*.json (what the track does and when)
    src/systems/backdrop.ts   living menu background (parallax + the real hexapod walking + a convoy)    src/systems/menuInput.ts  M / P / pad X, Y on menu screens
    src/systems/progress.ts   unlocked levels (localStorage, never throws) + rank letters
    src/systems/waves.ts      WaveDirector: bar/beat-scheduled spawns from the wave script
    src/systems/scroll.ts     ScrollSystem: the one world scroll speed (backgrounds, ground, enemies)
    src/systems/beatClock.ts  BeatClock: beat, bar, cycle state, time to next downbeat
    src/systems/cycle.ts      cycle state machine: track time -> mode (move / barrage / latch), warning ramp, accents
    src/systems/musicClock.ts AudioContext-based track clock (+ the player's calibrated offset)
    src/systems/calibration.ts stored audio offset + tap-error maths
    src/systems/cheats.ts     secret codes typed on the start menu (session-only flags)
    src/systems/beatFx.ts     beat-reactive ground glow / skyline wash
    src/systems/particles.ts  dust, sparks, shell casings
    src/systems/feed.ts       FeedDirector: keeps targets on the field (advance fillers, latch top-up, barrage feed)
    src/systems/shieldFx.ts   shield dome rim + honeycomb ripples, shatter, recharge sweep
    src/systems/display.ts    pixel-perfect on/off (zoom, canvas filtering)    src/systems/gamepad.ts  controller mapping
    src/ui/Hud.ts             shield + hull bars, boss bar, cycle bar, kill/best counters, lesson badge, latch warning
    src/ui/Menu.ts            button lists and grids: mouse / touch, keyboard and gamepad (start, level select, credits, result cards)
    src/ui/Coach.ts           one-line tips and toasts       src/ui/DebugOverlay.ts  F2 clock/latency overlay
    public/assets/            sprite sheets, backgrounds, font, audio (copied to dist/assets/)
    tools/gen_assets.py       draws every sprite sheet and the 3x5 pixel font
    scripts/package.mjs       zips dist/ for itch.io

## How the sync works
`MusicClock` reads the AudioContext clock (not frame time), so gameplay phases track the music exactly:
it uses `getOutputTimestamp()` + `performance.now()` (smooth, already corrected for output latency), takes the
loop length from the decoded audio, and never runs backwards. `BeatClock` wraps it and reports beat, bar, loop,
cycle state and the id of the barrage in progress each frame.

**Beat map.** `src/data/beatmaps/<track>.json` is the single source of truth for a track (all times in
beats). There are five tracks (see Music); the one below is `hexapod_hammer`: 144 BPM, a 48-beat / 12-bar cycle that repeats four times in the 80 s loop, its sections
(`barrage` 0-8, `advance` 8-40, `latch` 40-48), the accent beats of each section and the barrage's fire pattern
(36 shots: 28 sixteenths, then 8 thirty-seconds on the last beat). `config.ts` derives BPM, cycle length and the
HUD's section times from it, and the map is validated at start-up (sections must tile the cycle and start and end on
bar lines, patterns must fit their section). A new track is a new JSON file.

**Cycle state machine.** `systems/cycle.ts` turns track time into the state: BARRAGE (planted, raid fire) ->
ADVANCE (world scrolls) -> warning ramp (the last bar of the advance: the world slows to 55 %, the HUD counts
`LATCH IN 4..1` in beats and the screen edge pulses) -> LATCH (orange: the clanks play and the world keeps slowing;
the legs clamp at the END of it, so the plant animation ends exactly on the drop) -> BARRAGE (red: the brutal sound
and the raid fire start together). Every boundary is a bar line; `PLANT_BEAT` in `cycle.ts` is the one non-bar-line
moment (the clamp starts `LATCH_TIME` before the drop). The heavy gun fires on the map's pattern, once per barrage id, one frame early
(`FIRE_LEAD`) so the flash lands on the beat on screen; the light cannon fires on the 8th notes.

**Run start.** A run starts on the map's `startBeat` (bar 2, 0:03.3), skipping the opening burst, so the first cycle is
a normal cycle without its opening barrage and the first barrage is the one at 0:20. Every later pass of the loop
barrages at 0:00 too. The seek is passed to `music.play({ seek })`, **not** to `sound.add()`: Phaser's `play()` calls
`resetConfig()`, which zeroes a seek given to `add()`, so the track used to start at 0:00 while the clock assumed
0:03.3 - the audio ran 3.33 s (exactly one red segment) behind the game. `MusicClock.bind` now also reads the sound's
real position at the `play` event and follows it (with a console warning) if the engine ever ignores the seek again.

**Latency.** Press **C** on the title screen to calibrate: a click track plays from the Web Audio clock, you tap on
each click (SPACE or mouse), and the median error becomes your audio offset (saved in localStorage, shown on the
title screen, applied on top of `AUDIO_OFFSET`). This is what fixes Bluetooth headsets and slow Android audio stacks.
**F2** shows the debug overlay in game: clock source, the latency the browser reports, the applied offset, the
effective latency, frame time, and a box that flashes on every beat (white on accents) so you can check by eye that
it lands on the sound. If it still feels early/late, tune `AUDIO_OFFSET` in `src/config.ts` (the mp3 fallback used by
browsers without Ogg support carries ~25 ms of encoder delay).

## Enemies and waves
Enemies are data (`src/data/enemies.ts`) and waves are data (`src/data/waves.ts`). A wave lists members with the
beat they spawn on, a formation slot (column 0 = nearest the hexapod, row = ground / low / mid / high), an entry
(`right` or `above`) and an optional hold time. Each lesson in `src/data/curriculum.ts` has its own script saying which wave
starts on which bar of the 12-bar cycle, so the run changes every 20 s cycle (see below).
Every unit follows the same state machine: enter from the right -> hold its slot (backpedaling against the
scroll) -> attack on the next bar line (it blinks for a beat first). Shooters never attack: they fire on their beat.
Nothing can get closer than its `minGap` to the hexapod, so nothing ever gets behind the player. To add a wave, add
it to `WAVES` and list it in a lesson's script; to add an enemy, add a sheet to `tools/gen_assets.py` and a row in `ENEMIES`.

## Learning curve (introduction, practice, mastery)
`src/data/curriculum.ts` makes the run teach itself. Each enemy type is met in three steps:

| Step | What happens | Damage taken |
| --- | --- | --- |
| INTRO | the new enemy alone (plus what is already known), a one-line tip | x0.5 |
| PRACTICE | the new enemy mixed with what the player knows | x0.75 |
| MASTERY | full mixes, loops forever | x1 |

Order (one cycle = 20 s): crawlers (0), drones (1), practice crawlers + drones (2), gunners (3), swoopers (4),
practice (5-6), heavy (7), practice all (8-9), mastery I (10-13), mastery II (14+). The badge under the hull bar shows
the step and lesson, and the coach line under it shows the tips, which are keyed to bars of the cycle so they line up
with the music. The numbers were also toned down in general: lower enemy hp, ram/bolt/slam damage and attack speed
(`src/data/enemies.ts`), a 0.5 s invulnerability after a hit, and +10 hull every time a barrage ends
(`BARRAGE_REPAIR`). To tune: edit `LESSONS` (script, tips, `dmgScale`) and the knobs in `config.ts`.

## Levels
`src/data/levels.ts` defines 10 levels as data. A level is a list of lessons (`parts`, one cycle = 20 s each) from the
curriculum, a mini-boss gate and a boss gate (the boss gate is always the last cycle), a damage multiplier (`dmgMul`,
1.0 -> 1.2), an enemy hp multiplier (`hpMul`, 1.0 -> 1.3) and a backdrop palette (tints on sky, far, mid and ground).
Flow: start menu -> level select (a grid of cards, locked ones dimmed) -> waves -> mini-boss gate -> waves -> boss gate -> the
barrage that opens the next cycle finishes the level -> results card with buttons (NEXT LEVEL, LEVEL SELECT, MAIN MENU;
RETRY instead of NEXT LEVEL after a defeat) -> the next level unlocks (`hexapod_unlocked` in localStorage). Once the boss is down
nothing new spawns: the final barrage only mows down whoever is still on the field. Arc: 1-2 tutorial, 3-5 pressure, 6-8 escalation, 9-10 finale. A gate
takes over its cycle with an elite wave script and a banner; it hits no harder than the lesson it replaces. Each `Gate` names its
mini-boss / boss (`boss`, optional palette `tint`). `validateLevels()` runs at start-up and
fails loudly on an unknown lesson/wave/track, a missing boss gate, or text the pixel font cannot draw.

## Shield, aim and display (Phase 7)
The hexapod has 50 shield in front of 100 hull. Every hit goes to the shield first; what overflows reaches the hull.
After 2.5 s without a hit (4 s after the shield broke) it recharges at 20 per second. While it is up, bolts and rammers
burst on a dome around the hexapod and the dome ripples where they touch (`systems/shieldFx.ts`); with the shield down
the smaller hull box is the target. The hull is only repaired by the +10 at the end of a barrage.
The turret has one angle: the mouse points it, UP/DOWN (or d-pad / left stick) turn it at `AIM_RATE`, the right stick
sets it; the last device used wins. P (gamepad Y) toggles pixel-perfect: ON is integer zoom, crisp canvas and
whole-pixel drawing, OFF fits the window with smooth filtering and sub-pixel motion (remembered in localStorage).

## Menus (Phase 7.5)
`StartScene` (the first screen after loading) has START / CONTINUE, LEVEL SELECT, ARMORY, ACHIEVEMENTS, SETTINGS and
CREDITS. `LevelSelectScene` shows the ten levels as cards (name, locked state) with the selected level's palette, convoy and
details previewed behind it. `CreditsScene` (text in `src/data/credits.ts`) has a BACK button to the start scene. Every
button list is a `ui/Menu.ts`: click / tap, arrows or WASD + ENTER / SPACE (ESC goes back), or d-pad / left stick + A
(B goes back); movement is geometric so the same class drives lists and grids. The level starts as soon as it loads; if
the browser still has audio locked (a pad press cannot unlock it) a small card waits for a click or key first. In a level
ESC pauses (see Phase 7.6) and R restarts. The old LEFT / RIGHT picker on the title card is gone.

**Menu spacing standard:** button rows use a 17 px hit area with a 4 px vertical gap. The six settings rows follow this
standard; the Back button remains separately positioned at the bottom of the panel.

## Escort and the convoy (Phase 7.5)
**Design pillar: the hexapod keeps people safe when they have to move.** It is not only a gun, it walks point. A group of
tiny people trails behind it, and on escort missions military vehicles (ambulances, troop trucks, jeeps) as well; every
enemy has to get past the hexapod to reach them, and enemies never pass behind it. Each level lists its convoy in
`levels.ts` (`convoy: { people, vehicles }`; levels 2, 3, 4, 6, 7, 9 and 10 are escort missions with vehicles, the level
select says so). `entities/Convoy.ts`: the group follows the hexapod's A / D nudges with a lag, walks while the world
scrolls, halts and huddles while the hexapod is planted for the barrage, ducks and cries out when the shield breaks, and
cheers with speech bubbles (`CHEERS` in `data/convoy.ts`): now and then, on a kill (rate limited), when the barrage opens
up, on a mini-boss or boss going down, and at the level clear. Nothing in the convoy can be hurt (yet): it is there so the
player has something to protect. Ideas to build on: enemies that try to slip past, convoy health, rescue pick-ups.

## Chassis lean (Phase 7.5)
Holding A (backing up) rocks the hull nose-up, holding D (pushing forward) rocks it nose-down (`LEAN_MAX`, about 6
degrees, eased at `LEAN_RATE`). Only the hull leans, pivoting on the hip line (`HULL_PIVOT`), and the turret rides on it;
the legs stay on the ground and keep walking. Planting levels the hull. In pixel-perfect mode the angle snaps to
`LEAN_STEP` so the sprite does not shimmer.

## Bosses (Phase 7)
`src/data/bosses.ts`: 3 big and 3 small rigs, 6 mini-bosses (shared across levels with their own title and palette swap
in `levels.ts`) and 10 bosses. A boss runs an attack script keyed to bars and beats of the 12-bar cycle: each attack
blinks for the beat before (a charge ball grows at the muzzle) and strikes on its beat (`aimed` burst, `fan`, `summon`, `lunge`); below half health it
switches to its `enraged` script. Its plating is ARMORED while the hexapod walks and EXPOSED during the latch and the
barrage (full damage): survive the advance, latch, and let the guns open it up. A mini-boss retreats when the next
barrage ends; the level boss stays until it is dead and the next barrage finishes the level. Phase 7.5 redrew all six rigs (the minis are drawn by the same code at a smaller scale, not shrunk): IK legs
with pistons and glowing knees, spinning road wheels and scrolling track links, flapping ribbed wings, flickering exhaust, and a
second set of OPEN frames (roof plates flare, core trench glows) that plays while the plating is exposed. Live effects live in
`Boss.effects`: steam and sparks as the plating opens, foot / tread dust, exhaust smoke or thruster embers, sparks off the open
core, black smoke below half health, a pulsing red glow when enraged, and a recoil kick on every shot. `systems/feed.ts` keeps
fodder coming (empty advance, latch top-up, through the barrage) so the player never sits with nothing to shoot.

## Art
`tools/gen_assets.py` draws every sprite sheet and the 3x5 pixel font from scratch (no third-party
art/fonts). Edit it, run `npm run assets` (needs `pip install pillow`), refresh. Sheets: hexapod legs
(`hexapod_far` / `hexapod_near`, 72x48: 0-11 walk, 12 idle, 13-16 latch steps), `hexapod_hull` (0 normal,
1 latched), turret (36x14), flash, enemies (crawler, drone, swooper, gunner, heavy), bolt, explosion + bullets/backgrounds, the
bosses (`boss_*` / `mini_*`: N closed frames then N open frames) and the convoy (`convoy_people`: 0-5 walk, 6 stand, 7 and 9 cheer, 8 duck;
`convoy_ambulance` / `_truck` / `_jeep`, 4 frames of rolling wheels). Boss and convoy art uses no random numbers, so editing it never changes the other textures. The walk cycle constants
(`STRIDE`, `STANCE`, `WALK_FRAMES`) must match `WALK_CYCLE_PX` / `WALK_FRAMES` in `src/config.ts`.

## Music
Five tracks in five styles, each `public/assets/audio/<id>.ogg` (loops gapless) + `.mp3` fallback, with its beat map in `src/data/beatmaps/<id>.json`:

| track | BPM | cycle | used by |
|---|---|---|---|
| `hexapod_hammer` | 144 | 20.0 s | dubstep, the original (levels 1, 2 and 10) |
| `scrapyard_trap` | 140 | 20.6 s | trap: 808 slides, hi-hat rolls, bells (level 3) |
| `iron_dirge` | 132 | 21.8 s | industrial doom: long reese bass, anvils, chugged barrage (levels 4 and 6) |
| `neon_siege` | 140 | 20.6 s | electronica: four on the floor, pumping chords, arps (levels 5 and 7) |
| `steel_rain` | 160 | 18.0 s | drum and bass: two-step break, rolling neuro bass (levels 8 and 9) |

Every track has the same SHAPE (48-beat / 12-bar cycle, four cycles per pass, the same sections), because waves, lessons and boss scripts are written in bars; tempo, key, arrangement and sound differ. A level names its track (`track:` in `data/levels.ts`);
`MainScene` calls `selectTrack(id)` (`config.ts`) before it builds any clock, and the timing constants (`BPM`, `BEAT`, `CYC`, `START_AT`, ...) are live bindings that follow it, so never copy one into a module-level constant.

**Making a track.** `tools/synth_track.py` synthesises a track from scratch (no samples) and writes the audio and the beat map:

    pip install -r tools/requirements.txt        # plus ffmpeg with libvorbis and libmp3lame on the PATH
    python3 tools/synth_track.py neon_siege      # or: npm run tracks  (regenerates all five)

Each preset has a `style` (`dubstep`, `reese`, `electro`, `trap`, `dnb`) that decides how the three sections are written; the gun, the latch and the beat map are shared, so the sync is the same everywhere. `hexapod_hammer` renders bit-identical to before the styles existed.
To add one: add a row to `PRESETS` (style, tempo, key, bass progression, gun tone, ...), run the script, import the JSON in `data/beatmap.ts`, list it in `BEATMAPS`, add its two files to `scripts/package.mjs`, and set `track:` on the levels that should use it.
Tracks may differ in tempo, length and sections; `validateTracks` insists on the same beats per bar and cycle length.

## Roadmap
See `roadmap.md`.

## Pause, pace, terrain and rescue (Phase 7.6)
- **Pause**: the PAUSE button (top right), ESC or gamepad Start freezes the level under `PauseScene`: CONTINUE or MAIN MENU. The
  music is paused with it and `MusicClock.hold()/release()` shift the beat clock by the length of the pause, so the cycle
  carries on exactly where it stopped.
- **Touch controls** (`ui/Controls.ts`): BRAKE / PUSH buttons at the bottom left (on by default on touch devices, T toggles and
  remembers). A finger can slide between them; any finger not on a button aims the turret, so two thumbs work.
- **Pace**: where the hexapod stands in its nudge range is a throttle lever (gauge under the cycle bar). Pushed forward the world
  scrolls up to x1.4 faster: kill score up to x1.5, more map and more rescue pockets per second, but everything arrives sooner.
  Pulled back it scrolls down to x0.6: more time to shoot rubble free, and the shield recharges up to twice as fast. Slopes
  drag the walk (uphill) or speed it up (downhill). Constants: `PACE_*`, `PUSH_BONUS`, `BRAKE_RECHARGE`, `SLOPE_DRAG`.
- **Terrain** (`systems/terrain.ts`, `terrainView.ts`): the ground is a seeded polyline of flat runs, angular ramps, steps and
  jagged rubble mounds in world coordinates, drawn as a tiled texture clipped by the ground polygon. The hexapod rides it and
  tilts to its slope; walkers, the convoy, shots, particles and the ground glow all follow it, flyers rise over hills. Each level
  has a `terrain` profile in `data/levels.ts` (level 1: a few px of gentle ramps; level 10: 46 px ridges and 14 px ledges).
- **Set pieces** (`systems/worldPlan.ts`, `data/props.ts`, `entities/Prop.ts`): ruined buildings behind the ground line (shoot them
  down, or they topple by themselves as you pass, crushing walkers underneath), crates, explosive barrels (chain reactions),
  pylons, burnt-out wrecks and rubble heaps. Each level's `world` profile sets how dense and how destructive it is.
- **Rescue pockets** (`entities/Survivor.ts`): survivors wave from under a collapsed slab. Shoot the slab to pieces and they run
  to the convoy and join it (+4 hull each, `RESCUED n OF m` on the results card). A pocket that scrolls off first is a miss.
- **Level end**: a boss now blows up over `BOSS_DEATH_TIME` seconds (chain of blasts, flash, shock ring, burning chunks), and the
  results card waits `VICTORY_DELAY` seconds after the boss is gone and the finishing barrage is over; the hexapod is untouchable
  and the leftovers go up in a chain meanwhile.
- Art: `python3 tools/gen_terrain_assets.py` (separate from `gen_assets.py`, which draws from one global random sequence).


## Phase 8: loading, gear and progression
- **Loading screen** (`src/scenes/LoadScene.ts`): preloads everything, shows the file count, and holds the full bar for a second (`LOAD_HOLD` in `config.ts`).
- **Swivel turret**: the gun turns on a ball-and-ring swivel on the hull. `python3 tools/gen_gear_assets.py` redraws the swivel head and the three guns.
- **Save**: `localStorage` key `hexapod_save` (JSON). The ERASE SAVE button in Settings wipes it (press twice).
- **Armory**: turrets, walker skins and barrage patterns; locked ones show how to unlock them.
- **Upgrades**: clear a level for the first time to pick one of three perks. **Achievements**: 16, listed from the start menu.

## Phase 8.5 / 9: gear rework
- **Turrets are a ladder by barrel count.** LONG LANCE (1 barrel, starter) -> TWIN REAPER (2, clear level 3) -> TRIPLE HAMMER (3, clear level 6).
  Every trigger pull fires one round from each barrel, fanned by the gun's `spread`. The pull's damage is split between the rounds
  (`total / barrels`), so more barrels is wider cover, not more damage. Barrel offsets and spread live in `TURRETS` (`src/data/gear.ts`).
- **Barrage patterns are a ladder from wild to precise.** SCATTER (starter) -> FAN (level 2) -> STREAM (level 4) -> FOCUS (level 8, the best).
  SWEEP (achievement) is a side-grade. Patterns only change the aim of each raid-fire round, never its beat.
- **Walker skins are whole sets.** A skin recolours the legs (a tint) AND the chassis (its own sheet, `hexapod_hull_<id>.png`, made by
  `tools/gen_gear_assets.py` from `hexapod_hull.png`, so run `tools/gen_assets.py` first; the skin table in that script must match `SKINS`).
- An old save that names gear which is now locked quietly falls back to the starter item.

## Phase 9: juice, legs, settings, release
- **Sound effects** (`systems/sfx.ts`): synthesised with Web Audio, no files. Light and raid-fire shots are deliberately quiet so the music's
  barrage stays the cue. Volume is the SFX setting; M mutes everything.
- **Hit feedback**: floating `+N` on kills, sparks on exposed boss plating (dull tinks on armour), red screen-edge pulse on hull hits, muzzle smoke.
  No hit-stop on purpose: freezing the game would pull it off the music clock.
- **Settings** (`SETTINGS` on the start menu): music and SFX volume, audio offset (5 ms steps) and calibration,
  screen shake (off / half / full), screen flashes, touch buttons (auto / on / off). Pixel-perfect rendering is always enabled.
- **Release**: `npm run package` writes `release/hexapod-hammer-v<version>-itch.zip` after checking the build; `release/itch-page.md` has the page copy.
