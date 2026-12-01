/**
 * Wave definitions (Phase 4). Everything here is data: formation slots, entry points and who spawns on which
 * beat. Which wave starts on which bar of the cycle is decided per lesson in `curriculum.ts` (Phase 5). Nothing
 * is measured in seconds - the WaveDirector runs off the music's beat clock.
 *
 * Cycle layout (12 bars): bars 0-1 BARRAGE | bars 2-9 ADVANCE | bars 10-11 LATCH.
 */
import { GY, W } from '../config';
import type { EnemyType } from './enemies';

export type Row = 'ground' | 'low' | 'mid' | 'high';

/** A formation slot on the screen: column 0 is nearest the hexapod. */
export interface Slot {
  col: number;
  row?: Row;
}

export const SLOT_X0 = 150; // screen x of column 0
export const SLOT_DX = 26; // distance between columns
export const ROW_Y: Record<Row, number> = { ground: GY, low: GY - 26, mid: GY - 52, high: GY - 80 };

export const slotX = (s: Slot): number => SLOT_X0 + s.col * SLOT_DX;
export const slotY = (s: Slot): number => ROW_Y[s.row ?? 'ground'];

/** Where a member comes from: just beyond the right edge (default) or dropping in from above the right edge. */
export type Entry = 'right' | 'above';

export interface Member {
  type: EnemyType;
  /** Beats after the wave's bar line on which it spawns (fractions allowed). */
  beat: number;
  slot: Slot;
  entry?: Entry;
  /** Hold time in beats once in its slot (default: the type's own `hold`). */
  hold?: number;
}

export interface WaveDef {
  members: readonly Member[];
}

export interface ScriptEntry {
  /** Bar of the 12-bar cycle (0-11) on which the wave starts. */
  bar: number;
  wave: string;
}

const g = (col: number): Slot => ({ col });
const a = (col: number, row: Row): Slot => ({ col, row });

export const WAVES: Record<string, WaveDef> = {
  // ---- single-enemy waves: the introductions (one new thing at a time)
  crawlerSingle: { members: [{ type: 'crawler', beat: 0, slot: g(4) }] },
  crawlerPair: {
    members: [
      { type: 'crawler', beat: 0, slot: g(4) },
      { type: 'crawler', beat: 2, slot: g(3) },
    ],
  },
  droneSingle: { members: [{ type: 'drone', beat: 0, slot: a(4, 'mid') }] },
  gunnerSingle: { members: [{ type: 'gunner', beat: 0, slot: g(5) }] },
  swooperPair: {
    members: [
      { type: 'swooper', beat: 0, slot: a(5, 'high'), entry: 'above', hold: 6 },
      { type: 'swooper', beat: 2, slot: a(3, 'high'), entry: 'above', hold: 4 },
    ],
  },
  heavySolo: { members: [{ type: 'heavy', beat: 0, slot: g(5), hold: 8 }] },
  // three crawlers that line up for the barrage (introduction: crawlers only)
  firingLineTiny: {
    members: [
      { type: 'crawler', beat: 0, slot: g(4), hold: 22 },
      { type: 'crawler', beat: 0.5, slot: g(3), hold: 22 },
      { type: 'crawler', beat: 1, slot: g(2), hold: 22 },
    ],
  },

  // ---- the original Phase 4 waves
  // three crawlers peel in one after another and rush the hull
  crawlerTrickle: {
    members: [
      { type: 'crawler', beat: 0, slot: g(5) },
      { type: 'crawler', beat: 1.5, slot: g(4) },
      { type: 'crawler', beat: 3, slot: g(3) },
    ],
  },
  // a tight pack of five on the downbeat
  crawlerRush: {
    members: [0, 1, 2, 3, 4].map((i) => ({ type: 'crawler' as const, beat: i * 0.5, slot: g(6 - i), hold: 2 })),
  },
  // two hovering drones, one low and one high
  dronePair: {
    members: [
      { type: 'drone', beat: 0, slot: a(5, 'mid') },
      { type: 'drone', beat: 2, slot: a(4, 'high') },
    ],
  },
  // swoopers drop in from above and dive together on the next bar line
  swooperFlight: {
    members: [
      { type: 'swooper', beat: 0, slot: a(6, 'high'), entry: 'above', hold: 6 },
      { type: 'swooper', beat: 1, slot: a(4, 'high'), entry: 'above', hold: 5 },
      { type: 'swooper', beat: 2, slot: a(2, 'high'), entry: 'above', hold: 4 },
    ],
  },
  // two gunners that set up at the back and keep firing
  gunnerPost: {
    members: [
      { type: 'gunner', beat: 0, slot: g(6) },
      { type: 'gunner', beat: 2, slot: g(4) },
    ],
  },
  // small formation held through the latch for the barrage (the first run only)
  firingLineSmall: {
    members: [
      { type: 'crawler', beat: 0, slot: g(4), hold: 22 },
      { type: 'crawler', beat: 0.5, slot: g(3), hold: 22 },
      { type: 'crawler', beat: 1, slot: g(2), hold: 22 },
      { type: 'drone', beat: 1.5, slot: a(4, 'low'), hold: 22 },
    ],
  },
  // full firing line: they arrive during bar 8-9, wait through the latch and are mown down by the barrage
  firingLine: {
    members: [
      { type: 'crawler', beat: 0, slot: g(6), hold: 22 },
      { type: 'crawler', beat: 0.5, slot: g(5), hold: 22 },
      { type: 'crawler', beat: 1, slot: g(4), hold: 22 },
      { type: 'crawler', beat: 1.5, slot: g(3), hold: 22 },
      { type: 'crawler', beat: 2, slot: g(2), hold: 22 },
      { type: 'drone', beat: 2.5, slot: a(5, 'low'), hold: 22 },
      { type: 'drone', beat: 3, slot: a(3, 'mid'), hold: 22 },
      { type: 'swooper', beat: 3.5, slot: a(4, 'high'), entry: 'above', hold: 22 },
    ],
  },
  // two armored heavies, staggered (level bosses)
  heavyPair: {
    members: [
      { type: 'heavy', beat: 0, slot: g(6), hold: 8 },
      { type: 'heavy', beat: 4, slot: g(4), hold: 8 },
    ],
  },
  // a heavy with two escorts
  heavyGuard: {
    members: [
      { type: 'heavy', beat: 0, slot: g(5), hold: 8 },
      { type: 'crawler', beat: 2, slot: g(3), hold: 6 },
      { type: 'crawler', beat: 3, slot: g(2), hold: 6 },
    ],
  },
};

/** Sanity: every slot must fit on screen. Throws at start-up if not (the lesson scripts are checked in `curriculum.ts`). */
export function validateWaves(): void {
  for (const [id, w] of Object.entries(WAVES)) {
    for (const m of w.members) if (slotX(m.slot) > W - 8) throw new Error(`wave "${id}": slot col ${m.slot.col} is off screen`);
  }
}
