/**
 * Enemy roster (Phase 4). Pure data: the behaviour lives in `entities/enemyBrain.ts`.
 * Phase 5 toned the numbers down (less hp, slower attacks, less damage); the lessons in `curriculum.ts` then
 * scale the damage again while the player is still learning.
 */

export type EnemyType = 'crawler' | 'drone' | 'swooper' | 'gunner' | 'heavy';

/**
 * What an enemy does once its hold time is up (it always starts the attack on a bar line):
 *  charge - run / fly straight at the hull and ram it
 *  dive   - lock onto the hull and dive at it (flyers)
 *  shoot  - never leaves its slot; lobs aimed bolts on a beat schedule (ranged)
 *  slam   - walks up to `minGap` from the hull and pounds it every few beats (heavies)
 */
export type AttackKind = 'charge' | 'dive' | 'shoot' | 'slam';

export interface EnemyDef {
  /** Sprite sheet key (`public/assets/<key>.png`) and animation key. */
  key: string;
  /** Sheet frame size in px and the number of frames of the (looping) animation. */
  frame: readonly [w: number, h: number];
  frames: number;
  fps: number;
  /** Ground units stand on the ground (sprite origin = feet); air units are positioned by their centre. */
  ground: boolean;
  hp: number;
  /** Kills added to the score. */
  score: number;
  /** Own speed relative to the ground while entering (px/s). */
  speed: number;
  /** Default hold time in beats, once it has reached its formation slot. */
  hold: number;
  attack: AttackKind;
  /** Speed of the charge / dive / slow advance (px/s). */
  attackSpeed: number;
  /** Hit box in px (centred on the sprite for air units, on the feet-centre for ground units). */
  box: { w: number; h: number };
  /** Damage when it reaches the hull (0 = it does not ram; it dies on contact). */
  ram: number;
  /** It never gets closer than this to the hexapod's x, so nothing can ever get behind the player. */
  minGap: number;
  /** shoot: fires every `fireEvery` beats, bolts travel at `shotSpeed` px/s and deal `shotDmg`. */
  fireEvery?: number;
  shotSpeed?: number;
  shotDmg?: number;
  /** slam: pounds the hull every `slamEvery` beats for `slamDmg`. */
  slamEvery?: number;
  slamDmg?: number;
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  // walker: small scuttler, rushes the hull
  crawler: { key: 'crawler', frame: [16, 12], frames: 4, fps: 10, ground: true, hp: 3, score: 1, speed: 30, hold: 4, attack: 'charge', attackSpeed: 44, box: { w: 20, h: 14 }, ram: 6, minGap: 20 },
  // light flyer: hovers in formation, then homes in on the hull's height
  drone: { key: 'drone', frame: [16, 12], frames: 3, fps: 10, ground: false, hp: 2, score: 1, speed: 46, hold: 6, attack: 'charge', attackSpeed: 36, box: { w: 20, h: 16 }, ram: 6, minGap: 20 },
  // fast flyer: arrives high, then dives on the hull
  swooper: { key: 'swooper', frame: [20, 12], frames: 3, fps: 12, ground: false, hp: 2, score: 2, speed: 64, hold: 8, attack: 'dive', attackSpeed: 120, box: { w: 20, h: 12 }, ram: 7, minGap: 20 },
  // ranged: holds its slot and shoots aimed bolts you can shoot down
  gunner: { key: 'gunner', frame: [22, 24], frames: 4, fps: 8, ground: true, hp: 5, score: 2, speed: 40, hold: 0, attack: 'shoot', attackSpeed: 0, box: { w: 16, h: 22 }, ram: 0, minGap: 70, fireEvery: 6, shotSpeed: 78, shotDmg: 4 },
  // heavy: armored, slow, soaks a lot of fire, pounds the hull once it arrives
  heavy: { key: 'heavy', frame: [36, 30], frames: 4, fps: 5, ground: true, hp: 20, score: 5, speed: 24, hold: 8, attack: 'slam', attackSpeed: 20, box: { w: 30, h: 28 }, ram: 0, minGap: 50, slamEvery: 3, slamDmg: 6 },
};
