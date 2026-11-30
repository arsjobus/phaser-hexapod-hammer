import { MAX_USER_OFFSET, USER_OFFSET_KEY } from '../config';

let memoryOffset: number | null = null; // only used when localStorage is unavailable

/**
 * The player's audio offset in seconds (negative = the game clock runs behind the audio clock, i.e. flashes
 * and shots are delayed so they land on the sound the player hears). Stored in localStorage; every access is
 * guarded because storage can be unavailable (private mode, sandboxed iframe).
 */
export function getUserOffset(): number {
  try {
    const v = parseFloat(localStorage.getItem(USER_OFFSET_KEY) ?? '');
    return Number.isFinite(v) ? Math.max(-MAX_USER_OFFSET, Math.min(MAX_USER_OFFSET, v)) : 0;
  } catch {
    return 0;
  }
}

export function setUserOffset(seconds: number): void {
  const v = Math.max(-MAX_USER_OFFSET, Math.min(MAX_USER_OFFSET, seconds));
  try {
    localStorage.setItem(USER_OFFSET_KEY, String(v));
  } catch {
    /* storage unavailable: the calibration only lasts for this page load */
    memoryOffset = v;
  }
}

/** Offset in use this session (falls back to the in-memory value when storage is unavailable). */
export function currentOffset(): number {
  const stored = getUserOffset();
  return stored !== 0 || memoryOffset === null ? stored : memoryOffset;
}

/**
 * Turns the measured tap deltas (tap time minus click time, seconds; positive = the player tapped late) into
 * the offset to apply. Outliers beyond `maxDelta` are dropped; returns null when there are too few taps.
 * A late tap means the sound reaches the player later than the clock believes, so the game must lag behind
 * the clock by that amount: offset = -median.
 */
export function offsetFromTaps(deltas: readonly number[], maxDelta = 0.25, minTaps = 8): { median: number; offset: number; n: number } | null {
  const ok = deltas.filter((d) => Math.abs(d) <= maxDelta).sort((a, b) => a - b);
  if (ok.length < minTaps) return null;
  const mid = ok.length >> 1;
  const median = ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2;
  return { median, offset: Math.max(-MAX_USER_OFFSET, Math.min(MAX_USER_OFFSET, -median)), n: ok.length };
}
