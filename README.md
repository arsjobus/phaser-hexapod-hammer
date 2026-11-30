# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom (pixel perfect).
The world auto-scrolls and the hexapod stays anchored on the left.
Controls: mouse aim, A/D small nudge, SPACE start, M mute, R restart, C audio calibration (title screen), F2 debug overlay.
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
    npm run package      # build, then zip the CONTENTS of dist/ -> hexapod-hammer-itch.zip

Upload the zip as "HTML", tick "This file will be played in the browser", set viewport to 960x540 (3x zoom).

## Project layout
    src/main.ts               game bootstrap + integer zoom
    src/config.ts             constants (timing derived from the beat map, AUDIO_OFFSET, difficulty knobs)
    src/types.ts              shared interfaces
    src/scenes/               BootScene (loading, anims, font), MainScene (gameplay orchestration), CalibrationScene (audio offset)
    src/entities/             Hexapod (layered rig: legs stay on the ground, only the hull moves), Enemy (sprite) +
                              enemyBrain (state machine, no Phaser), EnemyShot (gunner bolts), Bullet
    src/data/                 enemies.ts (roster + stats), waves.ts (formation slots, waves), curriculum.ts (lessons: wave scripts,
                              tips, damage scale), beatmap.ts + beatmaps/*.json (what the track does and when)
    src/systems/waves.ts      WaveDirector: bar/beat-scheduled spawns from the wave script
    src/systems/scroll.ts     ScrollSystem: the one world scroll speed (backgrounds, ground, enemies)
    src/systems/beatClock.ts  BeatClock: beat, bar, cycle state, time to next downbeat
    src/systems/cycle.ts      cycle state machine: track time -> mode (move / barrage / latch), warning ramp, accents
    src/systems/musicClock.ts AudioContext-based track clock (+ the player's calibrated offset)
    src/systems/calibration.ts stored audio offset + tap-error maths
    src/systems/beatFx.ts     beat-reactive ground glow / skyline wash
    src/systems/particles.ts  dust, sparks, shell casings
    src/ui/Hud.ts             hull bar, cycle bar, kill/best counters, lesson badge, latch warning
    src/ui/Coach.ts           one-line tips and toasts       src/ui/DebugOverlay.ts  F2 clock/latency overlay
    public/assets/            sprite sheets, backgrounds, font, audio (copied to dist/assets/)
    tools/gen_assets.py       draws every sprite sheet and the 3x5 pixel font
    scripts/package.mjs       zips dist/ for itch.io

## How the sync works
`MusicClock` reads the AudioContext clock (not frame time), so gameplay phases track the music exactly:
it uses `getOutputTimestamp()` + `performance.now()` (smooth, already corrected for output latency), takes the
loop length from the decoded audio, and never runs backwards. `BeatClock` wraps it and reports beat, bar, loop,
cycle state and the id of the barrage in progress each frame.

**Beat map.** `src/data/beatmaps/hexapod_hammer.json` is the single source of truth for the track (all times in
beats): 144 BPM, a 48-beat / 12-bar cycle that repeats four times in the 80 s loop, its sections
(`barrage` 0-8, `advance` 8-40, `latch` 40-48), the accent beats of each section and the barrage's fire pattern
(36 shots: 28 sixteenths, then 8 thirty-seconds on the last beat). `config.ts` derives BPM, cycle length and the
HUD's section times from it, and the map is validated at start-up (sections must tile the cycle and start and end on
bar lines, patterns must fit their section). A new track is a new JSON file.

**Cycle state machine.** `systems/cycle.ts` turns track time into the state: BARRAGE (planted, raid fire) ->
ADVANCE (world scrolls) -> warning ramp (the last bar of the advance: the world slows to 55 %, the HUD counts
`LATCH IN 4..1` in beats and the screen edge pulses) -> LATCH (legs clamp, six clanks in the music) -> BARRAGE.
Every boundary is a bar line. The heavy gun fires on the map's pattern, once per barrage id, one frame early
(`FIRE_LEAD`) so the flash lands on the beat on screen; the light cannon fires on the 8th notes.

**Run start.** A run starts on the map's `startBeat` (bar 2, 0:03.3), skipping the opening burst, so the first cycle is
a normal cycle without its opening barrage and the first barrage is the one at 0:20. Every later pass of the loop
barrages at 0:00 too.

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

## Art
`tools/gen_assets.py` draws every sprite sheet and the 3x5 pixel font from scratch (no third-party
art/fonts). Edit it, run `npm run assets` (needs `pip install pillow`), refresh. Sheets: hexapod legs
(`hexapod_far` / `hexapod_near`, 72x48: 0-11 walk, 12 idle, 13-16 latch steps), `hexapod_hull` (0 normal,
1 latched), turret (36x14), flash, enemies (crawler, drone, swooper, gunner, heavy), bolt, explosion + bullets/backgrounds. The walk cycle constants
(`STRIDE`, `STANCE`, `WALK_FRAMES`) must match `WALK_CYCLE_PX` / `WALK_FRAMES` in `src/config.ts`.

## Music
`public/assets/audio/hexapod_hammer.ogg` (loops gapless) + `.mp3` fallback. Rebuild with `../hexapod_hammer.py`.

## Roadmap
See `roadmap.md`.
