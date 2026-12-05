import Phaser from 'phaser';
import type { PadFrame } from '../systems/gamepad';
import { onKey } from '../systems/keys';
import { sfx } from '../systems/sfx';

type BitmapText = Phaser.GameObjects.BitmapText;
type Text = string | (() => string);

export interface MenuItem {
  label: Text;
  /** Smaller second line under the label (level cards use it for the level name). */
  sub?: Text;
  onSelect: () => void;
  /** Disabled items are drawn dim, skipped by the keyboard / pad and ignore clicks. */
  enabled?: () => boolean;
  /** Explicit rectangle (centre x, top y, width, height). Without it the item is stacked under the previous one. */
  rect?: { x: number; y: number; w: number; h: number };
  /** Label scale (default 1). */
  scale?: number;
  /** Highlight a persistent state such as currently equipped gear. */
  accent?: () => boolean;
}

export interface MenuOpts {
  /** Centre x and top y of the first stacked item; stacked items share `w` x `h` and are `gap` apart. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  gap?: number;
  depth?: number;
  /** Index selected first. */
  selected?: number;
  /** Escape / pad B. */
  onCancel?: () => void;
  /** Called whenever the selection changes (mouse, keys or pad). */
  onChange?: (index: number) => void;
}

const FILL = 0x1a1030;
const FILL_SEL = 0x3a2060;
const EDGE = 0x4a3470;
const EDGE_SEL = 0xff9628;

interface Row {
  item: MenuItem;
  bg: Phaser.GameObjects.Rectangle;
  text: BitmapText;
  sub?: BitmapText;
}

/**
 * A button list for every menu in the game (start, level select, credits, and the pause-free end-of-level cards).
 * It works with the mouse or a finger (hover selects, click activates), the keyboard (arrows or WASD to move, ENTER or
 * SPACE to activate, ESC to go back) and a gamepad (d-pad or left stick, A or Start, B). Movement between buttons is
 * geometric: it goes to the nearest enabled button in the direction pressed, so the same class drives a vertical list
 * and a grid of level cards. Input is ignored for a moment after the menu appears, so the press that opened it (a held
 * pad button, a double click) cannot also activate a button.
 */
export class Menu {
  private readonly rows: Row[] = [];
  private sel = 0;
  private grace = 0.25;
  private active = true;
  private readonly onChange?: (index: number) => void;
  private readonly onCancel?: () => void;

  constructor(
    scene: Phaser.Scene,
    items: readonly MenuItem[],
    opts: MenuOpts = {},
  ) {
    const depth = opts.depth ?? 40;
    const w = opts.w ?? 110;
    // Menu buttons are also used on touch screens. Keep the default hit and
    // visual area tall enough for a finger, with a visible gap between rows.
    const h = opts.h ?? 20;
    const gap = opts.gap ?? 6;
    this.onChange = opts.onChange;
    this.onCancel = opts.onCancel;
    let nextY = opts.y ?? 60;
    items.forEach((item, i) => {
      const r = item.rect ?? { x: opts.x ?? 160, y: nextY, w, h };
      nextY = r.y + r.h + gap;
      const bg = scene.add.rectangle(r.x, r.y, r.w, r.h, FILL).setOrigin(0.5, 0).setStrokeStyle(1, EDGE).setScrollFactor(0).setDepth(depth);
      const scale = item.scale ?? 1;
      const two = item.sub !== undefined;
      const ty = two ? r.y + 3 : r.y + Math.round((r.h - 5 * scale) / 2);
      const text = scene.add.bitmapText(r.x, ty, 'px', '').setOrigin(0.5, 0).setScale(scale).setScrollFactor(0).setDepth(depth + 1);
      const sub = two ? scene.add.bitmapText(r.x, r.y + r.h - 8, 'px', '').setOrigin(0.5, 0).setScrollFactor(0).setDepth(depth + 1) : undefined;
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => {
        if (this.active && this.enabled(i)) this.select(i);
      });
      bg.on('pointerdown', () => {
        if (!this.active || this.grace > 0 || !this.enabled(i)) return;
        this.select(i);
        this.activate();
      });
      this.rows.push({ item, bg, text, sub });
    });

    const first = Math.min(Math.max(0, opts.selected ?? 0), this.rows.length - 1);
    this.sel = this.enabled(first) ? first : Math.max(0, this.rows.findIndex((_, i) => this.enabled(i)));
    this.refresh();

