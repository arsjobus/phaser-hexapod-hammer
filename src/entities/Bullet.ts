import type Phaser from 'phaser';
import { GY, W } from '../config';

export class Bullet {
  readonly sprite: Phaser.GameObjects.Image;
  readonly dmg: number;
  /** Enemies / bosses already damaged by this bullet (heavy rounds pierce, so they can pass several). */
  readonly hit = new Set<object>();
  dead = false;
  private readonly vx: number;
  private readonly vy: number;
  private life: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    readonly heavy: boolean,
    /** What this round does. A volley's damage is split between its barrels (Phase 9): a three-barrel gun fires 3 rounds of a third. */
    dmg: number,
  ) {
    const speed = heavy ? 420 : 280;
    this.sprite = scene.add.image(x, y, heavy ? 'bullet_b' : 'bullet_s').setRotation(angle).setDepth(8);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.dmg = dmg;
    this.life = heavy ? 0.8 : 1.0;
  }

  /** Light shots stop on the first hit, heavy rounds pierce. */
  get pierces(): boolean {
    return this.heavy;
  }

  /** `groundAt` is the terrain: rounds die when they hit the ground. */
  update(dt: number, groundAt: (x: number) => number = () => GY): void {
    this.sprite.x += this.vx * dt;
    this.sprite.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0 || this.sprite.y > groundAt(this.sprite.x) || this.sprite.x > W + 4) this.destroy();
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}
