#!/usr/bin/env python3
"""
The painted lockup: the raccoon and the STRAIGHT GOODZ wordmark in one red, worked over so it looks
hand-painted on the garment: dry-brush streaks through the fill, chewed edges, scratches and a few
breaks running through the mark, and flicks of paint around it. Writes

    assets/logos/raccoon-lockup-painted-red.png             red, for dark garments
    assets/logos/raccoon-lockup-painted-red-black.png       red on a black backing, for any garment
    assets/logos/raccoon-lockup-painted-red-white.png       red painted over white, the scratches show white
    assets/logos/raccoon-lockup-painted-white.png           white, one colour
    assets/logos/raccoon-lockup-painted-red-black-key.png   red on a black backing with a white keyline

    python3 tools/art/painted_lockup.py                      # all of them
    python3 tools/art/painted_lockup.py raccoon-lockup-painted-white.png

The seed keeps it the same on every run; change SEED for a different set of scratches.
"""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = os.path.dirname(os.path.abspath(__file__))
LOGOS = os.path.join(os.path.dirname(os.path.dirname(ART)), "assets", "logos")
RED = (209, 38, 30)
SEED = 26


def noise(w, h, rng, cell, stretch=1.0, angle=0.0):
    """Smooth value noise: random cells blown up; stretch > 1 drags it into brush streaks."""
    nw, nh = max(2, int(w / (cell * stretch))), max(2, int(h / cell))
    n = Image.fromarray((rng.random((nh, nw)) * 255).astype("uint8"), "L")
    n = n.resize((int(w * 1.4), int(h * 1.4)), Image.BICUBIC).rotate(angle, resample=Image.BICUBIC)
    x, y = (n.width - w) // 2, (n.height - h) // 2
    return np.asarray(n.crop((x, y, x + w, y + h))).astype(np.float32) / 255.0


