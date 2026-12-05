import Phaser from 'phaser';
import { H, W } from '../config';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { SettingsPanel } from '../ui/SettingsPanel';

/** The settings screen of the start menu (Phase 9): the walking-hexapod backdrop under a dimmed panel (see ui/SettingsPanel). */
export class SettingsScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private panel!: SettingsPanel;
  private pad!: PadInput;

  constructor() {
    super('Settings');
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    this.backdrop = new Backdrop(this, undefined, { people: 3, vehicles: [] });
    this.pad = new PadInput(this);
    this.add.rectangle(0, 0, W, H, 0x0b0614, 0.8).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.panel = new SettingsPanel(this, { depth: 40, onBack: () => this.scene.start('Start') });
    this.add.bitmapText(W - 3, H - 9, 'px', 'V' + __VERSION__).setOrigin(1, 0).setTint(0x8c7aa0).setScrollFactor(0).setDepth(41);
    bindGlobalKeys(this, () => this.panel.refresh());
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    if (handleGlobalPad(this, pf)) this.panel.refresh();
    this.panel.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
