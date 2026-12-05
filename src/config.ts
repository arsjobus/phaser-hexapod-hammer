// Central constants. Timing values are derived from the beat map (src/data/beatmaps/), which is the single
// source of truth for the track: BPM, cycle layout, barrage fire pattern.
import { BARRAGE_SECTION, BEATMAP, LATCH_SECTION, setActiveBeatMap, type BeatMap } from './data/beatmap';

export const W = 320;
export const H = 180;
export const GY = 152; // ground surface y

/**
 * Timing of the track that is playing. Alternate tracks (tempo variants) change these, so they are LIVE BINDINGS: `selectTrack(id)`
 * recomputes them and every importer sees the new value. Never copy one into a module-level constant; read it where it is used.
 * Everything measured in beats or bars (CYCLE_BEATS, BARS_PER_CYCLE, BEATS_PER_BAR) is the same on every track by design.
 */
function derive(m: BeatMap, barrage = BARRAGE_SECTION, latch = LATCH_SECTION) {
  const beat = 60 / m.bpm;
  return {
    bpm: m.bpm,
    beatsPerBar: m.beatsPerBar,
    beat, // one quarter note in seconds
    bar: beat * m.beatsPerBar, // one bar in seconds
    step: beat / 4, // one 16th note in seconds
    cyc: m.cycleBeats * beat, // barrage cycle length in seconds (20 s = 12 bars at 144 BPM)
    track: m.lengthBeats * beat, // nominal track length in seconds (the real decoded length is read from the audio)
    cyclesPerLoop: m.lengthBeats / m.cycleBeats, // 4 barrages per pass of the track
    barsPerCycle: m.cycleBeats / m.beatsPerBar, // 12
    cycleBeats: m.cycleBeats, // 48
    beatsPerLoop: m.lengthBeats, // 192 beats in one pass of the track
    barrageEnd: barrage.toBeat * beat, // seconds into the cycle (3.33 s at 144 BPM)
    latchStart: latch.fromBeat * beat, // seconds into the cycle (16.67 s at 144 BPM)
    telegraphBeats: m.telegraphBeats, // the warning ramp before the latch (the last bar of the advance)
    startAt: m.startBeat * beat, // a run starts here, so the opening advance is not played over raid-fire music
  };
}
const D0 = derive(BEATMAP);

export let BPM = D0.bpm;
export let BEATS_PER_BAR = D0.beatsPerBar;
export let BEAT = D0.beat;
export let BAR = D0.bar;
export let STEP = D0.step;
export let CYC = D0.cyc;
export let TRACK = D0.track;
export let CYCLES_PER_LOOP = D0.cyclesPerLoop;
export let BARS_PER_CYCLE = D0.barsPerCycle;
export let CYCLE_BEATS = D0.cycleBeats;
export let BEATS_PER_LOOP = D0.beatsPerLoop;
export let BARRAGE_END = D0.barrageEnd;
export let LATCH_START = D0.latchStart;
export let TELEGRAPH_BEATS = D0.telegraphBeats;
export let START_AT = D0.startAt;
export const MAX_ENEMIES = 45; // spawn cap

/** Switch to another track: its beat map becomes the active one and every timing constant above follows. Returns the map. */
export function selectTrack(id: string): BeatMap {
  const m = setActiveBeatMap(id);
  const d = derive(m, m.sections.find((x) => x.mode === 'barrage'), m.sections.find((x) => x.mode === 'latch'));
  BPM = d.bpm; BEATS_PER_BAR = d.beatsPerBar; BEAT = d.beat; BAR = d.bar; STEP = d.step; CYC = d.cyc; TRACK = d.track;
  CYCLES_PER_LOOP = d.cyclesPerLoop; BARS_PER_CYCLE = d.barsPerCycle; CYCLE_BEATS = d.cycleBeats; BEATS_PER_LOOP = d.beatsPerLoop;
  BARRAGE_END = d.barrageEnd; LATCH_START = d.latchStart; TELEGRAPH_BEATS = d.telegraphBeats; START_AT = d.startAt;
  return m;
}

// Movement (Phase 2): the world scrolls, the hexapod stays anchored on the left of the screen.
export const ANCHOR_X = Math.round(W * 0.28); // hexapod's resting screen x (~28% of the width)
export const SCROLL_SPEED = 72; // world scroll speed in px/s while advancing (0 while planted); 72 = one walk cycle per beat
export const WALK_CYCLE_PX = 30; // ground distance covered by one walk cycle (matches STRIDE/STANCE in tools/gen_assets.py)
export const WALK_FRAMES = 12; // walk frames per cycle in the leg sheets
export const LATCH_STEPS = 4; // plant animation steps in the leg sheets
export const LATCH_TIME = 0.24; // seconds to plant / release the legs
export const HULL_DROP = [1, 2, 3, 4] as const; // hull lowering per latch step in px (same table as gen_assets.py)
export const SPRITE_H = 48; // hexapod frame height; the feet are on row 45
export const NUDGE_RANGE = 22; // A/D can shift the hexapod this many px either side of the anchor (Phase 7.6: wider, it is the pace lever)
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
export const FIRE_LEAD = 1 / 60; // fire this many seconds early so the muzzle flash lands on the beat on screen

