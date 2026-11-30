import type Phaser from 'phaser';
import { H, W } from '../config';
import type { BeatState } from '../systems/beatClock';
import type { ClockInfo } from '../systems/musicClock';

type BitmapText = Phaser.GameObjects.BitmapText;

const ms = (s: number): string => (s * 1000).toFixed(0);
const signed = (s: number): string => (s >= 0 ? '+' : '-') + ms(Math.abs(s));

/**
 * F2 debug overlay (Phase 5): shows what the music clock is doing so sync problems can be diagnosed on a
 * real device. A box flashes on every beat (bigger on accents) - if it lands before or after the sound, the
 * offset in the last rows needs calibrating (press C on the title screen).
 *
 *   effective latency = the output latency the browser reports + the calibrated offset
 */
export class DebugOverlay {
  private readonly rows: BitmapText[] = [];
  private readonly box: Phaser.GameObjects.Rectangle;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private frames: number[] = [];
  private shown = false;

  constructor(scene: Phaser.Scene) {
    this.bg = scene.add.rectangle(2, 46, 112, 62, 0x000000, 0.55).setOrigin(0).setScrollFactor(0).setDepth(40);
    for (let i = 0; i < 8; i++) this.rows.push(scene.add.bitmapText(5, 49 + i * 7, 'px', '').setTint(0xb8ffb0).setScrollFactor(0).setDepth(41));
    this.box = scene.add.rectangle(W - 14, H - 14, 8, 8, 0xffffff, 0).setScrollFactor(0).setDepth(41);
    this.setVisible(false);
  }

  get visible(): boolean {
    return this.shown;
  }

  toggle(): void {
    this.setVisible(!this.shown);
  }

  private setVisible(v: boolean): void {
    this.shown = v;
    this.bg.setVisible(v);
    this.box.setVisible(v);
    for (const r of this.rows) r.setVisible(v);
  }

  update(dtMs: number, b: BeatState, info: ClockInfo): void {
    if (!this.shown) return;
    this.frames.push(dtMs);
    if (this.frames.length > 60) this.frames.shift();
    const avg = this.frames.reduce((a, x) => a + x, 0) / this.frames.length;
    const max = Math.max(...this.frames);
    const lines = [
      `T ${b.t.toFixed(2)} BAR ${b.bar} BEAT ${b.beatInBar + 1}`,
      `CYCLE ${b.cycle} BAR ${b.barInCycle} ${b.mode.toUpperCase()}`,
      `CLOCK ${info.source.toUpperCase()}`,
      `OUT LATENCY ${ms(info.outputLatency)} MS`,
      `BASE LATENCY ${ms(info.baseLatency)} MS`,
      `OFFSET ${signed(info.offset)} MS`,
      `EFFECTIVE ${signed(info.outputLatency + info.offset)} MS`,
      `FRAME ${avg.toFixed(1)} MAX ${max.toFixed(0)} MS`,
    ];
    lines.forEach((l, i) => this.rows[i].setText(l));
    const pulse = Math.exp(-b.beatFrac * 6);
    this.box.setFillStyle(b.accent ? 0xffffff : 0x8c7aa0, pulse);
  }
}
