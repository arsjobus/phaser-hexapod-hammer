import Phaser from 'phaser';
import { FONT_CHARS } from '../config';
import { RIGS, openKey } from '../data/bosses';
import { ENEMIES } from '../data/enemies';
import { VEHICLES } from '../data/convoy';
import { PROPS, RUBBLE_FRAME, RUBBLE_KEY } from '../data/props';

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
    // Phase 7.5: the convoy (tiny people and escort vehicles)
    L.spritesheet('convoy_people', 'assets/convoy_people.png', { frameWidth: 8, frameHeight: 12 });
    for (const v of Object.values(VEHICLES)) L.spritesheet(v.key, `assets/${v.key}.png`, { frameWidth: v.frame[0], frameHeight: v.frame[1] });
    // Phase 7.6: terrain texture, destructible props, ruined buildings and rubble
    for (const p of Object.values(PROPS)) L.spritesheet(p.key, `assets/${p.key}.png`, { frameWidth: p.frame[0], frameHeight: p.frame[1] });
    L.spritesheet(RUBBLE_KEY, `assets/${RUBBLE_KEY}.png`, { frameWidth: RUBBLE_FRAME[0], frameHeight: RUBBLE_FRAME[1] });
    L.spritesheet('boom', 'assets/explosion.png', { frameWidth: 24, frameHeight: 24 });
    ['turret', 'bullet_s', 'bullet_b', 'bolt', 'casing', 'ground', 'terrain', 'sky', 'far', 'mid', 'font'].forEach((k) =>
      L.image(k, `assets/${k}.png`),
    );
    L.audio('music', ['assets/audio/hexapod_hammer.ogg', 'assets/audio/hexapod_hammer.mp3']);
  }

  create(): void {
    const A = this.anims;
    for (const d of Object.values(ENEMIES)) {
      A.create({ key: d.key, frames: A.generateFrameNumbers(d.key, { start: 0, end: d.frames - 1 }), frameRate: d.fps, repeat: -1 });
    }
    // Each rig sheet is `frames` closed frames then `frames` open frames: two looping animations per rig.
    for (const r of Object.values(RIGS)) {
      A.create({ key: r.key, frames: A.generateFrameNumbers(r.key, { start: 0, end: r.frames - 1 }), frameRate: r.fps, repeat: -1 });
      A.create({ key: openKey(r.key), frames: A.generateFrameNumbers(r.key, { start: r.frames, end: r.frames * 2 - 1 }), frameRate: r.fps, repeat: -1 });
    }
    // Convoy: people walk (0-5); vehicles' wheels roll.
    A.create({ key: 'person_walk', frames: A.generateFrameNumbers('convoy_people', { start: 0, end: 5 }), frameRate: 10, repeat: -1 });
    for (const v of Object.values(VEHICLES)) A.create({ key: v.key, frames: A.generateFrameNumbers(v.key, { start: 0, end: 3 }), frameRate: 10, repeat: -1 });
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
    this.scene.start('Start');
  }
}
