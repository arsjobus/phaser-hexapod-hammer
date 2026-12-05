import Phaser from 'phaser';
import { H, W } from '../config';
import { PadInput } from '../systems/gamepad';
import { handleGlobalPad } from '../systems/menuInput';
import { Menu } from '../ui/Menu';
import { SettingsPanel } from '../ui/SettingsPanel';

export interface PauseData {
  onResume: () => void;
  onQuit: () => void;
}

/**
 * The pause overlay (Phase 7.6). The main scene is paused underneath it (its update loop, animations and timers stop and
 * the music is paused), this scene draws on top: CONTINUE, SETTINGS (Phase 9) or MAIN MENU, with the mouse or a finger, the
 * keyboard (ESC continues) or a pad (Start / A continue, B continues). SETTINGS swaps the buttons for the settings list and
 * ESC / BACK brings them back.
 */
export class PauseScene extends Phaser.Scene {
  private menu?: Menu;
  private panel?: SettingsPanel;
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
    this.panel = undefined;
    this.shade = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.62).setOrigin(0).setDepth(30);
    this.texts = [this.label(W / 2, 40, 'PAUSED', 3, 0xffd25a), this.label(W / 2, 68, 'MUSIC AND SOUND ARE PAUSED TOO', 1, 0xb8c0d8)];
    this.pad = new PadInput(this);
    this.menu = new Menu(
      this,
      [
        { label: 'CONTINUE', onSelect: () => d.onResume() },
        { label: 'SETTINGS', onSelect: () => this.openSettings() },
        { label: 'MAIN MENU', onSelect: () => d.onQuit() },
      ],
      { x: 160, y: 82, w: 144, h: 18, gap: 6, depth: 40, onCancel: () => d.onResume() },
    );
  }

  private openSettings(): void {
    this.menu?.setVisible(false);
    for (const t of this.texts) t.setVisible(false);
    this.shade?.setFillStyle(0x0b0614, 0.9);
    this.panel = new SettingsPanel(this, { depth: 50, onBack: () => this.closeSettings(), onEraseSave: () => this.data0.onQuit() });
  }

  private closeSettings(): void {
    this.panel?.destroy();
    this.panel = undefined;
    this.shade?.setFillStyle(0x0b0614, 0.62);
    for (const t of this.texts) t.setVisible(true);
    this.menu?.setVisible(true);
  }

  private label(x: number, y: number, s: string, scale: number, tint: number): Phaser.GameObjects.BitmapText {
    return this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setDepth(31);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    if (this.panel) {
      if (handleGlobalPad(this, pf)) this.panel.refresh();
      this.panel.update(dt, pf);
    } else this.menu?.update(dt, pf);
  }
}
