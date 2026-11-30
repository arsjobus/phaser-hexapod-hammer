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
export const TRACK = 80; // track length in seconds (loops)
export const FIRST_BARRAGE_AT = 20;
export const BARRAGE_END = 32 * STEP;
export const LATCH_START = 160 * STEP;

// Heavy-gun fire times inside the barrage (36 shots): 28 sixteenths, then 8 thirty-seconds.
export const SHOTS: readonly number[] = [
  ...Array.from({ length: 28 }, (_, s) => s * STEP),
  ...Array.from({ length: 8 }, (_, i) => (28 + i * 0.5) * STEP),
];

// Movement (Phase 2): the world scrolls, the hexapod stays anchored on the left of the screen.
export const ANCHOR_X = Math.round(W * 0.28); // hexapod's resting screen x (~28% of the width)
export const SCROLL_SPEED = 58; // world scroll speed in px/s while advancing (0 while planted)
export const NUDGE_RANGE = 14; // A/D can shift the hexapod this many px either side of the anchor
export const NUDGE_SPEED = 40; // px/s of that nudge

export const AUDIO_OFFSET = 0.0; // seconds - tweak if gunfire feels early/late vs the music
export const START_AT = 0.0; // always start the music from the beginning

export const FONT_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+';

export const BEST_KEY = 'hexapod_best';
