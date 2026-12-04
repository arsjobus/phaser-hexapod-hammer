/**
 * Gun heat (Phase 9), no Phaser. The light cannon adds heat with every round; the gun cools all the time, faster while the
 * hexapod brakes or stands planted, slower while it pushes forward. At the maximum it locks until it has cooled to
 * `HEAT_RESUME`. The raid-fire barrage never adds heat and is never locked, so it always lands on the beat of the music.
 * All numbers are in config.ts; the reasoning for them is there too.
 */
import { HEAT_COOL, HEAT_MAX, HEAT_PER_BARREL, HEAT_PLANTED_VENT, HEAT_RESUME } from '../config';

export class GunHeat {
  value = 0;
  locked = false;

  /** 0..1 for the HUD and the glow of the barrels. */
  get frac(): number {
    return this.value / HEAT_MAX;
  }

  /** Add the heat of one volley (`barrels` rounds). Returns true when it tipped the gun over the limit. */
  add(barrels: number): boolean {
    this.value = Math.min(HEAT_MAX, this.value + HEAT_PER_BARREL * barrels);
    if (!this.locked && this.value >= HEAT_MAX) {
      this.locked = true;
      return true;
    }
    return false;
  }

  /**
   * Cool for `dt` seconds. `lever` is the pace lever (0 = fully braked, 0.5 = anchor, 1 = fully pushed), `planted` is true while
   * the legs are planted, `coolMul` is the perk multiplier. Returns true on the frame the gun cools enough to fire again.
   */
  update(dt: number, lever: number, planted: boolean, coolMul = 1): boolean {
    const rate = HEAT_COOL * coolMul * (1.5 - Math.min(1, Math.max(0, lever))) * (planted ? HEAT_PLANTED_VENT : 1);
    this.value = Math.max(0, this.value - rate * dt);
    const recovered = this.locked && this.value <= HEAT_RESUME;
    if (recovered) this.locked = false;
    return recovered;
  }

  reset(): void {
    this.value = 0;
    this.locked = false;
  }
}
