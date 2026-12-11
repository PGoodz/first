#!/usr/bin/env python3
"""
Black on black versions of the all-over patterns: the raccoon pattern and the Bats & Subs pattern
redrawn as charcoal tones on black. Cut-and-sew prints are dyed into the fabric, so they can't shine:
this is the tonal, matte take. Brighter parts of the original (white, bone) come out a little lighter
than the red parts, so the pattern keeps its depth. Writes

    assets/logos/aop-blackout.png, aop-blackout-sleeve.png               all-over raccoon tee
    assets/logos/bats-subs-blackout.png, bats-subs-belt-blackout.png     the shorts' legs and waistband

    python3 tools/art/blackout_patterns.py
"""
import os
import numpy as np
from PIL import Image

LOGOS = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets", "logos")
BG = 12           # the black of the fabric
INK = (30, 46)    # tones for the darkest and the lightest parts of the art

PAIRS = [("aop-white-black.png", "aop-blackout.png"), ("aop-white-black-sleeve.png", "aop-blackout-sleeve.png"),
         ("bats-subs.png", "bats-subs-blackout.png"), ("bats-subs-belt.png", "bats-subs-belt-blackout.png"),
         ("bats-subs-trunks.png", "bats-subs-trunks-blackout.png"), ("bats-subs-pocket.png", "bats-subs-pocket-blackout.png")]


def tonal(src):
    a = np.asarray(Image.open(os.path.join(LOGOS, src)).convert("RGB")).astype(np.float32)
    lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    bg = np.median(lum[::7, ::7])
    art = np.clip((lum - bg - 6) / 40, 0, 1)                      # how much of a pixel is art rather than fabric
    bright = np.clip((lum - 60) / 180, 0, 1)                      # red reads darker than white and bone
    v = BG + art * (INK[0] - BG + (INK[1] - INK[0]) * bright)
    out = np.dstack([v, v, v + 1.5]).clip(0, 255).astype("uint8")
    return Image.fromarray(out, "RGB").quantize(colors=32, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)


def main():
    for src, dst in PAIRS:
        tonal(src).save(os.path.join(LOGOS, dst), optimize=True)
        print("wrote", dst)


if __name__ == "__main__":
    main()