def crack(draws, rnd, w, h, x, y, ang, length, width):
    """A break: a jagged random walk that thins out as it runs, with the odd forked hairline."""
    steps = int(length / 14)
    for i in range(steps):
        ang += rnd.uniform(-0.45, 0.45)
        nx, ny = x + math.cos(ang) * 14, y + math.sin(ang) * 14
        wd = max(1, int(width * (1 - i / steps) + rnd.uniform(-1, 1)))
        for draw, fill in draws: draw.line((x, y, nx, ny), fill=fill, width=wd)
        if rnd.random() < 0.06:
            crack(draws, rnd, w, h, x, y, ang + rnd.choice((-1, 1)) * rnd.uniform(0.6, 1.2), length * 0.25, max(1, wd // 2))
        x, y = nx, ny


def paint():
    """The distressed mask (scratches, breaks, flicks) and the clean mark it was made from, same size."""
    src = Image.open(os.path.join(LOGOS, "raccoon-lockup-red-black.png")).convert("RGBA")
    src = src.crop(src.getbbox())
    pad = 60
    W, H = src.width + pad * 2, src.height + pad * 2
    base = Image.new("L", (W, H), 0); base.paste(src.split()[3], (pad, pad))
    rng = np.random.default_rng(SEED); rnd = random.Random(SEED)
    a = np.asarray(base).astype(np.float32)

    # 1. chewed edges: push the anti-aliased rim around with noise, then re-threshold it rough
    d = noise(W, H, rng, 9) - 0.5
    rim = (a > 0) & (a < 255)
    a = np.where(rim, np.clip(a + d * 260, 0, 255), a)
    a = np.where(a > 110, 255, np.where(a > 70, a, 0))

    # 2. dry brush: diagonal streak gaps through the fill, heavier toward the edges, and a slight
    #    unevenness in the paint itself
    inner = np.asarray(base.filter(ImageFilter.MinFilter(25))).astype(np.float32) / 255.0
    streak = noise(W, H, rng, 6, stretch=14, angle=-28)
    streak2 = noise(W, H, rng, 4, stretch=22, angle=-32)
    gaps = (streak < 0.2 - 0.08 * inner) | (streak2 < 0.07)
    a = np.where(gaps, a * 0.08, a)
    a = a * (0.86 + 0.14 * noise(W, H, rng, 40))

    m = Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "L")
    dr = ImageDraw.Draw(m)
    # everything the paint lost: on a backed print the cuts go through the backing too, down to the garment
    cuts = Image.fromarray(np.where(gaps, 235, 0).astype("uint8"), "L")
    dc = ImageDraw.Draw(cuts)
    # 3. scratches: long thin cuts, most running one way like a blade dragged across
    for _ in range(170):
        ang = math.radians(rnd.gauss(-30, 16) if rnd.random() < 0.8 else rnd.uniform(0, 180))
        L = rnd.uniform(0.04, 0.3) * W
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        pts = [(x, y)]
        for _ in range(4):
            x += math.cos(ang) * L / 4 + rnd.uniform(-3, 3); y += math.sin(ang) * L / 4 + rnd.uniform(-3, 3)
            pts.append((x, y))
        wd = rnd.choice((2, 2, 3, 3, 4, 6))
        dr.line(pts, fill=0, width=wd); dc.line(pts, fill=255, width=wd)
    # 4. breaks: a handful of cracks right through the raccoon and the letters
    for _ in range(9):
        crack(((dr, 0), (dc, 255)), rnd, W, H, rnd.uniform(0.1, 0.9) * W, rnd.uniform(0.1, 0.9) * H, rnd.uniform(0, math.tau), rnd.uniform(0.25, 0.6) * W, rnd.uniform(7, 15))
    # 5. paint flicks and drips around the mark
    for _ in range(140):
        r = rnd.uniform(2, 11) if rnd.random() < 0.85 else rnd.uniform(12, 20)
        ang = rnd.uniform(0, math.tau); dist = rnd.uniform(0.42, 0.56)
        x = W / 2 + math.cos(ang) * W * dist; y = H / 2 + math.sin(ang) * H * dist
        if 0 < x < W and 0 < y < H: dr.ellipse((x - r, y - r, x + r, y + r), fill=rnd.randint(170, 255))
    for _ in range(7):   # drips off the bottom of the letters
        x = rnd.uniform(0.15, 0.85) * W
        col = np.asarray(m)[:, int(x)]
        ys = np.nonzero(col > 200)[0]
        if not len(ys): continue
        y0 = ys.max(); L = rnd.uniform(18, 70); wd = rnd.uniform(5, 9)
        dr.rounded_rectangle((x - wd / 2, y0 - 4, x + wd / 2, min(H - 2, y0 + L)), radius=wd / 2, fill=235)

    return m.filter(ImageFilter.GaussianBlur(0.6)), base, cuts.filter(ImageFilter.GaussianBlur(0.6))


def backing(base, rng):
    """A dark backing under the mark: the raccoon as a solid silhouette (so its mask reads dark on any
    garment) and the wordmark grown a few pixels, with the same chewed edge as the paint."""
    S = base.point(lambda v: 255 if v > 40 else 0)
    a = np.asarray(S) > 0; H, W = a.shape
    rows = a.any(1); lo, hi = int(H * 0.3), int(H * 0.75)
    best, run, start, split = 0, 0, lo, int(H * 0.55)
    for y in range(lo, hi):
        if not rows[y]:
            run += 1
            if run > best: best, split = run, y - run // 2
        else: run = 0
    k = 4   # work at a quarter size: closing and hole filling are slow at full size
    rac = S.crop((0, 0, W, split)).resize((W // k, max(1, split // k)), Image.BILINEAR).point(lambda v: 255 if v > 60 else 0)
    padd = 20
    big = Image.new("L", (rac.width + padd * 2, rac.height + padd * 2), 0); big.paste(rac, (padd, padd))
    big = big.filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.MinFilter(23))     # close the gaps between the fur strokes
    flood = big.copy(); ImageDraw.floodfill(flood, (0, 0), 128)                         # everything reached from outside
    solid = flood.point(lambda v: 0 if v == 128 else 255).crop((padd, padd, padd + rac.width, padd + rac.height))
    solid = solid.resize((W, split), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 110 else 0)
    word = S.crop((0, split, W, H)).filter(ImageFilter.MaxFilter(15))
    out = Image.new("L", (W, H), 0); out.paste(solid, (0, 0)); out.paste(word, (0, split))
    out = Image.fromarray(np.maximum(np.asarray(out), np.asarray(S.filter(ImageFilter.MaxFilter(15))))).filter(ImageFilter.MaxFilter(5))
    d = noise(W, H, rng, 9) - 0.5
    b = np.asarray(out.filter(ImageFilter.GaussianBlur(2))).astype(np.float32)
    b = np.where(b + d * 200 > 128, 255, 0).astype("uint8")
    return Image.fromarray(b, "L").filter(ImageFilter.GaussianBlur(0.6))


def layered(layers, size):
    """Stack (alpha, colour) layers, bottom first, into one RGBA image."""
    W, H = size
    rgb = np.zeros((H, W, 3), np.float32); alpha = np.zeros((H, W), np.float32)
    for m, col in layers:
        a = np.asarray(m).astype(np.float32)[..., None] / 255.0
        rgb = rgb * (1 - a) + np.array(col, np.float32) * a
        alpha = alpha + (1 - alpha) * a[..., 0]
    out = np.dstack([np.clip(rgb / np.maximum(alpha[..., None], 1e-6), 0, 255), alpha * 255]).astype("uint8")
    im = Image.fromarray(out, "RGBA")
    return im.crop(im.getbbox())


# The painted print in a few colourways. The plain red reads as a raccoon only on dark garments: its
# dark mask is the garment showing through, so on grey the mask goes light and the face changes.
BLACK, WHITE = (18, 18, 20), (244, 241, 234)
def cut(layer, cuts):
    """Take the scratches, breaks and dry-brush gaps out of a layer, so the garment shows through them."""
    return Image.fromarray((np.asarray(layer).astype(np.float32) * (1 - np.asarray(cuts).astype(np.float32) / 255)).astype("uint8"), "L")


def variants(m, base, rng, cuts):
    size = m.size
    back = cut(backing(base, rng), cuts)
    clean = base.filter(ImageFilter.MinFilter(3))
    key = cut(Image.fromarray(np.clip(np.asarray(back.filter(ImageFilter.MaxFilter(17))).astype(int) - np.asarray(back).astype(int), 0, 255).astype("uint8")), cuts)
    return {
        "raccoon-lockup-painted-red.png":           layered([(m, RED)], size),                          # dark garments
        "raccoon-lockup-painted-red-black.png":     layered([(back, BLACK), (m, RED)], size),           # red on a black backing (the raccoon's mask); scratches cut through to the garment
        "raccoon-lockup-painted-red-white.png":     layered([(clean, WHITE), (m, RED)], size),          # red painted over white: the scratches show white
        "raccoon-lockup-painted-white.png":         layered([(m, WHITE)], size),                        # one colour, light: grey and colours
        "raccoon-lockup-painted-red-black-key.png": layered([(key, WHITE), (back, BLACK), (m, RED)], size),   # black backing with a white keyline
    }


def main(names=None):
    rng = np.random.default_rng(SEED + 1)
    m, base, cuts = paint()
    for name, im in variants(m, base, rng, cuts).items():
        if names and name not in names: continue
        im.save(os.path.join(LOGOS, name), optimize=True)
        print("wrote", name, im.size)


if __name__ == "__main__":
    import sys
    main(sys.argv[1:] or None)
