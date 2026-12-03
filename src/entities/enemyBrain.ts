import { BEATS_PER_BAR, FLYER_MIN_Y } from '../config';
import type { EnemyDef } from '../data/enemies';

export type BrainState = 'enter' | 'hold' | 'attack';

/** Everything the brain needs to know about the world this frame. */
export interface BrainCtx {
  dt: number;
  /** Scene time in ms (for bobbing). */
  time: number;
  /** World scroll speed in px/s. */
  scroll: number;
  /** Music run-beat. */
  runBeat: number;
  /** Hexapod screen x and hull-centre y. */
  hexX: number;
  hullY: number;
  groundY: number;
  /** Ground height (screen y) at a screen x: the terrain. Ground units walk on it, flyers rise over it. */
  groundAt: (x: number) => number;
  /** Pixel-perfect mode: sprites are drawn on whole pixels. */
  snap: boolean;
}

export interface BrainEvents {
  fire: boolean;
  slam: boolean;
  crashed: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Enemy behaviour as a small state machine on plain numbers (no Phaser), so it can be tested headlessly.
 *
 *  enter  walk / fly in from the right edge to the formation slot
 *  hold   stand in the slot. The ground scrolls left under the unit, so it backpedals at the scroll speed to
 *         stay put on screen; while the world is planted it simply stands. It stays for `hold` beats and then
 *         waits for the next bar line
 *  attack start on the bar line (blinking one beat before): charge / dive / slam. Shooters never attack: they
 *         stay in the slot and fire on their beat
 *
 * Nothing is ever allowed closer than `minGap` to the hexapod, so no enemy can get behind the player.
 */
export class EnemyBrain {
  x: number;
  y: number;
  state: BrainState = 'enter';
  /** True while it is warning the player (blink). */
  telegraph = false;
  /** Current screen speed to the left in px/s (negative = drifting right). */
  sv = 0;
  private attackAt = 0;
  private nextAct = 0;
  private diveVx = 0;
  private diveVy = 0;
  private readonly bob = Math.random() * 6;

  constructor(
    readonly def: EnemyDef,
    private readonly slotX: number,
    private readonly slotY: number,
    startX: number,
    startY: number,
    private readonly holdBeats: number,
    /** 0..3 - which beat of the bar a shooter prefers. */
    private readonly phase: number,
    /** Multiplier on the speed while entering. */
    private readonly speedMul = 1,
  ) {
    this.x = startX;
    this.y = startY;
  }

  /** Speed relative to the ground in px/s (+ = walking forward / left, - = backpedalling). */
  groundSpeed(scroll: number): number {
    return this.sv - scroll;
  }

  update(c: BrainCtx): BrainEvents {
    const d = this.def;
    const ev: BrainEvents = { fire: false, slam: false, crashed: false };

    if (this.state === 'enter') {
      this.sv = c.scroll + d.speed * this.speedMul;
      this.x -= this.sv * c.dt;
      if (!d.ground) this.y += (this.rowY(c) - this.y) * Math.min(1, c.dt * 3 * this.speedMul); // flyers glide to their row
      if (this.x <= this.slotX + 3) this.arrive(c);
    } else if (this.state === 'hold') {
      // Backpedal: hold the screen position even though the ground slides left under the feet.
      this.sv = clamp((this.x - this.slotX) * 5, -45, c.scroll + d.speed);
      this.x -= this.sv * c.dt;
      if (!d.ground) this.y += (this.rowY(c) + Math.sin(c.time / 330 + this.bob) * 5 - this.y) * Math.min(1, c.dt * 6);
      if (d.attack === 'shoot') this.shooter(c, ev);
      else {
        this.telegraph = c.runBeat >= this.attackAt - 1;
        if (c.runBeat >= this.attackAt) this.beginAttack(c);
      }
    } else {
      this.attack(c, ev);
    }

    // Never get behind (or on top of) the player.
    const minX = c.hexX + d.minGap;
    if (this.x < minX) this.x = minX;
    // Walkers follow the terrain under their feet.
    if (d.ground) this.y = c.groundAt(this.x);
    return ev;
  }

  /** The formation row, lifted over hills (never lower than the row, never into the HUD). */
  private rowY(c: BrainCtx): number {
    return Math.max(FLYER_MIN_Y, this.slotY - Math.max(0, c.groundY - c.groundAt(this.x)));
  }

  private arrive(c: BrainCtx): void {
    this.state = 'hold';
    const holdUntil = c.runBeat + this.holdBeats;
    // Attacks start on a bar line.
    this.attackAt = Math.ceil(holdUntil / BEATS_PER_BAR) * BEATS_PER_BAR;
    if (this.def.attack === 'shoot') {
      const every = this.def.fireEvery ?? BEATS_PER_BAR;
      // First shot on this unit's own beat of the next bar, then every `every` beats.
      this.nextAct = Math.ceil((c.runBeat + 1) / every) * every + (this.phase % every);
    }
  }

  private shooter(c: BrainCtx, ev: BrainEvents): void {
    this.telegraph = c.runBeat >= this.nextAct - 0.5;
    if (c.runBeat >= this.nextAct) {
      ev.fire = true;
      this.nextAct += this.def.fireEvery ?? BEATS_PER_BAR;
      this.telegraph = false;
    }
  }

  private beginAttack(c: BrainCtx): void {
    this.state = 'attack';
    this.telegraph = false;
    if (this.def.attack === 'dive') {
      const dx = c.hexX - this.x;
      const dy = c.hullY - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.diveVx = (dx / len) * this.def.attackSpeed;
      this.diveVy = (dy / len) * this.def.attackSpeed;
    } else if (this.def.attack === 'slam') {
      const every = this.def.slamEvery ?? 2;
      this.nextAct = Math.ceil(c.runBeat / every) * every + every;
    }
  }

  private attack(c: BrainCtx, ev: BrainEvents): void {
    const d = this.def;
    if (d.attack === 'charge') {
      this.sv = c.scroll + d.attackSpeed;
      this.x -= this.sv * c.dt;
      if (!d.ground) this.y += (c.hullY - this.y) * Math.min(1, c.dt * 1.2); // drones home in on the hull's height
    } else if (d.attack === 'dive') {
      this.x += this.diveVx * c.dt;
      this.y += this.diveVy * c.dt;
      this.sv = -this.diveVx;
      if (this.y >= c.groundAt(this.x) - 4) ev.crashed = true; // missed: it hits the ground
    } else if (d.attack === 'slam') {
      const stopX = c.hexX + d.minGap;
      if (this.x > stopX + 2) {
        this.sv = c.scroll + d.attackSpeed;
        this.x -= this.sv * c.dt;
        this.telegraph = false;
      } else {
        this.sv = clamp((this.x - stopX) * 5, -45, 0); // in place: backpedals against the scroll
        const every = d.slamEvery ?? 2;
        this.telegraph = c.runBeat >= this.nextAct - 0.5;
        if (c.runBeat >= this.nextAct) {
          ev.slam = true;
          this.nextAct += every;
          this.telegraph = false;
        }
      }
    }
  }
}
