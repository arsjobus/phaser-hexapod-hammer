import type Phaser from 'phaser';

export type Mode = 'move' | 'barrage' | 'latch';

export interface Walker {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  walk: number;
  inv: number;
  air: boolean;
}

export interface Enemy {
  s: Phaser.GameObjects.Sprite;
  type: 'drone' | 'crawler';
  hp: number;
  spd: number;
  base?: number; // drone hover baseline y
  ph?: number; // drone bob phase
  dead?: boolean;
}

export interface Bullet {
  s: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  hit: Set<Enemy>;
  dead?: boolean;
}

export interface Particle {
  s: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  g: number;
  life: number;
  fade?: boolean;
  dead?: boolean;
}

export type KeyName = 'W' | 'A' | 'S' | 'D' | 'SPACE' | 'LEFT' | 'RIGHT' | 'UP' | 'R' | 'M';
export type Keys = Record<KeyName, Phaser.Input.Keyboard.Key>;
