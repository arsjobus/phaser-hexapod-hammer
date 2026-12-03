#!/usr/bin/env python3
"""Phase 7.6 art: terrain texture, destructible props, ruined buildings, rubble. All original, drawn pixel by pixel in code.
Run from the project root:  python3 tools/gen_terrain_assets.py     (requires: pip install pillow)

Kept apart from gen_assets.py on purpose: that script draws everything from one global random sequence, so adding sprites to
it would change every texture it makes after them. This one has its own seeds and only writes the files listed below.

Every prop / ruin sheet has three frames side by side: 0 standing, 1 damaged, 2 the remains left once it is destroyed."""
import math, os, random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets")
os.makedirs(OUT, exist_ok=True)
C = lambda r, g, b, a=255: (r, g, b, a)
CLEAR = (0, 0, 0, 0)
K, WH = C(14, 14, 22), C(255, 255, 255)
# concrete, from the shadow side to the light side, then window / rebar / scorch
CC0, CC1, CC2, CC3 = C(38, 24, 52), C(62, 44, 76), C(88, 66, 98), C(122, 96, 130)
WIN, WIN_LIT, REBAR, SCORCH = C(18, 8, 28), C(255, 190, 110), C(160, 96, 64), C(26, 16, 32)


def new(w, h):
    im = Image.new("RGBA", (w, h), CLEAR)
    return im, ImageDraw.Draw(im)


def sheet(frames, name):
    w, h = frames[0].size
    im = Image.new("RGBA", (w * len(frames), h), CLEAR)
    for i, f in enumerate(frames):
        im.paste(f, (i * w, 0))
    im.save(os.path.join(OUT, name))


def pt(d, x, y, c):
    d.point((int(x), int(y)), fill=c)


# ---------------------------------------------------------------- terrain: dirt body (tiles in both directions)
def terrain():
    r = random.Random(11)
    im, d = new(64, 64)
    d.rectangle([0, 0, 63, 63], fill=C(58, 30, 64))
    for _ in range(150):
        pt(d, r.randint(0, 63), r.randint(0, 63), C(42, 20, 52))
    for _ in range(40):
        x, y = r.randint(0, 61), r.randint(0, 63)
        d.rectangle([x, y, x + 1, y], fill=C(86, 48, 96))
    # strata: darker and lighter veins that wrap around the tile
    for y, c in ((14, C(46, 22, 56)), (15, C(70, 38, 80)), (38, C(46, 22, 56)), (39, C(70, 38, 80)), (58, C(46, 22, 56)), (59, C(70, 38, 80))):
        for x in range(64):
            if (x + y * 3) % 7 != 0:
                pt(d, x, y, c)
    # buried rocks and old rebar
    for _ in range(9):
        x, y = r.randint(2, 58), r.randint(4, 56)
        w, h = r.randint(3, 6), r.randint(2, 4)
        d.rectangle([x, y, x + w, y + h], fill=C(76, 52, 88))
        d.line([(x, y), (x + w, y)], fill=C(104, 76, 112))
        d.line([(x, y + h), (x + w, y + h)], fill=C(38, 20, 48))
    for _ in range(3):
        x, y = r.randint(2, 50), r.randint(4, 56)
        d.line([(x, y), (x + r.randint(5, 10), y + r.randint(-2, 2))], fill=REBAR)
    im.save(os.path.join(OUT, "terrain.png"))


# ---------------------------------------------------------------- small props
def crate(f):
    im, d = new(12, 12)
    wood, dark, light = C(138, 106, 58), C(96, 68, 38), C(176, 138, 74)
    if f < 2:
        d.rectangle([0, 0, 11, 11], fill=wood, outline=dark)
        d.line([(0, 0), (11, 11)], fill=dark)
        d.line([(11, 0), (0, 11)], fill=dark)
        d.line([(1, 1), (10, 1)], fill=light)
        if f == 1:                                                     # a plank has gone, the corner is split open
            d.rectangle([5, 0, 11, 4], fill=CLEAR)
            d.line([(4, 5), (7, 8)], fill=K)
            pt(d, 9, 6, K)
    else:
        for x, y, w in ((0, 10, 5), (4, 9, 6), (8, 10, 4), (2, 8, 4)):
            d.rectangle([x, y, x + w, y + 1], fill=wood, outline=dark)
        pt(d, 6, 7, light)
    return im


