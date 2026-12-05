import type Phaser from 'phaser';
import { BARRAGE_END, CYC, H, HULL_MAX, LATCH_START, LEG_MAX, W } from '../config';
import type { Mode } from '../types';

type BitmapText = Phaser.GameObjects.BitmapText;

/** The boss bar at the bottom of the screen. */
export interface BossHud {
  name: string;
  /** 0..1 */
  frac: number;
  /** Plating open (latch / barrage): full damage. */
  exposed: boolean;
  mini: boolean;
}

export interface HudState {
  started: boolean;
  hp: number;
  /** Shield points, the capacity (upgrade perks raise it) and whether it is recharging right now. */
  shield: number;
  shieldMax: number;
  recharging: boolean;
  /** Scene time in ms (for the blink of an empty shield). */
  time: number;
  mode: Mode;
  /** Position on the 20 s cycle bar, in seconds. */
  cyclePos: number;
  /** Position inside the current beat, 0..1 (drives the latch warning pulse). */
  beatFrac: number;
  /** True during the telegraphed ramp before the latch, with the beats left until the legs clamp. */
  warn: boolean;
  beatsToLatch: number;
  /** The pace lever, 0 (full brake) .. 1 (full push), 0.5 = anchor. */
  lever: number;
  /** Phase 9: gun heat 0..1, whether the light cannon is locked by overheating, and the wounds (0..LEG_MAX) on the six legs. */
  heat: number;
  overheated: boolean;
  legs: readonly number[];
  /** 0..1: a red pulse on the screen edge right after the hull was hit. */
  hurt: number;
}

export class Hud {
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly edge: Phaser.GameObjects.Graphics;
  private readonly kills: BitmapText;
  private readonly modeText: BitmapText;
  private readonly lessonText: BitmapText;
  private readonly levelText: BitmapText;
  private readonly bossName: BitmapText;
  private readonly bossState: BitmapText;
  private readonly rescueText: BitmapText;
  private readonly heatText: BitmapText;
  private rescueLabel = '';
  private boss: BossHud | null = null;
  private lessonLabel = '';
  private levelLabel = '';

  constructor(scene: Phaser.Scene, best: number) {
    const T = (x: number, y: number, s: string, tint = 0xffffff): BitmapText =>
      scene.add.bitmapText(x, y, 'px', s).setTint(tint).setScrollFactor(0).setDepth(21);
    this.bars = scene.add.graphics().setScrollFactor(0).setDepth(20);
    this.edge = scene.add.graphics().setScrollFactor(0).setDepth(19);
    T(70, 3, 'SHIELD', 0x4ae8ff);
    T(70, 10, 'HULL', 0x5ad66f);
    this.heatText = T(70, 17, 'HEAT', 0xffb060);
    this.kills = T(314, 6, 'ENEMY DOWNS 0').setOrigin(1, 0);
    this.modeText = T(160, 15, '').setOrigin(0.5, 0);
    T(314, 14, 'BEST ' + best, 0x8c7aa0).setOrigin(1, 0);
    this.lessonText = T(6, 24, '');
    this.levelText = T(314, 22, '', 0x8c7aa0).setOrigin(1, 0);
    this.bossName = T(160, 160, '').setOrigin(0.5, 0).setVisible(false);
    this.bossState = T(244, 168, '').setVisible(false);
    // Pace gauge (Phase 7.6): BRAKE <-> PUSH under the cycle bar.
    T(104, 23, 'BRAKE', 0x4ae8ff);
    T(194, 23, 'PUSH', 0xff9628);
    this.rescueText = T(6, 44, '', 0x5ad66f).setVisible(false);
  }

  /** Lesson badge under the hull bar, e.g. "INTRO DRONES" (green), "PRACTICE FULL PATROL" (yellow), "MASTERY" (red). */
  setLesson(label: string, tint: number): void {
    if (label === this.lessonLabel) return;
    this.lessonLabel = label;
    this.lessonText.setText(label).setTint(tint);
  }

  /** Level and cycle progress under BEST, e.g. "LV 3  CYCLE 2/6". */
  setLevel(label: string): void {
    if (label === this.levelLabel) return;
    this.levelLabel = label;
    this.levelText.setText(label);
  }

  /** Show the boss bar for this boss, or hide it with null. */
  setBoss(b: BossHud | null): void {
    this.boss = b;
    this.bossName.setVisible(b !== null);
    this.bossState.setVisible(b !== null);
    if (b) {
      this.bossName.setText(`${b.mini ? 'MINI-BOSS' : 'BOSS'} ${b.name}`).setTint(b.mini ? 0xff9628 : 0xff3846);
      this.bossState.setText(b.exposed ? 'EXPOSED!' : 'ARMORED').setTint(b.exposed ? 0xffd25a : 0x8c7aa0);
    }
  }

  /** `RESCUED n` under the coach line, once the first pocket has shown up. */
  setRescue(n: number, seen: number): void {
    const label = seen > 0 ? `RESCUED ${n}` : '';
    if (label === this.rescueLabel) return;
    this.rescueLabel = label;
    this.rescueText.setText(label).setVisible(label !== '');
  }

  setKills(n: number): void {
    this.kills.setText('ENEMY DOWNS ' + n);
  }

