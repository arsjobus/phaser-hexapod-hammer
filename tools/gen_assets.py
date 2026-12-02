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


# ---------------------------------------------------------------- hexapod (Phase 3: 72x48 frames, feet on row 45)
# Three layers so the legs can stay glued to the ground while only the hull reacts to recoil:
#   hexapod_far.png  far-side legs (behind the hull)   0-11 walk, 12 idle, 13-16 latch (plant) steps
#   hexapod_hull.png armored hull + sensor head        0 normal, 1 latched (armor flared, reactor hot)
#   hexapod_near.png near-side legs (in front)         same frame layout as the far sheet
# Every frame is 72x48 and shares one origin, so the three sprites sit at the same x/y in the game;
# the game only ever moves the hull (down 0-4 px while latching, +1 px on a heavy shot). Hip stubs reach
# 3 px up into the hull so that nudge can never open a gap.
HW, HH, FEET = 72, 48, 45
HIP_Y = 27                      # hull underside / hip pivot row in the standing pose
L1, L2 = 15.0, 23.0             # upper / lower leg length
STRIDE = 9                      # half stride in px; one walk cycle = 2*STRIDE/STANCE = 30 px of ground
STANCE = 0.6                    # fraction of the cycle a foot is planted (> 0.5 keeps both tripods overlapping)
WALK_FRAMES, LATCH_STEPS = 12, 4
HIPS_NEAR, HIPS_FAR = (20, 36, 52), (24, 40, 56)
HIP_DROP = (1, 2, 3, 4)         # hull lowering per latch step (game uses the same table)


def walk_foot(hx, u):
    """Foot target for walk-cycle position u (0..1): constant-speed stance, quick arced swing."""
    base = hx + (hx - 36) * 0.30
    if u < STANCE:
        return base + STRIDE - 2 * STRIDE * (u / STANCE), FEET
    s = (u - STANCE) / (1 - STANCE)
    e = s * s * (3 - 2 * s)
    return base - STRIDE + 2 * STRIDE * e, FEET - 7 * math.sin(math.pi * s)


def knee_of(hip, foot, out):
    """Two-bone IK; the knee bends away from the hull centre (out = +1 / -1) like a walker's hinge."""
    hx, hy = hip
    dx, dy = foot[0] - hx, foot[1] - hy
    d = max(abs(L1 - L2) + 0.01, min(math.hypot(dx, dy), L1 + L2 - 0.01))
    a = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
    h = math.sqrt(max(L1 * L1 - a * a, 0))
    ux, uy = dx / math.hypot(dx, dy), dy / math.hypot(dx, dy)
    px, py = -uy, ux
    if px * out < 0:
        px, py = -px, -py
    return hx + ux * a + px * h, hy + uy * a + py * h


def draw_leg(d, hip, foot, out, near, planted):
    col, dark = (S3, S2) if near else (S2, S1)
    joint = O1 if near else O2
    kx, ky = knee_of(hip, foot, out)
    hx, hy = hip
    d.rectangle([hx - 1, hy - 3, hx + 1, hy], fill=S1, outline=K)             # hip stub (tucks into the hull)
    d.line([(hx, hy), (round(kx), round(ky))], fill=col, width=2)               # upper leg
    d.line([(round(kx), round(ky)), (round(foot[0]), round(foot[1]))], fill=col, width=2)   # lower leg
    d.line([(hx + 1, hy + 1), (round(kx) + 1, round(ky) + 1)], fill=dark)       # shading edge
    d.rectangle([round(kx) - 1, round(ky) - 1, round(kx) + 1, round(ky) + 1], fill=joint, outline=K)
    fx, fy = round(foot[0]), round(foot[1])
    d.rectangle([fx - 2, fy - 1, fx + 2, fy], fill=S4 if near else S3)          # foot pad
    if planted:                                                                  # hydraulic anchor spike + glow
        d.line([(fx, fy - 4), (fx, fy - 2)], fill=O1)
        pt(d, fx - 3, fy, S4); pt(d, fx + 3, fy, S4)


def legs_frame(near, kind, i):
    """kind: 'walk' (i = 0..11), 'idle', 'latch' (i = 0..3)."""
    im, d = new(HW, HH)
    hips = HIPS_NEAR if near else HIPS_FAR
    for n, hx in enumerate(hips):
        out = 1 if hx >= 36 else -1
        if kind == "walk":
            u = (i / WALK_FRAMES + 0.5 * ((n + (0 if near else 1)) % 2)) % 1.0     # alternating tripods
            foot, hy, planted = walk_foot(hx, u), HIP_Y, False
        else:
            idle = (hx + (hx - 36) * 0.30, FEET)
            if kind == "idle":
                foot, hy, planted = idle, HIP_Y, False
            else:
                b = (i + 1) / LATCH_STEPS
                wide = (hx + (hx - 36) * 0.85 + (2 if hx >= 36 else -2), FEET)       # planted, splayed stance
                foot = (idle[0] + (wide[0] - idle[0]) * b, FEET)
                hy, planted = HIP_Y + HIP_DROP[i], i >= LATCH_STEPS - 2
        draw_leg(d, (hx, hy), foot, out, near, planted)
    return im


