import Phaser from 'phaser';
import { FONT_CHARS } from '../config';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const L = this.load;
    L.spritesheet('hex', 'assets/hexapod.png', { frameWidth: 48, frameHeight: 32 });
    L.spritesheet('flash', 'assets/flash.png', { frameWidth: 16, frameHeight: 16 });
    L.spritesheet('drone', 'assets/drone.png', { frameWidth: 16, frameHeight: 12 });
    L.spritesheet('crawler', 'assets/crawler.png', { frameWidth: 16, frameHeight: 12 });
    L.spritesheet('boom', 'assets/explosion.png', { frameWidth: 24, frameHeight: 24 });
    ['turret', 'bullet_s', 'bullet_b', 'casing', 'ground', 'sky', 'far', 'mid', 'font'].forEach((k) =>
      L.image(k, `assets/${k}.png`),
    );
    L.audio('music', ['assets/audio/hexapod_hammer.ogg', 'assets/audio/hexapod_hammer.mp3']);
  }

  create(): void {
    const A = this.anims;
    A.create({ key: 'drone', frames: A.generateFrameNumbers('drone', { start: 0, end: 2 }), frameRate: 10, repeat: -1 });
    A.create({ key: 'crawler', frames: A.generateFrameNumbers('crawler', { start: 0, end: 3 }), frameRate: 10, repeat: -1 });
    A.create({ key: 'boom', frames: A.generateFrameNumbers('boom', { start: 0, end: 5 }), frameRate: 24, repeat: 0 });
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
    this.scene.start('Main');
  }
}
