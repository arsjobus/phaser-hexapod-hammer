/**
 * Leg-by-leg damage (Phase 9), no Phaser. The hexapod has six legs; a hit that gets past the shield and reaches the hull also
 * wounds the leg nearest to where it landed (now and then a random one, so the back legs are not safe). A leg takes up to
 * `LEG_MAX` wounds. Wounds do two things: every one of them slows the whole walk a little (scroll speed and nudge), and the
 * leg shows it with smoke and sparks. A barrage patches one wound when it ends, the worst leg first.
 */
import { LEG_COUNT, LEG_MAX, LEG_SLOW, LEG_SLOW_MIN } from '../config';

export interface LegWound {
  leg: number;
  /** Wounds on that leg after the hit (1..LEG_MAX). */
  level: number;
}

export class LegDamage {
  /** Wounds per leg, 0..LEG_MAX. Index 0 is the rear leg, 5 the front one (the one nearest the enemies). */
  readonly wounds: number[] = new Array<number>(LEG_COUNT).fill(0);

  /** Total wounds over all six legs. */
  get total(): number {
    return this.wounds.reduce((a, b) => a + b, 0);
  }

  /** How many legs are at the maximum. */
  get crippled(): number {
    return this.wounds.filter((w) => w >= LEG_MAX).length;
  }

  /** Walking speed multiplier: 1 with sound legs, falling by LEG_SLOW per wound down to LEG_SLOW_MIN. */
  get speedMul(): number {
    return Math.max(LEG_SLOW_MIN, 1 - LEG_SLOW * this.total);
  }

  /**
   * Wound a leg. `footX` are the screen x of the six feet, `x` is where the hit landed and `rnd` a 0..1 random source. The leg
   * nearest to `x` is wounded, in one hit in five a random one; a leg that is already at the maximum passes the wound on to the
   * next nearest. Returns null when every leg is already at the maximum.
   */
  hit(footX: readonly number[], x: number, rnd: () => number): LegWound | null {
    const order = footX.map((fx, i) => ({ i, d: Math.abs(fx - x) })).sort((a, b) => a.d - b.d).map((o) => o.i);
    if (rnd() < 0.2) order.unshift(Math.min(LEG_COUNT - 1, Math.floor(rnd() * LEG_COUNT)));
    const leg = order.find((i) => this.wounds[i] < LEG_MAX);
    if (leg === undefined) return null;
    this.wounds[leg]++;
    return { leg, level: this.wounds[leg] };
  }

  /** Patch one wound on the worst leg. Returns that leg, or null when nothing was wounded. */
  repairOne(): number | null {
    let worst = -1;
    for (let i = 0; i < LEG_COUNT; i++) if (this.wounds[i] > 0 && (worst < 0 || this.wounds[i] > this.wounds[worst])) worst = i;
    if (worst < 0) return null;
    this.wounds[worst]--;
    return worst;
  }

  reset(): void {
    this.wounds.fill(0);
  }
}