def barrel(f):
    im, d = new(10, 14)
    red, dark, yel = C(206, 56, 56), C(120, 28, 40), C(255, 210, 90)
    if f < 2:
        d.rectangle([1, 0, 8, 13], fill=red, outline=dark)
        d.rectangle([0, 3, 9, 4], fill=yel)                            # hazard bands
        d.rectangle([0, 9, 9, 10], fill=yel)
        d.line([(2, 1), (2, 12)], fill=C(240, 110, 100))
        for x in (1, 4, 7):
            pt(d, x, 3, K); pt(d, x + 1, 4, K); pt(d, x, 9, K); pt(d, x + 1, 10, K)
        if f == 1:                                                     # dented and smoking
            d.rectangle([5, 5, 8, 8], fill=dark)
            d.line([(4, 5), (6, 8)], fill=K)
            pt(d, 3, 0, C(70, 60, 80)); pt(d, 5, 0, C(40, 34, 50))
    else:
        d.ellipse([0, 10, 9, 13], fill=SCORCH)
        d.rectangle([2, 11, 5, 13], fill=dark)
        d.line([(6, 9), (9, 12)], fill=red)
        pt(d, 4, 9, C(255, 140, 60))
    return im


def pylon(f):
    im, d = new(12, 36)
    st, st2, hi = C(120, 132, 158), C(66, 74, 94), C(176, 188, 208)
    if f == 0:
        d.line([(2, 35), (5, 4)], fill=st); d.line([(9, 35), (6, 4)], fill=st)
        for y in range(34, 6, -6):                                     # lattice
            t = (35 - y) / 31.0
            xl, xr = 2 + 3 * t, 9 - 3 * t
            d.line([(xl, y), (xr, y - 6)], fill=st2); d.line([(xr, y), (xl, y - 6)], fill=st2)
            d.line([(xl, y), (xr, y)], fill=st)
        d.line([(0, 6), (11, 6)], fill=hi); d.line([(0, 10), (11, 10)], fill=st)  # cross arms and wire stubs
        pt(d, 0, 7, st2); pt(d, 11, 7, st2); pt(d, 5, 2, C(255, 80, 70)); pt(d, 6, 3, C(255, 80, 70))
    elif f == 1:                                                       # bent over, one arm hanging
        d.line([(2, 35), (4, 16)], fill=st); d.line([(9, 35), (7, 16)], fill=st)
        d.line([(4, 16), (1, 8)], fill=st); d.line([(7, 16), (4, 6)], fill=st)
        for y in range(34, 18, -6):
            d.line([(3, y), (8, y - 6)], fill=st2); d.line([(8, y), (3, y - 6)], fill=st2)
        d.line([(0, 8), (6, 4)], fill=hi); d.line([(1, 8), (2, 14)], fill=st2)
        pt(d, 8, 12, C(255, 190, 60))
    else:                                                              # a twisted heap of girders
        d.line([(0, 35), (11, 31)], fill=st); d.line([(1, 31), (10, 35)], fill=st2)
        d.line([(2, 30), (7, 35)], fill=hi); d.line([(8, 29), (11, 35)], fill=st)
        d.line([(3, 33), (11, 28)], fill=st2)
        pt(d, 6, 30, C(255, 190, 60))
    return im


def wreck(f):
    im, d = new(34, 14)
    body, dark, glass = C(52, 44, 60), C(26, 22, 32), C(86, 96, 120)
    if f < 2:
        d.polygon([(1, 10), (1, 6), (8, 5), (12, 1), (23, 1), (28, 5), (33, 6), (33, 10)], fill=body, outline=dark)
        d.polygon([(10, 5), (13, 2), (17, 2), (17, 5)], fill=glass)
        d.polygon([(19, 5), (19, 2), (22, 2), (26, 5)], fill=glass)
        d.line([(2, 7), (32, 7)], fill=C(72, 62, 80))
        for cx in (8, 26):
            d.ellipse([cx - 3, 8, cx + 3, 13], fill=K); d.ellipse([cx - 1, 10, cx + 1, 12], fill=C(80, 80, 96))
        pt(d, 31, 7, C(255, 150, 40)); pt(d, 2, 8, C(255, 60, 60))     # a dead headlamp, a red tail lamp
        if f == 1:                                                     # on fire
            for x, y in ((14, 0), (16, 1), (15, 2), (22, 2), (21, 0), (24, 3)):
                pt(d, x, y, C(255, 140, 40)); pt(d, x, y + 1, C(255, 220, 90))
            d.line([(10, 3), (14, 6)], fill=K)
    else:
        d.polygon([(2, 13), (4, 9), (12, 7), (22, 8), (30, 10), (32, 13)], fill=body, outline=dark)
        d.line([(8, 8), (14, 5)], fill=body); d.line([(20, 8), (24, 5)], fill=dark)
        d.ellipse([20, 9, 26, 13], fill=K)
        pt(d, 12, 6, C(255, 140, 40)); pt(d, 27, 9, C(255, 110, 30))
    return im


