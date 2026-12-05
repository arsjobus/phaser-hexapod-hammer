import Phaser from 'phaser';
import { H, W } from '../config';
import { equipped, gearOf, isUnlocked, unlockHint, validateGear, type GearItem, type GearKind } from '../data/gear';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { flushSave, getSave, markDirty, resetSave } from '../systems/save';
import { Menu, type MenuItem } from '../ui/Menu';

type BitmapText = Phaser.GameObjects.BitmapText;

interface Row {
  kind: GearKind;
  title: string;
  y: number;
  w: number;
  pitch: number;
}
const ROWS: readonly Row[] = [
  { kind: 'skin', title: 'WALKER SKIN: HULL AND LEGS', y: 22, w: 58, pitch: 62 },
  { kind: 'barrage', title: 'BARRAGE PATTERN', y: 51, w: 58, pitch: 62 },
  { kind: 'turret', title: 'TURRET', y: 80, w: 96, pitch: 105 },
];

/**
 * The Armory (Phase 8): equip any unlocked turret, walker skin (hull and legs together) and barrage pattern. The walking hexapod behind the panel shows
 * the choice at once. Locked items can be highlighted to read how to unlock them. ERASE SAVE needs two presses.
 */
export class ArmoryScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;
  private entries: { kind: GearKind; item: GearItem }[] = [];
  private name!: BitmapText;
  private blurb!: BitmapText;
  private state!: BitmapText;
  private armed = false;

  constructor() {
    super('Armory');
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    validateGear();
    this.armed = false;
    this.backdrop = new Backdrop(this, undefined, { people: 4, vehicles: [] });
    this.pad = new PadInput(this);
    this.add.rectangle(0, 0, W, 100, 0x0b0614, 0.78).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.add.rectangle(166, 102, 152, 24, 0x0b0614, 0.78).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.add.bitmapText(W / 2, 3, 'px', 'ARMORY').setOrigin(0.5, 0).setScale(2).setTint(0xff9628).setDepth(31);

    const items: MenuItem[] = [];
    this.entries = [];
    for (const row of ROWS) {
      this.add.bitmapText(8, row.y - 7, 'px', row.title).setTint(0x8c7aa0).setDepth(31);
      const list = gearOf(row.kind);
      const x0 = W / 2 - ((list.length - 1) * row.pitch) / 2;
      list.forEach((item, i) => {
        this.entries.push({ kind: row.kind, item });
        items.push({
          label: item.name,
          sub: () => (this.isEquipped(row.kind, item) ? 'EQUIPPED' : isUnlocked(item) ? 'OWNED' : 'LOCKED'),
          rect: { x: x0 + i * row.pitch, y: row.y, w: row.w, h: 20 },
          onSelect: () => this.equip(row.kind, item),
        });
      });
    }
    items.push({ label: 'BACK', rect: { x: 242, y: 130, w: 136, h: 13 }, onSelect: () => this.scene.start('Start') });
    items.push({ label: () => (this.armed ? 'SURE? PRESS AGAIN' : 'ERASE SAVE'), rect: { x: 242, y: 146, w: 136, h: 13 }, onSelect: () => this.erase() });
    this.menu = new Menu(this, items, { depth: 40, onCancel: () => this.scene.start('Start'), onChange: (i) => this.show(i) });
    bindGlobalKeys(this);

    this.name = this.add.bitmapText(170, 104, 'px', '').setTint(0xffd25a).setDepth(31);
    this.blurb = this.add.bitmapText(170, 112, 'px', '').setTint(0xffffff).setDepth(31);
    this.state = this.add.bitmapText(170, 120, 'px', '').setDepth(31);
    this.add.bitmapText(W / 2, H - 9, 'px', 'ARROWS CHOOSE   ENTER OR CLICK EQUIPS   ESC BACK').setOrigin(0.5, 0).setTint(0xb8c0d8).setDepth(31);
    this.show(0);
  }

  private isEquipped(kind: GearKind, item: GearItem): boolean {
    return isUnlocked(item) && equipped()[kind].id === item.id; // what is really in use, even if an old save names something now locked
  }

  /** Describe the highlighted item (the two buttons after the gear are not gear). */
  private show(i: number): void {
    if (this.armed) {
      this.armed = false;
      this.menu.refresh();
    }
    const e = this.entries[i];
    if (!e) {
      this.name.setText(i === this.entries.length ? 'BACK TO THE MENU' : 'WIPES EVERYTHING');
      this.blurb.setText(i === this.entries.length ? '' : 'LEVELS GEAR UPGRADES ACHIEVEMENTS');
      this.state.setText('');
      return;
    }
    this.name.setText(e.item.name);
    this.blurb.setText(e.item.blurb);
    if (!isUnlocked(e.item)) this.state.setText(unlockHint(e.item)).setTint(0xff9628);
    else this.state.setText(this.isEquipped(e.kind, e.item) ? 'EQUIPPED' : 'PRESS ENTER TO EQUIP').setTint(0x5ad66f);
  }

  private equip(kind: GearKind, item: GearItem): void {
    if (!isUnlocked(item)) return;
    getSave().loadout[kind] = item.id;
    markDirty();
    flushSave();
    this.backdrop.refreshGear();
    this.menu.refresh();
    this.show(this.menu.selected);
  }

  private erase(): void {
    if (!this.armed) {
      this.armed = true;
      this.menu.refresh();
      return;
    }
    resetSave();
    this.scene.restart();
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    handleGlobalPad(this, pf);
    this.menu.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
