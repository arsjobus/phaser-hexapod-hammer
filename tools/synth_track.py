"""
Synthesises a HEXAPOD HAMMER track from scratch (no samples): audio + the matching beat map.

Usage:   python3 tools/synth_track.py <preset>        e.g.  hexapod_hammer | iron_dirge | neon_siege | scrapyard_trap | steel_rain
Needs:   pip install numpy scipy soundfile pedalboard    and ffmpeg (with libvorbis + libmp3lame) on the PATH
Writes:  public/assets/audio/<preset>.ogg + .mp3    src/data/beatmaps/<preset>.json

One cycle (12 bars, 48 beats, any BPM):
  bars 0-1   BARRAGE  sustained machine-gun 16ths + a minigun roll on the last beat
  bars 2-9   ADVANCE  half-time stomp groove, wobble bass
  bars 10-11 LATCH    six leg clamps, riser, snare roll, a silent 16th, then the barrage again
Add a track: add a row to PRESETS, run this, register the JSON in src/data/beatmap.ts and point levels at its id.

Every preset has a STYLE that decides how bars 0-1, 2-9 and 10-11 are written (the cycle, the gun and the latch are shared, so the
beat map and the gameplay sync are identical for every style):
  dubstep  half-time stomp, wobble bass                      (hexapod_hammer, the original)
  reese    industrial doom: long detuned reese bass, anvils   (iron_dirge)
  electro  four-on-the-floor, offbeat bass, arps, supersaws   (neon_siege)
  trap     808 slides, hi-hat rolls, bells, half-time clap    (scrapyard_trap)
  dnb      two-step breakbeat, rolling neuro bass, pads       (steel_rain)
"""
import argparse
import json
import os
import subprocess
import tempfile
import numpy as np
import scipy.signal as sg
import soundfile as sf
from scipy.signal import lfilter, resample_poly
from pedalboard import (Pedalboard, Compressor, Limiter, Reverb, HighpassFilter, Delay,
                        HighShelfFilter, LowShelfFilter, PeakFilter, LowpassFilter)

# ---------------------------------------------------------------- track presets (add a row to make a new track)
# bpm      tempo. Every track keeps the same SHAPE (4 cycles of 48 beats: 8 beat barrage, 32 beat advance, 8 beat latch),
#          so the levels, waves and bosses - all scripted in bars - work on any of them.
# key      semitones the whole bass line is transposed by (0 = F).
# lfo      wobble speed multiplier.  fmax_g / fmax_b   filter ceiling (Hz) of the groove / barrage bass, grows each cycle.
# drive_*  distortion amount.  boom_f gun boom pitch (Hz).  sizzle gun treble.  treble master high shelf (dB).
# prog     bass root (semitones) per bar of the 8 bar advance, one row per cycle;  bar1  root of the barrage's second bar.
# pgshift  rotates the bass rhythm patterns;  kicks  kick steps (16ths) for three groove bars;  pad  pad chord (semitones).
PRESETS = {
    "hexapod_hammer": dict(title="HEXAPOD HAMMER", bpm=144, seed=20261129, key=0, lfo=1.0, fmax_g=2200, fmax_b=4200, drive_g=3.5, drive_b=6.0,
                           boom_f=36, sizzle=0.8, treble=3.0, pgshift=0, bar1=[0, 1, 0, -2],
                           prog=[[0, 0, 3, 1, 0, 0, 5, 3], [0, 5, 3, 7, 0, 5, 3, -2], [0, 0, -2, 0, 3, 3, 1, 0], [0, 3, 1, 5, 0, 7, 3, 1]],
                           kicks=[[0, 10], [0, 7, 10], [0, 10, 14]], pad=(0, 3, 7, 10), pad_gain=0.30),
    # ---- IRON DIRGE: industrial doom. 132 BPM, D#. Long reese notes that close like a slamming door, anvil stomps, chugging barrage.
    "iron_dirge": dict(style="reese", title="IRON DIRGE", bpm=132, seed=7331, key=-2, boom_f=32, sizzle=0.6, treble=2.0,
                       bar1=[0, -2, 0, 1],
                       prog=[[0, 0, -2, 0, 3, 0, -2, -4], [0, 3, 0, 5, 0, 3, -2, 0], [0, -2, 0, -4, 0, 0, 3, 1], [0, 0, 3, 5, 0, -2, -4, -2]],
                       kicks=[[0, 10], [0, 6, 10], [0, 7, 10]], pad=(0, 3, 6, 10), pad_gain=0.40,
                       bus=dict(mid=1.7, sub=0.62, drums=0.95)),
    # ---- NEON SIEGE: electronica. 140 BPM, G. Four on the floor, pumping supersaws, offbeat bass, 16th arpeggio.
    "neon_siege": dict(style="electro", title="NEON SIEGE", bpm=140, seed=5150, key=2, boom_f=40, sizzle=1.1, treble=4.0,
                       bar1=[0, 3, 5, 7],
                       prog=[[0, 0, 5, 3, 0, 7, 5, 3], [0, 3, 7, 5, 0, 3, 10, 7], [0, 5, 3, 0, 7, 5, 3, 1], [0, 7, 5, 3, 10, 7, 5, 12]],
                       kicks=[[0, 4, 8, 12]], pad=(0, 7, 12, 15), pad_gain=0.30, chord=(0, 3, 7, 10),
                       arp=[0, 2, 1, 3, 2, 0, 3, 1, 2, 3, 1, 2, 0, 3, 2, 1], duck_lead=(0.72, 0.17),
                       bus=dict(mid=1.35, sub=0.6)),
    # ---- SCRAPYARD TRAP: trap. 140 BPM, F#. 808 with slides, snare on beat 3, hi-hat rolls, cold bells.
    "scrapyard_trap": dict(style="trap", title="SCRAPYARD TRAP", bpm=140, seed=808, key=1, boom_f=38, sizzle=0.9, treble=3.0,
                           bar1=[0, 3, -2, 5],
                           prog=[[0, 0, 3, 0, -2, -2, 5, 3], [0, 3, 0, 7, 5, 3, 0, -2], [0, 0, -2, 3, 0, 0, 5, 7], [0, 3, 5, 3, 0, -2, 3, 7]],
                           kicks=[[0, 7, 10], [0, 3, 10, 14], [0, 6, 10], [0, 7, 11, 14]], pad=(0, 3, 7, 10), pad_gain=0.22,
                           duck_kick=(0.45, 0.30, 0.09), duck_lead=(0.2, 0.08),
                           bus=dict(sub=0.78, mid=1.2, drums=0.95)),
    # ---- STEEL RAIN: drum and bass. 160 BPM, F. Two-step breakbeat with ghost snares, rolling reese / neuro bass, stabs and a big pad.
    "steel_rain": dict(style="dnb", title="STEEL RAIN", bpm=160, seed=1604, key=0, boom_f=36, sizzle=0.8, treble=3.5,
                       bar1=[0, 3, 5, 0],
                       prog=[[0, 0, 3, 0, 5, 3, 0, -2], [0, 3, 5, 3, 0, 7, 5, 3], [0, 0, -2, 0, 3, 5, 3, 0], [0, 5, 3, 7, 5, 3, 0, 1]],
                       kicks=[[0, 10], [0, 10], [0, 6, 10], [0, 10, 14]], pad=(0, 3, 7, 12), pad_gain=0.32, chord=(0, 3, 7, 10),
                       duck_kick=(0.8, 0.45, 0.07), duck_lead=(0.35, 0.07),
                       bus=dict(mid=1.5, sub=0.6)),
}

