/**
 * Mini-bosses and bosses (Phase 7; redrawn in Phase 7.5). Pure data: the behaviour lives in `entities/bossBrain.ts`.
 *
 * A boss stands at its rig's anchor and runs an attack script keyed to bars and beats of the 12-bar cycle: every
 * attack is TELEGRAPHED (the boss blinks for the beat before) and STRIKES exactly on its beat. Its plating is
 * ARMORED while the hexapod is walking (it takes only `armor` of the damage); the latch and the barrage open it
 * up (full damage). That is the damage window: survive the advance, then latch and let the guns open up.
 *
 *   mini-boss  appears on bar 2 of its gate cycle; if it is still alive when the NEXT barrage ends it retreats
 *   boss       appears on bar 2 of the level's last cycle and stays (its script loops every cycle) until it is dead;
 *              the next barrage after its death finishes the level
 *
 * 6 mini-bosses are shared by the 10 levels (levels.ts gives each use its own title and palette swap) and every
 * level has its own boss. Bolts are always shootable (1 hp), so the answer to an attack is firing back.
 */
import { BARS_PER_CYCLE, BEATS_PER_BAR, FONT_CHARS, GY } from '../config';
import { WAVES } from './waves';

export interface RigDef {
  /** Sprite sheet key (`public/assets/<key>.png`) and animation key. */
  key: string;
  frame: readonly [w: number, h: number];
  frames: number;
  fps: number;
  /** Ground rigs stand on the ground (sprite origin = feet); air rigs hover around `anchorY`. */
  ground: boolean;
  /** Hit box in px (centred above the feet for ground rigs, on the sprite for air rigs). */
  box: { w: number; h: number };
  /** Screen x it holds, and (air rigs) the height it hovers at. */
  anchorX: number;
  anchorY: number;
  /** Where its bolts leave the barrel, relative to the feet (ground) or the centre (air). Rigs face left in game. */
  muzzle: { dx: number; dy: number };
  /** Own speed while entering and retreating, px/s. */
  speed: number;
  /**
   * Phase 7.5: where the engine exhaust leaves and where the core sits (for the open-plating sparks and the damage smoke),
   * relative to the feet (ground) or the centre (air). The rigs face left in game, so +dx is the BACK of the boss.
   */
  exhaust: { dx: number; dy: number };
  core: { dx: number; dy: number };
}

/** Animation key of a rig's OPEN frames. */
export const openKey = (key: string): string => `${key}_open`;

/**
 * Every sheet holds `frames` CLOSED frames (armoured: the hexapod is walking) followed by `frames` OPEN frames (plating
 * flared, core glowing: latch and barrage), so the sprite has two animations: `key` and `${key}_open` (BootScene).
 */
export const RIGS: Record<string, RigDef> = {
  strider: { key: 'boss_strider', frame: [64, 52], frames: 8, fps: 12, ground: true, box: { w: 44, h: 44 }, anchorX: 262, anchorY: GY, muzzle: { dx: -31, dy: -27 }, speed: 60, exhaust: { dx: 30, dy: -27 }, core: { dx: 4, dy: -33 } },
  hunter: { key: 'boss_hunter', frame: [60, 36], frames: 6, fps: 16, ground: false, box: { w: 48, h: 26 }, anchorX: 254, anchorY: GY - 66, muzzle: { dx: -28, dy: 8 }, speed: 70, exhaust: { dx: 30, dy: 3 }, core: { dx: -2, dy: -6 } },
  bulwark: { key: 'boss_bulwark', frame: [64, 36], frames: 6, fps: 12, ground: true, box: { w: 54, h: 30 }, anchorX: 264, anchorY: GY, muzzle: { dx: -31, dy: -26 }, speed: 55, exhaust: { dx: 31, dy: -17 }, core: { dx: -2, dy: -21 } },
  miniStrider: { key: 'mini_strider', frame: [40, 33], frames: 6, fps: 12, ground: true, box: { w: 28, h: 28 }, anchorX: 266, anchorY: GY, muzzle: { dx: -19, dy: -17 }, speed: 70, exhaust: { dx: 19, dy: -17 }, core: { dx: 2, dy: -21 } },
  miniHunter: { key: 'mini_hunter', frame: [38, 23], frames: 4, fps: 13, ground: false, box: { w: 30, h: 16 }, anchorX: 258, anchorY: GY - 58, muzzle: { dx: -17, dy: 5 }, speed: 80, exhaust: { dx: 19, dy: 2 }, core: { dx: -1, dy: -4 } },
  miniBulwark: { key: 'mini_bulwark', frame: [40, 23], frames: 4, fps: 11, ground: true, box: { w: 34, h: 18 }, anchorX: 268, anchorY: GY, muzzle: { dx: -19, dy: -17 }, speed: 65, exhaust: { dx: 19, dy: -11 }, core: { dx: -1, dy: -13 } },
};

