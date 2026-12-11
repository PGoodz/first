"""
The I LOVE LAMP front print, a companion to Moth Boy: the same headline, red panel, sparkles and Straight
Goodz wordmark, with a table lamp glowing cream under its shade and a few tiny moths circling it.
Drawn as SVG, rendered with the headless Chromium that ships with Playwright. Writes

    assets/logos/i-love-lamp-on-black.png   white and red art, for dark garments
    assets/logos/i-love-lamp-on-white.png   black and red art, for light garments

    python3 tools/art/i_love_lamp.py
"""
import math, random, subprocess, os, tempfile
from PIL import Image
ART = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(ART))
LOGOS = os.path.join(ROOT, "assets", "logos")
RENDER = os.path.join(ART, "render_svg.js")
RED = "#d1261e"; BLACK = "#0c0c0d"; CREAM = "#f6f0dc"; WHITE = "#f4f1ea"
W = 2400
PX, PY, PS = 450, 430, 1500          # the panel, as on Moth Boy


def moth(x, y, s, rot):
    """A tiny moth in the Moth Boy style: black wings outlined in white, a pale body, feathered antennae."""
    wing = (f'M0,0 C-26,-30 -66,-30 -70,-6 C-72,14 -46,22 -18,10 Z')
    low = (f'M-4,6 C-26,14 -46,34 -36,46 C-26,54 -10,34 -2,14 Z')
    g = [f'<g transform="translate({x},{y}) rotate({rot}) scale({s})">']
    for sx in (1, -1):
        g.append(f'<g transform="scale({sx},1)"><path d="{wing}" fill="{BLACK}" stroke="{WHITE}" stroke-width="5" stroke-linejoin="round"/>'
                 f'<path d="{low}" fill="{BLACK}" stroke="{WHITE}" stroke-width="5" stroke-linejoin="round"/>'
                 f'<circle cx="-40" cy="-6" r="7" fill="{RED}" stroke="{WHITE}" stroke-width="3"/>'
                 f'<path d="M-3,-14 Q-14,-40 -30,-52" fill="none" stroke="{WHITE}" stroke-width="4" stroke-linecap="round"/></g>')
    g.append(f'<ellipse cx="0" cy="12" rx="8" ry="22" fill="{WHITE}"/><circle cx="0" cy="-10" r="9" fill="{WHITE}"/>')
    g.append('</g>')
    return "".join(g)


def lamp():
    """The lamp, in a 1000 x 1000 box: pleated shade, the bulb glowing out of it, a curvy base."""
    L = []
    # the light: a soft cone down from the shade and a glow around the opening
    L.append(f'<polygon points="250,540 750,540 900,980 100,980" fill="{CREAM}" opacity=".14" filter="url(#soft)"/>')
    L.append(f'<ellipse cx="500" cy="548" rx="280" ry="60" fill="{CREAM}" opacity=".55" filter="url(#glow)"/>')
    # shade: a trapezoid with a curved hem, pleats, rims
    shade = "M352,210 L648,210 L770,520 Q500,566 230,520 Z"
    L.append(f'<path d="{shade}" fill="{BLACK}" stroke="{WHITE}" stroke-width="8" stroke-linejoin="round"/>')
    for k in range(1, 8):
        t = k / 8
        xt = 352 + (648 - 352) * t; xb = 230 + (770 - 230) * t
        L.append(f'<path d="M{xt:.0f},216 L{xb:.0f},{520 + 30 * math.sin(math.pi * t):.0f}" stroke="{WHITE}" stroke-width="4" opacity=".4"/>')
    L.append(f'<path d="M352,210 Q500,228 648,210" fill="none" stroke="{WHITE}" stroke-width="8"/>')
    L.append(f'<path d="M244,526 Q500,572 756,526" fill="none" stroke="{WHITE}" stroke-width="10" opacity=".85"/>')
    # the bulb, glowing like Moth Boy's eyes
    L.append(f'<ellipse cx="500" cy="548" rx="150" ry="26" fill="{CREAM}"/>')
    L.append(f'<circle cx="500" cy="578" r="54" fill="{CREAM}"/><circle cx="500" cy="578" r="54" fill="none" stroke="{RED}" stroke-width="10" opacity=".9"/>')
    L.append(f'<circle cx="520" cy="560" r="12" fill="#ffffff"/>')
    # pull chain
    L.append(f'<line x1="640" y1="540" x2="640" y2="650" stroke="{WHITE}" stroke-width="4" stroke-dasharray="2 7" stroke-linecap="round"/><circle cx="640" cy="656" r="9" fill="{WHITE}"/>')
    # neck, curvy body, base
    L.append(f'<rect x="484" y="630" width="32" height="44" fill="{BLACK}" stroke="{WHITE}" stroke-width="6"/>')
    body = "M470,674 C400,700 380,760 410,820 C430,862 470,880 470,904 L530,904 C530,880 570,862 590,820 C620,760 600,700 530,674 Z"
    L.append(f'<path d="{body}" fill="{BLACK}" stroke="{WHITE}" stroke-width="8" stroke-linejoin="round"/>')
    L.append(f'<path d="M440,716 C418,752 418,792 438,826" fill="none" stroke="{WHITE}" stroke-width="7" stroke-linecap="round" opacity=".7"/>')
    for y in (760, 790):
        L.append(f'<path d="M{422 if y == 760 else 426},{y} Q500,{y + 14} {578 if y == 760 else 574},{y}" fill="none" stroke="{RED}" stroke-width="6" opacity=".9"/>')
    L.append(f'<ellipse cx="500" cy="914" rx="160" ry="26" fill="{BLACK}" stroke="{WHITE}" stroke-width="8"/>')
    # the moths, small, on looping dotted flight paths
    L.append(f'<path d="M300,190 C240,110 330,40 420,80 C480,108 470,170 420,170" fill="none" stroke="{WHITE}" stroke-width="3.5" stroke-dasharray="3 12" stroke-linecap="round" opacity=".75"/>')
    L.append(f'<path d="M700,170 C780,120 820,190 780,240 C750,278 700,262 712,226" fill="none" stroke="{WHITE}" stroke-width="3.5" stroke-dasharray="3 12" stroke-linecap="round" opacity=".75"/>')
    L.append(f'<path d="M560,140 C590,70 650,60 660,100" fill="none" stroke="{WHITE}" stroke-width="3.5" stroke-dasharray="3 12" stroke-linecap="round" opacity=".6"/>')
    L.append(moth(300, 190, .62, -24))
    L.append(moth(712, 226, .5, 18))
    L.append(moth(560, 140, .38, -8))
    return "".join(L)


