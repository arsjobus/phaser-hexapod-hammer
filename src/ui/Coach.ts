import type Phaser from 'phaser';
import { W } from '../config';
import type { Lesson } from '../data/curriculum';

type BitmapText = Phaser.GameObjects.BitmapText;

/**
 * One line of coaching under the HUD. Shows the current lesson's tip for the bars it is scheduled on
 * (tips are keyed to bars of the cycle, so they line up with the music), and short toasts such as
 * "HULL REPAIRED". A toast wins over a tip while it lasts.
 */
export class Coach {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly text: BitmapText;
  private toast = '';
  private toastLeft = 0;
  private toastTint = 0x5ad66f;

  constructor(scene: Phaser.Scene) {
    this.bg = scene.add.rectangle(W / 2, 35, W, 9, 0x0b0614, 0.5).setScrollFactor(0).setDepth(20).setVisible(false);
    this.text = scene.add.bitmapText(W / 2, 32, 'px', '').setOrigin(0.5, 0).setScrollFactor(0).setDepth(21);
  }

  /** Show a short message for `secs` seconds. */
  say(text: string, secs = 2, tint = 0x5ad66f): void {
    this.toast = text;
    this.toastLeft = secs;
    this.toastTint = tint;
  }

  update(dt: number, lesson: Lesson, barInCycle: number): void {
    this.toastLeft = Math.max(0, this.toastLeft - dt);
    let line = '';
    let tint = 0xffffff;
    if (this.toastLeft > 0) {
      line = this.toast;
      tint = this.toastTint;
    } else {
      const tip = lesson.tips.find((t) => barInCycle >= t.bar && barInCycle < t.bar + (t.bars ?? 2));
      if (tip) {
        line = tip.text;
        tint = 0xffe9a8;
      }
    }
    this.text.setText(line).setTint(tint);
    this.bg.setVisible(line !== '');
  }

  hide(): void {
    this.text.setText('');
    this.bg.setVisible(false);
  }
}
