# HEXAPOD HAMMER - Phase 1 prototype

Phaser 3.90 side-scroller, 320x180 internal resolution, integer zoom (pixel perfect).
Controls: A/D move, SPACE hop, mouse aim, M mute, R restart.

## Run locally
Browsers block asset loading from file://, so serve the folder:
    python3 -m http.server 8000      ->  open http://localhost:8000

## Ship to itch.io
Zip the folder CONTENTS (index.html must be at the zip root; exclude node_modules/tools if you like),
upload as "HTML", tick "This file will be played in the browser", set viewport to 960x540 (3x zoom).

## How the sync works
game.js reads the AudioContext clock (not frame time), so gameplay phases track the music exactly:
The music starts at 0:00. The player advances for the first 20 seconds, then enters the
20.000 s phase cycle (12 bars): 0-3.33 BARRAGE | 3.33-16.67 ADVANCE | 16.67-20 LATCH.
The heavy gun fires on the SHOTS[] table (every 16th, minigun 32nds on the last beat).
If gunfire feels early/late, tune AUDIO_OFFSET at the top of game.js.

## Art
tools/gen_assets.py draws every sprite sheet and the 3x5 pixel font from scratch (no third-party art/fonts).
Edit it, run `python3 tools/gen_assets.py`, refresh.
Sheets: hexapod (0-5 walk, 6 latch, 7 idle), flash, drone, crawler, explosion + turret/bullets/backgrounds.

## Music
assets/audio/hexapod_hammer.ogg (loops gapless) + .mp3 fallback. Rebuild with ../hexapod_hammer.py.

## Roadmap ideas
P2 SFX/hit feedback + upgrade picks | P3 bosses + terrain | P4 leg-by-leg damage + overheat | P5 itch page, cover, controller/touch
