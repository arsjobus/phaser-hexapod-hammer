import type Phaser from 'phaser';
import { GY, W } from '../config';
import type { Enemy } from './Enemy';

export class Bullet {
  readonly sprite: Phaser.GameObjects.Image;
  readonly dmg: number;
  /** Enemies already damaged by this bullet (heavy rounds pierce, so they can pass several). */
  readonly hit = new Set<Enemy>();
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
  ) {
    const speed = heavy ? 420 : 280;
    this.sprite = scene.add.image(x, y, heavy ? 'bullet_b' : 'bullet_s').setRotation(angle).setDepth(8);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.dmg = heavy ? 3 : 1;
    this.life = heavy ? 0.8 : 1.0;
  }

  /** Light shots stop on the first hit, heavy rounds pierce. */
  get pierces(): boolean {
    return this.heavy;
  }

  update(dt: number): void {
    this.sprite.x += this.vx * dt;
    this.sprite.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0 || this.sprite.y > GY || this.sprite.x > W + 4) this.destroy();
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}
