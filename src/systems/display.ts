import Phaser from 'phaser';
import { H, PIXEL_PERFECT_KEY, W } from '../config';

/**
 * Pixel-perfect switch (Phase 7). Two looks to compare, toggled with P (gamepad Y), remembered in localStorage:
 *
 *  ON  (default)  integer zoom only, nearest-neighbour canvas, camera/sprite/tile positions snapped to whole
 *                 pixels, screen shake in whole pixels. Every art pixel is the same size on screen.
 *  OFF            zoom fills the window (fractional), smooth canvas filtering, nothing is snapped, so scrolling
 *                 and shake move in sub-pixels. Softer, but pixels are no longer all the same size.
 */
let on = read();

function read(): boolean {
  try {
    return localStorage.getItem(PIXEL_PERFECT_KEY) !== '0';
  } catch {
    return true;
  }
}

export const isPixelPerfect = (): boolean => on;

/** Zoom for the current mode and window size. */
export function zoomFor(): number {
  const fit = Math.min(innerWidth / W, innerHeight / H);
  return on ? Math.max(1, Math.floor(fit)) : Math.max(1, fit);
}

/** Push the current mode to the canvas (zoom + filtering). */
export function applyDisplay(game: Phaser.Game): void {
  game.scale.setZoom(zoomFor());
  const c = game.canvas;
  if (on) Phaser.Display.Canvas.CanvasInterpolation.setCrisp(c);
  else Phaser.Display.Canvas.CanvasInterpolation.setBicubic(c);
}

export function togglePixelPerfect(game: Phaser.Game): boolean {
  on = !on;
  try {
    localStorage.setItem(PIXEL_PERFECT_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
  applyDisplay(game);
  return on;
}
