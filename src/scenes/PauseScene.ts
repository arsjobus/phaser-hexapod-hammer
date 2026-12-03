import Phaser from 'phaser';
import { H, W } from '../config';
import { PadInput } from '../systems/gamepad';
import { Menu } from '../ui/Menu';

export interface PauseData {
  onResume: () => void;
  onQuit: () => void;
}

/**
 * The pause overlay (Phase 7.6). The main scene is paused underneath it (its update loop, animations and timers stop and
 * the music is paused), this scene draws on top: CONTINUE or MAIN MENU, with the mouse or a finger, the keyboard (ESC
 * continues) or a pad (Start / A continue, B continues).
 */
export class PauseScene extends Phaser.Scene {
  private menu?: Menu;
  private pad!: PadInput;
  private data0!: PauseData;

  constructor() {
    super('Pause');
  }

  init(data: PauseData): void {
    this.data0 = data;
  }

  create(): void {
    const d = this.data0;
    this.add.rectangle(0, 0, W, H, 0x0b0614, 0.62).setOrigin(0).setDepth(30);
    this.label(W / 2, 46, 'PAUSED', 3, 0xffd25a);
    this.label(W / 2, 74, 'MUSIC AND SOUND ARE PAUSED TOO', 1, 0xb8c0d8);
    this.pad = new PadInput(this);
    this.menu = new Menu(
      this,
      [
        { label: 'CONTINUE', onSelect: () => d.onResume() },
        { label: 'MAIN MENU', onSelect: () => d.onQuit() },
      ],
      { x: 160, y: 92, w: 130, h: 13, gap: 3, depth: 40, onCancel: () => d.onResume() },
    );
  }

  private label(x: number, y: number, s: string, scale: number, tint: number): void {
    this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setDepth(31);
  }

  update(_time: number, delta: number): void {
    this.menu?.update(Math.min(delta, 50) / 1000, this.pad.poll());
  }
}
