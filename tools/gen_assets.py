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


# ---------------------------------------------------------------- bosses (Phase 7)
# Drawn in light plate colours so the game can palette-swap them with a multiply tint (data/bosses.ts). All face
# RIGHT (the game flips them). Big rigs: strider 64x52 (feet on row 51), hunter 60x36 (flyer), bulwark 64x36 (feet
# on row 35). The mini rigs are the same drawings shrunk with nearest-neighbour, so they stay crisp.
PL, PL2, PL3 = C(214, 198, 222), C(160, 142, 182), C(104, 88, 130)   # plate light / mid / dark


def strider(k):
    """64x52 four-legged striding walker: slab torso, big shoulder cannon, glowing back reactor (4 frames)."""
    im, d = new(64, 52)
    ph = k * 2 * math.pi / 4

    def leg(hx, phase, col):
        fx = hx + 5 * math.cos(phase)
        fy = 51 - 4 * max(0, math.sin(phase))
        kx = hx - 5 + (fx - hx) * 0.3
        d.line([(hx, 30), (round(kx), 40)], fill=col, width=5)
        d.line([(round(kx), 40), (round(fx), round(fy) - 3)], fill=col, width=5)
        d.rectangle([round(fx) - 6, round(fy) - 3, round(fx) + 6, round(fy)], fill=S3, outline=K)
        pt(d, round(kx), 40, O1)                                                # knee glow
    leg(18, ph + math.pi, PL3); leg(42, ph, PL3)                                # far legs
    d.polygon([(6, 14), (50, 14), (58, 21), (58, 34), (5, 34), (3, 22)], fill=PL2, outline=K)   # torso
    d.rectangle([9, 15, 48, 19], fill=PL)                                       # top armour
    d.line([(9, 15), (48, 15)], fill=WH)
    d.rectangle([0, 17, 9, 30], fill=S1, outline=K)                             # back reactor housing
    d.rectangle([2, 19, 7, 28], fill=O2); d.rectangle([3, 21, 6, 26], fill=O1); pt(d, 4, 23, Y1)
    d.polygon([(40, 5), (54, 5), (60, 14), (38, 14)], fill=PL, outline=K)       # head
    d.rectangle([47, 8, 59, 11], fill=K); d.rectangle([50, 9, 59, 10], fill=R1); pt(d, 58, 9, Y1)   # visor
    d.rectangle([34, 8, 44, 18], fill=PL, outline=K)                            # shoulder pauldron
    for x in (36, 40): pt(d, x, 10, O1)
    d.rectangle([48, 22, 63, 27], fill=S3, outline=K)                           # shoulder cannon
    d.rectangle([58, 23, 63, 26], fill=S1); pt(d, 63, 24, R1); pt(d, 63, 25, R1)
    for x in (12, 18, 24): d.line([(x, 25), (x, 31)], fill=O2); pt(d, x, 25, O1)   # belly vents
    d.line([(14, 5), (17, 14)], fill=S3); d.line([(22, 3), (24, 14)], fill=S3)  # roof spikes
    leg(26, ph + math.pi, PL2); leg(50, ph, PL2)                                # near legs
    return im


def hunter(k):
    """60x36 flyer: manta hull, flapping wings, belly cannon, red visor (3 frames)."""
    im, d = new(60, 36)
    wy = [0, 5, 11][k]
    d.polygon([(26, 14), (8, wy + 2), (36, 14)], fill=PL3, outline=K)           # far wing
    d.polygon([(4, 19), (18, 10), (46, 10), (58, 20), (46, 29), (16, 29)], fill=PL2, outline=K)   # hull
    d.polygon([(18, 10), (46, 10), (52, 16), (12, 16)], fill=PL)                # top plating
    d.line([(18, 10), (46, 10)], fill=WH)
    d.rectangle([40, 14, 54, 19], fill=K); d.rectangle([44, 15, 54, 18], fill=R1); pt(d, 52, 15, Y1)   # visor
    d.rectangle([40, 24, 59, 28], fill=S3, outline=K); d.rectangle([55, 25, 59, 27], fill=S1); pt(d, 59, 26, R1)   # belly cannon
    d.rectangle([0, 17, 6, 25], fill=S1, outline=K); d.rectangle([0, 19, 3, 23], fill=O1); pt(d, 1, 21, Y1)    # thruster
    for x in (14, 20, 26): d.line([(x, 22), (x, 26)], fill=O2); pt(d, x, 22, O1)
    d.polygon([(30, 20), (14, 34 - wy), (40, 21)], fill=PL2, outline=K)         # near wing
    return im


def bulwark(k):
    """64x36 armoured tread tank: skirted hull, turret dome, long cannon (3 frames of rolling treads)."""
    im, d = new(64, 36)
    d.rounded_rectangle([2, 25, 61, 35], radius=5, fill=S1, outline=K)          # tread base
    for i in range(9):
        x = 6 + i * 6.5 - (k * 2.2)
        if 4 <= x <= 59:
            d.ellipse([x - 2, 28, x + 2, 32], fill=S3, outline=K)
    d.polygon([(5, 12), (52, 12), (60, 18), (60, 27), (3, 27), (2, 18)], fill=PL2, outline=K)   # hull
    d.rectangle([8, 13, 50, 16], fill=PL); d.line([(8, 13), (50, 13)], fill=WH)
    d.rectangle([5, 20, 58, 23], fill=PL3)                                      # side skirt
    for x in (10, 20, 30, 40, 50): pt(d, x, 21, O1)                             # rivets
    d.pieslice([20, 0, 46, 26], 180, 360, fill=PL, outline=K)                   # turret dome
    d.rectangle([29, 5, 36, 8], fill=K); d.rectangle([30, 6, 36, 7], fill=R1)   # sensor slit
    d.rectangle([40, 20 - 14, 63, 20 - 9], fill=S3, outline=K)                  # cannon (tip at x 63, y 8)
    d.rectangle([58, 7, 63, 10], fill=S1); pt(d, 63, 8, R1); pt(d, 63, 9, R1)
    d.rectangle([0, 14, 5, 22], fill=S1, outline=K); pt(d, 2, 17, O1); pt(d, 2, 19, O2)   # exhaust
    return im


def shrink(frames, w, h):
    return [f.resize((w, h), Image.NEAREST) for f in frames]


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
    big = {"strider": [strider(k) for k in range(4)], "hunter": [hunter(k) for k in range(3)], "bulwark": [bulwark(k) for k in range(3)]}
    for name, fr in big.items():
        sheet(fr, f"boss_{name}.png")
    sheet(shrink(big["strider"], 40, 33), "mini_strider.png")
    sheet(shrink(big["hunter"], 38, 23), "mini_hunter.png")
    sheet(shrink(big["bulwark"], 40, 23), "mini_bulwark.png")
    bolt()
    sheet([explosion(k) for k in range(6)], "explosion.png")
    bullets(); ground(); sky()
    skyline("far", 320, 110, C(66, 26, 84), 30, 90, C(255, 150, 90), False)
    skyline("mid", 320, 80, C(32, 14, 46), 20, 66, None, True)
    font()
    print("assets written to", os.path.abspath(OUT))
