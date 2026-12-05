import Phaser from 'phaser';
import { H, W } from '../config';
import { ACHIEVEMENTS, earned, validateAchievements } from '../data/achievements';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { Menu } from '../ui/Menu';

const ROWS = 8;
const ROW_H = 15;

/** The achievement gallery (Phase 8): every achievement with how to earn it; earned ones are lit, locked ones dim. */
export class AchievementsScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;

  constructor() {
    super('Achievements');
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    validateAchievements();
    this.backdrop = new Backdrop(this, undefined, { people: 8, vehicles: ['ambulance'] });
    this.pad = new PadInput(this);
    this.add.rectangle(0, 0, W, H, 0x0b0614, 0.82).setOrigin(0).setScrollFactor(0).setDepth(30);
    const got = ACHIEVEMENTS.filter((a) => earned(a.id)).length;
    this.add.bitmapText(W / 2, 4, 'px', `ACHIEVEMENTS ${got}/${ACHIEVEMENTS.length}`).setOrigin(0.5, 0).setScale(2).setTint(0xff9628).setDepth(31);
    ACHIEVEMENTS.forEach((a, i) => {
      const x = 10 + Math.floor(i / ROWS) * 158;
      const y = 24 + (i % ROWS) * ROW_H;
      const on = earned(a.id);
      this.add.rectangle(x, y + 1, 4, 4, on ? 0xffd25a : 0x3a3050).setOrigin(0).setDepth(31);
      this.add.bitmapText(x + 8, y, 'px', a.name).setTint(on ? 0xffd25a : 0x8c7aa0).setDepth(31);
      this.add.bitmapText(x + 8, y + 7, 'px', a.desc).setTint(on ? 0xffffff : 0x6a6080).setDepth(31);
    });
    const back = (): void => {
      this.scene.start('Start');
    };
    this.menu = new Menu(this, [{ label: 'RETURN TO MAIN MENU', onSelect: back }], { x: W / 2, y: H - 28, w: 120, h: 20, depth: 40, onCancel: back });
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
