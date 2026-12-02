import Phaser from 'phaser';
import { H, W } from '../config';
import { convoyLabel } from '../data/convoy';
import { LEVELS, levelCycles } from '../data/levels';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { unlockedLevels } from '../systems/progress';
import { Menu, type MenuItem } from '../ui/Menu';

type BitmapText = Phaser.GameObjects.BitmapText;

const COLS = 5;
const CARD_W = 58;
const CARD_H = 24;

/**
 * Level select (Phase 7.5): a grid of level cards (locked ones dimmed until the level before is cleared), with the
 * selected level's backdrop palette and convoy previewed behind the panel. It replaces the LEFT / RIGHT picker that
 * used to sit on the title card between levels. Mouse, touch, keyboard (arrows / WASD + ENTER) and pad all work.
 */
export class LevelSelectScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;
  private unlocked = 1;
  private name!: BitmapText;
  private blurb!: BitmapText;
  private mission!: BitmapText;
  private stats!: BitmapText;
  private shownLevel = -1;

  constructor() {
    super('LevelSelect');
  }

  create(data?: { focus?: number }): void {
    this.cameras.main.setRoundPixels(true);
    this.unlocked = unlockedLevels();
    const focus = Math.min(this.unlocked - 1, Math.max(0, Math.floor(data?.focus ?? this.unlocked - 1)));
    this.backdrop = new Backdrop(this);
    this.pad = new PadInput(this);
    this.shownLevel = -1;

    this.add.rectangle(0, 0, W, 121, 0x0b0614, 0.72).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.add.bitmapText(W / 2, 5, 'px', 'SELECT LEVEL').setOrigin(0.5, 0).setScale(2).setTint(0xff9628).setDepth(31);

    const items: MenuItem[] = LEVELS.map((def, i) => ({
      label: String(i + 1),
      scale: 2,
      sub: () => (i < this.unlocked ? def.name : 'LOCKED'),
      enabled: () => i < this.unlocked,
      rect: { x: 36 + (i % COLS) * 62, y: 22 + Math.floor(i / COLS) * (CARD_H + 4), w: CARD_W, h: CARD_H },
      onSelect: () => this.play(i),
    }));
    items.push({ label: 'BACK', rect: { x: 258, y: 124, w: 90, h: 13 }, onSelect: () => this.scene.start('Start') });
    this.menu = new Menu(this, items, { selected: focus, depth: 40, onCancel: () => this.scene.start('Start'), onChange: (i) => this.show(i) });
    bindGlobalKeys(this);

    this.name = this.add.bitmapText(W / 2, 79, 'px', '').setOrigin(0.5, 0).setScale(2).setTint(0xffd25a).setDepth(31);
    this.blurb = this.add.bitmapText(W / 2, 95, 'px', '').setOrigin(0.5, 0).setTint(0xb8c0d8).setDepth(31);
    this.mission = this.add.bitmapText(W / 2, 104, 'px', '').setOrigin(0.5, 0).setTint(0x5ad66f).setDepth(31);
    this.stats = this.add.bitmapText(W / 2, 113, 'px', '').setOrigin(0.5, 0).setTint(0x8c7aa0).setDepth(31);

    this.add.rectangle(0, H - 24, W, 24, 0x0b0614, 0.6).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.foot(H - 21, 'A D NUDGE   UP DOWN OR MOUSE AIM   PAD: LEFT STICK MOVE  RIGHT STICK AIM');
    this.foot(H - 12, 'ARROWS CHOOSE   ENTER OR CLICK PLAYS   ESC BACK   M MUTE   P PIXEL PERFECT');
    this.show(this.menu.selected);
  }

  private foot(y: number, s: string): void {
    this.add.bitmapText(W / 2, y, 'px', s).setOrigin(0.5, 0).setTint(0xb8c0d8).setDepth(31);
  }

  /** The selection moved: show that level's details and preview its palette and convoy. */
  private show(i: number): void {
    const def = LEVELS[i];
    if (!def || i === this.shownLevel) return;
    this.shownLevel = i;
    this.name.setText(def.name);
    this.blurb.setText(def.blurb);
    this.mission.setText(convoyLabel(def.convoy));
    this.stats.setText(`${levelCycles(def)} CYCLES   ${def.gates.length} GATES`);
    this.backdrop.setPalette(def.palette);
    this.backdrop.setConvoy(def.convoy);
  }

  private play(i: number): void {
    this.backdrop.cheer();
    this.scene.start('Main', { level: i });
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    handleGlobalPad(this, pf);
    this.menu.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
