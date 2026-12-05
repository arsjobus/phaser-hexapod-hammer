import Phaser from 'phaser';
import { H, W } from '../config';
import { equipped, gearOf, isUnlocked, unlockHint, validateGear, type GearItem, type GearKind } from '../data/gear';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { flushSave, getSave, markDirty } from '../systems/save';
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
  { kind: 'skin', title: 'PAINT: HULL, LEGS AND GUN', y: 22, w: 58, pitch: 62 },
  { kind: 'barrage', title: 'BARRAGE PATTERN', y: 54, w: 58, pitch: 62 },
  { kind: 'turret', title: 'TURRET', y: 86, w: 96, pitch: 105 },
];

/**
 * The Armory (Phase 8): equip any unlocked turret, walker paint (hull, legs and gun) and barrage pattern. The walking hexapod behind the panel shows
 * the choice at once. Locked items can be highlighted to read how to unlock them.
 */
export class ArmoryScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;
  private entries: { kind: GearKind; item: GearItem }[] = [];
  private name!: BitmapText;
  private blurb!: BitmapText;
  private state!: BitmapText;

  constructor() {
    super('Armory');
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    validateGear();
    this.backdrop = new Backdrop(this, undefined, { people: 4, vehicles: [] });
    this.pad = new PadInput(this);
    this.add.rectangle(0, 0, W, 108, 0x0b0614, 0.78).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.add.rectangle(166, 110, 152, 24, 0x0b0614, 0.78).setOrigin(0).setScrollFactor(0).setDepth(30);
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
          accent: () => this.isEquipped(row.kind, item),
          rect: { x: x0 + i * row.pitch, y: row.y, w: row.w, h: 20 },
          onSelect: () => this.equip(row.kind, item),
        });
      });
    }
    const back = (): void => {
      this.scene.start('Start');
    };
    items.push({ label: 'RETURN TO MAIN MENU', onSelect: back, rect: { x: W / 2, y: H - 28, w: 120, h: 20 } });
    this.menu = new Menu(this, items, { x: W / 2, y: H - 26, w: 120, h: 20, depth: 40, onCancel: back, onChange: (i) => this.show(i) });
    bindGlobalKeys(this);

    this.name = this.add.bitmapText(170, 112, 'px', '').setTint(0xffd25a).setDepth(31);
    this.blurb = this.add.bitmapText(170, 120, 'px', '').setTint(0xffffff).setDepth(31);
    this.state = this.add.bitmapText(170, 128, 'px', '').setDepth(31);
    this.show(0);
  }

  private isEquipped(kind: GearKind, item: GearItem): boolean {
    return isUnlocked(item) && equipped()[kind].id === item.id; // what is really in use, even if an old save names something now locked
  }

  /** Describe the highlighted item (the two buttons after the gear are not gear). */
  private show(i: number): void {
    const e = this.entries[i];
    if (!e) {
      this.name.setText('BACK TO THE MENU');
      this.blurb.setText('');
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

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    handleGlobalPad(this, pf);
    this.menu.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