_here = os.path.dirname(os.path.abspath(__file__))
_ap = argparse.ArgumentParser(description="Synthesise one track: audio (ogg + mp3) and its beat map.")
_ap.add_argument("track", choices=sorted(PRESETS), help="preset name")
_ap.add_argument("--audio-dir", default=os.path.join(_here, "..", "public", "assets", "audio"))
_ap.add_argument("--map-dir", default=os.path.join(_here, "..", "src", "data", "beatmaps"))
_args = _ap.parse_args()
TID = _args.track
P = PRESETS[TID]
KEYMUL = 2 ** (P["key"] / 12)
rng = np.random.default_rng(P["seed"])

SR = 44100
BPM = P["bpm"]
BEAT = SR * 60 / BPM
STEP = BEAT / 4                 # one 16th in samples (not a whole number: positions are rounded)
BAR = BEAT * 4
CYC_STEPS = 192                 # 12 bars * 16
NCYC = 4                        # 4 cycles = 192 beats = one pass of the track
N = int(round(CYC_STEPS * STEP * NCYC))
TAIL = SR * 4
L = N + TAIL
OUT = tempfile.mkdtemp(prefix="hexapod_synth_")  # the lossless render lives here until it is encoded


def S(step):
    return step * STEP


# ------------------------------------------------------------------ helpers
def T(d):
    return np.arange(int(d * SR)) / SR


def fade_out(x, ms=10):
    n = min(int(ms / 1000 * SR), len(x))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def place(buf, sig, pos, gain=1.0, pan=0.0):
    """mono sig -> stereo buf (2,L), constant-power pan"""
    p = int(round(pos))
    if p >= buf.shape[1]:
        return
    n = min(len(sig), buf.shape[1] - p)
    a = (pan + 1) * np.pi / 4
    buf[0, p:p + n] += sig[:n] * gain * np.cos(a) * np.sqrt(2)
    buf[1, p:p + n] += sig[:n] * gain * np.sin(a) * np.sqrt(2)


def place_st(buf, sig, pos, gain=1.0):
    p = int(round(pos))
    n = min(sig.shape[1], buf.shape[1] - p)
    buf[:, p:p + n] += sig[:, :n] * gain


def place_mono(buf, sig, pos, gain=1.0):
    p = int(round(pos))
    n = min(len(sig), len(buf) - p)
    buf[p:p + n] += sig[:n] * gain


def biquad(mode, fc, q):
    w0 = 2 * np.pi * fc / SR
    c, s = np.cos(w0), np.sin(w0)
    al = s / (2 * q)
    if mode == "lp":
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    elif mode == "hp":
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    else:  # bp, constant 0 dB peak
        b = [al, 0, -al]
    a0 = 1 + al
    return np.array(b) / a0, np.array([1, -2 * c / a0, (1 - al) / a0])


def sweep_filter(x, fc, q, mode="lp", block=64):
    """time-varying resonant biquad (coeffs updated every `block` samples)"""
    y = np.empty_like(x)
    zi = np.zeros(2)
    fcs = np.clip(np.broadcast_to(fc, x.shape), 20, SR * 0.45)
    for i in range(0, len(x), block):
        b, a = biquad(mode, fcs[i], q)
        y[i:i + block], zi = lfilter(b, a, x[i:i + block], zi=zi)
    return y


GB = sg.butter(2, [500 / (SR / 2), 16000 / (SR / 2)], "band")
RB = sg.butter(2, [160 / (SR / 2), 450 / (SR / 2)], "band")
HP2K = sg.butter(2, 2000 / (SR / 2), "high")
HP7K = sg.butter(3, 7000 / (SR / 2), "high")
SN_B = sg.butter(2, [900 / (SR / 2), 9000 / (SR / 2)], "band")
CL_B = sg.butter(2, [1200 / (SR / 2), 4500 / (SR / 2)], "band")
HP3K = sg.butter(2, 3000 / (SR / 2), "high")
HP6K = sg.butter(2, 6000 / (SR / 2), "high")


# ------------------------------------------------------------------ drums
def kick(vel=1.0):
    t = T(0.5)
    f = 44 + 175 * np.exp(-t / 0.020) + 35 * np.exp(-t / 0.11)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.20)
    click = lfilter(*HP2K, rng.standard_normal(len(t))) * np.exp(-t / 0.0025) * 0.6
    x = np.tanh(1.9 * (1.5 * body + click))
    return fade_out(x * vel, 40)


def snare(vel=1.0, pitch=1.0):
    t = T(0.45)
    tone = np.sin(2 * np.pi * np.cumsum((185 + 130 * np.exp(-t / 0.02)) * pitch) / SR) * np.exp(-t / 0.075)
    nz = lfilter(*SN_B, rng.standard_normal(len(t))) * np.exp(-t / 0.10)
    clap = np.zeros(len(t))
    for off in (0, 0.009, 0.019):
        i = int(off * SR)
        seg = lfilter(*CL_B, rng.standard_normal(len(t) - i)) * np.exp(-np.arange(len(t) - i) / SR / 0.013)
        clap[i:] += seg
    x = np.tanh(2.2 * (0.55 * tone + 1.0 * nz + 0.8 * clap))
    return fade_out(x * vel, 30)


def hat(open_=False, vel=1.0):
    t = T(0.3 if open_ else 0.06)
    nz = lfilter(*HP7K, rng.standard_normal(len(t)))
    metal = sum(np.sign(np.sin(2 * np.pi * 205.3 * r * t)) for r in (2, 3, 4.16, 5.43, 6.79, 8.21))
    metal = lfilter(*HP7K, metal) * 0.25
    x = (nz + metal) * np.exp(-t / (0.11 if open_ else 0.016))
    return fade_out(x * vel * 0.5, 8)


