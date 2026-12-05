/**
 * Achievements (Phase 8). Every achievement is a pure test over the save (totals in `stats`, per-level `levels` records,
 * perks owned), so there is nothing to keep in sync: the game just calls `checkAchievements()` after anything that could
 * have moved a number, and the ones that newly pass are stamped into the save and returned for a toast.
 */
import { FONT_CHARS } from '../config';
import { anyMaxed } from './perks';
import { LEVELS } from './levels';
import { flushSave, getSave, markDirty, type SaveData } from '../systems/save';

export interface AchievementDef {
  id: string;
  /** Capitals, digits and the pixel font's punctuation only. */
  name: string;
  desc: string;
  test: (s: SaveData) => boolean;
}

const levelCleared = (s: SaveData, n: number): boolean => {
  const def = LEVELS[n - 1];
  return def !== undefined && (s.levels[def.id]?.clears ?? 0) > 0;
};
const anyLevel = (s: SaveData, f: (r: SaveData['levels'][string]) => boolean): boolean => Object.values(s.levels).some(f);
// Tie this achievement to the Slag King encounter, so it stays correct if levels are reordered.
const slagKingLevel = LEVELS.find((level) => level.gates.some((gate) => gate.kind === 'boss' && gate.boss === 'slagKing'));

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_blood', name: 'FIRST BLOOD', desc: 'DESTROY 5 ENEMIES', test: (s) => s.stats.kills >= 5 },
  { id: 'centurion', name: 'CENTURION', desc: 'DESTROY 100 ENEMIES', test: (s) => s.stats.kills >= 100 },
  { id: 'hammerfall', name: 'HAMMERFALL', desc: 'DESTROY 1000 ENEMIES', test: (s) => s.stats.kills >= 1000 },
  { id: 'first_clear', name: 'FIRST CLEAR', desc: 'CLEAR LEVEL 1', test: (s) => levelCleared(s, 1) },
  { id: 'halfway', name: 'HALFWAY THERE', desc: 'CLEAR LEVEL 5', test: (s) => levelCleared(s, 5) },
  { id: 'finale', name: 'JOURNEYS END', desc: 'CLEAR LEVEL 10', test: (s) => levelCleared(s, 10) },
  { id: 'rank_s', name: 'RANK S', desc: 'EARN S VS SLAG KING', test: (s) => slagKingLevel !== undefined && s.levels[slagKingLevel.id]?.rank === 'S' },
  { id: 'unbroken', name: 'UNBROKEN', desc: 'CLEAR WITH SHIELD INTACT', test: (s) => anyLevel(s, (r) => r.unbroken) },
  { id: 'flawless', name: 'FLAWLESS', desc: 'CLEAR WITH FULL HULL', test: (s) => anyLevel(s, (r) => r.hull >= 100) },
  { id: 'mini_down', name: 'MINI-BOSS DOWN', desc: 'DESTROY 10 MINI-BOSSES', test: (s) => s.stats.minis >= 10 },
  { id: 'boss_down', name: 'BOSS DOWN', desc: 'DESTROY 5 LEVEL BOSSES', test: (s) => s.stats.bosses >= 5 },
  { id: 'rescuer', name: 'RESCUER', desc: 'RESCUE 10 SURVIVORS', test: (s) => s.stats.rescued >= 10 },
  { id: 'all_saved', name: 'NO ONE LEFT BEHIND', desc: 'FREE ALL SURVIVORS IN A LEVEL', test: (s) => anyLevel(s, (r) => r.allSaved) },
  { id: 'bunker', name: 'BUNKER BUSTER', desc: 'DESTROY 50 PROPS', test: (s) => s.stats.props >= 50 },
  { id: 'veteran', name: 'BARRAGE VETERAN', desc: 'SURVIVE 25 BARRAGES', test: (s) => s.stats.barrages >= 25 },
  { id: 'loaded', name: 'FULLY LOADED', desc: 'MAX OUT AN UPGRADE', test: () => anyMaxed() },
];

export const achievementById = (id: string): AchievementDef | undefined => ACHIEVEMENTS.find((a) => a.id === id);

export const earned = (id: string): boolean => getSave().achievements[id] !== undefined;

/** Stamp every achievement that now passes and return the new ones (the save is flushed when there are any). */
export function checkAchievements(): AchievementDef[] {
  const s = getSave();
  const fresh: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id] === undefined && a.test(s)) {
      s.achievements[a.id] = Date.now();
      fresh.push(a);
    }
  }
  if (fresh.length > 0) {
    markDirty();
    flushSave();
  }
  return fresh;
}

export function validateAchievements(): void {
  const ids = new Set<string>();
  for (const a of ACHIEVEMENTS) {
    if (ids.has(a.id)) throw new Error(`duplicate achievement id "${a.id}"`);
    ids.add(a.id);
    for (const s of [a.name, a.desc]) for (const ch of s) if (!FONT_CHARS.includes(ch)) throw new Error(`achievement "${a.id}": "${s}" has a character the pixel font lacks (${ch})`);
    if (a.name.length > 20 || a.desc.length > 40) throw new Error(`achievement "${a.id}": text too long for the gallery`);
  }
}
