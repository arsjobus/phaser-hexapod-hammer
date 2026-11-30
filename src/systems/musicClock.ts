import Phaser from 'phaser';
import { AUDIO_OFFSET, START_AT, TRACK } from '../config';

/**
 * Track-time source. Reads the AudioContext clock (not frame time) so gameplay
 * phases follow the music exactly; falls back to accumulated frame time when
 * Web Audio is unavailable (e.g. HTML5 audio fallback).
 */
export class MusicClock {
  private t0: number | null = null;
  private fallT = START_AT;

  constructor(private readonly sound: Phaser.Sound.BaseSoundManager) {}

  private get ctx(): AudioContext | undefined {
    return this.sound instanceof Phaser.Sound.WebAudioSoundManager ? this.sound.context : undefined;
  }

  /** Call with the music sound; latches t0 the moment playback actually starts. */
  bind(music: Phaser.Sound.BaseSound): void {
    music.once('play', () => {
      const c = this.ctx;
      if (c) this.t0 = c.currentTime - START_AT;
    });
  }

  /** Seconds into the (looping) track. */
  now(dt: number): number {
    const c = this.ctx;
    if (c && this.t0 !== null) {
      const t = c.currentTime - (c.outputLatency || 0) - this.t0 + AUDIO_OFFSET;
      return ((t % TRACK) + TRACK) % TRACK;
    }
    this.fallT += dt;
    return this.fallT % TRACK;
  }
}
