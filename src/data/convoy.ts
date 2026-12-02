/**
 * The convoy (Phase 7.5). The hexapod is not just a gun: it walks point for the people behind it. Tiny people and, on
 * escort missions, military vehicles trail it, and everything that comes in from the right has to get past the
 * hexapod first. Pure data; the behaviour lives in `entities/Convoy.ts`.
 */
import { FONT_CHARS } from '../config';

export type VehicleKind = 'ambulance' | 'truck' | 'jeep';

export interface VehicleDef {
  /** Sprite sheet key (`public/assets/<key>.png`) and animation key. */
  key: string;
  /** Frame size in px; the sprites face right and their wheels sit on the last row. */
  frame: readonly [w: number, h: number];
  label: string;
}

export const VEHICLES: Record<VehicleKind, VehicleDef> = {
  ambulance: { key: 'convoy_ambulance', frame: [30, 16], label: 'AMBULANCE' },
  truck: { key: 'convoy_truck', frame: [34, 18], label: 'TRUCK' },
  jeep: { key: 'convoy_jeep', frame: [22, 14], label: 'JEEP' },
};

export interface ConvoyDef {
  /** Tiny people on foot (1-10). */
  people: number;
  /** Vehicles, front to back. An escort mission has at least one. */
  vehicles: readonly VehicleKind[];
}

export type CheerKind = 'ambient' | 'kill' | 'mini' | 'boss' | 'barrage' | 'win' | 'scared';

/** Speech bubble lines (capitals, digits and the pixel font's punctuation only, short enough for a small bubble). */
export const CHEERS: Record<CheerKind, readonly string[]> = {
  ambient: ['GO HAMMER!', 'THANK YOU!', 'YOU ROCK!', 'KEEP GOING!', 'WE FEEL SAFE!', 'HOORAY!', 'STAY STRONG!', 'WE LOVE YOU!'],
  kill: ['NICE SHOT!', 'YEAH!', 'GOT EM!', 'WOO!'],
  mini: ['GOOD JOB!', 'WELL DONE!', 'YEAH!!', 'ONE DOWN!'],
  boss: ['YOU DID IT!', 'HAMMER TIME!', 'HERO!', 'THANK YOU!', 'UNBELIEVABLE!'],
  barrage: ['FIRE!', 'GO GO GO!', 'BLAST THEM!', 'LIGHT EM UP!'],
  win: ['WE MADE IT!', 'THANK YOU!', 'HOORAY!', 'SAFE AT LAST!'],
  scared: ['HELP!', 'AAH!', 'STAY CLOSE!', 'WATCH OUT!'],
};

export const MAX_BUBBLE_CHARS = 14;

/** Short description for the level select: "ESCORT 2 AMBULANCE" or "ESCORT 6 PEOPLE". */
export function convoyLabel(def: ConvoyDef): string {
  if (def.vehicles.length === 0) return `ESCORT ${def.people} PEOPLE`;
  const n = new Map<VehicleKind, number>();
  for (const v of def.vehicles) n.set(v, (n.get(v) ?? 0) + 1);
  const parts = [...n].map(([k, c]) => `${c} ${VEHICLES[k].label}`);
  return `ESCORT ${parts.join(' + ')}`;
}

/** Sanity checks, run at start-up. */
export function validateConvoy(def: ConvoyDef, where: string): void {
  if (!Number.isInteger(def.people) || def.people < 1 || def.people > 10) throw new Error(`${where}: convoy people must be 1-10`);
  if (def.vehicles.length > 4) throw new Error(`${where}: convoy has too many vehicles`);
  for (const v of def.vehicles) if (!VEHICLES[v]) throw new Error(`${where}: unknown vehicle "${v}"`);
}

export function validateCheers(): void {
  for (const [kind, lines] of Object.entries(CHEERS)) {
    for (const s of lines) {
      if (s.length > MAX_BUBBLE_CHARS) throw new Error(`cheer "${s}" (${kind}) is too long`);
      for (const ch of s) if (!FONT_CHARS.includes(ch)) throw new Error(`cheer "${s}" (${kind}) has a character the pixel font lacks (${ch})`);
    }
  }
}
