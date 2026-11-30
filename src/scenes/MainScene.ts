/* HEXAPOD HAMMER - Main scene (phase 1 behaviour, ported to TypeScript)
   Music starts at 0. The player advances for 20 seconds, then follows the 144 BPM phase cycle:
     0.00 - 3.33  BARRAGE  planted, sustained raid fire on every 16th note (+ minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  walk, hop, light cannon
    16.67 - 20.00 LATCH    legs clamp down (6 clanks in the music), armor up, weapons charging            */
import Phaser from 'phaser';
import { BARRAGE_END, BEST_KEY, BPM, CYC, FIRST_BARRAGE_AT, GY, H, LATCH_START, SHOTS, START_AT, W } from '../config';
import { phaseAt } from '../systems/cycle';
import { MusicClock } from '../systems/musicClock';
import type { Bullet, Enemy, Keys, Mode, Particle, Walker } from '../types';

type BitmapText = Phaser.GameObjects.BitmapText;

export class MainScene extends Phaser.Scene {
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private far!: Phaser.GameObjects.TileSprite;
  private mid!: Phaser.GameObjects.TileSprite;
  private ground!: Phaser.GameObjects.TileSprite;
  private rb!: Walker;
  private spr!: Phaser.GameObjects.Sprite;
  private tur!: Phaser.GameObjects.Image;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private parts: Particle[] = [];
  private camX = 0;
  private look = 0;
  private shake = 0;
  private kick = 0;
  private score = 0;
  private spawnT = 2;
  private lightCd = 0;
  private shotIdx = 0;
  private started = false;
  private dead = false;
  private lastMode: Mode = 'move';
  private flashT = 0;
  private moved = false;
  private best = 0;
  private aim = { wa: 0 };
  private keys!: Keys;
  private clock!: MusicClock;
  private music?: Phaser.Sound.BaseSound;

  private hud!: Phaser.GameObjects.Graphics;
  private edge!: Phaser.GameObjects.Graphics;
  private dim!: Phaser.GameObjects.Rectangle;
  private ov: BitmapText[] = [];
  private tKills!: BitmapText;
  private tMode!: BitmapText;

  constructor() {
    super('Main');
  }

  create(): void {
    this.sound.stopAll();
    const cam = (this.cam = this.cameras.main);
    cam.setRoundPixels(true);
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0);
    this.far = this.add.tileSprite(0, GY - 104, W, 110, 'far').setOrigin(0).setScrollFactor(0).setDepth(1);
    this.mid = this.add.tileSprite(0, GY - 74, W, 80, 'mid').setOrigin(0).setScrollFactor(0).setDepth(2);
    this.ground = this.add.tileSprite(0, GY, W, H - GY, 'ground').setOrigin(0).setScrollFactor(0).setDepth(3);

    this.rb = { x: 60, y: GY, vx: 0, vy: 0, face: 1, hp: 100, walk: 0, inv: 0, air: false };
    this.spr = this.add.sprite(60, GY, 'hex', 7).setOrigin(0.5, 30 / 32).setDepth(6);
    this.tur = this.add.image(0, 0, 'turret').setOrigin(5 / 28, 6 / 12).setDepth(7);

    // Scene instances are reused on restart, so reset all run state here.
    this.bullets = [];
    this.enemies = [];
    this.parts = [];
    this.camX = this.rb.x - W / 2;
    this.look = 0;
    this.shake = 0;
    this.kick = 0;
    this.score = 0;
    this.spawnT = 2;
    this.lightCd = 0;
    this.shotIdx = 0;
    this.started = false;
    this.dead = false;
    this.lastMode = 'move';
    this.flashT = 0;
    this.moved = false;
    this.best = 0;
    this.music = undefined;
    this.clock = new MusicClock(this.sound);
    try {
      this.best = +(localStorage.getItem(BEST_KEY) ?? 0) || 0;
    } catch {
      /* storage unavailable (private mode / sandboxed iframe) */
    }

    const kb = this.input.keyboard;
    if (!kb) throw new Error('Keyboard input is unavailable');
    this.keys = kb.addKeys('W,A,S,D,SPACE,LEFT,RIGHT,UP,R,M') as Keys;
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

