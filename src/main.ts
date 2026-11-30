import Phaser from 'phaser';
import { H, W } from './config';
import { BootScene } from './scenes/BootScene';
import { CalibrationScene } from './scenes/CalibrationScene';
import { MainScene } from './scenes/MainScene';

// Largest integer zoom that fits the window = pixel-perfect scaling.
const zoom = (): number => Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0b0614',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: { mode: Phaser.Scale.NONE, zoom: zoom() },
  scene: [BootScene, MainScene, CalibrationScene],
});

addEventListener('resize', () => game.scale.setZoom(zoom()));
