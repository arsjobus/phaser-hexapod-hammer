import type { SpawnOrder } from './waves';
import type { Mode } from '../types';
import type { Slot } from '../data/waves';
import type { Stage } from '../data/curriculum';

/** Fodder is always one of these two cheap targets (crawlers on the ground, drones in the air). */
export type FodderType = 'crawler' | 'drone';

export interface FeedCtx {
  /** Music run-beat. */
  runBeat: number;
  mode: Mode;
  /** Beats until the next barrage drop (0 while it is playing). */
  beatsToDrop: number;
  /** Targets on the field right now: enemies alive or still on their way in (a boss counts for several). */
  live: number;
  /** How many targets the barrage should find: set per lesson stage. */
  stock: number;
  /** Fodder types the current lesson has already introduced. */
  fodder: readonly FodderType[];
}

/** Targets the barrage should find, by the stage of the lesson running: the learning curve keeps its shape. */
export const FEED_STOCK: Record<Stage, number> = { intro: 3, practice: 4, mastery: 5, gate: 3 };

/** Beats before the drop in which the feed tops the field up to `stock`: the whole orange latch segment. */
export const STOCK_WINDOW = 8;
/** An empty field is tolerated for this many beats before the advance gets a filler. */
export const EMPTY_GRACE = 2;
/** Minimum beats between fillers in the advance. */
export const FILLER_GAP = 4;
/** Fodder walks in faster than normal units so it is on screen in time. */
export const FODDER_SPEED = 1.8;
const HOLD = 22; // beats: fodder stands and waits, so the barrage (or the player) mows it down

const CROWD: readonly number[] = [3, 4, 5, 2, 6];
const AIR: readonly Slot[] = [
  { col: 4, row: 'mid' },
  { col: 6, row: 'low' },
  { col: 3, row: 'high' },
  { col: 5, row: 'mid' },
];

/**
 * Keeps the player supplied with something to shoot (Phase 7). The wave scripts alone can run dry: the player
 * clears a wave with the light cannon and then sits through empty space, and - worst - arrives at the barrage with
 * nothing left for the raid fire. The feed adds small groups of fodder on beat lines:
 *
 *  - ADVANCE   a field that has been empty for EMPTY_GRACE beats gets a filler (1-2 units), at most one per FILLER_GAP beats
 *  - LATCH     from STOCK_WINDOW beats before the drop the field is topped up to `stock`, every beat
 *  - BARRAGE   the field is kept at `stock` all the way through the raid fire
 *
 * Pure logic (no Phaser), so it can be simulated headlessly. Fodder only uses types the lesson already introduced.
 */
export class FeedDirector {
  private lastBeat = Number.NaN;
  private empty = 0;
  private nextFiller = 0;
  private n = 0;

  reset(): void {
    this.lastBeat = Number.NaN;
    this.empty = 0;
    this.nextFiller = 0;
    this.n = 0;
  }

  /** Call every frame; it only acts when a new beat starts. */
  update(c: FeedCtx): SpawnOrder[] {
    const beat = Math.floor(c.runBeat);
    if (beat === this.lastBeat) return [];
    this.lastBeat = beat;
    const need = Math.max(0, c.stock - c.live);
    if (c.mode === 'barrage') return this.make(c, Math.min(need, 2));
    if (c.beatsToDrop <= STOCK_WINDOW) return this.make(c, Math.min(need, 3));
    // Advance: only an EMPTY field (for a while) is topped up.
    this.empty = c.live < 1 ? this.empty + 1 : 0;
    if (this.empty >= EMPTY_GRACE && beat >= this.nextFiller) {
      this.nextFiller = beat + FILLER_GAP;
      return this.make(c, Math.min(2, Math.max(1, c.stock - 3)));
    }
    return [];
  }

  private make(c: FeedCtx, count: number): SpawnOrder[] {
    const out: SpawnOrder[] = [];
    const kinds: readonly FodderType[] = c.fodder.length > 0 ? c.fodder : ['crawler'];
    for (let i = 0; i < count; i++) {
      const type = kinds[this.n % kinds.length];
      const slot: Slot = type === 'crawler' ? { col: CROWD[this.n % CROWD.length] } : AIR[this.n % AIR.length];
      out.push({ type, slot, entry: 'right', hold: HOLD, index: this.n, speedMul: FODDER_SPEED });
      this.n++;
    }
    return out;
  }
}
