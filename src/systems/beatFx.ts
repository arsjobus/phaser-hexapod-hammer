import Phaser from 'phaser';
import { GY, H, W } from '../config';
import type { Mode } from '../types';
import type { BeatState } from './beatClock';

const COLOR: Record<Mode, number> = { move: 0x4aa0ff, latch: 0xff9628, barrage: 0xff3846 };

/**
 * Beat-reactive visuals (Phase 5): a glow along the ground and a faint wash over the skyline that pulse on
 * every beat and hit hard on the accents (kicks) the beat map marks. Both are additive, so they never hide
 * anything. The ground glow rides the camera shake with the ground, so the feet never look detached.
 */
export class BeatFx {
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly sky: Phaser.GameObjects.Rectangle;
  private lastBeat = -1;

  constructor(scene: Phaser.Scene) {
    this.sky = scene.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setScrollFactor(0).setDepth(2.5).setBlendMode(Phaser.BlendModes.ADD);
    this.glow = scene.add.graphics().setDepth(3.2).setBlendMode(Phaser.BlendModes.ADD);
  }

  /** Call every frame. Returns true on the frame a new beat starts, with `accent` set when it is a kick. */
  update(b: BeatState, surface?: readonly { x: number; y: number }[]): { edge: boolean; accent: boolean } {
    const edge = b.beat !== this.lastBeat;
    this.lastBeat = b.beat;
    const strength = b.accent ? 1 : 0.35;
    const pulse = Math.exp(-b.beatFrac * 4.5) * strength;
    const col = b.warn ? COLOR.latch : COLOR[b.mode];
    // The ground glow follows the terrain line when there is one (Phase 7.6), else the flat ground.
    const line = surface ?? [{ x: -8, y: GY }, { x: W + 8, y: GY }];
    this.glow.clear().lineStyle(3, col, Math.min(1, 0.15 + pulse * 0.85)).beginPath().moveTo(line[0].x, line[0].y);
    for (const p of line) this.glow.lineTo(p.x, p.y);
    this.glow.strokePath();
    this.sky.setFillStyle(col, pulse * 0.09);
    return { edge, accent: b.accent };
  }
}
