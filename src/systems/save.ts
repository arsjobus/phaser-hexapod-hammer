/**
 * The save game (Phase 8). One JSON document under `SAVE_KEY` in localStorage, held in memory while the game runs and
 * written back (`flushSave`) at the moments that matter: a level ends, a barrage ends, an achievement lands, a pick is made,
 * and whenever the page is hidden or closed. Storage can be missing or full (private mode, sandboxed iframes), so every
 * access is wrapped: the game then simply plays on with the in-memory copy and nothing is persisted.
 *
 * Loading never trusts the stored text: it is parsed field by field on top of a fresh save, so a hand-edited, truncated or
 * older document can neither crash the game nor smuggle in a wrong type. A document that cannot be parsed at all is copied to
 * `SAVE_KEY + '_backup'` before it is replaced. Saves from before Phase 8 (two loose keys) are migrated on first load.
 */
import { BEST_KEY, SAVE_KEY, UNLOCK_KEY } from '../config';

export type Rank = 'S' | 'A' | 'B' | 'C';
const RANKS: readonly Rank[] = ['C', 'B', 'A', 'S'];

/** True when rank `a` is better than rank `b`. */
export const betterRank = (a: Rank, b: Rank): boolean => RANKS.indexOf(a) > RANKS.indexOf(b);

/** What the player did on one level (keyed by the level's id in the save). */
export interface LevelRecord {
  clears: number;
  /** Best rank ever earned there. */
  rank: Rank;
  /** Best kills and best hull % (each its own best). */
  kills: number;
  hull: number;
  rescued: number;
  /** Cleared at least once without the shield ever being knocked down / with everybody who was trapped freed. */
  unbroken: boolean;
  allSaved: boolean;
}

export interface Stats {
  kills: number;
  deaths: number;
  clears: number;
  rescued: number;
  minis: number;
  bosses: number;
  props: number;
  barrages: number;
  picks: number;
}
export type StatKey = keyof Stats;
const STAT_KEYS: readonly StatKey[] = ['kills', 'deaths', 'clears', 'rescued', 'minis', 'bosses', 'props', 'barrages', 'picks'];

/** Ids of the equipped turret, leg skin and barrage pattern (resolved against `data/gear.ts`, which falls back to the defaults). */
export interface Loadout {
  turret: string;
  skin: string;
  barrage: string;
}

/** An upgrade pick the player has earned and not spent yet: the level that earned it and the three perks on offer. */
export interface PendingPick {
  level: number;
  options: string[];
}

export interface SaveData {
  v: 1;
  /** How many levels may be started (1-based count). */
  unlocked: number;
  best: number;
  levels: Record<string, LevelRecord>;
  stats: Stats;
  /** Achievement id -> when it was earned (ms since the epoch). */
  achievements: Record<string, number>;
  loadout: Loadout;
  /** Perk id -> stacks owned. */
  perks: Record<string, number>;
  pending: PendingPick | null;
}

export const DEFAULT_LOADOUT: Loadout = { turret: 'hammer', skin: 'steel', barrage: 'stream' };

function fresh(): SaveData {
  return {
    v: 1,
    unlocked: 1,
    best: 0,
    levels: {},
    stats: { kills: 0, deaths: 0, clears: 0, rescued: 0, minis: 0, bosses: 0, props: 0, barrages: 0, picks: 0 },
    achievements: {},
    loadout: { ...DEFAULT_LOADOUT },
    perks: {},
    pending: null,
  };
}

// ---------- defensive parsing

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : d);
const str = (v: unknown, d: string): string => (typeof v === 'string' && v.length > 0 && v.length <= 40 ? v : d);

function parse(raw: unknown): SaveData {
  const s = fresh();
  if (!isObj(raw)) return s;
  s.unlocked = Math.max(1, whole(raw.unlocked, 1));
  s.best = whole(raw.best);
  if (isObj(raw.stats)) for (const k of STAT_KEYS) s.stats[k] = whole(raw.stats[k]);
  if (isObj(raw.levels)) {
    for (const [id, r] of Object.entries(raw.levels)) {
      if (!isObj(r)) continue;
      const rank = RANKS.find((x) => x === r.rank) ?? 'C';
      s.levels[id] = { clears: whole(r.clears), rank, kills: whole(r.kills), hull: Math.min(100, whole(r.hull)), rescued: whole(r.rescued), unbroken: r.unbroken === true, allSaved: r.allSaved === true };
    }
  }
  if (isObj(raw.achievements)) for (const [id, t] of Object.entries(raw.achievements)) if (typeof t === 'number' && Number.isFinite(t)) s.achievements[id] = t;
  if (isObj(raw.loadout)) {
    s.loadout = { turret: str(raw.loadout.turret, DEFAULT_LOADOUT.turret), skin: str(raw.loadout.skin, DEFAULT_LOADOUT.skin), barrage: str(raw.loadout.barrage, DEFAULT_LOADOUT.barrage) };
  }
  if (isObj(raw.perks)) for (const [id, n] of Object.entries(raw.perks)) if (whole(n) > 0) s.perks[id] = whole(n);
  const p = raw.pending;
  if (isObj(p) && Array.isArray(p.options)) {
    const options = p.options.filter((o): o is string => typeof o === 'string').slice(0, 3);
    if (options.length > 0) s.pending = { level: whole(p.level), options };
  }
  return s;
}

// ---------- storage

function readStorage(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw !== null) {
      try {
        return parse(JSON.parse(raw));
      } catch {
        // Unreadable text: keep a copy before it is overwritten, then start over (the legacy keys below may still help).
        try {
          localStorage.setItem(SAVE_KEY + '_backup', raw);
        } catch {
          /* nothing more to do */
        }
      }
    }
  } catch {
    /* storage unavailable */
  }
  return migrateLegacy();
}

/** Before Phase 8 the game kept two loose keys: the best score and the number of unlocked levels. */
function migrateLegacy(): SaveData {
  const s = fresh();
  try {
    s.unlocked = Math.max(1, whole(+(localStorage.getItem(UNLOCK_KEY) ?? 1), 1));
    s.best = whole(+(localStorage.getItem(BEST_KEY) ?? 0));
  } catch {
    /* storage unavailable */
  }
  return s;
}

let data: SaveData | null = null;
let dirty = false;

function hookPageEvents(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
  });
}

/** The live save (loaded on first use). Change it freely, then call `markDirty()` (and `flushSave()` at a safe moment). */
export function getSave(): SaveData {
  if (!data) {
    data = readStorage();
    hookPageEvents();
  }
  return data;
}

export function markDirty(): void {
  dirty = true;
}

/** Write the save out if anything changed. Storage failures are swallowed: the game goes on with the in-memory copy. */
export function flushSave(): void {
  if (!data || !dirty) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    dirty = false;
  } catch {
    /* storage unavailable or full: stay dirty and try again at the next flush */
  }
}

/** Erase everything (including the pre-Phase-8 keys, which would otherwise be migrated straight back in). */
export function resetSave(): void {
  data = fresh();
  try {
    localStorage.removeItem(BEST_KEY);
    localStorage.removeItem(UNLOCK_KEY);
    localStorage.removeItem(SAVE_KEY + '_backup');
  } catch {
    /* storage unavailable */
  }
  dirty = true;
  flushSave();
}
