#!/usr/bin/env python3
"""Phase 8 art: the turret swivel and the three unlockable guns. All original, drawn pixel by pixel in code.
Run from the project root:  python3 tools/gen_gear_assets.py     (requires: pip install pillow)

Kept apart from gen_assets.py on purpose (same reason as gen_terrain_assets.py): gen_assets.py draws from one global random
sequence, so touching it would risk changing the textures it makes later. This script uses no randomness at all and only
writes the files listed below.

The swivel is two parts. The FIXED half (slewing ring + saddle) is part of the hull sprite (gen_assets.py, hull_frame). The
ROTATING half is turret_head.png: a 12x12 ball with a pivot pin in its middle, a bright sensor lens on its front and a hatch
line, drawn over the gun's breech so the barrels look like they come out of it. The game turns it with the gun (same angle),
so the lens visibly travels around the ball while the player aims, and the barrels slide back under the ball on recoil.

Every gun sheet puts the pivot at (6, 7) of its frame, so the pivot sits under the middle of the head and the barrels point
along +x. `muzzle` in src/data/gear.ts is the distance from the pivot to the barrel tip (frame width - 5).

  turret.png         36x14  TRIPLE HAMMER (the starter gun, three barrels)     muzzle 31
  turret_reaper.png  38x14  TWIN REAPER   (two fat shrouded barrels)           muzzle 33
  turret_lance.png   48x14  LONG LANCE    (one long barrel, scope, big brake)  muzzle 43
  turret_head.png    12x12  the rotating swivel head (centre = the pivot)

Phase 9 adds the CHASSIS SKINS: a skin is a whole walker set, legs AND hull. The legs are recoloured in-game with a multiply
tint; the hull gets its own recoloured sheet here (hexapod_hull_<id>.png), so the glow strip can change colour instead of
being muddied by a tint. This needs hexapod_hull.png, so run tools/gen_assets.py first. The skin table below must match
SKINS in src/data/gear.ts (id, tint, glow):

  hexapod_hull_desert.png  hexapod_hull_arctic.png  hexapod_hull_ember.png  hexapod_hull_void.png
"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets")
os.makedirs(OUT, exist_ok=True)
C = lambda r, g, b, a=255: (r, g, b, a)
K, S1, S2, S3, S4 = C(14, 14, 22), C(34, 38, 52), C(66, 74, 94), C(120, 132, 158), C(176, 188, 208)
O1, O2, R1, Y1, WH = C(255, 150, 40), C(196, 86, 30), C(255, 56, 70), C(255, 224, 90), C(255, 255, 255)
CLEAR = (0, 0, 0, 0)


def new(w, h):
    im = Image.new("RGBA", (w, h), CLEAR)
    return im, ImageDraw.Draw(im)


def pt(d, x, y, c):
    d.point((int(x), int(y)), fill=c)


def head():
    """12x12 swivel ball: lens at 3 o'clock (the gun's direction), pivot pin dead centre."""
    im, d = new(12, 12)
    d.ellipse([0, 0, 11, 11], fill=S2, outline=K)
    d.arc([1, 1, 10, 10], 195, 345, fill=S4)                      # light catching the top of the ball
    d.arc([1, 1, 10, 10], 20, 160, fill=S1)                       # shade underneath
    d.line([(2, 6), (4, 6)], fill=K)                              # hatch seam on the back of the ball
    for x, y in ((3, 2), (8, 2), (3, 9), (8, 9)):
        pt(d, x, y, S1)                                           # four bolts
    d.rectangle([8, 5, 10, 6], fill=R1)                           # sensor lens
    pt(d, 10, 5, Y1)
    d.rectangle([5, 5, 6, 6], fill=S4, outline=None)              # pivot pin
    pt(d, 5, 5, WH)
    return im



def triple_hammer():
    im, d = new(36, 14)
    d.rectangle([7, 3, 14, 11], fill=S3, outline=K)               # receiver (its back half hides under the head, even on recoil)
    d.rectangle([8, 4, 13, 5], fill=O1)
    d.rectangle([8, 9, 13, 10], fill=S1)
    d.rectangle([10, 6, 11, 8], fill=O2)
    for y in (3, 6, 9):                                           # three barrels
        d.rectangle([14, y, 31, y + 1], fill=S4)
        d.line([(14, y + 2), (31, y + 2)], fill=S2)
    d.rectangle([14, 2, 15, 12], fill=S1)
    d.rectangle([22, 2, 23, 12], fill=S1)                         # barrel clamp
    d.rectangle([31, 2, 35, 12], fill=S3, outline=K)              # muzzle brake
    for y in (4, 7, 10):
        pt(d, 33, y, K)
    return im


def twin_reaper():
    im, d = new(38, 14)
    d.rectangle([7, 2, 14, 12], fill=S3, outline=K)
    d.rectangle([8, 3, 13, 4], fill=O1)
    d.rectangle([8, 10, 13, 11], fill=O2)
    for y0 in (2, 8):                                             # two fat shrouded barrels
        d.rectangle([14, y0, 33, y0 + 3], fill=S4, outline=K)
        d.line([(15, y0 + 1), (32, y0 + 1)], fill=WH)
        d.line([(15, y0 + 2), (32, y0 + 2)], fill=S3)
        for x in (18, 21, 24, 27):                                # cooling vents
            d.line([(x, y0 + 1), (x, y0 + 2)], fill=S1)
        d.rectangle([33, y0 - 1, 37, y0 + 4], fill=S3, outline=K) # muzzle brake
        pt(d, 35, y0 + 1, K)
        pt(d, 35, y0 + 2, K)
    d.rectangle([14, 6, 33, 7], fill=S1)                          # web between the barrels
    d.rectangle([24, 5, 25, 8], fill=S2)                          # spacer clamp
    return im


def long_lance():
    im, d = new(48, 14)
    d.rectangle([7, 4, 17, 10], fill=S3, outline=K)
    d.rectangle([8, 5, 16, 6], fill=O1)
    d.rectangle([8, 9, 16, 9], fill=S1)
    d.rectangle([17, 6, 41, 7], fill=S4, outline=K)               # the long barrel
    d.line([(18, 6), (41, 6)], fill=WH)
    d.line([(17, 5), (41, 5)], fill=S2)                           # upper rail
    for x in (26, 34):                                            # stabiliser fins
        d.rectangle([x, 3, x + 1, 10], fill=S2, outline=K)
    d.rectangle([19, 1, 27, 3], fill=S2, outline=K)               # scope
    d.rectangle([20, 2, 21, 2], fill=R1)
    pt(d, 21, 2, Y1)
    d.rectangle([41, 3, 47, 11], fill=S3, outline=K)              # big muzzle brake
    for y in (5, 7, 9):
        d.line([(43, y), (45, y)], fill=K)
    return im


# id -> (multiply tint for the grey armour, glow strip colour). Keep in step with SKINS in src/data/gear.ts.
SKINS = {
    "desert": ((0xFF, 0xD9, 0xA0), (255, 190, 70)),
    "arctic": ((0xBF, 0xE4, 0xFF), (90, 220, 255)),
    "ember": ((0xFF, 0x9A, 0x82), (255, 70, 50)),
    "void": ((0xC7, 0xA0, 0xFF), (200, 90, 255)),
}
GLOW_1, GLOW_2 = (255, 150, 40), (196, 86, 30)  # the two oranges of the steel hull's glow strip and lights


def chassis_skin(hull, tint, glow):
    """Recolour the steel hull sheet: the glow oranges become `glow`, every other opaque pixel except the red lens and the
    yellow spark is multiplied by `tint` (the same way the game tints the legs), so hull and legs read as one set."""
    out = hull.copy()
    px = out.load()
    keep = {(255, 56, 70), (255, 224, 90)}
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a == 0 or (r, g, b) in keep:
                continue
            if (r, g, b) == GLOW_1:
                px[x, y] = (*glow, a)
            elif (r, g, b) == GLOW_2:
                px[x, y] = (int(glow[0] * 0.77), int(glow[1] * 0.77), int(glow[2] * 0.77), a)
            else:
                px[x, y] = (r * tint[0] // 255, g * tint[1] // 255, b * tint[2] // 255, a)
    return out


def chassis_skins():
    src = os.path.join(OUT, "hexapod_hull.png")
    if not os.path.exists(src):
        raise SystemExit("hexapod_hull.png is missing - run tools/gen_assets.py first")
    hull = Image.open(src).convert("RGBA")
    for sid, (tint, glow) in SKINS.items():
        chassis_skin(hull, tint, glow).save(f"{OUT}/hexapod_hull_{sid}.png")


if __name__ == "__main__":
    chassis_skins()
    head().save(f"{OUT}/turret_head.png")
    triple_hammer().save(f"{OUT}/turret.png")
    twin_reaper().save(f"{OUT}/turret_reaper.png")
    long_lance().save(f"{OUT}/turret_lance.png")
    print("gear assets written to", os.path.abspath(OUT))
