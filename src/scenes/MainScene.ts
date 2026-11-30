/* HEXAPOD HAMMER - Main scene (Phase 2: auto-scrolling world, hexapod anchored on the left)
   Music starts at 0. The world scrolls for 20 seconds, then follows the 144 BPM phase cycle:
     0.00 - 3.33  BARRAGE  planted (scroll stops), sustained raid fire on every 16th note (+ minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  world scrolls, light cannon
     16.67 - 20.00 LATCH   legs clamp down (6 clanks in the music), armor up, weapons charging            */
import Phaser from 'phaser';
import { BEST_KEY, CYC, FIRST_BARRAGE_AT, GY, H, SHOTS, START_AT, W } from '../config';
import { Bullet } from '../entities/Bullet';
import { Enemy } from '../entities/Enemy';
import { Hexapod } from '../entities/Hexapod';
import { BeatClock } from '../systems/beatClock';
import { Particles } from '../systems/particles';
import { ScrollSystem } from '../systems/scroll';
import type { Keys, Mode } from '../types';
import { Hud } from '../ui/Hud';

type BitmapText = Phaser.GameObjects.BitmapText;

export class MainScene extends Phaser.Scene {
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private hexapod!: Hexapod;
  private scroll!: ScrollSystem;
  private beats!: BeatClock;
  private particles!: Particles;
  private hud!: Hud;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private shake = 0;
  private score = 0;
  private spawnT = 2;
  private lightCd = 0;
  private shotIdx = 0;
  private started = false;
  private dead = false;
  private lastMode: Mode = 'move';
  private moved = false;
  private best = 0;
  private keys!: Keys;
  private music?: Phaser.Sound.BaseSound;

  private dim!: Phaser.GameObjects.Rectangle;
  private ov: BitmapText[] = [];

  constructor() {
    super('Main');
  }

  create(): void {
    this.sound.stopAll();
    this.cam = this.cameras.main;
    this.cam.setRoundPixels(true);

    // Background layers never move on their own: ScrollSystem drives them (and the enemies).
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0);
    const far = this.add.tileSprite(0, GY - 104, W, 110, 'far').setOrigin(0).setScrollFactor(0).setDepth(1);
    const mid = this.add.tileSprite(0, GY - 74, W, 80, 'mid').setOrigin(0).setScrollFactor(0).setDepth(2);
    const ground = this.add.tileSprite(0, GY, W, H - GY, 'ground').setOrigin(0).setScrollFactor(0).setDepth(3);

    // Scene instances are reused on restart, so reset all run state here.
    this.scroll = new ScrollSystem().addLayer(far, 0.12).addLayer(mid, 0.35).addLayer(ground, 1);
    this.hexapod = new Hexapod(this);
    this.particles = new Particles(this);
    this.beats = new BeatClock(this.sound);
    this.bullets = [];
    this.enemies = [];
    this.shake = 0;
    this.score = 0;
    this.spawnT = 2;
    this.lightCd = 0;
    this.shotIdx = 0;
    this.started = false;
    this.dead = false;
    this.lastMode = 'move';
    this.moved = false;
    this.best = 0;
    this.music = undefined;
    try {
      this.best = +(localStorage.getItem(BEST_KEY) ?? 0) || 0;
    } catch {
      /* storage unavailable (private mode / sandboxed iframe) */
    }

    const kb = this.input.keyboard;
    if (!kb) throw new Error('Keyboard input is unavailable');
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,SPACE,R,M') as Keys;
    this.input.on('pointermove', () => {
      this.moved = true;
    });
    this.input.on('pointerdown', () => {
      this.dead ? this.scene.restart() : this.begin();
    });
    kb.on('keydown-SPACE', () => {
      this.dead ? this.scene.restart() : this.begin();
    });
    kb.on('keydown-R', () => {
      if (this.started) this.scene.restart();
    });
    kb.on('keydown-M', () => {
      this.sound.mute = !this.sound.mute;
    });

