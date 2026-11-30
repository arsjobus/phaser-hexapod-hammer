# HEXAPOD HAMMER

Phaser 3.90 + TypeScript side-scroller, 320x180 internal resolution, integer zoom (pixel perfect).
Controls: A/D move, SPACE hop, mouse aim, M mute, R restart. (Hop is removed in Phase 2 - see `roadmap.md`.)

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
    src/scenes/               BootScene (loading, anims, font), MainScene (gameplay)
    src/systems/cycle.ts      track time -> mode (move / barrage / latch)
    src/systems/musicClock.ts AudioContext-based track clock
    public/assets/            sprite sheets, backgrounds, font, audio (copied to dist/assets/)
    tools/gen_assets.py       draws every sprite sheet and the 3x5 pixel font
    scripts/package.mjs       zips dist/ for itch.io

## How the sync works
`MusicClock` reads the AudioContext clock (not frame time), so gameplay phases track the music exactly.
The music starts at 0:00. The player advances for the first 20 seconds, then enters the 20.000 s phase
cycle (12 bars at 144 BPM): 0-3.33 BARRAGE | 3.33-16.67 ADVANCE | 16.67-20 LATCH. The heavy gun fires on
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
