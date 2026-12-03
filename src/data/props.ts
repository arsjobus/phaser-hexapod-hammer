/**
 * Destructibles and set dressing (Phase 7.6). Pure data: the behaviour lives in `entities/Prop.ts` and the scene.
 *
 * Every sheet has three frames: 0 standing, 1 damaged (under half health), 2 what is left once it is destroyed. The remains
 * stay on the ground as rubble until they scroll away. Background buildings (`ruin`) are drawn behind the ground and every
 * round passes through them, so they can be shot down without ever shielding the enemies in front of them; everything else
 * stands on the battlefield and stops a light shot.
 */
export type PropKind = 'crate' | 'barrel' | 'pylon' | 'wreck' | 'slab' | 'ruinA' | 'ruinB' | 'ruinC';

export interface PropDef {
  /** Sprite sheet key (`public/assets/<key>.png`), 3 frames side by side. */
  key: string;
  frame: readonly [w: number, h: number];
  hp: number;
  /** Hit box, centred above the foot of the sprite. */
  box: { w: number; h: number };
  depth: number;
  /** Rounds fly on through it (background buildings). */
  pass: boolean;
  /** Rotate with the slope under it (cars and slabs lie on the ground, poles and buildings stay upright). */
  tilt: boolean;
  /** Kill points for destroying it. */
  score: number;
  /** Colours of the chunks it throws when it goes. */
  debris: readonly number[];
  /** Explosive: hurts everything within `r` px (enemies, bosses, and other barrels in a chain). */
  blast?: { r: number; dmg: number };
  /** A building: on its way down it crushes the ground units under it and throws dust and a lot of rubble. */
  ruin?: boolean;
}

const CONCRETE = [0x5a4468, 0x78608a, 0x9a80a6, 0x3a2a48] as const;

export const PROPS: Record<PropKind, PropDef> = {
  crate: { key: 'prop_crate', frame: [12, 12], hp: 3, box: { w: 12, h: 12 }, depth: 5.1, pass: false, tilt: true, score: 1, debris: [0x8a6a3a, 0x6a4a28, 0xb08a4a] },
  barrel: { key: 'prop_barrel', frame: [10, 14], hp: 2, box: { w: 10, h: 14 }, depth: 5.1, pass: false, tilt: true, score: 1, debris: [0xd23a3a, 0xffd25a, 0x4a4050], blast: { r: 30, dmg: 6 } },
  pylon: { key: 'prop_pylon', frame: [12, 36], hp: 5, box: { w: 10, h: 36 }, depth: 5.1, pass: false, tilt: false, score: 2, debris: [0x7884a0, 0x4a5470, 0xffa028] },
  wreck: { key: 'prop_wreck', frame: [34, 14], hp: 9, box: { w: 32, h: 14 }, depth: 5.1, pass: false, tilt: true, score: 2, debris: [0x2a2430, 0x4a4050, 0xff7a20] },
  slab: { key: 'prop_slab', frame: [28, 30], hp: 8, box: { w: 26, h: 30 }, depth: 5.15, pass: false, tilt: true, score: 0, debris: CONCRETE },
  ruinA: { key: 'ruin_a', frame: [56, 56], hp: 16, box: { w: 44, h: 48 }, depth: 2.8, pass: true, tilt: false, score: 3, debris: CONCRETE, ruin: true },
  ruinB: { key: 'ruin_b', frame: [44, 72], hp: 20, box: { w: 34, h: 62 }, depth: 2.8, pass: true, tilt: false, score: 4, debris: CONCRETE, ruin: true },
  ruinC: { key: 'ruin_c', frame: [72, 44], hp: 14, box: { w: 58, h: 38 }, depth: 2.8, pass: true, tilt: false, score: 3, debris: CONCRETE, ruin: true },
};

export const RUBBLE_KEY = 'rubble';
export const RUBBLE_FRAME: readonly [number, number] = [20, 8];
export const RUBBLE_FRAMES = 4;
