import { BARRAGE_END, CYC, FIRST_BARRAGE_AT, LATCH_START } from '../config';
import type { Mode } from '../types';

export interface PhaseInfo {
  mode: Mode;
  /** Seconds into the 20 s cycle (0 until the first barrage). */
  p: number;
}

/** Maps a track time (seconds) to the current gameplay mode and cycle position. */
export function phaseAt(t: number): PhaseInfo {
  const p = Math.max(0, t - FIRST_BARRAGE_AT) % CYC;
  const mode: Mode = t < FIRST_BARRAGE_AT ? 'move' : p < BARRAGE_END ? 'barrage' : p >= LATCH_START ? 'latch' : 'move';
  return { mode, p };
}
