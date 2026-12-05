import { LEVELS } from '../data/levels';
import { allUnlocked } from './cheats';
import { betterRank, flushSave, getSave, markDirty, type Rank, type StatKey } from './save';

/** How many levels the player may start (always at least the first). */
export function unlockedLevels(): number {
  return allUnlocked() ? LEVELS.length : Math.min(LEVELS.length, Math.max(1, getSave().unlocked));
}

/** Make sure at least `count` levels are unlocked. Returns the new total. */
export function unlockLevels(count: number): number {
  const s = getSave();
  const next = Math.min(LEVELS.length, Math.max(unlockedLevels(), Math.floor(count)));
  if (next !== s.unlocked) {
    s.unlocked = next;
    markDirty();
    flushSave();
  }
  return next;
}

/** Hull left at the end of a level -> rank letter. */
export function rankFor(hull: number): Rank {
  return hull >= 80 ? 'S' : hull >= 55 ? 'A' : hull >= 30 ? 'B' : 'C';
}

export const bestScore = (): number => getSave().best;

/** Remember a score if it beats the best one. */
export function submitScore(score: number): void {
  const s = getSave();
  if (score > s.best) {
    s.best = score;
    markDirty();
  }
}

/** Count something for the totals (kills, props, ...). Held in memory; written out at the next flush. */
export function addStat(key: StatKey, n = 1): void {
  getSave().stats[key] += n;
  markDirty();
}

export interface ClearInfo {
  kills: number;
  hull: number;
  rescued: number;
  /** How many survivors the level showed (trapped ones that appeared). */
  seen: number;
  /** The shield was never knocked all the way down. */
  unbroken: boolean;
}

export interface ClearResult {
  /** The first time this level was ever cleared (the only time it earns an upgrade pick). */
  first: boolean;
  rank: Rank;
}

/** Fold a finished level into its record (each field keeps its own best) and the clear total. */
export function recordClear(levelId: string, c: ClearInfo): ClearResult {
  const s = getSave();
  const rank = rankFor(c.hull);
  const old = s.levels[levelId];
  const first = old === undefined || old.clears === 0;
  s.levels[levelId] = {
    clears: (old?.clears ?? 0) + 1,
    rank: old && !betterRank(rank, old.rank) ? old.rank : rank,
    kills: Math.max(old?.kills ?? 0, c.kills),
    hull: Math.max(old?.hull ?? 0, Math.min(100, c.hull)),
    rescued: Math.max(old?.rescued ?? 0, c.rescued),
    unbroken: (old?.unbroken ?? false) || c.unbroken,
    allSaved: (old?.allSaved ?? false) || (c.seen >= 3 && c.rescued >= c.seen),
  };
  s.stats.clears++;
  markDirty();
  flushSave();
  return { first, rank };
}
