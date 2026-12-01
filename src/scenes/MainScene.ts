/* HEXAPOD HAMMER - Main scene (Phase 6: levels; Phase 5: beat-map sync + curriculum; Phase 4: beat-scheduled enemy waves; Phase 3: layered walker)
   The run opens at the beat map's startBeat (bar 2, 0:03.3) and advances until the first barrage at 0:20, then follows the
   144 BPM cycle from src/data/beatmaps (every pass of the 80 s loop barrages again at 0:00):
     0.00 - 3.33  BARRAGE  planted (scroll stops), raid fire from the beat map's pattern (16ths + minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  world scrolls, light cannon on the 8th notes; the last bar is the telegraphed latch warning
     16.67 - 20.00 LATCH   the clanks play and the world keeps slowing; the legs clamp at the END of it, on the drop
   What is fired and which enemies come is decided by the lesson of the current cycle of the current level
   (src/data/levels.ts builds each level from the lessons in src/data/curriculum.ts).                                     */
import Phaser from 'phaser';
import { BARRAGE_REPAIR, BEAT, BEST_KEY, FIRE_LEAD, GY, H, MAX_ENEMIES, START_AT, W } from '../config';
import { patternOf } from '../data/beatmap';
import { STAGE_TINT, validateCurriculum, type Lesson } from '../data/curriculum';
import { LEVELS, buildLevel, validateLevels, type Level } from '../data/levels';
import { WAVES, validateWaves } from '../data/waves';
import { Bullet } from '../entities/Bullet';
import { Enemy } from '../entities/Enemy';
import type { BrainCtx } from '../entities/enemyBrain';
import { EnemyShot } from '../entities/EnemyShot';
import { HULL_CY, HULL_HALF_H, HULL_HALF_W, Hexapod } from '../entities/Hexapod';
import { BeatClock } from '../systems/beatClock';
import { BeatFx } from '../systems/beatFx';
import { currentOffset } from '../systems/calibration';
import { Particles } from '../systems/particles';
import { rankFor, unlockLevels, unlockedLevels } from '../systems/progress';
import { ScrollSystem } from '../systems/scroll';
import { WaveDirector, type SpawnOrder } from '../systems/waves';
import type { Keys, Mode } from '../types';
import { Coach } from '../ui/Coach';
import { DebugOverlay } from '../ui/DebugOverlay';
import { Hud } from '../ui/Hud';

type BitmapText = Phaser.GameObjects.BitmapText;

export class MainScene extends Phaser.Scene {
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private hexapod!: Hexapod;
  private scroll!: ScrollSystem;
  private beats!: BeatClock;
  private particles!: Particles;
  private hud!: Hud;
  private coach!: Coach;
  private debug!: DebugOverlay;
  private beatFx!: BeatFx;
  private levelIdx = 0;
  private level: Level = buildLevel(0);
  private unlocked = 1;
  private won = false;
  private lesson: Lesson = buildLevel(0).lessonAt(0);
  private lastEighth = -1;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private shots: EnemyShot[] = [];
  private director = new WaveDirector((cycle) => this.level.lessonAt(cycle).script, WAVES);
  private shake = 0;
  private score = 0;
  private shotIdx = 0;
  private barrageId = -1;
  private started = false;
  private dead = false;
  private lastMode: Mode = 'move';
  private lastPlanted = false;
  private moved = false;
  private best = 0;
  private keys!: Keys;
  private music?: Phaser.Sound.BaseSound;

  private dim!: Phaser.GameObjects.Rectangle;
  private ov: BitmapText[] = [];

  constructor() {
    super('Main');
  }

  /** `level` (0-based) comes from a restart or the level select; the first boot starts on the first level. */
  init(data?: { level?: number }): void {
    this.levelIdx = Math.min(LEVELS.length - 1, Math.max(0, Math.floor(data?.level ?? 0)));
  }

