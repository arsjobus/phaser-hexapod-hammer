import { UNLOCK_KEY } from '../config';
import { LEVELS } from '../data/levels';

/** How many levels the player may start (always at least the first). Storage can be unavailable (private mode), so never throw. */
export function unlockedLevels(): number {
  try {
    const n = Math.floor(+(localStorage.getItem(UNLOCK_KEY) ?? 1));
    return Number.isFinite(n) ? Math.min(LEVELS.length, Math.max(1, n)) : 1;
  } catch {
    return 1;
  }
}

/** Make sure at least `count` levels are unlocked. Returns the new total. */
export function unlockLevels(count: number): number {
  const next = Math.min(LEVELS.length, Math.max(unlockedLevels(), count));
  try {
    localStorage.setItem(UNLOCK_KEY, String(next));
  } catch {
    /* storage unavailable */
  }
  return next;
}

/** Hull left at the end of a level -> rank letter. */
export function rankFor(hull: number): 'S' | 'A' | 'B' | 'C' {
  return hull >= 80 ? 'S' : hull >= 55 ? 'A' : hull >= 30 ? 'B' : 'C';
}
