/**
 * Upgrade perks (Phase 8). Clearing a level for the FIRST time earns one pick: three perks are offered (never one that is
 * already maxed out) and the chosen one stays for the whole campaign. Replaying a cleared level earns nothing, so the picks
 * cannot be farmed. Perks are small, flat edges on numbers the player already feels (all the base numbers live in config.ts);
 * `perkEffects()` is the one place that turns the stacks owned into those numbers.
 */
import { BARRAGE_REPAIR, FONT_CHARS, INVULN_TIME, RESCUE_REPAIR, SHIELD_MAX } from '../config';
import { getSave, markDirty } from '../systems/save';

export interface PerkDef {
  id: string;
  /** Capitals, digits and the pixel font's punctuation only. */
  name: string;
  /** What ONE more stack does. */
  blurb: string;
  /** Most stacks a player may own. */
  max: number;
}

export const PERKS: readonly PerkDef[] = [
  { id: 'cells', name: 'SHIELD CELLS', blurb: '+10 SHIELD CAPACITY', max: 3 },
  { id: 'charger', name: 'FAST CHARGER', blurb: 'SHIELD RECHARGES 25% FASTER', max: 3 },
  { id: 'medics', name: 'FIELD MEDICS', blurb: '+4 HULL FIXED AFTER A BARRAGE', max: 3 },
  { id: 'triage', name: 'TRIAGE KIT', blurb: 'RESCUES FIX +3 MORE HULL', max: 3 },
  { id: 'plating', name: 'REACTIVE PLATING', blurb: '8% LESS DAMAGE TAKEN', max: 3 },
  { id: 'slugs', name: 'HEAVY SLUGS', blurb: '+1 DAMAGE ON RAID FIRE ROUNDS', max: 2 },
  { id: 'reflex', name: 'QUICK REFLEXES', blurb: '+0.15 S OF GRACE AFTER A HIT', max: 2 },
  { id: 'coolant', name: 'COOLANT LINES', blurb: 'THE GUN COOLS 25% FASTER', max: 3 },
];

export const perkById = (id: string): PerkDef | undefined => PERKS.find((p) => p.id === id);

/** Stacks of a perk the player owns (never above its max, whatever the save says). */
export function stacks(id: string): number {
  const def = perkById(id);
  return def ? Math.min(def.max, getSave().perks[id] ?? 0) : 0;
}

/** The numbers the game runs on, with every perk applied. */
export interface PerkEffects {
  shieldMax: number;
  /** Multiplier on the shield recharge rate. */
  rechargeMul: number;
  /** Hull points repaired when a barrage ends / when a survivor is rescued. */
  barrageRepair: number;
  rescueRepair: number;
  /** Multiplier on the damage the hexapod takes. */
  dmgTakenMul: number;
  /** Added to the damage of raid fire (heavy) rounds. */
  heavyBonus: number;
  /** Seconds of invulnerability after a hit. */
  invuln: number;
  /** Multiplier on how fast the light cannon cools (Phase 9). */
  coolMul: number;
}

export function perkEffects(): PerkEffects {
  return {
    shieldMax: SHIELD_MAX + 10 * stacks('cells'),
    rechargeMul: 1 + 0.25 * stacks('charger'),
    barrageRepair: BARRAGE_REPAIR + 4 * stacks('medics'),
    rescueRepair: RESCUE_REPAIR + 3 * stacks('triage'),
    dmgTakenMul: Math.pow(0.92, stacks('plating')),
    heavyBonus: stacks('slugs'),
    invuln: INVULN_TIME + 0.15 * stacks('reflex'),
    coolMul: 1 + 0.25 * stacks('coolant'),
  };
}

/** True when any perk is at its maximum. */
export const anyMaxed = (): boolean => PERKS.some((p) => stacks(p.id) >= p.max);

/** Small deterministic generator, so the three offers for a level are the same every time the card is reopened. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Up to three perks that still have room, picked by the seed (empty when everything is maxed). */
export function rollOptions(seed: number): string[] {
  const pool = PERKS.filter((p) => stacks(p.id) < p.max).map((p) => p.id);
  const rnd = mulberry32(seed * 2654435761 + 12345);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

/** Give the player one stack of a perk and spend the pending pick. Returns false if the perk is unknown or already maxed. */
export function takePerk(id: string): boolean {
  const def = perkById(id);
  const s = getSave();
  if (!def || stacks(id) >= def.max) return false;
  s.perks[id] = stacks(id) + 1;
  s.stats.picks++;
  s.pending = null;
  markDirty();
  return true;
}

export function validatePerks(): void {
  const ids = new Set<string>();
  for (const p of PERKS) {
    if (ids.has(p.id)) throw new Error(`duplicate perk id "${p.id}"`);
    ids.add(p.id);
    if (!Number.isInteger(p.max) || p.max < 1) throw new Error(`perk "${p.id}": max must be a whole number >= 1`);
    for (const s of [p.name, p.blurb]) for (const ch of s) if (!FONT_CHARS.includes(ch)) throw new Error(`perk "${p.id}": "${s}" has a character the pixel font lacks (${ch})`);
    if (p.name.length > 18 || p.blurb.length > 34) throw new Error(`perk "${p.id}": text too long for its card`);
  }
}