def hull_frame(latched):
    im, d = new(HW, HH)
    heat = Y1 if latched else O1
    # rear engine block + exhaust
    d.rectangle([5, 15, 11, 27], fill=S1, outline=K)
    for y in (18, 21, 24):
        d.line([(6, y), (10, y)], fill=heat if latched else O2)
    d.rectangle([3, 19, 4, 22], fill=O2); pt(d, 3, 20, Y1)
    # main armored body
    body = [(13, 14), (53, 14), (58, 18), (58, 25), (54, 28), (14, 28), (10, 25), (10, 17)]
    d.polygon(body, fill=S2, outline=K)
    d.rectangle([14, 15, 52, 16], fill=S3)                                       # top armor plate
    d.line([(14, 15), (52, 15)], fill=S4)
    d.rectangle([12, 26, 54, 27], fill=S1)                                       # belly plate
    d.rectangle([15, 21, 51, 22], fill=heat)                                     # reactor strip
    d.line([(15, 23), (51, 23)], fill=O2)
    for x in (20, 30, 40):                                                       # armor seams
        d.line([(x, 17), (x, 20)], fill=K)
    # sensor head (faces right)
    d.polygon([(58, 17), (65, 19), (68, 22), (66, 26), (58, 26)], fill=S2, outline=K)
    d.rectangle([61, 21, 67, 22], fill=R1)
    pt(d, 66, 21, Y1); pt(d, 67, 22, Y1)
    d.line([(59, 18), (63, 19)], fill=S3)
    # turret mount ring
    d.rectangle([27, 11, 41, 13], fill=S3, outline=K)
    d.rectangle([30, 9, 38, 10], fill=S2, outline=K)
    # antenna
    d.line([(49, 14), (49, 7)], fill=S3); pt(d, 49, 6, R1)
    if latched:                                                                  # armor flared, warning lights
        d.polygon([(14, 14), (22, 11), (24, 14)], fill=S3, outline=K)
        d.polygon([(52, 14), (46, 11), (44, 14)], fill=S3, outline=K)
        pt(d, 18, 18, R1); pt(d, 48, 18, R1); pt(d, 33, 18, R1)
        d.line([(15, 22), (51, 22)], fill=WH)
    return im


def turret():
    """36x14, pivot at (6, 7); three heavy barrels."""
    im, d = new(36, 14)
    d.rectangle([0, 2, 13, 12], fill=S3, outline=K)                               # breech / receiver
    d.rectangle([1, 3, 12, 4], fill=O1)
    d.rectangle([2, 10, 12, 11], fill=S1)
    d.rectangle([3, 6, 4, 8], fill=O1)
    for y in (3, 6, 9):                                                            # three barrels
        d.rectangle([13, y, 31, y + 1], fill=S4)
        d.line([(13, y + 2), (31, y + 2)], fill=S2)
    d.rectangle([13, 2, 14, 12], fill=S1)
    d.rectangle([22, 2, 23, 12], fill=S1)                                          # barrel clamp
    d.rectangle([31, 2, 35, 12], fill=S3, outline=K)                               # muzzle brake
    for y in (4, 7, 10):
        pt(d, 33, y, K)
    d.rectangle([8, 6, 9, 8], fill=O2)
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


