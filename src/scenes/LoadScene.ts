import Phaser from 'phaser';
import { ANCHOR_X, GY, H, LOAD_FADE, LOAD_HOLD, W } from '../config';
import { RIGS, openKey } from '../data/bosses';
import { VEHICLES } from '../data/convoy';
import { ENEMIES } from '../data/enemies';
import { BEATMAPS, musicKey } from '../data/beatmap';
import { SKINS, TURRETS } from '../data/gear';
import { PROPS, RUBBLE_FRAME, RUBBLE_KEY } from '../data/props';
import { Hexapod } from '../entities/Hexapod';

type BitmapText = Phaser.GameObjects.BitmapText;

const BAR_X = 60;
const BAR_W = 200;
const BAR_Y = 116;
const BAR_H = 8;
const TIPS = [
  'THE HEXAPOD KEEPS PEOPLE SAFE',
  'BRAKE FOR SURVIVORS. PUSH FOR BONUS',
  'THE BARRAGE LANDS ON THE DROP',
  'SHOOT THE SLAB TO FREE THE TRAPPED',
  'THE SHIELD RECHARGES WHEN LEFT ALONE',
  'BOSS ARMOR OPENS DURING THE LATCH',
];

/**
 * The loading screen (Phase 8). It preloads every texture, sheet and the music behind a progress bar with a little hexapod
 * centered above it (the real `Hexapod`, with the player's equipped gun and skin, as soon as its own sheets are in).
 * When the last file has arrived the animations are built, the bar fills, READY blinks, and the full screen is held for
 * `LOAD_HOLD` seconds before fading into the start menu, so the player sees that everything is loaded. Audio files count as
 * loaded only once Phaser has decoded them, so the first level never stalls on a decode.
 *
 * The loader is started from `create()` (not `preload()`) on purpose: a scene only runs `update()` and tweens once it is
 * RUNNING, and the walker, the smooth bar, the blink and the hold timer all need that.
 */
export class LoadScene extends Phaser.Scene {
  private bar!: Phaser.GameObjects.Graphics;
  private status!: BitmapText;
  private count!: BitmapText;
  private tip!: BitmapText;
  private walker?: { hx: Hexapod; holder: Phaser.GameObjects.Container };
  private labels = new Map<string, string>();
  private target = 0;
  private shown = 0;
  private loaded = false;
  private failed = '';
  private hold = LOAD_HOLD;
  private leaving = false;
  private tipT = 0;
  private tipI = 0;
  private readyAim?: number;

  constructor() {
    super('Load');
  }

  init(): void {
    this.target = 0;
    this.shown = 0;
    this.loaded = false;
    this.failed = '';
    this.hold = LOAD_HOLD;
    this.leaving = false;
    this.tipT = 0;
    this.tipI = 0;
    this.readyAim = undefined;
    this.walker = undefined;
    this.labels = new Map();
  }

