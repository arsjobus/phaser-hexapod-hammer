# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom (pixel perfect).
The world auto-scrolls and the hexapod stays anchored on the left.
Controls: mouse aim, A/D small nudge, SPACE start, M mute, R restart.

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
    src/entities/             Hexapod (player), Enemy, Bullet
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
`MusicClock` reads the AudioContext clock (not frame time), so gameplay phases track the music exactly.
`BeatClock` wraps it and reports beat, bar and time to the next downbeat each frame.
The music starts at 0:00. The world scrolls for the first 20 seconds, then enters the 20.000 s phase
cycle (12 bars at 144 BPM): 0-3.33 BARRAGE (scroll stops) | 3.33-16.67 ADVANCE | 16.67-20 LATCH (scroll stops). The heavy gun fires on
the `SHOTS` table in `src/config.ts` (every 16th, minigun 32nds on the last beat). If gunfire feels
early/late, tune `AUDIO_OFFSET` in `src/config.ts`.

## Art
`tools/gen_assets.py` draws every sprite sheet and the 3x5 pixel font from scratch (no third-party
art/fonts). Edit it, run `npm run assets` (needs `pip install pillow`), refresh. Sheets: hexapod
(0-5 walk, 6 latch, 7 idle), flash, drone, crawler, explosion + turret/bullets/backgrounds.

## Music
`public/assets/audio/hexapod_hammer.ogg` (loops gapless) + `.mp3` fallback. Rebuild with `../hexapod_hammer.py`.

## Roadmap
See `roadmap.md`.
