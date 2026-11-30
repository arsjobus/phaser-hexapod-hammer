#!/usr/bin/env python3
"""Generates every sprite sheet / texture for HEXAPOD HAMMER (all original, drawn pixel by pixel in code).
Run from project root:  python3 tools/gen_assets.py     (requires: pip install pillow)
Edit the drawing functions here, re-run, refresh the browser."""
import math, random, os
from PIL import Image, ImageDraw

random.seed(7)
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets")
os.makedirs(OUT, exist_ok=True)
C = lambda r, g, b, a=255: (r, g, b, a)
K, S1, S2, S3, S4 = C(14, 14, 22), C(34, 38, 52), C(66, 74, 94), C(120, 132, 158), C(176, 188, 208)
O1, O2, R1, Y1, WH = C(255, 150, 40), C(196, 86, 30), C(255, 56, 70), C(255, 224, 90), C(255, 255, 255)
CLEAR = (0, 0, 0, 0)


def new(w, h):
    im = Image.new("RGBA", (w, h), CLEAR)
    return im, ImageDraw.Draw(im)


def sheet(frames, path):
    w, h = frames[0].size
    im = Image.new("RGBA", (w * len(frames), h), CLEAR)
    for i, f in enumerate(frames):
        im.paste(f, (i * w, 0))
    im.save(os.path.join(OUT, path))


def pt(d, x, y, c):
    d.point((int(x), int(y)), fill=c)


# ---------------------------------------------------------------- hexapod (48x32, feet on row 29)
def hexapod(phase, mode="walk"):
    im, d = new(48, 32)
    drop = 3 if mode == "latch" else 0
    hy = 19 + drop

    def legs(side):
        col = (S3 if side == 0 else S1)
        joint = (O1 if side == 0 else O2)
        for i in range(3):
            hx = (16 + i * 8) if side == 0 else (20 + i * 8)
            ph = phase + math.pi * ((i + side) % 2)
            if mode == "walk":
                fx = hx - 7 * math.cos(ph)
                lift = 5 * max(0, math.sin(ph))
            elif mode == "latch":
                fx = hx + (hx - 24) * 0.8 + (2 if side else -2)
                lift = 0
            else:
                fx = hx + (-1 if side == 0 else 1)
                lift = 0
            fy = 29 - lift
            kx = (hx + fx) / 2 + (hx - 24) * 0.45
            ky = 22 - lift * 0.5 + (2 if mode == "latch" else 0)
            d.line([(hx, hy), (kx, ky)], fill=col)
            d.line([(kx, ky), (fx, fy)], fill=col)
            pt(d, kx, ky, joint)
            pt(d, fx, fy, S4 if side == 0 else S2)
            if mode == "latch":                       # planted spike + piston
                d.line([(fx, fy), (fx, fy - 1)], fill=O1)
                pt(d, fx - 1, 29, S4); pt(d, fx + 1, 29, S4)

    legs(1)                                           # far legs (behind)
    t = drop
    d.rectangle([13, t + 9, 35, t + 19], fill=S2, outline=K)
    for (x, y) in ((13, t + 9), (35, t + 9), (13, t + 19), (35, t + 19)):
        pt(d, x, y, CLEAR)
    d.rectangle([15, t + 9, 33, t + 10], fill=S3)
    d.rectangle([15, t + 17, 33, t + 18], fill=S1)
    d.rectangle([14, t + 13, 34, t + 14], fill=O1)
    d.line([(14, t + 14), (34, t + 14)], fill=O2)
    d.rectangle([35, t + 11, 40, t + 17], fill=S2, outline=K)
    d.rectangle([37, t + 13, 39, t + 14], fill=R1)
    pt(d, 38, t + 13, Y1)
    d.rectangle([9, t + 11, 12, t + 17], fill=S1, outline=K)
    pt(d, 10, t + 13, O1); pt(d, 10, t + 15, O2)
    d.rectangle([20, t + 6, 28, t + 8], fill=S3, outline=K)                   # turret ring
    for x in (17, 19, 29, 31):
        pt(d, x, t + 11, K)
    legs(0)                                           # near legs (in front)
    return im


def turret():
    im, d = new(28, 12)
    d.rectangle([0, 2, 9, 10], fill=S3, outline=K)
    d.rectangle([1, 3, 8, 4], fill=O1)
    d.rectangle([2, 8, 8, 9], fill=S1)
    for y in (3, 6, 8):                                # three heavy barrels
        d.rectangle([9, y, 24, y], fill=S4)
        d.line([(9, y + 1), (24, y + 1)], fill=S2)
    d.rectangle([9, 2, 9, 9], fill=S1)
    d.rectangle([17, 2, 18, 9], fill=S1)                # barrel clamp
    d.rectangle([24, 2, 27, 9], fill=S3, outline=K)     # muzzle brake
    pt(d, 26, 4, K); pt(d, 26, 7, K)
    d.rectangle([5, 5, 6, 6], fill=O1)
    return im


