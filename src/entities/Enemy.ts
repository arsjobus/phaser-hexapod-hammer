import type Phaser from 'phaser';
import { GY, W } from '../config';
import { ENEMIES, type EnemyDef, type EnemyType } from '../data/enemies';
import { slotX, slotY } from '../data/waves';
import type { SpawnOrder } from '../systems/waves';
import { settle } from '../systems/damage';
import { EnemyBrain, type BrainCtx, type BrainEvents } from './enemyBrain';
import type { Contact, Hexapod } from './Hexapod';

/**
 * An enemy in the scrolling world: a sprite driven by an EnemyBrain. Data (stats, behaviour kind) comes from
 * `data/enemies.ts`; where it goes comes from the wave that spawned it.
 */
export class Enemy {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly def: EnemyDef;
  readonly brain: EnemyBrain;
  hp: number;
  dead = false;
  private flash = 0;
  private backwards = false;

  private constructor(
    scene: Phaser.Scene,
    readonly type: EnemyType,
    order: SpawnOrder,
  ) {
    const d = ENEMIES[type];
    this.def = d;
    this.hp = d.hp;
    const sx = slotX(order.slot);
    const sy = d.ground ? GY : slotY(order.slot);
    // Enemies always come in from just beyond the right edge (flyers may drop in from above it).
    const startX = W + 14 + d.frame[0] / 2 + Math.random() * 10;
    const startY = d.ground ? GY : order.entry === 'above' ? -14 : sy;
    this.brain = new EnemyBrain(d, sx, sy, startX, startY, order.hold ?? d.hold, order.index, order.speedMul ?? 1);
    // Sheet art faces right; enemies always face the hexapod (left).
    this.sprite = scene.add
      .sprite(startX, startY, d.key)
      .setOrigin(0.5, d.ground ? 1 : 0.5)
      .setDepth(5)
      .setFlipX(true)
      .play(d.key);
  }

  static create(scene: Phaser.Scene, order: SpawnOrder): Enemy {
    return new Enemy(scene, order.type, order);
  }

  get x(): number {
    return this.brain.x;
  }

  get y(): number {
    return this.brain.y;
  }

  /** Vertical centre of the hit box. */
  get cy(): number {
    return this.def.ground ? this.brain.y - this.def.box.h / 2 : this.brain.y;
  }

  update(c: BrainCtx): BrainEvents {
    const ev = this.brain.update(c);
    const s = this.sprite;
    if (c.snap) s.setPosition(Math.round(this.brain.x), Math.round(this.brain.y));
    else s.setPosition(this.brain.x, this.brain.y);

    // Walkers: the leg animation follows the speed relative to the GROUND - it runs backwards while the
    // unit backpedals against the scroll and stops when the world is planted.
    if (this.def.ground) {
      const gs = this.brain.groundSpeed(c.scroll);
      if (Math.abs(gs) < 4) {
        if (!s.anims.isPaused) s.anims.pause();
      } else {
        if (s.anims.isPaused) s.anims.resume();
        s.anims.timeScale = Math.min(2.2, Math.max(0.4, Math.abs(gs) / this.def.speed));
        const back = gs < 0;
        if (back !== this.backwards) {
          this.backwards = back;
          s.anims.reverse();
        }
      }
    }

    // Hit flash beats the telegraph blink.
    this.flash = Math.max(0, this.flash - c.dt);
    if (this.flash > 0) s.setTintFill(0xffffff);
    else if (this.brain.telegraph && Math.floor(c.time / 90) % 2 === 0) s.setTintFill(0xff5040);
    else s.clearTint();
    return ev;
  }

  /** Is a bullet at (px, py) inside this enemy's hit box? */
  contains(px: number, py: number): boolean {
    return Math.abs(px - this.brain.x) < this.def.box.w / 2 && Math.abs(py - this.cy) < this.def.box.h / 2;
  }

  /** Has this enemy touched the hexapod's shield (or hull, once the shield is down)? Only rammers can. */
  rams(hx: Hexapod): Contact | null {
    return this.def.ram > 0 ? hx.contact(this.brain.x, this.cy, this.def.box.w / 2, this.def.box.h / 2) : null;
  }

  hurt(dmg: number): void {
    this.hp = settle(this.hp - dmg);
    this.flash = 0.05;
  }

  /** Where its bolts leave the barrel. */
  muzzle(): { x: number; y: number } {
    return { x: this.brain.x - this.def.box.w / 2, y: this.brain.y - this.def.frame[1] * 0.6 };
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}
