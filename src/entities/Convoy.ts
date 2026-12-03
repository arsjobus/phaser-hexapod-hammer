import Phaser from 'phaser';
import { CONVOY_GAP, CONVOY_LAG, CONVOY_MAX_BUBBLES, CONVOY_SPEECH_BUBBLES, GY, W } from '../config';
import { CHEERS, VEHICLES, type CheerKind, type ConvoyDef } from '../data/convoy';

/** One frame of the world, as the convoy needs it. */
export interface ConvoyInput {
  dt: number;
  /** Scene time in ms. */
  time: number;
  /** Hexapod screen x. */
  hexX: number;
  /** Current world scroll speed (people walk and wheels roll in proportion). */
  scroll: number;
  /** Legs planted: the convoy halts and huddles together. */
  planted: boolean;
  /** Pixel-perfect mode: draw on whole pixels. */
  snap: boolean;
  /** The terrain: screen y of the ground at a screen x (Phase 7.6). Omit on flat ground. */
  groundAt?: (x: number) => number;
}

const TINTS = [0xffffff, 0xffd9a8, 0xa8d8ff, 0xffa8b8, 0xb8ffa8, 0xe0b8ff, 0xfff2a0, 0xa8ffe8] as const;
const STAND = 6;
const CHEER_A = 7;
const DUCK = 8;
const CHEER_B = 9;
const WALK_SPEED = 72; // SCROLL_SPEED: the walk animation runs at its normal rate at this scroll speed

interface Member {
  sprite: Phaser.GameObjects.Sprite;
  person: boolean;
  /** Distance of the member's centre behind the front of the convoy, px. */
  back: number;
  /** Own sway so the group does not march in step. */
  phase: number;
  cheer: number;
  duck: number;
  moving: boolean;
  /** Extra x offset that melts away: a rescued survivor runs in from where it was, the others shuffle back to make room. */
  slide: number;
}

interface Bubble {
  box: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.BitmapText;
  who: Member;
  w: number;
  age: number;
  life: number;
}

/**
 * The people the hexapod is protecting (Phase 7.5): a handful of tiny people and, on escort missions, military
 * vehicles, trailing behind it. The convoy keeps its distance from the hexapod (easing after its A/D nudges), walks
 * while the world scrolls, halts and huddles while the hexapod is planted, and every now and then cheers in a speech
 * bubble: on a kill, on a mini-boss or boss going down, when the barrage opens up, at a level clear. They duck and
 * cry for help when the shield breaks. The convoy is scenery with feelings: nothing in it can be hurt, because the
 * point is that nothing gets past the hexapod.
 */
export class Convoy {
  private readonly members: Member[] = [];
  private bubbles: Bubble[] = [];
  private lead: number;
  private huddle = 0;
  private nextAmbient = 6 + Math.random() * 4;
  private quiet = 0;
  private lastKill = -9;

  constructor(
    private readonly scene: Phaser.Scene,
    def: ConvoyDef,
    hexX: number,
  ) {
    this.lead = hexX - CONVOY_GAP;
    // Layout, front to back: people and vehicles interleaved, the first people right behind the hexapod.
    const groups = def.vehicles.length + 1;
    let placed = 0;
    let cursor = 0;
    const addPerson = (): void => {
      const s = scene.add.sprite(0, GY, 'convoy_people', STAND).setOrigin(0.5, 1).setDepth(5.05).setTint(TINTS[this.members.length % TINTS.length]);
      this.members.push({ sprite: s, person: true, back: cursor + 3, phase: Math.random() * 6.28, cheer: 0, duck: 0, moving: false, slide: 0 });
      cursor += 6 + (this.members.length % 3 === 0 ? 1 : 0);
    };
    for (let g = 0; g < groups; g++) {
      const n = Math.round(((g + 1) * def.people) / groups) - placed;
      for (let i = 0; i < n; i++) addPerson();
      placed += n;
      if (g < def.vehicles.length) {
        const v = VEHICLES[def.vehicles[g]];
        cursor += 2;
        const s = scene.add.sprite(0, GY, v.key, 0).setOrigin(0.5, 1).setDepth(5.02).play(v.key);
        this.members.push({ sprite: s, person: false, back: cursor + v.frame[0] / 2, phase: Math.random() * 6.28, cheer: 0, duck: 0, moving: true, slide: 0 });
        cursor += v.frame[0] + 3;
      }
    }
    this.place(0, false, 0);
  }

