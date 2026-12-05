import type Phaser from 'phaser';
import type { PadFrame } from './gamepad';
import { onKey } from './keys';

/** M mutes on every menu screen. */
export function bindGlobalKeys(scene: Phaser.Scene, onChange?: () => void): void {
  const kb = scene.input.keyboard;
  if (!kb) return;
  onKey(kb, 'M', () => {
    toggleMute(scene);
    onChange?.();
  });
}

/** Pad X mutes. Returns true if something changed. */
export function handleGlobalPad(scene: Phaser.Scene, pf: PadFrame): boolean {
  if (pf.mute) toggleMute(scene);
  return pf.mute;
}

export function toggleMute(scene: Phaser.Scene): void {
  scene.sound.mute = !scene.sound.mute;
}

