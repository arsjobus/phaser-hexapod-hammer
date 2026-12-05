/* HEXAPOD HAMMER - Main scene (Phase 7: shield, bosses, barrage feed, aim keys + gamepad; Phase 6: levels; Phase 5: beat-map sync + curriculum; Phase 4: beat-scheduled enemy waves; Phase 3: layered walker)
   The run opens at the beat map's startBeat (bar 2, 0:03.3) and advances until the first barrage at 0:20, then follows the
   144 BPM cycle from src/data/beatmaps (every pass of the 80 s loop barrages again at 0:00):
     0.00 - 3.33  BARRAGE  planted (scroll stops), raid fire from the beat map's pattern (16ths + minigun roll on the last beat)
     3.33 - 16.67 ADVANCE  world scrolls, light cannon on the 8th notes; the last bar is the telegraphed latch warning
     16.67 - 20.00 LATCH   the clanks play and the world keeps slowing; the legs clamp at the END of it, on the drop
   What is fired and which enemies come is decided by the lesson of the current cycle of the current level
   (src/data/levels.ts builds each level from the lessons in src/data/curriculum.ts).                                     */
import Phaser from 'phaser';
import {
  BEAT,
  BOSS_DEATH_TIME,
  COLLAPSE_HOLD,
  CYCLE_BEATS,
  FIRE_LEAD,
  FOOT_SPAN,
  GY,
  H,
  MAX_ENEMIES,
  MAX_JOINED,
  PACE_MAX,
  PACE_MIN,
  PUSH_BONUS,
  SLOPE_DRAG,
  selectTrack,
  START_AT,
  VICTORY_DELAY,
  W,
} from '../config';
import { checkAchievements } from '../data/achievements';
import { musicKey, patternOf } from '../data/beatmap';
import { validateCurriculum, type Lesson } from '../data/curriculum';
import { bossDef, validateBosses } from '../data/bosses';
import { convoyLabel, validateCheers } from '../data/convoy';
import { LEVELS, buildLevel, validateLevels, type Gate, type Level } from '../data/levels';
import { equipped, newGearNames, unlockedGearIds, type BarrageDef } from '../data/gear';
import { perkEffects, rollOptions, validatePerks } from '../data/perks';
import { PROPS, RUBBLE_KEY } from '../data/props';
import { WAVES, validateWaves } from '../data/waves';
import { Boss } from '../entities/Boss';
import type { BossShot } from '../entities/bossBrain';
import { Bullet } from '../entities/Bullet';
import { Convoy } from '../entities/Convoy';
import { Enemy } from '../entities/Enemy';
import type { BrainCtx } from '../entities/enemyBrain';
import { EnemyShot } from '../entities/EnemyShot';
import { Prop } from '../entities/Prop';
import { Survivor } from '../entities/Survivor';
import { HULL_CY, Hexapod, type Contact } from '../entities/Hexapod';
import { BeatClock } from '../systems/beatClock';
import { BeatFx } from '../systems/beatFx';
import { godMode } from '../systems/cheats';
import { isPixelPerfect } from '../systems/display';
import { FEED_STOCK, FeedDirector, type FodderType } from '../systems/feed';
import { PadInput } from '../systems/gamepad';
import { onKey } from '../systems/keys';
import { Particles } from '../systems/particles';
import { addStat, bestScore, rankFor, recordClear, submitScore, unlockLevels, unlockedLevels } from '../systems/progress';
import { flushSave, getSave, markDirty } from '../systems/save';
import { ScrollSystem } from '../systems/scroll';
import { flashesOn, musicVolume, shakeScale } from '../systems/settings';
import { sfx } from '../systems/sfx';
import { ShieldFx } from '../systems/shieldFx';
import { Terrain } from '../systems/terrain';
import { TerrainView } from '../systems/terrainView';
import { WorldPlan, type Spawn } from '../systems/worldPlan';
import { WaveDirector, type SpawnOrder } from '../systems/waves';
import type { Keys, Mode } from '../types';
import { Coach } from '../ui/Coach';
import { Controls } from '../ui/Controls';
import { DebugOverlay } from '../ui/DebugOverlay';
import { Hud } from '../ui/Hud';
import { Menu } from '../ui/Menu';
import { Toast } from '../ui/Toast';
import type { PauseData } from './PauseScene';

type BitmapText = Phaser.GameObjects.BitmapText;

