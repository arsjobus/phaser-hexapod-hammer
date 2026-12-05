/**
 * Unlockable gear (Phase 8, reworked in Phase 9): three kinds of loadout item, all picked in the Armory.
 *
 *   turrets   the gun on the swivel. They are a ladder by barrel count: the LONG LANCE (one barrel) is the starter, the TWIN
 *             REAPER (two) and the TRIPLE HAMMER (three) open in that order. Every trigger pull fires one round from EACH
 *             barrel; the damage of the pull is split between them, so more barrels is wider cover (a small fan of rounds),
 *             not more damage. One barrel puts everything into a single hard round.
 *   skins     a whole walker paint job: the leg and gun tint AND the chassis (its own recoloured hull sheet, see tools/gen_gear_assets.py)
 *   barrages  how the raid-fire rounds fly. Same shots on the same beats of the music, only the aim of each round changes,
 *             so the sync with the track is never touched. They are a ladder from least to most controlled: SCATTER (a wild
 *             spray) -> FAN (five lanes) -> STREAM (a tight line) -> SWEEP (a broad moving spread) -> FOCUS (a dead
 *             straight beam, the best one and hardest to unlock).
 *
 * An item is free (`default`), or opens when a level is cleared, or when an achievement is earned. Nothing is stored for
 * an unlock: `isUnlocked()` reads the save, so an item can never be "unlocked but missing". Alternate tracks were on the
 * roadmap too; they need extra music and per-track beat maps first (see roadmap.md), so there are none yet.
 */
import { FONT_CHARS } from '../config';
import { getSave, type Loadout } from '../systems/save';
import { allUnlocked } from '../systems/cheats';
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
  /**
   * One entry per barrel: how far (px) its axis sits to the side of the gun's centre line, + = the lower barrel while the
   * gun points right. The number of entries is the barrel count. Must match the art in tools/gen_gear_assets.py.
   */
  barrels: readonly number[];
  /** Angle in radians between two neighbouring barrels' lines of fire (0 for a single barrel): the width of the fan. */
  spread: number;
}

export interface SkinDef extends GearItem {
  /** Multiply tint for the leg sprites (0xffffff = the original art). */
  tint: number;
  /** Texture key of this skin's chassis (hull) sheet; the steel skin uses the original `hex_hull`. */
  hullKey: string;
}

export interface BarrageDef extends GearItem {
  /** Aim offset in radians for round number `i` of a barrage; `rnd` is a 0..1 random source. */
  offset: (i: number, rnd: () => number) => number;
}

const lv = (n: number): UnlockRule => ({ kind: 'level', n });
const ach = (id: string): UnlockRule => ({ kind: 'achievement', id });
const FREE: UnlockRule = { kind: 'default' };

export const TURRETS: readonly TurretDef[] = [
  { id: 'lance', name: 'LONG LANCE', blurb: 'ONE BARREL. ONE HARD ROUND.', unlock: FREE, key: 'turret_lance', size: [48, 14], pivot: [6, 7], muzzle: 43, barrels: [0], spread: 0 },
  { id: 'reaper', name: 'TWIN REAPER', blurb: 'TWO BARRELS. A WIDER SPREAD.', unlock: lv(3), key: 'turret_reaper', size: [38, 14], pivot: [6, 7], muzzle: 33, barrels: [-3, 3], spread: 0.05 },
  { id: 'hammer', name: 'TRIPLE HAMMER', blurb: 'THREE BARRELS. THE WIDEST SPREAD.', unlock: lv(6), key: 'turret', size: [36, 14], pivot: [6, 7], muzzle: 31, barrels: [-3, 0, 3], spread: 0.045 },
];

