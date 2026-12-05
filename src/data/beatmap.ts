/**
 * Beat map (Phase 5): the one place that says what the track does and when.
 * The JSON in `beatmaps/` is parsed and validated once at start-up, so a typo in the map fails loudly
 * instead of silently drifting the gameplay off the music. Everything is in beats, never seconds.
 *
 * Alternate tracks: every file in `beatmaps/` is one track. Tracks may differ in tempo, length, key and arrangement, but they must
 * share the cycle shape (same beats per bar and the same cycle length), because the waves, lessons and boss scripts are written
 * in bars. `BEATMAP` is the map of the track that is playing: a level calls `selectTrack` (config.ts) before it builds its clocks.
 */
import type { Mode } from '../types';
import rawDirge from './beatmaps/iron_dirge.json';
import rawHammer from './beatmaps/hexapod_hammer.json';
import rawSiege from './beatmaps/neon_siege.json';
import rawTrap from './beatmaps/scrapyard_trap.json';
import rawRain from './beatmaps/steel_rain.json';

export interface Section {
  name: string;
  mode: Mode;
  /** Beat range inside the repeating cycle: [fromBeat, toBeat). */
  fromBeat: number;
  toBeat: number;
  /** Name of the fire pattern played at the start of this section (barrage only). */
  pattern?: string;
  /** Beats of the bar (0 = downbeat) that pulse hard in the beat-reactive visuals. */
  accents: readonly number[];
}

export interface BeatMap {
  id: string;
  /** Display name (capitals and the pixel font's punctuation). */
  title: string;
  bpm: number;
  beatsPerBar: number;
  /** Length of one pass of the track. */
  lengthBeats: number;
  /** Beat at which a run starts (skips the opening barrage so a run opens with an advance). */
  startBeat: number;
  /** Length of the repeating cycle: barrage -> advance -> latch. */
  cycleBeats: number;
  /** How many beats before the latch the warning ramp starts. */
  telegraphBeats: number;
  sections: readonly Section[];
  /** Fire patterns: beat offsets from the start of their section, ascending. */
  patterns: Readonly<Record<string, readonly number[]>>;
}

const MODES: readonly Mode[] = ['move', 'barrage', 'latch'];

function fail(msg: string): never {
  throw new Error(`beat map: ${msg}`);
}

function rec(v: unknown, what: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(`${what} must be an object`);
  return v as Record<string, unknown>;
}