  create(): void {
    this.sound.stopAll();
    this.cam = this.cameras.main;
    this.cam.setRoundPixels(true);

    // Background layers never move on their own: ScrollSystem drives them (and the enemies).
    this.unlocked = unlockedLevels();
    this.levelIdx = Math.min(this.levelIdx, this.unlocked - 1);
    this.level = buildLevel(this.levelIdx);
    this.won = false;
    const pal = this.level.def.palette;
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0).setTint(pal.sky);
    const far = this.add.tileSprite(0, GY - 104, W, 110, 'far').setOrigin(0).setScrollFactor(0).setDepth(1).setTint(pal.far);
    const mid = this.add.tileSprite(0, GY - 74, W, 80, 'mid').setOrigin(0).setScrollFactor(0).setDepth(2).setTint(pal.mid);
    // The ground is the one background layer that is NOT pinned to the screen: it rides the camera shake together
    // with the hexapod, enemies and particles, so the feet can never visibly lift off it. It is oversized to cover
    // the shake margin (the sky/skylines stay put, which reads as the world rumbling against the horizon).
    const ground = this.add.tileSprite(-8, GY, W + 16, H - GY + 8, 'ground').setOrigin(0).setDepth(3).setTint(pal.ground);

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
    validateCurriculum();
    validateLevels();
    this.beatFx = new BeatFx(this);
    this.shake = 0;
    this.score = 0;
    this.lastEighth = -1;
    this.lesson = this.level.lessonAt(0);
    this.shotIdx = 0;
    this.barrageId = -1;
    this.started = false;
    this.dead = false;
    this.lastMode = 'move';
    this.lastPlanted = false;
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
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,SPACE,R,M,C,F2') as Keys;
    this.input.on('pointermove', () => {
      this.moved = true;
    });
    this.input.on('pointerdown', () => this.confirm());
    kb.on('keydown-SPACE', () => this.confirm());
    kb.on('keydown-R', () => {
      if (this.started) this.scene.restart({ level: this.levelIdx });
    });
    kb.on('keydown-LEFT', () => this.pick(-1));
    kb.on('keydown-RIGHT', () => this.pick(1));
    kb.on('keydown-M', () => {
      this.sound.mute = !this.sound.mute;
    });
    kb.on('keydown-C', () => {
      if (!this.started) this.scene.start('Calibrate');
    });
    kb.on('keydown-F2', () => this.debug.toggle());