# ------------------------------------------------------------------ the gun
def gunshot(vel=1.0, light=False):
    t = T(0.30)
    n = len(t)
    crack = lfilter(*GB, rng.standard_normal(n)) * (np.exp(-t / 0.016) + 0.30 * np.exp(-t / 0.085))
    f = (P["boom_f"] + 105 * np.exp(-t / 0.018)) * rng.uniform(0.95, 1.06)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.075) * (0.55 if light else 1.0)
    ring = np.zeros(n)
    for fr, dc in ((1630, 0.030), (2410, 0.022), (3270, 0.014), (540, 0.05)):
        ring += np.sin(2 * np.pi * fr * rng.uniform(0.98, 1.02) * t + rng.uniform(0, 6.28)) * np.exp(-t / dc)
    ring *= 0.22
    rattle = lfilter(*RB, rng.standard_normal(n)) * np.exp(-t / 0.05) * 0.5
    sizzle = lfilter(*HP6K, rng.standard_normal(n)) * (np.exp(-t / 0.012) * 1.0 + 0.25 * np.exp(-t / 0.07))
    x = np.tanh(1.7 * (0.9 * crack + 1.25 * boom + ring + 0.5 * rattle + P["sizzle"] * sizzle))
    return fade_out(x * vel, 15)


def ping(freq):
    t = T(0.12)
    return np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.03) + 0.4 * np.sin(2 * np.pi * freq * 2.7 * t) * np.exp(-t / 0.015)


# ------------------------------------------------------------------ fx
def clank(f):
    t = T(0.35)
    y = np.zeros(len(t))
    for r, dc, a in ((1, 0.09, 1.0), (2.76, 0.06, 0.7), (5.40, 0.035, 0.5), (8.93, 0.02, 0.4)):
        y += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dc)
    thump = np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.09)
    click = lfilter(*HP2K, rng.standard_normal(len(t))) * np.exp(-t / 0.004)
    return fade_out(np.tanh(1.5 * (0.5 * y + 1.0 * thump + 0.6 * click)), 20)


def riser(dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    fc = 300 * (9000 / 300) ** (u ** 1.5)
    out = []
    for _ in range(2):
        nz = sweep_filter(rng.standard_normal(n), fc, 2.5, "bp") * 3.0
        out.append(nz)
    f = 180 * (2400 / 180) ** (u ** 2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    whine = np.sin(ph) + 0.5 * np.sin(ph * 2.01)
    env = u ** 2
    st = np.stack([(0.8 * out[0] + 0.30 * whine) * env, (0.8 * out[1] + 0.30 * whine) * env])
    return np.tanh(st)


def crash(dur=2.2):
    t = T(dur)
    st = []
    for _ in range(2):
        nz = lfilter(*HP3K, rng.standard_normal(len(t)))
        st.append(nz * (np.exp(-t / 0.55) * 0.8 + np.exp(-t / 0.05) * 0.8))
    boom = np.sin(2 * np.pi * np.cumsum(30 + 70 * np.exp(-t / 0.12)) / SR) * np.exp(-t / 0.45)
    boom = np.tanh(1.8 * boom)
    st = np.stack(st) * 0.55 + boom * 0.9
    st[:, -int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    return st


def hiss(dur=0.7):
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    fc = 7000 * (1200 / 7000) ** u
    st = np.stack([sweep_filter(rng.standard_normal(n), fc, 1.6, "bp") * 2.2 * np.exp(-t / 0.22) for _ in range(2)])
    thunk = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-t / 0.05) + 40) / SR) * np.exp(-t / 0.09)
    return np.tanh(st + 0.7 * thunk)


def pad(dur, semis=None):
    semis = P["pad"] if semis is None else semis
    n = int(dur * SR)
    lp = sg.butter(2, 1100 / (SR / 2))
    chans = []
    for _ in range(2):
        sig = np.zeros(n)
        for s in semis:
            for cents in (-13, 13):
                f = 174.61 * KEYMUL * 2 ** (s / 12) * 2 ** (cents / 1200)
                sig += saw_blep(np.full(n, f), rng.uniform())
        sig = lfilter(*lp, sig) / 8
        chans.append(sig)
    env = np.sin(np.pi * np.arange(n) / n) ** 2
    return np.stack(chans) * env


# ------------------------------------------------------------------ bass voices
def saw_blep(f, ph0):
    dt = f / SR
    ph = (ph0 + np.cumsum(dt)) % 1.0
    s = 2 * ph - 1
    m1 = ph < dt
    x = np.where(m1, ph / dt, 0)
    s -= np.where(m1, x + x - x * x - 1, 0)
    m2 = ph > 1 - dt
    x = np.where(m2, (ph - 1) / dt, 0)
    s -= np.where(m2, x * x + x + x + 1, 0)
    return s


def lfo_wave(phase, shape):
    p = phase % 1.0
    if shape == "sine":
        return 0.5 - 0.5 * np.cos(2 * np.pi * phase)
    if shape == "tri":
        return 1 - np.abs(2 * p - 1)
    if shape == "saw":
        return 1 - p       # starts open, falls closed ("bwoow")
    return p               # rising


def gate(n, a_ms=3, r_ms=10):
    env = np.ones(n)
    a, r = int(a_ms / 1000 * SR), int(r_ms / 1000 * SR)
    env[:a] = np.linspace(0, 1, a)
    env[-r:] = np.minimum(env[-r:], np.linspace(1, 0, r))
    return env


def growl(f0, dur, rate_hz, shape, fmin, fmax, q, drive, dive=False):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = np.full(n, f0)
    if dive:
        f = f * 2 ** (-np.clip((t - (dur - 0.25)) / 0.25, 0, 1))
    sig = np.zeros(n)
    for cents in (-17, -8, 0, 8, 17):
        sig += saw_blep(f * 2 ** (cents / 1200), rng.uniform())
    sig /= 5
    l = lfo_wave(rate_hz * t, shape)
    fc = fmin * (fmax / fmin) ** l
    y = sweep_filter(sig, fc, q, "lp")
    y = sweep_filter(y, fc, 0.8, "lp")
    y /= np.percentile(np.abs(y), 98) + 1e-9
    y = resample_poly(np.tanh(drive * resample_poly(y, 2, 1)), 1, 2)    # 2x oversampled distortion
    f2 = 350 * (2200 / 350) ** (1 - l)                                    # vowel / formant morph
    y = 0.55 * y + 0.9 * sweep_filter(y, f2, 3.0, "bp")
    y /= np.percentile(np.abs(y), 98) + 1e-9
    return y * 0.8 * gate(n)


def sub_note(f0, dur, dive=False):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = np.full(n, f0)
    if dive:
        f = f * 2 ** (-np.clip((t - (dur - 0.25)) / 0.25, 0, 1))
    y = np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / SR)) / np.tanh(1.8)
    y = lfilter(*sg.butter(2, 220 / (SR / 2)), y)
    return y * gate(n, 5, 15)


def fm_metal(f0, dur, rate_hz, shape):
    n = int(dur * SR)
    t = np.arange(n) / SR
    l = lfo_wave(rate_hz * t, shape)
    ph = 2 * np.pi * np.cumsum(np.full(n, f0)) / SR
    y = np.sin(ph + (1.0 + 5.0 * l) * np.sin(ph * 1.5))
    y = np.tanh(3 * y)
    y = lfilter(*sg.butter(2, 250 / (SR / 2), "high"), y)
    y = lfilter(*sg.butter(2, 6000 / (SR / 2)), y)
    return y * 0.7 * gate(n)


