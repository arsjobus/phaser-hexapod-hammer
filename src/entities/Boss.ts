import Phaser from 'phaser';
import { RIGS, type BossDef, type RigDef } from '../data/bosses';
import { BossBrain, type BossCtx, type BossEvents } from './bossBrain';
import type { Contact, Hexapod } from './Hexapod';

export interface BossOpts {
  /** Display name (levels.ts titles a shared mini-boss per level). */
  title: string;
  /** Mini-boss: smaller, leaves when its barrage is over. */
  mini: boolean;
  /** Level multiplier on hp. */
  hpMul: number;
  /** Palette swap, overriding the definition's tint. */
  tint?: number;
}

/**
 * A boss in the scrolling world: a sprite driven by a BossBrain. Armored while the hexapod walks, open while it
 * is latched or barraging (`exposed`); an exposed boss pulses a glow over its core.
 */
export class Boss {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly glow: Phaser.GameObjects.Rectangle;
  readonly rig: RigDef;
  readonly brain: BossBrain;
  readonly maxHp: number;
  hp: number;
  exposed = false;
  /** The boss is blowing up: it cannot be hit or shoot any more. */
  dying = false;
  dead = false;
  /** Set once the lunge in progress has hurt the hexapod (one hit per lunge). */
  struck = false;
  /** True from the frame its health drops under half until the scene has seen it. */
  enragedNow = false;
  enraged = false;
  private flash = 0;
  private readonly tint: number;

  private constructor(
    scene: Phaser.Scene,
    readonly def: BossDef,
    readonly opts: BossOpts,
    startBeat: number,
  ) {
    const r = RIGS[def.rig];
    this.rig = r;
    this.maxHp = Math.max(1, Math.round(def.hp * opts.hpMul));
    this.hp = this.maxHp;
    this.tint = opts.tint ?? def.tint;
    this.brain = new BossBrain(def, r, 320 + r.frame[0] / 2 + 8, startBeat);
    this.sprite = scene.add
      .sprite(this.brain.x, this.brain.y, r.key)
      .setOrigin(0.5, r.ground ? 1 : 0.5)
      .setDepth(5)
      .setFlipX(true)
      .setTint(this.tint)
      .play(r.key);
    this.glow = scene.add.rectangle(0, 0, r.box.w * 0.5, r.box.h * 0.4, 0xff7a20, 0).setDepth(5.1).setBlendMode(Phaser.BlendModes.ADD);
  }

  static create(scene: Phaser.Scene, def: BossDef, opts: BossOpts, startBeat: number): Boss {
    return new Boss(scene, def, opts, startBeat);
  }

  get title(): string {
    return this.opts.title;
  }

  get mini(): boolean {
    return this.opts.mini;
  }

  get x(): number {
    return this.brain.x;
  }

  /** Vertical centre of the hit box. */
  get cy(): number {
    return this.rig.ground ? this.brain.y - this.rig.box.h / 2 : this.brain.y;
  }

  /** Is the boss on screen and in play (it cannot be hit while it is still walking in off screen)? */
  get targetable(): boolean {
    return !this.dying && !this.dead && this.brain.x < 320 + this.rig.box.w / 2;
  }

  update(c: BossCtx): BossEvents {
    this.exposed = c.exposed;
    const ev = this.dying ? { shots: [], summon: [], lunged: false } : this.brain.update(c);
    if (ev.lunged) this.struck = false;
    const s = this.sprite;
    const x = c.snap ? Math.round(this.brain.x) : this.brain.x;
    const y = c.snap ? Math.round(this.brain.y) : this.brain.y;
    s.setPosition(x, y);

    // Ground rigs: the legs follow the ground, so they run backwards while the boss stands against the scroll.
    if (this.rig.ground) {
      const gs = this.brain.sv - c.scroll;
      if (Math.abs(gs) < 4 || this.dying) {
        if (!s.anims.isPaused) s.anims.pause();
      } else {
        if (s.anims.isPaused) s.anims.resume();
        s.anims.timeScale = Math.min(2.2, Math.max(0.4, Math.abs(gs) / this.rig.speed));
      }
    }

    this.flash = Math.max(0, this.flash - c.dt);
    if (this.flash > 0) s.setTintFill(0xffffff);
    else if (this.brain.telegraph && Math.floor(c.time / 90) % 2 === 0) s.setTintFill(0xff5040);
    else s.setTint(this.tint);

    // Open plating: a pulsing glow over the core.
    this.glow.setPosition(x, this.cy);
    this.glow.setFillStyle(0xff7a20, this.exposed && !this.dying ? 0.25 + 0.2 * Math.sin(c.time / 90) : 0);
    return ev;
  }

  /** Is a bullet at (px, py) inside the hit box? */
  contains(px: number, py: number): boolean {
    return this.targetable && Math.abs(px - this.brain.x) < this.rig.box.w / 2 && Math.abs(py - this.cy) < this.rig.box.h / 2;
  }

  /** Damage from a bullet. Armor lets only a fraction through; returns the damage dealt. */
  hurt(dmg: number): number {
    const dealt = dmg * (this.exposed ? 1 : this.def.armor);
    this.hp -= dealt;
    this.flash = this.exposed ? 0.05 : 0.02;
    if (!this.enraged && this.def.enraged && this.hp > 0 && this.hp < this.maxHp / 2) {
      this.enraged = true;
      this.enragedNow = true;
      this.brain.setScript(this.def.enraged);
    }
    return dealt;
  }

  /** Where its bolts leave the barrel. */
  muzzle(): { x: number; y: number } {
    return { x: this.brain.x + this.rig.muzzle.dx, y: this.brain.y + this.rig.muzzle.dy };
  }

  /** Touching the hexapod's shield during a lunge (only until it has struck once). */
  touches(hx: Hexapod): Contact | null {
    if (!this.brain.lunging || this.struck || this.dying) return null;
    return hx.contact(this.brain.x, this.cy, this.rig.box.w / 2, this.rig.box.h / 2);
  }

  retreat(): void {
    this.brain.retreat();
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
    this.glow.destroy();
  }
}