/**
 *  aimed   a burst of `n` bolts (one every half beat) aimed at the hull
 *  fan     `n` bolts at once, spread over `spread` radians around the aim at the hull
 *  summon  starts the wave `wave` (from waves.ts) right now
 *  lunge   steps toward the hexapod until it touches the dome and back over `len` beats; the touch hurts (`dmg`)
 */
export type BossAttackKind = 'aimed' | 'fan' | 'summon' | 'lunge';

export interface BossAttack {
  /** Bar of the 12-bar cycle (2-9) and beat in the bar (0-3, fractions allowed) the strike lands on. */
  bar: number;
  beat: number;
  kind: BossAttackKind;
  n?: number;
  spread?: number;
  wave?: string;
  /** Bolt damage / lunge contact damage. */
  dmg?: number;
  /** Bolt speed in px/s. */
  speed?: number;
  /** lunge: how far it steps toward the hexapod, px (it stops at the dome). */
  reach?: number;
  len?: number;
}

export interface BossDef {
  id: string;
  /** Default display name (levels.ts may override it). Capitals, digits and the pixel font's punctuation only. */
  name: string;
  /** Key of `RIGS`. */
  rig: string;
  /** Multiply tint of the rig (a palette swap; 0xffffff = untouched). */
  tint: number;
  hp: number;
  /** Fraction of the damage that gets through the plating while the hexapod is walking. */
  armor: number;
  attacks: readonly BossAttack[];
  /** Replaces `attacks` once the boss is below half health. */
  enraged?: readonly BossAttack[];
}

const aimed = (bar: number, beat: number, n: number, dmg = 4, speed = 84): BossAttack => ({ bar, beat, kind: 'aimed', n, dmg, speed });
const fan = (bar: number, beat: number, n: number, spread: number, dmg = 4, speed = 76): BossAttack => ({ bar, beat, kind: 'fan', n, spread, dmg, speed });
const summon = (bar: number, beat: number, wave: string): BossAttack => ({ bar, beat, kind: 'summon', wave });
// The reach is always far enough to touch the dome (the brain stops the boss there); the argument is kept for readability.
const lunge = (bar: number, beat: number, _reach = 0, dmg = 8, len = 3): BossAttack => ({ bar, beat, kind: 'lunge', reach: 140, dmg, len });

export const MINIBOSSES: Record<string, BossDef> = {
  packLeader: { id: 'packLeader', name: 'PACK LEADER', rig: 'miniStrider', tint: 0xffffff, hp: 40, armor: 0.4, attacks: [aimed(4, 0, 2), summon(6, 0, 'crawlerPair'), aimed(8, 0, 2)] },
  nestWarden: { id: 'nestWarden', name: 'NEST WARDEN', rig: 'miniBulwark', tint: 0xffd0c0, hp: 50, armor: 0.4, attacks: [fan(4, 0, 3, 0.5), fan(6, 2, 3, 0.5), aimed(8, 0, 3)] },
  crusher: { id: 'crusher', name: 'CRUSHER', rig: 'miniStrider', tint: 0xffa890, hp: 60, armor: 0.4, attacks: [aimed(3, 2, 2), lunge(5, 0, 60, 8), aimed(7, 0, 3), lunge(9, 0, 60, 8)] },
  spitter: { id: 'spitter', name: 'SPITTER', rig: 'miniHunter', tint: 0xc8ffc0, hp: 55, armor: 0.4, attacks: [aimed(3, 0, 3), aimed(5, 2, 3), fan(7, 0, 3, 0.6), aimed(9, 0, 3)] },
  relayGuard: { id: 'relayGuard', name: 'RELAY GUARD', rig: 'miniBulwark', tint: 0xb8d0ff, hp: 70, armor: 0.35, attacks: [fan(3, 0, 5, 0.9), summon(5, 0, 'dronePair'), fan(7, 0, 5, 0.9), aimed(9, 0, 3)] },
  stormCaller: { id: 'stormCaller', name: 'STORM CALLER', rig: 'miniHunter', tint: 0xa0e8e0, hp: 80, armor: 0.35, attacks: [fan(3, 0, 3, 0.6), summon(4, 2, 'swooperPair'), aimed(6, 0, 4), fan(8, 0, 5, 0.9)] },
};

