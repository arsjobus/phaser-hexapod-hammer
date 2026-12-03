import Phaser from 'phaser';
import { H, W } from './config';
import { BootScene } from './scenes/BootScene';
import { CalibrationScene } from './scenes/CalibrationScene';
import { CreditsScene } from './scenes/CreditsScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { MainScene } from './scenes/MainScene';
import { PauseScene } from './scenes/PauseScene';
import { StartScene } from './scenes/StartScene';
import { applyDisplay, zoomFor } from './systems/display';

// Pixel-perfect ON: the largest integer zoom that fits the window. OFF: fit the window exactly (see systems/display.ts).
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0b0614',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  input: { gamepad: true },
  scale: { mode: Phaser.Scale.NONE, zoom: zoomFor() },
  scene: [BootScene, StartScene, LevelSelectScene, CreditsScene, MainScene, PauseScene, CalibrationScene],
});

game.events.once(Phaser.Core.Events.READY, () => applyDisplay(game));
addEventListener('resize', () => applyDisplay(game));
