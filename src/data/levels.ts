/**
 * Levels (Phase 6). A level is a short, finite run built from the lessons in `curriculum.ts`:
 *
 *   intro card -> waves (lessons) -> MINI-BOSS gate -> waves -> BOSS gate -> the finishing barrage -> results
 *
 * Everything is data. A level lists which lessons it plays (one cycle = 20 s each), where its gates sit, how hard
 * it hits (`dmgMul` on hull damage, `hpMul` on enemy hp), and a tint palette for its backdrop. The difficulty arc:
 *
 *   1-2   tutorial   the curriculum's introductions and practice, full of tips
 *   3-5   pressure   everything met so far, mixed; the first full mixes
 *   6-8   escalation mastery mixes, longer levels, tougher gates
 *   9-10  finale     the long walk and the last stand
 *
 * A gate is a mini-boss or boss (`boss`, see `bosses.ts`) plus an escort wave script on its cycle. `track` names the beat map the level plays on;
 * there is one track today, so a second track only needs its own beat map and audio file.
 */
import { BARS_PER_CYCLE, FONT_CHARS, TERRAIN_MAX_DIP, TERRAIN_MAX_RISE } from '../config';
import { validateTerrain, type TerrainProfile } from '../systems/terrain';
import { validateWorld, type WorldProfile } from '../systems/worldPlan';
import { beatMapById } from './beatmap';
import { bossDef } from './bosses';
import { validateConvoy, type ConvoyDef } from './convoy';
import { lessonById, type Lesson } from './curriculum';
import { WAVES, type ScriptEntry } from './waves';

export type GateKind = 'miniboss' | 'boss';

export interface Gate {
  /** Cycle of the level (0-based) the gate takes over. The boss gate is always the level's last cycle. */
  cycle: number;
  kind: GateKind;
  title: string;
  /** Mini-boss / boss definition id from `bosses.ts`; the script is the escort that comes with it. */
  boss: string;
  /** Palette swap of the boss (omit for the definition's own tint). */
  tint?: number;
  script: readonly ScriptEntry[];
}

/** Multiplicative tints for the backdrop layers (0xffffff = untouched). */
export interface Palette {
  sky: number;
  far: number;
  mid: number;
  ground: number;
}

export interface LevelPart {
  /** Lesson id from `curriculum.ts`. */
  lesson: string;
  /** How many 20 s cycles it runs. */
  cycles: number;
}

export interface LevelDef {
  id: string;
  /** Capitals, digits and the pixel font's punctuation only. */
  name: string;
  blurb: string;
  /**
   * The people the hexapod is escorting (Phase 7.5): they trail behind it and cheer it on. A level with vehicles is an
   * escort mission (ambulances, trucks, jeeps), and the level select says so.
   */
  convoy: ConvoyDef;
  /** Id of the beat map this level plays on. */
  track: string;
  palette: Palette;
  parts: readonly LevelPart[];
  gates: readonly Gate[];
  /** Multiplier on all hull damage, on top of the lesson's own scale. */
  dmgMul: number;
  /** Multiplier on enemy hp. */
  hpMul: number;
  /** The shape of the ground (Phase 7.6): flat and friendly at first, ever more broken and angular. */
  terrain: TerrainProfile;
  /** The set pieces standing on it: ruined buildings, destructible props, rubble and the rescue pockets. */
  world: WorldProfile;
}

const at = (bar: number, wave: string): ScriptEntry => ({ bar, wave });
const P = (lesson: string, cycles = 1): LevelPart => ({ lesson, cycles });
const pal = (sky: number, far: number, mid: number, ground: number): Palette => ({ sky, far, mid, ground });
const mini = (cycle: number, title: string, script: readonly ScriptEntry[], boss: string, tint?: number): Gate => ({ cycle, kind: 'miniboss', title, script, boss, tint });
const boss = (cycle: number, title: string, script: readonly ScriptEntry[], id: string): Gate => ({ cycle, kind: 'boss', title, script, boss: id });

