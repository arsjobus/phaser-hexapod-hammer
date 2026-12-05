import Phaser from 'phaser';
import { H, W } from '../config';
import type { ConvoyDef } from '../data/convoy';
import { Backdrop } from '../systems/backdrop';
import { currentOffset } from '../systems/calibration';
import { CodeReader, type Arrow } from '../systems/cheats';
import { PadInput } from '../systems/gamepad';
import { bindGlobalKeys, handleGlobalPad } from '../systems/menuInput';
import { unlockedLevels } from '../systems/progress';
import { getSave } from '../systems/save';
import { Menu, type MenuItem } from '../ui/Menu';

const CONVOY: ConvoyDef = { people: 6, vehicles: ['ambulance'] };

/**
 * The start menu (Phase 7.5). Buttons work with the mouse or touch, the keyboard (arrows / WASD + ENTER or SPACE) and a
 * gamepad (d-pad + A). The hexapod walks on the spot behind the title with the convoy it is guarding trailing it.
 */
export class StartScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private menu!: Menu;
  private pad!: PadInput;
  private readonly codes = new CodeReader();

  constructor() {
    super('Start');
  }

  create(): void {
    this.cameras.main.setRoundPixels(true);
    this.backdrop = new Backdrop(this, undefined, CONVOY);
    this.pad = new PadInput(this);

    const shade = this.add.rectangle(0, 0, W, 54, 0x0b0614, 0.55).setOrigin(0).setDepth(30);
    shade.setScrollFactor(0);
    this.label(W / 2, 12, 'HEXAPOD HAMMER', 3, 0xff9628);
    this.label(W / 2, 36, 'WALK POINT. HOLD THE LINE. KEEP THEM SAFE.', 1, 0xb8c0d8);

    const unlocked = unlockedLevels();
    const items: MenuItem[] = [];
    // An upgrade pick that was earned and not spent yet (the player left the level-clear card without choosing).
    if (getSave().pending) items.push({ label: 'UPGRADE READY!', onSelect: () => this.scene.start('Upgrade') });
    items.push(
      { label: unlocked > 1 ? 'CONTINUE' : 'START', onSelect: () => this.scene.start('LevelSelect', { focus: unlocked - 1 }) },
      { label: 'LEVEL SELECT', onSelect: () => this.scene.start('LevelSelect') },
      { label: 'ARMORY', onSelect: () => this.scene.start('Armory') },
      { label: 'ACHIEVEMENTS', onSelect: () => this.scene.start('Achievements') },
      { label: 'SETTINGS', rect: { x: 211, y: 138, w: 60, h: 17 }, onSelect: () => this.scene.start('Settings') },
      { label: 'CREDITS', rect: { x: 277, y: 138, w: 60, h: 17 }, onSelect: () => this.scene.start('Credits') },
    );
    const crowded = items.length > 6;
    this.menu = new Menu(this, items, { x: 244, y: crowded ? 48 : 54, w: 126, h: crowded ? 15 : 17, gap: crowded ? 3 : 4 });
    bindGlobalKeys(this, () => this.menu.refresh());
    this.bindCodes();

    const o = Math.round(currentOffset() * 1000);
    if (o !== 0) this.label(W / 2, H - 9, `AUDIO ${o > 0 ? '+' : '-'}${Math.abs(o)} MS`, 1, 0xffffff, 0.8, 41);
  }

  /** Secret codes: arrow-key combinations, nothing on screen. The menu keeps moving its focus as usual while they are typed. */
  private bindCodes(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const ARROWS: Record<string, Arrow> = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
    let last = -1;
    kb.on('keydown', (e: KeyboardEvent) => {
      const a = ARROWS[e.code];
      if (!a || e.repeat || e.timeStamp === last) return; // one entry per physical press (see systems/keys.ts)
      last = e.timeStamp;
      this.codes.feed(a, e.timeStamp);
    });
  }

  private label(x: number, y: number, s: string, scale = 1, tint = 0xffffff, alpha = 1, depth = 31): void {
    this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setAlpha(alpha).setScrollFactor(0).setDepth(depth);
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const pf = this.pad.poll();
    if (handleGlobalPad(this, pf)) this.menu.refresh();
    this.menu.update(dt, pf);
    this.backdrop.update(dt, time);
  }
}
