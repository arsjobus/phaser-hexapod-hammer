import { BARS_PER_CYCLE, BEATS_PER_BAR } from '../config';
import type { Entry, ScriptEntry, Slot, WaveDef } from '../data/waves';
import type { EnemyType } from '../data/enemies';

/** One enemy that is due to appear. */
export interface SpawnOrder {
  type: EnemyType;
  slot: Slot;
  entry: Entry;
  /** Hold time in beats (undefined = the type's default). */
  hold?: number;
  /** Index of the member inside its wave (staggers shooters so they do not all fire on the same beat). */
  index: number;
}

interface Due {
  beat: number;
  order: SpawnOrder;
}

/**
 * Turns the data scripts into spawns. Time is the music's run-beat, never seconds: each bar line schedules the
 * waves the script lists for that bar of the 12-bar cycle, and each member spawns on its own beat inside the bar.
 * Pure logic (no Phaser), so it can be simulated headlessly.
 */
export class WaveDirector {
  private lastBar = Number.NaN;
  private queue: Due[] = [];

  constructor(
    private readonly script: readonly ScriptEntry[],
    private readonly waves: Readonly<Record<string, WaveDef>>,
  ) {}

  reset(): void {
    this.lastBar = Number.NaN;
    this.queue = [];
  }

  /** Call every frame with the run-beat; returns the enemies that are due now. */
  update(runBeat: number): SpawnOrder[] {
    const bar = Math.floor(runBeat / BEATS_PER_BAR);
    // First frame, or the tab was away for a while: do not replay the bars that were missed.
    if (Number.isNaN(this.lastBar) || bar - this.lastBar > 2) this.lastBar = bar - 1;
    while (this.lastBar < bar) this.schedule(++this.lastBar);

    const due: SpawnOrder[] = [];
    this.queue = this.queue.filter((d) => {
      if (d.beat > runBeat) return true;
      due.push(d.order);
      return false;
    });
    return due;
  }

  private schedule(runBar: number): void {
    const cycle = Math.floor(runBar / BARS_PER_CYCLE);
    const barInCycle = runBar % BARS_PER_CYCLE;
    for (const s of this.script) {
      if (s.bar !== barInCycle) continue;
      if (s.minCycle !== undefined && cycle < s.minCycle) continue;
      if (s.maxCycle !== undefined && cycle > s.maxCycle) continue;
      const wave = this.waves[s.wave];
      if (!wave) continue;
      wave.members.forEach((m, index) => {
        this.queue.push({
          beat: runBar * BEATS_PER_BAR + m.beat,
          order: { type: m.type, slot: m.slot, entry: m.entry ?? 'right', hold: m.hold, index },
        });
      });
    }
  }
}
