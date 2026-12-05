import { H } from '../config';

/** A small CSS overlay keeps the CRT treatment independent of WebGL shader support on Apple browsers. */
let overlay: HTMLDivElement | null = null;

function align(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game canvas');
  if (!overlay || !canvas) return;
  const rect = canvas.getBoundingClientRect();
  overlay.style.left = `${rect.left}px`;
  overlay.style.top = `${rect.top}px`;
  overlay.style.width = `${rect.width}px`;
  overlay.style.height = `${rect.height}px`;
  // One scanline period per logical game row. Using the displayed canvas scale
  // keeps the pattern on the same pixel grid as Phaser's integer zoom.
  const rowHeight = rect.height / H;
  overlay.style.backgroundImage = `repeating-linear-gradient(to bottom, transparent 0, transparent ${rowHeight * 0.75}px, rgba(0, 0, 0, 0.13) ${rowHeight * 0.75}px, rgba(0, 0, 0, 0.13) ${rowHeight}px), radial-gradient(ellipse at center, transparent 58%, rgba(0, 0, 0, 0.28) 100%)`;
}

export function applyCrt(enabled: boolean): void {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '10',
      backgroundImage: 'radial-gradient(ellipse at center, transparent 58%, rgba(0, 0, 0, 0.28) 100%)',
      display: 'none',
    });
    document.body.appendChild(overlay);
    addEventListener('resize', align, { passive: true });
  }
  overlay.style.display = enabled ? 'block' : 'none';
  if (enabled) align();
}
