import type Phaser from 'phaser';
import { SCROLL_SPEED } from '../config';

interface Layer {
  tile: Phaser.GameObjects.TileSprite;
  factor: number;
}

/**
 * Single source of truth for world movement. The hexapod never moves through the
 * world; instead the world scrolls past it at `speed`. Backgrounds, the ground and
 * enemies all read this one value, so they can never drift apart.
 */
export class ScrollSystem {
  /** Current scroll speed in px/s (eases to 0 while the hexapod is planted). */
  speed = 0;
  /** Total world distance scrolled in px. */
  distance = 0;
  /** Pixel-perfect mode: tile offsets are whole pixels. */
  snap = true;
  private readonly layers: Layer[] = [];

  /** Register a tiling layer; `factor` is its parallax multiplier (1 = ground speed). */
  addLayer(tile: Phaser.GameObjects.TileSprite, factor: number): this {
    this.layers.push({ tile, factor });
    return this;
  }

  /** `scale` (0..1) slows the advance, used by the telegraphed ramp before the latch. */
  update(dt: number, planted: boolean, scale = 1): void {
    const target = planted ? 0 : SCROLL_SPEED * scale;
    this.speed += (target - this.speed) * Math.min(1, dt * (planted ? 14 : 8));
    this.distance += this.speed * dt;
    // Integer tile offsets keep the pixel art crisp (pixel-perfect mode); off, the layers slide in sub-pixels.
    for (const l of this.layers) l.tile.tilePositionX = this.snap ? Math.round(this.distance * l.factor) : this.distance * l.factor;
  }
}
