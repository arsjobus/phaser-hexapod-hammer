/**
 * Unlockable gear (Phase 8): three kinds of loadout item, all picked in the Armory.
 *
 *   turrets   the gun on the swivel (art + where its barrel ends); cosmetic
 *   skins     a tint on the walker's legs; cosmetic
 *   barrages  how the raid-fire rounds fan out. Same shots on the same beats of the music, only the aim of each round
 *             changes, so the sync with the track is never touched
 *
 * An item is free (`default`), or opens when a level is cleared, or when an achievement is earned. Nothing is stored for
 * an unlock: `isUnlocked()` reads the save, so an item can never be "unlocked but missing". Alternate tracks were on the
 * roadmap too; they need extra music and per-track beat maps first (see roadmap.md), so there are none yet.
 */
import { FONT_CHARS } from '../config';
import { getSave, type Loadout } from '../systems/save';
import { achievementById } from './achievements';
import { LEVELS } from './levels';

export type UnlockRule = { kind: 'default' } | { kind: 'level'; n: number } | { kind: 'achievement'; id: string };
export type GearKind = 'turret' | 'skin' | 'barrage';

export interface GearItem {
  id: string;
  /** Capitals, digits and the pixel font's punctuation only. */
  name: string;
  blurb: string;
  unlock: UnlockRule;
}

export interface TurretDef extends GearItem {
  /** Texture key and frame size; `pivot` is the point of the frame that sits under the swivel head. */
  key: string;
  size: readonly [number, number];
  pivot: readonly [number, number];
  /** Pivot -> barrel tip, px. */
  muzzle: number;
}

export interface SkinDef extends GearItem {
  /** Multiply tint for the leg sprites (0xffffff = the original art). */
  tint: number;
}

export interface BarrageDef extends GearItem {
  /** Aim offset in radians for round number `i` of a barrage; `rnd` is a 0..1 random source. */
  offset: (i: number, rnd: () => number) => number;
}

const lv = (n: number): UnlockRule => ({ kind: 'level', n });
const ach = (id: string): UnlockRule => ({ kind: 'achievement', id });
const FREE: UnlockRule = { kind: 'default' };

export const TURRETS: readonly TurretDef[] = [
  { id: 'hammer', name: 'TRIPLE HAMMER', blurb: 'THREE BARRELS. THE STARTER GUN.', unlock: FREE, key: 'turret', size: [36, 14], pivot: [6, 7], muzzle: 31 },
  { id: 'reaper', name: 'TWIN REAPER', blurb: 'TWO FAT SHROUDED BARRELS', unlock: lv(3), key: 'turret_reaper', size: [38, 14], pivot: [6, 7], muzzle: 33 },
  { id: 'lance', name: 'LONG LANCE', blurb: 'ONE LONG BARREL AND A SCOPE', unlock: lv(6), key: 'turret_lance', size: [48, 14], pivot: [6, 7], muzzle: 43 },
];

export const SKINS: readonly SkinDef[] = [
  { id: 'steel', name: 'STEEL', blurb: 'FACTORY GREY LEGS', unlock: FREE, tint: 0xffffff },
  { id: 'desert', name: 'DESERT', blurb: 'SAND COLOURED LEGS', unlock: lv(2), tint: 0xffd9a0 },
  { id: 'arctic', name: 'ARCTIC', blurb: 'ICE BLUE LEGS', unlock: ach('rank_s'), tint: 0xbfe4ff },
  { id: 'ember', name: 'EMBER', blurb: 'GLOWING RED LEGS', unlock: ach('boss_down'), tint: 0xff9a82 },
  { id: 'void', name: 'VOID', blurb: 'DEEP PURPLE LEGS', unlock: ach('finale'), tint: 0xc7a0ff },
];

export const BARRAGES: readonly BarrageDef[] = [
  { id: 'stream', name: 'STREAM', blurb: 'A LOOSE STREAM OF ROUNDS', unlock: FREE, offset: (_i, rnd) => (rnd() - 0.5) * 0.05 },
  { id: 'focus', name: 'FOCUS', blurb: 'A DEAD STRAIGHT BEAM OF ROUNDS', unlock: lv(1), offset: (_i, rnd) => (rnd() - 0.5) * 0.012 },
  { id: 'fan', name: 'FAN', blurb: 'FIVE LANES: WIDE COVER AND THIN FIRE', unlock: lv(4), offset: (i, rnd) => [-0.14, -0.07, 0, 0.07, 0.14][i % 5] + (rnd() - 0.5) * 0.015 },
  { id: 'sweep', name: 'SWEEP', blurb: 'THE BARREL SWEEPS UP AND DOWN', unlock: ach('bunker'), offset: (i, rnd) => Math.sin(i * 0.3) * 0.16 + (rnd() - 0.5) * 0.015 },
];

