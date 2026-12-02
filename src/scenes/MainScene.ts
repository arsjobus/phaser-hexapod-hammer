/* HEXAPOD HAMMER - Main scene (Phase 7: shield, bosses, barrage feed, aim keys + gamepad; Phase 6: levels; Phase 5: beat-map sync + curriculum; Phase 4: beat-scheduled enemy waves; Phase 3: layered walker)
   The run opens at the beat map's startBeat (bar 2, 0:03.3) and advances until the first barrage at 0:20, then follows the
   144 BPM cycle from src/data/beatmaps (every pass of the 80 s loop barrages again at 0:00):
     0.00 - 3.33  BARRAGE  planted (scroll stops), raid fire from the beat map's pattern (16ths + minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  world scrolls, light cannon on the 8th notes; the last bar is the telegraphed latch warning
     16.67 - 20.00 LATCH   the clanks play and the world keeps slowing; the legs clamp at the END of it, on the drop
   What is fired and which enemies come is decided by the lesson of the current cycle of the current level
   (src/data/levels.ts builds each level from the lessons in src/data/curriculum.ts).                                     */
import Phaser from 'phaser';
import { BARRAGE_REPAIR, BEAT, BEST_KEY, CYCLE_BEATS, FIRE_LEAD, GY, H, MAX_ENEMIES, START_AT, W } from '../config';
import { patternOf } from '../data/beatmap';
import { STAGE_TINT, validateCurriculum, type Lesson } from '../data/curriculum';
import { bossDef, validateBosses } from '../data/bosses';
import { convoyLabel, validateCheers } from '../data/convoy';
import { LEVELS, buildLevel, validateLevels, type Gate, type Level } from '../data/levels';
import { WAVES, validateWaves } from '../data/waves';
import { Boss } from '../entities/Boss';
import type { BossShot } from '../entities/bossBrain';
import { Bullet } from '../entities/Bullet';
import { Convoy } from '../entities/Convoy';
import { Enemy } from '../entities/Enemy';
import type { BrainCtx } from '../entities/enemyBrain';
import { EnemyShot } from '../entities/EnemyShot';
import { HULL_CY, Hexapod, type Contact } from '../entities/Hexapod';
import { BeatClock } from '../systems/beatClock';
import { BeatFx } from '../systems/beatFx';
import { isPixelPerfect, togglePixelPerfect } from '../systems/display';
import { FEED_STOCK, FeedDirector, type FodderType } from '../systems/feed';
import { PadInput } from '../systems/gamepad';
import { onKey } from '../systems/keys';
import { Particles } from '../systems/particles';
import { rankFor, unlockLevels, unlockedLevels } from '../systems/progress';
import { ScrollSystem } from '../systems/scroll';
import { ShieldFx } from '../systems/shieldFx';
import { WaveDirector, type SpawnOrder } from '../systems/waves';
import type { Keys, Mode } from '../types';
import { Coach } from '../ui/Coach';
import { DebugOverlay } from '../ui/DebugOverlay';
import { Hud } from '../ui/Hud';
import { Menu } from '../ui/Menu';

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
  private shieldFx!: ShieldFx;
  private pad!: PadInput;
  private feed = new FeedDirector();
  private fodder: readonly FodderType[] = ['crawler'];
  private fodderLesson = '';
  private boss?: Boss;
  private bossCycle = 0;
  private bossBoomT = 0;
  private bossDyingT = 0;
  private spawnedGates = new Set<number>();
  private finishing = false;
  private sawBarrage = false;
  private leaving = false;
  private aimSource: 'pointer' | 'manual' = 'pointer';
  private convoy?: Convoy;
  private menu?: Menu;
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
  /** Texts of the current overlay card (audio unlock, defeat, victory). */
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
    this.cam.setRoundPixels(isPixelPerfect());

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
    this.convoy = new Convoy(this, this.level.def.convoy, this.hexapod.x);
    this.menu = undefined;
    this.ov = [];
    this.particles = new Particles(this);
    this.beats = new BeatClock(this.sound);
    this.bullets = [];
    this.enemies = [];
    this.shots = [];
    this.director.reset();
    this.feed.reset();
    validateWaves();
    validateCurriculum();
    validateBosses();
    validateLevels();
    validateCheers();
    this.beatFx = new BeatFx(this);
    this.shieldFx = new ShieldFx(this, this.particles);
    this.pad = new PadInput(this);
    this.boss = undefined;
    this.bossBoomT = 0;
    this.bossDyingT = 0;
    this.spawnedGates = new Set<number>();
    this.finishing = false;
    this.sawBarrage = false;
    this.leaving = false;
    this.aimSource = 'pointer';
    this.fodderLesson = '';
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
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,UP,DOWN,SPACE,R,M,P,F2') as Keys;
    this.input.on('pointermove', () => {
      this.moved = true;
      this.aimSource = 'pointer'; // the last aim device used wins: moving the mouse hands the turret back to it
    });
    // Until the first click / key the browser may keep audio locked (a pad press does not unlock it), so in that case
    // a small card waits for one; otherwise the level starts as soon as it loads (the menus already got the click).
    this.input.on('pointerdown', () => {
      if (!this.started) this.begin();
    });
    onKey(kb, 'SPACE', () => {
      if (!this.started) this.begin();
    });
    onKey(kb, 'R', () => {
      if (this.started && !this.leaving) this.go(this.levelIdx);
    });
    onKey(kb, 'ESC', () => {
      if (this.started && !this.leaving && !this.menu) this.toMenu('LevelSelect');
    });
    onKey(kb, 'P', () => this.togglePixelPerfect());
    onKey(kb, 'M', () => {
      this.sound.mute = !this.sound.mute;
    });
    onKey(kb, 'F2', () => this.debug.toggle());

    this.hud = new Hud(this, this.best);
    this.coach = new Coach(this);
    this.debug = new DebugOverlay(this);
    this.dim = this.add.rectangle(0, 0, W, H, 0x0b0614, 0.6).setOrigin(0).setScrollFactor(0).setDepth(30).setVisible(false);
    if ((this.sound as { locked?: boolean }).locked) {
      const def = this.level.def;
      this.dim.setVisible(true);
      this.ov = [
        this.label(160, 50, `${this.levelIdx + 1}/${LEVELS.length} ${def.name}`, 2, 0xffd25a),
        this.label(160, 72, def.blurb, 1, 0xb8c0d8),
        this.label(160, 82, convoyLabel(def.convoy), 1, 0x5ad66f),
        this.label(160, 102, 'CLICK, SPACE OR ENTER TO DEPLOY', 1),
        this.label(160, 122, 'A D NUDGE   UP DOWN OR MOUSE AIM', 1, 0xb8c0d8),
        this.label(160, 130, 'PAD: LEFT STICK MOVE  RIGHT STICK AIM', 1, 0xb8c0d8),
        this.label(160, 138, 'M MUTE   R RESTART   ESC LEVEL SELECT   F2 DEBUG', 1, 0xb8c0d8),
      ];
    } else this.begin();
  }

  /** Restart the scene on a level (guarded, so the rest of the frame does not run on a dead scene). */
  private go(level: number): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.restart({ level });
  }

  /** Leave for a menu scene (guarded like `go`, and the music stops). */
  private toMenu(scene: 'Start' | 'LevelSelect', data?: { focus?: number }): void {
    if (this.leaving) return;
    this.leaving = true;
    this.music?.stop();
    this.scene.start(scene, data);
  }

  /** P / pad Y: compare the pixel-perfect look (integer zoom, snapped pixels) with fit-to-window and sub-pixel motion. */
  private togglePixelPerfect(): void {
    const on = togglePixelPerfect(this.game);
    this.cam.setRoundPixels(on);
    this.coach.say('PIXEL PERFECT ' + (on ? 'ON' : 'OFF'), 1.5, 0xffe9a8);
  }

  private label(x: number, y: number, s: string, scale = 1, tint = 0xffffff, depth = 31): BitmapText {
    return this.add.bitmapText(x, y, 'px', s).setOrigin(0.5, 0).setScale(scale).setTint(tint).setScrollFactor(0).setDepth(depth);
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.dim.setVisible(false);
    this.ov.forEach((o) => o.destroy());
    this.ov = [];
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

  /** A heavy pounds the shield. */
  private slam(e: Enemy): void {
    const hx = this.hexapod;
    this.hitHexapod(e.def.slamDmg ?? 8, hx.contact(e.x, e.cy, e.def.box.w / 2, e.def.box.h / 2) ?? hx.contactToward(e.x, e.cy));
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
    this.convoy?.cheer('kill');
    e.destroy();
  }

  /**
   * Something touched the hexapod at `c`. The dome always ripples (even during the invulnerability frames);
   * damage is scaled by the lesson (gentler while the player is still learning), always at least 1, and goes into
   * the shield first - only what is left over reaches the hull.
   */
  private hitHexapod(n: number, c: Contact): void {
    if (this.dead) return;
    const hx = this.hexapod;
    this.shieldFx.impact(c, hx.shield > 0);
    const r = hx.takeHit(Math.max(1, Math.round(n * this.lesson.dmgScale)));
    if (!r) return;
    this.shake = Math.max(this.shake, r.hull > 0 ? 2 : 1);
    if (r.broke) {
      this.shieldFx.shatter(hx);
      this.coach.say('SHIELD DOWN!', 2, 0xff3846);
      this.convoy?.cheer('scared');
      this.shake = Math.max(this.shake, 3);
    }
    if (hx.hp <= 0) this.die();
  }

  /** An explosion sprite (scale 1 small, 2 big, 3 boss). */
  private boom(x: number, y: number, scale: number): void {
    const b = this.add.sprite(x, y, 'boom').setDepth(9).setScale(scale).play('boom');
    b.once('animationcomplete', () => b.destroy());
  }

  // ---------- bosses (Phase 7)

  private spawnBoss(gate: Gate, runBeat: number): void {
    if (this.boss && !this.boss.dying) this.boss.retreat(); // an older mini-boss that is still around leaves
    const mini = gate.kind === 'miniboss';
    this.boss = Boss.create(this, bossDef(gate.boss), { title: gate.title, mini, hpMul: this.level.def.hpMul, tint: gate.tint }, runBeat);
    this.bossCycle = gate.cycle;
    this.coach.say('WARNING: ' + gate.title, 3, 0xff3846);
    this.shake = Math.max(this.shake, 2);
  }

  private bossFire(b: Boss, shot: BossShot): void {
    const hx = this.hexapod;
    const m = b.muzzle();
    const a = Math.atan2(hx.y - HULL_CY - m.y, hx.x - m.x) + shot.offset;
    this.shots.push(new EnemyShot(this, m.x, m.y, a, shot.speed, shot.dmg, 0xff9a40));
    const f = this.add.sprite(m.x, m.y, 'flash', 1).setOrigin(3 / 16, 0.5).setRotation(a).setDepth(9).setTint(0xff6040);
    this.time.delayedCall(60, () => f.destroy());
    b.recoil(b.rig.frame[0] >= 60 ? 3 : 2);
    this.shake = Math.max(this.shake, 0.8);
  }

  private killBoss(b: Boss): void {
    b.hp = 0;
    b.dying = true;
    this.bossDyingT = 1.5;
    this.bossBoomT = 0;
    this.score += b.mini ? 10 : 25;
    this.coach.say(b.mini ? 'MINI-BOSS DOWN!' : 'BOSS DOWN! HOLD ON FOR THE BARRAGE', 3, 0xffd25a);
    this.convoy?.cheer(b.mini ? 'mini' : 'boss', true);
    if (!b.mini) this.finishing = true; // the next barrage ends the level, and nothing new is spawned for it
  }

  /** The blow-up: a string of explosions over the hull of the boss, then one big one. */
  private bossDeath(b: Boss, dt: number): void {
    this.bossDyingT -= dt;
    this.bossBoomT -= dt;
    const w = b.rig.box.w;
    const h = b.rig.box.h;
    if (this.bossBoomT <= 0) {
      this.bossBoomT = 0.1;
      this.boom(b.x + (Math.random() - 0.5) * w, b.cy + (Math.random() - 0.5) * h, Math.random() < 0.4 ? 2 : 1);
      this.shake = Math.max(this.shake, 2.5);
    }
    if (this.bossDyingT <= 0) {
      this.boom(b.x, b.cy, 3);
      this.particles.puff(b.x, b.cy, 14, 0xffd25a, 70);
      this.shake = Math.max(this.shake, 5);
      b.destroy();
      this.boss = undefined;
      this.hud.setBoss(null);
    }
  }

  /** Fodder types the current lesson has introduced (only crawlers and drones are ever fodder). */
  private fodderOf(l: Lesson): readonly FodderType[] {
    if (l.id !== this.fodderLesson) {
      this.fodderLesson = l.id;
      const set = new Set<FodderType>();
      for (const e of l.script) for (const m of WAVES[e.wave].members) if (m.type === 'crawler' || m.type === 'drone') set.add(m.type);
      this.fodder = set.size > 0 ? [...set] : ['crawler'];
    }
    return this.fodder;
  }

  /** Dim the screen and stack a results card: `lines` are [y, text, scale, tint]; `menu` is the button list under it. */
  private card(lines: readonly [number, string, number, number][], menuY: number, items: { label: string; run: () => void }[], alpha = 0.6): void {
    this.dim.setFillStyle(0x0b0614, alpha).setVisible(true);
    for (const [y, text, scale, tint] of lines) this.ov.push(this.label(160, y, text, scale, tint, 32));
    this.menu = new Menu(this, items.map((i) => ({ label: i.label, onSelect: i.run })), { x: 160, y: menuY, w: 130, h: 13, gap: 3, depth: 40 });
  }

  private die(): void {
    this.dead = true;
    this.hud.setBoss(null);
    this.coach.hide();
    this.music?.stop();
    this.convoy?.cheer('scared');
    this.card(
      [
        [46, 'SYSTEM FAILURE', 3, 0xff3846],
        [72, 'KILLS ' + this.score, 2, 0xffffff],
      ],
      98,
      [
        { label: 'RETRY', run: () => this.go(this.levelIdx) },
        { label: 'LEVEL SELECT', run: () => this.toMenu('LevelSelect', { focus: this.levelIdx }) },
        { label: 'MAIN MENU', run: () => this.toMenu('Start') },
      ],
    );
    try {
      if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {
      /* storage unavailable */
    }
  }

  /** The barrage after the boss gate has finished the level: results card, rank, next level unlocked. */
  private win(): void {
    this.won = true;
    this.hud.setBoss(null);
    this.coach.hide();
    this.music?.stop();
    this.convoy?.cheer('win', true);
    const hull = Math.max(0, Math.round(this.hexapod.hp));
    const last = this.levelIdx >= LEVELS.length - 1;
    this.unlocked = unlockLevels(this.levelIdx + 2);
    const next = Math.min(LEVELS.length - 1, this.levelIdx + 1);
    const items = [
      last ? { label: 'PLAY AGAIN', run: () => this.go(this.levelIdx) } : { label: 'NEXT LEVEL', run: () => this.go(next) },
      { label: 'LEVEL SELECT', run: () => this.toMenu('LevelSelect', { focus: last ? this.levelIdx : next }) },
      { label: 'MAIN MENU', run: () => this.toMenu('Start') },
    ];
    this.card(
      [
        [44, last ? 'ALL LEVELS CLEAR' : 'LEVEL CLEAR', 3, 0x5ad66f],
        [68, `${this.levelIdx + 1}/${LEVELS.length} ${this.level.def.name}`, 1, 0xffd25a],
        [80, 'KILLS ' + this.score, 2, 0xffffff],
        [96, `HULL ${hull}%   RANK ${rankFor(hull)}`, 2, 0xffffff],
      ],
      118,
      items,
      0.4,
    );
    try {
      if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {
      /* storage unavailable */
    }
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const snap = isPixelPerfect();

    // ---------- gamepad: mute / pixel on every screen; confirm unlocks the audio card; the card menus read the pad too
    const pf = this.pad.poll();
    if (pf.mute) this.sound.mute = !this.sound.mute;
    if (pf.pixel) this.togglePixelPerfect();
    if (!this.started && pf.confirm) this.begin();
    if (pf.restart && this.started && !this.menu) this.go(this.levelIdx);
    this.menu?.update(dt, pf);
    if (this.leaving) return;
    const hx = this.hexapod;
    if (this.dead || this.won) {
      // The results card: the convoy keeps celebrating (or ducking) behind it.
      this.convoy?.update({ dt, time, hexX: hx.x, scroll: 0, planted: true, snap });
      return;
    }
    if (!this.started) {
      this.hud.draw({ started: false, hp: hx.hp, shield: hx.shield, recharging: false, time, mode: 'move', cyclePos: 0, beatFrac: 0, warn: false, beatsToLatch: 0 });
      return;
    }

    // ---------- music clock -> beat, bar, phase
    const beat = this.beats.update(dt);
    const { mode, p } = beat;
    // The level ends with the barrage after the boss has gone down (the boss gate loops until it is dead).
    if (this.finishing) {
      if (mode === 'barrage') this.sawBarrage = true;
      else if (this.sawBarrage) {
        this.win();
        return;
      }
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
        // A mini-boss that outlived the barrage after its own cycle pulls out.
        const b = this.boss;
        if (b && b.mini && !b.dying && b.brain.state !== 'retreat' && beat.cycle > this.bossCycle) {
          b.retreat();
          this.coach.say('MINI-BOSS RETREATS', 2, 0xff9628);
        }
      }
      if (mode === 'barrage') this.convoy?.cheer('barrage');
      this.lastMode = mode;
    }

    // ---------- beat-reactive visuals; the latch clanks (accent beats while planting) shake the ground a little
    const fx = this.beatFx.update(beat);
    if (fx.edge && fx.accent && mode === 'latch' && !planted) this.shake = Math.max(this.shake, 1);

    // ---------- world scroll (stops while planted) + hexapod (anchored)
    // The world only moves once the feet are free again, and stops as they plant, so planted feet never slide.
    // It slows through the warning bar and the whole orange latch segment (beat.slow), so the clamp is felt coming.
    this.scroll.snap = snap;
    this.scroll.update(dt, planted || hx.legsPlanted, beat.slow);
    const k = this.keys;
    const ptr = this.input.activePointer;
    // Aim: keys, d-pad and left stick turn the turret; the right stick sets its angle. Using any of them takes the
    // turret off the mouse until the mouse moves again.
    const aimRate = Phaser.Math.Clamp((k.DOWN.isDown ? 1 : 0) - (k.UP.isDown ? 1 : 0) + pf.aimRate, -1, 1);
    if (aimRate !== 0 || pf.aimAngle !== null) this.aimSource = 'manual';
    hx.update(dt, {
      planted,
      scrollSpeed: this.scroll.speed,
      dir: Phaser.Math.Clamp((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + pf.nudge, -1, 1),
      aim: { point: this.aimSource === 'pointer' && this.moved ? { x: ptr.x, y: ptr.y } : null, rate: aimRate, angle: pf.aimAngle },
      snap,
    });
    this.shieldFx.update(dt, hx, snap);
    this.convoy?.update({ dt, time, hexX: hx.x, scroll: this.scroll.speed, planted: planted || hx.legsPlanted, snap });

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
    // Once the boss is down nothing new comes in: the final barrage only mows down whoever is still on the field.
    if (!this.finishing) for (const order of this.director.update(beat.runBeat)) this.spawn(order);

    // ---------- barrage feed: never leave the player with nothing to shoot (esp. when the raid fire starts)
    const bossLive = this.boss !== undefined && !this.boss.dying;
    const feed = this.finishing
      ? []
      : this.feed.update({
        runBeat: beat.runBeat,
        mode,
        beatsToDrop: mode === 'barrage' ? 0 : CYCLE_BEATS - p / BEAT,
        live: this.enemies.length + (bossLive ? 2 : 0),
        stock: FEED_STOCK[this.lesson.stage],
        fodder: this.fodderOf(this.lesson),
      });
    for (const order of feed) this.spawn(order);

    // ---------- bosses: gate bosses walk in on bar 2 of their cycle
    const gate = this.level.gateAt(beat.cycle);
    if (gate && !this.finishing && !this.spawnedGates.has(gate.cycle) && beat.barInCycle >= 2) {
      this.spawnedGates.add(gate.cycle);
      this.spawnBoss(gate, beat.runBeat);
    }

    // ---------- enemies (each runs its own state machine: enter -> hold in slot -> attack on a bar line)
    const ctx: BrainCtx = { dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, hullY: hx.y - HULL_CY, groundY: GY, snap };
    for (const e of this.enemies) {
      const ev = e.update(ctx);
      if (ev.fire) this.enemyFire(e);
      if (ev.slam) this.slam(e);
      if (ev.crashed) {
        this.particles.puff(e.x, GY - 1, 6, 0xffd25a, 50);
        e.destroy();
        continue;
      }
      const c = e.rams(hx);
      if (c) {
        this.hitHexapod(Math.ceil(e.def.ram * (planted ? 0.5 : 1)), c);
        this.kill(e);
      }
    }

    // ---------- the boss: armored while walking, open during the latch and the barrage
    const boss = this.boss;
    if (boss) {
      const bev = boss.update({ dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, exposed: mode !== 'move', snap });
      for (const shot of bev.shots) this.bossFire(boss, shot);
      boss.effects(this.particles, dt, this.scroll.speed);
      for (const w of bev.summon) this.director.inject(w, beat.runBeat);
      const touch = boss.touches(hx);
      if (touch) {
        boss.struck = true;
        this.hitHexapod(boss.brain.lungeDmg, touch);
        this.shake = Math.max(this.shake, 3);
      }
      if (boss.enragedNow) {
        boss.enragedNow = false;
        this.coach.say('ENRAGED!', 2, 0xff3846);
        this.shake = Math.max(this.shake, 3);
      }
      if (boss.dying) this.bossDeath(boss, dt);
      else if (boss.brain.gone) {
        boss.destroy();
        this.boss = undefined;
      }
    }

    // ---------- enemy bolts: they burst on the shield, but any round of yours shoots them down
    for (const s of this.shots) {
      s.update(dt);
      if (s.dead) continue;
      const c = hx.contact(s.sprite.x, s.sprite.y, 2, 2);
      if (c) {
        this.hitHexapod(s.dmg, c);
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
      const bs = this.boss;
      if (b.dead || !bs || b.hit.has(bs) || !bs.contains(b.sprite.x, b.sprite.y)) continue;
      b.hit.add(bs);
      bs.hurt(b.dmg);
      // Orange sparks when the plating is open, dull grey tinks when the armor turns the round.
      this.particles.puff(b.sprite.x, b.sprite.y, 2, bs.exposed ? 0xffd25a : 0x9aa4c0, 30);
      if (bs.hp <= 0 && !bs.dying) this.killBoss(bs);
      if (!b.pierces) b.destroy();
    }
    this.particles.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.shots = this.shots.filter((s) => !s.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);

    // ---------- camera is fixed (the world scrolls instead); it only carries screen shake
    this.shake = Math.max(0, this.shake - dt * 14);
    if (snap) {
      const sh = Math.round(this.shake);
      this.cam.setScroll(sh ? (Math.random() < 0.5 ? -sh : sh) : 0, sh ? (Math.random() < 0.5 ? -sh : sh) : 0);
    } else this.cam.setScroll((Math.random() * 2 - 1) * this.shake, (Math.random() * 2 - 1) * this.shake);

    this.hud.setKills(this.score);
    this.hud.setLesson(this.lesson.stage === 'gate' ? this.lesson.title : this.lesson.stage.toUpperCase() + ' ' + this.lesson.title, STAGE_TINT[this.lesson.stage]);
    this.hud.setLevel(`LV ${this.levelIdx + 1}  CYCLE ${Math.min(this.level.cycles, beat.cycle + 1)}/${this.level.cycles}`);
    const bb = this.boss;
    this.hud.setBoss(bb ? { name: bb.title, frac: Math.max(0, bb.hp / bb.maxHp), exposed: bb.exposed && !bb.dying, mini: bb.mini } : null);
    this.coach.update(dt, this.lesson, beat.barInCycle);
    this.hud.draw({ started: true, hp: hx.hp, shield: hx.shield, recharging: hx.recharging, time, mode, cyclePos: p, beatFrac: beat.beatFrac, warn: beat.warn, beatsToLatch: beat.beatsToLatch });
    this.debug.update(delta, beat, this.beats.info());
  }
}