export class MainScene extends Phaser.Scene {
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private hexapod!: Hexapod;
  private scroll!: ScrollSystem;
  private beats!: BeatClock;
  private particles!: Particles;
  private hud!: Hud;
  private coach!: Coach;
  private toast!: Toast;
  // Phase 8: perks, the equipped barrage pattern, and whether the shield was ever knocked down this level (for UNBROKEN)
  private perks = perkEffects();
  private barrage: BarrageDef = equipped().barrage;
  private shieldBroke = false;
  private hurtFlash = 0;
  private shieldDown = false;
  private lastTick = -1;
  private pops = 0;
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
  private bossDyingTotal = BOSS_DEATH_TIME;
  private spawnedGates = new Set<number>();
  private finishing = false;
  private sawBarrage = false;
  private leaving = false;
  // Phase 7.6
  private terrain!: Terrain;
  private terrainView!: TerrainView;
  private plan!: WorldPlan;
  private controls!: Controls;
  private props: Prop[] = [];
  private rubble: { wx: number; sprite: Phaser.GameObjects.Image }[] = [];
  private survivors: Survivor[] = [];
  private pockets: { slab: Prop; folk: Survivor[]; marker: BitmapText }[] = [];
  private rescued = 0;
  private seen = 0;
  private paused = false;
  private pauseCooldown = 0;
  private victory = false;
  private victoryT = 0;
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
  /** Game-over breakdown: 'falling' while the walker folds, 'wreck' while it smoulders until the card (see `updateCollapse`). */
  private collapsePhase: 'none' | 'falling' | 'wreck' = 'none';
  private collapseBoomT = 0;
  private collapseSteps = 0;
  /** Bosses that were replaced while still alive (they walk off, then go) and every boss ever created (the safety sweep). */
  private leavers: Boss[] = [];
  private readonly allBosses = new Set<Boss>();
  private lastMode: Mode = 'move';
  private lastPlanted = false;
  private moved = false;
  private best = 0;
  private keys!: Keys;
  private music?: Phaser.Sound.BaseSound;
  private musicKey = '';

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
    this.perks = perkEffects();
    this.barrage = equipped().barrage;
    this.shieldBroke = false;
    this.hurtFlash = 0;
    this.shieldDown = false;
    this.lastTick = -1;
    this.pops = 0;
    validatePerks();
    this.levelIdx = Math.min(this.levelIdx, this.unlocked - 1);
    this.level = buildLevel(this.levelIdx);
    selectTrack(this.level.def.track); // tempo, cycle seconds and START_AT follow the level's track (before any clock or HUD is built)
    this.musicKey = musicKey(this.level.def.track);
    this.won = false;
    const pal = this.level.def.palette;
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0).setTint(pal.sky);
    const far = this.add.tileSprite(0, GY - 104, W, 110, 'far').setOrigin(0).setScrollFactor(0).setDepth(1).setTint(pal.far);
    const mid = this.add.tileSprite(0, GY - 74, W, 80, 'mid').setOrigin(0).setScrollFactor(0).setDepth(2).setTint(pal.mid);
    // The ground is the one background layer that is NOT pinned to the screen: it rides the camera shake together
    // with the hexapod, enemies and particles, so the feet can never visibly lift off it. It is oversized to cover
    // the shake margin (the sky/skylines stay put, which reads as the world rumbling against the horizon).
    // Phase 7.6: it is a polyline of angular slopes (systems/terrain.ts) drawn by the TerrainView.
    this.terrain = new Terrain(this.level.def.terrain);
    this.terrainView = new TerrainView(this, this.terrain, pal.ground);
    this.plan = new WorldPlan(this.level.def.world, this.terrain, this.level.def.terrain.seed);

    // Scene instances are reused on restart, so reset all run state here.
    this.scroll = new ScrollSystem().addLayer(far, 0.12).addLayer(mid, 0.35).addLayer(this.terrainView.tile, 1);
    this.terrainView.update(0, isPixelPerfect());
    this.hexapod = new Hexapod(this);
    this.convoy = new Convoy(this, this.level.def.convoy, this.hexapod.x);
    this.menu = undefined;
    this.ov = [];
    this.particles = new Particles(this);
    this.particles.groundAt = this.groundAt;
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
    this.props = [];
    this.rubble = [];
    this.survivors = [];
    this.pockets = [];
    this.rescued = 0;
    this.seen = 0;
    this.paused = false;
    this.pauseCooldown = 0;
    this.victory = false;
    this.victoryT = 0;
    this.bossDyingTotal = BOSS_DEATH_TIME;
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
    this.collapsePhase = 'none';
    this.collapseBoomT = 0;
    this.collapseSteps = 0;
    this.leavers = [];
    this.allBosses.clear();
    this.lastMode = 'move';
    this.lastPlanted = false;
    this.moved = false;
    this.best = bestScore();
    this.music = undefined;

    const kb = this.input.keyboard;
    if (!kb) throw new Error('Keyboard input is unavailable');
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,UP,DOWN,SPACE,R,M,P,F2') as Keys;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.controls?.captures(p)) return; // a finger on BRAKE / PUSH is not aiming
      this.moved = true;
      this.aimSource = 'pointer'; // the last aim device used wins: moving the mouse hands the turret back to it
    });
    // Until the first click / key the browser may keep audio locked (a pad press does not unlock it), so in that case
    // a small card waits for one; otherwise the level starts as soon as it loads (the menus already got the click).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.started) this.begin();
      else if (p.wasTouch && !this.controls?.captures(p)) {
        this.moved = true; // a tap on the field aims there
        this.aimSource = 'pointer';
      }
    });
    onKey(kb, 'SPACE', () => {
      if (!this.started) this.begin();
    });
    onKey(kb, 'R', () => {
      if (this.started && !this.leaving) this.go(this.levelIdx);
    });
    onKey(kb, 'ESC', () => this.pauseGame());
    onKey(kb, 'T', () => this.coach.say('TOUCH BUTTONS ' + (this.controls.toggle() ? 'ON' : 'OFF'), 1.5, 0xffe9a8));
    this.events.off('pause', this.onPaused, this).off('resume', this.onResumed, this);
    this.events.on('pause', this.onPaused, this).on('resume', this.onResumed, this);
    onKey(kb, 'M', () => {
      this.sound.mute = !this.sound.mute;
    });
    onKey(kb, 'F2', () => this.debug.toggle());

    this.hud = new Hud(this, this.best);
    this.coach = new Coach(this);
    this.toast = new Toast(this);
    this.controls = new Controls(this, () => this.pauseGame());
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
        this.label(160, 122, 'A D BRAKE AND PUSH   UP DOWN OR MOUSE AIM', 1, 0xb8c0d8),
        this.label(160, 130, 'PAD: LEFT STICK MOVE  RIGHT STICK AIM', 1, 0xb8c0d8),
        this.label(160, 138, 'M MUTE  R RESTART  ESC PAUSE  T TOUCH  F2 DEBUG', 1, 0xb8c0d8),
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
    flushSave();
    this.music?.stop();
    this.scene.start(scene, data);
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
    this.music = this.sound.add(this.musicKey, { loop: true, volume: musicVolume() });
    this.beats.bind(this.music);
    // The seek MUST be passed to play(): Phaser's play() calls resetConfig(), which zeroes a seek that was given to
    // sound.add(). That silently started the track at 0:00 while the clock assumed START_AT, so the audio ran exactly
    // START_AT (3.33 s = one red segment) behind the game and the raid fire was heard after the red had ended.
    this.music.play({ seek: START_AT });
    this.coach.say(`LEVEL ${this.levelIdx + 1}: ${this.level.def.name}`, 3);
    if (this.levelIdx < 3) this.time.delayedCall(3400, () => !this.dead && !this.won && this.coach.say('BRAKE FOR SURVIVORS. PUSH FOR BONUS.', 3.5, 0xffe9a8));
  }

  /**
   * One trigger pull (Phase 9): one round from EACH barrel of the equipped gun, fanned out by the gun's spread (see
   * `barrelShots` in data/gear.ts). The pull's damage is split between its rounds, so a wider gun covers more ground and does not
   * hit harder; a single barrel puts everything into one round. Returns the number of barrels that fired.
   * `accent`: a light shot that lands on a kick of the beat map gets the bigger flash and a harder recoil.
   * `shot`: the round's number within the barrage; the equipped barrage pattern (Phase 8) decides how raid-fire rounds fan out.
   */
  private fire(heavy: boolean, accent = false, shot = 0): number {
    const hx = this.hexapod;
    const tips = hx.barrelShots();
    const jitter = heavy ? this.barrage.offset(shot, Math.random) : (Math.random() - 0.5) * 0.02;
    const total = heavy ? 3 + this.perks.heavyBonus : 1;
    for (const t of tips) {
      const a = t.angle + jitter;
      this.bullets.push(new Bullet(this, t.x, t.y, a, heavy, total / tips.length));
      const f = this.add
        .sprite(t.x, t.y, 'flash', heavy ? Phaser.Math.Between(1, 2) : accent ? 1 : 0)
        .setOrigin(3 / 16, 0.5)
        .setRotation(a)
        .setDepth(9);
      this.time.delayedCall(heavy ? 45 : 35, () => f.destroy());
      // Muzzle smoke (the Phase 3 leftover): a wisp off a barrel after raid fire, and off a hot gun on the light cannon.
      if (heavy && Math.random() < 0.3) this.particles.smoke(t.x, t.y, 14, 0x8a8aa0, 0.35);
      if (heavy) {
        const c = this.add.image(hx.turret.x, hx.turret.y - 2, 'casing').setDepth(9);
        this.particles.add({ s: c, vx: -(20 + Math.random() * 30), vy: -(40 + Math.random() * 40), g: 320, life: 0.7, fade: true });
      }
    }
    if (heavy) {
      this.shake = Math.max(this.shake, 2.2);
      hx.recoil(4);
      if (Math.random() < 0.5) {
        const f = hx.footPoint(Math.floor(Math.random() * 6));
        this.particles.puff(f.x, f.y - 1, 1, 0xb89aa8, 25);
      }
      sfx.play('heavy');
    } else {
      hx.recoil(accent ? 2.5 : 1.5);
      sfx.play('shot', { gain: accent ? 1.3 : 1 });
    }
    return tips.length;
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
    sfx.play('shot', { pitch: 0.75, gain: 1.2 });
    const f = this.add.sprite(m.x, m.y, 'flash', 0).setOrigin(3 / 16, 0.5).setRotation(a).setDepth(9).setTint(0xff4060);
    this.time.delayedCall(60, () => f.destroy());
  }

  /** A heavy pounds the shield. */
  private slam(e: Enemy): void {
    const hx = this.hexapod;
    this.hitHexapod(e.def.slamDmg ?? 8, hx.contact(e.x, e.cy, e.def.box.w / 2, e.def.box.h / 2) ?? hx.contactToward(e.x, e.cy));
    this.shake = Math.max(this.shake, 3);
    this.particles.puff(e.x - 12, this.groundAt(e.x - 12) - 1, 6, 0xb89aa8, 45);
  }

  private kill(e: Enemy): void {
    // Pushing forward pays: up to x1.5 at the end of the lever.
    const push = 1 + PUSH_BONUS * Math.max(0, this.hexapod.lever - 0.5) * 2;
    const pts = Math.max(1, Math.round(e.def.score * push));
    this.score += pts;
    addStat('kills');
    this.earn();
    const big = e.def.box.w >= 28;
    sfx.play('boom', { gain: big ? 1.2 : 0.65, pitch: big ? 0.8 : 1.15 });
    this.scorePop(e.sprite.x, e.def.ground ? e.sprite.y - e.def.box.h : e.sprite.y - 6, pts);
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
    if (this.dead || this.victory) return; // once the last boss is down the hexapod is untouchable
    const hx = this.hexapod;
    this.shieldFx.impact(c, hx.shield > 0);
    if (godMode()) return; // secret code: the dome still ripples, nothing gets through
    const r = hx.takeHit(Math.max(1, Math.round(n * this.lesson.dmgScale * this.perks.dmgTakenMul)));
    if (!r) return;
    this.shake = Math.max(this.shake, r.hull > 0 ? 2 : 1);
    if (r.shield > 0) sfx.play('shieldHit');
    if (r.hull > 0) {
      // Past the shield, the hull rings and the screen edge pulses red.
      sfx.play('hullHit');
      this.hurtFlash = 1;
      this.shake = Math.max(this.shake, 3);
    }
    if (r.broke) {
      sfx.play('shieldBreak');
      this.hurtFlash = Math.max(this.hurtFlash, 0.6);
      this.shieldBroke = true;
      this.shieldFx.shatter(hx);
      this.coach.say('SHIELD DOWN!', 2, 0xff3846);
      this.convoy?.cheer('scared');
      this.shake = Math.max(this.shake, 3);
    }
    if (hx.hp <= 0) this.die();
  }

  /** A floating "+N" that rises off a kill (at most a few at a time, so a barrage does not bury the screen in numbers). */
  private scorePop(x: number, y: number, n: number): void {
    if (this.pops >= 6) return;
    this.pops++;
    const t = this.add.bitmapText(x, y, 'px', '+' + n).setOrigin(0.5, 1).setTint(0xffe9a8).setDepth(25);
    this.tweens.add({
      targets: t,
      y: y - 14,
      alpha: 0,
      duration: 650,
      ease: 'Quad.easeOut',
      onComplete: () => {
        t.destroy();
        this.pops--;
      },
    });
  }

  /** A full-screen flash, unless the player turned flashes off in the settings. */
  private flashScreen(ms: number, r: number, g: number, b: number): void {
    if (flashesOn()) this.cam.flash(ms, r, g, b);
  }

  /** An explosion sprite (scale 1 small, 2 big, 3 boss). */
  private boom(x: number, y: number, scale: number): void {
    const b = this.add.sprite(x, y, 'boom').setDepth(9).setScale(scale).play('boom');
    b.once('animationcomplete', () => b.destroy());
  }

  // ---------- bosses (Phase 7)

  private spawnBoss(gate: Gate, runBeat: number): void {
    // The new boss takes over `this.boss`, so whatever was in it must not be forgotten on the field (that left a wrecked or
    // retreating mini-boss frozen on screen): a dying one blows up on the spot, a live one walks off the screen and is removed.
    const old = this.boss;
    if (old) {
      if (old.dying) this.finishBossDeath(old);
      else {
        old.retreat();
        this.leavers.push(old);
      }
    }
    const mini = gate.kind === 'miniboss';
    this.boss = Boss.create(this, bossDef(gate.boss), { title: gate.title, mini, hpMul: this.level.def.hpMul, tint: gate.tint }, runBeat);
    this.allBosses.add(this.boss);
    this.bossCycle = gate.cycle;
    this.coach.say('WARNING: ' + gate.title, 3, 0xff3846);
    sfx.play('alarm');
    this.shake = Math.max(this.shake, 2);
  }

  private bossFire(b: Boss, shot: BossShot): void {
    const hx = this.hexapod;
    const m = b.muzzle();
    const a = Math.atan2(hx.y - HULL_CY - m.y, hx.x - m.x) + shot.offset;
    this.shots.push(new EnemyShot(this, m.x, m.y, a, shot.speed, shot.dmg, 0xff9a40));
    sfx.play('shot', { pitch: 0.55, gain: 1.5 });
    const f = this.add.sprite(m.x, m.y, 'flash', 1).setOrigin(3 / 16, 0.5).setRotation(a).setDepth(9).setTint(0xff6040);
    this.time.delayedCall(60, () => f.destroy());
    b.recoil(b.rig.frame[0] >= 60 ? 3 : 2);
    this.shake = Math.max(this.shake, 0.8);
  }

  private killBoss(b: Boss): void {
    b.hp = 0;
    b.dying = true;
    this.bossDyingTotal = b.mini ? BOSS_DEATH_TIME * 0.55 : BOSS_DEATH_TIME;
    this.bossDyingT = this.bossDyingTotal;
    this.bossBoomT = 0;
    this.score += b.mini ? 10 : 25;
    addStat(b.mini ? 'minis' : 'bosses');
    this.earn();
    this.coach.say(b.mini ? 'MINI-BOSS DOWN!' : 'BOSS DOWN! HOLD ON FOR THE BARRAGE', 3, 0xffd25a);
    this.convoy?.cheer(b.mini ? 'mini' : 'boss', true);
    if (!b.mini) this.finishing = true; // the next barrage ends the level, and nothing new is spawned for it
  }

  /**
   * The blow-up (Phase 7.6): the boss shudders and chars while a string of explosions walks over its hull, faster and bigger
   * the closer it gets to the end; then a flash, a ring of shock, a cloud of burning chunks and a few huge blasts. The level
   * does not end until this is over (see `startVictory`).
   */
  private bossDeath(b: Boss, dt: number): void {
    this.bossDyingT -= dt;
    this.bossBoomT -= dt;
    const prog = 1 - Math.max(0, this.bossDyingT) / this.bossDyingTotal;
    b.deathT = prog;
    const w = b.rig.box.w;
    const h = b.rig.box.h;
    if (this.bossBoomT <= 0 && this.bossDyingT > 0) {
      this.bossBoomT = 0.17 - 0.12 * prog;
      const x = b.x + (Math.random() - 0.5) * w;
      const y = b.cy + (Math.random() - 0.5) * h;
      this.boom(x, y, Math.random() < 0.2 + 0.4 * prog ? 2 : 1);
      sfx.play('boom', { gain: 0.7 + 0.5 * prog, pitch: 0.9 - 0.3 * prog });
      this.particles.sparks(x, y, 4, 0xffd25a, 70);
      if (Math.random() < 0.6) this.particles.smoke(x, y, 0, 0x15101c, 1.3);
      this.shake = Math.max(this.shake, 1.5 + 2.5 * prog);
    }
    if (this.bossDyingT <= 0) {
      this.finishBossDeath(b);
      this.boss = undefined;
      this.hud.setBoss(null);
    }
  }

  /** The last blast of a boss: flash, shock ring, debris, smoke - then the sprite is removed for good. */
  private finishBossDeath(b: Boss): void {
    const w = b.rig.box.w;
    const h = b.rig.box.h;
    {
      const big = !b.mini;
      this.flashScreen(big ? 320 : 180, 255, 236, 190);
      sfx.play('bigBoom', { gain: big ? 1.2 : 0.9, pitch: big ? 0.85 : 1.1 });
      for (let i = 0; i < (big ? 5 : 3); i++) this.boom(b.x + (Math.random() - 0.5) * w * 0.8, b.cy + (Math.random() - 0.5) * h * 0.8, 3);
      this.boom(b.x, b.cy, 3);
      const ring = this.add.circle(b.x, b.cy, 6).setStrokeStyle(2, 0xffe9a8).setDepth(9.5);
      this.tweens.add({ targets: ring, scale: big ? 12 : 7, alpha: 0, duration: 560, onComplete: () => ring.destroy() });
      this.particles.debris(b.x, b.cy, big ? 40 : 18, [0x4a5470, 0x7884a0, 0xff9628, 0xffd25a, 0x2a2430], 120, 150);
      this.particles.puff(b.x, b.cy, 14, 0xffd25a, 70);
      for (let i = 0; i < 8; i++) this.particles.smoke(b.x + (Math.random() - 0.5) * w, b.cy + (Math.random() - 0.5) * h, 0, 0x15101c, 1.6);
      this.shake = Math.max(this.shake, big ? 7 : 4);
      b.destroy();
    }
  }

  /**
   * The last boss is gone and the finishing barrage is over (Phase 7.6): the field goes quiet for a moment before the card.
   * Whatever is still alive goes up in a chain of blasts, nothing can hurt the hexapod, the music fades, the convoy cheers.
   */
  private startVictory(): void {
    this.victory = true;
    this.victoryT = VICTORY_DELAY;
    this.coach.say('LEVEL CLEAR!', VICTORY_DELAY, 0x5ad66f);
    this.convoy?.cheer('win', true);
    this.enemies.forEach((e, i) => this.time.delayedCall(60 + i * 70, () => !e.dead && this.kill(e)));
    for (const sh of this.shots) {
      this.particles.puff(sh.sprite.x, sh.sprite.y, 3, 0xffd25a, 30);
      sh.destroy();
    }
    if (this.music) this.tweens.add({ targets: this.music, volume: 0, duration: VICTORY_DELAY * 900 });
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

  // ---------- terrain, set pieces and rescues (Phase 7.6)

  /** Ground height (screen y) at a screen x: the terrain under the current scroll position. */
  private readonly groundAt = (x: number): number => GY + (this.terrain ? this.terrain.offsetAt(x + this.scroll.distance) : 0);

  /** Put one planned set piece into the world (it appears just beyond the right edge and scrolls in with the ground). */
  private addWorld(sp: Spawn): void {
    const pal = this.level.def.palette;
    if (sp.type === 'rubble') {
      const img = this.add
        .image(sp.wx, GY + this.terrain.offsetAt(sp.wx) + 1, RUBBLE_KEY, sp.frame)
        .setOrigin(0.5, 1)
        .setDepth(4.9)
        .setTint(pal.ground);
      this.rubble.push({ wx: sp.wx, sprite: img });
    } else if (sp.type === 'prop') {
      const p = new Prop(this, sp.kind, sp.wx, this.terrain, undefined, PROPS[sp.kind].ruin ? pal.mid : undefined);
      p.topples = sp.topple;
      this.props.push(p);
    } else {
      // A rescue pocket: a ruin behind, a slab over the survivors in front of it.
      this.props.push(new Prop(this, sp.ruin, sp.wx + 8, this.terrain, undefined, pal.mid));
      const slab = new Prop(this, 'slab', sp.wx, this.terrain, sp.slabHp);
      this.props.push(slab);
      const folk: Survivor[] = [];
      for (let i = 0; i < sp.folk; i++) folk.push(new Survivor(this, sp.wx - (sp.folk - 1) * 3 + i * 6, this.rescued + this.seen + i));
      this.survivors.push(...folk);
      this.seen += sp.folk;
      const marker = this.add.bitmapText(sp.wx, 0, 'px', '!').setOrigin(0.5, 1).setScale(2).setTint(0xffd25a).setDepth(24);
      this.pockets.push({ slab, folk, marker });
    }
  }

  /** Everything standing in the world: scroll it, topple what is due, run the survivors, drop what has gone past. */
  private updateWorld(dt: number, time: number, snap: boolean): void {
    const dist = this.scroll.distance;
    for (const sp of this.plan.take(dist + W + 40)) this.addWorld(sp);
    const hx = this.hexapod;
    for (const p of this.props) {
      p.update(dist, snap, dt);
      const x = p.x(dist);
      // A tower that was already leaning gives way as the hexapod walks by.
      if (p.topples && !p.wrecked && x < hx.x + 130) {
        p.topples = false;
        this.propDestroyed(p, false);
      }
      // Dust keeps drifting off a fresh heap.
      if (p.settling > 0 && Math.random() < 0.5) this.particles.puff(x + (Math.random() - 0.5) * p.def.box.w, p.baseY - 2, 1, 0xb89aa8, 24);
    }
    for (const r of this.rubble) {
      const x = r.wx - dist;
      r.sprite.setX(snap ? Math.round(x) : x).setY(GY + (snap ? Math.round(this.terrain.offsetAt(r.wx)) : this.terrain.offsetAt(r.wx)) + 1);
    }
    const joinX = (this.convoy?.leadX ?? 36) + 8;
    for (const s of this.survivors) {
      s.update(dt, time, dist, this.groundAt, joinX, snap);
      if (s.state === 'joined') {
        if (this.rescued < MAX_JOINED) this.convoy?.join(s.x(dist), s.tint);
        this.rescued++;
        addStat('rescued');
        this.earn();
        const fixed = hx.repair(this.perks.rescueRepair);
        this.coach.say(fixed > 0 ? `RESCUED! MEDICS PATCH THE HULL +${fixed}` : 'RESCUED!', 2, 0x5ad66f);
        s.destroy();
      } else if (s.state === 'lost') s.destroy();
    }
    this.survivors = this.survivors.filter((s) => s.state !== 'joined' && s.state !== 'lost');
    // The blinking "!" over a pocket that still has people under it.
    for (const pk of this.pockets) {
      const left = pk.folk.some((f) => f.state === 'trapped');
      const sx = pk.slab.x(dist);
      pk.marker.setVisible(left && sx < W + 6 && sx > -8 && Math.floor(time / 250) % 2 === 0);
      pk.marker.setPosition(snap ? Math.round(sx) : sx, pk.slab.baseY - pk.slab.def.frame[1] - 3 + Math.round(Math.sin(time / 180) * 1.5));
      if (!left || sx < -30) pk.marker.destroy();
    }
    this.pockets = this.pockets.filter((pk) => pk.marker.active);
    // Drop what has scrolled off the left.
    this.props = this.props.filter((p) => {
      if (p.x(dist) > -p.def.frame[0] - 20) return true;
      p.destroy();
      return false;
    });
    this.rubble = this.rubble.filter((r) => {
      if (r.wx - dist > -30) return true;
      r.sprite.destroy();
      return false;
    });
  }

  /** A prop or building ran out of hit points. `byPlayer` is false for a tower that falls by itself. */
  private propDestroyed(p: Prop, byPlayer = true): void {
    const d = p.def;
    const dist = this.scroll.distance;
    const x = p.x(dist);
    const y = p.cy();
    if (byPlayer) {
      this.score += d.score;
      addStat('props');
    }
    p.wreck();
    if (d.ruin) {
      sfx.play('crumble');
      // A building comes down: dust along its whole width, a rain of rubble, a long shudder, and the walkers under it are crushed.
      p.settling = 1.4;
      const w = d.box.w;
      this.particles.debris(x, p.baseY - d.box.h * 0.6, 26, d.debris, 55, 130);
      for (let i = 0; i < 12; i++) this.particles.puff(x + (Math.random() - 0.5) * w, p.baseY - 2, 2, 0xb89aa8, 45);
      for (let i = 0; i < 8; i++) this.particles.smoke(x + (Math.random() - 0.5) * w, p.baseY - Math.random() * d.box.h * 0.7, 0, 0x6a5878, 1.5);
      this.shake = Math.max(this.shake, 4.5);
      for (const e of this.enemies) if (!e.dead && e.def.ground && Math.abs(e.x - x) < w / 2 + 4) this.crush(e, 8);
    } else {
      sfx.play('crumble', { gain: 0.6, pitch: 1.3 });
      this.particles.debris(x, y, d.blast ? 16 : 10, d.debris, 60, 90);
      this.particles.puff(x, p.baseY - 2, 4, 0xb89aa8, 40);
      this.shake = Math.max(this.shake, d.blast ? 3 : 1);
    }
    if (d.blast) this.explode(x, y, d.blast.r, d.blast.dmg);
    if (p.kind === 'slab') this.freePocket(p);
  }

  private crush(e: Enemy, dmg: number): void {
    e.hurt(dmg);
    if (e.hp <= 0) this.kill(e);
  }

  /** An explosive prop goes up: everything inside the radius is hurt, and other barrels chain. */
  private explode(x: number, y: number, r: number, dmg: number): void {
    this.boom(x, y, 2);
    this.flashScreen(80, 255, 220, 160);
    sfx.play('boom', { gain: 1, pitch: 0.9 });
    this.particles.sparks(x, y, 10, 0xffd25a, 90);
    for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - x, e.cy - y) < r + e.def.box.w / 2) this.crush(e, dmg);
    const b = this.boss;
    if (b && b.targetable && Math.hypot(b.x - x, b.cy - y) < r + b.rig.box.w / 2) {
      b.hurt(dmg);
      if (b.hp <= 0 && !b.dying) this.killBoss(b);
    }
    const dist = this.scroll.distance;
    for (const p of this.props) if (!p.wrecked && !p.def.ruin && Math.hypot(p.x(dist) - x, p.cy() - y) < r && p.hurt(3)) this.propDestroyed(p);
  }

  /** The slab is gone: the people under it hop for joy and run for the convoy. */
  private freePocket(slab: Prop): void {
    const pk = this.pockets.find((q) => q.slab === slab);
    if (!pk) return;
    pk.folk.forEach((f) => f.free());
    sfx.play('rescue');
    this.coach.say(pk.folk.length > 1 ? 'FREE! THEY RUN FOR THE CONVOY' : 'FREE! RUN FOR THE CONVOY', 2.2, 0xffe9a8);
    this.convoy?.cheer('mini', true);
  }

  /** The ground under the hexapod's feet: height (smoothed over its footprint) and slope, for the rig. */
  private hexGround(): { y: number; angle: number } {
    const x = this.hexapod.x;
    const l = this.groundAt(x - FOOT_SPAN);
    const c = this.groundAt(x);
    const r = this.groundAt(x + FOOT_SPAN);
    return { y: l * 0.25 + c * 0.5 + r * 0.25, angle: Math.atan2(r - l, FOOT_SPAN * 2) };
  }

  // ---------- pause (Phase 7.6)

  /** The scene is paused: stop the music and freeze the beat clock with it. */
  private readonly onPaused = (): void => {
    this.beats.hold();
    this.sound.pauseAll();
  };

  private readonly onResumed = (): void => {
    (this.music as Phaser.Sound.WebAudioSound | undefined)?.setVolume(musicVolume()); // the settings may have changed while paused
    this.cam.setRoundPixels(isPixelPerfect());
    this.sound.resumeAll();
    this.beats.release();
  };

  /** ESC / Start / the PAUSE button: freeze everything and open the overlay (CONTINUE or MAIN MENU). */
  private pauseGame(): void {
    if (this.paused || !this.started || this.dead || this.won || this.leaving || this.menu || this.pauseCooldown > 0) return;
    this.paused = true;
    this.controls.reset();
    this.scene.pause();
    const data: PauseData = { onResume: () => this.resumeGame(), onQuit: () => this.quitToMenu() };
    this.scene.launch('Pause', data);
  }

  private resumeGame(): void {
    if (!this.paused) return;
    this.paused = false;
    this.pauseCooldown = 0.4; // the press that closed the overlay must not open it again
    this.scene.stop('Pause');
    this.scene.resume();
  }

  private quitToMenu(): void {
    this.paused = false;
    this.scene.stop('Pause');
    this.scene.resume(); // wakes the audio up before the music is stopped
    this.toMenu('Start');
  }

  /** Dim the screen and stack a results card: `lines` are [y, text, scale, tint]; `menu` is the button list under it. */
  private card(lines: readonly [number, string, number, number][], menuY: number, items: { label: string; run: () => void }[], alpha = 0.6): void {
    this.dim.setFillStyle(0x0b0614, alpha).setVisible(true);
    for (const [y, text, scale, tint] of lines) this.ov.push(this.label(160, y, text, scale, tint, 32));
    const tight = items.length > 3; // the level-clear card gets a fourth button when an upgrade pick is waiting
    this.menu = new Menu(this, items.map((i) => ({ label: i.label, onSelect: i.run })), { x: 160, y: menuY, w: 144, h: tight ? 16 : 18, gap: tight ? 4 : 6, depth: 40 });
  }

  /**
   * The hull is gone. The world stops and the walker breaks down on the spot (legs fold, hull sags, gun slumps, fires and smoke,
   * see `updateCollapse`); the SYSTEM FAILURE card follows once it has settled (`showFailure`).
   */
  private die(): void {
    this.dead = true;
    sfx.play('lose');
    this.hud.setBoss(null);
    this.coach.hide();
    if (this.music) this.tweens.add({ targets: this.music, volume: 0, duration: 900, onComplete: () => this.music?.stop() });
    this.convoy?.cheer('scared');
    addStat('deaths');
    submitScore(this.score);
    flushSave();
    this.earn();
    this.hexapod.startCollapse();
    this.collapsePhase = 'falling';
    this.collapseBoomT = 0;
    this.collapseSteps = 0;
    this.shake = Math.max(this.shake, 4);
  }

  /** One frame of the breakdown: the rig folds, blasts walk over the hull, then the wreck smoulders until the card appears. */
  private updateCollapse(dt: number, snap: boolean): void {
    const hx = this.hexapod;
    const p = hx.updateCollapse(dt, snap);
    this.shieldFx.update(dt, hx, snap);
    if (this.collapsePhase === 'falling') {
      this.collapseBoomT -= dt;
      if (this.collapseBoomT <= 0 && p < 0.85) {
        this.collapseBoomT = 0.13 + 0.2 * p;
        const x = hx.x + (Math.random() - 0.5) * 40;
        const y = hx.y - HULL_CY + (Math.random() - 0.5) * 22;
        this.boom(x, y, Math.random() < 0.25 ? 2 : 1);
        sfx.play('boom', { gain: 0.6, pitch: 1 - 0.3 * p });
        this.particles.sparks(x, y, 4, 0xffd25a, 70);
        this.particles.smoke(x, y, 0, 0x15101c, 1.2);
        this.shake = Math.max(this.shake, 1.5);
      }
      // The legs give way in two waves (far side, then near side): a clank and a puff of dust from every foot.
      const waves = p > 0.42 ? 2 : p > 0.1 ? 1 : 0;
      if (waves > this.collapseSteps) {
        this.collapseSteps = waves;
        sfx.play('clank', { gain: 1.2, pitch: 0.8 });
        for (let i = 0; i < 6; i++) {
          const f = hx.footPoint(i);
          this.particles.puff(f.x, f.y - 1, 2, 0xb89aa8, 40);
        }
        this.shake = Math.max(this.shake, 2.5);
      }
      if (p >= 1) {
        // The final thud: the hull settles on the ground in a ring of dust and a spray of chunks.
        this.collapsePhase = 'wreck';
        sfx.play('bigBoom', { gain: 0.9, pitch: 1.1 });
        for (let i = 0; i < 6; i++) {
          const f = hx.footPoint(i);
          this.particles.puff(f.x, f.y - 1, 4, 0xb89aa8, 55);
        }
        this.particles.debris(hx.x, hx.y - HULL_CY, 16, [0x4a5470, 0x7884a0, 0xff9628, 0x2a2430], 90, 110);
        this.shake = Math.max(this.shake, 5);
        this.time.delayedCall(COLLAPSE_HOLD * 1000, () => {
          if (!this.leaving) this.showFailure();
        });
      }
    } else {
      // The wreck: a column of smoke and the odd spark.
      if (Math.random() < dt * 12) this.particles.smoke(hx.x + (Math.random() - 0.5) * 30, hx.y - 22, 0, 0x15101c, 1.4);
      if (Math.random() < dt * 3) this.particles.sparks(hx.x + (Math.random() - 0.5) * 24, hx.y - 26, 2, 0xffd25a, 30);
    }
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 14);
    const shakeNow = this.shake * shakeScale();
    if (snap) {
      const sh = Math.round(shakeNow);
      this.cam.setScroll(sh ? (Math.random() < 0.5 ? -sh : sh) : 0, sh ? (Math.random() < 0.5 ? -sh : sh) : 0);
    } else this.cam.setScroll((Math.random() * 2 - 1) * shakeNow, (Math.random() * 2 - 1) * shakeNow);
  }

  /** The game-over card, shown once the wreck has settled. */
  private showFailure(): void {
    if (this.menu) return;
    this.card(
      [
        [46, 'SYSTEM FAILURE', 3, 0xff3846],
        [72, 'ENEMY DOWNS ' + this.score, 2, 0xffffff],
      ],
      98,
      [
        { label: 'RETRY', run: () => this.go(this.levelIdx) },
        { label: 'LEVEL SELECT', run: () => this.toMenu('LevelSelect', { focus: this.levelIdx }) },
        { label: 'MAIN MENU', run: () => this.toMenu('Start') },
      ],
    );
  }

  /** The barrage after the boss gate has finished the level: results card, rank, next level unlocked. */
  private win(): void {
    this.won = true;
    sfx.play('win');
    this.hud.setBoss(null);
    this.coach.hide();
    this.music?.stop();
    this.convoy?.cheer('win', true);
    const hull = Math.max(0, Math.round(this.hexapod.hp));
    const last = this.levelIdx >= LEVELS.length - 1;
    // Phase 8: write the level into the save, see what that opened (gear, achievements) and whether it earned an upgrade pick.
    const had = unlockedGearIds();
    const res = recordClear(this.level.def.id, { kills: this.score, hull, rescued: this.rescued, seen: this.seen, unbroken: !this.shieldBroke });
    submitScore(this.score);
    this.unlocked = unlockLevels(this.levelIdx + 2);
    this.earn();
    const save = getSave();
    if (res.first && !save.pending) {
      // Only the first clear of a level pays a pick, and the three offers are fixed by the level (reopening cannot reroll them).
      const options = rollOptions(this.levelIdx * 7 + save.stats.picks);
      if (options.length > 0) {
        save.pending = { level: this.levelIdx, options };
        markDirty();
      }
    }
    flushSave();
    const fresh = newGearNames(had);
    const next = Math.min(LEVELS.length - 1, this.levelIdx + 1);
    const items = [
      {
        label: 'NEXT LEVEL',
        run: () => save.pending
          ? this.toUpgrade(last ? undefined : next)
          : this.go(last ? this.levelIdx : next),
      },
      { label: 'MAIN MENU', run: () => this.toMenu('Start') },
    ];
    const extra: [number, string, number, number][] = [];
    if (this.seen > 0) extra.push([92, `RESCUED ${this.rescued} OF ${this.seen}`, 1, 0x5ad66f]);
    if (fresh.length > 0) extra.push([101, 'UNLOCKED: ' + fresh[0], 1, 0x4ae8ff]);
    if (fresh.length > 1) extra.push([109, fresh.length === 2 ? 'UNLOCKED: ' + fresh[1] : `AND ${fresh.length - 1} MORE UNLOCKED`, 1, 0x4ae8ff]);
    this.card(
      [
        [26, last ? 'ALL LEVELS CLEAR' : 'LEVEL CLEAR', 3, 0x5ad66f],
        [48, `${this.levelIdx + 1}/${LEVELS.length} ${this.level.def.name}`, 1, 0xffd25a],
        [58, 'ENEMY DOWNS ' + this.score, 2, 0xffffff],
        [74, `HULL ${hull}%   RANK ${rankFor(hull)}`, 2, 0xffffff],
        ...extra,
      ],
      118,
      items,
      0.4,
    );
  }

  /** Check the achievements against the save and pop up the ones that just passed. */
  private earn(): void {
    for (const a of checkAchievements()) {
      this.toast.push(a.name);
      sfx.play('toast');
    }
  }

  /** Leave for the upgrade pick (it carries on to level `next`, or the level select after the last level). */
  private toUpgrade(next?: number): void {
    if (this.leaving) return;
    this.leaving = true;
    this.music?.stop();
    this.scene.start('Upgrade', { next });
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const snap = isPixelPerfect();

    // ---------- gamepad: mute; confirm unlocks the audio card; the card menus read the pad too
    const pf = this.pad.poll();
    this.pauseCooldown = Math.max(0, this.pauseCooldown - dt);
    if (pf.mute) this.sound.mute = !this.sound.mute;
    if (!this.started && pf.confirm) this.begin();
    if (pf.restart && this.started && !this.menu) this.go(this.levelIdx);
    if (pf.pause && this.started) this.pauseGame();
    this.menu?.update(dt, pf);
    this.toast.update(dt);
    if (this.leaving) return;
    const hx = this.hexapod;
    if (this.dead || this.won) {
      if (this.dead && this.collapsePhase !== 'none') this.updateCollapse(dt, snap);
      // The results card: the convoy keeps celebrating (or ducking) behind it.
      this.convoy?.update({ dt, time, hexX: hx.x, scroll: 0, planted: true, snap, groundAt: this.groundAt });
      return;
    }
    if (!this.started) {
      this.hud.draw({ started: false, hp: hx.hp, shield: hx.shield, shieldMax: hx.shieldMax, recharging: false, time, mode: 'move', cyclePos: 0, beatFrac: 0, warn: false, beatsToLatch: 0, lever: 0.5, hurt: 0 });
      return;
    }

    // ---------- music clock -> beat, bar, phase
    const beat = this.beats.update(dt);
    const { mode, p } = beat;
    // The latch warning ticks once per beat (a higher tick on the last one), on the music's own clock.
    if (beat.warn) {
      const n = Math.ceil(beat.beatsToLatch);
      if (n !== this.lastTick) {
        this.lastTick = n;
        sfx.play('tick', { pitch: n <= 1 ? 1.5 : 1 });
      }
    } else this.lastTick = -1;
    // The level ends with the barrage after the boss has gone down (the boss gate loops until it is dead). Phase 7.6: the card
    // waits for the boss to finish exploding and then for a beat of quiet, so the blow-up is never cut off.
    if (this.finishing && !this.victory) {
      if (mode === 'barrage') this.sawBarrage = true;
      else if (this.sawBarrage && !this.boss) this.startVictory();
    }
    if (this.victory) {
      this.victoryT -= dt;
      if (this.victoryT <= 0) {
        this.win();
        return;
      }
    }
    // Legs clamp at the END of the orange latch segment so the plant lands on the drop; the barrage is always planted.
    const planted = beat.planted;
    this.lesson = this.level.lessonAt(beat.cycle);
    if (planted !== this.lastPlanted) {
      // The clamp (on the drop) and the release (when the barrage ends) kick up dust; the clamp also slams the ground.
      for (let i = 0; i < 6; i++) {
        const f = hx.footPoint(i);
        this.particles.puff(f.x, f.y - 1, 2, 0xb89aa8, 50);
      }
      if (planted) this.shake = Math.max(this.shake, 3);
      sfx.play(planted ? 'clank' : 'release', { gain: planted ? 0.8 : 0.6 });
      this.lastPlanted = planted;
    }
    if (mode !== this.lastMode) {
      if (this.lastMode === 'barrage') {
        // The barrage is over: the hull patches itself.
        const fixed = hx.repair(this.perks.barrageRepair);
        addStat('barrages');
        flushSave();
        this.earn();
        const said: string[] = [];
        if (fixed > 0) said.push('HULL REPAIRED +' + fixed);
        if (said.length > 0) this.coach.say(said.join('  '), 2);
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

    // ---------- world scroll (stops while planted) + hexapod (anchored)
    // The world only moves once the feet are free again, and stops as they plant, so planted feet never slide.
    // It slows through the warning bar and the whole orange latch segment (beat.slow), so the clamp is felt coming.
    // Pace (Phase 7.6): the lever (where the hexapod stands in its nudge range) sets the speed, slopes drag or help.
    const pace = PACE_MIN + (PACE_MAX - PACE_MIN) * hx.lever;
    const grade = Phaser.Math.Clamp(hx.tilt, -0.6, 0.6); // negative = climbing
    const slopeMul = 1 + (grade > 0 ? grade * SLOPE_DRAG * 0.5 : grade * SLOPE_DRAG);
    this.scroll.snap = snap;
    this.scroll.update(dt, planted || hx.legsPlanted, beat.slow * pace * slopeMul);
    this.terrainView.update(this.scroll.distance, snap);
    const fx = this.beatFx.update(beat, this.terrainView.surface);
    if (fx.edge && fx.accent && mode === 'latch' && !planted) this.shake = Math.max(this.shake, 1);
    this.controls.update();
    const k = this.keys;
    const ptr = this.controls.aimPointer();
    // Aim: keys, d-pad and left stick turn the turret; the right stick sets its angle. Using any of them takes the
    // turret off the mouse until the mouse moves again. Movement also freezes the current aim direction: otherwise
    // the stationary mouse target is remeasured from the leaning/moving turret mount and makes the gun drift.
    const aimRate = Phaser.Math.Clamp(((k.DOWN.isDown ? 1 : 0) - (k.UP.isDown ? 1 : 0) + pf.aimRate) * 0.4, -1, 1);
    const moveDir = Phaser.Math.Clamp((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + pf.nudge + this.controls.dir, -1, 1);
    if (aimRate !== 0 || pf.aimAngle !== null || moveDir !== 0) this.aimSource = 'manual';
    hx.update(dt, {
      planted,
      scrollSpeed: this.scroll.speed,
      dir: moveDir,
      aim: { point: this.aimSource === 'pointer' && this.moved ? { x: ptr.x, y: ptr.y } : null, rate: aimRate, angle: pf.aimAngle },
      snap,
      ground: this.hexGround(),
    });
    // A little chime when a broken shield is whole again.
    if (hx.shield <= 0) this.shieldDown = true;
    else if (this.shieldDown && hx.shield >= hx.shieldMax) {
      this.shieldDown = false;
      sfx.play('shieldBack');
    }
    this.shieldFx.update(dt, hx, snap);
    this.convoy?.update({ dt, time, hexX: hx.x, scroll: this.scroll.speed, planted: planted || hx.legsPlanted, snap, groundAt: this.groundAt });
    this.updateWorld(dt, time, snap);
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
        this.fire(true, false, this.shotIdx);
        this.shotIdx++;
      }
    } else {
      // The light cannon fires on the 8th notes (so it is part of the music), also through the planted latch phase.
      const eighth = Math.floor((beat.runBeat + FIRE_LEAD / BEAT) * 2);
      // Establish the clock position on the first update without treating scene startup as a trigger pull.
      // The first update can happen mid-eighth (depending on audio startup/frame timing), so firing here
      // creates a stray opening shot or wide volley before the first scheduled boundary.
      if (this.lastEighth < 0) {
        this.lastEighth = eighth;
      } else if (eighth !== this.lastEighth) {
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
    const ctx: BrainCtx = { dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, hullY: hx.y - HULL_CY, groundY: GY, groundAt: this.groundAt, snap };
    for (const e of this.enemies) {
      if (e.dead) continue; // blown up by a chain reaction (victory, barrels) since the last frame
      const ev = e.update(ctx);
      if (ev.fire) this.enemyFire(e);
      if (ev.slam) this.slam(e);
      if (ev.crashed) {
        this.particles.puff(e.x, this.groundAt(e.x) - 1, 6, 0xffd25a, 50);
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
      const bev = boss.update({ dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, exposed: mode !== 'move', snap, groundAt: this.groundAt });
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

    // Bosses that were replaced while alive keep walking off to the right, then they are removed.
    for (const l of this.leavers) {
      l.update({ dt, time, scroll: this.scroll.speed, runBeat: beat.runBeat, hexX: hx.x, exposed: false, snap, groundAt: this.groundAt });
      l.effects(this.particles, dt, this.scroll.speed);
      if (l.brain.gone) l.destroy();
    }
    this.leavers = this.leavers.filter((l) => !l.dead);
    // Safety sweep: a boss that is neither the current one nor leaving must not stay on the field, whatever happened to it.
    for (const b of this.allBosses) {
      if (b.dead) this.allBosses.delete(b);
      else if (b !== this.boss && !this.leavers.includes(b)) {
        b.destroy();
        this.allBosses.delete(b);
      }
    }

    // ---------- enemy bolts: they burst on the shield, but any round of yours shoots them down
    for (const s of this.shots) {
      s.update(dt, this.groundAt);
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
      b.update(dt, this.groundAt);
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e) || !e.contains(b.sprite.x, b.sprite.y)) continue;
        b.hit.add(e);
        e.hurt(b.dmg);
        this.particles.puff(b.sprite.x, b.sprite.y, 2, 0xffd25a, 30);
        if (e.hp <= 0) this.kill(e);
        else sfx.play('hit');
        if (!b.pierces) {
          b.destroy();
          break;
        }
      }
      // Destructibles: crates, barrels, pylons, wrecks, slabs and the ruined buildings behind everything.
      const dist = this.scroll.distance;
      for (const pr of this.props) {
        if (b.dead) break;
        if (b.hit.has(pr) || !pr.contains(b.sprite.x, b.sprite.y, dist)) continue;
        b.hit.add(pr);
        this.particles.debris(b.sprite.x, b.sprite.y, 2, pr.def.debris, 30, 40);
        if (pr.hurt(b.dmg)) this.propDestroyed(pr);
        if (!b.pierces && !pr.def.pass) b.destroy();
      }
      const bs = this.boss;
      if (b.dead || !bs || b.hit.has(bs) || !bs.contains(b.sprite.x, b.sprite.y)) continue;
      b.hit.add(bs);
      bs.hurt(b.dmg);
      // Orange sparks when the plating is open, dull grey tinks when the armor turns the round.
      this.particles.puff(b.sprite.x, b.sprite.y, 2, bs.exposed ? 0xffd25a : 0x9aa4c0, 30);
      if (bs.exposed) this.particles.sparks(b.sprite.x, b.sprite.y, 2, 0xffd25a, 40);
      sfx.play(bs.exposed ? 'hit' : 'tink');
      if (bs.hp <= 0 && !bs.dying) this.killBoss(bs);
      if (!b.pierces) b.destroy();
    }
    this.particles.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.shots = this.shots.filter((s) => !s.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);

    // ---------- camera is fixed (the world scrolls instead); it only carries screen shake
    this.shake = Math.max(0, this.shake - dt * 14);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
    const shakeNow = this.shake * shakeScale(); // the settings can halve the shake or turn it off
    if (snap) {
      const sh = Math.round(shakeNow);
      this.cam.setScroll(sh ? (Math.random() < 0.5 ? -sh : sh) : 0, sh ? (Math.random() < 0.5 ? -sh : sh) : 0);
    } else this.cam.setScroll((Math.random() * 2 - 1) * shakeNow, (Math.random() * 2 - 1) * shakeNow);

    this.hud.setKills(this.score);
    this.hud.setRescue(this.rescued, this.seen);
    this.hud.setLevel(`LV ${this.levelIdx + 1}  CYCLE ${Math.min(this.level.cycles, beat.cycle + 1)}/${this.level.cycles}`);
    const bb = this.boss;
    this.hud.setBoss(bb ? { name: bb.title, frac: Math.max(0, bb.hp / bb.maxHp), exposed: bb.exposed && !bb.dying, mini: bb.mini } : null);
    this.coach.update(dt, this.lesson, beat.barInCycle);
    this.hud.draw({ started: true, hp: hx.hp, shield: hx.shield, shieldMax: hx.shieldMax, recharging: hx.recharging, time, mode, cyclePos: p, beatFrac: beat.beatFrac, warn: beat.warn, beatsToLatch: beat.beatsToLatch, lever: hx.lever, hurt: this.hurtFlash });
    this.debug.update(delta, beat, this.beats.info());
  }
}