    this.hud = new Hud(this, this.best);
    this.coach = new Coach(this);
    this.debug = new DebugOverlay(this);
    this.dim = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.6).setOrigin(0).setScrollFactor(0).setDepth(30);
    const def = this.level.def;
    this.ov = [
      this.label(160, 36, 'HEXAPOD HAMMER', 3, 0xff9628),
      this.label(160, 55, 'PHASE 6 PROTOTYPE', 1, 0x8c7aa0),
      this.label(160, 67, `${this.levelIdx + 1}/${LEVELS.length} ${def.name}`, 2, 0xffd25a),
      this.label(160, 82, def.blurb, 1, 0xb8c0d8),
      this.label(160, 92, this.unlocked > 1 ? 'LEFT RIGHT CHOOSE LEVEL' : 'CLEAR A LEVEL TO UNLOCK THE NEXT', 1, 0x8c7aa0),
      this.label(160, 106, 'CLICK OR PRESS SPACE TO START', 1),
      this.label(160, 118, 'A D NUDGE   MOUSE AIM', 1, 0xb8c0d8),
      this.label(160, 127, 'M MUTE   R RESTART   F2 DEBUG', 1, 0xb8c0d8),
      this.label(160, 136, 'C CALIBRATE AUDIO' + this.offsetNote(), 1, 0xb8c0d8),
      this.label(160, 152, 'SURVIVE UNTIL THE BARRAGE. THEN MOW THEM DOWN.', 1, 0xff3846),
    ];
  }

  /** SPACE / click: start, reboot after a defeat, or move on after a victory. */
  private confirm(): void {
    if (this.won) this.scene.restart({ level: Math.min(LEVELS.length - 1, this.levelIdx + (this.levelIdx < LEVELS.length - 1 ? 1 : 0)) });
    else if (this.dead) this.scene.restart({ level: this.levelIdx });
    else this.begin();
  }

  /** LEFT / RIGHT on the title card: browse the unlocked levels. */
  private pick(d: number): void {
    if (this.started || this.dead || this.won) return;
    const n = Math.min(this.unlocked - 1, Math.max(0, this.levelIdx + d));
    if (n !== this.levelIdx) this.scene.restart({ level: n });
  }

  /** " (-12 MS)" when the player has calibrated an audio offset, so it is visible on the title screen. */
  private offsetNote(): string {
    const o = Math.round(currentOffset() * 1000);
    return o === 0 ? '' : ` (${o > 0 ? '+' : '-'}${Math.abs(o)} MS)`;
  }

  private label(x: number, y: number, s: string, scale = 1, tint = 0xffffff, depth = 31): BitmapText {
    return this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setScrollFactor(0).setDepth(depth);
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.dim.setVisible(false);
    this.ov.forEach((o) => o.setVisible(false));
    this.music = this.sound.add('music', { loop: true, volume: 0.9 });
    this.beats.bind(this.music);
    // The seek MUST be passed to play(): Phaser's play() calls resetConfig(), which zeroes a seek that was given to
    // sound.add(). That silently started the track at 0:00 while the clock assumed START_AT, so the audio ran exactly
    // START_AT (3.33 s = one red segment) behind the game and the raid fire was heard after the red had ended.
    this.music.play({ seek: START_AT });
    this.coach.say(`LEVEL ${this.levelIdx + 1}: ${this.level.def.name}`, 3);
  }

  /** `accent`: a light shot that lands on a kick of the beat map gets the bigger flash and a harder recoil. */
  private fire(heavy: boolean, accent = false): void {
    const hx = this.hexapod;
    const m = hx.muzzle();
    const a = hx.aimAngle + (Math.random() - 0.5) * (heavy ? 0.05 : 0.02);
    this.bullets.push(new Bullet(this, m.x, m.y, a, heavy));
    const f = this.add
      .sprite(m.x, m.y, 'flash', heavy ? Phaser.Math.Between(1, 2) : accent ? 1 : 0)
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
    } else hx.recoil(accent ? 2.5 : 1.5);
  }

  private spawn(order: SpawnOrder): void {
    if (this.enemies.length >= MAX_ENEMIES) return;
    const e = Enemy.create(this, order);
    e.hp = Math.max(1, Math.round(e.hp * this.level.def.hpMul));
    this.enemies.push(e);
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

  /** Damage is scaled by the lesson (gentler while the player is still learning) but a hit always costs at least 1. */
  private hurt(n: number): void {
    const dmg = Math.max(1, Math.round(n * this.lesson.dmgScale));
    if (this.dead || !this.hexapod.takeHit(dmg)) return;
    this.shake = Math.max(this.shake, 2);
    if (this.hexapod.hp <= 0) this.die();
  }

  private die(): void {
    this.dead = true;
    this.coach.hide();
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

  /** The barrage after the boss gate has finished the level: results card, rank, next level unlocked. */
  private win(): void {
    this.won = true;
    this.coach.hide();
    this.music?.stop();
    const hull = Math.max(0, Math.round(this.hexapod.hp));
    const last = this.levelIdx >= LEVELS.length - 1;
    this.unlocked = unlockLevels(this.levelIdx + 2);
    this.dim.setVisible(true);
    this.label(160, 38, last ? 'ALL LEVELS CLEAR' : 'LEVEL CLEAR', 3, 0x5ad66f, 32);
    this.label(160, 66, `${this.levelIdx + 1}/${LEVELS.length} ${this.level.def.name}`, 1, 0xffd25a, 32);
    this.label(160, 84, 'KILLS ' + this.score, 2, 0xffffff, 32);
    this.label(160, 104, `HULL ${hull}%   RANK ${rankFor(hull)}`, 2, 0xffffff, 32);
    this.label(160, 132, last ? 'CLICK OR SPACE TO PLAY AGAIN' : 'CLICK OR SPACE FOR THE NEXT LEVEL', 1, 0xb8c0d8, 32);
    try {
      if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {
      /* storage unavailable */
    }
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    if (this.dead || this.won) return;
    const hx = this.hexapod;
    if (!this.started) {
      this.hud.draw({ started: false, hp: hx.hp, mode: 'move', cyclePos: 0, beatFrac: 0, warn: false, beatsToLatch: 0 });
      return;
    }

    // ---------- music clock -> beat, bar, phase
    const beat = this.beats.update(dt);
    const { mode, p } = beat;
    // The barrage that opens the cycle after the boss gate finishes the level (the boss has had its whole cycle).
    if (beat.cycle >= this.level.cycles && mode !== 'barrage') {
      this.win();
      return;
    }
    // Legs clamp at the END of the orange latch segment so the plant lands on the drop; the barrage is always planted.
    const planted = beat.planted;
    this.lesson = this.level.lessonAt(beat.cycle);
    if (planted !== this.lastPlanted) {
      // The clamp (on the drop) and the release (when the barrage ends) kick up dust; the clamp also slams the ground.
      for (let i = 0; i < 6; i++) this.particles.puff(hx.footX(i), GY - 1, 2, 0xb89aa8, 50);
      if (planted) this.shake = Math.max(this.shake, 3);
      this.lastPlanted = planted;
    }
    if (mode !== this.lastMode) {
      if (this.lastMode === 'barrage') {
        // The barrage is over: the reactor cools down and the hull patches itself.
        const fixed = hx.repair(BARRAGE_REPAIR);
        if (fixed > 0) this.coach.say('HULL REPAIRED +' + fixed, 2);
      }
      this.lastMode = mode;
    }

    // ---------- beat-reactive visuals; the latch clanks (accent beats while planting) shake the ground a little
    const fx = this.beatFx.update(beat);
    if (fx.edge && fx.accent && mode === 'latch' && !planted) this.shake = Math.max(this.shake, 1);

    // ---------- world scroll (stops while planted) + hexapod (anchored, aims with the mouse)
    // The world only moves once the feet are free again, and stops as they plant, so planted feet never slide.
    // It slows through the warning bar and the whole orange latch segment (beat.slow), so the clamp is felt coming.
    this.scroll.update(dt, planted || hx.legsPlanted, beat.slow);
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
      // Each barrage has an id (it keeps counting across loops of the track), so the beat map's fire pattern restarts
      // exactly once per barrage - never from a mode flicker - and a slow frame just fires the missed shots together.
      if (beat.barrageId !== this.barrageId) {
        this.barrageId = beat.barrageId;
        this.shotIdx = 0;
      }
      const pattern = patternOf(beat.section);
      while (this.shotIdx < pattern.length && beat.sectionT + FIRE_LEAD >= pattern[this.shotIdx] * BEAT) {
        this.fire(true);
        this.shotIdx++;
      }
    } else {
      // The light cannon fires on the 8th notes (so it is part of the music), also through the planted latch phase.
      const eighth = Math.floor((beat.runBeat + FIRE_LEAD / BEAT) * 2);
      if (eighth !== this.lastEighth) {
        this.lastEighth = eighth;
        this.fire(false, beat.accent && eighth % 2 === 0);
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
    this.hud.setLesson(this.lesson.stage === 'gate' ? this.lesson.title : this.lesson.stage.toUpperCase() + ' ' + this.lesson.title, STAGE_TINT[this.lesson.stage]);
    this.hud.setLevel(`LV ${this.levelIdx + 1}  CYCLE ${Math.min(this.level.cycles, beat.cycle + 1)}/${this.level.cycles}`);
    this.coach.update(dt, this.lesson, beat.barInCycle);
    this.hud.draw({ started: true, hp: hx.hp, mode, cyclePos: p, beatFrac: beat.beatFrac, warn: beat.warn, beatsToLatch: beat.beatsToLatch });
    this.debug.update(delta, beat, this.beats.info());
  }
}