// Phase 5: difficulty and feel
export const BARRAGE_REPAIR = 10; // hull points repaired when a barrage ends (the reactor cools down and the hull self-patches)
export const INVULN_TIME = 0.5; // seconds of invulnerability after a hit (was 0.25)
export const TELEGRAPH_SCROLL_MIN = 0.55; // the world slows to this fraction of SCROLL_SPEED by the end of the latch warning
export const USER_OFFSET_KEY = 'hexapod_audio_offset'; // localStorage key of the player's calibrated audio offset (seconds)
export const MAX_USER_OFFSET = 0.25; // calibration is clamped to +-250 ms

export const FONT_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+';

export const BEST_KEY = 'hexapod_best'; // legacy (before Phase 8): read once to migrate into the save, see systems/save.ts
export const UNLOCK_KEY = 'hexapod_unlocked'; // legacy: how many levels the player may start (1-based count)
export const SAVE_KEY = 'hexapod_save'; // Phase 8: the whole save game as one JSON document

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


// Phase 7.5: the convoy. Tiny people (and, on escort missions, military vehicles) trail behind the hexapod; it keeps them safe.
export const CONVOY_GAP = 54; // px between the hexapod's x and the front of the convoy
export const CONVOY_LAG = 5; // how quickly the convoy follows the hexapod's nudges, 1/s
export const CONVOY_MAX_BUBBLES = 2; // speech bubbles on screen at once
export const CONVOY_SPEECH_BUBBLES = false; // set true to show people’s speech bubbles

// Phase 7.6: pace. Where the hexapod stands inside its nudge range is a throttle lever: pushed forward (right / D) the world
// scrolls faster, pulled back (left / A) it scrolls slower. Pushing pays (kill bonus, more map per second, more rescue
// pockets met) but everything arrives sooner; braking is safer (more time to shoot rubble free, shields recharge faster).
export const PACE_MIN = 0.6; // scroll multiplier with the lever all the way back
export const PACE_MAX = 1.4; // ... and all the way forward (1.0 at the anchor)
export const PUSH_BONUS = 0.5; // kill score bonus at full push (x1.5)
export const BRAKE_RECHARGE = 1; // extra shield recharge rate at full brake (+100%)
export const SLOPE_DRAG = 0.9; // an uphill slows the walk by up to this fraction per radian, a downhill speeds it up by half that

// Phase 7.6: terrain. Ground is a polyline of straight segments (angular, never curvy) in world coordinates.
export const TERRAIN_MAX_RISE = 46; // the highest any level may raise the ground above GY
export const TERRAIN_MAX_DIP = 16; // the deepest it may sink below GY (leaves a strip of dirt at the bottom of the screen)
export const FOOT_SPAN = 27; // the hexapod rides the ground under this half-width and tilts to its slope
export const GROUND_FOLLOW = 16; // how quickly the rig follows the terrain height, 1/s
export const TILT_FOLLOW = 10; // ... and its slope, 1/s
export const TILT_STEP = 0.04; // pixel-perfect mode snaps the rig tilt to this step (radians) so the sprites do not shimmer
export const FLYER_MIN_Y = 38; // flyers never go higher than this (they rise over hills but stay under the HUD)

// Phase 7.6: rescue. Survivors are trapped behind a collapsed slab; shoot the slab to free them and they run to the convoy.
export const SURVIVOR_RUN = 64; // px/s relative to the ground
export const RESCUE_REPAIR = 4; // hull points a rescued survivor repairs (the medics in the convoy)
export const MAX_JOINED = 14; // the convoy never grows by more than this many rescued people

// Phase 7.6: level end. The boss explodes for a while, then the field goes quiet for a moment before the results card.
export const BOSS_DEATH_TIME = 2.6; // seconds a boss spends blowing up (a mini-boss takes 55% of it)
export const VICTORY_DELAY = 2.4; // seconds after the last boss is gone (and the final barrage is over) before the card appears

export const TOUCH_KEY = 'hexapod_touch'; // localStorage: '1' / '0' forces the on-screen buttons on / off (default: on for touch devices)

// Game over: when the hull is gone the walker does not just vanish - the legs give out, the hull sags onto the ground, the
// gun slumps and the wreck smoulders. The SYSTEM FAILURE card follows the final thud after COLLAPSE_HOLD seconds.
export const COLLAPSE_TIME = 2.4; // seconds from the first sparks to the hull resting on the ground
export const COLLAPSE_HOLD = 0.9; // seconds the wreck is left alone before the game-over card
export const COLLAPSE_SINK = 8; // extra px the hull sinks below the planted position (HULL_DROP's last step is 4)
export const COLLAPSE_PITCH = 0.16; // radians the hull noses down as the front legs fold

// Phase 8: loading screen. The bar is always shown for at least this long after the last asset has arrived, so the player gets a
// beat to see everything is ready (and a cached reload does not flash by in a frame).
export const LOAD_HOLD = 1.0; // seconds the full bar and READY stay on screen
export const LOAD_FADE = 0.3; // seconds of fade-out into the start menu

// Phase 9: settings. Volume steps are 0-10; shake is 0 (off), 1 (half), 2 (full).
export const SETTINGS_KEY = 'hexapod_settings'; // localStorage: the device settings as one JSON document (see systems/settings.ts)
export const OFFSET_STEP = 0.005; // the audio offset buttons move it in 5 ms steps
