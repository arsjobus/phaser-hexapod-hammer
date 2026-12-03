import type Phaser from 'phaser';
import { BAR, BEAT, BEATS_PER_BAR, BEATS_PER_LOOP } from '../config';
import { phaseAt, type PhaseInfo } from './cycle';
import { MusicClock, type ClockInfo } from './musicClock';

export interface BeatState extends PhaseInfo {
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
  /** Times the track has wrapped (0 on the first pass). */
  loop: number;
}

/**
 * Musical position of the track: beat, bar, cycle state and time to the next downbeat.
 * Builds on MusicClock (AudioContext time) and the beat map, so everything stays locked to the audio.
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

  /** Pause: freeze the clock together with the music (see MusicClock.hold). */
  hold(): void {
    this.music.hold();
  }

  /** Resume: the beat carries on exactly where it stopped. */
  release(): void {
    this.music.release();
  }

  /** What the clock is doing (source, reported latency, applied offset) for the debug overlay. */
  info(): ClockInfo {
    return this.music.info();
  }

  /** Advance one frame and return the current musical state. */
  update(dt: number): BeatState {
    const { t, loop } = this.music.now(dt);
    const beats = t / BEAT;
    const beat = Math.floor(beats);
    return {
      ...phaseAt(t, loop),
      t,
      beat,
      beatFrac: beats - beat,
      runBeat: loop * BEATS_PER_LOOP + beats,
      beatInBar: beat % BEATS_PER_BAR,
      bar: Math.floor(t / BAR),
      nextDownbeat: BAR - (t % BAR),
      loop,
    };
  }
}
