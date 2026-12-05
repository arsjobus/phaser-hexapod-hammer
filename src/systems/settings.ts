/**
 * Device settings (Phase 9): music and sound-effect volume, screen shake and screen flashes. They live in their own small
 * localStorage document (`SETTINGS_KEY`), apart from the save game, because they belong to the device and not to a playthrough
 * (the audio offset is a device setting too and keeps its own key). Every access is guarded:
 * with no storage the settings simply last for the page load. Reading never trusts the stored text; each field is checked.
 */
import { SETTINGS_KEY } from '../config';

export interface Settings {
  /** 0-10 (10 = the full level the music always had; the default is 9, the old fixed volume of 0.9). */
  music: number;
  /** 0-10. */
  sfx: number;
  /** 0 = off, 1 = half, 2 = full screen shake. */
  shake: 0 | 1 | 2;
  /** Full-screen flashes (boss blow-ups, barrels). The latch warning on the screen edge is a telegraph and always stays. */
  flashes: boolean;
  /** Lightweight CSS CRT scanlines and edge shading. */
  crt: boolean;
}

const DEFAULTS: Settings = { music: 9, sfx: 7, shake: 2, flashes: true, crt: true };

const step = (v: unknown, max: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : d);

function parse(raw: unknown): Settings {
  const s: Settings = { ...DEFAULTS };
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;
  s.music = step(r.music, 10, DEFAULTS.music);
  s.sfx = step(r.sfx, 10, DEFAULTS.sfx);
  s.shake = step(r.shake, 2, DEFAULTS.shake) as Settings['shake'];
  s.flashes = r.flashes === false ? false : true;
  s.crt = r.crt === false ? false : true;
  return s;
}

let cur: Settings | null = null;

export function getSettings(): Settings {
  if (!cur) {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      cur = parse(raw === null ? null : JSON.parse(raw));
    } catch {
      cur = { ...DEFAULTS };
    }
  }
  return cur;
}

/** Change some settings (values are clamped) and write them out. */
export function updateSettings(patch: Partial<Settings>): void {
  cur = parse({ ...getSettings(), ...patch });
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(cur));
  } catch {
    /* storage unavailable: the change lasts for this page load */
  }
}

export function resetSettings(): void {
  updateSettings({ ...DEFAULTS });
}

export const musicVolume = (): number => getSettings().music / 10;
export const sfxVolume = (): number => getSettings().sfx / 10;
/** Multiplier on every screen shake. */
export const shakeScale = (): number => [0, 0.5, 1][getSettings().shake] ?? 1;
export const flashesOn = (): boolean => getSettings().flashes;
export const crtOn = (): boolean => getSettings().crt;