// Gate scripts by tier. Waves start on bars 2-9 of the cycle; the firing line (bar 8) is what the next barrage mows down.
const MINI_1 = [at(2, 'crawlerRush'), at(5, 'dronePair'), at(8, 'firingLineSmall')];
const BOSS_1 = [at(2, 'heavySolo'), at(4, 'crawlerPair'), at(6, 'dronePair'), at(8, 'firingLine')];
const MINI_2 = [at(2, 'gunnerPost'), at(4, 'swooperFlight'), at(6, 'crawlerTrickle'), at(8, 'firingLine')];
const BOSS_2 = [at(2, 'heavyGuard'), at(4, 'gunnerPost'), at(6, 'swooperFlight'), at(7, 'crawlerRush'), at(8, 'firingLine')];
const MINI_3 = [at(2, 'heavyGuard'), at(4, 'dronePair'), at(5, 'gunnerPost'), at(6, 'swooperFlight'), at(8, 'firingLine')];
const BOSS_3 = [at(2, 'heavyPair'), at(3, 'gunnerPost'), at(5, 'swooperFlight'), at(6, 'crawlerRush'), at(7, 'heavyGuard'), at(8, 'firingLine'), at(9, 'gunnerPost')];

// Tracks (Phase 9.6): the same cycle in five styles, so the music keeps changing without touching the scripts. HEXAPOD HAMMER opens and closes the game.
//   levels 1, 2   HEXAPOD HAMMER (144 BPM dubstep, the signature track: tutorial and first pressure)
//   level  3      SCRAPYARD TRAP (140 BPM trap: 808 slides and hi-hat rolls, the same pace as the tutorial tempo)
//   levels 4, 6   IRON DIRGE     (132 BPM industrial doom: the slowest, heaviest beat, a long one to read the escalation)
//   levels 5, 7   NEON SIEGE     (140 BPM electronica: four on the floor, pumping chords and arps)
//   levels 8, 9   STEEL RAIN     (160 BPM drum and bass: the escalation at speed, the only track faster than the original)
//   level  10     HEXAPOD HAMMER (the finale comes home)
const HAMMER = 'hexapod_hammer';
const DIRGE = 'iron_dirge';
const SIEGE = 'neon_siege';
const TRAP = 'scrapyard_trap';
const RAIN = 'steel_rain';

// ---- Maps (Phase 7.6). Terrain and set pieces escalate level by level:
//   1-2   a flat road with gentle ramps, a few crates and barrels, one survivor at a time under a light slab
//   3-4   steps and rubble mounds, burnt-out wrecks, the first buildings that come down on their own
//   5-7   real hills and ledges, pylons, pockets with two or three survivors, more toppling towers
//   8-10  steep angular ridges, tiered ledges and a ruined skyline that keeps collapsing around the hexapod
const ter = (seed: number, o: Partial<TerrainProfile>): TerrainProfile => ({ seed, rise: 8, dip: 0, slope: 0.12, seg: [44, 110], flat: 0.4, step: 0, stepMax: 8, mound: 0, lead: 260, ...o });
const wld = (o: Partial<WorldProfile>): WorldProfile => ({ ruinGap: 500, propGap: 360, rubbleGap: 240, pocketGap: 800, folk: [1, 2], slabHp: 6, topple: 0, props: ['crate', 'barrel'], ...o });

