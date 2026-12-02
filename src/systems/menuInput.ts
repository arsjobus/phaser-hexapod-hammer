import type Phaser from 'phaser';
import { isPixelPerfect, togglePixelPerfect } from './display';
import type { PadFrame } from './gamepad';
import { onKey } from './keys';

/** M mutes and P toggles pixel-perfect on every menu screen, like in the game. */
export function bindGlobalKeys(scene: Phaser.Scene, onChange?: () => void): void {
  const kb = scene.input.keyboard;
  if (!kb) return;
  onKey(kb, 'M', () => {
    toggleMute(scene);
    onChange?.();
  });
  onKey(kb, 'P', () => {
    togglePixel(scene);
    onChange?.();
  });
}

/** Pad X mutes, pad Y toggles pixel-perfect. Returns true if something changed. */
export function handleGlobalPad(scene: Phaser.Scene, pf: PadFrame): boolean {
  if (pf.mute) toggleMute(scene);
  if (pf.pixel) togglePixel(scene);
  return pf.mute || pf.pixel;
}

export function toggleMute(scene: Phaser.Scene): void {
  scene.sound.mute = !scene.sound.mute;
}

export function togglePixel(scene: Phaser.Scene): void {
  scene.cameras.main.setRoundPixels(togglePixelPerfect(scene.game));
}

export const pixelLabel = (): string => 'PIXEL PERFECT: ' + (isPixelPerfect() ? 'ON' : 'OFF');
export const soundLabel = (scene: Phaser.Scene): string => 'SOUND: ' + (scene.sound.mute ? 'OFF' : 'ON');
