import type Phaser from 'phaser';
import { GY } from '../config';

/** A slow aimed bolt from a gunner. One hit point: any player round shoots it down. */
export class EnemyShot {
  readonly sprite: Phaser.GameObjects.Image;
  dead = false;
  private readonly vx: number;
  private readonly vy: number;
  private life = 5;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    speed: number,
    readonly dmg: number,
    tint?: number,
  ) {
    this.sprite = scene.add.image(x, y, 'bolt').setDepth(8);
    if (tint !== undefined) this.sprite.setTint(tint);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  update(dt: number, groundAt: (x: number) => number = () => GY): void {
    this.sprite.x += this.vx * dt;
    this.sprite.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0 || this.sprite.x < -8 || this.sprite.y > groundAt(this.sprite.x)) this.destroy();
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}
