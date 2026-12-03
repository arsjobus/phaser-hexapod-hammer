import { BEATS_PER_BAR, CYCLE_BEATS, DOME_RX } from '../config';
import type { BossAttack, BossAttackKind, BossDef, RigDef } from '../data/bosses';

export type BossState = 'enter' | 'hold' | 'retreat';

export interface BossCtx {
  dt: number;
  /** Scene time in ms (for bobbing). */
  time: number;
  /** World scroll speed in px/s. */
  scroll: number;
  /** Music run-beat. */
  runBeat: number;
  /** Hexapod screen x. */
  hexX: number;
  /** True while the plating is open (latch and barrage). */
  exposed: boolean;
  /** Pixel-perfect mode. */
  snap: boolean;
  /** The terrain: screen y of the ground at a screen x (Phase 7.6). Omit on flat ground. */
  groundAt?: (x: number) => number;
}

/** One bolt: fired at the hull with `offset` radians added to the aim. */
export interface BossShot {
  offset: number;
  speed: number;
  dmg: number;
}

export interface BossEvents {
  shots: BossShot[];
  summon: string[];
  /** True on the frame a lunge starts. */
  lunged: boolean;
}

interface Step {
  /** Beat of the cycle the step strikes on. */
  at: number;
  /** Beat of the cycle its attack starts on (the telegraph is the beat before). */
  first: number;
  kind: BossAttackKind;
  attack: BossAttack;
}

/** Expand an attack script into timed steps (an aimed burst is one step per bolt, half a beat apart). */
export function buildTimeline(attacks: readonly BossAttack[]): Step[] {
  const out: Step[] = [];
  for (const a of attacks) {
    const first = a.bar * BEATS_PER_BAR + a.beat;
    if (a.kind === 'aimed') for (let i = 0; i < (a.n ?? 1); i++) out.push({ at: first + i * 0.5, first, kind: a.kind, attack: a });
    else out.push({ at: first, first, kind: a.kind, attack: a });
  }
  return out.sort((x, y) => x.at - y.at);
}

/**
 * Boss behaviour on plain numbers (no Phaser), so it can be simulated headlessly.
 *
 *  enter    walks / flies in from the right edge to the rig's anchor
 *  hold     stands at the anchor (ground rigs backpedal against the scroll, air rigs hover) and runs its script:
 *           every attack is telegraphed for the beat before and strikes exactly on its beat; the script repeats
 *           every cycle (48 beats)
 *  retreat  leaves to the right (mini-bosses that outlived their barrage)
 */
export class BossBrain {
  x: number;
  y: number;
  state: BossState = 'enter';
  /** True during the beat before an attack strikes (the sprite blinks). */
  telegraph = false;
  /** Screen speed to the left in px/s (negative = moving right), for the walk animation. */
  sv = 0;
  /** Offset from the anchor (px, <= 0) while a lunge is running; `lunging` says whether one is. */
  lungeOff = 0;
  lunging = false;
  lungeDmg = 0;
  private timeline: Step[];
  private lastBeat: number;
  private lungeAt = Number.NEGATIVE_INFINITY;
  private lungeLen = 3;
  private lungeReach = 60;
  private readonly bob = Math.random() * 6;

  constructor(
    readonly def: BossDef,
    readonly rig: RigDef,
    startX: number,
    startBeat: number,
  ) {
    this.x = startX;
    this.y = rig.anchorY;
    this.timeline = buildTimeline(def.attacks);
    this.lastBeat = startBeat;
  }

  /** Swap in a new script (the enraged one). */
  setScript(attacks: readonly BossAttack[]): void {
    this.timeline = buildTimeline(attacks);
  }

  retreat(): void {
    if (this.state !== 'retreat') this.state = 'retreat';
    this.telegraph = false;
  }

  update(c: BossCtx): BossEvents {
    const ev: BossEvents = { shots: [], summon: [], lunged: false };
    const r = this.rig;
    const prevX = this.x;

    if (this.state === 'enter') {
      this.x -= (r.speed + c.scroll) * c.dt;
      if (!r.ground) this.y += (r.anchorY - this.y) * Math.min(1, c.dt * 3);
      if (this.x <= r.anchorX) {
        this.x = r.anchorX;
        this.state = 'hold';
      }
    } else if (this.state === 'hold') {
      this.runScript(c, ev);
      // Lunge: out toward the hexapod and back, a sine over `lungeLen` beats; it stops where it touches the dome.
      const prog = (c.runBeat - this.lungeAt) / this.lungeLen;
      this.lunging = prog >= 0 && prog <= 1;
      this.lungeOff = this.lunging ? -this.lungeReach * Math.sin(Math.PI * prog) : 0;
      this.x = Math.max(c.hexX + DOME_RX + r.box.w / 2 - 6, r.anchorX + this.lungeOff);
      if (!r.ground) this.y = r.anchorY + Math.sin(c.time / 400 + this.bob) * 4;
    } else {
      this.x += r.speed * 1.5 * c.dt;
      this.lunging = false;
      if (!r.ground) this.y += (r.anchorY - 20 - this.y) * Math.min(1, c.dt * 2);
    }
    this.sv = c.dt > 0 ? (prevX - this.x) / c.dt : 0;
    this.lastBeat = c.runBeat;
    return ev;
  }

  /** True once a retreating boss has left the screen. */
  get gone(): boolean {
    return this.state === 'retreat' && this.x > 330 + this.rig.frame[0];
  }

  private runScript(c: BossCtx, ev: BossEvents): void {
    const from = this.lastBeat;
    const to = c.runBeat;
    for (let cyc = Math.floor(from / CYCLE_BEATS); cyc <= Math.floor(to / CYCLE_BEATS); cyc++) {
      for (const s of this.timeline) {
        const abs = cyc * CYCLE_BEATS + s.at;
        if (abs > from && abs <= to) this.strike(s, abs, ev);
      }
    }
    const local = c.runBeat - Math.floor(c.runBeat / CYCLE_BEATS) * CYCLE_BEATS;
    this.telegraph = this.timeline.some((s) => local >= s.first - 1 && local < s.first && s.at === s.first);
  }

  private strike(s: Step, abs: number, ev: BossEvents): void {
    const a = s.attack;
    if (s.kind === 'aimed') ev.shots.push({ offset: 0, speed: a.speed ?? 84, dmg: a.dmg ?? 4 });
    else if (s.kind === 'fan') {
      const n = a.n ?? 3;
      for (let i = 0; i < n; i++) ev.shots.push({ offset: ((i - (n - 1) / 2) * (a.spread ?? 0.6)) / (n - 1), speed: a.speed ?? 76, dmg: a.dmg ?? 4 });
    } else if (s.kind === 'summon' && a.wave) ev.summon.push(a.wave);
    else if (s.kind === 'lunge') {
      this.lungeAt = abs;
      this.lungeLen = a.len ?? 3;
      this.lungeReach = a.reach ?? 60;
      this.lungeDmg = a.dmg ?? 8;
      ev.lunged = true;
    }
  }
}
