import Phaser from 'phaser';
import { FONT_CHARS } from '../config';
import { sfx } from '../systems/sfx';

/**
 * Boot (Phase 8): loads the one tiny asset the loading screen itself needs - the pixel font - registers it, and hands over to
 * the LoadScene, which preloads everything else behind a progress bar.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.image('font', 'assets/font.png');
  }

  create(): void {
    this.cache.bitmapFont.add(
      'px',
      Phaser.GameObjects.RetroFont.Parse(this, {
        image: 'font',
        width: 4,
        height: 6,
        chars: FONT_CHARS,
        charsPerRow: 11,
        'spacing.x': 0,
        'spacing.y': 0,
        'offset.x': 0,
        'offset.y': 0,
        lineSpacing: 0,
      }),
    );
    sfx.bind(this.sound); // the synthesised effects share the game's audio context
    this.scene.start('Load');
  }
}