  draw(s: HudState): void {
    const g = this.bars;
    const e = this.edge;
    g.clear();
    e.clear();
    g.fillStyle(0x14141e, 1).fillRect(5, 3, 62, 6).fillRect(5, 10, 62, 6).fillRect(5, 17, 62, 5).fillRect(99, 5, 122, 7);
    // Shield (cyan; flashes white while it recharges, the frame blinks red when it is all the way down) over the hull bar.
    const down = s.shield <= 0;
    if (down && Math.floor(s.time / 180) % 2 === 0) g.fillStyle(0xff3846, 1).fillRect(5, 3, 62, 1).fillRect(5, 8, 62, 1).fillRect(5, 3, 1, 6).fillRect(66, 3, 1, 6);
    g.fillStyle(s.recharging && Math.floor(s.time / 90) % 2 === 0 ? 0xe8ffff : 0x4ae8ff, 1).fillRect(6, 4, Math.max(0, Math.round((60 * s.shield) / s.shieldMax)), 4);
    g.fillStyle(s.hp > 30 ? 0x5ad66f : 0xff3846, 1).fillRect(6, 11, Math.max(0, Math.round((60 * s.hp) / HULL_MAX)), 4);
    // Heat (Phase 9): cool blue-white, then orange, then red; the whole bar blinks and the label says so while the gun is locked.
    const hot = s.overheated;
    const blink = Math.floor(s.time / 120) % 2 === 0;
    g.fillStyle(hot ? (blink ? 0xff3846 : 0x7a1a24) : s.heat > 0.75 ? 0xff5a30 : s.heat > 0.45 ? 0xff9628 : 0x7ac8ff, 1).fillRect(6, 18, Math.max(0, Math.round(60 * s.heat)), 3);
    g.fillStyle(0xffffff, 0.5).fillRect(6 + Math.round(60 * 0.4), 17, 1, 5); // the mark an overheated gun has to cool to
    this.heatText.setText(hot ? 'HOT!' : 'HEAT').setTint(hot ? (blink ? 0xff3846 : 0xffd25a) : 0xffb060);
    // Legs (Phase 9): six pips, rear to front. Green = sound, yellow / orange = wounded, red = crippled.
    s.legs.forEach((w, i) => {
      g.fillStyle(0x14141e, 1).fillRect(95 + i * 6, 17, 5, 5);
      g.fillStyle(w <= 0 ? 0x5ad66f : w === 1 ? 0xffd25a : w < LEG_MAX ? 0xff9628 : 0xff3846, 1).fillRect(96 + i * 6, 18, 3, 3);
    });
    if (s.hurt > 0) e.fillStyle(0xff2030, 0.45 * s.hurt).fillRect(0, 0, W, 5).fillRect(0, H - 5, W, 5).fillRect(0, 0, 5, H).fillRect(W - 5, 0, 5, H);
    const bw = 120;
    const a = Math.round((bw * BARRAGE_END) / CYC);
    const l = Math.round((bw * LATCH_START) / CYC);
    g.fillStyle(0xff3846, 1).fillRect(100, 6, a, 5);
    g.fillStyle(0x4a5470, 1).fillRect(100 + a, 6, l - a, 5);
    g.fillStyle(0xff9628, 1).fillRect(100 + l, 6, bw - l, 5);
    g.fillStyle(0xffffff, 1).fillRect(100 + Math.round((bw * s.cyclePos) / CYC) - 1, 3, 2, 11);
    // Pace gauge: a bar from blue (brake) through grey to orange (push) with a marker at the lever.
    g.fillStyle(0x14141e, 1).fillRect(129, 23, 62, 6);
    g.fillStyle(0x2a6a8a, 1).fillRect(130, 24, 30, 4);
    g.fillStyle(0x8a4a1a, 1).fillRect(160, 24, 30, 4);
    g.fillStyle(0xffffff, 1).fillRect(130 + Math.round(Math.max(0, Math.min(1, s.lever)) * 58), 22, 2, 8);
    if (this.boss) {
      const b = this.boss;
      g.fillStyle(0x14141e, 1).fillRect(79, 167, 162, 6);
      g.fillStyle(b.exposed ? 0xffd25a : b.mini ? 0xff9628 : 0xff3846, 1).fillRect(80, 168, Math.max(0, Math.round(160 * b.frac)), 4);
    }
    if (!s.started) {
      this.modeText.setText('');
      return;
    }
    if (s.mode === 'latch') {
      const pulse = 0.12 + 0.18 * Math.max(0, Math.cos(s.beatFrac * Math.PI * 2));
      e.fillStyle(0xff2030, pulse).fillRect(0, 0, W, 3).fillRect(0, H - 3, W, 3).fillRect(0, 0, 3, H).fillRect(W - 3, 0, 3, H);
      this.modeText.setText('LATCHING ' + (CYC - s.cyclePos).toFixed(1)).setTint(0xff9628);
    } else if (s.mode === 'barrage') {
      this.modeText.setText('FIRE!!! ' + (BARRAGE_END - s.cyclePos).toFixed(1)).setTint(0xff3846);
    } else if (s.warn) {
      // Telegraphed ramp: a countdown in beats and a soft pulse on the edges, one bar before the legs clamp.
      const pulse = 0.05 + 0.1 * Math.max(0, Math.cos(s.beatFrac * Math.PI * 2));
      e.fillStyle(0xff9628, pulse).fillRect(0, 0, W, 2).fillRect(0, H - 2, W, 2).fillRect(0, 0, 2, H).fillRect(W - 2, 0, 2, H);
      this.modeText.setText('LATCH IN ' + Math.max(1, Math.ceil(s.beatsToLatch))).setTint(0xff9628);
    } else this.modeText.setText('BARRAGE IN ' + (CYC - s.cyclePos).toFixed(1)).setTint(0xb8c0d8);
  }
}
