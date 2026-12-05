import Phaser from 'phaser';
import { TOUCH_KEY } from '../config';

const FILL = 0x14141e;
const EDGE = 0x4a3470;
const EDGE_ON = 0xff9628;

/** A small square button on the HUD layer, drawn with a rectangle and a few bars. */
interface Pad {
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Graphics;
}

/**
 * On-screen controls (Phase 7.6): a PAUSE button that is always there, and BRAKE / PUSH buttons for touch screens that move
 * the hexapod back and forth (the pace lever, see `config.ts`). A finger can slide from one button to the other. Fingers that
 * are on a button are never used to aim: the turret follows any other finger (or the mouse), so one thumb can hold PUSH while
 * the other drags the aim.
 */
export class Controls {
  private readonly holds = new Map<number, 'back' | 'fwd'>();
  private readonly pads: { back: Pad; fwd: Pad };
  private readonly pause: Pad;
  private shown: boolean;
  private touchSeen = false;

  constructor(
    private readonly scene: Phaser.Scene,
    onPause: () => void,
  ) {
    // Two fingers at once (a button and the aim) need a second touch pointer.
    if (scene.input.manager.pointersTotal < 3) scene.input.addPointer(2);
    this.shown = Controls.preferred(scene);

    const mk = (x: number, y: number, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics, w: number, h: number) => void): Pad => {
      const bg = scene.add.rectangle(x, y, w, h, FILL, 0.55).setOrigin(0).setStrokeStyle(1, EDGE).setScrollFactor(0).setDepth(22).setInteractive();
      const icon = scene.add.graphics().setScrollFactor(0).setDepth(23).setPosition(x, y);
      draw(icon, w, h);
      return { bg, icon };
    };
    // BRAKE and PUSH sit under the hexapod's feet at the bottom left, where a left thumb rests.
    const arrow = (dir: -1 | 1) => (g: Phaser.GameObjects.Graphics, w: number, h: number): void => {
      g.fillStyle(0xffffff, 0.9);
      const cx = w / 2;
      const cy = h / 2;
      g.fillTriangle(cx + dir * 5, cy, cx - dir * 4, cy - 6, cx - dir * 4, cy + 6);
    };
    this.pads = { back: mk(4, 142, 30, 34, arrow(-1)), fwd: mk(38, 142, 30, 34, arrow(1)) };
    // Align pause with the shield and hull bars, with a 5 px gap after the hull bar.
    this.pause = mk(5, 25, 22, 16, (g) => {
      g.fillStyle(0xffffff, 0.95).fillRect(7, 4, 3, 8).fillRect(12, 4, 3, 8);
    });

    for (const side of ['back', 'fwd'] as const) {
      const bg = this.pads[side].bg;
      bg.on('pointerdown', (p: Phaser.Input.Pointer) => this.hold(p, side));
      bg.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (p.isDown) this.hold(p, side); // sliding a finger across from the other button
      });
      bg.on('pointerout', (p: Phaser.Input.Pointer) => {
        if (this.holds.get(p.id) === side && p.isDown) this.holds.delete(p.id);
      });
    }
    this.pause.bg.on('pointerdown', () => onPause());
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => this.holds.delete(p.id));
    scene.input.on('gameout', () => this.holds.clear());
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && !this.touchSeen) {
        this.touchSeen = true;
        if (!this.explicit()) this.show(true);
      }
    });
    this.show(this.shown);
  }

  /** Touch devices get the buttons by default; T (or the saved choice) overrides it. */
  private static preferred(scene: Phaser.Scene): boolean {
    try {
      const saved = localStorage.getItem(TOUCH_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      /* storage unavailable */
    }
    return scene.sys.game.device.input.touch;
  }

  private explicit(): boolean {
    try {
      return localStorage.getItem(TOUCH_KEY) !== null;
    } catch {
      return false;
    }
  }

  private hold(p: Phaser.Input.Pointer, side: 'back' | 'fwd'): void {
    if (this.shown) this.holds.set(p.id, side);
  }

  private show(v: boolean): void {
    this.shown = v;
    for (const pad of [this.pads.back, this.pads.fwd]) {
      pad.bg.setVisible(v);
      pad.icon.setVisible(v);
      if (v) pad.bg.setInteractive();
      else {
        pad.bg.disableInteractive();
        this.holds.clear();
      }
    }
  }

  /** T: show or hide the touch buttons (remembered). */
  toggle(): boolean {
    this.show(!this.shown);
    try {
      localStorage.setItem(TOUCH_KEY, this.shown ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    return this.shown;
  }

  /** -1 (BRAKE held), 0, +1 (PUSH held). */
  get dir(): number {
    let d = 0;
    for (const side of this.holds.values()) d += side === 'fwd' ? 1 : -1;
    return Math.max(-1, Math.min(1, d));
  }

  /** Is this finger on one of the buttons (so it must not aim)? */
  captures(p: Phaser.Input.Pointer): boolean {
    return this.holds.has(p.id);
  }

  /** The pointer the turret should follow: the most recently active one that is not on a button. */
  aimPointer(): Phaser.Input.Pointer {
    const input = this.scene.input;
    let best = input.activePointer;
    let bestT = -1;
    for (const p of input.manager.pointers) {
      if (this.captures(p) || (p.wasTouch && !p.isDown && p !== input.activePointer)) continue;
      if (p.time >= bestT) {
        bestT = p.time;
        best = p;
      }
    }
    return best;
  }

  /** Highlight the held buttons. */
  update(): void {
    const held = new Set(this.holds.values());
    for (const side of ['back', 'fwd'] as const) {
      this.pads[side].bg.setFillStyle(FILL, held.has(side) ? 0.9 : 0.55).setStrokeStyle(1, held.has(side) ? EDGE_ON : EDGE);
    }
  }

  /** Called once when the player lifts a finger off everything (clean slate). */
  reset(): void {
    this.holds.clear();
  }
}
