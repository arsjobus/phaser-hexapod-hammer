import Phaser from 'phaser';
import { ANCHOR_X, GY, HULL_DROP, INVULN_TIME, LATCH_STEPS, LATCH_TIME, NUDGE_RANGE, NUDGE_SPEED, SPRITE_H, WALK_CYCLE_PX, WALK_FRAMES } from '../config';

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

// Leg-sheet frame layout (see tools/gen_assets.py): 0-11 walk, 12 idle, 13-16 latch steps.
const IDLE_FRAME = WALK_FRAMES;
const LATCH_FRAME = WALK_FRAMES + 1;
const FEET_ORIGIN_Y = (SPRITE_H - 2) / SPRITE_H; // feet are on row 45 of a 48 px frame
const TURRET_Y = 35; // pivot height above the feet when the hull is not lowered
const MUZZLE_LEN = 31; // pivot -> barrel tip

/** Hull hit box (used for rams and enemy bolts): centred this far above the feet, with these half sizes. */
export const HULL_CY = 24;
export const HULL_HALF_W = 24;
export const HULL_HALF_H = 16;

/**
 * The player: anchored on the left of the screen, aims with the mouse, never jumps.
 *
 * Three layered sprites share one origin: far legs, hull, near legs. The legs belong to the ground - they
 * are never offset, so the feet can never lift off it. Only the hull moves (it lowers while latching, and
 * is pressed 1 px DOWN onto the legs by each heavy shot - never up, so the hips cannot open a gap).
 */
export class Hexapod {
  readonly legsFar: Phaser.GameObjects.Sprite;
  readonly hull: Phaser.GameObjects.Sprite;
  readonly legsNear: Phaser.GameObjects.Sprite;
  readonly turret: Phaser.GameObjects.Image;
  readonly y = GY;
  x = ANCHOR_X;
  hp = 100;
  /** World-space turret angle in radians (always faces right). */
  aimAngle = 0;
  /** 0 = legs free, 1 = fully planted. Eases over LATCH_TIME. */
  latch = 0;
  private vx = 0;
  private walk = 0;
  private inv = 0;
  private flash = 0;
  private kick = 0;
  private hullBump = 0;

  constructor(scene: Phaser.Scene) {
    const mk = (key: string, frame: number, depth: number): Phaser.GameObjects.Sprite =>
      scene.add.sprite(this.x, this.y, key, frame).setOrigin(0.5, FEET_ORIGIN_Y).setDepth(depth);
    this.legsFar = mk('hex_far', IDLE_FRAME, 5.4);
    this.hull = mk('hex_hull', 0, 5.7);
    this.legsNear = mk('hex_near', IDLE_FRAME, 6);
    this.turret = scene.add.image(0, 0, 'turret').setOrigin(6 / 36, 7 / 14).setDepth(7);
  }

  /** True while the legs are planted or still moving to/from planted (the world must not scroll then). */
  get legsPlanted(): boolean {
    return this.latch > 0;
  }

  /** Hull lowering in px for the current plant step (0 when walking). */
  private get hullDrop(): number {
    if (this.latch <= 0) return 0;
    return HULL_DROP[Math.min(LATCH_STEPS - 1, Math.floor(this.latch * LATCH_STEPS))];
  }

  update(dt: number, inp: HexapodInput): void {
    const { planted } = inp;

    // Planted feet must not slide: the nudge is cut hard (not eased) the moment the legs plant.
    if (planted || this.latch > 0) this.vx = 0;
    else this.vx += (inp.dir * NUDGE_SPEED - this.vx) * Math.min(1, dt * 8);
    const want = this.x + this.vx * dt;
    this.x = Phaser.Math.Clamp(want, ANCHOR_X - NUDGE_RANGE, ANCHOR_X + NUDGE_RANGE);
    if (this.x !== want) this.vx = 0;
    this.inv = Math.max(0, this.inv - dt);

    // Plant / release the legs.
    this.latch = Phaser.Math.Clamp(this.latch + (planted ? dt : -dt) / LATCH_TIME, 0, 1);

    // Legs: walk cycle follows how far the ground has slid under them (stance feet stay put on the ground).
    const px = Math.round(this.x);
    const py = Math.round(this.y);
    let frame: number;
    if (this.latch > 0) frame = LATCH_FRAME + Math.min(LATCH_STEPS - 1, Math.floor(this.latch * LATCH_STEPS));
    else if (inp.scrollSpeed + this.vx < 4) frame = IDLE_FRAME;
    else {
      this.walk = (this.walk + ((inp.scrollSpeed + this.vx) * dt) / WALK_CYCLE_PX) % 1;
      frame = Math.floor(this.walk * WALK_FRAMES);
    }
    this.legsFar.setPosition(px, py).setFrame(frame);
    this.legsNear.setPosition(px, py).setFrame(frame);

    // Hull: lowered while planted, pressed 1 px onto the legs by recoil.
    this.kick = Math.max(0, this.kick - dt * 28);
    this.hullBump = this.latch > 0 && this.kick > 2 ? 1 : 0;
    const dy = this.hullDrop + this.hullBump;
    this.hull.setPosition(px, py + dy).setFrame(this.latch >= 0.5 ? 1 : 0);

    // Mouse aim: forward arc only. The turret rides on the hull.
    const tx = this.x;
    const ty = this.y - TURRET_Y + dy;
    const mx = inp.aim ? inp.aim.x : tx + 100;
    const my = inp.aim ? inp.aim.y : ty;
    this.aimAngle = Phaser.Math.Clamp(Math.atan2(my - ty, Math.max(mx - tx, 1)), -1.22, 0.44);
    this.turret
      .setPosition(Math.round(tx - Math.cos(this.aimAngle) * this.kick), Math.round(ty - Math.sin(this.aimAngle) * this.kick))
      .setRotation(this.aimAngle);

    this.flash = Math.max(0, this.flash - dt);
    for (const s of [this.legsFar, this.hull, this.legsNear]) {
      if (this.flash > 0) s.setTintFill(0xffffff);
      else s.clearTint();
    }
  }

  /** Tip of the gun barrel in screen space. */
  muzzle(): { x: number; y: number } {
    return {
      x: this.turret.x + Math.cos(this.aimAngle) * MUZZLE_LEN,
      y: this.turret.y + Math.sin(this.aimAngle) * MUZZLE_LEN,
    };
  }

  /** Foot x positions are spread about the hull; used to puff dust from the feet. */
  footX(i: number): number {
    return this.x + (i - 2.5) * 11;
  }

  recoil(px: number): void {
    this.kick = px;
  }

  /** Apply damage. Returns false when the hit was ignored (invulnerability frames). */
  takeHit(n: number): boolean {
    if (this.inv > 0) return false;
    this.hp -= n;
    this.inv = INVULN_TIME;
    this.flash = 0.08;
    return true;
  }

  /** Patch the hull (capped at full health). Returns how many points were actually restored. */
  repair(n: number): number {
    const before = this.hp;
    this.hp = Math.min(100, this.hp + n);
    return this.hp - before;
  }
}