def flash(k):
    im, d = new(16, 16)
    s = [0.6, 1.0, 1.3][k]
    pts = [(2, 8), (2 + 6 * s, 8 - 4 * s), (2 + 13 * s, 8), (2 + 6 * s, 8 + 4 * s)]
    d.polygon(pts, fill=Y1)
    d.polygon([(3, 8), (3 + 5 * s, 8 - 2), (3 + 9 * s, 8), (3 + 5 * s, 8 + 2)], fill=WH)
    return im


def drone(k):
    im, d = new(16, 12)
    body, dark = C(150, 40, 80), C(90, 24, 60)
    d.ellipse([3, 4, 12, 10], fill=body, outline=K)
    d.rectangle([6, 9, 9, 10], fill=dark)
    pt(d, 9, 6, Y1); pt(d, 10, 6, Y1); pt(d, 10, 7, R1)
    wy = [0, 2, 4][k]                                   # wing flap
    d.line([(6, 4), (2, wy)], fill=S3); d.line([(9, 4), (13, wy)], fill=S3)
    d.line([(6, 4), (3, wy + 1)], fill=S2)
    return im


def crawler(k):
    im, d = new(16, 12)
    body = C(96, 44, 116)
    d.pieslice([1, 1, 14, 14], 180, 360, fill=body, outline=K)
    d.rectangle([2, 7, 13, 8], fill=C(60, 26, 76))
    for x in (4, 7, 10):                                # back spikes
        pt(d, x, 1, O2); pt(d, x, 2, O1)
    pt(d, 11, 5, Y1); pt(d, 12, 5, R1)
    for i, x in enumerate((3, 6, 9, 12)):               # scuttling legs
        up = (k + i) % 2
        d.line([(x, 8), (x + (1 if up else -1), 10 + (0 if up else 1))], fill=S3)
    return im


def explosion(k):
    im, d = new(24, 24)
    r = [3, 7, 10, 11, 9, 6][k]
    cols = [WH, Y1, O1, O2, C(120, 50, 40), C(60, 40, 50)][k]
    d.ellipse([12 - r, 12 - r, 12 + r, 12 + r], fill=cols, outline=[Y1, O1, O2, R1, C(70, 40, 50), C(40, 30, 40)][k])
    if k < 5:
        for _ in range(6 + k):
            a, rr = random.random() * 6.28, r + random.randint(1, 3)
            pt(d, 12 + rr * math.cos(a), 12 + rr * math.sin(a), Y1 if k < 3 else S2)
    return im


def bullets():
    im, d = new(6, 3); d.rectangle([0, 0, 5, 2], fill=Y1); d.line([(1, 1), (5, 1)], fill=WH); im.save(f"{OUT}/bullet_s.png")
    im, d = new(14, 5)
    d.rectangle([0, 1, 12, 3], fill=O1); d.line([(2, 2), (13, 2)], fill=WH); d.line([(0, 0), (6, 0)], fill=O2); d.line([(0, 4), (6, 4)], fill=O2)
    pt(d, 13, 2, WH)
    im.save(f"{OUT}/bullet_b.png")
    im, d = new(3, 2); d.rectangle([0, 0, 2, 1], fill=C(214, 160, 60)); im.save(f"{OUT}/casing.png")


def ground():
    im, d = new(32, 28)
    d.rectangle([0, 0, 31, 1], fill=C(160, 96, 120))
    d.rectangle([0, 2, 31, 3], fill=C(104, 58, 90))
    d.rectangle([0, 4, 31, 27], fill=C(58, 30, 64))
    for _ in range(40):
        pt(d, random.randint(0, 31), random.randint(5, 27), C(42, 20, 52))
    for _ in range(14):
        x, y = random.randint(0, 29), random.randint(6, 25)
        d.rectangle([x, y, x + 1, y], fill=C(86, 48, 96))
    for x in range(0, 32, 4):
        pt(d, x + random.randint(0, 2), 2, C(200, 124, 130))
    im.save(f"{OUT}/ground.png")


