import type Phaser from 'phaser';
import { H, MAX_USER_OFFSET, OFFSET_STEP, W } from '../config';
import { currentOffset, setUserOffset } from '../systems/calibration';
import { isPixelPerfect } from '../systems/display';
import type { PadFrame } from '../systems/gamepad';
import { soundLabel, toggleMute, togglePixel } from '../systems/menuInput';
import { getSettings, resetSettings, updateSettings } from '../systems/settings';
import { cycleTouchPref, getTouchPref } from '../systems/touchPref';
import { Menu, type MenuItem } from './Menu';

type BitmapText = Phaser.GameObjects.BitmapText;

export interface SettingsPanelOpts {
  depth: number;
  onBack: () => void;
  /** Start the audio calibration scene (left out while a level is paused: leaving would throw the level away). */
  onCalibrate?: () => void;
  /** True when opened from the pause menu: shows a note that the audio offset only applies from the next level. */
  inGame?: boolean;
}

const SHAKE_NAMES = ['OFF', 'HALF', 'FULL'] as const;

/**
 * The settings list (Phase 9), used by the settings scene (from the start menu) and the pause overlay: music and sound-effect
 * volume, mute, audio offset (5 ms steps) with the calibration scene, screen shake, screen flashes, pixel-perfect display and
 * the touch buttons. Every row is a button, so it works with the mouse, a finger, the keyboard and a pad. A row with a value
 * has a wide button (a press steps the value on, wrapping round) plus - and + buttons.
 */
export class SettingsPanel {
  private readonly menu: Menu;
  private readonly texts: BitmapText[] = [];

  constructor(
    scene: Phaser.Scene,
    opts: SettingsPanelOpts,
  ) {
    const d = opts.depth;
    const T = (x: number, y: number, s: string, tint: number, scale = 1): void => {
      this.texts.push(scene.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setScrollFactor(0).setDepth(d + 3));
    };
    T(W / 2, 5, 'SETTINGS', 0xffd25a, 2);
    T(W / 2, H - 9, opts.inGame ? 'THE AUDIO OFFSET APPLIES FROM THE NEXT LEVEL   ESC BACK' : 'ARROWS CHOOSE   ENTER OR CLICK CHANGES   ESC BACK', 0xb8c0d8);

    const items: MenuItem[] = [];
    let y = 24;
    const row = (): number => {
      const r = y;
      y += 13;
      return r;
    };
    const again = (): void => this.menu.refresh();
    const wide = (label: () => string, onSelect: () => void): void => {
      items.push({ label, onSelect: () => (onSelect(), again()), rect: { x: 150, y: row(), w: 224, h: 11 } });
    };
    const value = (label: () => string, step: (by: number, wrap: boolean) => void): void => {
      const ry = row();
      items.push({ label, onSelect: () => (step(1, true), again()), rect: { x: 120, y: ry, w: 164, h: 11 } });
      items.push({ label: '-', onSelect: () => (step(-1, false), again()), rect: { x: 222, y: ry, w: 24, h: 11 } });
      items.push({ label: '+', onSelect: () => (step(1, false), again()), rect: { x: 250, y: ry, w: 24, h: 11 } });
    };
    const volume = (key: 'music' | 'sfx') => (by: number, wrap: boolean): void => {
      const v = getSettings()[key] + by;
      updateSettings({ [key]: wrap ? (v + 11) % 11 : Math.max(0, Math.min(10, v)) });
    };

    value(() => `MUSIC VOLUME  ${getSettings().music}/10`, volume('music'));
    value(() => `SOUND FX VOLUME  ${getSettings().sfx}/10`, volume('sfx'));
    wide(() => soundLabel(scene) + '  (M)', () => toggleMute(scene));
    value(
      () => {
        const ms = Math.round(currentOffset() * 1000);
        return `AUDIO OFFSET  ${ms > 0 ? '+' : ''}${ms} MS`;
      },
      (by, wrap) => {
        const next = currentOffset() + by * OFFSET_STEP;
        setUserOffset(wrap && next > MAX_USER_OFFSET ? -MAX_USER_OFFSET : Math.round(next * 1000) / 1000);
      },
    );
    if (opts.onCalibrate) {
      const go = opts.onCalibrate;
      wide(() => 'CALIBRATE AUDIO BY TAPPING', go);
    }
    value(
      () => `SCREEN SHAKE  ${SHAKE_NAMES[getSettings().shake]}`,
      (by, wrap) => {
        const v = getSettings().shake + by;
        updateSettings({ shake: wrap ? (v + 3) % 3 : Math.max(0, Math.min(2, v)) } as { shake: 0 | 1 | 2 });
      },
    );
    wide(() => 'SCREEN FLASHES  ' + (getSettings().flashes ? 'ON' : 'OFF'), () => updateSettings({ flashes: !getSettings().flashes }));
    wide(() => 'PIXEL PERFECT  ' + (isPixelPerfect() ? 'ON' : 'OFF') + '  (P)', () => togglePixel(scene));
    wide(() => 'TOUCH BUTTONS  ' + getTouchPref().toUpperCase(), () => void cycleTouchPref());
    wide(() => 'RESET SETTINGS', () => resetSettings());
    items.push({ label: 'BACK', onSelect: opts.onBack, rect: { x: 150, y: y + 2, w: 224, h: 11 } });

    this.menu = new Menu(scene, items, { depth: d, onCancel: opts.onBack });
  }

  /** Re-read every label (after M / P / pad X / Y changed something outside the panel). */
  refresh(): void {
    this.menu.refresh();
  }

  update(dt: number, pad: PadFrame): void {
    this.menu.update(dt, pad);
  }

  destroy(): void {
    this.menu.destroy();
    for (const t of this.texts) t.destroy();
    this.texts.length = 0;
  }
}