    this.hud = this.add.graphics().setScrollFactor(0).setDepth(20);
    const T = (x: number, y: number, s: string, sc = 1, tint = 0xffffff): BitmapText =>
      this.add.bitmapText(x, y, 'px', s).setScale(sc).setTint(tint).setScrollFactor(0).setDepth(21);
    T(6, 14, 'HULL');
    this.tKills = T(314, 6, 'KILLS 0').setOrigin(1, 0);
    this.tMode = T(160, 15, '').setOrigin(0.5, 0);
    T(314, 14, 'BEST ' + this.best, 1, 0x8c7aa0).setOrigin(1, 0);
    this.dim = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.6).setOrigin(0).setScrollFactor(0).setDepth(30);
    this.ov = [
      T(160, 40, 'HEXAPOD HAMMER', 3, 0xff9628).setOrigin(0.5, 0),
      T(160, 76, 'PHASE 1 PROTOTYPE', 1, 0x8c7aa0).setOrigin(0.5, 0),
      T(160, 100, 'CLICK OR PRESS SPACE TO START', 1).setOrigin(0.5, 0),
      T(160, 122, 'A D MOVE   SPACE HOP   MOUSE AIM', 1, 0xb8c0d8).setOrigin(0.5, 0),
      T(160, 132, 'M MUTE   R RESTART', 1, 0xb8c0d8).setOrigin(0.5, 0),
      T(160, 150, 'SURVIVE UNTIL THE BARRAGE. THEN MOW THEM DOWN.', 1, 0xff3846).setOrigin(0.5, 0),
    ];
    this.ov.forEach((o) => o.setDepth(31));
    this.edge = this.add.graphics().setScrollFactor(0).setDepth(19);
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.dim.setVisible(false);
    this.ov.forEach((o) => o.setVisible(false));
    this.music = this.sound.add('music', { loop: true, volume: 0.9, seek: START_AT });
    this.clock.bind(this.music);
    this.music.play();
  }

  private puff(x: number, y: number, n: number, col = 0xb89aa8, up = 40): void {
    for (let i = 0; i < n; i++) {
      const s = this.add.rectangle(x, y, 2, 2, col).setDepth(9);
      this.parts.push({ s, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * up, g: 90, life: 0.3 + Math.random() * 0.3 });
    }
  }

  private muzzle(): { x: number; y: number } {
    const a = this.aim.wa;
    const tx = this.tur.x;
    const ty = this.tur.y;
    return { x: tx + Math.cos(a) * 26, y: ty + Math.sin(a) * 26 };
  }

  private fire(heavy: boolean): void {
    const rb = this.rb;
    const m = this.muzzle();
    const a = this.aim.wa + (Math.random() - 0.5) * (heavy ? 0.05 : 0.02);
    const sp = heavy ? 420 : 280;
    const s = this.add.image(m.x, m.y, heavy ? 'bullet_b' : 'bullet_s').setRotation(a).setDepth(8);
    this.bullets.push({ s, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: heavy ? 3 : 1, life: heavy ? 0.8 : 1.0, hit: new Set() });
    const f = this.add
      .sprite(m.x, m.y, 'flash', heavy ? Phaser.Math.Between(1, 2) : 0)
      .setOrigin(3 / 16, 0.5)
      .setRotation(a)
      .setDepth(9);
    this.time.delayedCall(heavy ? 45 : 35, () => f.destroy());
    if (heavy) {
      // casing + recoil + shake
      const c = this.add.image(this.tur.x, this.tur.y - 2, 'casing').setDepth(9);
      this.parts.push({ s: c, vx: -rb.face * (20 + Math.random() * 30), vy: -(40 + Math.random() * 40), g: 320, life: 0.7, fade: true });
      this.shake = Math.max(this.shake, 2.2);
      this.kick = 4;
      if (Math.random() < 0.5) this.puff(rb.x - rb.face * 16, GY - 1, 1, 0xb89aa8, 25);
    } else this.kick = 1.5;
  }

  private spawn(): void {
    if (this.enemies.length > 45) return;
    const rb = this.rb;
    const side = Math.random() < 0.7 ? 1 : -1;
    const x = rb.x + side * (215 + Math.random() * 30);
    if (Math.random() < 0.45) {
      const y = 50 + Math.random() * 70;
      const s = this.add.sprite(x, y, 'drone').setDepth(5).play('drone');
      this.enemies.push({ s, type: 'drone', hp: 3, spd: 38 + Math.random() * 16, base: y, ph: Math.random() * 6 });
    } else {
      const s = this.add.sprite(x, GY - 6, 'crawler').setDepth(5).play('crawler');
      this.enemies.push({ s, type: 'crawler', hp: 4, spd: 26 + Math.random() * 12 });
    }
  }

  private kill(e: Enemy): void {
    this.score++;
    const b = this.add.sprite(e.s.x, e.s.y, 'boom').setDepth(9).play('boom');
    b.once('animationcomplete', () => b.destroy());
    this.puff(e.s.x, e.s.y, 3, 0xffd25a, 50);
    this.shake = Math.max(this.shake, 0.8);
    e.s.destroy();
    e.dead = true;
  }

  private hurt(n: number): void {
    const rb = this.rb;
    if (rb.inv > 0 || this.dead) return;
    rb.hp -= n;
    rb.inv = 0.25;
    this.flashT = 0.08;
    this.shake = Math.max(this.shake, 2);
    if (rb.hp <= 0) this.die();
  }

  private die(): void {
    this.dead = true;
    this.music?.stop();
    this.dim.setVisible(true);
    const T = (y: number, s: string, sc: number, c: number): BitmapText =>
      this.add.bitmapText(160, y, 'px', s).setOrigin(0.5, 0).setScale(sc).setTint(c).setScrollFactor(0).setDepth(32);
    T(60, 'SYSTEM FAILURE', 3, 0xff3846);
    T(92, 'KILLS ' + this.score, 2, 0xffffff);
    T(116, 'CLICK OR SPACE TO REBOOT', 1, 0xb8c0d8);
    try {
      if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {
      /* storage unavailable */
    }
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const rb = this.rb;
    const k = this.keys;
    const cam = this.cam;
    if (!this.started || this.dead) {
      this.draw(0, 'move');
      return;
    }

    // ---------- music clock -> phase
    const t = this.clock.now(dt);
    const { mode, p } = phaseAt(t);
    const planted = mode !== 'move';
    if (mode !== this.lastMode) {
      if (mode === 'latch' || mode === 'move') this.puff(rb.x, GY - 1, 10, 0xb89aa8, 50);
      if (mode === 'latch') this.shake = Math.max(this.shake, 3);
      this.lastMode = mode;
    }

    // ---------- movement (heavy, planted during latch + barrage)
    const dir = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    rb.vx += ((planted ? 0 : dir * 58) - rb.vx) * Math.min(1, dt * (planted ? 14 : 8));
    rb.x += rb.vx * dt;
    if (!planted && (k.SPACE.isDown || k.W.isDown || k.UP.isDown) && !rb.air) {
      rb.vy = -175;
      rb.air = true;
    }
    rb.vy += (planted ? 1100 : 520) * dt;
    rb.y += rb.vy * dt;
    if (rb.y >= GY) {
      if (rb.air && rb.vy > 120) this.puff(rb.x, GY - 1, 6, 0xb89aa8, 40);
      rb.y = GY;
      rb.vy = 0;
      rb.air = false;
    }
    rb.inv = Math.max(0, rb.inv - dt);

    // ---------- aim (mouse), turret
    const ptr = this.input.activePointer;
    ptr.updateWorldPoint(cam);
    const ty = rb.y - 21 + (planted ? 3 : 0);
    const tx = rb.x;
    const mx = this.moved ? ptr.worldX : tx + rb.face * 100;
    const my = this.moved ? ptr.worldY : ty;
    const dx = mx - tx;
    if (Math.abs(dx) > 6) rb.face = dx < 0 ? -1 : 1;
    const ang = Phaser.Math.Clamp(Math.atan2(my - ty, Math.max(Math.abs(dx), 1)), -1.22, 0.44);
    this.aim = { wa: rb.face > 0 ? ang : Math.PI - ang };
    this.kick = Math.max(0, this.kick - dt * 28);
    this.tur
      .setPosition(Math.round(tx - Math.cos(this.aim.wa) * this.kick), Math.round(ty - Math.sin(this.aim.wa) * this.kick))
      .setRotation(this.aim.wa)
      .setFlipY(rb.face < 0);

    // ---------- sprite animation
    this.spr.setFlipX(rb.face < 0).setPosition(Math.round(rb.x), Math.round(rb.y));
    if (planted) this.spr.setFrame(6);
    else if (rb.air || Math.abs(rb.vx) < 4) this.spr.setFrame(rb.air ? 0 : 7);
    else {
      rb.walk += (Math.abs(rb.vx) * dt) / 16;
      this.spr.setFrame(Math.floor((rb.walk % 1) * 6));
    }
    this.flashT = Math.max(0, this.flashT - dt);
    if (this.flashT > 0) this.spr.setTintFill(0xffffff);
    else this.spr.clearTint();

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
      const s = e.s;
      const ex = rb.x - s.x;
      s.x += Math.sign(ex) * e.spd * dt;
      s.setFlipX(ex < 0);
      if (e.type === 'drone' && e.base !== undefined) {
        if (Math.abs(ex) < 130) e.base += (rb.y - 14 - e.base) * 0.5 * dt;
        s.y = e.base + Math.sin(time / 330 + (e.ph ?? 0)) * 7;
      }
      if (Math.abs(ex) > 420) {
        s.destroy();
        e.dead = true;
        continue;
      }
      if (Math.abs(ex) < 18 && Math.abs(s.y - (rb.y - 10)) < 16) {
        this.hurt(planted ? 4 : 8);
        this.kill(e);
      }
    }

    // ---------- bullets
    for (const b of this.bullets) {
      b.s.x += b.vx * dt;
      b.s.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.s.y > GY) {
        b.dead = true;
        b.s.destroy();
        continue;
      }
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e)) continue;
        if (Math.abs(b.s.x - e.s.x) < 10 && Math.abs(b.s.y - e.s.y) < 9) {
          b.hit.add(e);
          e.hp -= b.dmg;
          this.puff(b.s.x, b.s.y, 2, 0xffd25a, 30);
          if (e.hp <= 0) this.kill(e);
          if (b.dmg < 3) {
            // light shots stop, heavy rounds pierce
            b.dead = true;
            b.s.destroy();
            break;
          }
        }
      }
    }
    for (const q of this.parts) {
      q.vy += q.g * dt;
      q.s.x += q.vx * dt;
      q.s.y += q.vy * dt;
      q.life -= dt;
      if (q.s.y >= GY) {
        q.s.y = GY;
        q.vy = 0;
        q.vx *= 0.6;
      }
      if (q.fade) q.s.setAlpha(Math.min(1, q.life * 3));
      if (q.life <= 0) {
        q.s.destroy();
        q.dead = true;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.parts = this.parts.filter((q) => !q.dead);

    // ---------- camera (integer scroll = pixel perfect) + parallax
    this.look += (rb.face * 30 - this.look) * Math.min(1, dt * 3);
    this.camX += (rb.x - W / 2 + this.look - this.camX) * Math.min(1, dt * 6);
    this.shake = Math.max(0, this.shake - dt * 14);
    const sh = Math.round(this.shake);
    const sx = sh ? (Math.random() < 0.5 ? -sh : sh) : 0;
    const sy = sh ? (Math.random() < 0.5 ? -sh : sh) : 0;
    cam.setScroll(Math.round(this.camX) + sx, sy);
    this.far.tilePositionX = Math.round(this.camX * 0.12);
    this.mid.tilePositionX = Math.round(this.camX * 0.35);
    this.ground.tilePositionX = Math.round(this.camX);

    this.tKills.setText('KILLS ' + this.score);
    this.draw(t < FIRST_BARRAGE_AT ? (CYC * t) / FIRST_BARRAGE_AT : p, mode, t);
  }

  private draw(p: number, mode: Mode, t = FIRST_BARRAGE_AT): void {
    const g = this.hud;
    const rb = this.rb;
    const e = this.edge;
    g.clear();
    e.clear();
    g.fillStyle(0x14141e, 1).fillRect(5, 5, 62, 7).fillRect(99, 5, 122, 7);
    g.fillStyle(rb.hp > 30 ? 0x5ad66f : 0xff3846, 1).fillRect(6, 6, Math.max(0, Math.round((60 * rb.hp) / 100)), 5);
    const bw = 120;
    const a = Math.round((bw * BARRAGE_END) / CYC);
    const l = Math.round((bw * LATCH_START) / CYC);
    g.fillStyle(0xff3846, 1).fillRect(100, 6, a, 5);
    g.fillStyle(0x4a5470, 1).fillRect(100 + a, 6, l - a, 5);
    g.fillStyle(0xff9628, 1).fillRect(100 + l, 6, bw - l, 5);
    g.fillStyle(0xffffff, 1).fillRect(100 + Math.round((bw * p) / CYC) - 1, 3, 2, 11);
    if (!this.started) {
      this.tMode.setText('');
      return;
    }
    const beat = 60 / BPM;
    if (t < FIRST_BARRAGE_AT) {
      this.tMode.setText('BARRAGE IN ' + (FIRST_BARRAGE_AT - t).toFixed(1)).setTint(0xb8c0d8);
    } else if (mode === 'latch') {
      const pulse = 0.12 + 0.18 * Math.max(0, Math.cos(((p - LATCH_START) / beat) * 6.2832));
      e.fillStyle(0xff2030, pulse).fillRect(0, 0, W, 3).fillRect(0, H - 3, W, 3).fillRect(0, 0, 3, H).fillRect(W - 3, 0, 3, H);
      this.tMode.setText('LATCHING ' + (CYC - p).toFixed(1)).setTint(0xff9628);
    } else if (mode === 'barrage') {
      this.tMode.setText('FIRE!!! ' + (BARRAGE_END - p).toFixed(1)).setTint(0xff3846);
    } else this.tMode.setText('BARRAGE IN ' + (LATCH_START + 3.3333 - p).toFixed(1)).setTint(0xb8c0d8);
  }
}