  create(): void {
    this.cameras.main.setRoundPixels(true).setBackgroundColor(0x0b0614);
    const T = (x: number, y: number, s: string, scale: number, tint: number): BitmapText =>
      this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint);
    T(W / 2, 22, 'HEXAPOD HAMMER', 3, 0xff9628);
    T(W / 2, 46, 'WALK POINT. HOLD THE LINE. KEEP THEM SAFE.', 1, 0xb8c0d8);
    this.status = T(W / 2, BAR_Y + BAR_H + 7, 'LOADING', 1, 0xffffff);
    this.count = T(W / 2, BAR_Y + BAR_H + 17, '', 1, 0x8c7aa0);
    this.tip = T(W / 2, H - 14, TIPS[0], 1, 0xffe9a8);
    this.bar = this.add.graphics();

    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      this.target = v;
    });
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, (key: string) => {
      const group = this.labels.get(key);
      if (group && !this.loaded) this.status.setText('LOADING ' + group);
      this.count.setText(`${this.load.totalComplete}/${this.load.totalToLoad} FILES`);
      this.tryWalker();
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      this.failed = file.key;
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.onLoaded());
    this.input.on('pointerdown', () => {
      if (this.failed) window.location.reload();
    });
    this.queueAssets();
    this.load.start();
  }

  /** Every asset the game uses, grouped by what the status line says while it loads. The hexapod and its gun come first. */
  private queueAssets(): void {
    const L = this.load;
    const sheet = (group: string, key: string, w: number, h: number, path = `assets/${key}.png`): void => {
      this.labels.set(key, group);
      L.spritesheet(key, path, { frameWidth: w, frameHeight: h });
    };
    const image = (group: string, key: string): void => {
      this.labels.set(key, group);
      L.image(key, `assets/${key}.png`);
    };
    for (const k of ['hex_far', 'hex_hull', 'hex_near']) sheet('HEXAPOD', k, 72, 48, `assets/hexapod_${k.slice(4)}.png`);
    for (const sk of SKINS) if (sk.hullKey !== 'hex_hull') sheet('HEXAPOD', sk.hullKey, 72, 48, `assets/hexapod_hull_${sk.id}.png`);
    for (const t of TURRETS) image('HEXAPOD', t.key);
    image('HEXAPOD', 'turret_head');
    sheet('HEXAPOD', 'flash', 16, 16);
    for (const d of Object.values(ENEMIES)) sheet('ENEMIES', d.key, d.frame[0], d.frame[1]);
    for (const r of Object.values(RIGS)) sheet('BOSSES', r.key, r.frame[0], r.frame[1]);
    sheet('CONVOY', 'convoy_people', 8, 12);
    for (const v of Object.values(VEHICLES)) sheet('CONVOY', v.key, v.frame[0], v.frame[1]);
    for (const p of Object.values(PROPS)) sheet('WORLD', p.key, p.frame[0], p.frame[1]);
    sheet('WORLD', RUBBLE_KEY, RUBBLE_FRAME[0], RUBBLE_FRAME[1]);
    sheet('WORLD', 'boom', 24, 24, 'assets/explosion.png');
    for (const k of ['bullet_s', 'bullet_b', 'bolt', 'casing', 'ground', 'terrain', 'sky', 'far', 'mid']) image('WORLD', k);
    for (const m of BEATMAPS) {
      this.labels.set(musicKey(m.id), 'MUSIC ' + m.title);
      L.audio(musicKey(m.id), [`assets/audio/${m.id}.ogg`, `assets/audio/${m.id}.mp3`]);
    }
  }

  /** The walker needs its three leg/hull sheets, the equipped gun and the swivel head; build it as soon as they are all in. */
  private tryWalker(): void {
    if (this.walker || this.leaving) return;
    const need = ['hex_far', 'hex_hull', 'hex_near', 'turret_head', ...TURRETS.map((t) => t.key)];
    if (!need.every((k) => this.textures.exists(k))) return;
    const hx = new Hexapod(this, SKINS[0]);
    // The hexapod's parts are placed in absolute coordinates, so they ride in a container that carries them along the bar.
    const holder = this.add.container(0, 0, [hx.legsFar, hx.hull, hx.legsNear, hx.turret, hx.head]);
    this.walker = { hx, holder };
  }

  /** All files are in (and decoded): build the animations, which only exist once the sheets do. */
  private onLoaded(): void {
    if (this.failed) return;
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
    this.tryWalker();
    this.loaded = true;
    this.target = 1;
    this.status.setText('ALL SYSTEMS READY').setTint(0x5ad66f);
    this.count.setText(`${this.load.totalToLoad}/${this.load.totalToLoad} FILES`);
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    // The displayed bar eases toward the real progress, so it moves smoothly even when many small files land in one frame.
    this.shown += (this.target - this.shown) * Math.min(1, dt * 9);
    if (this.loaded && this.target - this.shown < 0.002) this.shown = 1;
    const full = this.loaded && this.shown >= 1;

    const g = this.bar;
    g.clear();
    const fill = Math.round(BAR_W * this.shown);
    g.fillStyle(0x4a3470, 1).fillRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4);
    g.fillStyle(0x14102a, 1).fillRect(BAR_X, BAR_Y, BAR_W, BAR_H);
    g.fillStyle(full ? 0x5ad66f : 0xff9628, 1).fillRect(BAR_X, BAR_Y, fill, BAR_H);
    g.fillStyle(0xffffff, full ? 0.35 : 0.2).fillRect(BAR_X, BAR_Y, fill, 2);
    for (let x = BAR_X + 20; x < BAR_X + BAR_W; x += 20) g.fillStyle(0x0b0614, 0.6).fillRect(x, BAR_Y, 1, BAR_H); // tick marks

    if (this.failed) {
      this.status.setText('FAILED TO LOAD ' + this.failed.toUpperCase()).setTint(0xff3846);
      this.count.setText('CHECK THE CONNECTION AND CLICK TO RELOAD').setTint(0xffffff);
    }

    // Keep the hexapod fixed above the middle of the bar while its legs animate in place.
    const w = this.walker;
    if (w) {
      w.holder.setPosition(Math.round(BAR_X + BAR_W / 2 - ANCHOR_X), BAR_Y - 1 - GY);
      if (full && this.readyAim === undefined) this.readyAim = w.hx.aimAngle;
      w.hx.update(dt, {
        planted: full,
        scrollSpeed: full || this.failed ? 0 : 72,
        dir: 0,
        aim: { point: null, rate: 0, angle: full ? this.readyAim! : -0.12 + Math.sin(time / 420) * 0.08 },
        snap: true,
      });
    }

    if (!full) {
      this.tipT += dt;
      if (this.tipT > 1.8) {
        this.tipT = 0;
        this.tipI = (this.tipI + 1) % TIPS.length;
        this.tip.setText(TIPS[this.tipI]);
      }
      return;
    }
    // Everything is loaded: READY blinks and the screen is held for a moment before the fade into the menu.
    this.status.setVisible(Math.floor(time / 300) % 4 !== 3);
    if (this.leaving) return;
    this.hold -= dt;
    if (this.hold <= 0) {
      this.leaving = true;
      this.status.setVisible(true);
      this.cameras.main.fadeOut(LOAD_FADE * 1000, 11, 6, 20);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Start'));
    }
  }
}
