import Phaser from 'phaser';
import { FONT_CHARS } from '../config';
import { RIGS } from '../data/bosses';
import { ENEMIES } from '../data/enemies';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const L = this.load;
    L.spritesheet('hex_far', 'assets/hexapod_far.png', { frameWidth: 72, frameHeight: 48 });
    L.spritesheet('hex_hull', 'assets/hexapod_hull.png', { frameWidth: 72, frameHeight: 48 });
    L.spritesheet('hex_near', 'assets/hexapod_near.png', { frameWidth: 72, frameHeight: 48 });
    L.spritesheet('flash', 'assets/flash.png', { frameWidth: 16, frameHeight: 16 });
    // Every enemy sheet comes from the data table (data/enemies.ts).
    for (const d of Object.values(ENEMIES)) L.spritesheet(d.key, `assets/${d.key}.png`, { frameWidth: d.frame[0], frameHeight: d.frame[1] });
    for (const r of Object.values(RIGS)) L.spritesheet(r.key, `assets/${r.key}.png`, { frameWidth: r.frame[0], frameHeight: r.frame[1] });
    L.spritesheet('boom', 'assets/explosion.png', { frameWidth: 24, frameHeight: 24 });
    ['turret', 'bullet_s', 'bullet_b', 'bolt', 'casing', 'ground', 'sky', 'far', 'mid', 'font'].forEach((k) =>
      L.image(k, `assets/${k}.png`),
    );
    L.audio('music', ['assets/audio/hexapod_hammer.ogg', 'assets/audio/hexapod_hammer.mp3']);
  }

  create(): void {
    const A = this.anims;
    for (const d of Object.values(ENEMIES)) {
      A.create({ key: d.key, frames: A.generateFrameNumbers(d.key, { start: 0, end: d.frames - 1 }), frameRate: d.fps, repeat: -1 });
    }
    for (const r of Object.values(RIGS)) A.create({ key: r.key, frames: A.generateFrameNumbers(r.key, { start: 0, end: r.frames - 1 }), frameRate: r.fps, repeat: -1 });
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
