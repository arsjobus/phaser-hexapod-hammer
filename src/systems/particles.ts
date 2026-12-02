import type Phaser from 'phaser';
import { GY } from '../config';
import type { Particle } from '../types';

/** Tiny gravity particles: dust puffs, sparks, shell casings. */
export class Particles {
  private list: Particle[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  add(p: Particle): void {
    this.list.push(p);
  }

  puff(x: number, y: number, n: number, col = 0xb89aa8, up = 40): void {
    for (let i = 0; i < n; i++) {
      const s = this.scene.add.rectangle(x, y, 2, 2, col).setDepth(9);
      this.add({ s, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * up, g: 90, life: 0.3 + Math.random() * 0.3 });
    }
  }

  /** Smoke and exhaust: drifts up (and back with `vx`), fades out. */
  smoke(x: number, y: number, vx = 0, col = 0x3a3040, life = 0.6): void {
    const s = this.scene.add.rectangle(x, y, 2, 2, col).setDepth(8.5);
    this.add({ s, vx: vx + (Math.random() - 0.5) * 8, vy: -(8 + Math.random() * 14), g: -6, life: life + Math.random() * 0.3, fade: true });
  }

  /** Bright sparks flung up and out (open plating, damage). */
  sparks(x: number, y: number, n: number, col = 0xffd25a, spread = 50): void {
    for (let i = 0; i < n; i++) {
      const s = this.scene.add.rectangle(x, y, 1, 1, col).setDepth(9);
      this.add({ s, vx: (Math.random() - 0.5) * spread, vy: -(20 + Math.random() * spread), g: 160, life: 0.25 + Math.random() * 0.25, fade: true });
    }
  }

  update(dt: number): void {
    for (const q of this.list) {
      q.vy += q.g * dt;
      q.s.x += q.vx * dt;
      q.s.y += q.vy * dt;
      q.life -= dt;
      if (q.s.y >= GY) {
        q.s.y = GY;
        q.vy = 0;
        q.vx *= 0.6;
      }
      if (q.fade) q.s.setAlpha(Math.min(1, q.life * 3));
      if (q.life <= 0) {
        q.s.destroy();
        q.dead = true;
      }
    }
    this.list = this.list.filter((q) => !q.dead);
  }
}
