import type Phaser from 'phaser';

const DEAD = 0.25;

/** One frame of controller input, already mapped to what the game needs. Edges (`confirm` ...) are true for one frame. */
export interface PadFrame {
  connected: boolean;
  /** -1..1 forward/back nudge: d-pad left/right or left stick X. */
  nudge: number;
  /** -1 (aim up) .. 1 (aim down): d-pad up/down or left stick Y. */
  aimRate: number;
  /** Right stick as an absolute turret angle in radians (+ = down), or null while the stick is idle. */
  aimAngle: number | null;
  confirm: boolean; // A / Start
  restart: boolean; // Back / Select
  mute: boolean; // X
  pixel: boolean; // Y
  pickL: boolean; // LB or d-pad left (level select on the title card)
  pickR: boolean; // RB or d-pad right
  navUp: boolean; // d-pad up or left stick up (menus)
  navDown: boolean; // d-pad down or left stick down (menus)
  cancel: boolean; // B (menus: back)
  pause: boolean; // Start (during play: pause)
}

const IDLE: PadFrame = { connected: false, nudge: 0, aimRate: 0, aimAngle: null, confirm: false, restart: false, mute: false, pixel: false, pickL: false, pickR: false, navUp: false, navDown: false, cancel: false, pause: false };

/** Standard-mapping gamepad (Xbox / DualShock layout) read through Phaser's gamepad plugin (enabled in main.ts). */
export class PadInput {
  private readonly was = new Map<string, boolean>();

  constructor(private readonly scene: Phaser.Scene) {}

  private edge(name: string, down: boolean): boolean {
    const before = this.was.get(name) ?? false;
    this.was.set(name, down);
    return down && !before;
  }

  poll(): PadFrame {
    const gp = this.scene.input.gamepad;
    const pad = gp ? gp.gamepads.find((p) => p && p.connected) : undefined;
    if (!pad) return IDLE;
    const lx = Math.abs(pad.leftStick.x) > DEAD ? pad.leftStick.x : 0;
    const ly = Math.abs(pad.leftStick.y) > DEAD ? pad.leftStick.y : 0;
    const rx = pad.rightStick.x;
    const ry = pad.rightStick.y;
    const dpadX = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    const dpadY = (pad.down ? 1 : 0) - (pad.up ? 1 : 0);
    const start = !!pad.buttons[9]?.pressed;
    const back = !!pad.buttons[8]?.pressed;
    return {
      connected: true,
      nudge: Math.max(-1, Math.min(1, dpadX + lx)),
      aimRate: Math.max(-1, Math.min(1, dpadY + ly)),
      aimAngle: Math.hypot(rx, ry) > 0.4 ? Math.atan2(ry, Math.max(rx, 0.2)) : null,
      confirm: this.edge('confirm', !!pad.A || start),
      restart: this.edge('restart', back),
      mute: this.edge('mute', !!pad.X),
      pixel: this.edge('pixel', !!pad.Y),
      pickL: this.edge('pickL', !!pad.L1 || !!pad.left),
      pickR: this.edge('pickR', !!pad.R1 || !!pad.right),
      navUp: this.edge('navUp', !!pad.up || pad.leftStick.y < -0.6),
      navDown: this.edge('navDown', !!pad.down || pad.leftStick.y > 0.6),
      cancel: this.edge('cancel', !!pad.B),
      pause: this.edge('pause', start),
    };
  }
}