# ------------------------------------------------------------------ buffers
drums = np.zeros((2, L)); guns = np.zeros((2, L)); fx = np.zeros((2, L))
mid = np.zeros(L); sub = np.zeros(L); fmb = np.zeros(L)
lead = np.zeros((2, L))                      # arps, chords and bells (the non-dubstep styles)
kick_steps, gun_steps = [], []


def add_bass(step0, nsteps, semi, cpb, shape, c, mode, dive=False):
    pos = S(step0)
    dur = (nsteps * STEP) / SR - 0.004
    rate = cpb * BPM / 60 * P.get("lfo", 1.0)
    fm, fs = 87.31 * KEYMUL * 2 ** (semi / 12), 43.65 * KEYMUL * 2 ** (semi / 12)
    if mode == "groove":
        fmin, fmax, q, drv = 130, P["fmax_g"] + 260 * c, 5.0, P["drive_g"]
    elif mode == "barrage":
        fmin, fmax, q, drv = 220, P["fmax_b"] + 300 * c, 6.0, P["drive_b"]
    else:
        fmin, fmax, q, drv = 100, 3500, 6.0, 4.0
    gm = {"groove": 0.75, "barrage": 1.0, "latch": 0.7}[mode]
    place_mono(mid, growl(fm, dur, rate, shape, fmin, fmax, q, drv, dive), pos, gm)
    place_mono(sub, sub_note(fs, dur, dive), pos, gm)
    if mode == "barrage":
        place_mono(fmb, fm_metal(fm * 2, dur, rate, shape), pos)


# (start_step, len_steps, semitone_offset, lfo_cycles_per_beat, shape)
PG = [
    [(0, 6, 0, 1, "sine"), (6, 2, 0, 3, "tri"), (8, 4, 0, 2, "saw"), (12, 2, 3, 4, "tri"), (14, 2, 0, 2, "saw")],
    [(0, 3, 0, 2, "saw"), (3, 3, 0, 3, "tri"), (6, 2, 5, 2, "saw"), (8, 6, 0, 1.5, "sine"), (14, 2, 3, 4, "tri")],
    [(0, 8, 0, 1, "tri"), (8, 2, 0, 2, "saw"), (10, 2, 3, 2, "saw"), (12, 4, 0, 3, "tri")],
    [(0, 2, 0, 2, "saw"), (2, 4, 0, 2, "sine"), (6, 2, 0, 4, "tri"), (8, 8, 0, 1, "sine")],
]
PROGS = [[0, 0, 3], [0, 5, 3], [0, 0, -2], [0, 3, 1], [0, 0, 5], [0, 7, 3], [0, 1, 0], [0, 3, 5]]
BAR1_ROOT = P["bar1"]
KICK_G = P["kicks"]

def latch(b, c):
    """bars 10-11: LATCH (6 clamps -> riser -> roll -> 1/16 silence -> BARRAGE). Shared by every style: the gameplay hangs on it."""
    o = b + 160
    for k in (0, 4, 8, 12, 16, 20, 24):
        place(drums, kick(), S(o + k), 1.0); kick_steps.append(o + k)
    for i, st in enumerate((0, 4, 8, 12, 16, 20)):
        place(drums, clank([380, 420, 470, 520, 585, 650][i]), S(o + st), 0.9, [-0.6, 0.6, -0.4, 0.4, -0.2, 0.2][i])
    for i, st in enumerate((24, 26, 28, 29, 30)):
        place(drums, snare(0.65 + 0.1 * i, 1.0 + 0.1 * i), S(o + st), 1.0)
    for st in range(0, 31, 2):
        place(drums, hat(False, 0.6 + 0.015 * st), S(o + st), 0.6, 0.2 if st % 4 else -0.2)
    place_st(fx, riser(31 * STEP / SR), S(o), 0.9)
    add_bass(o, 28, 0, 1 / 7, "rsaw", c, "latch")


PROG8 = P["prog"]
# ------------------------------------------------------------------ voices for the non-dubstep styles
STYLE = P.get("style", "dubstep")


def nf(semi, base=87.31):
    """frequency of `semi` semitones above the track's root (base = F2 by default), in the track's key"""
    return base * KEYMUL * 2 ** (semi / 12)


def clap(vel=1.0, bright=1.0):
    t = T(0.30)
    x = np.zeros(len(t))
    for off, dc in ((0, 0.010), (0.011, 0.010), (0.022, 0.012), (0.034, 0.085)):
        i = int(off * SR)
        x[i:] += lfilter(*CL_B, rng.standard_normal(len(t) - i)) * np.exp(-np.arange(len(t) - i) / SR / dc)
    return fade_out(np.tanh(2.0 * bright * x) * vel, 20)


def rim(vel=1.0):
    t = T(0.08)
    y = (np.sin(2 * np.pi * 1650 * t) + 0.6 * np.sin(2 * np.pi * 2450 * t)) * np.exp(-t / 0.008)
    y += lfilter(*HP3K, rng.standard_normal(len(t))) * np.exp(-t / 0.004) * 0.5
    return fade_out(np.tanh(1.5 * y) * vel, 5)


def bass808(f0, dur, glide=None, drive=2.8):
    """tuned 808: sine with a pitch-drop click, optional slide to `glide` Hz, saturated so it still speaks on small speakers"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + 0.8 * np.exp(-t / 0.010))
    if glide is not None:
        f = f * (glide / f0) ** np.clip((t - 0.12 * dur) / (0.25 * dur + 1e-6), 0, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    amp = np.minimum(1, t / 0.003) * np.exp(-t / (0.35 + 0.9 * dur))
    y = np.tanh(drive * (np.sin(ph) + 0.18 * np.sin(2 * ph + 0.6)) * amp) / np.tanh(drive)
    y *= np.clip((dur - t) / 0.02, 0, 1)
    return lfilter(*sg.butter(2, 5000 / (SR / 2)), y) * 0.95


def pluck(f, dur, bright=1.0, decay=0.14):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = 0.5 * (saw_blep(np.full(n, f * 2 ** (-7 / 1200)), rng.uniform()) + saw_blep(np.full(n, f * 2 ** (7 / 1200)), rng.uniform()))
    y = sweep_filter(sig, 350 + 6000 * bright * np.exp(-t / 0.07), 1.6, "lp", block=32)
    return y * np.exp(-t / decay) * gate(n, 1, 12)


def bass_pluck(f, dur, bright=1.0):
    """short saw + square bass note with a snapping filter envelope (electro offbeat / rolling bass)"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = saw_blep(np.full(n, f), rng.uniform()) + 0.6 * saw_blep(np.full(n, f * 1.006), rng.uniform()) + 0.4 * np.sign(np.sin(2 * np.pi * f * t))
    y = sweep_filter(sig, 200 + 2600 * bright * np.exp(-t / 0.12), 2.5, "lp", block=32)
    y = np.tanh(2.2 * y / (np.percentile(np.abs(y), 98) + 1e-9))
    return y * 0.7 * gate(n, 2, 10)


