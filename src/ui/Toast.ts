import type Phaser from 'phaser';
import { W } from '../config';

type BitmapText = Phaser.GameObjects.BitmapText;

const PANEL_W = 156;
const PANEL_H = 19;
const REST_Y = 42; // below the HUD and the coach line
const IN = 0.25;
const HOLD = 2.8;
const OUT = 0.3;

/**
 * Achievement pop-ups (Phase 8): a small panel slides down from the top of the screen, stays a moment and slides away. Several
 * at once queue up and play one after another. It runs on `update(dt)` (not on tweens or timers) so it stops with the scene
 * when the game is paused and keeps running behind a results card. Drawn above every menu and card.
 */
export class Toast {
  private readonly box: Phaser.GameObjects.Rectangle;
  private readonly head: BitmapText;
  private readonly body: BitmapText;
  private readonly queue: { title: string; name: string }[] = [];
  private age = -1; // seconds into the current pop-up, -1 while idle

  constructor(scene: Phaser.Scene) {
    this.box = scene.add.rectangle(W / 2, REST_Y, PANEL_W, PANEL_H, 0x14102a, 0.94).setOrigin(0.5, 0).setStrokeStyle(1, 0xffd25a).setScrollFactor(0).setDepth(45).setVisible(false);
    this.head = scene.add.bitmapText(W / 2, REST_Y + 3, 'px', '').setOrigin(0.5, 0).setTint(0xffd25a).setScrollFactor(0).setDepth(46).setVisible(false);
    this.body = scene.add.bitmapText(W / 2, REST_Y + 10, 'px', '').setOrigin(0.5, 0).setScrollFactor(0).setDepth(46).setVisible(false);
  }

  /** Queue a pop-up: `title` is the small gold line, `name` the white one. */
  push(name: string, title = 'ACHIEVEMENT'): void {
    this.queue.push({ title, name });
  }

  update(dt: number): void {
    if (this.age < 0) {
      const next = this.queue.shift();
      if (!next) return;
      this.head.setText(next.title);
      this.body.setText(next.name);
      this.age = 0;
      this.show(true);
    }
    this.age += dt;
    if (this.age >= IN + HOLD + OUT) {
      this.age = -1;
      this.show(false);
      return;
    }
    const slide = this.age < IN ? this.age / IN : this.age > IN + HOLD ? 1 - (this.age - IN - HOLD) / OUT : 1;
    const y = Math.round(-PANEL_H - 2 + (REST_Y + PANEL_H + 2) * slide);
    this.box.setY(y);
    this.head.setY(y + 3);
    this.body.setY(y + 10);
  }

  private show(v: boolean): void {
    this.box.setVisible(v);
    this.head.setVisible(v);
    this.body.setVisible(v);
  }
}