def spark(x, y, s, fill):
    return f'<path d="M{x},{y-s} Q{x},{y} {x+s},{y} Q{x},{y} {x},{y+s} Q{x},{y} {x-s},{y} Q{x},{y} {x},{y-s} Z" fill="{fill}"/>'


def deco():
    r = random.Random(21); d = []
    for (x, y, s) in [(140, 180, 34), (1300, 160, 42), (1360, 470, 26), (110, 620, 30), (1420, 900, 36), (90, 1150, 24), (1340, 1300, 40), (300, 1400, 28), (1100, 1380, 20), (560, 1440, 18)]:
        d.append(spark(x, y, s, WHITE))
    for _ in range(260):
        x = r.uniform(20, 1480); y = r.uniform(20, 1480); rr = r.uniform(1.5, 5)
        d.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rr:.1f}" fill="{WHITE if r.random() < .7 else BLACK}" opacity="{r.uniform(.25, .7):.2f}"/>')
    return "".join(d)


def build():
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}">
<defs>
 <filter id="rough" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>
 <filter id="rough2" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>
 <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="26"/></filter>
 <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
 <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.16 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
 <clipPath id="panel"><rect x="{PX}" y="{PY}" width="{PS}" height="{PS}"/></clipPath>
</defs>
<text x="{W/2}" y="385" font-family="Barlow900" font-size="262" letter-spacing="8" fill="{RED}" text-anchor="middle" filter="url(#rough)">I LOVE LAMP</text>
<g filter="url(#rough2)"><rect x="{PX}" y="{PY}" width="{PS}" height="{PS}" fill="{RED}"/></g>
<rect x="{PX}" y="{PY}" width="{PS}" height="{PS}" fill="{RED}" filter="url(#grain)" opacity=".5"/>
<g transform="translate({PX},{PY})">{deco()}</g>
<g clip-path="url(#panel)"><g transform="translate({PX + 45},{PY + 40}) scale(1.41)" filter="url(#rough)">{lamp()}</g></g>
</svg>'''


def main():
    tmp = tempfile.mkdtemp()
    svg = os.path.join(tmp, "lamp.svg"); raw = os.path.join(tmp, "lamp.png")
    open(svg, "w").write(build())
    subprocess.run(["node", RENDER, svg, raw, str(W), str(W)], check=True)
    art = Image.open(raw).convert("RGBA")
    for name, wm in (("i-love-lamp-on-black", "sg-stacked-white.png"), ("i-love-lamp-on-white", "sg-stacked-black.png")):
        im = art.copy()
        w = Image.open(os.path.join(LOGOS, wm)).convert("RGBA"); w = w.crop(w.getbbox())
        tw = 560; w = w.resize((tw, int(tw * w.height / w.width)), Image.LANCZOS)
        im.alpha_composite(w, ((W - tw) // 2, PY + PS + 70))
        im = im.crop(im.getbbox())
        im.save(os.path.join(LOGOS, name + ".png"), optimize=True); print("wrote", name, im.size)


if __name__ == "__main__":
    main()
