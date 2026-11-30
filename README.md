# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom (pixel perfect).
The world auto-scrolls and the hexapod stays anchored on the left.
Controls: mouse aim, A/D small nudge, SPACE start, M mute, R restart.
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
    src/config.ts             constants (BPM, cycle timing, SHOTS table, AUDIO_OFFSET)
    src/types.ts              shared interfaces
    src/scenes/               BootScene (loading, anims, font), MainScene (gameplay orchestration)
    src/entities/             Hexapod (layered rig: legs stay on the ground, only the hull moves), Enemy (sprite) +
                              enemyBrain (state machine, no Phaser), EnemyShot (gunner bolts), Bullet
    src/data/                 enemies.ts (roster + stats), waves.ts (formation slots, waves, per-cycle script)
    src/systems/waves.ts      WaveDirector: bar/beat-scheduled spawns from the wave script
    src/systems/scroll.ts     ScrollSystem: the one world scroll speed (backgrounds, ground, enemies)
    src/systems/beatClock.ts  BeatClock: beat, bar, cycle phase, time to next downbeat
    src/systems/cycle.ts      track time -> mode (move / barrage / latch)
    src/systems/musicClock.ts AudioContext-based track clock
    src/systems/particles.ts  dust, sparks, shell casings
    src/ui/Hud.ts             hull bar, cycle bar, kill/best counters, latch warning pulse
    public/assets/            sprite sheets, backgrounds, font, audio (copied to dist/assets/)
    tools/gen_assets.py       draws every sprite sheet and the 3x5 pixel font
    scripts/package.mjs       zips dist/ for itch.io

## How the sync works
`MusicClock` reads the AudioContext clock (not frame time), so gameplay phases track the music exactly:
it uses `getOutputTimestamp()` + `performance.now()` (smooth, already corrected for output latency), takes the
loop length from the decoded audio, and never runs backwards. `BeatClock` wraps it and reports beat, bar, loop,
cycle phase and the id of the barrage in progress each frame.

The track is 80 s at 144 BPM with a raid-fire burst at 0:00, 20:00, 40:00 and 60:00. Cycle (12 bars, 20.000 s):
0-3.33 BARRAGE (scroll stops) | 3.33-16.67 ADVANCE | 16.67-20 LATCH (scroll stops). The first run starts the
music at 0:03.3 (`START_AT`, skips the opening burst) and advances until the first barrage at 0:20; every later
pass of the loop barrages at 0:00 as well. The heavy gun fires on the `SHOTS` table in `src/config.ts` (every
16th, minigun 32nds on the last beat), once per barrage id, one frame early (`FIRE_LEAD`) so the flash lands on
the beat on screen. If gunfire still feels early/late, tune `AUDIO_OFFSET` in `src/config.ts` (the mp3 fallback
used by browsers without Ogg support carries ~25 ms of encoder delay).

## Enemies and waves
Enemies are data (`src/data/enemies.ts`) and waves are data (`src/data/waves.ts`). A wave lists members with the
beat they spawn on, a formation slot (column 0 = nearest the hexapod, row = ground / low / mid / high), an entry
(`right` or `above`) and an optional hold time. `CYCLE_SCRIPT` says which wave starts on which bar of the 12-bar
cycle and from which cycle of the run (`minCycle` / `maxCycle`), so the run gets harder every 20 s cycle.
Every unit follows the same state machine: enter from the right -> hold its slot (backpedaling against the
scroll) -> attack on the next bar line (it blinks for a beat first). Shooters never attack: they fire on their beat.
Nothing can get closer than its `minGap` to the hexapod, so nothing ever gets behind the player. To add a wave, add
it to `WAVES` and list it in `CYCLE_SCRIPT`; to add an enemy, add a sheet to `tools/gen_assets.py` and a row in `ENEMIES`.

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
