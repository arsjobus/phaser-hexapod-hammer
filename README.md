# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom (pixel perfect, switchable with P).
The world auto-scrolls and the hexapod stays anchored on the left.
Controls: mouse or UP/DOWN aim, A/D small nudge, SPACE start, M mute, R restart, P pixel-perfect on/off, C audio calibration (title screen), F2 debug overlay.
Gamepad: left stick or d-pad move + aim, right stick aims, A/Start confirm, Back restart, X mute, Y pixel-perfect, LB/RB level select.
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
                              enemyBrain (state machine, no Phaser), EnemyShot (gunner bolts), Bullet, Boss (sprite) + bossBrain (beat-timed attacks, no Phaser)
    src/data/                 bosses.ts (rigs, 6 mini-bosses, 10 bosses, attack scripts), enemies.ts (roster + stats), waves.ts (formation slots, waves), curriculum.ts (lessons: wave scripts,
                              tips, damage scale), levels.ts (10 levels built from lessons, gates, palettes),
                              beatmap.ts + beatmaps/*.json (what the track does and when)
    src/systems/progress.ts   unlocked levels (localStorage, never throws) + rank letters
    src/systems/waves.ts      WaveDirector: bar/beat-scheduled spawns from the wave script
    src/systems/scroll.ts     ScrollSystem: the one world scroll speed (backgrounds, ground, enemies)
    src/systems/beatClock.ts  BeatClock: beat, bar, cycle state, time to next downbeat
    src/systems/cycle.ts      cycle state machine: track time -> mode (move / barrage / latch), warning ramp, accents
    src/systems/musicClock.ts AudioContext-based track clock (+ the player's calibrated offset)
    src/systems/calibration.ts stored audio offset + tap-error maths
    src/systems/beatFx.ts     beat-reactive ground glow / skyline wash
    src/systems/particles.ts  dust, sparks, shell casings
    src/systems/feed.ts       FeedDirector: keeps targets on the field (advance fillers, latch top-up, barrage feed)
    src/systems/shieldFx.ts   shield dome rim + honeycomb ripples, shatter, recharge sweep
    src/systems/display.ts    pixel-perfect on/off (zoom, canvas filtering)    src/systems/gamepad.ts  controller mapping
    src/ui/Hud.ts             shield + hull bars, boss bar, cycle bar, kill/best counters, lesson badge, latch warning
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
Flow: title card (LEFT / RIGHT browse the unlocked levels) -> waves -> mini-boss gate -> waves -> boss gate -> the
barrage that opens the next cycle finishes the level -> results (kills, hull %, rank S/A/B/C) -> the next level
unlocks (`hexapod_unlocked` in localStorage). Arc: 1-2 tutorial, 3-5 pressure, 6-8 escalation, 9-10 finale. A gate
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

## Bosses (Phase 7)
`src/data/bosses.ts`: 3 big and 3 small rigs, 6 mini-bosses (shared across levels with their own title and palette swap
in `levels.ts`) and 10 bosses. A boss runs an attack script keyed to bars and beats of the 12-bar cycle: each attack
blinks for the beat before and strikes on its beat (`aimed` burst, `fan`, `summon`, `lunge`); below half health it
switches to its `enraged` script. Its plating is ARMORED while the hexapod walks and EXPOSED during the latch and the
barrage (full damage): survive the advance, latch, and let the guns open it up. A mini-boss retreats when the next
barrage ends; the level boss stays until it is dead and the next barrage finishes the level. `systems/feed.ts` keeps
fodder coming (empty advance, latch top-up, through the barrage) so the player never sits with nothing to shoot.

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
