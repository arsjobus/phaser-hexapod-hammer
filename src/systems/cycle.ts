import { BEAT, BEATS_PER_BAR, CYC, CYCLES_PER_LOOP, TELEGRAPH_BEATS } from '../config';
import { LATCH_SECTION, sectionAt, type Section } from '../data/beatmap';
import type { Mode } from '../types';

export interface PhaseInfo {
  mode: Mode;
  /** The beat-map section the music is in. */
  section: Section;
  /** Seconds into the current 20 s cycle. */
  p: number;
  /** Seconds into the current section. */
  sectionT: number;
  /** Cycle of the run (0 = the opening advance; keeps counting across loops of the track). */
  cycle: number;
  /** Bar inside the 12-bar cycle (0-11). */
  barInCycle: number;
  /** Unique id of the current barrage (grows every cycle, across loops); -1 outside a barrage. */
  barrageId: number;
  /** True during the telegraphed ramp: the last bar(s) of the advance before the latch. */
  warn: boolean;
  /** Beats until the legs latch (0 once latched or barraging; counts down in the advance). */
  beatsToLatch: number;
  /** True on a beat the section marks as an accent (kick). */
  accent: boolean;
}

/**
 * Cycle state machine: maps a position in the track (seconds) to the gameplay state, using the beat map.
 *
 *   BARRAGE (planted, raid fire) -> ADVANCE (world scrolls) -> warn ramp (last bar: world slows, countdown)
 *   -> LATCH (legs clamp) -> BARRAGE ...
 *
 * Every boundary is a bar line (the beat map is validated for that), so state changes can only happen on
 * bar boundaries. `loop` is how many times the track has already wrapped. The run starts at the map's
 * `startBeat`, so the very first barrage is the one at the end of the first cycle; every later pass of the
 * loop barrages at 0:00 too.
 */
export function phaseAt(t: number, loop: number): PhaseInfo {
  const inLoop = Math.min(CYCLES_PER_LOOP - 1, Math.floor(t / CYC)); // clamp: a decoded length slightly over the nominal
  const p = t - inLoop * CYC;
  const beatInCycle = p / BEAT;
  const section = sectionAt(beatInCycle);
  const mode = section.mode;
  const beatsToLatch = mode === 'move' ? Math.max(0, LATCH_SECTION.fromBeat - beatInCycle) : 0;
  const warn = mode === 'move' && beatsToLatch <= TELEGRAPH_BEATS;
  const beatInBar = Math.floor(beatInCycle) % BEATS_PER_BAR;
  return {
    mode,
    section,
    p,
    sectionT: p - section.fromBeat * BEAT,
    cycle: loop * CYCLES_PER_LOOP + inLoop,
    barInCycle: Math.floor(beatInCycle / BEATS_PER_BAR),
    barrageId: mode === 'barrage' ? loop * CYCLES_PER_LOOP + inLoop : -1,
    warn,
    beatsToLatch,
    accent: section.accents.includes(beatInBar),
  };
}
