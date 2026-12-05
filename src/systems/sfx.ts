/**
 * Sound effects (Phase 9), synthesised in code with the Web Audio API: no sample files, nothing to license, nothing to load.
 * Every effect is a few oscillators and bursts of filtered noise with a short envelope. They play on the same AudioContext as
 * the music (through Phaser's master node, so M / mute and the master volume apply) and are scaled by the SFX volume setting.
 *
 * Mixing rules that keep the music's beat readable:
 *  - the light cannon and the raid-fire rounds are deliberately QUIET and short (the track already contains the brutal barrage
 *    sound, and the player must hear it land on the drop);
 *  - every effect has a minimum gap, so a barrage of hits is a rattle and not a wall of noise;
 *  - there is a ceiling on simultaneous voices; quiet, frequent effects are dropped first when it is reached.
 *
 * With no Web Audio (the HTML5 audio fallback) or while the browser still has the context locked, `play` does nothing.
 */
import Phaser from 'phaser';
import { sfxVolume } from './settings';

export type SfxName =
  | 'shot' | 'heavy' | 'hit' | 'tink' | 'boom' | 'bigBoom' | 'shieldHit' | 'shieldBreak' | 'shieldBack' | 'hullHit'
  | 'clank' | 'release' | 'tick' | 'alarm' | 'rescue' | 'crumble' | 'toast' | 'win' | 'lose' | 'click' | 'select' | 'cheat' | 'cheatOff';

/** Minimum seconds between two plays of the same effect, and whether the effect may be dropped when the mixer is busy. */
const RULES: Record<SfxName, { gap: number; cheap: boolean }> = {
  shot: { gap: 0.05, cheap: true }, heavy: { gap: 0.04, cheap: true }, hit: { gap: 0.05, cheap: true }, tink: { gap: 0.05, cheap: true },
  boom: { gap: 0.06, cheap: false }, bigBoom: { gap: 0.2, cheap: false }, shieldHit: { gap: 0.06, cheap: false }, shieldBreak: { gap: 0.3, cheap: false },
  shieldBack: { gap: 0.5, cheap: false }, hullHit: { gap: 0.1, cheap: false }, clank: { gap: 0.1, cheap: false },
  release: { gap: 0.2, cheap: false }, tick: { gap: 0.1, cheap: false }, alarm: { gap: 0.6, cheap: false }, rescue: { gap: 0.3, cheap: false },
  crumble: { gap: 0.08, cheap: false }, toast: { gap: 0.3, cheap: false },
  win: { gap: 1, cheap: false }, lose: { gap: 1, cheap: false }, click: { gap: 0.03, cheap: false }, select: { gap: 0.05, cheap: false },
  cheat: { gap: 0.5, cheap: false }, cheatOff: { gap: 0.5, cheap: false },
};

const MAX_VOICES = 18;

export interface PlayOpts {
  /** Extra volume multiplier on top of the SFX setting. */
  gain?: number;
  /** Pitch multiplier. */
  pitch?: number;
}

class Sfx {
  private ctx?: AudioContext;
  private out?: AudioNode;
  private noise?: AudioBuffer;
  private voices = 0;
  private readonly last = new Map<SfxName, number>();
  /** Per-play: the master gain node every voice of this play feeds, the start time, volume and pitch. */
  private bus!: GainNode;
  private t = 0;
  private pitch = 1;

  /** Hook up to the game's sound manager (once, from the boot scene). A no-op without Web Audio. */
  bind(sound: Phaser.Sound.BaseSoundManager): void {
    if (sound instanceof Phaser.Sound.WebAudioSoundManager) {
      this.ctx = sound.context;
      this.out = sound.destination;
    }
  }

  /** Play an effect. Returns false when it was skipped (no audio, locked, muted by volume, rate limit or a busy mixer). */
  play(name: SfxName, opts: PlayOpts = {}): boolean {
    const c = this.ctx;
    const out = this.out;
    const vol = sfxVolume() * (opts.gain ?? 1);
    if (!c || !out || c.state !== 'running' || vol <= 0) return false;
    const rule = RULES[name];
    const now = c.currentTime;
    if (now - (this.last.get(name) ?? -9) < rule.gap) return false;
    if (rule.cheap ? this.voices > MAX_VOICES - 6 : this.voices > MAX_VOICES) return false;
    this.last.set(name, now);
    this.pitch = opts.pitch ?? 1;
    this.t = now + 0.005;
    this.bus = c.createGain();
    this.bus.gain.value = vol;
    this.bus.connect(out);
    RECIPES[name](this);
    // The bus is dropped by the browser once every voice that feeds it has ended.
    return true;
  }

