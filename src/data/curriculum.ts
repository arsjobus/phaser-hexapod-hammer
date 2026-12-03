/**
 * Curriculum (Phase 5): the run teaches itself. Every enemy type is met in three steps:
 *
 *   INTRO     the new enemy on its own (plus things already learned), a one-line tip, and damage scaled down
 *   PRACTICE  the new enemy mixed with what the player already knows, damage scaled down a little
 *   MASTERY   the full mixes at full damage - this is the game, and it loops forever
 *
 * A lesson lasts one or more 20 s cycles of the run (cycle 0 is the opening advance). Everything is data:
 * each lesson owns its wave script (which wave starts on which bar of the cycle), its tips and its damage
 * scale. The roster, waves and bars are checked at start-up by `validateCurriculum`.
 *
 * Cycle layout (12 bars): bars 0-1 BARRAGE | bars 2-9 ADVANCE (bar 9 = latch warning) | bars 10-11 LATCH.
 * Waves start in bars 2-9; the firing line (bar 8) is what the next barrage mows down.
 */
import { BARS_PER_CYCLE, FONT_CHARS } from '../config';
import { WAVES, type ScriptEntry } from './waves';

export type Stage = 'intro' | 'practice' | 'mastery' | 'gate';

export interface Tip {
  /** Bar of the cycle (0-11) on which the tip appears. */
  bar: number;
  /** How many bars it stays (default 2). */
  bars?: number;
  /** Text for the 3x5 pixel font: capitals, digits and . : ! / - % + only. */
  text: string;
}

export interface Lesson {
  id: string;
  stage: Stage;
  /** Short name for the HUD badge. */
  title: string;
  /** First cycle of the run this lesson covers, and the last (omit for "until the end of the run"). */
  fromCycle: number;
  toCycle?: number;
  /** Multiplier on all damage the hull takes (never less than 1 point per hit). */
  dmgScale: number;
  script: readonly ScriptEntry[];
  tips: readonly Tip[];
}

const at = (bar: number, wave: string): ScriptEntry => ({ bar, wave });

export const LESSONS: readonly Lesson[] = [
  {
    id: 'crawlers-intro',
    stage: 'intro',
    title: 'CRAWLERS',
    fromCycle: 0,
    toCycle: 0,
    dmgScale: 0.5,
    script: [at(3, 'crawlerSingle'), at(5, 'crawlerSingle'), at(6, 'crawlerPair'), at(8, 'firingLineTiny')],
    tips: [
      { bar: 2, text: 'AIM WITH MOUSE OR UP AND DOWN. SHOOT THE CRAWLERS' },
      { bar: 5, text: 'A BRAKES AND D PUSHES. WATCH THE PACE BAR' },
      { bar: 7, bars: 1, text: 'CYAN SHIELD TAKES HITS THEN RECHARGES' },
      { bar: 8, text: 'THESE LINE UP FOR THE BARRAGE' },
      { bar: 10, text: 'LEGS LATCH ON THE BEAT. HOLD ON.' },
    ],
  },
  {
    id: 'drones-intro',
    stage: 'intro',
    title: 'DRONES',
    fromCycle: 1,
    toCycle: 1,
    dmgScale: 0.5,
    script: [at(3, 'droneSingle'), at(5, 'crawlerSingle'), at(6, 'droneSingle'), at(8, 'firingLineSmall')],
    tips: [
      { bar: 0, text: 'BARRAGE! THE HEAVY GUN CLEARS THE FIELD' },
      { bar: 2, text: 'NEW: DRONES FLY. AIM UP!' },
      { bar: 6, text: 'ENEMIES BLINK BEFORE THEY ATTACK' },
    ],
  },
  {
    id: 'crawlers-drones-practice',
    stage: 'practice',
    title: 'CRAWLERS + DRONES',
    fromCycle: 2,
    toCycle: 2,
    dmgScale: 0.75,
    script: [at(3, 'crawlerTrickle'), at(4, 'dronePair'), at(6, 'crawlerPair'), at(7, 'droneSingle'), at(8, 'firingLineSmall')],
    tips: [{ bar: 2, text: 'PRACTICE: CRAWLERS AND DRONES TOGETHER' }],
  },
  {
    id: 'gunners-intro',
    stage: 'intro',
    title: 'GUNNERS',
    fromCycle: 3,
    toCycle: 3,
    dmgScale: 0.5,
    script: [at(3, 'gunnerSingle'), at(5, 'crawlerPair'), at(8, 'firingLineSmall')],
    tips: [
      { bar: 2, text: 'NEW: GUNNERS. SHOOT THEIR BOLTS DOWN!' },
      { bar: 5, text: 'GUNNERS STAY PUT. THE BARRAGE REACHES THEM' },
    ],
  },
  {
    id: 'swoopers-intro',
    stage: 'intro',
    title: 'SWOOPERS',
    fromCycle: 4,
    toCycle: 4,
    dmgScale: 0.5,
    script: [at(3, 'swooperPair'), at(6, 'crawlerTrickle'), at(8, 'firingLineSmall')],
    tips: [
      { bar: 2, text: 'NEW: SWOOPERS DIVE ON THE BAR LINE' },
      { bar: 4, text: 'THEY BLINK FIRST. SHOOT THEM DOWN.' },
    ],
  },
  {
    id: 'mixed-practice',
    stage: 'practice',
    title: 'MIXED PATROL',
    fromCycle: 5,
    toCycle: 6,
    dmgScale: 0.75,
    script: [at(3, 'crawlerTrickle'), at(4, 'gunnerSingle'), at(5, 'dronePair'), at(6, 'swooperPair'), at(8, 'firingLineSmall')],
    tips: [{ bar: 2, text: 'PRACTICE: EVERYTHING YOU HAVE MET SO FAR' }],
  },
  {
    id: 'heavy-intro',
    stage: 'intro',
    title: 'HEAVY',
    fromCycle: 7,
    toCycle: 7,
    dmgScale: 0.5,
    script: [at(3, 'heavySolo'), at(7, 'crawlerPair'), at(8, 'firingLineSmall')],
    tips: [
      { bar: 2, text: 'NEW: HEAVY ARMOR. TOUGH AND SLOW.' },
      { bar: 5, text: 'KEEP FIRING. THE BARRAGE FINISHES IT.' },
    ],
  },
  {
    id: 'all-practice',
    stage: 'practice',
    title: 'FULL PATROL',
    fromCycle: 8,
    toCycle: 9,
    dmgScale: 0.75,
    script: [at(3, 'crawlerTrickle'), at(4, 'gunnerSingle'), at(5, 'dronePair'), at(6, 'swooperPair'), at(7, 'heavyGuard'), at(8, 'firingLine')],
    tips: [{ bar: 2, text: 'PRACTICE: ALL ENEMY TYPES' }],
  },
  {
    id: 'mastery-1',
    stage: 'mastery',
    title: 'MASTERY',
    fromCycle: 10,
    toCycle: 13,
    dmgScale: 1,
    script: [at(2, 'crawlerTrickle'), at(3, 'dronePair'), at(4, 'gunnerPost'), at(5, 'crawlerTrickle'), at(6, 'swooperFlight'), at(7, 'heavyGuard'), at(8, 'firingLine')],
    tips: [{ bar: 2, text: 'MASTERY: FULL DAMAGE. SURVIVE.' }],
  },
  {
    id: 'mastery-2',
    stage: 'mastery',
    title: 'MASTERY II',
    fromCycle: 14,
    dmgScale: 1,
    script: [
      at(2, 'crawlerTrickle'),
      at(3, 'dronePair'),
      at(4, 'gunnerPost'),
      at(5, 'crawlerTrickle'),
      at(6, 'swooperFlight'),
      at(6, 'crawlerRush'),
      at(7, 'heavyGuard'),
      at(7, 'dronePair'),
      at(8, 'firingLine'),
      at(9, 'gunnerPost'),
    ],
    tips: [],
  },
];

