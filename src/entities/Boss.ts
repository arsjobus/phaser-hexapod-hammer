import Phaser from 'phaser';
import { FLYER_MIN_Y, GY } from '../config';
import { RIGS, openKey, type BossDef, type RigDef } from '../data/bosses';
import { settle } from '../systems/damage';
import type { Particles } from '../systems/particles';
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

/** Blend two 0xRRGGBB colours (t = 0 gives a, 1 gives b). */
function mix(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * A boss in the scrolling world: a sprite driven by a BossBrain. Armored while the hexapod walks, open while it
 * is latched or barraging (`exposed`).
 *
 * Phase 7.5 gave every rig a second set of frames: while the plating is open the sprite plays the OPEN animation (roof
 * plates flared, core glowing) and the opening and closing vent a burst of steam and sparks. On top of the art there are
 * live effects (see `effects`): foot / tread dust, exhaust, thruster embers, sparks from the open core, black smoke
 * once it is below half health, a pulsing red glow when enraged, a growing charge ball at the muzzle during the
 * telegraph beat, and a recoil kick on every shot.
 */
export class Boss {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly glow: Phaser.GameObjects.Rectangle;
  /** The charge ball at the muzzle while an attack is telegraphed. */
  readonly charge: Phaser.GameObjects.Arc;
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
  private kick = 0;
  private open = false;
  private burst: 'open' | 'close' | null = null;
  private fxT = 0;
  private dustPx = 0;
  /** How far the terrain lifts (or lowers) the rig from where its brain puts it, px. */
  private yOff = 0;
  /** 0..1 while it is blowing up: the plating chars and the hull shudders. */
  deathT = 0;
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
    this.charge = scene.add.circle(0, 0, 4, 0xff6040, 0.8).setDepth(9).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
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
    return this.rig.ground ? this.brain.y + this.yOff - this.rig.box.h / 2 : this.brain.y + this.yOff;
  }

  /** Is the boss on screen and in play (it cannot be hit while it is still walking in off screen)? */
  get targetable(): boolean {
    return !this.dying && !this.dead && this.brain.x < 320 + this.rig.box.w / 2;
  }

  /** A shot just left the barrel: the whole rig kicks back a few pixels. */
  recoil(px = 3): void {
    this.kick = px;
  }

  /** Switch between the closed and the open animation, keeping the walk cycle where it was. */
  private setPlating(open: boolean): void {
    this.open = open;
    this.burst = open ? 'open' : 'close';
    const s = this.sprite;
    const at = Math.max(0, (s.anims.currentFrame?.index ?? 1) - 1);
    s.play({ key: open ? openKey(this.rig.key) : this.rig.key, startFrame: at });
  }

  update(c: BossCtx): BossEvents {
    this.exposed = c.exposed;
    const wantOpen = this.exposed && !this.dying;
    if (wantOpen !== this.open) this.setPlating(wantOpen);
    const ev = this.dying ? { shots: [], summon: [], lunged: false } : this.brain.update(c);
    if (ev.lunged) this.struck = false;
    const s = this.sprite;
    this.kick = Math.max(0, this.kick - c.dt * 18);
    // Terrain: walkers stand on it, flyers rise over hills (never into the HUD).
    if (c.groundAt) {
      const g = c.groundAt(this.brain.x);
      this.yOff = this.rig.ground ? g - GY : Math.max(FLYER_MIN_Y - this.brain.y, Math.min(0, g - GY));
    }
    const shudder = this.dying ? (Math.random() - 0.5) * 2 * this.deathT * 1.6 : 0;
    const x = (c.snap ? Math.round(this.brain.x) : this.brain.x) + (c.snap ? Math.round(this.kick + shudder) : this.kick + shudder);
    const y = c.snap ? Math.round(this.brain.y + this.yOff) : this.brain.y + this.yOff;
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

    // Tint: white flash on a hit, red blink on the telegraph beat, a slow red pulse once enraged, else the palette swap.
    this.flash = Math.max(0, this.flash - c.dt);
    if (this.flash > 0) s.setTintFill(0xffffff);
    else if (this.brain.telegraph && Math.floor(c.time / 90) % 2 === 0) s.setTintFill(0xff5040);
    else if (this.dying) s.setTint(mix(this.tint, 0x1a1018, this.deathT * 0.8));
    else if (this.enraged && !this.dying) s.setTint(mix(this.tint, 0xff7060, 0.18 + 0.16 * Math.sin(c.time / 140)));
    else s.setTint(this.tint);

    // Open plating: a soft pulsing glow over the core (the open frames already draw the hot core).
    this.glow.setPosition(x, this.cy);
    this.glow.setFillStyle(0xff7a20, this.exposed && !this.dying ? 0.1 + 0.1 * Math.sin(c.time / 90) : 0);

    // Charge ball: grows at the muzzle during the beat before an attack strikes.
    const m = this.muzzle();
    const ch = this.brain.telegraph && !this.dying;
    this.charge.setVisible(ch);
    if (ch) this.charge.setPosition(m.x - 1, m.y).setRadius(2 + 3 * Math.abs(Math.sin(c.time / 70)));
    return ev;
  }

  /** World position of a rig point given as an offset from the feet / centre (+dx is the boss's BACK). */
  private point(p: { dx: number; dy: number }): { x: number; y: number } {
    return { x: this.sprite.x + p.dx, y: this.brain.y + this.yOff + p.dy };
  }

  /**
   * Live effects, called by the scene every frame after `update`. Everything is rate-limited by `fxT` (about 14 ticks a
   * second) so the particle count stays small.
   */
  effects(fx: Particles, dt: number, scroll: number): void {
    const r = this.rig;
    const exh = this.point(r.exhaust);
    const core = this.point(r.core);
    const big = r.frame[0] >= 60;
    // One-off burst when the plating opens (steam + sparks) or shuts (a puff of dust).
    if (this.burst && !this.dying) {
      if (this.burst === 'open') {
        for (let i = 0; i < 5; i++) fx.smoke(core.x + (Math.random() - 0.5) * r.box.w * 0.6, core.y, 0, 0xe8e0f0, 0.5);
        fx.sparks(core.x, core.y, big ? 8 : 5, 0xffd25a, 70);
      } else fx.puff(core.x, core.y, 3, 0x9a90a8, 20);
    }
    this.burst = null;
    if (this.dead) return;
    this.fxT -= dt;
    if (this.fxT > 0) return;
    this.fxT = 0.07;
    const gs = Math.abs(this.brain.sv - scroll);
    // Engine exhaust: grey smoke trailing back (and up) from the nozzle; thrusters of flyers throw orange embers.
    if (r.ground) fx.smoke(exh.x, exh.y, 14, 0x4a4050, 0.5);
    else if (Math.random() < 0.8) fx.sparks(exh.x, exh.y, 1, Math.random() < 0.5 ? 0xff9628 : 0xffd25a, 18);
    // Feet / treads kick up dust whenever it is really moving over the ground.
    if (r.ground && gs > 8 && !this.dying) {
      this.dustPx += gs * 0.07;
      if (this.dustPx > (big ? 7 : 5)) {
        this.dustPx = 0;
        fx.puff(this.sprite.x + (Math.random() - 0.5) * r.box.w * 0.9, this.brain.y + this.yOff - 1, 1, 0xb89aa8, 14);
      }
    }
    // Open plating: sparks jump off the exposed core.
    if (this.exposed && !this.dying && Math.random() < 0.7) fx.sparks(core.x + (Math.random() - 0.5) * r.box.w * 0.4, core.y, 1, 0xffd25a, 40);
    // Hurt below half health: black smoke pours out of the core and a spark shorts out now and then.
    if (this.hp < this.maxHp / 2 && !this.dying) {
      fx.smoke(core.x + (Math.random() - 0.5) * r.box.w * 0.5, core.y, 4, 0x15101c, 0.9);
      if (Math.random() < 0.15) fx.sparks(core.x, core.y, 3, 0xff9628, 55);
    }
  }

  /** Is a bullet at (px, py) inside the hit box? */
  contains(px: number, py: number): boolean {
    return this.targetable && Math.abs(px - this.brain.x) < this.rig.box.w / 2 && Math.abs(py - this.cy) < this.rig.box.h / 2;
  }

  /** Damage from a bullet. Armor lets only a fraction through; returns the damage dealt. */
  hurt(dmg: number): number {
    const dealt = dmg * (this.exposed ? 1 : this.def.armor);
    this.hp = settle(this.hp - dealt);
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
    return { x: this.brain.x + this.rig.muzzle.dx, y: this.brain.y + this.yOff + this.rig.muzzle.dy };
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
    this.charge.destroy();
  }
}
