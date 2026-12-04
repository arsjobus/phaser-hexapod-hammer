import Phaser from 'phaser';
import { H, W } from '../config';
import { currentOffset, offsetFromTaps, setUserOffset } from '../systems/calibration';
import { audibleTime } from '../systems/musicClock';

type BitmapText = Phaser.GameObjects.BitmapText;
type Phase = 'idle' | 'running' | 'done' | 'unsupported';

const INTERVAL = 0.5; // seconds between clicks (120 BPM)
const CLICKS = 24;
const WARMUP = 4; // the first clicks are for finding the rhythm and are not measured
const LEAD_IN = 1.0; // seconds from pressing SPACE to the first click

/**
 * Audio-offset calibration (Phase 5). Plays a steady click track straight from the Web Audio clock and
 * measures how late (or early) the player taps against what comes out of the speakers. The median tap error
 * becomes the player's audio offset (stored in localStorage, applied by MusicClock), so a Bluetooth headset
 * or a slow Android audio stack no longer pulls the flashes and the gunfire off the sound.
 *
 * Taps are read from native DOM events (`event.timeStamp`), not from Phaser's key queue, which is only
 * drained once per frame and would add up to a frame of error. The result is approximate (it includes the
 * player's own reaction habits); F2 in the game shows the effective latency for a sanity check.
 */
export class CalibrationScene extends Phaser.Scene {
  private phase: Phase = 'idle';
  private ctx?: AudioContext;
  private start = 0; // context time of click 0
  private deltas = new Map<number, number>(); // click index -> tap error in seconds (last tap wins)
  private result: { median: number; offset: number; n: number } | null = null;
  private lastDelta: number | null = null;
  private pulse!: Phaser.GameObjects.Rectangle;
  private lines: BitmapText[] = [];

  constructor() {
    super('Calibrate');
  }