def swooper(k):
    """20x12 fast flyer: dart-shaped hull, swept wings that beat (3 frames)."""
    im, d = new(20, 12)
    body, dark = C(200, 70, 40), C(130, 40, 40)
    wy = [0, 3, 8][k]
    d.polygon([(7, 5), (2, wy), (11, 5)], fill=S3, outline=K)                  # rear wing (swept back)
    d.polygon([(3, 6), (14, 3), (19, 6), (14, 9)], fill=body, outline=K)        # hull
    d.polygon([(3, 6), (9, 5), (14, 9)], fill=dark)
    d.polygon([(9, 6), (4, 11 - wy // 2), (12, 6)], fill=S2, outline=K)         # near wing
    pt(d, 15, 5, Y1); pt(d, 16, 5, WH)                                          # eye
    pt(d, 1, 6, O1); pt(d, 2, 6, Y1)                                            # thruster
    return im


def gunner(k):
    """22x24 ranged walker, feet on row 23: reverse-knee legs, back pack, forward cannon (4 frames)."""
    im, d = new(22, 24)
    body, dark = C(110, 40, 100), C(66, 24, 70)
    ph = k * 2 * math.pi / 4

    def leg(hx, phase, col):
        fx = hx + 3 * math.cos(phase)
        lift = 2 * max(0, math.sin(phase))
        fy = 23 - lift
        kx = hx - 3 + (fx - hx) * 0.4
        d.line([(hx, 16), (round(kx), 19)], fill=col, width=2)
        d.line([(round(kx), 19), (round(fx), round(fy))], fill=col, width=2)
        d.rectangle([round(fx) - 1, round(fy), round(fx) + 2, round(fy)], fill=S3)
    leg(8, ph + math.pi, S1)                                                    # far leg
    d.rectangle([3, 8, 6, 14], fill=S1, outline=K)                              # back pack
    pt(d, 4, 10, O1); pt(d, 4, 12, O2)
    d.rectangle([6, 7, 15, 16], fill=body, outline=K)                           # torso
    d.rectangle([7, 8, 14, 9], fill=C(150, 70, 140))
    d.rectangle([7, 14, 14, 15], fill=dark)
    d.rectangle([10, 3, 16, 7], fill=body, outline=K)                           # head
    d.rectangle([13, 4, 16, 5], fill=R1); pt(d, 16, 4, Y1)                      # visor
    d.rectangle([14, 10, 21, 12], fill=S3, outline=K)                           # cannon
    d.rectangle([20, 10, 21, 12], fill=S1); pt(d, 21, 11, R1)
    leg(12, ph, S2)                                                             # near leg
    return im


def heavy(k):
    """36x30 armored walker, feet on row 29: slab torso, shoulder plates, piston legs (4 frames)."""
    im, d = new(36, 30)
    body, plate, dark = C(120, 34, 70), C(168, 56, 92), C(70, 20, 52)
    ph = k * 2 * math.pi / 4

    def leg(hx, phase, col):
        fx = hx + 3 * math.cos(phase)
        lift = 2 * max(0, math.sin(phase))
        top, bot = 19, 29 - lift
        d.rectangle([round(fx) - 3, round(top), round(fx) + 3, round(bot) - 3], fill=col, outline=K)
        d.rectangle([round(fx) - 4, round(bot) - 2, round(fx) + 4, round(bot)], fill=S3, outline=K)
        d.line([(round(fx) + 1, top + 1), (round(fx) + 1, round(bot) - 4)], fill=S3)   # piston
    leg(11, ph + math.pi, dark)                                                 # far leg
    d.polygon([(6, 8), (30, 8), (33, 12), (33, 19), (4, 19), (3, 12)], fill=body, outline=K)   # torso
    d.rectangle([6, 9, 30, 11], fill=plate)                                     # top armor
    d.line([(6, 9), (30, 9)], fill=C(210, 100, 130))
    d.rectangle([1, 5, 9, 13], fill=plate, outline=K)                           # rear shoulder
    d.rectangle([26, 5, 35, 13], fill=plate, outline=K)                         # front shoulder
    for x in (3, 7, 28, 32):
        pt(d, x, 6, O1)                                                         # shoulder studs
    d.rectangle([27, 14, 34, 16], fill=K); d.rectangle([29, 14, 34, 15], fill=R1); pt(d, 33, 14, Y1)  # visor slit
    for x in (10, 14, 18):                                                      # belly vents
        d.line([(x, 14), (x, 17)], fill=O2); pt(d, x, 14, O1)
    d.line([(9, 4), (11, 7)], fill=S3); d.line([(13, 3), (15, 7)], fill=S3)     # roof spikes
    leg(24, ph, body)                                                           # near leg
    return im


# ---------------------------------------------------------------- bosses (Phase 7, redrawn in Phase 7.5)
# Drawn in light plate colours so the game can palette-swap them with a multiply tint (data/bosses.ts). All face
# RIGHT (the game flips them). Every rig has two sets of frames in one sheet: frames 0..N-1 are CLOSED (armoured,
# the hexapod is walking), frames N..2N-1 are OPEN (the plating is flared and the core glows: latch / barrage), the
# same trick as the player's latched hull. Big rigs: strider 64x52 (feet on row 51), hunter 60x36 (flyer), bulwark
# 64x36 (feet on row 35). The mini rigs are drawn by the SAME code at a smaller scale: every polygon, line and
# outline is re-rasterised at the small size (not nearest-neighbour shrunk), so they keep crisp 1 px outlines.
# No random numbers are used here, so adding or changing a boss never shifts the other textures.
PL, PL2, PL3 = C(214, 198, 222), C(160, 142, 182), C(104, 88, 130)   # plate light / mid / dark
HZ = C(255, 205, 60)                                                  # hazard stripe yellow


def sz(v, s):
    """Scaled frame size, rounding .5 UP (Python's round() goes to even, which gave 32 not 33 for the mini strider)."""
    return int(v * s + 0.5)


class Pen:
    """Draws in the 'big' coordinate system and re-rasterises at scale s (inclusive pixel coordinates, 1 px outlines)."""

    def __init__(self, d, s):
        self.d, self.s = d, s

    def _a(self, v):
        return round(v * self.s)

    def _b(self, v):
        return round((v + 1) * self.s) - 1

    def rect(self, x0, y0, x1, y1, fill=None, outline=None):
        l, t, r, b = self._a(x0), self._a(y0), self._b(x1), self._b(y1)
        self.d.rectangle([l, t, max(l, r), max(t, b)], fill=fill, outline=outline)

    def poly(self, pts, fill=None, outline=None):
        self.d.polygon([(self._a(x), self._a(y)) for x, y in pts], fill=fill, outline=outline)

    def line(self, pts, fill, w=1):
        self.d.line([(self._a(x), self._a(y)) for x, y in pts], fill=fill, width=max(1, round(w * self.s)))

    def pt(self, x, y, c):
        self.d.point((self._a(x), self._a(y)), fill=c)

    def ellipse(self, x0, y0, x1, y1, fill=None, outline=None):
        self.d.ellipse([self._a(x0), self._a(y0), max(self._a(x0) + 1, self._b(x1)), max(self._a(y0) + 1, self._b(y1))], fill=fill, outline=outline)

    def pie(self, x0, y0, x1, y1, a0, a1, fill=None, outline=None):
        self.d.pieslice([self._a(x0), self._a(y0), self._b(x1), self._b(y1)], a0, a1, fill=fill, outline=outline)


def boss_leg(p, hip, foot, near, l1=13.0, l2=18.0):
    """Two-bone reverse-knee leg: outlined thigh and shin, hydraulic piston, glowing knee, anchored foot pad."""
    col, dark = (PL2, PL3) if near else (PL3, S1)
    kx, ky = knee_of(hip, foot, -1)
    hx, hy = hip
    kx, ky, fx, fy = round(kx), round(ky), round(foot[0]), round(foot[1])
    for w, c in ((7, K), (5, col)):                                              # outline pass, then fill pass
        p.line([(hx, hy), (kx, ky)], c, w)
        p.line([(kx, ky), (fx, fy - 3)], c, w)
    p.line([(hx + 1, hy + 2), (kx + 1, ky)], dark)                               # shading edge
    p.line([(kx + 2, ky + 1), (fx + 2, fy - 4)], S3 if near else S2)             # hydraulic piston rod
    p.rect(kx - 2, ky - 2, kx + 2, ky + 2, fill=dark, outline=K)                  # knee cap
    p.pt(kx, ky, O1 if near else O2); p.pt(kx + 1, ky, Y1 if near else O1)
    p.rect(hx - 3, hy - 3, hx + 3, hy + 1, fill=dark, outline=K)                  # hip joint
    p.rect(fx - 6, fy - 3, fx + 6, fy, fill=S3 if near else S2, outline=K)        # foot pad
    p.line([(fx - 5, fy - 2), (fx + 5, fy - 2)], S4 if near else S3)
    p.pt(fx + 6, fy - 1, O2); p.pt(fx - 6, fy - 1, O2)                            # toe lights


def stride_foot(hx, u, stride=7, base=5, lift=8):
    """Foot target for walk phase u in 0..1: constant-speed stance on the ground, arced swing through the air."""
    if u < STANCE:
        return hx + base + stride - 2 * stride * (u / STANCE), 51
    s = (u - STANCE) / (1 - STANCE)
    e = s * s * (3 - 2 * s)
    return hx + base - stride + 2 * stride * e, 51 - lift * math.sin(math.pi * s)


def rig_sheet(fn, n, s):
    return [fn(k, False, s, n) for k in range(n)] + [fn(k, True, s, n) for k in range(n)]


def strider(k, open_=False, s=1.0, n=8):
    """64x52 four-legged striding walker: IK legs, bobbing slab torso, layered armour, pauldron, shoulder cannon,
    finned back reactor with a flickering exhaust, blinking antenna. OPEN: the roof plates lift and the core glows."""
    im, d = new(sz(64, s), sz(52, s))
    p = Pen(d, s)
    u = k / n
    bob = 1 if math.sin(4 * math.pi * u + 0.6) > 0.35 else 0
    hy = 31 + bob
    for hx, off in ((16, 0.0), (40, 0.5)):                                       # far legs
        boss_leg(p, (hx, hy), stride_foot(hx, (u + off) % 1), False)
    dy = bob
    # back reactor: housing, cooling fins, nozzles with a flicker that changes every frame
    p.rect(0, 17 + dy, 9, 31 + dy, fill=S1, outline=K)
    for y in (19, 22, 25, 28):
        p.line([(1, y + dy), (8, y + dy)], S2)
    flick = (O1, Y1, O2, Y1)[k % 4]
    p.rect(2, 20 + dy, 7, 29 + dy, fill=O2); p.rect(3, 22 + dy, 6, 27 + dy, fill=flick); p.pt(4, 24 + dy, WH)
    if open_:
        p.rect(0, 20 + dy, 1, 27 + dy, fill=Y1)                                  # nozzle flare
    # torso, layered: belly plate, main body, roof plates, side skirt
    p.poly([(6, 14 + dy), (50, 14 + dy), (58, 21 + dy), (58, 34 + dy), (5, 34 + dy), (3, 22 + dy)], fill=PL2, outline=K)
    p.rect(6, 30 + dy, 56, 33 + dy, fill=PL3)                                    # belly shadow plate
    p.line([(7, 30 + dy), (55, 30 + dy)], S3)
    for x in (12, 18, 24, 30):                                                   # side vents
        p.line([(x, 25 + dy), (x, 29 + dy)], O2 if not open_ else Y1); p.pt(x, 25 + dy, O1)
    for x in (10, 20, 30, 40, 48):                                               # rivets
        p.pt(x, 33 + dy, S4)
    if open_:
        p.rect(11, 15 + dy, 44, 21 + dy, fill=O2, outline=K)                     # exposed core trench
        p.rect(13, 17 + dy, 42, 19 + dy, fill=O1); p.line([(14, 18 + dy), (41, 18 + dy)], WH)
        p.poly([(8, 14 + dy), (30, 8 + dy), (32, 14 + dy)], fill=PL, outline=K)  # roof plate hinged up (rear)
        p.poly([(46, 14 + dy), (40, 8 + dy), (34, 14 + dy)], fill=PL, outline=K) # roof plate hinged up (front)
        p.line([(10, 13 + dy), (30, 9 + dy)], WH)
    else:
        p.rect(9, 15 + dy, 48, 19 + dy, fill=PL); p.line([(9, 15 + dy), (48, 15 + dy)], WH)
        p.line([(9, 19 + dy), (48, 19 + dy)], PL3)
        for x in (19, 29, 39):                                                   # plate seams
            p.line([(x, 15 + dy), (x, 19 + dy)], PL3)
        p.rect(14, 21 + dy, 42, 22 + dy, fill=O2)                                # sealed core strip
    # head: wedge with brow, jaw and a slit visor
    p.poly([(40, 5 + dy), (54, 5 + dy), (61, 14 + dy), (38, 14 + dy)], fill=PL, outline=K)
    p.line([(41, 6 + dy), (53, 6 + dy)], WH)
    p.rect(46, 8 + dy, 60, 11 + dy, fill=K); p.rect(49, 9 + dy, 60, 10 + dy, fill=R1 if not open_ else Y1); p.pt(58, 9 + dy, Y1); p.pt(59, 9 + dy, WH)
    p.rect(44, 12 + dy, 58, 13 + dy, fill=PL3)                                   # jaw
    # shoulder pauldron with hazard stripes and studs
    p.rect(34, 8 + dy - (2 if open_ else 0), 44, 18 + dy, fill=PL, outline=K)
    for i in range(3):
        p.line([(35 + i * 3, 17 + dy), (37 + i * 3, 13 + dy)], HZ if i % 2 == 0 else K)
    p.pt(36, 10 + dy, O1); p.pt(40, 10 + dy, O1)
    # shoulder cannon: shroud, cooling fins, barrel, muzzle brake (tip stays at x 63, y 24 for the game's muzzle offset)
    heat = (O2, O1)[k % 2] if open_ else S3
    p.rect(46, 22 + dy, 63, 27 + dy, fill=S3, outline=K)
    p.rect(48, 23 + dy, 57, 25 + dy, fill=heat)
    for x in (50, 53, 56):
        p.line([(x, 22 + dy), (x, 27 + dy)], S1)
    p.rect(58, 22 + dy, 63, 27 + dy, fill=S1, outline=K); p.pt(63, 24 + dy, R1); p.pt(63, 25 + dy, R1); p.pt(62, 24 + dy, Y1)
    p.line([(14, 5 + dy), (17, 14 + dy)], S3); p.line([(22, 3 + dy), (24, 14 + dy)], S3)     # roof spikes
    p.line([(30, 4 + dy), (30, 0 + dy)], S3); p.pt(30, 0 + dy, R1 if k % 4 < 2 else S1)       # antenna, blinking
    for hx, off in ((26, 0.5), (50, 0.0)):                                       # near legs
        boss_leg(p, (hx, hy), stride_foot(hx, (u + off) % 1), True)
    return im


def hunter(k, open_=False, s=1.0, n=6):
    """60x36 flyer: manta hull with flapping, ribbed wings, belly cannon, twin thrusters with flicker, red visor.
    OPEN: the dorsal plates lift and the core glows."""
    im, d = new(sz(60, s), sz(36, s))
    p = Pen(d, s)
    a = 2 * math.pi * k / n
    wy = round(5.5 + 5.5 * math.sin(a))                                           # wing tip height 0..11
    hov = round(math.sin(a) * 1.0)                                                # the hull bobs against the beat of the wings
    p.poly([(26, 14 + hov), (8, wy + 2), (36, 14 + hov)], fill=PL3, outline=K)    # far wing
    p.line([(26, 14 + hov), (11, wy + 3)], PL2); p.line([(30, 14 + hov), (16, wy + 4)], PL2)    # wing ribs
    # thrusters (flame shape changes every frame)
    for ty in (17, 22):
        p.rect(0, ty + hov, 6, ty + 3 + hov, fill=S1, outline=K)
        fl = (O1, Y1, O1, O2, Y1, O1)[k % 6]
        p.rect(0, ty + 1 + hov, 2 + (k % 3), ty + 2 + hov, fill=fl)
    p.poly([(4, 19 + hov), (18, 10 + hov), (46, 10 + hov), (58, 20 + hov), (46, 29 + hov), (16, 29 + hov)], fill=PL2, outline=K)   # hull
    p.poly([(16, 29 + hov), (46, 29 + hov), (40, 33 + hov), (22, 33 + hov)], fill=PL3, outline=K)                                 # keel
    if open_:
        p.poly([(18, 10 + hov), (46, 10 + hov), (42, 14 + hov), (22, 14 + hov)], fill=O2, outline=K)                              # core trench
        p.line([(24, 12 + hov), (40, 12 + hov)], Y1); p.line([(28, 12 + hov), (36, 12 + hov)], WH)
        p.poly([(18, 10 + hov), (30, 3 + hov), (32, 10 + hov)], fill=PL, outline=K)                                                # plate lifted
        p.poly([(46, 10 + hov), (36, 4 + hov), (33, 10 + hov)], fill=PL, outline=K)
    else:
        p.poly([(18, 10 + hov), (46, 10 + hov), (52, 16 + hov), (12, 16 + hov)], fill=PL)
        p.line([(18, 10 + hov), (46, 10 + hov)], WH)
        for x in (24, 31, 38):
            p.line([(x, 10 + hov), (x - 2, 16 + hov)], PL3)
    p.rect(40, 14 + hov, 54, 19 + hov, fill=K); p.rect(44, 15 + hov, 54, 18 + hov, fill=R1 if not open_ else Y1); p.pt(52, 15 + hov, Y1); p.pt(53, 16 + hov, WH)
    for x in (14, 20, 26):                                                         # belly vents
        p.line([(x, 22 + hov), (x, 26 + hov)], O2 if not open_ else Y1); p.pt(x, 22 + hov, O1)
    p.rect(40, 24 + hov, 59, 28 + hov, fill=S3, outline=K)                         # belly cannon (tip x 59, y 26)
    p.rect(42, 25 + hov, 52, 27 + hov, fill=(O1 if k % 2 else O2) if open_ else S2)
    p.rect(55, 25 + hov, 59, 27 + hov, fill=S1); p.pt(59, 26 + hov, R1)
    p.line([(30, 10 + hov), (30, 5 + hov)], S3); p.pt(30, 5 + hov, R1 if k % 3 == 0 else S1)    # antenna
    p.poly([(24, 20 + hov), (8, 35 - wy), (46, 22 + hov)], fill=PL2, outline=K)       # near wing
    p.line([(26, 21 + hov), (12, 34 - wy)], PL); p.line([(32, 21 + hov), (20, 33 - wy)], PL); p.line([(38, 22 + hov), (30, 32 - wy)], PL)
    return im


def bulwark(k, open_=False, s=1.0, n=6):
    """64x36 armoured tread tank: links that scroll, spoked road wheels that spin, skirted hull with rivets, turret
    dome with a scanning sensor, long cannon with a muzzle brake. OPEN: the skirts drop, the hatches pop and the core glows."""
    im, d = new(sz(64, s), sz(36, s))
    p = Pen(d, s)
    sink = 1 if k % 3 == 1 else 0                                                  # the hull rocks over the treads
    p.rect(2, 25, 61, 35, fill=S1, outline=K)                                      # tread base
    p.rect(3, 26, 60, 26, fill=S2); p.rect(3, 34, 60, 34, fill=S2)                 # tread rails
    for i in range(-1, 11):                                                        # track links scroll one link pitch per loop
        x = i * 6 - round(k * 6 / n) + 4                                           # one link pitch per loop, whatever the frame count
        if 3 <= x <= 60:
            p.line([(x, 26), (x, 27)], S4); p.line([(x, 33), (x, 34)], S4)
    for i in range(7):                                                             # spoked road wheels
        cx = 8 + i * 8
        p.ellipse(cx - 3, 28, cx + 3, 33, fill=S3, outline=K)
        ang = 2 * math.pi * k / n + i
        sx, sy = round(2.2 * math.cos(ang)), round(2.2 * math.sin(ang))
        p.line([(cx - sx, 30.5 - sy * 0.8), (cx + sx, 30.5 + sy * 0.8)], K); p.pt(cx, 30, O2)
    p.poly([(5, 12 + sink), (52, 12 + sink), (60, 18 + sink), (60, 27), (3, 27), (2, 18 + sink)], fill=PL2, outline=K)   # hull
    p.rect(8, 13 + sink, 50, 16 + sink, fill=PL); p.line([(8, 13 + sink), (50, 13 + sink)], WH)
    drop = 2 if open_ else 0
    p.rect(5, 20 + sink, 58, 23 + sink + drop, fill=PL3, outline=K if open_ else None)   # side skirt (drops when open)
    for x in (10, 20, 30, 40, 50):
        p.pt(x, 21 + sink, O1); p.pt(x, 19 + sink, S4)                              # rivets
    if open_:
        for x in range(8, 50, 9):                                                  # glowing grille on the skirt gap
            p.line([(x, 24 + sink), (x + 5, 24 + sink)], Y1)
    for i in range(3):                                                             # hazard stripes on the nose
        p.line([(53 + i * 2, 26), (55 + i * 2, 20 + sink)], HZ if i % 2 == 0 else K)
    p.pie(20, 0 + sink, 46, 26 + sink, 180, 360, fill=PL, outline=K)               # turret dome
    p.line([(23, 6 + sink), (43, 6 + sink)], WH); p.line([(22, 12 + sink), (44, 12 + sink)], PL3)
    scan = 30 + round(4 * math.sin(2 * math.pi * k / n))                            # the sensor eye sweeps along its slit
    p.rect(28, 5 + sink, 38, 8 + sink, fill=K)
    p.rect(scan - 1, 6 + sink, scan + 2, 7 + sink, fill=R1 if not open_ else Y1); p.pt(scan + 1, 6 + sink, WH)
    if open_:
        p.poly([(24, 1 + sink), (31, -3 + sink + 3), (33, 4 + sink)], fill=PL, outline=K)   # hatch popped up
        p.rect(30, 13 + sink, 38, 15 + sink, fill=O1); p.line([(31, 14 + sink), (37, 14 + sink)], WH)
    p.rect(40, 6, 63, 11, fill=S3, outline=K)                                      # cannon (tip x 63, y 8)
    p.rect(42, 7, 54, 9, fill=O1 if open_ else S2)
    for x in (47, 52):
        p.line([(x, 6), (x, 11)], S1)
    p.rect(58, 6, 63, 11, fill=S1, outline=K); p.pt(63, 8, R1); p.pt(63, 9, R1)
    p.rect(0, 14 + sink, 5, 22 + sink, fill=S1, outline=K); p.pt(2, 17 + sink, O1); p.pt(2, 19 + sink, O2)    # exhaust
    if open_ or k % 2 == 0:
        p.pt(0, 17 + sink, Y1)
    p.line([(46, 12 + sink), (46, 8 + sink)], S3); p.pt(46, 7 + sink, R1 if k % 3 == 0 else S1)              # aerial
    return im


# ---------------------------------------------------------------- convoy (Phase 7.5): the people the hexapod protects
# Tiny people (8x12, feet on row 11) in pale clothes so the game can tint every one differently. Frames: 0-5 walk,
# 6 stand, 7 cheer (both arms up, off the ground), 8 duck (hands over the head).
def person(kind, i):
    im, d = new(8, 12)
    skin, hair, cloth, dark = C(238, 196, 160), C(70, 50, 44), C(228, 228, 232), C(150, 154, 170)
    if kind == "walk":
        ph = 2 * math.pi * i / 6
        bob = 1 if math.sin(2 * ph) > 0.2 else 0
        sw = round(1.6 * math.sin(ph))
    elif kind == "cheer":
        bob, sw = (0 if i == 0 else 1), 0
    else:
        bob, sw = 0, 0
    top = 1 + bob
    if kind == "duck":
        top += 2
    # legs
    if kind == "walk":
        pt(d, 3 + sw, 10, dark); pt(d, 3 + sw, 11, K); pt(d, 4 - sw, 10, cloth); pt(d, 4 - sw, 11, K)
        d.rectangle([3, top + 5, 4, 9], fill=dark)
    elif kind == "cheer":
        d.rectangle([3, top + 5, 4, 10 - bob], fill=dark); pt(d, 3, 11 - bob, K); pt(d, 4, 11 - bob, K)
    elif kind == "duck":
        d.rectangle([2, top + 5, 5, 10], fill=dark); pt(d, 2, 11, K); pt(d, 5, 11, K)
    else:
        d.rectangle([3, top + 5, 4, 10], fill=dark); pt(d, 3, 11, K); pt(d, 4, 11, K)
    # torso + head
    d.rectangle([2, top + 2, 5, top + 5], fill=cloth, outline=None)
    d.rectangle([2, top + 5, 5, top + 5], fill=dark)
    d.rectangle([3, top - 1, 4, top + 1], fill=skin); pt(d, 3, top - 1, hair); pt(d, 4, top - 1, hair); pt(d, 2, top, hair)
    # arms
    if kind == "cheer":
        pt(d, 1, top + 1, skin); pt(d, 1, top, skin); pt(d, 1, top - 1, skin)
        pt(d, 6, top + 1, skin); pt(d, 6, top, skin); pt(d, 6, top - 1, skin)
    elif kind == "duck":
        pt(d, 2, top, skin); pt(d, 5, top, skin); pt(d, 2, top - 1, skin); pt(d, 5, top - 1, skin)
    else:
        pt(d, 1, top + 3, skin); pt(d, 6, top + 3, skin)
        if kind == "walk":
            pt(d, 1, top + 3 - (sw > 0), skin); pt(d, 6, top + 3 + (sw > 0), skin)
    return im


def wheel(d, cx, cy, r, k, spin=True):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=K)
    d.ellipse([cx - r + 1, cy - r + 1, cx + r - 1, cy + r - 1], fill=S2)
    a = math.pi * k / 4 if spin else 0
    sx, sy = round((r - 1) * math.cos(a)), round((r - 1) * math.sin(a))
    d.line([(cx - sx, cy - sy), (cx + sx, cy + sy)], fill=S4)
    pt(d, cx, cy, O2)


OLIVE, OLIVE2, OLIVE3 = C(112, 128, 88), C(84, 98, 66), C(58, 70, 48)
RED_CROSS = C(236, 52, 60)


def ambulance(k):
    """30x16 military ambulance facing right: olive body, white panel with a red cross, flashing roof light, wheels that roll."""
    im, d = new(30, 16)
    bob = 1 if k % 2 else 0
    d.rectangle([1, 4 + bob, 20, 12 + bob], fill=OLIVE, outline=K)               # box body
    d.rectangle([2, 5 + bob, 19, 5 + bob], fill=OLIVE2 if False else C(150, 168, 120))
    d.rectangle([21, 7 + bob, 28, 12 + bob], fill=OLIVE2, outline=K)             # cab
    d.polygon([(21, 7 + bob), (24, 4 + bob), (27, 7 + bob)], fill=OLIVE2, outline=K)
    d.rectangle([24, 5 + bob, 26, 7 + bob], fill=C(150, 214, 240)); pt(d, 24, 5 + bob, WH)   # windscreen
    d.rectangle([6, 6 + bob, 15, 11 + bob], fill=WH, outline=K)                  # white medical panel
    d.rectangle([10, 7 + bob, 11, 10 + bob], fill=RED_CROSS); d.rectangle([8, 8 + bob, 13, 9 + bob], fill=RED_CROSS)
    d.rectangle([1, 12 + bob, 28, 12 + bob], fill=OLIVE3)
    pt(d, 28, 9 + bob, Y1); pt(d, 28, 10 + bob, Y1)                              # headlight
    d.rectangle([9, 2 + bob, 12, 3 + bob], fill=S2, outline=K)                   # roof light housing
    pt(d, 10, 2 + bob, R1 if k % 4 < 2 else C(80, 120, 255)); pt(d, 11, 2 + bob, R1 if k % 4 >= 2 else C(80, 120, 255))
    wheel(d, 6, 13, 2, k); wheel(d, 24, 13, 2, k)
    return im


def truck(k):
    """34x18 covered troop truck: canvas tarp, cab with a star, big wheels."""
    im, d = new(34, 18)
    bob = 1 if k % 2 else 0
    d.polygon([(1, 12 + bob), (1, 5 + bob), (4, 2 + bob), (21, 2 + bob), (23, 5 + bob), (23, 12 + bob)], fill=C(150, 156, 112), outline=K)   # tarp
    for x in (6, 11, 16):
        d.line([(x, 3 + bob), (x, 11 + bob)], fill=C(120, 126, 88))
    d.line([(3, 4 + bob), (20, 4 + bob)], fill=C(190, 196, 150))
    d.rectangle([24, 6 + bob, 32, 13 + bob], fill=OLIVE, outline=K)              # cab
    d.polygon([(24, 6 + bob), (27, 3 + bob), (31, 6 + bob)], fill=OLIVE2, outline=K)
    d.rectangle([27, 4 + bob, 30, 6 + bob], fill=C(150, 214, 240)); pt(d, 27, 4 + bob, WH)
    d.rectangle([1, 12 + bob, 32, 13 + bob], fill=OLIVE3)
    pt(d, 32, 10 + bob, Y1); pt(d, 32, 11 + bob, Y1)
    pt(d, 27, 9 + bob, WH); pt(d, 26, 10 + bob, WH); pt(d, 28, 10 + bob, WH); pt(d, 27, 11 + bob, WH)   # star
    wheel(d, 7, 14, 3, k); wheel(d, 15, 14, 3, k); wheel(d, 28, 14, 3, k)
    return im


def jeep(k):
    """22x14 open jeep with a mounted gun and a soldier at the wheel."""
    im, d = new(22, 14)
    bob = 1 if k % 2 else 0
    d.rectangle([1, 7 + bob, 20, 11 + bob], fill=OLIVE, outline=K)
    d.rectangle([2, 8 + bob, 19, 8 + bob], fill=C(150, 168, 120))
    d.polygon([(12, 7 + bob), (14, 4 + bob), (17, 4 + bob), (18, 7 + bob)], fill=C(150, 214, 240), outline=K)   # windscreen
    d.rectangle([5, 4 + bob, 8, 7 + bob], fill=C(70, 80, 60), outline=K); pt(d, 6, 3 + bob, C(238, 196, 160)); pt(d, 7, 3 + bob, C(238, 196, 160))   # soldier
    d.line([(4, 4 + bob), (1, 1 + bob)], fill=S3); pt(d, 1, 1 + bob, S4)          # gun on a post
    d.rectangle([2, 10 + bob, 19, 10 + bob], fill=OLIVE3)
    pt(d, 20, 8 + bob, Y1); pt(d, 20, 9 + bob, Y1)
    wheel(d, 5, 11, 2, k); wheel(d, 16, 11, 2, k)
    return im


def convoy():
    sheet([person("walk", i) for i in range(6)] + [person("stand", 0), person("cheer", 0), person("duck", 0), person("cheer", 1)], "convoy_people.png")
    sheet([ambulance(k) for k in range(4)], "convoy_ambulance.png")
    sheet([truck(k) for k in range(4)], "convoy_truck.png")
    sheet([jeep(k) for k in range(4)], "convoy_jeep.png")


def bolt():
    im, d = new(6, 6)
    d.ellipse([0, 0, 5, 5], fill=R1)
    d.rectangle([2, 2, 3, 3], fill=Y1)
    im.save(f"{OUT}/bolt.png")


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
    for near, name in ((False, "hexapod_far.png"), (True, "hexapod_near.png")):
        frames = [legs_frame(near, "walk", k) for k in range(WALK_FRAMES)]
        frames += [legs_frame(near, "idle", 0)] + [legs_frame(near, "latch", k) for k in range(LATCH_STEPS)]
        sheet(frames, name)                                            # 0-11 walk, 12 idle, 13-16 latch steps
    sheet([hull_frame(False), hull_frame(True)], "hexapod_hull.png")   # 0 normal, 1 latched
    turret().save(f"{OUT}/turret.png")
    sheet([flash(k) for k in range(3)], "flash.png")
    sheet([drone(k) for k in range(3)], "drone.png")
    sheet([crawler(k) for k in range(4)], "crawler.png")
    sheet([swooper(k) for k in range(3)], "swooper.png")
    sheet([gunner(k) for k in range(4)], "gunner.png")
    sheet([heavy(k) for k in range(4)], "heavy.png")
    # closed frames first, open frames after (see the boss section); strider 8 + 8, hunter 6 + 6, bulwark 6 + 6
    sheet(rig_sheet(strider, 8, 1.0), "boss_strider.png")
    sheet(rig_sheet(hunter, 6, 1.0), "boss_hunter.png")
    sheet(rig_sheet(bulwark, 6, 1.0), "boss_bulwark.png")
    sheet(rig_sheet(strider, 6, 0.625), "mini_strider.png")      # 40x33
    sheet(rig_sheet(hunter, 4, 0.6333), "mini_hunter.png")       # 38x23
    sheet(rig_sheet(bulwark, 4, 0.625), "mini_bulwark.png")      # 40x23
    convoy()
    bolt()
    sheet([explosion(k) for k in range(6)], "explosion.png")
    bullets(); ground(); sky()
    skyline("far", 320, 110, C(66, 26, 84), 30, 90, C(255, 150, 90), False)
    skyline("mid", 320, 80, C(32, 14, 46), 20, 66, None, True)
    font()
    print("assets written to", os.path.abspath(OUT))
