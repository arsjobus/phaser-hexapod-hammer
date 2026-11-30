import type Phaser from 'phaser';
import { ANCHOR_X, GY } from '../config';

export type EnemyType = 'drone' | 'crawler';

/**
 * Enemies live in the scrolling world: they slide left at the scroll speed
 * (like the ground) plus their own walking/flying speed toward the hexapod.
 */
export class Enemy {
  readonly sprite: Phaser.GameObjects.Sprite;
  hp: number;
  dead = false;
  private base: number; // drone hover baseline y
  private readonly phase = Math.random() * 6; // drone bob phase

  private constructor(
    scene: Phaser.Scene,
    readonly type: EnemyType,
    x: number,
    y: number,
    hp: number,
    private readonly speed: number,
  ) {
    this.hp = hp;
    this.base = y;
    // Sheet art faces right; enemies always walk left toward the player.
    this.sprite = scene.add.sprite(x, y, type).setDepth(5).setFlipX(true).play(type);
  }

  /** Random enemy at screen x (callers pass an x just beyond the right edge). */
  static spawn(scene: Phaser.Scene, x: number): Enemy {
    if (Math.random() < 0.45) return new Enemy(scene, 'drone', x, 50 + Math.random() * 70, 3, 38 + Math.random() * 16);
    return new Enemy(scene, 'crawler', x, GY - 6, 4, 26 + Math.random() * 12);
  }

  get x(): number {
    return this.sprite.x;
  }

  update(dt: number, time: number, scrollSpeed: number, targetY: number): void {
    const s = this.sprite;
    s.x -= (scrollSpeed + this.speed) * dt;
    if (this.type === 'drone') {
      if (s.x < ANCHOR_X + 130) this.base += (targetY - 14 - this.base) * 0.5 * dt; // lock onto the hexapod's height
      s.y = this.base + Math.sin(time / 330 + this.phase) * 7;
    }
  }

  /** Is a bullet at (px, py) inside this enemy's hit box? */
  contains(px: number, py: number): boolean {
    return Math.abs(px - this.sprite.x) < 10 && Math.abs(py - this.sprite.y) < 9;
  }

  /** Is this enemy ramming a hexapod standing at (hx, hy)? */
  rams(hx: number, hy: number): boolean {
    return Math.abs(hx - this.sprite.x) < 18 && Math.abs(this.sprite.y - (hy - 10)) < 16;
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}