  /** Screen x of the front of the convoy (right behind the hexapod). */
  get leadX(): number {
    return this.lead;
  }

  /**
   * A rescued survivor joins the people at the FRONT of the convoy, right behind the hexapod (Phase 7.6). It arrives from
   * screen `x`, runs into its place, and everybody behind it shuffles back one step.
   */
  join(x: number, tint: number): void {
    const SPACING = 6;
    for (const m of this.members) {
      m.back += SPACING;
      m.slide += SPACING; // keeps them where they stand; the slide melts away so they walk back
    }
    const s = this.scene.add.sprite(x, GY, 'convoy_people', STAND).setOrigin(0.5, 1).setDepth(5.05).setTint(tint);
    this.members.unshift({ sprite: s, person: true, back: 3, phase: Math.random() * 6.28, cheer: 1.2, duck: 0, moving: false, slide: x - (this.lead - 3) });
    this.cheer('win');
  }

  /** Cheer: everyone nearby hops, and one or two of them say something. Strong cheers (bosses, level clear) are louder. */
  cheer(kind: CheerKind, strong = false): void {
    if (this.members.length === 0) return;
    if (kind === 'kill') {
      // Kills come in streams: only an occasional one gets a bubble.
      if (this.quiet > 0 || this.lastKill < 3) return;
      this.lastKill = 0;
    }
    const lines = CHEERS[kind];
    const hop = kind === 'scared' ? 0 : strong ? 2.2 : 0.9;
    const duck = kind === 'scared' ? 1.3 : 0;
    const eager = this.members.filter((m) => m.person || strong);
    const picks = Phaser.Utils.Array.Shuffle([...eager]).slice(0, strong ? 2 : 1);
    for (const m of this.members) {
      if (kind === 'scared') m.duck = Math.max(m.duck, duck * (0.7 + Math.random() * 0.6));
      else if (strong || Math.random() < 0.5) m.cheer = Math.max(m.cheer, hop * (0.7 + Math.random() * 0.5));
    }
    picks.forEach((m, i) => this.say(m, lines[Math.floor(Math.random() * lines.length)], i * 0.25));
    if (kind !== 'ambient') this.quiet = 1.2;
  }

  private say(who: Member, text: string, delay: number): void {
    if (!CONVOY_SPEECH_BUBBLES) return;
    if (this.bubbles.length >= CONVOY_MAX_BUBBLES || this.bubbles.some((b) => b.who === who)) return;
    const w = text.length * 4 + 5;
    // Never stack two bubbles on top of each other: a speaker whose bubble would overlap another one stays quiet.
    const bx = Phaser.Math.Clamp(who.sprite.x - 4, 2, W - w - 2);
    if (this.bubbles.some((b) => Math.abs(b.box.x - bx) < (b.w + w) / 2 + 2)) return;
    const box = this.scene.add.graphics().setDepth(12).setPosition(bx, who.sprite.y - who.sprite.height - 14);
    box.fillStyle(0x14141e, 1).fillRect(1, 0, w - 2, 9).fillRect(0, 1, w, 7);
    box.fillStyle(0xffffff, 1).fillRect(2, 1, w - 4, 7).fillRect(1, 2, w - 2, 5);
    box.fillStyle(0x14141e, 1).fillTriangle(4, 9, 8, 9, 5, 13);
    box.fillStyle(0xffffff, 1).fillTriangle(5, 8, 7, 8, 5, 11);
    const label = this.scene.add.bitmapText(0, 0, 'px', text).setTint(0x14141e).setDepth(12.1);
    this.bubbles.push({ box, text: label, who, w, age: -delay, life: 1.9 });
    box.setVisible(delay <= 0);
    label.setVisible(delay <= 0);
  }

