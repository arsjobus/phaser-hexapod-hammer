/* HEXAPOD HAMMER - Main scene (Phase 4: beat-scheduled enemy waves; Phase 3: layered walker, ground-locked shake)
   The run opens at 0:03.3 of the track (START_AT) and advances until the first barrage at 0:20, then follows the 144 BPM cycle
   (every pass of the 80 s loop barrages again at 0:00):
     0.00 - 3.33  BARRAGE  planted (scroll stops), sustained raid fire on every 16th note (+ minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  world scrolls, light cannon
     16.67 - 20.00 LATCH   legs clamp down (6 clanks in the music), armor up, weapons charging            */
import Phaser from 'phaser';
import { BEST_KEY, CYC, FIRE_LEAD, FIRST_BARRAGE_AT, GY, H, MAX_ENEMIES, SHOTS, START_AT, W } from '../config';
import { CYCLE_SCRIPT, WAVES, validateWaves } from '../data/waves';
import { Bullet } from '../entities/Bullet';
import { Enemy } from '../entities/Enemy';
import type { BrainCtx } from '../entities/enemyBrain';
import { EnemyShot } from '../entities/EnemyShot';
import { HULL_CY, HULL_HALF_H, HULL_HALF_W, Hexapod } from '../entities/Hexapod';
import { BeatClock } from '../systems/beatClock';
import { Particles } from '../systems/particles';
import { ScrollSystem } from '../systems/scroll';
import { WaveDirector, type SpawnOrder } from '../systems/waves';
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
  private shots: EnemyShot[] = [];
  private director = new WaveDirector(CYCLE_SCRIPT, WAVES);
  private shake = 0;
  private score = 0;
  private lightCd = 0;
  private shotIdx = 0;
  private barrageId = -1;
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
    // The ground is the one background layer that is NOT pinned to the screen: it rides the camera shake together
    // with the hexapod, enemies and particles, so the feet can never visibly lift off it. It is oversized to cover
    // the shake margin (the sky/skylines stay put, which reads as the world rumbling against the horizon).
    const ground = this.add.tileSprite(-8, GY, W + 16, H - GY + 8, 'ground').setOrigin(0).setDepth(3);

    // Scene instances are reused on restart, so reset all run state here.
    this.scroll = new ScrollSystem().addLayer(far, 0.12).addLayer(mid, 0.35).addLayer(ground, 1);
    this.hexapod = new Hexapod(this);
    this.particles = new Particles(this);
    this.beats = new BeatClock(this.sound);
    this.bullets = [];
    this.enemies = [];
    this.shots = [];
    this.director.reset();
    validateWaves();
    this.shake = 0;
    this.score = 0;
    this.lightCd = 0;
    this.shotIdx = 0;
    this.barrageId = -1;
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
      this.label(160, 76, 'PHASE 3 PROTOTYPE', 1, 0x8c7aa0),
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
      if (Math.random() < 0.5) this.particles.puff(hx.footX(Math.floor(Math.random() * 6)), GY - 1, 1, 0xb89aa8, 25);
    } else hx.recoil(1.5);
  }

  private spawn(order: SpawnOrder): void {
    if (this.enemies.length >= MAX_ENEMIES) return;
    this.enemies.push(Enemy.create(this, order));
  }

  /** A gunner fires an aimed bolt at the hull. */
  private enemyFire(e: Enemy): void {
    const hx = this.hexapod;
    const m = e.muzzle();
    const a = Math.atan2(hx.y - HULL_CY - m.y, hx.x - m.x);
    this.shots.push(new EnemyShot(this, m.x, m.y, a, e.def.shotSpeed ?? 90, e.def.shotDmg ?? 5));
    const f = this.add.sprite(m.x, m.y, 'flash', 0).setOrigin(3 / 16, 0.5).setRotation(a).setDepth(9).setTint(0xff4060);
    this.time.delayedCall(60, () => f.destroy());
  }

  /** A heavy pounds the hull. */
  private slam(e: Enemy): void {
    this.hurt(e.def.slamDmg ?? 8);
    this.shake = Math.max(this.shake, 3);
    this.particles.puff(e.x - 12, GY - 1, 6, 0xb89aa8, 45);
  }

  private kill(e: Enemy): void {
    this.score += e.def.score;
    const big = e.def.box.w >= 28;
    const b = this.add
      .sprite(e.sprite.x, e.def.ground ? e.sprite.y - e.def.box.h / 2 : e.sprite.y, 'boom')
      .setDepth(9)
      .setScale(big ? 2 : 1)
      .play('boom');
    b.once('animationcomplete', () => b.destroy());
    this.particles.puff(e.sprite.x, e.sprite.y, big ? 8 : 3, 0xffd25a, 50);
    this.shake = Math.max(this.shake, big ? 2 : 0.8);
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
      this.hud.draw({ started: false, hp: hx.hp, mode: 'move', t: 0, intro: true, cyclePos: 0, beatFrac: 0 });
      return;
    }

    // ---------- music clock -> beat, bar, phase
    const beat = this.beats.update(dt);
    const { mode, p } = beat;
    const planted = mode !== 'move';
    const intro = beat.loop === 0 && beat.t < FIRST_BARRAGE_AT;
    if (mode !== this.lastMode) {
      if (mode === 'latch' || mode === 'move') for (let i = 0; i < 6; i++) this.particles.puff(hx.footX(i), GY - 1, 2, 0xb89aa8, 50);
      if (mode === 'latch') this.shake = Math.max(this.shake, 3);
      this.lastMode = mode;
    }

    // ---------- world scroll (stops while planted) + hexapod (anchored, aims with the mouse)
    // The world only moves once the feet are free again, and stops as they plant, so planted feet never slide.
    this.scroll.update(dt, planted || hx.legsPlanted);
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
      // Each barrage has an id (it keeps counting across loops of the track), so the SHOTS table restarts exactly
      // once per barrage - never from a mode flicker - and a slow frame just fires the missed shots together.
      if (beat.barrageId !== this.barrageId) {
        this.barrageId = beat.barrageId;
        this.shotIdx = 0;
      }
      while (this.shotIdx < SHOTS.length && p + FIRE_LEAD >= SHOTS[this.shotIdx]) {
        this.fire(true);
        this.shotIdx++;
      }
    } else {
      // Keep normal fire going through the planted latch phase as well.
      this.lightCd -= dt;
      if (this.lightCd <= 0) {
        this.fire(false);
        this.lightCd = 0.22;
      }
    }

    // ---------- waves: scheduled on the music's beat/bar clock, never on seconds
    for (const order of this.director.update(beat.runBeat)) this.spawn(order);

    // ---------- enemies (each runs its own state machine: enter -> hold in slot -> attack on a bar line)
    const ctx: BrainCtx = { dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, hullY: hx.y - HULL_CY, groundY: GY };
    for (const e of this.enemies) {
      const ev = e.update(ctx);
      if (ev.fire) this.enemyFire(e);
      if (ev.slam) this.slam(e);
      if (ev.crashed) {
        this.particles.puff(e.x, GY - 1, 6, 0xffd25a, 50);
        e.destroy();
        continue;
      }
      if (e.rams(hx.x, ctx.hullY)) {
        this.hurt(Math.ceil(e.def.ram * (planted ? 0.5 : 1)));
        this.kill(e);
      }
    }

    // ---------- enemy bolts: they hurt the hull, but any round of yours shoots them down
    for (const s of this.shots) {
      s.update(dt);
      if (s.dead) continue;
      if (Math.abs(s.sprite.x - hx.x) < HULL_HALF_W + 2 && Math.abs(s.sprite.y - ctx.hullY) < HULL_HALF_H + 2) {
        this.hurt(s.dmg);
        this.particles.puff(s.sprite.x, s.sprite.y, 3, 0xff4060, 30);
        s.destroy();
        continue;
      }
      for (const b of this.bullets) {
        if (b.dead || Math.abs(b.sprite.x - s.sprite.x) > 6 || Math.abs(b.sprite.y - s.sprite.y) > 5) continue;
        this.particles.puff(s.sprite.x, s.sprite.y, 3, 0xffd25a, 30);
        s.destroy();
        if (!b.pierces) b.destroy();
        break;
      }
    }

    // ---------- bullets
    for (const b of this.bullets) {
      b.update(dt);
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e) || !e.contains(b.sprite.x, b.sprite.y)) continue;
        b.hit.add(e);
        e.hurt(b.dmg);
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
    this.shots = this.shots.filter((s) => !s.dead);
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
      intro,
      cyclePos: intro ? (CYC * beat.t) / FIRST_BARRAGE_AT : p,
      beatFrac: beat.beatFrac,
    });
  }
}