export const BOSSES: Record<string, BossDef> = {
  ironStrider: { id: 'ironStrider', name: 'IRON STRIDER', rig: 'strider', tint: 0xffffff, hp: 110, armor: 0.4, attacks: [aimed(4, 0, 2), aimed(7, 0, 2)], enraged: [aimed(3, 0, 2), fan(5, 0, 3, 0.5), aimed(7, 0, 3)] },
  skyHunter: { id: 'skyHunter', name: 'SKY HUNTER', rig: 'hunter', tint: 0xffe2d2, hp: 130, armor: 0.4, attacks: [aimed(3, 0, 3), fan(6, 0, 3, 0.6)], enraged: [aimed(3, 0, 3), fan(5, 0, 3, 0.6), summon(7, 0, 'swooperPair'), aimed(9, 0, 3)] },
  bigMule: { id: 'bigMule', name: 'BIG MULE', rig: 'bulwark', tint: 0xffc8a0, hp: 150, armor: 0.4, attacks: [fan(4, 0, 3, 0.6), lunge(6, 0, 70, 8), aimed(8, 0, 3)], enraged: [fan(3, 0, 5, 0.9), lunge(5, 0, 70, 8), aimed(7, 0, 4)] },
  toxicWalker: { id: 'toxicWalker', name: 'TOXIC WALKER', rig: 'strider', tint: 0xb8f0b0, hp: 170, armor: 0.4, attacks: [aimed(3, 0, 3), summon(5, 0, 'crawlerTrickle'), fan(7, 0, 3, 0.6), aimed(9, 0, 3)], enraged: [aimed(3, 0, 4), fan(4, 2, 5, 0.9), summon(6, 0, 'dronePair'), aimed(8, 0, 4)] },
  spineBreaker: { id: 'spineBreaker', name: 'SPINE BREAKER', rig: 'strider', tint: 0xa8c0ff, hp: 190, armor: 0.4, attacks: [fan(3, 0, 5, 0.9), lunge(5, 0, 70, 8), aimed(7, 0, 4), summon(9, 0, 'gunnerSingle')], enraged: [fan(3, 0, 5, 0.9), aimed(4, 2, 4), lunge(6, 0, 80, 9), fan(8, 0, 5, 1.0)] },
  slagKing: { id: 'slagKing', name: 'SLAG KING', rig: 'bulwark', tint: 0xff9080, hp: 220, armor: 0.38, attacks: [aimed(3, 0, 4), summon(4, 2, 'heavySolo'), fan(6, 0, 5, 0.9), lunge(8, 0, 70, 9)], enraged: [fan(3, 0, 5, 0.9), aimed(4, 2, 4), summon(6, 0, 'crawlerRush'), fan(8, 0, 5, 1.0), aimed(9, 2, 3)] },
  prismWalker: { id: 'prismWalker', name: 'PRISM WALKER', rig: 'strider', tint: 0xe0b8ff, hp: 240, armor: 0.38, attacks: [fan(3, 0, 5, 1.0), aimed(5, 0, 4), summon(6, 2, 'swooperFlight'), fan(8, 0, 5, 1.0)], enraged: [fan(3, 0, 5, 1.0), aimed(4, 0, 4), fan(5, 2, 5, 1.0), summon(7, 0, 'swooperFlight'), aimed(9, 0, 4)] },
  thunderMule: { id: 'thunderMule', name: 'THUNDER MULE', rig: 'bulwark', tint: 0xa0e8e0, hp: 260, armor: 0.36, attacks: [fan(3, 0, 5, 1.0), lunge(5, 0, 80, 9), aimed(7, 0, 5), summon(8, 2, 'gunnerPost')], enraged: [fan(3, 0, 5, 1.1), aimed(4, 2, 4), lunge(6, 0, 80, 10), fan(8, 0, 5, 1.1), aimed(9, 2, 4)] },
  cinderGiant: { id: 'cinderGiant', name: 'CINDER GIANT', rig: 'strider', tint: 0xd0d0d0, hp: 290, armor: 0.35, attacks: [aimed(3, 0, 4), fan(4, 2, 5, 1.0), summon(6, 0, 'heavyGuard'), lunge(8, 0, 80, 10), aimed(9, 2, 3)], enraged: [fan(3, 0, 5, 1.1), aimed(4, 0, 5), summon(5, 2, 'crawlerRush'), lunge(7, 0, 80, 10), fan(9, 0, 5, 1.1)] },
  theHammer: { id: 'theHammer', name: 'THE HAMMER', rig: 'strider', tint: 0xff7080, hp: 320, armor: 0.35, attacks: [fan(3, 0, 5, 1.1), aimed(4, 2, 5), summon(6, 0, 'heavyPair'), lunge(8, 0, 80, 10), fan(9, 2, 5, 1.1)], enraged: [fan(2, 2, 5, 1.2), aimed(4, 0, 5), summon(5, 2, 'swooperFlight'), lunge(7, 0, 80, 11), fan(8, 2, 7, 1.3), aimed(9, 2, 4)] },
};