def bell(f, dur, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t / 0.18) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t / 0.45)
    y += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.25)
    return y * vel * gate(n, 1, 20)


def supersaw(semis, dur, base, bright=3800, atk=0.01, level=0.05):
    """stereo chord of detuned saws (5 per note, different phases per channel)"""
    n = int(dur * SR)
    lp = sg.butter(2, bright / (SR / 2))
    ch = []
    for _ in range(2):
        sig = np.zeros(n)
        for s_ in semis:
            for cents in (-24, -12, 0, 12, 24):
                sig += saw_blep(np.full(n, base * 2 ** (s_ / 12) * 2 ** (cents / 1200)), rng.uniform())
        ch.append(lfilter(*lp, sig) * level)
    i = np.arange(n)
    return np.stack(ch) * np.minimum(1, i / (atk * SR)) * np.minimum(1, (n - i) / (0.03 * SR))


def kick_at(step, vel=1.0):
    place(drums, kick(vel), S(step), 1.0)
    kick_steps.append(step)


def guns_barrage(b):
    """the sustained machine-gun of bars 0-1: the same shots in every style (the beat map's `raid` pattern is written for them)"""
    place_st(fx, crash(), S(b), 0.85)
    for bar in (0, 1):
        o = b + bar * 16
        shots = [(s_, False) for s_ in range(16)] if bar == 0 else \
                [(s_, False) for s_ in range(12)] + [(12 + 0.5 * i, True) for i in range(8)]
        for s_, light in shots:
            v = 1.0 if (s_ % 4 == 0 and not light) else 0.88
            place(guns, gunshot(v, light), S(o + s_), 0.95, rng.uniform(-0.12, 0.12))
            gun_steps.append(o + s_)
        for s_ in range(2, 16, 4):
            place(fx, ping(rng.uniform(3000, 5200)), S(o + s_ + 0.5), 0.12, rng.uniform(-0.8, 0.8))


def beds(b, c):
    """riser into the advance + the pad bed (every style, so the cycle always opens the same way)"""
    place_st(fx, hiss(), S(b + 32), 0.6)
    for half in (0, 1):
        place_st(fx, pad(4 * 16 * STEP / SR, P["pad"]), S(b + 32 + half * 64), P["pad_gain"])


