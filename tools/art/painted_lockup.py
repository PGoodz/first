#!/usr/bin/env python3
"""
The painted lockup: the raccoon and the STRAIGHT GOODZ wordmark in one red, worked over so it looks
hand-painted on the garment: dry-brush streaks through the fill, chewed edges, scratches and a few
breaks running through the mark, and flicks of paint around it. Writes

    assets/logos/raccoon-lockup-painted-red.png

    python3 tools/art/painted_lockup.py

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


def crack(draw, rnd, w, h, x, y, ang, length, width):
    """A break: a jagged random walk that thins out as it runs, with the odd forked hairline."""
    steps = int(length / 14)
    for i in range(steps):
        ang += rnd.uniform(-0.45, 0.45)
        nx, ny = x + math.cos(ang) * 14, y + math.sin(ang) * 14
        wd = max(1, int(width * (1 - i / steps) + rnd.uniform(-1, 1)))
        draw.line((x, y, nx, ny), fill=0, width=wd)
        if rnd.random() < 0.06:
            crack(draw, rnd, w, h, x, y, ang + rnd.choice((-1, 1)) * rnd.uniform(0.6, 1.2), length * 0.25, max(1, wd // 2))
        x, y = nx, ny


def main():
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
    # 3. scratches: long thin cuts, most running one way like a blade dragged across
    for _ in range(170):
        ang = math.radians(rnd.gauss(-30, 16) if rnd.random() < 0.8 else rnd.uniform(0, 180))
        L = rnd.uniform(0.04, 0.3) * W
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        pts = [(x, y)]
        for _ in range(4):
            x += math.cos(ang) * L / 4 + rnd.uniform(-3, 3); y += math.sin(ang) * L / 4 + rnd.uniform(-3, 3)
            pts.append((x, y))
        dr.line(pts, fill=0, width=rnd.choice((2, 2, 3, 3, 4, 6)))
    # 4. breaks: a handful of cracks right through the raccoon and the letters
    for _ in range(9):
        crack(dr, rnd, W, H, rnd.uniform(0.1, 0.9) * W, rnd.uniform(0.1, 0.9) * H, rnd.uniform(0, math.tau), rnd.uniform(0.25, 0.6) * W, rnd.uniform(7, 15))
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

    m = m.filter(ImageFilter.GaussianBlur(0.6))
    out = Image.new("RGBA", (W, H), RED + (0,)); out.putalpha(m)
    out = out.crop(out.getbbox())
    path = os.path.join(LOGOS, "raccoon-lockup-painted-red.png")
    out.save(path, optimize=True)
    print("wrote", os.path.relpath(path), out.size)


if __name__ == "__main__":
    main()
