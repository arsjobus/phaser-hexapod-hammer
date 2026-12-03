/**
 * The map's set pieces (Phase 7.6): which buildings, props, rubble and rescue pockets stand where along a level. Like the
 * terrain it is generated lazily from a seed in WORLD coordinates and has no Phaser in it. `take(upTo)` hands out the
 * pieces whose world x is below `upTo` (a little beyond the right screen edge) exactly once, in order.
 */
import type { PropKind } from '../data/props';
import { rng, type Terrain } from './terrain';

export interface WorldProfile {
  /** Average gap between background buildings in px (0 = none). */
  ruinGap: number;
  /** Average gap between battlefield props (crates, barrels, pylons, wrecks) in px (0 = none). */
  propGap: number;
  /** Average gap between rubble heaps lying on the ground (0 = none). */
  rubbleGap: number;
  /** Average gap between rescue pockets (0 = none). */
  pocketGap: number;
  /** Survivors per pocket, min and max. */
  folk: readonly [min: number, max: number];
  /** Hit points of the slab on top of them. */
  slabHp: number;
  /** Share of the tall buildings that come down by themselves as the hexapod walks by (the spectacle). */
  topple: number;
  /** The battlefield props this level uses. */
  props: readonly Exclude<PropKind, 'slab' | 'ruinA' | 'ruinB' | 'ruinC'>[];
}

export type Spawn =
  | { type: 'prop'; kind: PropKind; wx: number; topple: boolean }
  | { type: 'rubble'; wx: number; frame: number }
  | { type: 'pocket'; wx: number; folk: number; ruin: PropKind; slabHp: number };

const RUINS: readonly PropKind[] = ['ruinA', 'ruinB', 'ruinC'];
const POCKET_CLEAR = 56; // px each side of a pocket kept free of other pieces

interface Stream {
  gap: number;
  next: number;
  r: () => number;
}

export class WorldPlan {
  private readonly pockets: Stream;
  private readonly ruins: Stream;
  private readonly props: Stream;
  private readonly rubble: Stream;
  private readonly blocked: [number, number][] = [];

  constructor(
    private readonly p: WorldProfile,
    private readonly terrain: Terrain,
    seed: number,
  ) {
    const stream = (gap: number, first: number, k: number): Stream => {
      const r = rng(seed * 7919 + k * 104729);
      return { gap, next: gap > 0 ? first + r() * gap * 0.4 : Infinity, r };
    };
    this.pockets = stream(p.pocketGap, 640, 1);
    this.ruins = stream(p.ruinGap, 300, 2);
    this.props = stream(p.propGap, 420, 3);
    this.rubble = stream(p.rubbleGap, 160, 4);
  }

  private advance(s: Stream): void {
    s.next += s.gap * (0.6 + s.r() * 0.8);
  }

  private free(wx: number): boolean {
    return !this.blocked.some(([lo, hi]) => wx > lo && wx < hi);
  }

  /** Every piece with a world x below `upTo` that has not been handed out yet. */
  take(upTo: number): Spawn[] {
    const out: Spawn[] = [];
    while (this.pockets.next < upTo) {
      const s = this.pockets;
      const wx = this.terrain.flatSpot(s.next, 60);
      const folk = this.p.folk[0] + Math.floor(s.r() * (this.p.folk[1] - this.p.folk[0] + 1));
      out.push({ type: 'pocket', wx, folk, ruin: RUINS[Math.floor(s.r() * RUINS.length)], slabHp: this.p.slabHp });
      this.blocked.push([wx - POCKET_CLEAR, wx + POCKET_CLEAR]);
      if (this.blocked.length > 6) this.blocked.shift();
      this.advance(s);
    }
    while (this.ruins.next < upTo) {
      const s = this.ruins;
      const kind = RUINS[Math.floor(s.r() * RUINS.length)];
      const wx = Math.round(s.next);
      if (this.free(wx)) out.push({ type: 'prop', kind, wx, topple: kind === 'ruinB' || s.r() < 0.4 ? s.r() < this.p.topple : false });
      this.advance(s);
    }
    while (this.props.next < upTo) {
      const s = this.props;
      const kinds = this.p.props;
      const wx = Math.round(s.next);
      if (kinds.length > 0 && this.free(wx)) out.push({ type: 'prop', kind: kinds[Math.floor(s.r() * kinds.length)], wx, topple: false });
      this.advance(s);
    }
    while (this.rubble.next < upTo) {
      const s = this.rubble;
      const wx = Math.round(s.next);
      if (this.free(wx)) out.push({ type: 'rubble', wx, frame: Math.floor(s.r() * 4) });
      this.advance(s);
    }
    return out.sort((a, b) => a.wx - b.wx);
  }
}

export function validateWorld(p: WorldProfile, where: string): void {
  for (const [name, v] of [['ruinGap', p.ruinGap], ['propGap', p.propGap], ['rubbleGap', p.rubbleGap], ['pocketGap', p.pocketGap]] as const) {
    if (v !== 0 && v < 80) throw new Error(`${where}: world ${name} must be 0 (none) or at least 80 px`);
  }
  if (p.folk[0] < 1 || p.folk[1] < p.folk[0] || p.folk[1] > 4) throw new Error(`${where}: survivors per pocket must be 1-4 (min <= max)`);
  if (p.slabHp < 1) throw new Error(`${where}: slabHp must be at least 1`);
  if (p.topple < 0 || p.topple > 1) throw new Error(`${where}: topple must be 0-1`);
}