const MAPS: Record<string, { terrain: TerrainProfile; world: WorldProfile }> = {
  'first-steps': { terrain: ter(101, { rise: 8, dip: 0, slope: 0.12, flat: 0.55, mound: 0.08, lead: 420 }), world: wld({ ruinGap: 520, propGap: 380, rubbleGap: 260, pocketGap: 900, folk: [1, 1], slabHp: 5 }) },
  'new-threats': { terrain: ter(202, { rise: 14, dip: 4, slope: 0.17, flat: 0.5, mound: 0.1 }), world: wld({ ruinGap: 480, propGap: 340, rubbleGap: 240, pocketGap: 820, folk: [1, 2], slabHp: 6 }) },
  'iron-quarry': { terrain: ter(303, { rise: 20, dip: 6, slope: 0.22, flat: 0.42, step: 0.06, stepMax: 8, mound: 0.1 }), world: wld({ ruinGap: 440, propGap: 320, rubbleGap: 220, pocketGap: 780, folk: [1, 2], slabHp: 7, topple: 0.1, props: ['crate', 'barrel', 'wreck'] }) },
  'acid-flats': { terrain: ter(404, { rise: 12, dip: 14, slope: 0.2, flat: 0.45, step: 0.05, mound: 0.18 }), world: wld({ ruinGap: 420, propGap: 300, rubbleGap: 200, pocketGap: 760, folk: [1, 3], slabHp: 8, topple: 0.2, props: ['barrel', 'wreck', 'crate'] }) },
  'relay-spine': { terrain: ter(505, { rise: 28, dip: 8, slope: 0.28, flat: 0.36, step: 0.1, stepMax: 9, mound: 0.1 }), world: wld({ ruinGap: 400, propGap: 300, rubbleGap: 200, pocketGap: 740, folk: [2, 3], slabHp: 8, topple: 0.3, props: ['pylon', 'crate', 'barrel'] }) },
  'black-forge': { terrain: ter(606, { rise: 32, dip: 10, slope: 0.32, flat: 0.32, step: 0.14, stepMax: 10, mound: 0.12 }), world: wld({ ruinGap: 380, propGap: 280, rubbleGap: 190, pocketGap: 720, folk: [2, 3], slabHp: 9, topple: 0.35, props: ['barrel', 'wreck', 'pylon', 'crate'] }) },
  'glass-canyon': { terrain: ter(707, { rise: 30, dip: 16, slope: 0.34, flat: 0.3, step: 0.16, stepMax: 11, mound: 0.1 }), world: wld({ ruinGap: 360, propGap: 280, rubbleGap: 190, pocketGap: 700, folk: [2, 3], slabHp: 10, topple: 0.4, props: ['pylon', 'wreck', 'barrel'] }) },
  'storm-line': { terrain: ter(808, { rise: 38, dip: 12, slope: 0.38, flat: 0.28, step: 0.18, stepMax: 12, mound: 0.12 }), world: wld({ ruinGap: 340, propGap: 270, rubbleGap: 180, pocketGap: 680, folk: [2, 4], slabHp: 10, topple: 0.5, props: ['pylon', 'barrel', 'wreck', 'crate'] }) },
  'long-walk': { terrain: ter(909, { rise: 42, dip: 14, slope: 0.42, flat: 0.25, step: 0.2, stepMax: 12, mound: 0.12 }), world: wld({ ruinGap: 320, propGap: 260, rubbleGap: 170, pocketGap: 660, folk: [3, 4], slabHp: 11, topple: 0.55, props: ['pylon', 'wreck', 'barrel', 'crate'] }) },
  hammerfall: { terrain: ter(1010, { rise: 46, dip: 16, slope: 0.5, flat: 0.22, step: 0.22, stepMax: 14, mound: 0.14 }), world: wld({ ruinGap: 300, propGap: 240, rubbleGap: 160, pocketGap: 640, folk: [3, 4], slabHp: 12, topple: 0.65, props: ['pylon', 'wreck', 'barrel', 'crate'] }) },
};