# ------------------------------------------------------------------ ELECTRO  (neon_siege)
def arrange_electro(c):
    b = c * CYC_STEPS
    guns_barrage(b)
    CH, ARP = P["chord"], P["arp"]
    for bar in (0, 1):                                              # barrage: four on the floor, clap, rolling 16th bass, a chord hit
        o = b + bar * 16
        root = 0 if bar == 0 else P["bar1"][c]
        for k in (0, 4, 8, 12):
            kick_at(o + k)
        for sn in (4, 12):
            place(drums, clap(0.9), S(o + sn), 0.9)
        for s_ in range(16):
            place(drums, hat(s_ % 4 == 2, 0.9 if s_ % 2 == 0 else 0.6), S(o + s_), 0.5 if s_ % 4 == 2 else 0.38, -0.3 if s_ % 2 else 0.3)
            place_mono(mid, bass_pluck(nf(root + (12 if s_ % 4 == 3 else 0)), STEP / SR * 0.9, 1.0), S(o + s_), 0.8)
        place_mono(sub, sub_note(nf(root, 43.65), 16 * STEP / SR - 0.004), S(o), 0.9)
        place_st(lead, supersaw([root + x for x in CH], 6 * STEP / SR, nf(0, 174.61)), S(o), 0.7)
    beds(b, c)
    for bar in range(2, 10):                                        # advance: house groove, offbeat bass, ping-pong arp, pumping chords
        o = b + bar * 16
        root = PROG8[c][bar - 2]
        for k in (0, 4, 8, 12):
            kick_at(o + k)
        for sn in (4, 12):
            place(drums, clap(0.85), S(o + sn), 0.85)
        for s_ in (2, 6, 10, 14):
            place(drums, hat(True, 0.9), S(o + s_), 0.55, 0.25 if (s_ // 4) % 2 else -0.25)
        if c >= 1 or bar >= 4:
            for s_ in range(0, 16, 2):
                place(drums, hat(False, 0.5), S(o + s_), 0.30, rng.uniform(-0.5, 0.5))
        place_mono(sub, sub_note(nf(root, 43.65), 16 * STEP / SR - 0.004), S(o), 0.9)
        for s_ in (2, 6, 10, 14):
            place_mono(mid, bass_pluck(nf(root), 2 * STEP / SR, 1.0), S(o + s_), 0.85)
        if c >= 1 or bar >= 3:
            for s_ in range(16):
                semi = root + CH[ARP[s_] % len(CH)] + (12 if s_ % 8 >= 4 else 0)
                place(lead, pluck(nf(semi, 349.23), 1.6 * STEP / SR, 1.0, 0.11 + 0.02 * c), S(o + s_), 0.22 + 0.03 * c, -0.55 if s_ % 2 == 0 else 0.55)
        if bar >= 6:
            place_st(lead, supersaw([root + x for x in CH[:3]], 16 * STEP / SR, nf(0, 174.61), 3000 + 500 * c, 0.02, 0.045), S(o), 0.8)
    latch(b, c)


# ------------------------------------------------------------------ TRAP  (scrapyard_trap)
TRAP808 = [  # (start step, length, semitones above the bar root, slide-to semitones or None)
    [(0, 7, 0, None), (7, 3, 0, None), (10, 6, 0, 3)],
    [(0, 4, 0, None), (4, 4, 7, None), (8, 8, 0, -5)],
    [(0, 10, 0, None), (10, 2, 0, None), (12, 4, 3, 0)],
    [(0, 6, 0, None), (6, 2, 0, None), (8, 4, 5, None), (12, 4, 3, 0)],
]
TRAP_MOTIF = [[(0, 12, 3.0), (3, 15, 2.0), (6, 12, 2.0), (10, 7, 4.0)], [(0, 15, 3.0), (4, 12, 2.0), (7, 10, 2.0), (11, 7, 4.0)]]


def trap_hats(o, k):
    """hi-hats: 8ths with 16th ghosts, a 32nd roll at the end of odd bars, a triplet roll in the turn-around bars"""
    for s_ in range(16):
        place(drums, hat(False, 1.0 if s_ % 2 == 0 else 0.55), S(o + s_), 0.78 if s_ % 2 == 0 else 0.42, 0.3 if (s_ // 2) % 2 else -0.3)
    place(drums, hat(True, 0.9), S(o + (6 if k % 2 == 0 else 14)), 0.55, 0.0)
    if k % 2 == 1:
        for i in range(4):
            place(drums, hat(False, 0.5 + 0.12 * i), S(o + 14 + 0.5 * i), 0.7, rng.uniform(-0.4, 0.4))
    if k in (3, 7):
        for i in range(6):
            place(drums, hat(False, 0.45 + 0.1 * i), S(o + 10 + i * 2 / 3), 0.7, rng.uniform(-0.4, 0.4))


def arrange_trap(c):
    b = c * CYC_STEPS
    guns_barrage(b)
    for bar in (0, 1):                                              # barrage: kick/snare, 32nd hats, a gliding 808
        o = b + bar * 16
        root = 0 if bar == 0 else P["bar1"][c]
        for k in ([0, 6, 10] if bar == 0 else [0, 6, 11]):
            kick_at(o + k)
        place(drums, snare(1.0, 1.1), S(o + 8), 1.0)
        place(drums, clap(0.8), S(o + 8), 0.7)
        for i in range(32):
            place(drums, hat(False, 0.4 + 0.5 * i / 31), S(o + 0.5 * i), 0.55, rng.uniform(-0.4, 0.4))
        for st, ln, off, gl in ([(0, 8, 0, None), (8, 8, 0, 5)] if bar == 0 else [(0, 6, 0, None), (6, 2, 0, None), (8, 8, 0, -3)]):
            place_mono(sub, bass808(nf(root + off, 43.65), ln * STEP / SR - 0.004, None if gl is None else nf(root + gl, 43.65)), S(o + st), 1.0)
    beds(b, c)
    for bar in range(2, 10):                                        # advance: half-time trap
        o = b + bar * 16
        k = bar - 2
        root = PROG8[c][k]
        for kk in P["kicks"][(k + c) % 4]:
            kick_at(o + kk, 0.9)
        place(drums, snare(0.9, 1.1), S(o + 8), 1.0)
        place(drums, clap(0.9), S(o + 8), 0.8)
        if k % 4 == 3:                                              # snare roll into the next phrase
            for i, st in enumerate((12, 13, 14, 14.5, 15, 15.5)):
                place(drums, snare(0.45 + 0.1 * i, 1.0 + 0.08 * i), S(o + st), 0.8)
        trap_hats(o, k)
        for st, ln, off, gl in TRAP808[(c + k) % 4]:
            place_mono(sub, bass808(nf(root + off, 43.65), ln * STEP / SR - 0.004, None if gl is None else nf(root + gl, 43.65)), S(o + st), 1.0)
        if c >= 1 or bar >= 4:                                      # cold bell motif
            for st, off, ln in TRAP_MOTIF[k % 2]:
                place(lead, bell(nf(root + off, 349.23), ln * STEP / SR), S(o + st), 0.20, rng.uniform(-0.5, 0.5))
        if c >= 2 and k % 2 == 1:                                    # echo of the motif an octave up in the later cycles
            for st, off, ln in TRAP_MOTIF[k % 2][:2]:
                place(lead, bell(nf(root + off + 12, 349.23), 2 * STEP / SR), S(o + st + 8), 0.10, rng.uniform(-0.7, 0.7))
    latch(b, c)


# ------------------------------------------------------------------ REESE  (iron_dirge)
REESE_V = [  # (start step, length, semitone offset)
    [(0, 16, 0)], [(0, 8, 0), (8, 8, 3)], [(0, 6, 0), (6, 2, 0), (8, 8, -2)], [(0, 12, 0), (12, 4, 5)],
]


def reese_note(step, ln, semi, c, shape="saw"):
    dur = ln * STEP / SR - 0.004
    rate = BPM / 60 * 4 / ln * 0.5                                   # about half a filter sweep per note: it opens, then slams shut
    fm = nf(semi)
    place_mono(mid, growl(fm, dur, rate, shape, 110, 1300 + 250 * c, 3.0, 5.0), S(step), 0.8)
    place_mono(sub, sub_note(nf(semi, 43.65), dur), S(step), 0.9)


def arrange_reese(c):
    b = c * CYC_STEPS
    guns_barrage(b)
    for bar in (0, 1):                                              # barrage: stomping kicks, anvils, chugged power-notes
        o = b + bar * 16
        root = 0 if bar == 0 else P["bar1"][c]
        for k in ([0, 8, 10] if bar == 0 else [0, 8, 11]):
            kick_at(o + k)
        for sn in (4, 12):
            place(drums, snare(0.85, 0.85), S(o + sn), 1.0)
        place_st(fx, np.stack([clank(110)] * 2), S(o), 0.5)
        for g, semi in enumerate((root, root, root + 3, root - 2)):
            for j in (0, 1, 2):
                st = o + g * 4 + j
                place_mono(mid, growl(nf(semi), 0.8 * STEP / SR, 0.0, "saw", 160, 1700, 4.0, 6.0), S(st), 0.85)
        place_mono(sub, sub_note(nf(root, 43.65), 16 * STEP / SR - 0.004), S(o), 0.9)
    beds(b, c)
    for bar in range(2, 10):                                        # advance: slow stomp under long reese notes
        o = b + bar * 16
        k = bar - 2
        root = PROG8[c][k]
        for kk in KICK_G[k % 3]:
            kick_at(o + kk)
        place(drums, snare(0.9, 0.8), S(o + 8), 1.0)
        place_st(fx, np.stack([clank(150)] * 2), S(o + 8), 0.45)
        for s_ in range(0, 16, 2):
            place(drums, hat(False, 0.5), S(o + s_), 0.30, -0.3 if (s_ // 2) % 2 == 0 else 0.3)
        for s_ in (4, 14):
            place_st(fx, np.stack([clank(rng.uniform(850, 1250))] * 2), S(o + s_), 0.12)
        for j, (st, ln, off) in enumerate(REESE_V[(k + c) % 4]):
            reese_note(o + st, ln, root + off, c, "saw" if j % 2 == 0 else "sine")
    latch(b, c)


# ------------------------------------------------------------------ DRUM AND BASS  (steel_rain)
NEURO_V = [
    [(0, 6, 0, 1.0, "saw"), (6, 2, 0, 3.0, "tri"), (8, 4, 3, 1.5, "saw"), (12, 2, 0, 2.0, "tri"), (14, 2, -2, 3.0, "saw")],
    [(0, 4, 0, 1.5, "saw"), (4, 4, 0, 2.0, "tri"), (8, 8, 5, 0.75, "sine")],
    [(0, 8, 0, 0.75, "saw"), (8, 2, 3, 1.5, "tri"), (10, 2, 5, 1.5, "tri"), (12, 4, 0, 2.5, "saw")],
    [(0, 3, 0, 1.5, "saw"), (3, 3, 0, 1.5, "saw"), (6, 2, 0, 2.0, "tri"), (8, 4, -2, 1.5, "saw"), (12, 4, 0, 0.75, "sine")],
]


def dnb_drums(o, kicks, fill=False, hats=True):
    for kk in kicks:
        kick_at(o + kk, 0.95)
    place(drums, snare(0.95, 1.0), S(o + 4), 1.0)
    place(drums, snare(0.95, 1.0), S(o + 12), 1.0)
    for g, v in ((7, 0.28), (9, 0.22), (15, 0.30)):                  # ghost snares: the swing of the break
        place(drums, snare(v, 1.15), S(o + g), 0.8)
    if fill:
        for i, st in enumerate((13, 14, 14.5, 15, 15.5)):
            place(drums, snare(0.4 + 0.1 * i, 1.0 + 0.06 * i), S(o + st), 0.8)
    if hats:
        for s_ in range(0, 16, 2):
            place(drums, hat(s_ % 8 == 6, 0.9 if s_ % 4 == 0 else 0.65), S(o + s_), 0.6 if s_ % 4 == 0 else 0.45, 0.3 if (s_ // 2) % 2 else -0.3)


def arrange_dnb(c):
    b = c * CYC_STEPS
    guns_barrage(b)
    for bar in (0, 1):                                              # barrage: two-step doubled up, 16th hats, a rolling reese
        o = b + bar * 16
        root = 0 if bar == 0 else P["bar1"][c]
        dnb_drums(o, [0, 10] if bar == 0 else [0, 8, 11], hats=False)
        for s_ in range(16):
            place(drums, hat(s_ % 4 == 2, 0.9 if s_ % 2 == 0 else 0.6), S(o + s_), 0.45, 0.3 if s_ % 2 else -0.3)
        for s_ in range(0, 16, 2):
            semi = root + (12 if s_ in (6, 14) else 0)
            place_mono(mid, growl(nf(semi), 1.6 * STEP / SR, 0.0, "saw", 200, 2600, 4.5, 6.0), S(o + s_), 0.85)
        place_mono(sub, sub_note(nf(root, 43.65), 16 * STEP / SR - 0.004), S(o), 0.9)
    beds(b, c)
    CH = P["chord"]
    for bar in range(2, 10):                                        # advance: rolling two-step, neuro bass, stabs
        o = b + bar * 16
        k = bar - 2
        root = PROG8[c][k]
        dnb_drums(o, P["kicks"][k % 4], fill=(k % 4 == 3))
        if c >= 1 or bar >= 4:
            for s_ in range(1, 16, 2):
                place(drums, hat(False, 0.4), S(o + s_), 0.22, rng.uniform(-0.5, 0.5))
        for st, ln, off, cpb, shp in NEURO_V[(k + c) % 4]:
            dur = ln * STEP / SR - 0.004
            place_mono(mid, growl(nf(root + off), dur, cpb * BPM / 60, shp, 140, 2800 + 350 * c, 5.0, 5.0), S(o + st), 0.8)
            place_mono(sub, sub_note(nf(root + off, 43.65), dur), S(o + st), 0.9)
            if c >= 2:
                place_mono(fmb, fm_metal(nf(root + off) * 2, dur, cpb * BPM / 60, shp), S(o + st), 0.5)
        if bar >= 4:
            for s_ in (6, 14):
                place_st(lead, supersaw([root + x for x in CH[:3]], 2 * STEP / SR, nf(0, 174.61), 2600, 0.004, 0.04), S(o + s_), 0.6)
    latch(b, c)


ARRANGE = {"electro": arrange_electro, "trap": arrange_trap, "reese": arrange_reese, "dnb": arrange_dnb}

for c in range(NCYC):
    b = c * CYC_STEPS
    if STYLE != "dubstep":
        ARRANGE[STYLE](c)
        continue

    # ---- bars 0-1 : BARRAGE (3.33 s of sustained fire, starts exactly on the 20 s grid)
    place_st(fx, crash(), S(b), 0.85)
    for bar in (0, 1):
        o = b + bar * 16
        for k in ([0, 8, 10] if bar == 0 else [0, 8, 11]):
            place(drums, kick(), S(o + k), 1.0); kick_steps.append(o + k)
        for sn in (4, 12):
            place(drums, snare(0.85), S(o + sn), 1.0)
        for s_ in range(0, 16, 2):                                   # bright hats ride over the guns
            place(drums, hat(s_ in (6, 14), 0.9), S(o + s_), 0.5, -0.3 if (s_ // 2) % 2 == 0 else 0.3)
        shots = [(s_, False) for s_ in range(16)] if bar == 0 else \
                [(s_, False) for s_ in range(12)] + [(12 + 0.5 * i, True) for i in range(8)]
        for s_, light in shots:
            v = 1.0 if (s_ % 4 == 0 and not light) else 0.88
            place(guns, gunshot(v, light), S(o + s_), 0.95, rng.uniform(-0.12, 0.12))
            gun_steps.append(o + s_)
        for s_ in range(2, 16, 4):
            place(fx, ping(rng.uniform(3000, 5200)), S(o + s_ + 0.5), 0.12, rng.uniform(-0.8, 0.8))
    for i, off in enumerate([0, 0, 0, 3, 0, 0, 5, 3]):
        add_bass(b + 2 * i, 2, off, 2, "saw", c, "barrage")
    r1 = BAR1_ROOT[c]
    for i, off in enumerate([0, 0, 3, 0, 5, 3]):
        add_bass(b + 16 + 2 * i, 2, r1 + off, 2, "saw", c, "barrage")
    for i, off in enumerate([0, 0, 1, 1]):
        add_bass(b + 28 + i, 1, r1 + off, 4, "saw", c, "barrage")

    # ---- bars 2-9 : STOMP groove (half-time), 13.33 s
    place_st(fx, hiss(), S(b + 32), 0.6)
    for half in (0, 1):
        place_st(fx, pad(4 * 16 * STEP / SR), S(b + 32 + half * 64), P["pad_gain"])
    for bar in range(2, 10):
        o = b + bar * 16
        for k in KICK_G[(bar - 2) % 3]:
            place(drums, kick(), S(o + k), 1.0); kick_steps.append(o + k)
        place(drums, snare(0.95), S(o + 8), 1.0)
        for s_ in range(0, 16, 2):
            pan = -0.3 if (s_ // 2) % 2 == 0 else 0.3
            opn = s_ == (6 if bar % 2 else 14)
            place(drums, hat(opn, 1.0 if s_ % 4 == 0 else 0.7), S(o + s_), 0.8 if s_ % 4 == 0 else 0.65, pan)
        if c >= 1 or bar >= 6:
            for s_ in (3, 7, 11, 15):
                place(drums, hat(False, 0.5), S(o + s_), 0.28, rng.uniform(-0.6, 0.6))
        root = PROG8[c][bar - 2]
        segs = PG[(c + bar + P["pgshift"]) % 4]
        for j, (st, ln, off, cpb, shp) in enumerate(segs):
            add_bass(o + st, ln, root + off, cpb, shp, c, "groove", dive=(bar == 9 and j == len(segs) - 1))

    # ---- bars 10-11 : LATCH
    latch(b, c)

# ------------------------------------------------------------------ sidechain
duck_sub, duck_mid, duck_lead = np.ones(L), np.ones(L), np.ones(L)
DK = P.get("duck_kick", (0.92, 0.55, 0.14))          # sidechain depth on the sub / mids and its release time (s) for kicks
DL = P.get("duck_lead", (0.4, 0.12))                 # the same for the lead bus (the pump of the electro chords)


def trig(step, d_sub, d_mid, tau, d_lead=0.0, tau_lead=0.1):
    p = int(round(S(step)))
    m = min(int(tau * 6 * SR), L - p)
    tt = np.arange(m) / SR
    e = np.exp(-tt / tau) * np.minimum(1, tt / 0.002)
    duck_sub[p:p + m] = np.minimum(duck_sub[p:p + m], 1 - d_sub * e)
    duck_mid[p:p + m] = np.minimum(duck_mid[p:p + m], 1 - d_mid * e)
    if d_lead:
        ml = min(int(tau_lead * 6 * SR), L - p)
        el = np.exp(-np.arange(ml) / SR / tau_lead) * np.minimum(1, np.arange(ml) / SR / 0.002)
        duck_lead[p:p + ml] = np.minimum(duck_lead[p:p + ml], 1 - d_lead * el)


for s in kick_steps:
    trig(s, DK[0], DK[1], DK[2], DL[0] if STYLE != "dubstep" else 0.0, DL[1])
for s in gun_steps:
    trig(s, 0.60, 0.30, 0.045)


def widen(x):
    h = lfilter(*sg.butter(2, 500 / (SR / 2), "high"), x)
    d1, d2 = int(0.011 * SR), int(0.017 * SR)
    return np.stack([x + 0.35 * np.concatenate([np.zeros(d1), h[:-d1]]),
                     x + 0.35 * np.concatenate([np.zeros(d2), h[:-d2]])])


# ------------------------------------------------------------------ buses
f32 = lambda a: np.ascontiguousarray(a, dtype=np.float32)

drum_bus = Pedalboard([HighpassFilter(25), HighShelfFilter(8000, 2.0), Compressor(-14, 3, 8, 90), Reverb(room_size=0.2, damping=0.6, wet_level=0.07, dry_level=1.0)])
gun_bus = Pedalboard([HighpassFilter(40), Compressor(-16, 3, 3, 60), Reverb(room_size=0.4, damping=0.5, wet_level=0.16, dry_level=1.0), HighShelfFilter(5000, 4.0)])
mid_bus = Pedalboard([HighpassFilter(80), LowpassFilter(13000), PeakFilter(1000, 2.0, 1.0), Compressor(-18, 4, 2, 60)])
fx_bus = Pedalboard([Reverb(room_size=0.6, damping=0.5, wet_level=0.25, dry_level=1.0)])

mid_st = mid_bus(f32(widen(mid * duck_mid + 0.45 * fmb * duck_mid)), SR)
sub_m = sub * duck_sub
sub_st = np.stack([sub_m, sub_m])
G = dict(drums=0.9, guns=1.3, mid=1.5, sub=0.55, fx=0.8)
G.update(P.get("bus", {}))
buses = [
    drum_bus(f32(drums), SR) * G["drums"],
    gun_bus(f32(guns), SR) * G["guns"],
    mid_st * G["mid"],
    f32(sub_st) * G["sub"],
    fx_bus(f32(fx), SR) * G["fx"],
]
if STYLE != "dubstep":
    lead_bus = Pedalboard([HighpassFilter(160), Delay(delay_seconds=0.75 * 60 / BPM, feedback=0.32, mix=0.28),
                           Reverb(room_size=0.5, damping=0.5, wet_level=0.2, dry_level=1.0), Compressor(-18, 3, 5, 80)])
    buses.append(lead_bus(f32(lead * duck_lead), SR) * G.get("lead", 1.0))


def fold(x):
    out = x[:, :N].copy()
    out[:, :L - N] += x[:, N:L]
    return out


mix = sum(fold(b_) for b_ in buses)
# hard "everything cuts out" gap on the last 16th of every cycle (pre-drop silence)
gate_arr = np.ones(N)
ramp = int(0.004 * SR)
for c in range(NCYC):
    s0, e0 = int(round(S(c * CYC_STEPS + CYC_STEPS - 1))), int(round(S(c * CYC_STEPS + CYC_STEPS)))
    gate_arr[s0:s0 + ramp] = np.linspace(1, 0, ramp)
    gate_arr[s0 + ramp:min(e0, N)] = 0
mix = mix * gate_arr
mix = mix / np.percentile(np.abs(mix), 99.9) * 0.7                           # level before master
mix = np.tanh(0.9 * mix) / np.tanh(0.9)                                      # gentle glue
master = Pedalboard([HighpassFilter(28), Compressor(-12, 2.2, 15, 140), LowShelfFilter(60, 1.0), HighShelfFilter(7000, P["treble"]), Limiter(-3.0, 80)])
final = master(f32(mix), SR)
final = final * (10 ** (-1.0 / 20) / np.max(np.abs(final)))                  # true ceiling: -1 dBFS
peak = float(np.max(np.abs(final)))
print("peak dBFS: %.2f  length: %.3f s" % (20 * np.log10(peak), N / SR))

# ------------------------------------------------------------------ export
wav = f"{OUT}/{TID}.wav"
sf.write(wav, final.T, SR, subtype="PCM_24")
os.makedirs(_args.audio_dir, exist_ok=True)
os.makedirs(_args.map_dir, exist_ok=True)
for codec, ext, extra in (("libvorbis", "ogg", ["-q:a", "6"]), ("libmp3lame", "mp3", ["-b:a", "320k"])):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", codec, *extra, "-metadata", f"title={P['title']}",
                    os.path.join(_args.audio_dir, f"{TID}.{ext}")], check=True)
os.remove(wav)
os.rmdir(OUT)

# The beat map: times are in BEATS, so it is the same for every tempo. Raid fire = 16ths for 7 beats, then 32nds on the last.
raid = [i * 0.25 for i in range(28)] + [7 + i * 0.125 for i in range(8)]
beatmap = {
    "id": TID, "title": P["title"],
    "_comment": "Written by tools/synth_track.py. All times are in BEATS. A cycle is 48 beats (12 bars) and repeats through the track. Section boundaries must fall on bar lines.",
    "bpm": BPM, "beatsPerBar": 4, "lengthBeats": 192, "startBeat": 8, "cycleBeats": 48, "telegraphBeats": 4,
    "sections": [
        {"name": "barrage", "mode": "barrage", "fromBeat": 0, "toBeat": 8, "pattern": "raid", "accents": [0, 1, 2, 3]},
        {"name": "advance", "mode": "move", "fromBeat": 8, "toBeat": 40, "accents": [0, 2]},
        {"name": "latch", "mode": "latch", "fromBeat": 40, "toBeat": 48, "accents": [0, 1, 2, 3]},
    ],
    "patterns": {"raid": raid},
}
with open(os.path.join(_args.map_dir, f"{TID}.json"), "w") as fh:
    json.dump(beatmap, fh, indent=1)
print(f"{TID}: {BPM} BPM, {N / SR:.3f} s, peak {20 * np.log10(peak):.2f} dBFS -> {_args.audio_dir}")
