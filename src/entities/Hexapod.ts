import Phaser from 'phaser';
import { ANCHOR_X, GY, NUDGE_RANGE, NUDGE_SPEED } from '../config';

export interface HexapodInput {
  /** True while latching or barraging: legs are clamped, no nudging. */
  planted: boolean;
  /** Current world scroll speed (drives the walk cycle). */
  scrollSpeed: number;
  /** -1 / 0 / 1 from A/D (small nudge around the anchor). */
  dir: number;
  /** Screen-space aim point, or null until the mouse has moved. */
  aim: { x: number; y: number } | null;
}

/** The player: anchored on the left of the screen, aims with the mouse, never jumps. */
export class Hexapod {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly turret: Phaser.GameObjects.Image;
  readonly y = GY;
  x = ANCHOR_X;
  hp = 100;
  /** World-space turret angle in radians (always faces right). */
  aimAngle = 0;
  private vx = 0;
  private walk = 0;
  private inv = 0;
  private flash = 0;
  private kick = 0;

  constructor(scene: Phaser.Scene) {
    this.sprite = scene.add.sprite(this.x, this.y, 'hex', 7).setOrigin(0.5, 30 / 32).setDepth(6);
    this.turret = scene.add.image(0, 0, 'turret').setOrigin(5 / 28, 6 / 12).setDepth(7);
  }

  update(dt: number, inp: HexapodInput): void {
    const { planted } = inp;

    // Small nudge around the anchor so A/D still lets the player dodge a little.
    this.vx += ((planted ? 0 : inp.dir * NUDGE_SPEED) - this.vx) * Math.min(1, dt * (planted ? 14 : 8));
    const want = this.x + this.vx * dt;
    this.x = Phaser.Math.Clamp(want, ANCHOR_X - NUDGE_RANGE, ANCHOR_X + NUDGE_RANGE);
    if (this.x !== want) this.vx = 0;
    this.inv = Math.max(0, this.inv - dt);

    // Mouse aim: forward arc only.
    const tx = this.x;
    const ty = this.y - 21 + (planted ? 3 : 0);
    const mx = inp.aim ? inp.aim.x : tx + 100;
    const my = inp.aim ? inp.aim.y : ty;
    this.aimAngle = Phaser.Math.Clamp(Math.atan2(my - ty, Math.max(mx - tx, 1)), -1.22, 0.44);
    this.kick = Math.max(0, this.kick - dt * 28);
    this.turret
      .setPosition(Math.round(tx - Math.cos(this.aimAngle) * this.kick), Math.round(ty - Math.sin(this.aimAngle) * this.kick))
      .setRotation(this.aimAngle);

    // Walk cycle follows how fast the ground slides under the legs.
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
    const ground = inp.scrollSpeed + this.vx;
    if (planted) this.sprite.setFrame(6);
    else if (ground < 4) this.sprite.setFrame(7);
    else {
      this.walk += (ground * dt) / 16;
      this.sprite.setFrame(Math.floor((this.walk % 1) * 6));
    }
    this.flash = Math.max(0, this.flash - dt);
    if (this.flash > 0) this.sprite.setTintFill(0xffffff);
    else this.sprite.clearTint();
  }

  /** Tip of the gun barrel in screen space. */
  muzzle(): { x: number; y: number } {
    return { x: this.turret.x + Math.cos(this.aimAngle) * 26, y: this.turret.y + Math.sin(this.aimAngle) * 26 };
  }

  recoil(px: number): void {
    this.kick = px;
  }

  /** Apply damage. Returns false when the hit was ignored (invulnerability frames). */
  takeHit(n: number): boolean {
    if (this.inv > 0) return false;
    this.hp -= n;
    this.inv = 0.25;
    this.flash = 0.08;
    return true;
  }
}
