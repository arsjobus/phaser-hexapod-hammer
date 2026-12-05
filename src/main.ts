import Phaser from 'phaser';
import { H, W } from './config';
import { AchievementsScene } from './scenes/AchievementsScene';
import { ArmoryScene } from './scenes/ArmoryScene';
import { BootScene } from './scenes/BootScene';
import { CalibrationScene } from './scenes/CalibrationScene';
import { CreditsScene } from './scenes/CreditsScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { LoadScene } from './scenes/LoadScene';
import { MainScene } from './scenes/MainScene';
import { PauseScene } from './scenes/PauseScene';
import { SettingsScene } from './scenes/SettingsScene';
import { StartScene } from './scenes/StartScene';
import { UpgradeScene } from './scenes/UpgradeScene';
import { applyDisplay, zoomFor } from './systems/display';
import { applyCrt } from './systems/crt';
import { crtOn } from './systems/settings';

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
  scene: [BootScene, LoadScene, StartScene, LevelSelectScene, ArmoryScene, AchievementsScene, UpgradeScene, CreditsScene, MainScene, PauseScene, SettingsScene, CalibrationScene],
});

game.events.once(Phaser.Core.Events.READY, () => {
  applyDisplay(game);
  applyCrt(crtOn());
});
addEventListener('resize', () => applyDisplay(game));
