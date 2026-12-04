import type Phaser from 'phaser';
import { GY } from '../config';
import { PROPS, type PropDef, type PropKind } from '../data/props';
import { settle } from '../systems/damage';
import type { Terrain } from '../systems/terrain';

/**
 * A destructible thing standing in the world (Phase 7.6): crate, barrel, pylon, wreck, the slab over a rescue pocket, or a
 * ruined background building. It is fixed in WORLD coordinates (`wx`), so it scrolls with the ground by construction; its
 * foot sits on the terrain (buildings on the lowest ground under them, so nothing under them floats). Three frames: standing,
 * damaged, and the remains it leaves behind once destroyed.
 */
export class Prop {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly def: PropDef;
  readonly maxHp: number;
  hp: number;
  /** Destroyed: only the remains are left (no longer hit by anything). */
  wrecked = false;
  /** A building that brings itself down when the hexapod gets near (the spectacle). */
  topples = false;
  /** Seconds left of a collapse in progress (dust keeps coming off the heap). */
  settling = 0;
  /** Screen y of the foot. */
  readonly baseY: number;
  private flash = 0;
  private readonly tint?: number;

  constructor(
    scene: Phaser.Scene,
    readonly kind: PropKind,
    readonly wx: number,
    terrain: Terrain,
    hp?: number,
    tint?: number,
  ) {
    const d = PROPS[kind];
    this.def = d;
    this.maxHp = hp ?? d.hp;
    this.hp = this.maxHp;
    this.baseY = GY + (d.ruin ? terrain.lowestOver(wx, d.frame[0] * 0.8) + 1 : terrain.offsetAt(wx));
    this.sprite = scene.add.sprite(wx, this.baseY, d.key, 0).setOrigin(0.5, 1).setDepth(d.depth);
    if (d.tilt) this.sprite.setRotation(terrain.angleAt(wx, d.frame[0] / 2));
    this.tint = tint;
    if (tint !== undefined) this.sprite.setTint(tint);
  }

  /** Screen x for the current scroll distance. */
  x(distance: number): number {
    return this.wx - distance;
  }

  /** Centre of the hit box on screen. */
  cy(): number {
    return this.baseY - this.def.box.h / 2;
  }

  /** Is the point inside the hit box (and is there still something to hit)? */
  contains(px: number, py: number, distance: number): boolean {
    return !this.wrecked && Math.abs(px - this.x(distance)) < this.def.box.w / 2 && Math.abs(py - this.cy()) < this.def.box.h / 2;
  }

  /** Take damage. Returns true on the hit that destroys it. */
  hurt(dmg: number): boolean {
    if (this.wrecked) return false;
    this.hp = settle(this.hp - dmg);
    // Buildings take a steady barrage: no white flash on them, or a whole skyline would strobe.
    if (!this.def.pass) this.flash = 0.05;
    if (this.hp <= 0) return true;
    if (this.hp <= this.maxHp / 2) this.sprite.setFrame(1);
    return false;
  }

  /** Switch to the remains. The caller throws the debris and the dust. */
  wreck(): void {
    this.wrecked = true;
    this.sprite.setFrame(2);
    if (this.tint !== undefined) this.sprite.setTint(this.tint);
    else this.sprite.clearTint();
    // Remains lie behind the action and below everything that fights.
    this.sprite.setDepth(this.def.ruin ? this.def.depth : 4.9);
  }

  update(distance: number, snap: boolean, dt: number): void {
    const x = this.x(distance);
    this.sprite.setPosition(snap ? Math.round(x) : x, snap ? Math.round(this.baseY) : this.baseY);
    this.flash = Math.max(0, this.flash - dt);
    if (this.flash > 0) this.sprite.setTintFill(0xffffff);
    else if (!this.def.pass) this.sprite.clearTint();
    this.settling = Math.max(0, this.settling - dt);
  }

  destroy(): void {
    this.sprite.destroy();
  }
}