const BY_KIND = { turret: TURRETS, skin: SKINS, barrage: BARRAGES } as const;
export const gearOf = (kind: GearKind): readonly GearItem[] => BY_KIND[kind];

export function isUnlocked(item: GearItem): boolean {
  const r = item.unlock;
  if (r.kind === 'default') return true;
  const s = getSave();
  if (r.kind === 'level') {
    const def = LEVELS[r.n - 1];
    return def !== undefined && (s.levels[def.id]?.clears ?? 0) > 0;
  }
  return s.achievements[r.id] !== undefined;
}

/** How to get a locked item, in the pixel font (e.g. "CLEAR LEVEL 3"). */
export function unlockHint(item: GearItem): string {
  const r = item.unlock;
  if (r.kind === 'default') return 'STARTER GEAR';
  if (r.kind === 'level') return `CLEAR LEVEL ${r.n}`;
  return `ACHIEVEMENT: ${achievementById(r.id)?.name ?? r.id}`;
}

/** Ids of every item that is open right now (used to tell which ones a level clear just opened). */
export function unlockedGearIds(): Set<string> {
  const out = new Set<string>();
  for (const kind of ['turret', 'skin', 'barrage'] as const) for (const g of BY_KIND[kind]) if (isUnlocked(g)) out.add(`${kind}:${g.id}`);
  return out;
}

/** Display names of the items in `now` that were not in `before`. */
export function newGearNames(before: ReadonlySet<string>): string[] {
  const names: string[] = [];
  for (const kind of ['turret', 'skin', 'barrage'] as const) {
    for (const g of BY_KIND[kind]) if (isUnlocked(g) && !before.has(`${kind}:${g.id}`)) names.push(g.name);
  }
  return names;
}

function pick<T extends GearItem>(list: readonly T[], id: string): T {
  const found = list.find((g) => g.id === id);
  return found && isUnlocked(found) ? found : list[0]; // validateGear() guarantees list[0] is the free starter
}

/** The equipped gear. An id that is unknown or not unlocked (an edited save) quietly falls back to the starter item. */
export function equipped(): { turret: TurretDef; skin: SkinDef; barrage: BarrageDef } {
  const l: Loadout = getSave().loadout;
  return { turret: pick(TURRETS, l.turret), skin: pick(SKINS, l.skin), barrage: pick(BARRAGES, l.barrage) };
}

export function validateGear(): void {
  const text = (what: string, s: string, max: number): void => {
    if (s.length > max) throw new Error(`${what} is too long (${s.length} > ${max}): ${s}`);
    for (const ch of s) if (!FONT_CHARS.includes(ch)) throw new Error(`${what} has a character the pixel font lacks (${ch}): ${s}`);
  };
  for (const kind of ['turret', 'skin', 'barrage'] as const) {
    const ids = new Set<string>();
    const list = BY_KIND[kind];
    if (list[0].unlock.kind !== 'default') throw new Error(`${kind}: the first item must be the free starter`);
    for (const g of list) {
      if (ids.has(g.id)) throw new Error(`duplicate ${kind} id "${g.id}"`);
      ids.add(g.id);
      text(`${kind} "${g.id}" name`, g.name, 16);
      text(`${kind} "${g.id}" blurb`, g.blurb, 36);
      if (g.unlock.kind === 'level' && (!Number.isInteger(g.unlock.n) || g.unlock.n < 1 || g.unlock.n > LEVELS.length)) throw new Error(`${kind} "${g.id}": no such level ${g.unlock.n}`);
      if (g.unlock.kind === 'achievement' && !achievementById(g.unlock.id)) throw new Error(`${kind} "${g.id}": unknown achievement "${g.unlock.id}"`);
    }
  }
  for (const t of TURRETS) if (t.pivot[0] >= t.size[0] || t.pivot[1] >= t.size[1] || t.muzzle <= 0) throw new Error(`turret "${t.id}": bad pivot or muzzle`);
}