/** Look a boss or mini-boss up by id. */
export function bossDef(id: string): BossDef {
  const d = BOSSES[id] ?? MINIBOSSES[id];
  if (!d) throw new Error(`unknown boss \"${id}\"`);
  return d;
}

const MAX_NAME = 20;

/** Sanity checks, run at start-up: rigs and waves exist, attacks sit on bars 2-9 and the names fit the pixel font. */
export function validateBosses(): void {
  const ids = new Set<string>();
  for (const d of [...Object.values(MINIBOSSES), ...Object.values(BOSSES)]) {
    if (ids.has(d.id)) throw new Error(`duplicate boss id \"${d.id}\"`);
    ids.add(d.id);
    if (!RIGS[d.rig]) throw new Error(`boss \"${d.id}\": unknown rig \"${d.rig}\"`);
    if (d.hp <= 0 || d.armor <= 0 || d.armor > 1) throw new Error(`boss \"${d.id}\": hp must be positive and armor in (0, 1]`);
    if (d.name.length > MAX_NAME) throw new Error(`boss \"${d.id}\": name too long`);
    for (const ch of d.name) if (!FONT_CHARS.includes(ch)) throw new Error(`boss \"${d.id}\": name has a character the pixel font lacks (${ch})`);
    for (const list of [d.attacks, d.enraged ?? []]) {
      for (const a of list) {
        if (a.bar < 2 || a.bar >= BARS_PER_CYCLE - 2 || a.beat < 0 || a.beat >= BEATS_PER_BAR) throw new Error(`boss \"${d.id}\": attack at bar ${a.bar} beat ${a.beat} is outside bars 2-9`);
        if (a.kind === 'summon' && !(a.wave && WAVES[a.wave])) throw new Error(`boss \"${d.id}\": unknown summon wave \"${a.wave}\"`);
        if (a.kind === 'fan' && (!a.n || a.n < 2 || !a.spread)) throw new Error(`boss \"${d.id}\": a fan needs n >= 2 and a spread`);
        if (a.kind === 'aimed' && (!a.n || a.n < 1)) throw new Error(`boss \"${d.id}\": an aimed burst needs n >= 1`);
      }
    }
  }
}
