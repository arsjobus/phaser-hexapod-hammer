import Phaser from 'phaser';
import { DOME_RX, DOME_RY } from '../config';
import type { Contact, Hexapod } from '../entities/Hexapod';
import type { Particles } from './particles';

const CYAN = 0x4ae8ff;
const WHITE = 0xe8ffff;
const AMBER = 0xff9628;
const RIPPLE_TIME = 0.55; // seconds a hit ripple lives
const HEX_R = 4.5; // hex cell radius of the honeycomb band, px
const BAND_IN = 0.88; // the honeycomb sits between these fractions of the dome radius
const BAND_OUT = 1.07;

interface Ripple {
  phi: number;
  age: number;
  power: number;
}

/**
 * The hexapod's shield dome (Phase 7). A faint rim marks the dome while it is up (cyan, turning amber and
 * flickering as it runs low). Anything that touches it makes a ripple: a bright arc, a flash and a wave of
 * honeycomb cells lighting up around the impact and fading. When it is knocked down it shatters; when it comes
 * back a sweep runs over it. All procedural (Graphics, additive), drawn on whole pixels in pixel-perfect mode.
 */
export class ShieldFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly cells: { dx: number; dy: number }[] = [];
  private ripples: Ripple[] = [];
  private breakT = 0;
  private onlineT = 0;
  private pulseT = 0;
  private prev = -1; // the shield of the previous frame (set on the first update)
  private t = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly particles: Particles,
  ) {
    this.g = scene.add.graphics().setDepth(6.6).setBlendMode(Phaser.BlendModes.ADD);
    // Pointy-top hex lattice, kept relative to the hexapod; only cells inside the rim band are ever drawn.
    const w = Math.sqrt(3) * HEX_R;
    const rowH = 1.5 * HEX_R;
    for (let row = 0; row * rowH <= DOME_RY + 6; row++) {
      for (let col = -Math.ceil(DOME_RX / w) - 1; col <= Math.ceil(DOME_RX / w) + 1; col++) {
        const dx = col * w + (row % 2 ? w / 2 : 0);
        const dy = -row * rowH;
        const e = Math.hypot(dx / DOME_RX, dy / DOME_RY);
        if (e >= BAND_IN && e <= BAND_OUT) this.cells.push({ dx, dy });
      }
    }
  }

  /** Something touched the hexapod at `c`. With the shield up the dome ripples; with it down the hull throws sparks. */
  impact(c: Contact, shieldUp: boolean, power = 1): void {
    if (shieldUp) {
      this.ripples.push({ phi: c.phi, age: 0, power });
      if (this.ripples.length > 8) this.ripples.shift();
    } else {
      this.particles.puff(c.x, c.y, 4, 0xff6040, 30);
    }
  }

  /** The shield has just been knocked all the way down: shatter it. */
  shatter(hx: Hexapod): void {
    this.breakT = 0.6;
    this.ripples = [];
    for (let i = 0; i < 24; i++) {
      const phi = -Math.PI * Math.random();
      const x = hx.x + Math.cos(phi) * DOME_RX;
      const y = hx.y + Math.sin(phi) * DOME_RY;
      const s = this.scene.add.rectangle(x, y, 2, 2, i % 3 ? CYAN : WHITE).setDepth(9);
      const sp = 30 + Math.random() * 50;
      this.particles.add({ s, vx: Math.cos(phi) * sp, vy: Math.sin(phi) * sp - 10, g: 150, life: 0.5 + Math.random() * 0.4, fade: true });
    }
  }

  update(dt: number, hx: Hexapod, snap: boolean): void {
    this.t += dt;
    if (this.prev < 0) this.prev = hx.shield;
    const frac = hx.shield / hx.shieldMax;
    // The shield just came back from empty / just filled up again.
    if (this.prev <= 0 && hx.shield > 0) this.onlineT = 0.45;
    if (this.prev < hx.shieldMax && hx.shield >= hx.shieldMax) this.pulseT = 0.35;
    this.prev = hx.shield;
    this.breakT = Math.max(0, this.breakT - dt);
    this.onlineT = Math.max(0, this.onlineT - dt);
    this.pulseT = Math.max(0, this.pulseT - dt);
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < RIPPLE_TIME);

    const g = this.g;
    g.clear();
    const cx = snap ? Math.round(hx.x) : hx.x;
    const cy = snap ? Math.round(hx.y) : hx.y;
    const px = (phi: number): number => cx + Math.cos(phi) * DOME_RX;
    const py = (phi: number): number => cy + Math.sin(phi) * DOME_RY;
    const col = frac < 0.35 ? AMBER : CYAN;
    const flicker = frac < 0.3 && frac > 0 ? (Math.random() < 0.3 ? 0.25 : 1) : 1;
    const arc = (a: number, b: number, width: number, color: number, alpha: number): void => {
      const lo = Math.max(-Math.PI, Math.min(a, b));
      const hi = Math.min(0, Math.max(a, b));
      if (hi <= lo) return;
      const n = Math.max(2, Math.ceil((hi - lo) / 0.09));
      g.lineStyle(width, color, alpha);
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const phi = lo + ((hi - lo) * i) / n;
        if (i === 0) g.moveTo(px(phi), py(phi));
        else g.lineTo(px(phi), py(phi));
      }
      g.strokePath();
    };
    const hex = (x: number, y: number, color: number, alpha: number): void => {
      g.lineStyle(1, color, alpha);
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const hxp = x + Math.cos(a) * (HEX_R - 0.5);
        const hyp = y + Math.sin(a) * (HEX_R - 0.5);
        if (i === 0) g.moveTo(hxp, hyp);
        else g.lineTo(hxp, hyp);
      }
      g.strokePath();
    };

    // --- idle rim (only while there is shield) with a slow scan highlight, a pulse on a full recharge
    if (hx.shield > 0) {
      const rim = (0.1 + 0.05 * Math.sin(this.t * 3) + this.pulseT * 0.8) * flicker;
      arc(-Math.PI, 0, 1, col, rim);
      const scan = -Math.PI * ((this.t * 0.45) % 1);
      arc(scan - 0.18, scan + 0.18, 1, WHITE, 0.22 * flicker);
    }

    // --- shield back online: a bright sweep from the rear to the front
    if (this.onlineT > 0) {
      const head = -Math.PI + Math.PI * (1 - this.onlineT / 0.45);
      arc(head - 0.7, head, 2, CYAN, 0.9);
      arc(head - 0.12, head, 2, WHITE, 1);
    }

    // --- shatter: the whole rim and honeycomb flare up and die out
    if (this.breakT > 0) {
      const k = this.breakT / 0.6;
      arc(-Math.PI, 0, 2, AMBER, k);
      for (const c of this.cells) if (Math.random() < 0.7) hex(cx + c.dx, cy + c.dy, k > 0.5 ? WHITE : AMBER, k);
    }

    // --- hit ripples
    for (const r of this.ripples) {
      const k = 1 - r.age / RIPPLE_TIME;
      const ix = px(r.phi);
      const iy = py(r.phi);
      const wave = 5 + r.age * 95; // px: the honeycomb wave front
      const w = 0.22 + r.age * 1.3;
      arc(r.phi - w, r.phi + w, 2, CYAN, 0.9 * k * r.power);
      arc(r.phi - w * 0.5, r.phi + w * 0.5, 1, WHITE, k * r.power);
      for (const c of this.cells) {
        const x = cx + c.dx;
        const y = cy + c.dy;
        const d = Math.hypot(x - ix, y - iy);
        const front = Math.exp(-(((d - wave) / 7) ** 2));
        const core = Math.max(0, 1 - d / 16) * Math.max(0, 1 - r.age * 5);
        const a = Math.min(1, (front * 0.8 + core) * k * r.power);
        if (a > 0.05) hex(x, y, a > 0.6 ? WHITE : CYAN, a);
      }
      if (r.age < 0.12) {
        // impact flash: a small cross with a bright core
        const f = 1 - r.age / 0.12;
        g.fillStyle(WHITE, f).fillCircle(ix, iy, 2.5);
        g.lineStyle(1, CYAN, f);
        g.lineBetween(ix - 6, iy, ix + 6, iy);
        g.lineBetween(ix, iy - 6, ix, iy + 6);
      }
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}
