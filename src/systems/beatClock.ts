import type Phaser from 'phaser';
import { BAR, BEAT, BEATS_PER_BAR, BEATS_PER_LOOP } from '../config';
import type { Mode } from '../types';
import { phaseAt } from './cycle';
import { MusicClock } from './musicClock';

export interface BeatState {
  /** Seconds into the (looping) track. */
  t: number;
  /** Whole beats since the track start (0-based). */
  beat: number;
  /** Position inside the current beat, 0..1. */
  beatFrac: number;
  /** Beat inside the current bar, 0..BEATS_PER_BAR-1 (0 = downbeat). */
  beatInBar: number;
  /** Whole bars since the track start (0-based). */
  bar: number;
  /** Beats since the run started, counting across loops of the track (monotonic apart from sub-frame jitter). */
  runBeat: number;
  /** Seconds until the next bar line (downbeat). */
  nextDownbeat: number;
  /** Gameplay mode at this moment of the 20 s barrage cycle. */
  mode: Mode;
  /** Seconds into the current 20 s cycle (0 during the opening advance). */
  p: number;
  /** Times the track has wrapped (0 on the first pass). */
  loop: number;
  /** Unique id of the barrage in progress (-1 when not barraging); lets the gun fire each barrage exactly once. */
  barrageId: number;
}

/**
 * Musical position of the track: beat, bar, cycle phase and time to the next downbeat.
 * Builds on MusicClock (AudioContext time) so everything stays locked to the audio.
 */
export class BeatClock {
  private readonly music: MusicClock;

  constructor(sound: Phaser.Sound.BaseSoundManager) {
    this.music = new MusicClock(sound);
  }

  /** Call with the music sound; latches the clock when playback actually starts. */
  bind(music: Phaser.Sound.BaseSound): void {
    this.music.bind(music);
  }

  /** Advance one frame and return the current musical state. */
  update(dt: number): BeatState {
    const { t, loop } = this.music.now(dt);
    const beats = t / BEAT;
    const beat = Math.floor(beats);
    const { mode, p, barrageId } = phaseAt(t, loop);
    return {
      t,
      beat,
      beatFrac: beats - beat,
      runBeat: loop * BEATS_PER_LOOP + beats,
      beatInBar: beat % BEATS_PER_BAR,
      bar: Math.floor(t / BAR),
      nextDownbeat: BAR - (t % BAR),
      mode,
      p,
      loop,
      barrageId,
    };
  }
}
