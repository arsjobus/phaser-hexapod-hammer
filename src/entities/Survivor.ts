import type Phaser from 'phaser';
import { SURVIVOR_RUN } from '../config';

export type SurvivorState = 'trapped' | 'hopping' | 'running' | 'joined' | 'lost';

const CHEER_A = 7;
const CHEER_B = 9;
const TINTS = [0xffd9a8, 0xa8d8ff, 0xffa8b8, 0xb8ffa8, 0xe0b8ff, 0xfff2a0, 0xa8ffe8] as const;

/**
 * Somebody caught in the rubble (Phase 7.6). Trapped survivors wave for help behind a collapsed slab and scroll with the
 * ground. When the slab is shot to pieces they hop for joy, then run toward the convoy behind the hexapod and join the
 * people walking there. A pocket that scrolls off the left edge with the slab still standing is a rescue missed.
 */
export class Survivor {
  readonly sprite: Phaser.GameObjects.Sprite;
  state: SurvivorState = 'trapped';
  /** The tint the person keeps in the convoy. */
  readonly tint: number;
  private hop = 0;
  private readonly phase = Math.random() * 6.28;

  constructor(
    scene: Phaser.Scene,
    /** World x: a trapped survivor is fixed to the ground. */
    public wx: number,
    index: number,
  ) {
    this.tint = TINTS[index % TINTS.length];
    this.sprite = scene.add.sprite(wx, 0, 'convoy_people', CHEER_A).setOrigin(0.5, 1).setDepth(5.05).setTint(this.tint);
  }

  /** The slab is gone: hop for joy, then run. */
  free(): void {
    if (this.state !== 'trapped') return;
    this.state = 'hopping';
    this.hop = 0.45 + Math.random() * 0.2;
  }

  x(distance: number): number {
    return this.wx - distance;
  }

  /** `joinX` is the screen x of the front of the convoy; reaching it ends the run. */
  update(dt: number, time: number, distance: number, groundAt: (x: number) => number, joinX: number, snap: boolean): void {
    const s = this.sprite;
    if (this.state === 'trapped' || this.state === 'hopping') {
      // Both arms up, waving: the two cheer frames take turns.
      s.anims.stop();
      s.setFrame(Math.floor(time / 130 + this.phase) % 2 === 0 ? CHEER_A : CHEER_B);
      if (this.state === 'hopping') {
        this.hop -= dt;
        if (this.hop <= 0) {
          this.state = 'running';
          s.setFlipX(true).anims.play('person_walk');
          s.anims.timeScale = 1.8;
        }
      }
    } else if (this.state === 'running') {
      this.wx -= SURVIVOR_RUN * dt;
      if (this.x(distance) <= joinX) this.state = 'joined';
    }
    const x = this.x(distance);
    const hop = this.state === 'hopping' && Math.floor(time / 110 + this.phase) % 2 === 0 ? -1 : 0;
    const y = groundAt(x) + hop;
    s.setPosition(snap ? Math.round(x) : x, snap ? Math.round(y) : y);
    if (this.state === 'trapped' && x < -12) this.state = 'lost';
  }

  destroy(): void {
    this.sprite.destroy();
  }
}
