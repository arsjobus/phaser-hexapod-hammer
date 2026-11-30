import Phaser from 'phaser';
import { AUDIO_OFFSET, START_AT, TRACK } from '../config';

export interface ClockReading {
  /** Seconds into the current pass of the (looping) track. */
  t: number;
  /** How many times the track has wrapped since the run started. */
  loop: number;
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

  constructor(private readonly sound: Phaser.Sound.BaseSoundManager) {}

  private get ctx(): AudioContext | undefined {
    return this.sound instanceof Phaser.Sound.WebAudioSoundManager ? this.sound.context : undefined;
  }

  /** Call with the music sound; latches t0 the moment playback actually starts. */
  bind(music: Phaser.Sound.BaseSound): void {
    music.once('play', () => {
      const c = this.ctx;
      if (music.duration > 1) this.len = music.duration;
      if (c) this.t0 = c.currentTime - START_AT;
    });
  }

  /** Audio time that is coming out of the speakers right now (context seconds). */
  private audible(c: AudioContext): number {
    if (c.state === 'running' && typeof c.getOutputTimestamp === 'function') {
      const ts = c.getOutputTimestamp();
      if (ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0 && ts.contextTime > 0) {
        return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
      }
    }
    return c.currentTime - (c.outputLatency || c.baseLatency || 0);
  }

  /** Advance one frame and read the clock. */
  now(dt: number): ClockReading {
    const c = this.ctx;
    let T: number;
    if (c) {
      T = this.t0 === null ? START_AT : this.audible(c) - this.t0 + AUDIO_OFFSET; // t0 already includes START_AT
    } else {
      this.fallT += dt; // no Web Audio (HTML5 audio fallback): accumulate frame time
      T = this.fallT;
    }
    T = Math.max(T, this.last); // monotonic
    this.last = T;
    const loop = Math.floor(T / this.len);
    return { t: T - loop * this.len, loop };
  }
}