  private noiseBuffer(): AudioBuffer {
    const c = this.ctx as AudioContext;
    if (!this.noise) {
      const len = Math.floor(c.sampleRate * 1.2);
      const b = c.createBuffer(1, len, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    }
    return this.noise;
  }

  private voice(node: AudioScheduledSourceNode, end: number): void {
    this.voices++;
    node.onended = () => {
      this.voices--;
    };
    node.stop(end + 0.02);
  }

  /** An oscillator sweeping from `f0` to `f1` Hz over `dur` s with a fast attack and an exponential fade; `at` delays it. */
  tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0): void {
    const c = this.ctx as AudioContext;
    const t = this.t + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0 * this.pitch, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.pitch), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus);
    o.start(t);
    this.voice(o, t + dur);
  }

  /** A burst of noise through a filter whose cutoff sweeps from `f0` to `f1`. */
  burst(filter: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1, at = 0): void {
    const c = this.ctx as AudioContext;
    const t = this.t + at;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = this.noiseBuffer();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0 * this.pitch, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.pitch), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus);
    s.start(t, Math.random() * 0.6);
    this.voice(s, t + dur);
  }

  /** Notes one after another (jingles). */
  arp(type: OscillatorType, freqs: readonly number[], stepSec: number, vol: number): void {
    freqs.forEach((f, i) => this.tone(type, f, f * 0.99, stepSec * 1.6, vol, i * stepSec));
  }
}

const RECIPES: Record<SfxName, (s: Sfx) => void> = {
  shot: (s) => {
    s.burst('highpass', 2600, 1500, 0.04, 0.1);
    s.tone('square', 900, 320, 0.035, 0.035);
  },
  heavy: (s) => {
    s.burst('bandpass', 1900, 700, 0.06, 0.12, 1.2);
    s.tone('sawtooth', 220, 80, 0.05, 0.07);
  },
  hit: (s) => s.burst('highpass', 3200, 2200, 0.025, 0.06),
  tink: (s) => s.tone('triangle', 1900, 1500, 0.04, 0.07),
  boom: (s) => {
    s.burst('lowpass', 1800, 200, 0.3, 0.3);
    s.tone('sine', 120, 40, 0.25, 0.25);
  },
  bigBoom: (s) => {
    s.burst('lowpass', 1300, 80, 0.9, 0.45);
    s.tone('sine', 90, 28, 0.8, 0.45);
    s.burst('bandpass', 700, 150, 0.5, 0.2, 0.8, 0.12);
  },
  shieldHit: (s) => {
    s.tone('sine', 700, 1500, 0.11, 0.12);
    s.burst('bandpass', 2600, 1800, 0.07, 0.05, 2);
  },
  shieldBreak: (s) => {
    s.burst('bandpass', 1400, 200, 0.45, 0.28, 0.9);
    s.tone('sawtooth', 640, 90, 0.4, 0.18);
  },
  shieldBack: (s) => {
    s.tone('sine', 300, 900, 0.35, 0.1);
    s.tone('triangle', 450, 1350, 0.3, 0.04, 0.05);
  },
  hullHit: (s) => {
    s.burst('lowpass', 1000, 140, 0.16, 0.34);
    s.tone('square', 150, 50, 0.14, 0.18);
  },
  clank: (s) => {
    s.tone('square', 210, 70, 0.12, 0.2);
    s.burst('highpass', 1400, 900, 0.09, 0.14);
    s.tone('triangle', 110, 55, 0.16, 0.2, 0.07);
  },
  release: (s) => s.burst('bandpass', 900, 500, 0.14, 0.1, 0.8),
  tick: (s) => s.tone('square', 880, 860, 0.05, 0.06),
  alarm: (s) => {
    for (let i = 0; i < 3; i++) {
      s.tone('sawtooth', 620, 600, 0.12, 0.1, i * 0.2);
      s.tone('sawtooth', 460, 440, 0.12, 0.1, i * 0.2 + 0.1);
    }
  },
  rescue: (s) => s.arp('triangle', [660, 880, 1320], 0.07, 0.11),
  crumble: (s) => {
    s.burst('lowpass', 1000, 140, 0.5, 0.28);
    s.burst('bandpass', 600, 250, 0.35, 0.1, 0.7, 0.08);
  },
  toast: (s) => s.arp('square', [523, 659, 784, 1047], 0.08, 0.07),
  win: (s) => s.arp('triangle', [392, 523, 659, 784, 1047], 0.12, 0.14),
  lose: (s) => {
    s.tone('sawtooth', 300, 55, 0.9, 0.22);
    s.burst('lowpass', 900, 120, 0.7, 0.2);
  },
  click: (s) => s.tone('square', 1200, 1100, 0.02, 0.035),
  select: (s) => s.tone('square', 600, 950, 0.07, 0.07),
  // Secret code accepted: a power-up run, a fat sub drop and a bright chord on top.
  cheat: (s) => {
    s.arp('square', [330, 392, 494, 659, 784, 988, 1319], 0.055, 0.09);
    s.tone('sawtooth', 110, 55, 0.5, 0.18, 0.35);
    s.tone('triangle', 1319, 1319, 0.45, 0.1, 0.4);
    s.tone('triangle', 1976, 1976, 0.4, 0.06, 0.4);
  },
  // The reverse code: the same run, falling.
  cheatOff: (s) => s.arp('square', [988, 784, 659, 494, 392, 330, 247], 0.055, 0.08),
};

export const sfx = new Sfx();