export const LEVELS: readonly LevelDef[] = [
  {
    ...MAPS['first-steps'],
    id: 'first-steps', name: 'FIRST STEPS', blurb: 'LEARN TO AIM AND HOLD ON FOR THE BARRAGE',
    convoy: { people: 5, vehicles: [] },
    track: HAMMER, palette: pal(0xffffff, 0xffffff, 0xffffff, 0xffffff),
    parts: [P('crawlers-intro'), P('drones-intro'), P('crawlers-drones-practice', 3)],
    gates: [mini(3, 'CRAWLER PACK', MINI_1, 'packLeader'), boss(4, 'IRON STRIDER', BOSS_1, 'ironStrider')],
    dmgMul: 1, hpMul: 1,
  },
  {
    ...MAPS['new-threats'],
    id: 'new-threats', name: 'NEW THREATS', blurb: 'GUNNERS SHOOT BACK AND SWOOPERS DIVE',
    convoy: { people: 6, vehicles: ['ambulance'] },
    track: HAMMER, palette: pal(0xffe2d2, 0xffe0d0, 0xffe8d8, 0xffffff),
    parts: [P('gunners-intro'), P('swoopers-intro'), P('mixed-practice', 3)],
    gates: [mini(3, 'GUNNER NEST', MINI_2, 'nestWarden'), boss(4, 'SKY HUNTER', BOSS_2, 'skyHunter')],
    dmgMul: 1, hpMul: 1,
  },
  {
    ...MAPS['iron-quarry'],
    id: 'iron-quarry', name: 'IRON QUARRY', blurb: 'HEAVY ARMOR ROLLS IN. KEEP FIRING.',
    convoy: { people: 6, vehicles: ['truck'] },
    track: TRAP, palette: pal(0xffc8a0, 0xffc8a0, 0xffd8b0, 0xffd8c0),
    parts: [P('heavy-intro'), P('mixed-practice', 2), P('all-practice', 3)],
    gates: [mini(3, 'QUARRY CRUSHER', MINI_2, 'crusher'), boss(5, 'BIG MULE', BOSS_2, 'bigMule')],
    dmgMul: 1, hpMul: 1,
  },
  {
    ...MAPS['acid-flats'],
    id: 'acid-flats', name: 'ACID FLATS', blurb: 'EVERY ENEMY TYPE AT ONCE',
    convoy: { people: 6, vehicles: ['ambulance', 'jeep'] },
    track: DIRGE, palette: pal(0xc8ffc0, 0xb8f0b0, 0xd0ffc8, 0xd8ffd0),
    parts: [P('all-practice', 3), P('mastery-1', 3)],
    gates: [mini(3, 'ACID SPITTER', MINI_2, 'spitter'), boss(5, 'TOXIC WALKER', BOSS_2, 'toxicWalker')],
    dmgMul: 1.05, hpMul: 1,
  },
  {
    ...MAPS['relay-spine'],
    id: 'relay-spine', name: 'RELAY SPINE', blurb: 'THE FIRST FULL MASTERY MIXES',
    convoy: { people: 7, vehicles: [] },
    track: SIEGE, palette: pal(0xb8d0ff, 0xa8c0ff, 0xc0d8ff, 0xd0e0ff),
    parts: [P('all-practice', 2), P('mastery-1', 4)],
    gates: [mini(3, 'RELAY GUARD', MINI_3, 'relayGuard'), boss(5, 'SPINE BREAKER', BOSS_2, 'spineBreaker')],
    dmgMul: 1.05, hpMul: 1.1,
  },
  {
    ...MAPS['black-forge'],
    id: 'black-forge', name: 'BLACK FORGE', blurb: 'LONGER PATROLS AND TOUGHER GATES',
    convoy: { people: 7, vehicles: ['ambulance', 'truck'] },
    track: DIRGE, palette: pal(0xff9080, 0xff8070, 0xffa090, 0xffc0b0),
    parts: [P('mastery-1', 5), P('mastery-2', 2)],
    gates: [mini(3, 'FORGE TITAN', MINI_3, 'stormCaller', 0xffa090), boss(6, 'SLAG KING', BOSS_3, 'slagKing')],
    dmgMul: 1.1, hpMul: 1.1,
  },
  {
    ...MAPS['glass-canyon'],
    id: 'glass-canyon', name: 'GLASS CANYON', blurb: 'NO CHEAP SHOTS LEFT',
    convoy: { people: 7, vehicles: ['jeep', 'ambulance'] },
    track: SIEGE, palette: pal(0xe0b8ff, 0xd0a8ff, 0xe0c0ff, 0xe8d0ff),
    parts: [P('mastery-1', 3), P('mastery-2', 4)],
    gates: [mini(3, 'SHARD LORD', MINI_3, 'crusher', 0xe0b8ff), boss(6, 'PRISM WALKER', BOSS_3, 'prismWalker')],
    dmgMul: 1.1, hpMul: 1.15,
  },
  {
    ...MAPS['storm-line'],
    id: 'storm-line', name: 'STORM LINE', blurb: 'THE BARRAGE IS YOUR ONLY BREATHER',
    convoy: { people: 8, vehicles: [] },
    track: RAIN, palette: pal(0xa0e8e0, 0x90d8d0, 0xb0f0e8, 0xc0f0ea),
    parts: [P('mastery-2', 7)],
    gates: [mini(3, 'STORM CALLER', MINI_3, 'spitter', 0xa0e8e0), boss(6, 'THUNDER MULE', BOSS_3, 'thunderMule')],
    dmgMul: 1.15, hpMul: 1.2,
  },
  {
    ...MAPS['long-walk'],
    id: 'long-walk', name: 'THE LONG WALK', blurb: 'EIGHT CYCLES. NO MISTAKES.',
    convoy: { people: 8, vehicles: ['ambulance', 'ambulance', 'truck'] },
    track: RAIN, palette: pal(0xc8c8c8, 0xb8b8b8, 0xd0d0d0, 0xd8d8d8),
    parts: [P('mastery-2', 8)],
    gates: [mini(3, 'ASH WARDEN', MINI_3, 'relayGuard', 0xd8d8d8), boss(7, 'CINDER GIANT', BOSS_3, 'cinderGiant')],
    dmgMul: 1.15, hpMul: 1.25,
  },
  {
    ...MAPS['hammerfall'],
    id: 'hammerfall', name: 'HAMMERFALL', blurb: 'THE LAST STAND',
    convoy: { people: 10, vehicles: ['ambulance', 'truck', 'jeep', 'ambulance'] },
    track: HAMMER, palette: pal(0xff7080, 0xff6070, 0xff8090, 0xffa0a8),
    parts: [P('mastery-2', 8)],
    gates: [mini(3, 'DOOM WALKER', MINI_3, 'stormCaller', 0xff7080), boss(7, 'THE HAMMER', BOSS_3, 'theHammer')],
    dmgMul: 1.2, hpMul: 1.3,
  },
];

