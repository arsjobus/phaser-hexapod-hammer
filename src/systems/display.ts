import Phaser from 'phaser';
import { H, W } from '../config';

/** Pixel-perfect rendering is always enabled: use integer zoom and crisp canvas filtering. */
export const isPixelPerfect = (): boolean => true;

/** Integer zoom for the current window size. */
export function zoomFor(): number {
  return Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));
}

/** Apply the fixed pixel-perfect display mode to the canvas. */
export function applyDisplay(game: Phaser.Game): void {
  game.scale.setZoom(zoomFor());
  Phaser.Display.Canvas.CanvasInterpolation.setCrisp(game.canvas);
}
