import type Phaser from 'phaser';
import { GY, H, W } from '../config';
import type { ConvoyDef } from '../data/convoy';
import type { Palette } from '../data/levels';
import { Convoy } from '../entities/Convoy';
import { Hexapod } from '../entities/Hexapod';
import { isPixelPerfect } from './display';
import { ScrollSystem } from './scroll';

const WHITE: Palette = { sky: 0xffffff, far: 0xffffff, mid: 0xffffff, ground: 0xffffff };

/**
 * The living background of the menu screens (Phase 7.5): the game's own parallax backdrop scrolling by, with the real
 * hexapod walking on the spot (its turret sweeping, the hull rocking nose-up and nose-down as it leans) and the
 * level's convoy trailing behind it, cheering now and then. It reuses `Hexapod`, `Convoy` and `ScrollSystem` as the
 * game does, driven by a script instead of a player.
 */
export class Backdrop {
  private readonly scroll = new ScrollSystem();
  private readonly sky: Phaser.GameObjects.Image;
  private readonly far: Phaser.GameObjects.TileSprite;
  private readonly mid: Phaser.GameObjects.TileSprite;
  private readonly ground: Phaser.GameObjects.TileSprite;
  private readonly hexapod: Hexapod;
  private convoy?: Convoy;

  constructor(
    private readonly scene: Phaser.Scene,
    palette: Palette = WHITE,
    convoy?: ConvoyDef,
  ) {
    this.sky = scene.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0);
    this.far = scene.add.tileSprite(0, GY - 104, W, 110, 'far').setOrigin(0).setScrollFactor(0).setDepth(1);
    this.mid = scene.add.tileSprite(0, GY - 74, W, 80, 'mid').setOrigin(0).setScrollFactor(0).setDepth(2);
    this.ground = scene.add.tileSprite(0, GY, W, H - GY, 'ground').setOrigin(0).setScrollFactor(0).setDepth(3);
    this.scroll.addLayer(this.far, 0.12).addLayer(this.mid, 0.35).addLayer(this.ground, 1);
    this.hexapod = new Hexapod(scene);
    this.setPalette(palette);
    this.setConvoy(convoy);
  }

  setPalette(p: Palette): void {
    this.sky.setTint(p.sky);
    this.far.setTint(p.far);
    this.mid.setTint(p.mid);
    this.ground.setTint(p.ground);
  }

  /** Swap the convoy trailing the hexapod (omit for none). */
  setConvoy(def?: ConvoyDef): void {
    this.convoy?.destroy();
    this.convoy = def ? new Convoy(this.scene, def, this.hexapod.x) : undefined;
  }

  /** The Armory changed the loadout: show the new gun and skin on the walking hexapod. */
  refreshGear(): void {
    this.hexapod.applyGear();
  }

  /** Make the people cheer (for instance when a level is chosen). */
  cheer(): void {
    this.convoy?.cheer('win', true);
  }

  update(dt: number, time: number): void {
    const snap = isPixelPerfect();
    this.scroll.snap = snap;
    this.scroll.update(dt, false);
    // A scripted walk: the hexapod rocks back and forth now and then and sweeps its turret across the sky.
    const wave = Math.sin(time / 2100);
    this.hexapod.update(dt, {
      planted: false,
      scrollSpeed: this.scroll.speed,
      dir: wave > 0.6 ? 1 : wave < -0.6 ? -1 : 0,
      aim: { point: null, rate: Math.cos(time / 1300) * 0.5, angle: null },
      snap,
    });
    this.convoy?.update({ dt, time, hexX: this.hexapod.x, scroll: this.scroll.speed, planted: false, snap });
  }
}