  create(): void {
    this.phase = 'idle';
    this.deltas = new Map();
    this.result = null;
    this.lastDelta = null;
    const mgr = this.sound;
    this.ctx = mgr instanceof Phaser.Sound.WebAudioSoundManager ? mgr.context : undefined;

    this.add.rectangle(0, 0, W, H, 0x0b0614).setOrigin(0);
    this.pulse = this.add.rectangle(W / 2, 92, 28, 28, 0xffffff, 0.08);
    this.lines = [30, 44, 56, 68, 128, 142, 156].map((y, i) => this.add.bitmapText(W / 2, y, 'px', '').setOrigin(0.5, 0).setScale(i === 0 ? 2 : 1));

    if (!this.ctx) {
      this.phase = 'unsupported';
    }
    this.render();

    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat) return;
      if (e.code === 'Escape') this.leave();
      else if (e.code === 'Space') this.press(e.timeStamp, true);
      else if (e.code === 'KeyR') this.reset();
      else if (e.code === 'KeyX') {
        setUserOffset(0);
        this.render();
      }
    };
    const onPointer = (e: PointerEvent): void => this.press(e.timeStamp, false);
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onPointer);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onPointer);
    });
  }

  private leave(): void {
    this.scene.start('Settings'); // Phase 9: calibration lives in the settings now
  }

  private reset(): void {
    if (this.phase === 'unsupported') return;
    this.phase = 'idle';
    this.deltas.clear();
    this.result = null;
    this.lastDelta = null;
    this.render();
  }

  /** SPACE / click: start, tap, or (SPACE only) save the result. */
  private press(timeStamp: number, fromKey: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (this.phase === 'idle') {
      void c.resume();
      this.start = c.currentTime + LEAD_IN;
      for (let i = 0; i < CLICKS; i++) this.click(c, this.start + i * INTERVAL, i % 4 === 0);
      this.phase = 'running';
      this.render();
    } else if (this.phase === 'running') {
      const heard = audibleTime(c, timeStamp);
      const idx = Math.round((heard - this.start) / INTERVAL);
      if (idx < WARMUP || idx >= CLICKS) return;
      const delta = heard - (this.start + idx * INTERVAL);
      if (Math.abs(delta) > INTERVAL / 2) return;
      this.deltas.set(idx, delta);
      this.lastDelta = delta;
      this.render();
    } else if (this.phase === 'done' && fromKey) {
      if (this.result) setUserOffset(this.result.offset);
      this.leave();
    }
  }

  /** One short click, scheduled sample-accurately on the audio clock (the downbeat of each 4 is higher). */
  private click(c: AudioContext, when: number, high: boolean): void {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.frequency.value = high ? 1600 : 1000;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.5, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.04);
    osc.connect(gain).connect(c.destination);
    osc.start(when);
    osc.stop(when + 0.06);
  }

  private render(): void {
    const [title, l1, l2, l3, status, hint1, hint2] = this.lines;
    title.setText('AUDIO CALIBRATION').setTint(0xff9628);
    const set = (t: BitmapText, s: string, tint = 0xb8c0d8): void => {
      t.setText(s).setTint(tint);
    };
    const saved = currentOffset();
    if (this.phase === 'unsupported') {
      set(l1, 'THIS BROWSER HAS NO WEB AUDIO CLOCK');
      set(l2, 'THE GAME USES FRAME TIME HERE');
      set(l3, '');
      set(status, '');
      set(hint1, 'ESC BACK', 0x8c7aa0);
      set(hint2, '');
      return;
    }
    set(l1, 'WEAR THE HEADSET OR USE THE SPEAKERS YOU PLAY WITH');
    set(l2, 'TAP SPACE OR CLICK EXACTLY ON EACH CLICK SOUND');
    set(l3, 'THE FIRST FOUR CLICKS ARE WARM UP');
    if (this.phase === 'idle') {
      set(status, 'PRESS SPACE OR CLICK TO START', 0xffffff);
      set(hint1, 'SAVED OFFSET ' + (saved >= 0 ? '+' : '-') + Math.round(Math.abs(saved) * 1000) + ' MS', 0x8c7aa0);
      set(hint2, 'ESC BACK   X RESET TO 0', 0x8c7aa0);
    } else if (this.phase === 'running') {
      const last = this.lastDelta === null ? '' : '   LAST ' + (this.lastDelta >= 0 ? '+' : '-') + Math.round(Math.abs(this.lastDelta) * 1000) + ' MS';
      set(status, 'TAPS ' + this.deltas.size + '/' + (CLICKS - WARMUP) + last, 0xffffff);
      set(hint1, '', 0x8c7aa0);
      set(hint2, 'ESC CANCEL', 0x8c7aa0);
    } else if (this.result) {
      const m = Math.round(this.result.median * 1000);
      const o = Math.round(this.result.offset * 1000);
      set(status, 'YOU TAP ' + Math.abs(m) + ' MS ' + (m >= 0 ? 'LATE' : 'EARLY') + '. OFFSET ' + (o >= 0 ? '+' : '-') + Math.abs(o) + ' MS', 0x5ad66f);
      set(hint1, 'SPACE SAVE AND BACK', 0xffffff);
      set(hint2, 'R RETRY   ESC CANCEL', 0x8c7aa0);
    } else {
      set(status, 'NOT ENOUGH TAPS. TRY AGAIN', 0xff3846);
      set(hint1, 'R RETRY', 0xffffff);
      set(hint2, 'ESC CANCEL', 0x8c7aa0);
    }
  }

  update(): void {
    const c = this.ctx;
    if (!c || this.phase !== 'running') return;
    const heard = audibleTime(c);
    const idx = Math.floor((heard - this.start) / INTERVAL);
    const since = heard - (this.start + idx * INTERVAL);
    this.pulse.setFillStyle(0xffffff, idx >= 0 && idx < CLICKS ? 0.08 + 0.8 * Math.exp(-since * 14) : 0.08);
    if (idx >= CLICKS) {
      this.result = offsetFromTaps([...this.deltas.values()]);
      this.phase = 'done';
      this.pulse.setFillStyle(0xffffff, 0.08);
      this.render();
    }
  }
}
