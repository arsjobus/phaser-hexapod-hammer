#!/usr/bin/env python3
"""Phase 9: itch.io cover art, built only from the game's own sprites and its own pixel font (nothing third-party).
Run from the project root after the other generators:  python3 tools/gen_cover.py     (requires: pip install pillow)

  release/cover_630x500.png   the itch.io cover (630x500 is the size itch recommends; it is shown at 315x250 on listings)
  release/banner_1280x720.png a wide image for the top of the page / social posts

The scene is drawn at the game's pixel size and scaled up with nearest-neighbour, so it looks like a game screenshot.
"""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..")
A = os.path.join(ROOT, "public", "assets")
OUT = os.path.join(ROOT, "release")
os.makedirs(OUT, exist_ok=True)
FONT_CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:!/-%+"  # same order as src/config.ts FONT_CHARS


def load(name):
    return Image.open(os.path.join(A, name + ".png")).convert("RGBA")


def frame(sheet, i, w, h):
    return sheet.crop((i * w, 0, (i + 1) * w, h))


def tint(im, t):
    o = im.copy()
    px = o.load()
    for y in range(o.height):
        for x in range(o.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (r * t[0] // 255, g * t[1] // 255, b * t[2] // 255, a)
    return o


def text(canvas, s, x, y, scale, color, shadow=(11, 6, 20)):
    """Draw `s` with the game's 4x6 bitmap font (font.png, 11 glyphs per row) at integer `scale`."""
    font = load("font")
    cx = x
    for ch in s:
        i = FONT_CHARS.index(ch)
        g = frame_font(font, i)
        for col, off in ((shadow, scale), (color, 0)):
            solid = Image.new("RGBA", g.size, col + (255,))
            solid.putalpha(g.split()[3])
            big = solid.resize((g.width * scale, g.height * scale), Image.NEAREST)
            canvas.alpha_composite(big, (cx + off, y + off))
        cx += 4 * scale


def frame_font(font, i):
    return font.crop(((i % 11) * 4, (i // 11) * 6, (i % 11) * 4 + 4, (i // 11) * 6 + 6))


def scene(w, h):
    """A w x h game-pixel picture: dusk sky, skylines, ground, the walker firing, its convoy behind and enemies ahead."""
    im = Image.new("RGBA", (w, h), (11, 6, 20, 255))
    sky, far, mid, ground = load("sky"), load("far"), load("mid"), load("ground")
    gy = int(h * 0.80)
    for x in range(0, w, sky.width):
        im.alpha_composite(sky, (x, 0))
    for layer, y in ((far, gy - far.height + 6), (mid, gy - mid.height + 6)):
        for x in range(0, w, layer.width):
            im.alpha_composite(layer, (x, y))
    for x in range(0, w, ground.width):
        for y in range(gy, h, ground.height):
            im.alpha_composite(ground, (x, y))
    # convoy behind the walker
    people = load("convoy_people")
    for i, fx in enumerate((0, 1, 2, 3, 4)):
        im.alpha_composite(frame(people, fx, 8, 12), (int(w * 0.04) + i * 9, gy - 11))
    amb = load("convoy_ambulance")
    im.alpha_composite(amb.crop((0, 0, amb.width // max(1, amb.width // 32 if amb.width >= 64 else 1), amb.height)), (int(w * 0.10), gy - amb.height + 1))
    # the walker (idle frame): far legs, hull, near legs, gun
    far_l, hull, near_l = load("hexapod_far"), load("hexapod_hull"), load("hexapod_near")
    wx, wy = int(w * 0.26) - 36, gy - 46
    for part in (frame(far_l, 12, 72, 48), frame(hull, 0, 72, 48), frame(near_l, 12, 72, 48)):
        im.alpha_composite(part, (wx, wy))
    gun = load("turret")
    gx, gy2 = wx + 36, wy + 13
    im.alpha_composite(gun, (gx - 6, gy2 - 7))
    im.alpha_composite(load("turret_head"), (gx - 6, gy2 - 6))
    # muzzle flash + rounds streaming right
    flash = frame(load("flash"), 2, 16, 16)
    for dy in (-3, 0, 3):
        im.alpha_composite(flash, (gx + 28, gy2 - 8 + dy))
    bullet = load("bullet_b")
    for k in range(7):
        for dy in (-3, 0, 3):
            im.alpha_composite(bullet, (gx + 44 + k * 14, gy2 - bullet.height // 2 + dy + k * (dy // 3)))
    # enemies ahead
    crawler, drone = load("crawler"), load("drone")
    for i in range(3):
        im.alpha_composite(frame(crawler, i % 4, 16, 12).transpose(Image.FLIP_LEFT_RIGHT), (int(w * 0.70) + i * 22, gy - 11))
    for i in range(3):
        im.alpha_composite(frame(drone, i % 4, 12, 12).transpose(Image.FLIP_LEFT_RIGHT), (int(w * 0.62) + i * 24, int(h * 0.30) + (i % 2) * 14))
    return im


def make(path, W, H, zoom, title_scale, tag):
    gw, gh = W // zoom, H // zoom
    big = scene(gw, gh).resize((gw * zoom, gh * zoom), Image.NEAREST)
    canvas = Image.new("RGBA", (W, H), (11, 6, 20, 255))
    canvas.alpha_composite(big, ((W - big.width) // 2, 0))
    shade = Image.new("RGBA", (W, int(H * 0.30)), (11, 6, 20, 140))
    canvas.alpha_composite(shade, (0, 0))
    title = "HEXAPOD HAMMER"
    tw = len(title) * 4 * title_scale
    text(canvas, title, (W - tw) // 2, int(H * 0.05), title_scale, (255, 150, 40))
    sub_scale = max(2, title_scale // 3)
    tw = len(tag) * 4 * sub_scale
    text(canvas, tag, (W - tw) // 2, int(H * 0.05) + 6 * title_scale + 8, sub_scale, (184, 192, 216))
    canvas.convert("RGB").save(path)
    print("wrote", os.path.abspath(path))


if __name__ == "__main__":
    make(os.path.join(OUT, "cover_630x500.png"), 630, 500, 5, 8, "HOLD THE LINE. KEEP THEM SAFE.")
    make(os.path.join(OUT, "banner_1280x720.png"), 1280, 720, 6, 12, "A MUSIC-SYNCED WALKER SHOOTER")
