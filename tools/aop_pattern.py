#!/usr/bin/env python3
"""
Hand-painted raccoon all-over pattern for the all-over-print tee.

Scatters the raccoon head at many sizes across the print panel, gives each one a dry-brush /
scratchy paint texture and rough edges while keeping the face readable, adds a little splatter,
and composes it on a flat shirt colour. Writes opaque PNGs at Printful's printfile size.

    python3 tools/aop_pattern.py            # writes assets/logos/aop-*.png

Colourways: red on white, white on black, red on black.
"""
import os, random, math
import numpy as np
from PIL import Image, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGOS = os.path.join(ROOT, "assets", "logos")
RED = (209, 38, 30)
WHITE = (255, 255, 255)
BLACK = (12, 12, 13)

PANEL = (5250, 6750)   # Printful AOP oversized tee front/back printfile at 150 dpi
SLEEVE = (5250, 3000)
WORK = 0.5             # render at half size, upscale at the end (keeps it fast; the paint look hides it)

head_src = Image.open(os.path.join(LOGOS, "raccoon.png")).convert("RGBA")
head_src = head_src.crop(head_src.getbbox())
HEAD_ALPHA = head_src.split()[3]


def streak_noise(w, h, rng, scale=6, angle=0):
    """Dry-brush streaks: low-res noise stretched along one axis, then rotated a little."""
    nw, nh = max(2, w // (scale * 10)), max(2, h // scale)
    n = Image.fromarray((rng.random((nh, nw)) * 255).astype("uint8"), "L")
    n = n.resize((int(w * 1.3), int(h * 1.3)), Image.BILINEAR).rotate(angle, resample=Image.BILINEAR)
    cx, cy = n.width // 2, n.height // 2
    return n.crop((cx - w // 2, cy - h // 2, cx - w // 2 + w, cy - h // 2 + h))


def painted_head(width, rng):
    """One raccoon head as an alpha mask with brush texture and ragged edges."""
    h = int(width * HEAD_ALPHA.height / HEAD_ALPHA.width)
    a = HEAD_ALPHA.resize((width, h), Image.LANCZOS)
    pad = max(8, width // 12)
    canvas = Image.new("L", (width + pad * 2, h + pad * 2), 0)
    canvas.paste(a, (pad, pad))
    W, H = canvas.size
    # 1. ragged edge: displace the mask with blurred noise, then re-threshold softly
    disp = streak_noise(W, H, rng, scale=max(3, width // 40), angle=rng.uniform(-30, 30)).filter(ImageFilter.GaussianBlur(width / 60))
    arr = np.asarray(canvas).astype(np.float32)
    d = (np.asarray(disp).astype(np.float32) - 128) / 128.0
    edge = np.clip(arr + d * 90 * (arr > 0) * (arr < 255), 0, 255)          # chew the anti-aliased rim
    # 2. dry-brush streaks across the fill: thin gaps, mostly near the edges, face stays solid
    streak = np.asarray(streak_noise(W, H, rng, scale=max(2, width // 90), angle=rng.uniform(-25, 25))).astype(np.float32) / 255.0
    core = np.asarray(canvas.filter(ImageFilter.MinFilter(max(3, (width // 28) | 1)))).astype(np.float32) / 255.0   # inner core of the shape
    keep = 0.62 + 0.38 * core                                                 # core nearly solid, rim scratchy
    gaps = np.where(streak < 0.22, 0.15, 1.0)                                 # scratch gaps
    out = edge * (keep + (1 - keep) * gaps) * (0.82 + 0.18 * streak)
    # 3. a few flicked dots of splatter around it
    sp = Image.new("L", (W, H), 0)
    from PIL import ImageDraw
    dr = ImageDraw.Draw(sp)
    for _ in range(int(width / 18)):
        r = rng.uniform(width / 220, width / 70)
        ang = rng.uniform(0, math.tau); dist = rng.uniform(width * 0.45, width * 0.62)
        x = W / 2 + math.cos(ang) * dist; y = H / 2 + math.sin(ang) * dist * (H / W)
        dr.ellipse((x - r, y - r, x + r, y + r), fill=int(rng.uniform(120, 230)))
    out = np.maximum(out, np.asarray(sp).astype(np.float32))
    return Image.fromarray(np.clip(out, 0, 255).astype("uint8"), "L")


def scatter(size, rng, big=3, mid=7, small=22, margin=-0.18):
    """Non-overlapping placements (boxes shrunk a little so heads can nearly touch)."""
    W, H = size
    plan = [rng.uniform(0.34, 0.46) for _ in range(big)] + [rng.uniform(0.17, 0.26) for _ in range(mid)] + [rng.uniform(0.07, 0.13) for _ in range(small)]
    placed = []
    for frac in plan:
        w = int(W * frac); h = int(w * HEAD_ALPHA.height / HEAD_ALPHA.width)
        for _ in range(400):
            x = rng.uniform(margin * w, W - (1 + margin) * w); y = rng.uniform(margin * h, H - (1 + margin) * h)
            box = (x + w * 0.2, y + h * 0.2, x + w * 0.8, y + h * 0.8)   # boxes shrunk so heads overlap at the edges like paint
            if all(box[2] < p[0] or box[0] > p[2] or box[3] < p[1] or box[1] > p[3] for p in placed):
                placed.append(box); yield (int(x), int(y), w, rng.uniform(-22, 22))
                break


def panel(size, ink, bg, seed, counts):
    rng = np.random.default_rng(seed); pr = random.Random(seed)
    W, H = int(size[0] * WORK), int(size[1] * WORK)
    out = Image.new("RGBA", (W, H), bg + (255,))
    for (x, y, w, rot) in scatter((W, H), pr, *counts):
        m = painted_head(w, rng).rotate(rot, expand=True, resample=Image.BICUBIC)
        layer = Image.new("RGBA", m.size, ink + (0,)); layer.putalpha(m)
        out.alpha_composite(layer, (x - (m.width - w) // 2, y - (m.height - int(w * HEAD_ALPHA.height / HEAD_ALPHA.width)) // 2))
    return out.resize(size, Image.LANCZOS).convert("RGB").quantize(colors=48, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)


def main():
    ways = [("aop-red-white", RED, WHITE), ("aop-white-black", WHITE, BLACK), ("aop-red-black", RED, BLACK)]
    for name, ink, bg in ways:
        panel(PANEL, ink, bg, 7, (4, 11, 46)).save(os.path.join(LOGOS, f"{name}.png"), optimize=True)
        panel(SLEEVE, ink, bg, 11, (2, 5, 16)).save(os.path.join(LOGOS, f"{name}-sleeve.png"), optimize=True)
        print("wrote", name)


if __name__ == "__main__":
    main()