def slab(f):
    """The collapsed slab over a rescue pocket: a leaning concrete plate propped on rubble, rebar sticking out."""
    im, d = new(28, 30)
    if f == 0:
        d.polygon([(4, 29), (5, 4), (22, 0), (27, 29)], fill=CC2, outline=CC0)
        d.polygon([(5, 4), (22, 0), (22, 3), (6, 7)], fill=CC3)         # lit top edge
        d.line([(10, 6), (13, 28)], fill=CC1); d.line([(17, 4), (20, 28)], fill=CC1)
        d.line([(8, 14), (23, 12)], fill=CC1)
        for x, y, l in ((6, 3, 4), (13, 1, 5), (21, 0, 4)):             # rebar
            d.line([(x, y), (x - 1, y - l)], fill=REBAR)
        d.rectangle([0, 25, 7, 29], fill=CC1, outline=CC0); d.rectangle([22, 26, 27, 29], fill=CC1, outline=CC0)  # rubble feet
    elif f == 1:
        d.polygon([(4, 29), (5, 6), (22, 2), (27, 29)], fill=CC2, outline=CC0)
        d.polygon([(5, 6), (22, 2), (22, 4), (6, 8)], fill=CC3)
        d.polygon([(14, 2), (19, 3), (16, 10)], fill=CLEAR)             # a chunk knocked out of the top
        for pts in (((9, 8), (12, 14), (10, 20), (13, 27)), ((20, 8), (17, 16), (21, 24))):
            d.line(pts, fill=CC0)
        d.line([(6, 18), (23, 15)], fill=CC0)
        d.rectangle([0, 25, 7, 29], fill=CC1, outline=CC0); d.rectangle([22, 26, 27, 29], fill=CC1, outline=CC0)
        d.line([(19, 4), (21, 0)], fill=REBAR)
    else:                                                               # broken pieces on the ground
        r = random.Random(5)
        for x, y, w, h, c in ((1, 25, 9, 4, CC2), (9, 22, 8, 7, CC1), (16, 24, 10, 5, CC2), (5, 19, 6, 5, CC3), (19, 20, 6, 5, CC1), (12, 17, 5, 5, CC2)):
            d.rectangle([x, y, x + w, y + h], fill=c, outline=CC0)
        d.line([(3, 24), (6, 17)], fill=REBAR); d.line([(22, 22), (26, 15)], fill=REBAR)
        for _ in range(10):
            pt(d, r.randint(0, 27), r.randint(26, 29), CC3)
    return im


# ---------------------------------------------------------------- ruined buildings (background)
def building_layout(seed, w, h, body_w, floors, cut_side):
    """The same standing building for all three frames: a column-by-column roof line with a collapsed corner."""
    r = random.Random(seed)
    x0 = (w - body_w) // 2
    top = {}
    base = h - floors * 9 - 2
    for x in range(x0, x0 + body_w):
        top[x] = base + (r.randint(0, 2) if (x - x0) % 3 == 0 else 0)
    # the collapsed corner: a diagonal cut that drops the roof away on one side
    cut = int(body_w * 0.42)
    depth = int(floors * 9 * 0.55)
    for i in range(cut):
        x = x0 + i if cut_side == 0 else x0 + body_w - 1 - i
        top[x] = max(top[x], base + int(depth * (1 - i / cut)) + (i % 3 == 0) * 1)
    # a few ragged bites out of the roof line
    for _ in range(3):
        bx = r.randint(x0 + 2, x0 + body_w - 6)
        for i in range(r.randint(2, 5)):
            top[bx + i] = max(top[bx + i], base + r.randint(2, 7))
    return r, x0, top


