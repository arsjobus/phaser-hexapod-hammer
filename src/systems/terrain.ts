/**
 * Terrain (Phase 7.6). The ground is a polyline of straight segments in WORLD coordinates (the same coordinate the
 * ScrollSystem counts: a thing at world x `wx` is on screen at `wx - scroll.distance`). Segments are flat, ramps, steps
 * and jagged rubble mounds, so the ground is angular - never curvy. Heights are offsets in px from the flat baseline `GY`
 * (negative = higher up the screen). Everything is generated lazily from a seed, so a level always has the same map and
 * the map has no end. No Phaser in here: it is plain numbers, so it can be tested headlessly.
 */

export interface TerrainProfile {
  /** Seed of this level's map. */
  seed: number;
  /** Highest the ground may rise above the baseline, px (<= TERRAIN_MAX_RISE). */
  rise: number;
  /** Deepest it may sink below the baseline, px (<= TERRAIN_MAX_DIP). */
  dip: number;
  /** Steepest ramp, as rise over run (0.25 = 14 degrees, 0.5 = 27 degrees). */
  slope: number;
  /** Segment length range in px. */
  seg: readonly [min: number, max: number];
  /** Chance of a flat segment. */
  flat: number;
  /** Chance of a step (a short steep ledge up or down). */
  step: number;
  /** Tallest step in px. */
  stepMax: number;
  /** Chance of a jagged rubble mound. */
  mound: number;
  /** The first stretch of the level is flat, px (the player's first seconds). */
  lead: number;
}

/** Mulberry32: tiny seeded PRNG (the same seed always gives the same map). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Vertex {
  x: number;
  y: number;
}

/** A level's ground. `offsetAt` is the height in px relative to the baseline; `vertices` is what the renderer draws. */
export class Terrain {
  private readonly pts: Vertex[] = [{ x: -400, y: 0 }, { x: 0, y: 0 }];
  private readonly next: () => number;

  constructor(readonly profile: TerrainProfile) {
    this.next = rng(profile.seed);
  }

  private lerp(a: number, b: number): number {
    return a + (b - a) * this.next();
  }

  /** Add one feature (a flat run, a ramp, a step or a mound) to the end of the polyline. */
  private extend(): void {
    const p = this.profile;
    const last = this.pts[this.pts.length - 1];
    const push = (dx: number, y: number): void => {
      const prev = this.pts[this.pts.length - 1];
      this.pts.push({ x: prev.x + Math.max(1, Math.round(dx)), y: Math.round(Math.max(-p.rise, Math.min(p.dip, y))) });
    };
    const len = this.lerp(p.seg[0], p.seg[1]);
    // Which way is "away from the limit": ramps head back toward the middle when the ground is near its bounds.
    const span = p.rise + p.dip || 1;
    const upChance = 0.5 + (last.y - (p.dip - p.rise) / 2) / (2 * span) + (last.y > 0 ? 0.15 : 0);
    const dir = this.next() < Math.max(0.1, Math.min(0.9, upChance)) ? -1 : 1; // -1 = up
    const roll = this.next();
    if (last.x < p.lead || roll < p.flat || span < 2) {
      push(len, last.y);
    } else if (roll < p.flat + p.step) {
      // A ledge: short and steep, then a flat top to catch the breath.
      const h = Math.round(this.lerp(5, Math.max(6, p.stepMax)));
      push(this.lerp(3, 6), last.y + dir * h);
      push(this.lerp(18, 34), this.pts[this.pts.length - 1].y);
    } else if (roll < p.flat + p.step + p.mound) {
      // Rubble: a jagged three-point bump that falls back to where it started.
      const h = this.lerp(4, Math.max(5, Math.min(11, p.rise * 0.45 + 3)));
      const y0 = last.y;
      push(this.lerp(5, 9), y0 - h * 0.55);
      push(this.lerp(3, 7), y0 - h);
      push(this.lerp(6, 11), y0 - h * 0.25);
      push(this.lerp(5, 10), y0);
    } else {
      const s = p.slope * this.lerp(0.45, 1);
      let dy = dir * s * len;
      const target = Math.max(-p.rise, Math.min(p.dip, last.y + dy));
      dy = target - last.y;
      // A ramp the bounds cut short keeps its slope (it gets shorter instead of flatter).
      const run = Math.abs(dy) < 1 ? len : Math.max(8, Math.abs(dy) / s);
      push(run, last.y + dy);
    }
  }