export const SKINS: readonly SkinDef[] = [
  { id: 'steel', name: 'STEEL', blurb: 'FACTORY GREY HULL LEGS AND GUN', unlock: FREE, tint: 0xffffff, hullKey: 'hex_hull' },
  { id: 'desert', name: 'DESERT', blurb: 'SAND HULL LEGS AND GUN', unlock: lv(2), tint: 0xffd9a0, hullKey: 'hex_hull_desert' },
  { id: 'arctic', name: 'ARCTIC', blurb: 'ICE BLUE HULL LEGS AND GUN', unlock: ach('rank_s'), tint: 0xbfe4ff, hullKey: 'hex_hull_arctic' },
  { id: 'ember', name: 'EMBER', blurb: 'RED HULL LEGS AND GUN', unlock: ach('boss_down'), tint: 0xff9a82, hullKey: 'hex_hull_ember' },
  { id: 'void', name: 'VOID', blurb: 'PURPLE HULL LEGS AND GUN', unlock: ach('finale'), tint: 0xc7a0ff, hullKey: 'hex_hull_void' },
];

export const BARRAGES: readonly BarrageDef[] = [
  { id: 'scatter', name: 'SCATTER', blurb: 'A WILD SPRAY. HARD TO CONTROL.', unlock: FREE, offset: (_i, rnd) => (rnd() - 0.5) * 0.24 },
  { id: 'fan', name: 'FAN', blurb: 'FIVE LANES: WIDE COVER AND THIN FIRE', unlock: lv(2), offset: (i, rnd) => [-0.14, -0.07, 0, 0.07, 0.14][i % 5] + (rnd() - 0.5) * 0.015 },
  { id: 'stream', name: 'STREAM', blurb: 'A TIGHT STREAM OF ROUNDS', unlock: lv(4), offset: (_i, rnd) => (rnd() - 0.5) * 0.05 },
  { id: 'sweep', name: 'SWEEP', blurb: 'THE BARREL SWEEPS UP AND DOWN', unlock: lv(8), offset: (i, rnd) => Math.sin(i * 0.3) * 0.16 + (rnd() - 0.5) * 0.015 },
  { id: 'focus', name: 'FOCUS', blurb: 'A DEAD STRAIGHT BEAM. THE BEST AIM.', unlock: ach('finale'), offset: (_i, rnd) => (rnd() - 0.5) * 0.012 },
];

const BY_KIND = { turret: TURRETS, skin: SKINS, barrage: BARRAGES } as const;
export const gearOf = (kind: GearKind): readonly GearItem[] => BY_KIND[kind];

export function isUnlocked(item: GearItem): boolean {
  const r = item.unlock;
  if (r.kind === 'default' || allUnlocked()) return true;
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

/**
 * Where each barrel's round starts and which way it flies, for a gun at (x, y) pointing along `aim`: the tip of every barrel
 * (the muzzle point pushed sideways by the barrel's offset) and the barrel's own angle (the fan: neighbouring barrels point
 * `spread` radians apart, centred on the aim). One entry per barrel.
 */
export function barrelShots(gun: TurretDef, x: number, y: number, aim: number): { x: number; y: number; angle: number }[] {
  const n = gun.barrels.length;
  const nx = -Math.sin(aim);
  const ny = Math.cos(aim);
  return gun.barrels.map((side, i) => ({
    x: x + Math.cos(aim) * gun.muzzle + nx * side,
    y: y + Math.sin(aim) * gun.muzzle + ny * side,
    angle: aim + (i - (n - 1) / 2) * gun.spread,
  }));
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
  for (const t of TURRETS) {
    if (t.pivot[0] >= t.size[0] || t.pivot[1] >= t.size[1] || t.muzzle <= 0) throw new Error(`turret "${t.id}": bad pivot or muzzle`);
    if (t.barrels.length < 1 || t.barrels.length > 3) throw new Error(`turret "${t.id}": needs one to three barrels`);
    if ((t.barrels.length === 1) !== (t.spread === 0)) throw new Error(`turret "${t.id}": only a single barrel has no spread`);
  }
  // The turrets are a ladder by barrel count, and the starter is the single barrel.
  TURRETS.forEach((t, i) => {
    if (t.barrels.length !== i + 1) throw new Error(`turret "${t.id}": turret ${i + 1} must have ${i + 1} barrel(s)`);
  });
}
