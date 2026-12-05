/**
 * Secret codes. Typed as arrow-key combinations on the start menu, with nothing on screen: the only feedback is a sound.
 *
 *   UP UP DOWN DOWN LEFT RIGHT LEFT RIGHT   ->  GOD MODE + everything unlocked and upgraded
 *   LEFT LEFT RIGHT RIGHT DOWN DOWN UP UP   ->  back to normal (the reverse code)
 *
 * Cheats live in memory for the current page session. Reloading the game resets them, and nothing is written into the
 * save, level records, gear or achievements.
 *
 * To add a code, add a row to CODES. Sequences are arrow names; keep them at least 6 long so menu navigation cannot hit one.
 */
import { sfx } from './sfx';

export type Arrow = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface CheatCode {
  id: string;
  seq: readonly Arrow[];
  /** Applies the code; returns the sound to play. */
  run: () => 'cheat' | 'cheatOff';
}

/** Absolute pause (ms) after which a half-typed code is forgotten. */
export const CODE_TIMEOUT_MS = 1800;

let sessionGod = false;
let sessionAll = false;

export const godMode = (): boolean => sessionGod;
export const allUnlocked = (): boolean => sessionAll;
export const cheatsActive = (): boolean => godMode() || allUnlocked();

function setCheats(god: boolean, all: boolean): void {
  // Session-only state: intentionally do not touch the persistent save.
  sessionGod = god;
  sessionAll = all;
}

export const CODES: readonly CheatCode[] = [
  { id: 'everything', seq: ['UP', 'UP', 'DOWN', 'DOWN', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT'], run: () => (setCheats(true, true), 'cheat') },
  { id: 'normal', seq: ['LEFT', 'LEFT', 'RIGHT', 'RIGHT', 'DOWN', 'DOWN', 'UP', 'UP'], run: () => (setCheats(false, false), 'cheatOff') },
];

/** Collects arrow presses and fires a code when the tail of what was typed matches it. Pure apart from `CheatCode.run`. */
export class CodeReader {
  private buf: Arrow[] = [];
  private last = 0;

  /** Feed one arrow press (`now` in ms). Returns the code that just completed, if any. */
  push(a: Arrow, now: number): CheatCode | null {
    if (now - this.last > CODE_TIMEOUT_MS) this.buf = [];
    this.last = now;
    const longest = Math.max(...CODES.map((c) => c.seq.length));
    this.buf.push(a);
    if (this.buf.length > longest) this.buf.shift();
    for (const c of CODES) {
      const n = c.seq.length;
      if (this.buf.length >= n && c.seq.every((k, i) => this.buf[this.buf.length - n + i] === k)) {
        this.buf = [];
        return c;
      }
    }
    return null;
  }

  /** Feed a press and apply the code it completes (the start menu calls this). */
  feed(a: Arrow, now: number): boolean {
    const hit = this.push(a, now);
    if (!hit) return false;
    sfx.play(hit.run(), { gain: 1.2 });
    return true;
  }
}
