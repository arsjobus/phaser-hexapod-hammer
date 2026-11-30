import { BARRAGE_END, CYC, CYCLES_PER_LOOP, FIRST_BARRAGE_AT, LATCH_START } from '../config';
import type { Mode } from '../types';

export interface PhaseInfo {
  mode: Mode;
  /** Seconds into the current 20 s cycle. */
  p: number;
  /** Unique id of the current barrage (grows every cycle, across loops); -1 outside a barrage. */
  barrageId: number;
}

/**
 * Maps a position in the track (seconds) to the gameplay mode.
 * `loop` is how many times the track has already wrapped. The track has a raid-fire burst at 0:00, 20:00,
 * 40:00 and 60:00, so every pass of the loop barrages at 0:00 too - except the very first pass, which is the
 * 20 s opening advance.
 */
export function phaseAt(t: number, loop: number): PhaseInfo {
  const intro = loop === 0 && t < FIRST_BARRAGE_AT;
  const cycle = Math.min(CYCLES_PER_LOOP - 1, Math.floor(t / CYC)); // clamp: a decoded length slightly over 80 s
  const p = t - cycle * CYC;
  const mode: Mode = intro ? 'move' : p < BARRAGE_END ? 'barrage' : p >= LATCH_START ? 'latch' : 'move';
  return { mode, p: intro ? 0 : p, barrageId: mode === 'barrage' ? loop * CYCLES_PER_LOOP + cycle : -1 };
}
