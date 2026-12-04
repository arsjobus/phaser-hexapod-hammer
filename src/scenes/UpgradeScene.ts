import Phaser from 'phaser';
import { H, W } from '../config';
import { LEVELS } from '../data/levels';
import { perkById, stacks, takePerk, validatePerks } from '../data/perks';
import { checkAchievements } from '../data/achievements';
import { Backdrop } from '../systems/backdrop';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { flushSave, getSave } from '../systems/save';
import { Menu, type MenuItem } from '../ui/Menu';
import { Toast } from '../ui/Toast';

export interface UpgradeData {
  /** 0-based level to start after the pick; omit to go back to the level select. */
  next?: number;
}

/** Greedy word wrap for the pixel font. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    if (cur !== '' && cur.length + 1 + w.length > width) {
      lines.push(cur);
      cur = w;
    } else cur = cur === '' ? w : cur + ' ' + w;
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

const CARD_W = 98;
const CARD_H = 56;

/**
 * The between-level upgrade pick (Phase 8): three perk cards, one choice. It is reached from the level-clear card (and from
 * the start menu if the player left without choosing: the offer is kept in the save, so it cannot be rerolled by quitting).
 */
export class UpgradeScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;
  private toast!: Toast;
  private next?: number;
  private done = false;

  constructor() {
    super('Upgrade');
  }

  init(data?: UpgradeData): void {
    this.next = data?.next;
    this.done = false;
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    validatePerks();
    const pending = getSave().pending;
    if (!pending) {
      this.leave();
      return;
    }
    this.backdrop = new Backdrop(this, LEVELS[Math.min(LEVELS.length - 1, pending.level)]?.palette, { people: 6, vehicles: ['ambulance'] });
    this.pad = new PadInput(this);
    this.toast = new Toast(this);
    this.add.rectangle(0, 0, W, 128, 0x0b0614, 0.78).setOrigin(0).setScrollFactor(0).setDepth(30);
    const T = (y: number, s: string, scale: number, tint: number): void => {
      this.add.bitmapText(W / 2, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setDepth(31);
    };
    T(8, 'CHOOSE AN UPGRADE', 2, 0xff9628);
    T(26, 'IT STAYS WITH YOU FOR THE WHOLE CAMPAIGN', 1, 0xb8c0d8);

    const x0 = Math.round((W - (CARD_W * 3 + 8 * 2)) / 2) + CARD_W / 2;
    const items: MenuItem[] = pending.options.map((id, i) => {
      const def = perkById(id);
      return {
        label: def?.name ?? id,
        sub: () => `OWNED ${stacks(id)}/${def?.max ?? 1}`,
        rect: { x: x0 + i * (CARD_W + 8), y: 40, w: CARD_W, h: CARD_H },
        onSelect: () => this.pick(id),
      };
    });
    this.menu = new Menu(this, items, { depth: 40, selected: 0 });
    // What one more stack does, wrapped onto the card (the pixel font is 4 px a character, so a 98 px card holds 22).
    pending.options.forEach((id, i) => {
      const lines = wrap(perkById(id)?.blurb ?? '', 22);
      lines.forEach((l, n) => {
        this.add.bitmapText(x0 + i * (CARD_W + 8), 40 + 17 + n * 9, 'px', l).setOrigin(0.5, 0).setTint(0x5ad66f).setDepth(42);
      });
    });
    bindGlobalKeys(this);
    this.add.bitmapText(W / 2, H - 12, 'px', 'ARROWS CHOOSE   ENTER OR CLICK TAKES IT').setOrigin(0.5, 0).setTint(0xb8c0d8).setDepth(31);
  }

  private pick(id: string): void {
    if (this.done) return;
    if (takePerk(id)) {
      this.done = true;
      this.backdrop.cheer();
      this.toast.push(perkById(id)?.name ?? id, 'UPGRADE TAKEN');
      for (const a of checkAchievements()) this.toast.push(a.name);
      flushSave();
      // Let the pop-up be seen for a moment, then carry on.
      this.time.delayedCall(900, () => this.leave());
    } else this.leave();
  }

  private leave(): void {
    if (this.next !== undefined) this.scene.start('Main', { level: this.next });
    else this.scene.start('LevelSelect');
  }

  update(time: number, delta: number): void {
    if (!this.menu) return;
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    handleGlobalPad(this, pf);
    if (!this.done) this.menu.update(dt, pf);
    this.toast.update(dt);
    this.backdrop.update(dt, time);
  }
}