export interface Level {
  def: LevelDef;
  index: number;
  /** Cycles to survive; the barrage that opens cycle `cycles` finishes the level. */
  cycles: number;
  /** The lesson (with this level's damage scale applied) running during a cycle of the level. */
  lessonAt(cycle: number): Lesson;
  gateAt(cycle: number): Gate | undefined;
}

export function levelCycles(def: LevelDef): number {
  return def.parts.reduce((n, p) => n + p.cycles, 0);
}

/** Resolve a level into per-cycle lessons: parts first, then the gates take over their cycles. */
export function buildLevel(index: number): Level {
  const def = LEVELS[Math.min(Math.max(0, index), LEVELS.length - 1)];
  const cycles = levelCycles(def);
  const per: Lesson[] = [];
  for (const part of def.parts) {
    const base = lessonById(part.lesson);
    for (let i = 0; i < part.cycles; i++) per.push({ ...base, dmgScale: base.dmgScale * def.dmgMul });
  }
  for (const g of def.gates) {
    const label = g.kind === 'boss' ? 'BOSS' : 'MINI-BOSS';
    // A gate hits no harder than the lesson it replaces, so the difficulty curve stays smooth.
    per[g.cycle] = { id: `${def.id}-${g.kind}`, stage: 'gate', title: `${label} ${g.title}`, fromCycle: g.cycle, toCycle: g.cycle, dmgScale: per[g.cycle].dmgScale, script: g.script, tips: [{ bar: 2, bars: 3, text: `${label}: ${g.title}` }, ...(LEVELS.indexOf(def) < 2 ? [{ bar: 5, bars: 3, text: 'ARMORED! LATCH AND BARRAGE OPEN IT UP' }] : [])] };
  }
  return {
    def,
    index: LEVELS.indexOf(def),
    cycles,
    lessonAt: (cycle) => per[Math.min(Math.max(0, cycle), per.length - 1)],
    gateAt: (cycle) => def.gates.find((g) => g.cycle === cycle),
  };
}