function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${what} must be a finite number`);
  return v;
}

function nums(v: unknown, what: string): number[] {
  if (!Array.isArray(v)) fail(`${what} must be an array`);
  return v.map((n, i) => num(n, `${what}[${i}]`));
}

export function parseBeatMap(data: unknown): BeatMap {
  const d = rec(data, 'root');
  const beatsPerBar = num(d.beatsPerBar, 'beatsPerBar');
  const lengthBeats = num(d.lengthBeats, 'lengthBeats');
  const cycleBeats = num(d.cycleBeats, 'cycleBeats');
  const startBeat = num(d.startBeat, 'startBeat');
  const telegraphBeats = num(d.telegraphBeats, 'telegraphBeats');
  const bpm = num(d.bpm, 'bpm');
  if (bpm <= 0) fail('bpm must be positive');
  if (cycleBeats % beatsPerBar !== 0) fail('cycleBeats must be a whole number of bars');
  if (lengthBeats % cycleBeats !== 0) fail('lengthBeats must be a whole number of cycles');
  if (startBeat % beatsPerBar !== 0 || startBeat < 0 || startBeat >= cycleBeats) fail('startBeat must be a bar line inside the first cycle');
  if (telegraphBeats < 0 || telegraphBeats > cycleBeats) fail('telegraphBeats is out of range');

  const patterns: Record<string, readonly number[]> = {};
  for (const [name, p] of Object.entries(rec(d.patterns, 'patterns'))) {
    const list = nums(p, `patterns.${name}`);
    list.forEach((b, i) => {
      if (b < 0) fail(`patterns.${name}[${i}] is negative`);
      if (i > 0 && b < list[i - 1]) fail(`patterns.${name} must be ascending (index ${i})`);
    });
    patterns[name] = list;
  }

  if (!Array.isArray(d.sections)) fail('sections must be an array');
  const sections: Section[] = d.sections.map((s, i) => {
    const o = rec(s, `sections[${i}]`);
    const mode = o.mode as Mode;
    if (!MODES.includes(mode)) fail(`sections[${i}].mode must be one of ${MODES.join(', ')}`);
    const sec: Section = {
      name: String(o.name),
      mode,
      fromBeat: num(o.fromBeat, `sections[${i}].fromBeat`),
      toBeat: num(o.toBeat, `sections[${i}].toBeat`),
      pattern: o.pattern === undefined ? undefined : String(o.pattern),
      accents: nums(o.accents ?? [], `sections[${i}].accents`),
    };
    if (sec.fromBeat % beatsPerBar !== 0 || sec.toBeat % beatsPerBar !== 0) fail(`section "${sec.name}" must start and end on a bar line`);
    if (sec.toBeat <= sec.fromBeat) fail(`section "${sec.name}" is empty`);
    if (sec.accents.some((a) => a < 0 || a >= beatsPerBar)) fail(`section "${sec.name}" has an accent outside the bar`);
    if (sec.pattern !== undefined) {
      const p = patterns[sec.pattern];
      if (!p) fail(`section "${sec.name}" uses unknown pattern "${sec.pattern}"`);
      if (p.length > 0 && p[p.length - 1] >= sec.toBeat - sec.fromBeat) fail(`pattern "${sec.pattern}" runs past the end of section "${sec.name}"`);
    }
    return sec;
  });

  // The sections must tile the cycle exactly, in order.
  let at = 0;
  for (const s of sections) {
    if (s.fromBeat !== at) fail(`section "${s.name}" must start at beat ${at} (sections must tile the cycle)`);
    at = s.toBeat;
  }
  if (at !== cycleBeats) fail(`sections end at beat ${at} but the cycle is ${cycleBeats} beats`);
  // The HUD cycle bar draws exactly one section of each of these modes.
  for (const m of ['barrage', 'latch'] as const) {
    if (sections.filter((s) => s.mode === m).length !== 1) fail(`the cycle needs exactly one "${m}" section`);
  }

  return { id: String(d.id), title: d.title === undefined ? String(d.id).toUpperCase() : String(d.title), bpm, beatsPerBar, lengthBeats, startBeat, cycleBeats, telegraphBeats, sections, patterns };
}

/** Every track, the first being the default. To add one: drop its JSON in `beatmaps/`, import it here, list it below. */
export const BEATMAPS: readonly BeatMap[] = [rawHammer, rawDirge, rawSiege, rawTrap, rawRain].map((r) => parseBeatMap(r));

function validateTracks(maps: readonly BeatMap[]): void {
  const ids = new Set<string>();
  for (const m of maps) {
    if (ids.has(m.id)) fail(`two tracks share the id \"${m.id}\"`);
    ids.add(m.id);
    if (m.beatsPerBar !== maps[0].beatsPerBar || m.cycleBeats !== maps[0].cycleBeats) {
      fail(`track \"${m.id}\" must keep the cycle shape of \"${maps[0].id}\" (${maps[0].beatsPerBar} beats per bar, ${maps[0].cycleBeats} beats per cycle): waves, lessons and bosses are scripted in bars`);
    }
  }
}
validateTracks(BEATMAPS);

/** The Phaser audio key of a track's music. */
export const musicKey = (id: string): string => `music_${id}`;

export const beatMapById = (id: string): BeatMap | undefined => BEATMAPS.find((m) => m.id === id);

// The track that is playing. These are live bindings: they change when `setActiveBeatMap` runs (see `selectTrack` in config.ts).
export let BEATMAP: BeatMap = BEATMAPS[0];
export let BARRAGE_SECTION: Section = BEATMAP.sections.find((s) => s.mode === 'barrage') as Section;
export let LATCH_SECTION: Section = BEATMAP.sections.find((s) => s.mode === 'latch') as Section;

/** Make a track the active one. Call `selectTrack` (config.ts) instead: it also refreshes the timing constants. */
export function setActiveBeatMap(id: string): BeatMap {
  const m = beatMapById(id);
  if (!m) fail(`unknown track \"${id}\"`);
  BEATMAP = m;
  BARRAGE_SECTION = m.sections.find((s) => s.mode === 'barrage') as Section;
  LATCH_SECTION = m.sections.find((s) => s.mode === 'latch') as Section;
  return m;
}

/** The section that a position (in beats, inside the cycle) falls in. */
export function sectionAt(beatInCycle: number): Section {
  for (const s of BEATMAP.sections) if (beatInCycle < s.toBeat) return s;
  return BEATMAP.sections[BEATMAP.sections.length - 1];
}

/** Fire times in beats from the start of a section (empty when the section has no pattern). */
export function patternOf(section: Section): readonly number[] {
  return section.pattern ? (BEATMAP.patterns[section.pattern] ?? []) : [];
}