const LAST = LESSONS[LESSONS.length - 1];

/** Look a lesson up by id (levels, Phase 6, are built from these lessons). */
export function lessonById(id: string): Lesson {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) throw new Error(`unknown lesson \"${id}\"`);
  return l;
}

/** The lesson that is running during a cycle of the run. */
export function lessonFor(cycle: number): Lesson {
  for (const l of LESSONS) if (cycle >= l.fromCycle && (l.toCycle === undefined || cycle <= l.toCycle)) return l;
  return LAST;
}

/** HUD colour of a stage's badge. */
export const STAGE_TINT: Record<Stage, number> = { intro: 0x5ad66f, practice: 0xffd25a, mastery: 0xff3846, gate: 0xff9628 };

/** Longest tip that fits the screen at the 4 px font (320 px wide, with a margin). */
const MAX_TIP_CHARS = 72;

/** Sanity checks, run at start-up: lessons tile the run, waves exist, tips fit and use only font characters. */
export function validateCurriculum(): void {
  let next = 0;
  LESSONS.forEach((l, i) => {
    const last = i === LESSONS.length - 1;
    if (l.fromCycle !== next) throw new Error(`lesson "${l.id}" must start at cycle ${next} (lessons must be contiguous)`);
    if (last !== (l.toCycle === undefined)) throw new Error(`lesson "${l.id}": only the last lesson may be open-ended`);
    if (l.toCycle !== undefined) next = l.toCycle + 1;
    if (l.dmgScale <= 0) throw new Error(`lesson "${l.id}": dmgScale must be positive`);
    for (const s of l.script) {
      if (!WAVES[s.wave]) throw new Error(`lesson "${l.id}" references unknown wave "${s.wave}"`);
      if (s.bar < 0 || s.bar >= BARS_PER_CYCLE) throw new Error(`lesson "${l.id}": bar ${s.bar} is outside the cycle`);
    }
    for (const t of l.tips) {
      if (t.bar < 0 || t.bar >= BARS_PER_CYCLE) throw new Error(`lesson "${l.id}": tip bar ${t.bar} is outside the cycle`);
      if (t.text.length > MAX_TIP_CHARS) throw new Error(`lesson "${l.id}": tip is too long (${t.text.length} chars): ${t.text}`);
      for (const ch of t.text) if (!FONT_CHARS.includes(ch)) throw new Error(`lesson "${l.id}": tip has a character the pixel font lacks (${ch}): ${t.text}`);
    }
    for (const ch of l.title) if (!FONT_CHARS.includes(ch)) throw new Error(`lesson "${l.id}": title has a character the pixel font lacks (${ch})`);
  });
}