def ruin_frame(seed, w, h, body_w, floors, cut_side, frame):
    im, d = new(w, h)
    r, x0, top = building_layout(seed, w, h, body_w, floors, cut_side)
    if frame == 2:
        return rubble_heap(w, h, body_w, seed)
    for x, t in top.items():
        edge = x in (x0, x0 + body_w - 1)
        shade = CC1 if x < x0 + body_w * 0.35 else CC2
        d.line([(x, t), (x, h - 1)], fill=CC0 if edge else shade)
        pt(d, x, t, CC3)                                               # lit roof edge
    # floors (darker bands) and windows
    for fl in range(floors):
        y = h - 2 - fl * 9
        for x in range(x0 + 1, x0 + body_w - 1):
            if top.get(x, h) <= y - 8:
                pt(d, x, y - 9, CC0)
        for wx in range(x0 + 3, x0 + body_w - 5, 8):
            if top.get(wx, h) > y - 7 or top.get(wx + 3, h) > y - 7:
                continue
            lit = r.random() < 0.16
            d.rectangle([wx, y - 7, wx + 3, y - 3], fill=WIN_LIT if lit else WIN)
            if not lit:
                pt(d, wx, y - 7, CC0)
    # rebar and a hanging slab at the cut
    cx = x0 + (3 if cut_side == 0 else body_w - 4)
    for i in range(4):
        bx = cx + i * (2 if cut_side == 0 else -2)
        d.line([(bx, top[bx]), (bx + r.randint(-1, 1), top[bx] - r.randint(4, 8))], fill=REBAR)
    if frame == 1:
        # cracked, scorched, and a big bite gone from the face
        for _ in range(4):
            sx = r.randint(x0 + 3, x0 + body_w - 8)
            sy = r.randint(h - floors * 9, h - 10)
            for k in range(r.randint(5, 9)):
                pt(d, sx + (k % 2) * (1 if r.random() < 0.5 else -1) + k // 3, sy + k, CC0)
        bx = x0 + (body_w * 0.55 if cut_side == 0 else body_w * 0.1)
        d.rectangle([int(bx), h - floors * 9 + 6, int(bx) + 9, h - 10], fill=SCORCH)
        for k in range(8):
            pt(d, int(bx) + r.randint(0, 9), h - floors * 9 + 6 + r.randint(0, 6), WIN_LIT if k == 0 else CC1)
    d.rectangle([x0 - 1, h - 3, x0 + body_w, h - 1], fill=CC0)       # foundation
    return im


def rubble_heap(w, h, body_w, seed):
    """What a building leaves: a sloped heap of concrete with girders and slabs sticking out."""
    im, d = new(w, h)
    r = random.Random(seed + 99)
    cx = w // 2
    half = int(body_w * 0.62)
    peak = int(h * 0.34)
    for x in range(cx - half, cx + half + 1):
        t = 1 - abs(x - cx) / half
        top = h - 1 - int(peak * (t ** 0.8)) - r.randint(0, 2)
        d.line([(x, top), (x, h - 1)], fill=CC1)
    for _ in range(46):                                                # chunks
        x = r.randint(cx - half, cx + half)
        t = 1 - abs(x - cx) / half
        y = h - 2 - r.randint(0, max(1, int(peak * (t ** 0.8)) - 1))
        cw, ch = r.randint(2, 6), r.randint(2, 4)
        d.rectangle([x, y, x + cw, y + ch], fill=r.choice((CC0, CC1, CC2, CC2, CC3)))
    for _ in range(7):                                                 # rebar and girders
        x = r.randint(cx - half + 4, cx + half - 4)
        y = h - 2 - r.randint(int(peak * 0.4), peak)
        d.line([(x, y), (x + r.randint(-6, 6), y - r.randint(3, 9))], fill=REBAR if r.random() < 0.7 else CC3)
    d.line([(cx - half, h - 1), (cx + half, h - 1)], fill=CC0)
    return im


# ---------------------------------------------------------------- rubble decals lying on the ground
def rubble_decal(k):
    r = random.Random(40 + k)
    im, d = new(20, 8)
    n = (3, 5, 4, 6)[k]
    for _ in range(n):
        x, y, w, h = r.randint(0, 14), r.randint(2, 6), r.randint(2, 5), r.randint(1, 3)
        d.rectangle([x, y, x + w, min(7, y + h)], fill=r.choice((CC1, CC2, CC2, CC3)), outline=CC0)
    if k % 2 == 1:
        d.line([(r.randint(2, 12), 5), (r.randint(8, 18), 1)], fill=REBAR)
    return im


if __name__ == "__main__":
    terrain()
    sheet([crate(i) for i in range(3)], "prop_crate.png")
    sheet([barrel(i) for i in range(3)], "prop_barrel.png")
    sheet([pylon(i) for i in range(3)], "prop_pylon.png")
    sheet([wreck(i) for i in range(3)], "prop_wreck.png")
    sheet([slab(i) for i in range(3)], "prop_slab.png")
    sheet([ruin_frame(31, 56, 56, 46, 5, 0, i) for i in range(3)], "ruin_a.png")
    sheet([ruin_frame(47, 44, 72, 34, 7, 1, i) for i in range(3)], "ruin_b.png")
    sheet([ruin_frame(63, 72, 44, 62, 4, 0, i) for i in range(3)], "ruin_c.png")
    sheet([rubble_decal(i) for i in range(4)], "rubble.png")
    print("terrain assets written to", os.path.abspath(OUT))
