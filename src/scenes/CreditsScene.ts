import Phaser from 'phaser';
import { H, W } from '../config';
import { CREDITS, CREDITS_TAGLINE, CREDITS_THANKS, CREDITS_TITLE, validateCredits } from '../data/credits';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { Menu } from '../ui/Menu';

/** The credits (Phase 7.5): reached from the start menu, and BACK (button, ESC or pad B) returns to the start scene. */
export class CreditsScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;

  constructor() {
    super('Credits');
  }

  create(): void {
    validateCredits();
    this.cameras.main.setRoundPixels(true);
    this.backdrop = new Backdrop(this, undefined, { people: 8, vehicles: ['ambulance', 'truck'] });
    this.pad = new PadInput(this);
    this.add.rectangle(0, 0, W, H, 0x0b0614, 0.72).setOrigin(0).setScrollFactor(0).setDepth(30);
    const t = (y: number, s: string, scale: number, tint: number): void => {
      this.add.bitmapText(W / 2, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setDepth(31);
    };
    t(10, 'CREDITS', 3, 0xff9628);
    t(36, CREDITS_TITLE, 1, 0xffd25a);
    t(45, CREDITS_TAGLINE, 1, 0x5ad66f);
    CREDITS.forEach((c, i) => {
      t(58 + i * 16, c.role, 1, 0x8c7aa0);
      t(66 + i * 16, c.who, 1, 0xffffff);
    });
    t(58 + CREDITS.length * 16 + 4, CREDITS_THANKS, 1, 0xffd25a);
    const back = (): void => {
      this.scene.start('Start');
    };
    this.menu = new Menu(this, [{ label: 'RETURN TO MAIN MENU', onSelect: back }], { x: W / 2, y: H - 26, w: 120, h: 20, depth: 40, onCancel: back });
    bindGlobalKeys(this);
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    handleGlobalPad(this, pf);
    this.menu.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
