import Phaser from 'phaser';
import {
  AIM_MAX,
  AIM_MIN,
  AIM_RATE,
  ANCHOR_X,
  BRAKE_RECHARGE,
  COLLAPSE_PITCH,
  COLLAPSE_SINK,
  COLLAPSE_TIME,
  DOME_RX,
  DOME_RY,
  GROUND_FOLLOW,
  GY,
  HULL_DROP,
  HULL_MAX,
  HULL_PIVOT,
  LEAN_MAX,
  LEAN_RATE,
  LEAN_STEP,
  LATCH_STEPS,
  LATCH_TIME,
  NUDGE_RANGE,
  NUDGE_SPEED,
  SHIELD_BREAK_DELAY,
  SHIELD_DELAY,
  SHIELD_RATE,
  SPRITE_H,
  TILT_FOLLOW,
  TILT_STEP,
  WALK_CYCLE_PX,
  WALK_FRAMES,
} from '../config';
import { barrelShots, equipped, TURRETS, type SkinDef, type TurretDef } from '../data/gear';
import { perkEffects } from '../data/perks';

export interface HexapodInput {
  /** True while latching or barraging: legs are clamped, no nudging. */
  planted: boolean;
  /** Current world scroll speed (drives the walk cycle). */
  scrollSpeed: number;
  /** -1 / 0 / 1 from A/D (small nudge around the anchor). A (-1) also rocks the hull nose-up, D (+1) nose-down. */
  dir: number;
  aim: AimInput;
  /** Pixel-perfect mode: draw everything on whole pixels. */
  snap: boolean;
  /**
   * The ground under the feet (Phase 7.6): its screen y and its slope in radians (negative = climbing to the right). The whole
   * rig rides it and tilts to it. Omit on flat ground (the menu backdrop).
   */
  ground?: { y: number; angle: number };
}

/** What drives the turret this frame. The scene picks the active device; the turret angle itself lives in the Hexapod. */
export interface AimInput {
  /** Screen-space aim point (the mouse), or null when the mouse is not the active aim device. */
  point: { x: number; y: number } | null;
  /** Keys, d-pad, left stick: -1 = turn up .. +1 = turn down (scaled by AIM_RATE). */
  rate: number;
  /** Right stick: an absolute angle in radians (+ = down), or null while the stick is idle. */
  angle: number | null;
}

/** Where something touched the shield (or the hull when the shield is down). `phi` is the spot on the dome arc: 0 = front, -PI/2 = top, -PI = rear. */
export interface Contact {
  phi: number;
  x: number;
  y: number;
}

/** What a hit did: how much the shield soaked, how much reached the hull, and whether it just knocked the shield down. */
export interface HitResult {
  shield: number;
  hull: number;
  broke: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// Leg-sheet frame layout (see tools/gen_assets.py): 0-11 walk, 12 idle, 13-16 latch steps.
const IDLE_FRAME = WALK_FRAMES;
const LATCH_FRAME = WALK_FRAMES + 1;
const FEET_ORIGIN_Y = (SPRITE_H - 2) / SPRITE_H; // feet are on row 45 of a 48 px frame
const TURRET_Y = 35; // pivot height above the feet when the hull is not lowered (the swivel head's centre; barrel length: see data/gear.ts)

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
 *
 * The gun sits on a swivel (Phase 8): the fixed half is a slewing ring and saddle painted on the hull, the turning half is
 * `head`, a ball that rotates with the aim angle over the gun's breech. The gun slides back under the ball on recoil.
 * What the gun looks like, the leg tint and the perks (shield size, recharge rate, hit grace) come from the equipped gear.
 */
export class Hexapod {
  readonly legsFar: Phaser.GameObjects.Sprite;
  readonly hull: Phaser.GameObjects.Sprite;
  readonly legsNear: Phaser.GameObjects.Sprite;
  readonly turret: Phaser.GameObjects.Image;
  /** The rotating half of the swivel: a ball centred on the pivot that turns with the gun. */
  readonly head: Phaser.GameObjects.Image;
  /** Perk-adjusted numbers (shield capacity, recharge, hit grace). */
  private readonly fx = perkEffects();
  private gun: TurretDef = TURRETS[0];
  private skinTint = 0xffffff;
  /** 0..1: how hot the gun is. The barrels and swivel head glow orange, then red, as it climbs (set by the scene). */
  /** Screen y of the feet: the ground under the hexapod (it follows the terrain). */
  y = GY;
  x = ANCHOR_X;
  /** Hull points. Only damaged once the shield is down; patched a little at the end of every barrage. */
  hp = HULL_MAX;
  /** Shield points: takes hits first, recharges SHIELD_DELAY seconds after the last one. */
  shield = this.fx.shieldMax;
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
  /** Chassis lean in radians (+ = nose down), eased toward the A/D input. */
  private lean = 0;
  /** Slope of the ground under the rig in radians (negative = nose up on a climb), eased. */
  private tiltAngle = 0;
  /** Seconds since the last hit, and how long the shield waits before it recharges (longer after a break). */
  private sinceHit = 99;
  private rechargeAfter = SHIELD_DELAY;
  /** Seconds into the game-over collapse, or -1 while the walker is alive (see `startCollapse`). */
  private downT = -1;

