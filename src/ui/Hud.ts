import type Phaser from 'phaser';
import { BARRAGE_END, CYC, H, LATCH_START, W } from '../config';
import type { Mode } from '../types';

type BitmapText = Phaser.GameObjects.BitmapText;

export interface HudState {
  started: boolean;
  hp: number;
  mode: Mode;
  /** Position on the 20 s cycle bar, in seconds. */
  cyclePos: number;
  /** Position inside the current beat, 0..1 (drives the latch warning pulse). */
  beatFrac: number;
  /** True during the telegraphed ramp before the latch, with the beats left until the legs clamp. */
  warn: boolean;
  beatsToLatch: number;
}

export class Hud {
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly edge: Phaser.GameObjects.Graphics;
  private readonly kills: BitmapText;
  private readonly modeText: BitmapText;
  private readonly lessonText: BitmapText;
  private readonly levelText: BitmapText;
  private lessonLabel = '';
  private levelLabel = '';

  constructor(scene: Phaser.Scene, best: number) {
    const T = (x: number, y: number, s: string, tint = 0xffffff): BitmapText =>
      scene.add.bitmapText(x, y, 'px', s).setTint(tint).setScrollFactor(0).setDepth(21);
    this.bars = scene.add.graphics().setScrollFactor(0).setDepth(20);
    this.edge = scene.add.graphics().setScrollFactor(0).setDepth(19);
    T(6, 14, 'HULL');
    this.kills = T(314, 6, 'KILLS 0').setOrigin(1, 0);
    this.modeText = T(160, 15, '').setOrigin(0.5, 0);
    T(314, 14, 'BEST ' + best, 0x8c7aa0).setOrigin(1, 0);
    this.lessonText = T(6, 22, '');
    this.levelText = T(314, 22, '', 0x8c7aa0).setOrigin(1, 0);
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

  setKills(n: number): void {
    this.kills.setText('KILLS ' + n);
  }

  draw(s: HudState): void {
    const g = this.bars;
    const e = this.edge;
    g.clear();
    e.clear();
    g.fillStyle(0x14141e, 1).fillRect(5, 5, 62, 7).fillRect(99, 5, 122, 7);
    g.fillStyle(s.hp > 30 ? 0x5ad66f : 0xff3846, 1).fillRect(6, 6, Math.max(0, Math.round((60 * s.hp) / 100)), 5);
    const bw = 120;
    const a = Math.round((bw * BARRAGE_END) / CYC);
    const l = Math.round((bw * LATCH_START) / CYC);
    g.fillStyle(0xff3846, 1).fillRect(100, 6, a, 5);
    g.fillStyle(0x4a5470, 1).fillRect(100 + a, 6, l - a, 5);
    g.fillStyle(0xff9628, 1).fillRect(100 + l, 6, bw - l, 5);
    g.fillStyle(0xffffff, 1).fillRect(100 + Math.round((bw * s.cyclePos) / CYC) - 1, 3, 2, 11);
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
