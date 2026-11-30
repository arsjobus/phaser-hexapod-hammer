// Central constants. Timing values are derived from the 144 BPM track.
export const W = 320;
export const H = 180;
export const GY = 152; // ground surface y

export const BPM = 144;
export const BEATS_PER_BAR = 4;
export const BEAT = 60 / BPM; // one quarter note in seconds
export const BAR = BEAT * BEATS_PER_BAR; // one bar in seconds
export const STEP = BEAT / 4; // one 16th note in seconds
export const CYC = 20; // barrage cycle length in seconds (12 bars)
export const TRACK = 80; // nominal track length in seconds (the real decoded length is read from the audio)
export const CYCLES_PER_LOOP = Math.round(TRACK / CYC); // 4 barrages per pass of the track
export const BARS_PER_CYCLE = 12; // the 20 s barrage cycle
export const BEATS_PER_LOOP = Math.round(TRACK / BEAT); // 192 beats in one pass of the track
export const MAX_ENEMIES = 45; // spawn cap
export const FIRST_BARRAGE_AT = 20; // the first barrage of a run (later passes of the loop barrage at 0:00 too)
export const BARRAGE_END = 32 * STEP;
export const LATCH_START = 160 * STEP;

// Heavy-gun fire times inside the barrage (36 shots): 28 sixteenths, then 8 thirty-seconds.
export const SHOTS: readonly number[] = [
  ...Array.from({ length: 28 }, (_, s) => s * STEP),
  ...Array.from({ length: 8 }, (_, i) => (28 + i * 0.5) * STEP),
];

// Movement (Phase 2): the world scrolls, the hexapod stays anchored on the left of the screen.
export const ANCHOR_X = Math.round(W * 0.28); // hexapod's resting screen x (~28% of the width)
export const SCROLL_SPEED = 72; // world scroll speed in px/s while advancing (0 while planted); 72 = one walk cycle per beat
export const WALK_CYCLE_PX = 30; // ground distance covered by one walk cycle (matches STRIDE/STANCE in tools/gen_assets.py)
export const WALK_FRAMES = 12; // walk frames per cycle in the leg sheets
export const LATCH_STEPS = 4; // plant animation steps in the leg sheets
export const LATCH_TIME = 0.24; // seconds to plant / release the legs
export const HULL_DROP = [1, 2, 3, 4] as const; // hull lowering per latch step in px (same table as gen_assets.py)
export const SPRITE_H = 48; // hexapod frame height; the feet are on row 45
export const NUDGE_RANGE = 14; // A/D can shift the hexapod this many px either side of the anchor
export const NUDGE_SPEED = 40; // px/s of that nudge

export const AUDIO_OFFSET = 0.0; // seconds - tweak if gunfire feels early/late vs the music
// The track opens with a brutal burst at 0:00. The first run skips past it so the opening advance phase is
// not played over raid-fire music (later passes of the loop DO barrage at 0:00). Set 0 to start at 0:00.
export const START_AT = 0;
export const FIRE_LEAD = 1 / 60; // fire this many seconds early so the muzzle flash lands on the beat on screen

export const FONT_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+';

export const BEST_KEY = 'hexapod_best';