    this.hud = new Hud(this, this.best);
    this.dim = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.6).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.ov = [
      this.label(160, 40, 'HEXAPOD HAMMER', 3, 0xff9628),
      this.label(160, 76, 'PHASE 2 PROTOTYPE', 1, 0x8c7aa0),
      this.label(160, 100, 'CLICK OR PRESS SPACE TO START', 1),
      this.label(160, 122, 'A D NUDGE   MOUSE AIM', 1, 0xb8c0d8),
      this.label(160, 132, 'M MUTE   R RESTART', 1, 0xb8c0d8),
      this.label(160, 150, 'SURVIVE UNTIL THE BARRAGE. THEN MOW THEM DOWN.', 1, 0xff3846),
    ];
  }

  private label(x: number, y: number, s: string, scale = 1, tint = 0xffffff, depth = 31): BitmapText {
    return this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setScrollFactor(0).setDepth(depth);
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.dim.setVisible(false);
    this.ov.forEach((o) => o.setVisible(false));
    this.music = this.sound.add('music', { loop: true, volume: 0.9, seek: START_AT });
    this.beats.bind(this.music);
    this.music.play();
  }

  private fire(heavy: boolean): void {
    const hx = this.hexapod;
    const m = hx.muzzle();
    const a = hx.aimAngle + (Math.random() - 0.5) * (heavy ? 0.05 : 0.02);
    this.bullets.push(new Bullet(this, m.x, m.y, a, heavy));
    const f = this.add
      .sprite(m.x, m.y, 'flash', heavy ? Phaser.Math.Between(1, 2) : 0)
      .setOrigin(3 / 16, 0.5)
      .setRotation(a)
      .setDepth(9);
    this.time.delayedCall(heavy ? 45 : 35, () => f.destroy());
    if (heavy) {
      // casing + recoil + shake
      const c = this.add.image(hx.turret.x, hx.turret.y - 2, 'casing').setDepth(9);
      this.particles.add({ s: c, vx: -(20 + Math.random() * 30), vy: -(40 + Math.random() * 40), g: 320, life: 0.7, fade: true });
      this.shake = Math.max(this.shake, 2.2);
      hx.recoil(4);
      if (Math.random() < 0.5) this.particles.puff(hx.x - 16, GY - 1, 1, 0xb89aa8, 25);
    } else hx.recoil(1.5);
  }

  private spawn(): void {
    if (this.enemies.length > 45) return;
    // Enemies enter from just beyond the right edge.
    this.enemies.push(Enemy.spawn(this, W + 20 + Math.random() * 30));
  }

  private kill(e: Enemy): void {
    this.score++;
    const b = this.add.sprite(e.sprite.x, e.sprite.y, 'boom').setDepth(9).play('boom');
    b.once('animationcomplete', () => b.destroy());
    this.particles.puff(e.sprite.x, e.sprite.y, 3, 0xffd25a, 50);
    this.shake = Math.max(this.shake, 0.8);
    e.destroy();
  }

  private hurt(n: number): void {
    if (this.dead || !this.hexapod.takeHit(n)) return;
    this.shake = Math.max(this.shake, 2);
    if (this.hexapod.hp <= 0) this.die();
  }

  private die(): void {
    this.dead = true;
    this.music?.stop();
    this.dim.setVisible(true);
    this.label(160, 60, 'SYSTEM FAILURE', 3, 0xff3846, 32);
    this.label(160, 92, 'KILLS ' + this.score, 2, 0xffffff, 32);
    this.label(160, 116, 'CLICK OR SPACE TO REBOOT', 1, 0xb8c0d8, 32);
    try {
      if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {
      /* storage unavailable */
    }
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    if (this.dead) return;
    const hx = this.hexapod;
    if (!this.started) {
      this.hud.draw({ started: false, hp: hx.hp, mode: 'move', t: 0, cyclePos: 0, beatFrac: 0 });
      return;
    }

    // ---------- music clock -> beat, bar, phase
    const beat = this.beats.update(dt);
    const { mode, p } = beat;
    const planted = mode !== 'move';
    if (mode !== this.lastMode) {
      if (mode === 'latch' || mode === 'move') this.particles.puff(hx.x, GY - 1, 10, 0xb89aa8, 50);
      if (mode === 'latch') this.shake = Math.max(this.shake, 3);
      this.lastMode = mode;
    }

    // ---------- world scroll (stops while planted) + hexapod (anchored, aims with the mouse)
    this.scroll.update(dt, planted);
    const k = this.keys;
    const ptr = this.input.activePointer;
    hx.update(dt, {
      planted,
      scrollSpeed: this.scroll.speed,
      dir: (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
      aim: this.moved ? { x: ptr.x, y: ptr.y } : null,
    });

    // ---------- weapons
    if (mode === 'barrage') {
      while (this.shotIdx < SHOTS.length && p >= SHOTS[this.shotIdx]) {
        this.fire(true);
        this.shotIdx++;
      }
    } else {
      this.shotIdx = 0;
      // Keep normal fire going through the planted latch phase as well.
      this.lightCd -= dt;
      if (this.lightCd <= 0) {
        this.fire(false);
        this.lightCd = 0.22;
      }
    }

    // ---------- enemies
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawn();
      this.spawnT = { move: 1.15, latch: 0.42, barrage: 0.8 }[mode] * (1 - Math.min(0.5, this.score / 1500)) * (0.7 + Math.random() * 0.6);
    }
    for (const e of this.enemies) {
      e.update(dt, time, this.scroll.speed, hx.y);
      if (e.x < -40) {
        e.destroy();
        continue;
      }
      if (e.rams(hx.x, hx.y)) {
        this.hurt(planted ? 4 : 8);
        this.kill(e);
      }
    }

    // ---------- bullets
    for (const b of this.bullets) {
      b.update(dt);
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e) || !e.contains(b.sprite.x, b.sprite.y)) continue;
        b.hit.add(e);
        e.hp -= b.dmg;
        this.particles.puff(b.sprite.x, b.sprite.y, 2, 0xffd25a, 30);
        if (e.hp <= 0) this.kill(e);
        if (!b.pierces) {
          b.destroy();
          break;
        }
      }
    }
    this.particles.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);

    // ---------- camera is fixed (the world scrolls instead); it only carries screen shake
    this.shake = Math.max(0, this.shake - dt * 14);
    const sh = Math.round(this.shake);
    this.cam.setScroll(sh ? (Math.random() < 0.5 ? -sh : sh) : 0, sh ? (Math.random() < 0.5 ? -sh : sh) : 0);

    this.hud.setKills(this.score);
    this.hud.draw({
      started: true,
      hp: hx.hp,
      mode,
      t: beat.t,
      cyclePos: beat.t < FIRST_BARRAGE_AT ? (CYC * beat.t) / FIRST_BARRAGE_AT : p,
      beatFrac: beat.beatFrac,
    });
  }
}