  private ensure(to: number): void {
    let guard = 0;
    while (this.pts[this.pts.length - 1].x < to && guard++ < 4000) this.extend();
  }

  /** Index of the vertex at or before `wx` (the polyline is sorted by x). */
  private segment(wx: number): number {
    let lo = 0;
    let hi = this.pts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.pts[mid].x <= wx) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** Ground height at a world x, in px relative to the baseline (negative = higher). */
  offsetAt(wx: number): number {
    if (wx <= 0) return 0;
    this.ensure(wx + 8);
    const i = this.segment(wx);
    const a = this.pts[i];
    const b = this.pts[i + 1];
    const t = (wx - a.x) / (b.x - a.x);
    return a.y + (b.y - a.y) * t;
  }

  /** Slope angle in radians over a window around `wx` (negative = climbing to the right). */
  angleAt(wx: number, half = 8): number {
    return Math.atan2(this.offsetAt(wx + half) - this.offsetAt(wx - half), half * 2);
  }

  /** The polyline's vertices from `from` to `to` (world x), including interpolated end points. */
  vertices(from: number, to: number): Vertex[] {
    this.ensure(to + 8);
    const out: Vertex[] = [{ x: from, y: this.offsetAt(from) }];
    for (let i = this.segment(from) + 1; i < this.pts.length && this.pts[i].x < to; i++) {
      if (this.pts[i].x > from) out.push(this.pts[i]);
    }
    out.push({ x: to, y: this.offsetAt(to) });
    return out;
  }

  /**
   * The centre of the flat stretch nearest to `wx` that is at least `width` px long (within `reach` px), or `wx` itself
   * when the ground is rugged all around. Rescue pockets and buildings like to stand on level ground.
   */
  flatSpot(wx: number, width: number, reach = 140): number {
    this.ensure(wx + reach + 8);
    let best = wx;
    let bestD = Infinity;
    for (let i = Math.max(0, this.segment(Math.max(0, wx - reach))); i + 1 < this.pts.length && this.pts[i].x < wx + reach; i++) {
      const a = this.pts[i];
      const b = this.pts[i + 1];
      if (a.y !== b.y || b.x - a.x < width) continue;
      const lo = Math.max(a.x + width / 2, wx - reach);
      const hi = Math.min(b.x - width / 2, wx + reach);
      if (lo > hi) continue;
      const c = Math.max(lo, Math.min(hi, wx));
      if (Math.abs(c - wx) < bestD) {
        bestD = Math.abs(c - wx);
        best = c;
      }
    }
    return Math.round(best);
  }

  /** The lowest ground (largest y offset) over a span: a building stands on this so nothing under it floats. */
  lowestOver(wx: number, width: number): number {
    let low = this.offsetAt(wx - width / 2);
    for (let i = 1; i <= 4; i++) low = Math.max(low, this.offsetAt(wx - width / 2 + (width * i) / 4));
    return low;
  }
}

export function validateTerrain(p: TerrainProfile, where: string, maxRise: number, maxDip: number): void {
  if (!Number.isInteger(p.seed)) throw new Error(`${where}: terrain seed must be an integer`);
  if (p.rise < 0 || p.rise > maxRise) throw new Error(`${where}: terrain rise must be 0-${maxRise}`);
  if (p.dip < 0 || p.dip > maxDip) throw new Error(`${where}: terrain dip must be 0-${maxDip}`);
  if (p.slope < 0 || p.slope > 0.6) throw new Error(`${where}: terrain slope must be 0-0.6`);
  if (p.seg[0] < 12 || p.seg[1] < p.seg[0]) throw new Error(`${where}: terrain segments must be at least 12 px and min <= max`);
  if (p.flat + p.step + p.mound > 0.95) throw new Error(`${where}: terrain needs room for ramps (flat + step + mound <= 0.95)`);
  if (p.stepMax > 14) throw new Error(`${where}: terrain steps are at most 14 px`);
}