    const kb = scene.input.keyboard;
    if (kb) {
      const on = (codes: string[], fn: () => void): void => {
        for (const c of codes)
          onKey(kb, c, () => {
            if (this.active) fn();
          });
      };
      on(['UP', 'W'], () => this.move(0, -1));
      on(['DOWN', 'S'], () => this.move(0, 1));
      on(['LEFT', 'A'], () => this.move(-1, 0));
      on(['RIGHT', 'D'], () => this.move(1, 0));
      on(['ENTER', 'SPACE'], () => {
        if (this.grace <= 0) this.activate();
      });
      on(['ESC'], () => {
        if (this.grace <= 0) this.onCancel?.();
      });
    }
  }

  get selected(): number {
    return this.sel;
  }

  private enabled(i: number): boolean {
    return this.rows[i]?.item.enabled?.() ?? true;
  }

  private static str(t: Text): string {
    return typeof t === 'function' ? t() : t;
  }

  /** Re-read every label and redraw the highlight (call after a toggle changes a label or after enabling a button). */
  refresh(): void {
    this.rows.forEach((r, i) => {
      const on = this.enabled(i);
      const sel = i === this.sel && this.active;
      const accent = on && (r.item.accent?.() ?? false);
      r.bg.setFillStyle(sel ? FILL_SEL : accent ? 0x12352d : FILL).setStrokeStyle(1, sel ? EDGE_SEL : accent ? 0x39b879 : EDGE).setAlpha(on ? 1 : 0.55);
      r.text.setText(Menu.str(r.item.label)).setTint(!on ? 0x6a6080 : accent ? 0x72f0a0 : sel ? 0xffd25a : 0xffffff);
      r.sub?.setText(Menu.str(r.item.sub ?? '')).setTint(!on ? 0x5a5070 : accent ? 0x72f0a0 : sel ? 0xffffff : 0xb8c0d8);
    });
  }

  select(i: number): void {
    if (i === this.sel || i < 0 || i >= this.rows.length) return;
    this.sel = i;
    this.refresh();
    sfx.play('click');
    this.onChange?.(i);
  }

  /** Move to the nearest enabled button in a direction. */
  private move(dx: number, dy: number): void {
    const from = this.rows[this.sel]?.bg;
    if (!from) return;
    const cx = from.x;
    const cy = from.y + from.height / 2;
    let best = -1;
    let bestScore = Infinity;
    this.rows.forEach((r, i) => {
      if (i === this.sel || !this.enabled(i)) return;
      const ox = r.bg.x - cx;
      const oy = r.bg.y + r.bg.height / 2 - cy;
      const along = dx !== 0 ? ox * dx : oy * dy;
      const across = dx !== 0 ? Math.abs(oy) : Math.abs(ox);
      if (along <= 1) return;
      const score = along + across * 3;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best >= 0) this.select(best);
  }

  private activate(): void {
    if (!this.active || !this.enabled(this.sel)) return;
    this.rows[this.sel].item.onSelect();
    sfx.play('select'); // after the press, so a volume button is heard at its new volume
  }

  /** Per-frame: the gamepad, and the start-up grace period. */
  update(dt: number, pad: PadFrame): void {
    if (this.grace > 0) {
      this.grace -= dt;
      return;
    }
    if (!this.active) return;
    if (pad.navUp) this.move(0, -1);
    if (pad.navDown) this.move(0, 1);
    if (pad.pickL) this.move(-1, 0);
    if (pad.pickR) this.move(1, 0);
    if (pad.confirm) this.activate();
    if (pad.cancel) this.onCancel?.();
  }

  /** Show or hide the menu (and stop it taking input while hidden). */
  setVisible(v: boolean): this {
    this.active = v;
    for (const r of this.rows) {
      r.bg.setVisible(v);
      r.text.setVisible(v);
      r.sub?.setVisible(v);
      if (r.bg.input) r.bg.input.enabled = v;
    }
    if (v) this.grace = 0.25;
    this.refresh();
    return this;
  }

  destroy(): void {
    this.active = false;
    for (const r of this.rows) {
      r.bg.destroy();
      r.text.destroy();
      r.sub?.destroy();
    }
    this.rows.length = 0;
  }
}