  /** Move the lead point toward the hexapod and put every member where it belongs. */
  private place(time: number, snap: boolean, scroll: number, groundAt?: (x: number) => number): void {
    const spread = 1 - this.huddle * 0.18;
    for (const m of this.members) {
      const sway = m.person && scroll > 4 ? Math.sin(time / 420 + m.phase) * 1.2 : 0;
      const hop = m.cheer > 0 && Math.floor(time / 110 + m.phase) % 2 === 0 ? -1 : 0;
      let x = this.lead - m.back * spread + sway + m.slide;
      let y = (groundAt ? groundAt(x) : GY) + hop;
      if (snap) {
        x = Math.round(x);
        y = Math.round(y);
      }
      m.sprite.setPosition(x, y);
      // Vehicles lie on the slope under them.
      if (!m.person && groundAt) m.sprite.setRotation(Math.atan2(groundAt(x + 8) - groundAt(x - 8), 16));
    }
  }

  update(i: ConvoyInput): void {
    const { dt } = i;
    this.quiet = Math.max(0, this.quiet - dt);
    this.lastKill += dt;
    this.huddle += ((i.planted ? 1 : 0) - this.huddle) * Math.min(1, dt * 4);
    this.lead += (i.hexX - CONVOY_GAP - this.lead) * Math.min(1, dt * CONVOY_LAG);
    const moving = i.scroll > 4 && !i.planted;
    const rate = Phaser.Math.Clamp(i.scroll / WALK_SPEED, 0.3, 1.6);
    for (const m of this.members) {
      m.cheer = Math.max(0, m.cheer - dt);
      m.slide *= Math.exp(-dt * 5);
      if (Math.abs(m.slide) < 0.05) m.slide = 0;
      m.duck = Math.max(0, m.duck - dt);
      const s = m.sprite;
      if (m.person) {
        if (m.duck > 0) {
          s.anims.stop();
          s.setFrame(DUCK);
          m.moving = false;
        } else if (m.cheer > 0) {
          s.anims.stop();
          s.setFrame(Math.floor(i.time / 110 + m.phase) % 2 === 0 ? CHEER_A : CHEER_B);
          m.moving = false;
        } else if (moving) {
          if (!m.moving) {
            s.anims.play('person_walk');
            m.moving = true;
          }
          s.anims.timeScale = rate * (0.9 + 0.2 * Math.sin(m.phase));
        } else if (m.moving || s.frame.name !== String(STAND)) {
          s.anims.stop();
          s.setFrame(STAND);
          m.moving = false;
        }
      } else if (moving) {
        if (s.anims.isPaused) s.anims.resume();
        s.anims.timeScale = rate;
      } else if (!s.anims.isPaused) s.anims.pause();
    }
    this.place(i.time, i.snap, i.scroll, i.groundAt);

    // Now and then somebody says thank you.
    if (this.members.length > 0) {
      this.nextAmbient -= dt;
      if (this.nextAmbient <= 0) {
        this.nextAmbient = 9 + Math.random() * 7;
        if (this.quiet <= 0) this.cheer('ambient');
      }
    }

    // Bubbles follow their speaker, drift up a little and fade out.
    for (const b of this.bubbles) {
      b.age += dt;
      const on = b.age >= 0;
      b.box.setVisible(on);
      b.text.setVisible(on);
      const s = b.who.sprite;
      const rise = Math.min(3, Math.max(0, b.age) * 4);
      let x = Phaser.Math.Clamp(s.x - 4, 2, W - b.w - 2);
      let y = s.y - s.height - 14 - rise - (b.who.cheer > 0 ? 1 : 0);
      if (i.snap) {
        x = Math.round(x);
        y = Math.round(y);
      }
      b.box.setPosition(x, y);
      b.text.setPosition(x + 3, y + 2);
      const a = Phaser.Math.Clamp((b.life - b.age) / 0.3, 0, 1);
      b.box.setAlpha(a);
      b.text.setAlpha(a);
    }
    this.bubbles = this.bubbles.filter((b) => {
      if (b.age < b.life) return true;
      b.box.destroy();
      b.text.destroy();
      return false;
    });
  }

  /** Remove every sprite and bubble (the level select rebuilds the convoy for each level it previews). */
  destroy(): void {
    for (const m of this.members) m.sprite.destroy();
    this.members.length = 0;
    for (const b of this.bubbles) {
      b.box.destroy();
      b.text.destroy();
    }
    this.bubbles = [];
  }

  get size(): number {
    return this.members.length;
  }
}
