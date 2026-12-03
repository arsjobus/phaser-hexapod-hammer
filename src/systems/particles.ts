import type Phaser from 'phaser';
import { GY } from '../config';
import type { Particle } from '../types';

/** Tiny gravity particles: dust puffs, sparks, shell casings. */
export class Particles {
  private list: Particle[] = [];
  /** The terrain: screen y of the ground at a screen x (flat by default). */
  groundAt: (x: number) => number = () => GY;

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

  /** Chunks of rubble or metal thrown out of something that broke: they tumble and bounce along the ground. */
  debris(x: number, y: number, n: number, cols: readonly number[], speed = 70, up = 90): void {
    for (let i = 0; i < n; i++) {
      const sz = Math.random() < 0.3 ? 3 : 2;
      const s = this.scene.add.rectangle(x, y, sz, sz, cols[Math.floor(Math.random() * cols.length)]).setDepth(9);
      this.add({ s, vx: (Math.random() - 0.5) * speed * 2, vy: -(20 + Math.random() * up), g: 260, life: 0.7 + Math.random() * 0.9, fade: true });
    }
  }

  update(dt: number): void {
    for (const q of this.list) {
      q.vy += q.g * dt;
      q.s.x += q.vx * dt;
      q.s.y += q.vy * dt;
      q.life -= dt;
      const gy = this.groundAt(q.s.x);
      if (q.s.y >= gy) {
        q.s.y = gy;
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
