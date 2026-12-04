/**
 * Hit points are plain numbers, and since Phase 9 a volley's damage is split between the barrels (three rounds of a third), so
 * sums like 1/3 + 1/3 + 1/3 can land a hair under or over a whole number. `settle` snaps a value that is within a millionth of a
 * whole number onto it, so a target that has taken exactly its hit points is dead, not alive with 0.0000000001 left.
 */
export function settle(hp: number): number {
  const r = Math.round(hp);
  return Math.abs(hp - r) < 1e-6 ? r : hp;
}