def sky():
    cols = [C(16, 10, 40), C(30, 14, 56), C(52, 20, 70), C(84, 28, 80), C(128, 40, 84),
            C(184, 62, 84), C(236, 104, 80), C(255, 160, 90), C(255, 190, 110)]
    im, d = new(320, 180)
    px = im.load()
    for y in range(180):
        b = min(y // 21, 7)
        for x in range(320):
            c = cols[b + 1] if (y % 21 >= 18 and (x + y) % 2 == 0) else cols[b]
            px[x, y] = c
    for _ in range(50):
        pt(d, random.randint(0, 319), random.randint(0, 80), C(255, 230, 220))
    d.ellipse([200, 100, 256, 156], fill=C(255, 214, 130))            # low sun
    for y in range(124, 156, 5):
        d.rectangle([200, y, 256, y + 1], fill=cols[6])
    im.save(f"{OUT}/sky.png")


def skyline(name, w, h, col, lo, hi, windows, notch):
    im, d = new(w, h)
    x = 0
    while x < w:
        bw = random.randint(16, 32)
        if w - x - bw < 16:
            bw = w - x
        bh = random.randint(lo, hi)
        d.rectangle([x, h - bh, x + bw - 1, h], fill=col)
        if notch:                                                      # ragged ruined tops
            for _ in range(3):
                nx, nw = random.randint(x, x + bw - 4), random.randint(2, 6)
                d.rectangle([nx, h - bh, nx + nw, h - bh + random.randint(2, 8)], fill=CLEAR)
        if random.random() < 0.4:
            d.line([(x + bw // 2, h - bh), (x + bw // 2, h - bh - random.randint(5, 12))], fill=col)
        if windows:
            for _ in range(bw * bh // 70):
                pt(d, random.randint(x + 2, x + bw - 3), random.randint(h - bh + 3, h - 3), windows)
        x += bw
    im.save(f"{OUT}/{name}.png")


# ---------------------------------------------------------------- 3x5 pixel font (original)
G = """A:.#.|#.#|###|#.#|#.#
B:##.|#.#|##.|#.#|##.
C:.##|#..|#..|#..|.##
D:##.|#.#|#.#|#.#|##.
E:###|#..|##.|#..|###
F:###|#..|##.|#..|#..
G:.##|#..|#.#|#.#|.##
H:#.#|#.#|###|#.#|#.#
I:###|.#.|.#.|.#.|###
J:..#|..#|..#|#.#|.#.
K:#.#|#.#|##.|#.#|#.#
L:#..|#..|#..|#..|###
M:#.#|###|###|#.#|#.#
N:##.|#.#|#.#|#.#|#.#
O:.#.|#.#|#.#|#.#|.#.
P:##.|#.#|##.|#..|#..
Q:.#.|#.#|#.#|##.|.##
R:##.|#.#|##.|#.#|#.#
S:.##|#..|.#.|..#|##.
T:###|.#.|.#.|.#.|.#.
U:#.#|#.#|#.#|#.#|###
V:#.#|#.#|#.#|#.#|.#.
W:#.#|#.#|###|###|#.#
X:#.#|#.#|.#.|#.#|#.#
Y:#.#|#.#|.#.|.#.|.#.
Z:###|..#|.#.|#..|###
0:###|#.#|#.#|#.#|###
1:.#.|##.|.#.|.#.|###
2:##.|..#|.#.|#..|###
3:##.|..#|.#.|..#|##.
4:#.#|#.#|###|..#|..#
5:###|#..|##.|..#|##.
6:.##|#..|###|#.#|###
7:###|..#|.#.|.#.|.#.
8:###|#.#|###|#.#|###
9:###|#.#|###|..#|##.
.:...|...|...|...|.#.
::...|.#.|...|.#.|...
!:.#.|.#.|.#.|...|.#.
/:..#|..#|.#.|#..|#..
-:...|...|###|...|...
%:#.#|..#|.#.|#..|#.#
+:...|.#.|###|.#.|..."""
CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+"


def font():
    gl = {l[0]: l[2:].split("|") for l in G.split("\n")}
    per_row = 11
    rows = (len(CHARS) + per_row - 1) // per_row
    im, d = new(4 * per_row, 6 * rows)
    for i, ch in enumerate(CHARS):
        if ch == " ":
            continue
        ox, oy = (i % per_row) * 4, (i // per_row) * 6
        for y, row in enumerate(gl[ch]):
            for x, v in enumerate(row):
                if v == "#":
                    pt(d, ox + x, oy + y, WH)
    im.save(f"{OUT}/font.png")


if __name__ == "__main__":
    frames = [hexapod(k * 2 * math.pi / 6) for k in range(6)] + [hexapod(0, "latch"), hexapod(0, "idle")]
    sheet(frames, "hexapod.png")                                       # 0-5 walk, 6 latch, 7 idle
    turret().save(f"{OUT}/turret.png")
    sheet([flash(k) for k in range(3)], "flash.png")
    sheet([drone(k) for k in range(3)], "drone.png")
    sheet([crawler(k) for k in range(4)], "crawler.png")
    sheet([explosion(k) for k in range(6)], "explosion.png")
    bullets(); ground(); sky()
    skyline("far", 320, 110, C(66, 26, 84), 30, 90, C(255, 150, 90), False)
    skyline("mid", 320, 80, C(32, 14, 46), 20, 66, None, True)
    font()
    print("assets written to", os.path.abspath(OUT))