  constructor(scene: Phaser.Scene, skinOverride?: SkinDef) {
    const mk = (key: string, frame: number, depth: number): Phaser.GameObjects.Sprite =>
      scene.add.sprite(this.x, this.y, key, frame).setOrigin(0.5, FEET_ORIGIN_Y).setDepth(depth);
    this.legsFar = mk('hex_far', IDLE_FRAME, 5.4);
    this.hull = mk('hex_hull', 0, 5.7);
    this.legsNear = mk('hex_near', IDLE_FRAME, 6);
    this.turret = scene.add.image(0, 0, TURRETS[0].key).setDepth(7);
    this.head = scene.add.image(0, 0, 'turret_head').setDepth(7.1);
    this.applyGear(skinOverride);
  }

  /** Shield capacity (50 plus the Shield Cells perk). */
  get shieldMax(): number {
    return this.fx.shieldMax;
  }

  /** Put the equipped gun and walker skin (chassis and legs) on the walker (called at start and when the Armory changes the loadout). */
  applyGear(skinOverride?: SkinDef): void {
    const g = equipped();
    this.gun = g.turret;
    const skin = skinOverride ?? g.skin;
    this.skinTint = skin.tint;
    this.hull.setTexture(skin.hullKey); // a skin is the whole walker: the chassis has its own recoloured sheet, the legs a tint
    this.turret.setTexture(this.gun.key).setOrigin(this.gun.pivot[0] / this.gun.size[0], this.gun.pivot[1] / this.gun.size[1]);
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

  /** Current chassis lean in radians (+ = nose down): negative while backing up (A), positive while pushing forward (D). */
  get leanAngle(): number {
    return this.lean;
  }

  /** Slope the rig is standing on in radians (negative = climbing). */
  get tilt(): number {
    return this.tiltAngle;
  }

  /** The throttle lever, 0 (all the way back) .. 1 (all the way forward); 0.5 is the anchor. */
  get lever(): number {
    return (this.x - (ANCHOR_X - NUDGE_RANGE)) / (2 * NUDGE_RANGE);
  }

  /** True while the shield is coming back (the wait is over and it is not full yet). */
  get recharging(): boolean {
    return this.shield < this.shieldMax && this.sinceHit >= this.rechargeAfter;
  }

  update(dt: number, inp: HexapodInput): void {
    const { planted } = inp;

    // Shield: recharges once it has been left alone long enough.
    this.sinceHit += dt;
    // Braking (the lever pulled back) digs in: the shield comes back faster.
    const brake = Math.max(0, 0.5 - this.lever) * 2;
    if (this.recharging) this.shield = Math.min(this.shieldMax, this.shield + SHIELD_RATE * this.fx.rechargeMul * (1 + BRAKE_RECHARGE * brake) * dt);

    // Planted feet must not slide: the nudge is cut hard (not eased) the moment the legs plant.
    if (planted || this.latch > 0) this.vx = 0;
    else this.vx += (inp.dir * NUDGE_SPEED - this.vx) * Math.min(1, dt * 8);
    const want = this.x + this.vx * dt;
    this.x = Phaser.Math.Clamp(want, ANCHOR_X - NUDGE_RANGE, ANCHOR_X + NUDGE_RANGE);
    if (this.x !== want) this.vx = 0;
    this.inv = Math.max(0, this.inv - dt);

    // Plant / release the legs.
    this.latch = Phaser.Math.Clamp(this.latch + (planted ? dt : -dt) / LATCH_TIME, 0, 1);

    // Ground: the whole rig rides the terrain under the feet and tilts to its slope (about the centre of the feet).
    const gy = inp.ground?.y ?? GY;
    const ga = inp.ground?.angle ?? 0;
    const follow = Math.abs(gy - this.y) > 40 ? 1 : Math.min(1, dt * GROUND_FOLLOW);
    this.y += (gy - this.y) * follow;
    this.tiltAngle += (ga - this.tiltAngle) * Math.min(1, dt * TILT_FOLLOW);
    const tilt = inp.snap ? Math.round(this.tiltAngle / TILT_STEP) * TILT_STEP : this.tiltAngle;
    const sinG = Math.sin(tilt);
    const cosG = Math.cos(tilt);

    // Legs: walk cycle follows how far the ground has slid under them (stance feet stay put on the ground).
    const px = inp.snap ? Math.round(this.x) : this.x;
    const py = inp.snap ? Math.round(this.y) : this.y;
    let frame: number;
    if (this.latch > 0) frame = LATCH_FRAME + Math.min(LATCH_STEPS - 1, Math.floor(this.latch * LATCH_STEPS));
    else if (inp.scrollSpeed + this.vx < 4) frame = IDLE_FRAME;
    else {
      this.walk = (this.walk + ((inp.scrollSpeed + this.vx) * dt) / WALK_CYCLE_PX) % 1;
      frame = Math.floor(this.walk * WALK_FRAMES);
    }
    this.legsFar.setPosition(px, py).setFrame(frame).setRotation(tilt);
    this.legsNear.setPosition(px, py).setFrame(frame).setRotation(tilt);

    // Chassis lean: the hull rocks about the hip line while the legs keep walking underneath. A (backing up) rocks it
    // nose-up, D (pushing forward) nose-down; planted legs level it out again. Driven by the key, not by the nudge
    // speed, so it still leans when the nudge is already at the end of its range.
    const leanWant = planted || this.latch > 0 ? 0 : clamp(inp.dir, -1, 1) * LEAN_MAX;
    this.lean += (leanWant - this.lean) * Math.min(1, dt * LEAN_RATE);
    if (Math.abs(this.lean) < 0.002 && leanWant === 0) this.lean = 0;
    const lean = inp.snap ? Math.round(this.lean / LEAN_STEP) * LEAN_STEP : this.lean;
    const sinL = Math.sin(lean);
    const cosL = Math.cos(lean);

    // Hull: lowered while planted, pressed 1 px onto the legs by recoil. The sprite shares the feet origin with the
    // legs, so to rotate about the hip line the position is shifted to keep the pivot point where it was. The offset
    // is worked out on level ground and then turned by the ground tilt about the feet.
    this.kick = Math.max(0, this.kick - dt * 28);
    this.hullBump = this.latch > 0 && this.kick > 2 ? 1 : 0;
    const dy = this.hullDrop + this.hullBump;
    const hox = -HULL_PIVOT * sinL;
    const hoy = dy - HULL_PIVOT + HULL_PIVOT * cosL;
    this.hull.setPosition(px + hox * cosG - hoy * sinG, py + hox * sinG + hoy * cosG).setRotation(lean + tilt).setFrame(this.latch >= 0.5 ? 1 : 0);

    // Aim: forward arc only. The turret rides on the hull (and leans with it). One angle, three ways to change it: the
    // mouse points at a spot, the right stick sets the angle directly, keys / d-pad / left stick turn it at AIM_RATE.
    const mount = TURRET_Y - HULL_PIVOT;
    const tox = mount * sinL;
    const toy = dy - HULL_PIVOT - mount * cosL;
    const tx = this.x + tox * cosG - toy * sinG;
    const ty = this.y + tox * sinG + toy * cosG;
    const a = inp.aim;
    if (a.angle !== null) this.aimAngle = a.angle;
    else if (a.point) this.aimAngle = Math.atan2(a.point.y - ty, Math.max(a.point.x - tx, 1));
    if (a.rate !== 0) this.aimAngle += a.rate * AIM_RATE * dt;
    this.aimAngle = clamp(this.aimAngle, AIM_MIN, AIM_MAX);
    const rx = tx - Math.cos(this.aimAngle) * this.kick;
    const ry = ty - Math.sin(this.aimAngle) * this.kick;
    this.turret.setPosition(inp.snap ? Math.round(rx) : rx, inp.snap ? Math.round(ry) : ry).setRotation(this.aimAngle);
    // The swivel head stays on the mount (recoil only slides the gun back under it) and turns with the aim.
    this.head.setPosition(inp.snap ? Math.round(tx) : tx, inp.snap ? Math.round(ty) : ty).setRotation(this.aimAngle);

    this.flash = Math.max(0, this.flash - dt);
    for (const s of [this.legsFar, this.hull, this.legsNear]) {
      if (this.flash > 0) s.setTintFill(0xffffff);
      else if (s === this.hull || this.skinTint === 0xffffff) s.clearTint();
      else s.setTint(this.skinTint); // the hull has its own recoloured sheet; the skin only tints the legs
    }
    if (this.flash > 0) {
      this.turret.setTintFill(0xffffff);
      this.head.setTintFill(0xffffff);
    } else {
      if (this.skinTint === 0xffffff) {
        this.turret.clearTint();
        this.head.clearTint();
      } else {
        this.turret.setTint(this.skinTint);
        this.head.setTint(this.skinTint);
      }
    }
  }

  /** True once the collapse has begun (the normal `update` must not be called any more). */
  get collapsing(): boolean {
    return this.downT >= 0;
  }

  /** The hull is gone: the shield is dead, the legs are about to fold. Drive it with `updateCollapse` every frame after this. */
  startCollapse(): void {
    this.downT = 0;
    this.shield = 0;
    this.vx = 0;
    this.flash = 0.12;
  }

  /**
   * The breakdown (game over), 0..1 over COLLAPSE_TIME: the far legs give out first and the near legs a beat later, each
   * stepping down through the latch frames (the deepest one is splayed flat); the hull sags onto the legs and noses down
   * about the hip line; the gun slumps toward the ground; everything chars. The feet never move: only the hull shudders, so
   * nothing ever lifts off the ground. Returns the progress.
   */
  updateCollapse(dt: number, snap: boolean): number {
    if (this.downT < 0) this.downT = 0;
    this.downT = Math.min(COLLAPSE_TIME, this.downT + dt);
    const p = this.downT / COLLAPSE_TIME;
    const ease = (v: number): number => {
      const k = clamp(v, 0, 1);
      return k * k * (3 - 2 * k);
    };
    const px = snap ? Math.round(this.x) : this.x;
    const py = snap ? Math.round(this.y) : this.y;
    const tilt = snap ? Math.round(this.tiltAngle / TILT_STEP) * TILT_STEP : this.tiltAngle;
    const sinG = Math.sin(tilt);
    const cosG = Math.cos(tilt);
    const step = (v: number): number => LATCH_FRAME + Math.min(LATCH_STEPS - 1, Math.floor(clamp(v, 0, 1) * LATCH_STEPS));
    this.legsFar.setPosition(px, py).setFrame(step(p / 0.42)).setRotation(tilt);
    this.legsNear.setPosition(px, py).setFrame(step((p - 0.14) / 0.42)).setRotation(tilt);

    // Hull: sags, noses down (the front legs fold first), and shudders while it still has power (hull only, never the legs).
    const sag = ease((p - 0.06) / 0.6);
    const dy = HULL_DROP[LATCH_STEPS - 1] + COLLAPSE_SINK * sag;
    const lean = COLLAPSE_PITCH * ease((p - 0.1) / 0.55);
    const shudder = p < 0.8 ? (Math.round(Math.sin(this.downT * 61) * (1 - p) * 1.4)) : 0;
    const sinL = Math.sin(lean);
    const cosL = Math.cos(lean);
    const hox = -HULL_PIVOT * sinL + shudder;
    const hoy = dy - HULL_PIVOT + HULL_PIVOT * cosL;
    this.hull.setPosition(px + hox * cosG - hoy * sinG, py + hox * sinG + hoy * cosG).setRotation(lean + tilt).setFrame(1);

    // Gun: the swivel head stays on its mount, the barrels droop toward the ground and stop at the end of the sag.
    const mount = TURRET_Y - HULL_PIVOT;
    const tox = mount * sinL + shudder;
    const toy = dy - HULL_PIVOT - mount * cosL;
    const tx = this.x + tox * cosG - toy * sinG;
    const ty = this.y + tox * sinG + toy * cosG;
    const droop = AIM_MAX + 0.5 * ease((p - 0.2) / 0.6);
    this.aimAngle += (droop - this.aimAngle) * Math.min(1, dt * 3);
    this.turret.setPosition(snap ? Math.round(tx) : tx, snap ? Math.round(ty) : ty).setRotation(this.aimAngle);
    this.head.setPosition(snap ? Math.round(tx) : tx, snap ? Math.round(ty) : ty).setRotation(this.aimAngle);

    // Char: the whole rig goes dark, with a white flash on the first frames.
    this.flash = Math.max(0, this.flash - dt);
    const mix = (a: number, b: number, k: number): number => {
      const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    };
    const burnt = mix(this.skinTint, 0x2a2430, 0.75 * ease(p / 0.8));
    for (const s of [this.legsFar, this.hull, this.legsNear, this.turret, this.head]) {
      if (this.flash > 0) s.setTintFill(0xffffff);
      else s.setTint(s === this.hull ? mix(0xffffff, 0x2a2430, 0.75 * ease(p / 0.8)) : burnt);
    }
    return p;
  }

  /** Every barrel's round start and angle for the gun as it points now (one entry per barrel, see `barrelShots`). */
  barrelShots(): { x: number; y: number; angle: number }[] {
    return barrelShots(this.gun, this.turret.x, this.turret.y, this.aimAngle);
  }

  /** Tip of the gun's centre line in screen space. */
  muzzle(): { x: number; y: number } {
    return {
      x: this.turret.x + Math.cos(this.aimAngle) * this.gun.muzzle,
      y: this.turret.y + Math.sin(this.aimAngle) * this.gun.muzzle,
    };
  }

  /** Foot x positions are spread about the hull; used to puff dust from the feet. */
  footX(i: number): number {
    return this.footPoint(i).x;
  }

  /** Where foot `i` (0-5) stands: spread along the slope the rig is tilted to. */
  footPoint(i: number): { x: number; y: number } {
    const d = (i - 2.5) * 11;
    return { x: this.x + d * Math.cos(this.tiltAngle), y: this.y + d * Math.sin(this.tiltAngle) };
  }

  recoil(px: number): void {
    this.kick = px;
  }

  /** Shield first, then the hull. Returns null when the hit was ignored (invulnerability frames). */
  takeHit(n: number): HitResult | null {
    if (this.inv > 0) return null;
    const soaked = Math.min(this.shield, n);
    this.shield -= soaked;
    const hull = n - soaked;
    this.hp -= hull;
    const broke = soaked > 0 && this.shield <= 0;
    this.inv = this.fx.invuln;
    this.sinceHit = 0;
    this.rechargeAfter = this.shield <= 0 ? SHIELD_BREAK_DELAY : SHIELD_DELAY;
    if (hull > 0) this.flash = 0.08;
    return { shield: soaked, hull, broke };
  }

  /**
   * Does a box (centre ex/ey, half sizes hw/hh) touch the hexapod? While the shield is up the target is the dome
   * (everything bursts on its surface); with the shield down it is the much smaller hull box.
   */
  contact(ex: number, ey: number, hw: number, hh: number): Contact | null {
    const cx = this.x;
    const cy = this.y;
    if (this.shield > 0) {
      const x0 = (ex - hw - cx) / DOME_RX;
      const x1 = (ex + hw - cx) / DOME_RX;
      const y0 = (ey - hh - cy) / DOME_RY;
      const y1 = Math.min(0, (ey + hh - cy) / DOME_RY);
      if (y0 > 0) return null;
      const nx = clamp(0, x0, x1);
      const ny = clamp(0, y0, y1);
      if (nx * nx + ny * ny > 1) return null;
    } else if (Math.abs(ex - cx) >= HULL_HALF_W + hw || Math.abs(ey - (cy - HULL_CY)) >= HULL_HALF_H + hh) return null;
    return this.contactToward(ex, ey);
  }

  /** The spot on the dome surface that faces (x, y). */
  contactToward(x: number, y: number): Contact {
    const phi = Math.atan2(Math.min(-0.05, (y - this.y) / DOME_RY), (x - this.x) / DOME_RX);
    return { phi, x: this.x + Math.cos(phi) * DOME_RX, y: this.y + Math.sin(phi) * DOME_RY };
  }

  /** Patch the hull (capped at full health). Returns how many points were actually restored. */
  repair(n: number): number {
    const before = this.hp;
    this.hp = Math.min(HULL_MAX, this.hp + n);
    return this.hp - before;
  }
}
