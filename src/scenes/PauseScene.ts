import Phaser from 'phaser';
import { H, W } from '../config';
import { PadInput } from '../systems/gamepad';
import { handleGlobalPad } from '../systems/menuInput';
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
  private texts: Phaser.GameObjects.BitmapText[] = [];
  private shade?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Pause');
  }

  init(data: PauseData): void {
    this.data0 = data;
  }

  create(): void {
    const d = this.data0;
    this.shade = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.62).setOrigin(0).setDepth(30);
    this.texts = [this.label(W / 2, 59, 'PAUSED', 3, 0xffd25a)];
    this.pad = new PadInput(this);
    this.menu = new Menu(
      this,
      [
        { label: 'CONTINUE', onSelect: () => d.onResume() },
        { label: 'QUIT AND RETURN TO MAIN MENU', onSelect: () => d.onQuit() },
      ],
      { x: W / 2, y: 79, w: 144, h: 18, gap: 6, depth: 40, onCancel: () => d.onResume() },
    );
  }

  private label(x: number, y: number, s: string, scale: number, tint: number): Phaser.GameObjects.BitmapText {
    return this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setDepth(31);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    if (handleGlobalPad(this, pf)) this.menu?.refresh();
    this.menu?.update(dt, pf);
  }
}
