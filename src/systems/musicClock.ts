import Phaser from 'phaser';
import { AUDIO_OFFSET, START_AT, TRACK } from '../config';
import { currentOffset } from './calibration';

export interface ClockReading {
  /** Seconds into the current pass of the (looping) track. */
  t: number;
  /** How many times the track has wrapped since the run started. */
  loop: number;
}

export interface ClockInfo {
  /** Where the time comes from: the output timestamp (best), plain context time, or accumulated frame time. */
  source: 'timestamp' | 'context' | 'frame';
  state: string;
  /** Latency the browser reports, in seconds. */
  baseLatency: number;
  outputLatency: number;
  /** Total offset applied on top of the audio clock: build constant + the player's calibration. */
  offset: number;
}

/** The browser's output timestamp as a (context time, performance time) pair, or null when unusable. */
function outputStamp(c: AudioContext): { ctx: number; perf: number } | null {
  if (c.state !== 'running' || typeof c.getOutputTimestamp !== 'function') return null;
  const ts = c.getOutputTimestamp();
  if (ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0 && ts.contextTime > 0) {
    return { ctx: ts.contextTime, perf: ts.performanceTime };
  }
  return null;
}

/**
 * Audio time (context seconds) that is coming out of the speakers at the given performance.now() moment
 * (default: right now). Pass an event's `timeStamp` to ask "what was audible when the player pressed the key".
 */
export function audibleTime(c: AudioContext, perfMs: number = performance.now()): number {
  const ts = outputStamp(c);
  if (ts) return ts.ctx + (perfMs - ts.perf) / 1000;
  return c.currentTime - (c.outputLatency || c.baseLatency || 0);
}

/**
 * Track-time source. Reads the AudioContext clock (not frame time) so gameplay phases follow the music.
 *
 * Why it is built this way (the "heavy fire sometimes off the music" bug):
 *  - `currentTime` only advances in audio-render chunks, which makes gunfire land a few ms early/late from
 *    frame to frame. `getOutputTimestamp()` + `performance.now()` gives a smooth clock that is also already
 *    corrected for the real output latency.
 *  - The loop length comes from the decoded audio, not a constant, so an mp3 fallback that decodes a few ms
 *    long cannot drift the cycle.
 *  - The reading is monotonic, so a latency re-estimate can never replay a barrage step.
 */
export class MusicClock {
  private t0: number | null = null; // AudioContext time at which track position 0 started playing
  private len = TRACK;
  private fallT = START_AT;
  private last = 0;
  private heldAt: number | null = null;
  /** Build constant + the player's calibration, fixed when the scene starts. */
  private readonly offset = AUDIO_OFFSET + currentOffset();

  constructor(private readonly sound: Phaser.Sound.BaseSoundManager) {}

  private get ctx(): AudioContext | undefined {
    return this.sound instanceof Phaser.Sound.WebAudioSoundManager ? this.sound.context : undefined;
  }

  /** Call with the music sound; latches t0 the moment playback actually starts. */
  bind(music: Phaser.Sound.BaseSound): void {
    music.once('play', () => {
      const c = this.ctx;
      if (music.duration > 1) this.len = music.duration;
      if (!c) return;
      // Trust where the audio really started: if the engine ignored the seek (see MainScene.begin), follow the sound.
      const real = (music as { seek?: number }).seek;
      const from = typeof real === 'number' && Math.abs(real - START_AT) > 0.05 ? real : START_AT;
      if (from !== START_AT) console.warn(`music started at ${from.toFixed(3)} s, expected ${START_AT.toFixed(3)} s - following the audio`);
      this.t0 = c.currentTime - from;
    });
  }

  /**
   * Pause (Phase 7.6): call right before the music is paused. When the sound resumes it carries on from where it was
   * rendered, so the clock must lose exactly the time the audio context ran meanwhile.
   */
  hold(): void {
    const c = this.ctx;
    if (c) this.heldAt = c.currentTime;
  }

  /** Call right after the music is resumed: shifts the clock by the length of the pause so the beat carries on. */
  release(): void {
    const c = this.ctx;
    if (c && this.heldAt !== null && this.t0 !== null) this.t0 += c.currentTime - this.heldAt;
    this.heldAt = null;
  }

  /** What the clock is doing, for the debug overlay. */
  info(): ClockInfo {
    const c = this.ctx;
    if (!c) return { source: 'frame', state: 'no web audio', baseLatency: 0, outputLatency: 0, offset: this.offset };
    return {
      source: outputStamp(c) ? 'timestamp' : 'context',
      state: c.state,
      baseLatency: c.baseLatency || 0,
      outputLatency: c.outputLatency || 0,
      offset: this.offset,
    };
  }

  /** Advance one frame and read the clock. */
  now(dt: number): ClockReading {
    const c = this.ctx;
    let T: number;
    if (c) {
      T = this.t0 === null ? START_AT : audibleTime(c) - this.t0 + this.offset; // t0 already includes START_AT
    } else {
      this.fallT += dt; // no Web Audio (HTML5 audio fallback): accumulate frame time
      T = this.fallT;
    }
    // The first pass deliberately skips the track's opening barrage. Output latency and calibration
    // can make the audible clock read slightly before START_AT on the first frame, which would map
    // gameplay back into that opening barrage and fire raid rounds at level start. Keep the initial
    // position at the configured run start; later loops still wrap normally.
    T = Math.max(T, START_AT, this.last); // monotonic, and never before the first playable beat
    this.last = T;
    const loop = Math.floor(T / this.len);
    return { t: T - loop * this.len, loop };
  }
}
