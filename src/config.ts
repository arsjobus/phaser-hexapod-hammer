// Central constants. Timing values are derived from the beat map (src/data/beatmaps/), which is the single
// source of truth for the track: BPM, cycle layout, barrage fire pattern.
import { BARRAGE_SECTION, BEATMAP, LATCH_SECTION } from './data/beatmap';

export const W = 320;
export const H = 180;
export const GY = 152; // ground surface y

export const BPM = BEATMAP.bpm;
export const BEATS_PER_BAR = BEATMAP.beatsPerBar;
export const BEAT = 60 / BPM; // one quarter note in seconds
export const BAR = BEAT * BEATS_PER_BAR; // one bar in seconds
export const STEP = BEAT / 4; // one 16th note in seconds
export const CYC = BEATMAP.cycleBeats * BEAT; // barrage cycle length in seconds (20 s = 12 bars)
export const TRACK = BEATMAP.lengthBeats * BEAT; // nominal track length in seconds (the real decoded length is read from the audio)
export const CYCLES_PER_LOOP = BEATMAP.lengthBeats / BEATMAP.cycleBeats; // 4 barrages per pass of the track
export const BARS_PER_CYCLE = BEATMAP.cycleBeats / BEATMAP.beatsPerBar; // 12
export const CYCLE_BEATS = BEATMAP.cycleBeats; // 48
export const BEATS_PER_LOOP = BEATMAP.lengthBeats; // 192 beats in one pass of the track
export const MAX_ENEMIES = 45; // spawn cap
export const BARRAGE_END = BARRAGE_SECTION.toBeat * BEAT; // seconds into the cycle (3.33 s)
export const LATCH_START = LATCH_SECTION.fromBeat * BEAT; // seconds into the cycle (16.67 s)
export const TELEGRAPH_BEATS = BEATMAP.telegraphBeats; // the warning ramp before the latch (the last bar of the advance)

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
// Phase 7.5: chassis lean. Holding A (backing up) rocks the hull nose-up, holding D (pushing forward) rocks it nose-down.
// Only the hull leans (the legs stay on the ground and keep walking); it pivots about the hip line.
export const LEAN_MAX = 0.1; // radians (~6 degrees); + = nose down
export const LEAN_RATE = 9; // easing speed, 1/s
export const LEAN_STEP = LEAN_MAX / 3; // pixel-perfect mode snaps the angle to this step so the hull does not shimmer
export const HULL_PIVOT = 24; // px above the feet: the hull rocks about this height

export const AUDIO_OFFSET = 0.0; // seconds - fixed per-build correction (players calibrate their own on top: see USER_OFFSET_KEY)
// The track opens with a brutal burst at 0:00. A run starts on the beat map's `startBeat` (bar 2, 0:03.3), so the
// opening advance is not played over raid-fire music; every later pass of the loop DOES barrage at 0:00.
export const START_AT = BEATMAP.startBeat * BEAT;
export const FIRE_LEAD = 1 / 60; // fire this many seconds early so the muzzle flash lands on the beat on screen

// Phase 5: difficulty and feel
export const BARRAGE_REPAIR = 10; // hull points repaired when a barrage ends (the reactor cools down and the hull self-patches)
export const INVULN_TIME = 0.5; // seconds of invulnerability after a hit (was 0.25)
export const TELEGRAPH_SCROLL_MIN = 0.55; // the world slows to this fraction of SCROLL_SPEED by the end of the latch warning
export const USER_OFFSET_KEY = 'hexapod_audio_offset'; // localStorage key of the player's calibrated audio offset (seconds)
export const MAX_USER_OFFSET = 0.25; // calibration is clamped to +-250 ms

export const FONT_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+';

export const BEST_KEY = 'hexapod_best';
export const UNLOCK_KEY = 'hexapod_unlocked'; // localStorage key: how many levels the player may start (1-based count)

// Phase 7: shield (Halo style). The shield takes every hit first and recharges when left alone; the hull is only
// damaged once the shield is all the way down (damage that overflows the shield carries over to the hull).
export const HULL_MAX = 100;
export const SHIELD_MAX = 50;
export const SHIELD_DELAY = 2.5; // seconds without a hit before the shield starts to recharge
export const SHIELD_BREAK_DELAY = 4; // the same, after the shield was knocked all the way down
export const SHIELD_RATE = 20; // shield points per second while recharging (empty -> full in 2.5 s)
export const DOME_RX = 44; // the shield dome: half width and height above the ground, px
export const DOME_RY = 46;

// Phase 7: aiming. Mouse, UP/DOWN keys, d-pad / left stick (rate) and right stick (absolute) all drive one turret angle.
export const AIM_MIN = -1.22; // radians, + = down
export const AIM_MAX = 0.44;
export const AIM_RATE = 2.2; // rad/s at full deflection

export const PIXEL_PERFECT_KEY = 'hexapod_pixel_perfect'; // localStorage: '1' (default) = integer zoom + snapped pixels, '0' = fit-to-window + smooth

// Phase 7.5: the convoy. Tiny people (and, on escort missions, military vehicles) trail behind the hexapod; it keeps them safe.
export const CONVOY_GAP = 54; // px between the hexapod's x and the front of the convoy
export const CONVOY_LAG = 5; // how quickly the convoy follows the hexapod's nudges, 1/s
export const CONVOY_MAX_BUBBLES = 2; // speech bubbles on screen at once
export const CONVOY_SPEECH_BUBBLES = false; // set true to show people’s speech bubbles
