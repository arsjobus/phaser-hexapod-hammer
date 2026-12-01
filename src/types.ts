import type Phaser from 'phaser';

export type Mode = 'move' | 'barrage' | 'latch';

export interface Particle {
  s: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  g: number;
  life: number;
  fade?: boolean;
  dead?: boolean;
}

export type KeyName = 'A' | 'D' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'SPACE' | 'R' | 'M' | 'C' | 'P' | 'F2';
export type Keys = Record<KeyName, Phaser.Input.Keyboard.Key>;