const MAX_NAME = 20;
const MAX_BLURB = 56;

/** Sanity checks, run at start-up: every part and gate references real things and the text fits the pixel font. */
export function validateLevels(): void {
  const ids = new Set<string>();
  const text = (what: string, s: string, max: number): void => {
    if (s.length > max) throw new Error(`${what} is too long (${s.length} > ${max}): ${s}`);
    for (const ch of s) if (!FONT_CHARS.includes(ch)) throw new Error(`${what} has a character the pixel font lacks (${ch}): ${s}`);
  };
  for (const def of LEVELS) {
    if (ids.has(def.id)) throw new Error(`duplicate level id "${def.id}"`);
    ids.add(def.id);
    if (!beatMapById(def.track)) throw new Error(`level "${def.id}": unknown track "${def.track}"`);
    text(`level "${def.id}" name`, def.name, MAX_NAME);
    text(`level "${def.id}" blurb`, def.blurb, MAX_BLURB);
    validateConvoy(def.convoy, `level "${def.id}"`);
    if (def.dmgMul <= 0 || def.hpMul <= 0) throw new Error(`level "${def.id}": dmgMul and hpMul must be positive`);
    validateTerrain(def.terrain, `level "${def.id}"`, TERRAIN_MAX_RISE, TERRAIN_MAX_DIP);
    validateWorld(def.world, `level "${def.id}"`);
    if (def.parts.length === 0 || def.parts.some((p) => !Number.isInteger(p.cycles) || p.cycles < 1)) throw new Error(`level "${def.id}": parts need whole cycles >= 1`);
    for (const p of def.parts) lessonById(p.lesson);
    const cycles = levelCycles(def);
    const bosses = def.gates.filter((g) => g.kind === 'boss');
    const minis = def.gates.filter((g) => g.kind === 'miniboss');
    if (bosses.length !== 1 || bosses[0].cycle !== cycles - 1) throw new Error(`level "${def.id}": needs exactly one boss gate, on its last cycle (${cycles - 1})`);
    if (minis.length < 1 || minis.some((g) => g.cycle < 1 || g.cycle >= cycles - 1)) throw new Error(`level "${def.id}": mini-boss gates must sit between the first cycle and the boss`);
    const used = new Set<number>();
    for (const g of def.gates) {
      if (used.has(g.cycle)) throw new Error(`level "${def.id}": two gates on cycle ${g.cycle}`);
      used.add(g.cycle);
      bossDef(g.boss);
      text(`level "${def.id}" gate title`, `MINI-BOSS: ${g.title}`, 40);
      for (const s of g.script) {
        if (!WAVES[s.wave]) throw new Error(`level "${def.id}" gate "${g.title}" references unknown wave "${s.wave}"`);
        if (s.bar < 0 || s.bar >= BARS_PER_CYCLE) throw new Error(`level "${def.id}" gate "${g.title}": bar ${s.bar} is outside the cycle`);
      }
    }
  }
}
