#!/usr/bin/env python3
"""
Straight Goodz mockup generator.

Composites the brand logos onto Printful's studio photographs of the real blank
garments (front, back and side where the blank has one), colour by colour, and
writes JPEGs into assets/mockups/ plus js/mockups.js (the manifest the store reads).

Needs a Printful API token (Settings > Stores > API on printful.com):
    PRINTFUL_TOKEN=... python3 tools/mockups.py            # everything
    PRINTFUL_TOKEN=... python3 tools/mockups.py rac-tee    # one product

Template images are cached in tools/.cache so re-runs are fast and offline.
Print placement is specified in centimetres, like the garments: `w` is the print
width, `y` the distance from the top of the blank's print area, `x` the horizontal
anchor as a fraction of the print area (0.5 = centre, 0.74 = wearer's left chest).
"""
import json, os, sys, hashlib, io, math, urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "tools", ".cache")
OUT = os.path.join(ROOT, "assets", "mockups")
LOGOS = os.path.join(ROOT, "assets", "logos")
API = "https://api.printful.com"
TOKEN = os.environ.get("PRINTFUL_TOKEN", "proxy-injected")
BG = (238, 237, 234)          # studio backdrop behind every garment (#eeedea)
SIZES = {"m": 1000, "s": 520}  # quick view / stage, cards

# ---------------------------------------------------------------- blanks
# Printful catalogue product id, which template placement gives each view, and
# how the store's colour keys map onto the blank's colour names.
BLANKS = {
    "hoodie":      {"pid": 892,  "name": "Bella + Canvas 4719 heavyweight hoodie",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"grey": "#a7a7a5"},
                    "colours": {"black": "Black", "grey": "Athletic Heather", "forest": "Forest", "navy": "Navy", "sand": "Dust", "white": "White"}},
    "crew":        {"pid": 897,  "name": "Bella + Canvas 4711 heavyweight crewneck",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"grey": "#a7a7a5"},
                    "colours": {"black": "Black", "grey": "Athletic Heather", "forest": "Forest", "navy": "Navy", "sand": "Dust", "white": "White"}},
    "zip":         {"pid": 692,  "name": "Gildan 18600 heavy blend zip hoodie",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"grey": "#adadab"},
                    "colours": {"black": "Black", "grey": "Sport Grey", "navy": "Navy", "forest": "Forest Green", "red": "Red", "white": "White"}},
    "tee":         {"pid": 1636, "name": "Shaka Wear max heavyweight tee",
                    "views": {"front": "front", "back": "back"},
                    "colours": {"black": "Black", "white": "White", "grey": "Heather Grey", "red": "Red", "navy": "Navy", "forest": "Hunter Green", "sand": "Khaki"}},
    "longsleeve":  {"pid": 356,  "name": "Bella + Canvas 3501 long sleeve",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"grey": "#a7a7a5"},
                    "colours": {"black": "Black", "white": "White", "grey": "Athletic Heather", "navy": "Navy", "forest": "Military Green", "red": "Red"}},
    "windbreaker": {"pid": 629,  "name": "Independent Trading EXP54LWZ windbreaker",
                    "views": {"front": "front", "back": "back"},
                    "flatten": {"front": ["front"]},   # faint positioning squares baked into the overlay: even them out
                    "colours": {"black": "Black", "grey": "Graphite", "navy": "Classic Navy", "red": "Maroon"}},
    "varsity":     {"pid": 1465, "name": "AWDis JH043 letterman jacket",
                    "views": {"front": "chest_left_dtf", "back": "back_dtf", "side": "long_sleeve_left_dtf"},
                    "colours": {"black": "Jet Black/Arctic White", "red": "Jet Black/Fire Red", "navy": "Oxford Navy/Arctic White", "grey": "Jet Black/Heather Grey"}},
    "cap":         {"pid": 206,  "name": "Yupoong 6245CM dad hat",
                    "views": {"front": "embroidery_front_large", "back": "embroidery_back"},
                    "colours": {"black": "Black", "sand": "Khaki", "forest": "Spruce", "navy": "Navy", "white": "White", "grey": "Dark Grey"}},
    "beanie":      {"pid": 266,  "name": "Yupoong 1501KC cuffed beanie",
                    "views": {"front": "embroidery_front"},
                    "colours": {"black": "Black", "red": "Red", "grey": "Heather Grey", "navy": "Navy", "forest": "Olive", "white": "White"}},
    "tote":        {"pid": 641,  "name": "AS Colour 1001 cotton tote",
                    "views": {"front": "front"},
                    "colours": {"black": "Black", "sand": "Camel"}},
    "sticker":     {"pid": None, "views": {"front": None}, "colours": {"white": "White", "black": "Black"}},
}

# ---------------------------------------------------------------- logos
# ink "light" = white/red art for dark garments, "dark" = black art for light garments.
LOGO = {
    "raccoon":     {"light": "raccoon-red.png",              "dark": "raccoon-red.png",              "mono": {"light": "raccoon.png", "dark": "raccoon-black.png"}},
    "raccoonMono": {"light": "raccoon.png",                  "dark": "raccoon-black.png"},
    "lockup":      {"light": "raccoon-lockup-red-white.png", "dark": "raccoon-lockup-red-black.png", "mono": {"light": "raccoon-lockup-white.png", "dark": "raccoon-lockup-black.png"}},
    "lockupMono":  {"light": "raccoon-lockup-white.png",     "dark": "raccoon-lockup-black.png"},
    "stacked":     {"light": "sg-stacked-white.png",         "dark": "sg-stacked-black.png"},
    "sleeve":      {"light": "sg-2024-white.png",            "dark": "sg-2024-black.png"},
    "box":         {"light": "box-logo.png",                 "dark": "box-logo.png"},
    "eq":          {"light": "sg-entertainment-white.png",   "dark": "sg-entertainment-white.png"},
    "og17":        {"light": "sg-2017-stacked-white.png",    "dark": "sg-2017-stacked-black.png"},
    "tns":         {"light": "tns-white.png",                "dark": "tns-black.png"},
    "tnsStack":    {"light": "tns-stack-white.png",          "dark": "tns-stack-black.png"},
}
INK = {"black": "light", "grey": "dark", "forest": "light", "navy": "light", "red": "light", "white": "dark", "sand": "dark"}
MONO = {"red"}   # red art would vanish on these colours: use the one-colour version

# ---------------------------------------------------------------- products
# view -> list of prints. placement = which Printful print area positions it.
def P(placement, logo, w, x=0.5, y=None, rot=0, opacity=1.0, fit="w", ink=None):
    """ink: force "light"/"dark" art, or a {colour: ink} dict, where the print lands on a panel of another colour."""
    return {"placement": placement, "logo": logo, "w": w, "x": x, "y": y, "rot": rot, "opacity": opacity, "fit": fit, "ink": ink}

PRODUCTS = {
    # hoodies
    "bigback-hoodie": {"blank": "hoodie", "colours": ["black", "grey", "forest"],
        "front": [P("front", "raccoon", 9, x=0.76, y=1.5)], "back": [P("back", "lockup", 30, y=4)]},
    "lockup-hoodie":  {"blank": "hoodie", "colours": ["black", "white", "navy"],
        "front": [P("front", "lockup", 24, y=1)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "tns-hoodie":     {"blank": "hoodie", "colours": ["black", "grey", "navy"],
        "front": [P("front", "raccoon", 9, x=0.76, y=1.5)], "back": [P("back", "lockup", 30, y=4)], "side": [P("sleeve_left", "tns", 5.5, rot=-90, fit="h", y=4)]},
    "box-hoodie":     {"blank": "hoodie", "colours": ["black", "grey", "sand", "navy"],
        "front": [P("front", "box", 13, y=4)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "zip-hoodie":     {"blank": "zip", "colours": ["black", "grey", "forest"],
        "front": [P("front", "raccoon", 9, x=0.8, y=1.5)], "back": [P("back", "lockup", 30, y=4)], "side": [P("sleeve_left", "sleeve", 5, rot=-90, fit="h", y=3)]},
    # sweaters
    "stacked-crew":   {"blank": "crew", "colours": ["black", "grey", "forest", "sand"],
        "front": [P("front", "stacked", 29, y=6)], "back": [P("back", "raccoonMono", 7, y=1)], "side": [P("sleeve_left", "sleeve", 5, rot=-90, fit="h", y=3)]},
    "tonal-crew":     {"blank": "crew", "colours": ["black", "navy"],
        "front": [P("front", "lockupMono", 24, y=5, opacity=0.3)], "back": [P("back", "raccoonMono", 7, y=1, opacity=0.4)]},
    # jackets
    "windbreaker":    {"blank": "windbreaker", "colours": ["black", "grey", "navy"],
        "front": [P("front", "lockupMono", 9, x=0.78, y=2)], "back": [P("back", "raccoon", 32, y=6)]},
    "varsity-jacket": {"blank": "varsity", "colours": ["black", "red"],
        "front": [P("chest_left_dtf", "raccoon", 9, y=1.5)], "back": [P("back_dtf", "lockup", 30, y=5)], "side": [P("long_sleeve_left_dtf", "sleeve", 6, rot=-90, fit="h", y=5, ink={"black": "dark", "red": "light"})]},
    # tees
    "rac-tee":        {"blank": "tee", "colours": ["black", "white", "grey"],
        "front": [P("front", "raccoon", 25, y=4)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "tns-tee":        {"blank": "tee", "colours": ["black", "white", "red"],
        "front": [P("front", "tnsStack", 32, y=5)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "lockup-tee":     {"blank": "tee", "colours": ["black", "white", "forest"],
        "front": [P("front", "lockup", 26, y=3)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "bigback-tee":    {"blank": "tee", "colours": ["black", "white", "sand"],
        "front": [P("front", "raccoon", 9, x=0.76, y=2)], "back": [P("back", "lockup", 34, y=4)]},
    "stacked-tee":    {"blank": "tee", "colours": ["black", "white", "red"],
        "front": [P("front", "stacked", 32, y=5)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "longsleeve":     {"blank": "longsleeve", "colours": ["black", "white"],
        "front": [P("front", "raccoon", 9, x=0.76, y=2)], "back": [P("back", "lockup", 30, y=4)], "side": [P("sleeve_left", "sleeve", 5, rot=-90, fit="h", y=3)]},
    # OG archive
    "og-eq-tee":      {"blank": "tee", "colours": ["black"],
        "front": [P("front", "eq", 28, y=3)], "back": [P("back", "raccoonMono", 7, y=1)]},
    "og-eq-hoodie":   {"blank": "hoodie", "colours": ["black"],
        "front": [P("front", "eq", 24, y=0.5)], "back": [P("back", "stacked", 9, y=1)]},
    "og-17-tee":      {"blank": "tee", "colours": ["white", "black", "sand"],
        "front": [P("front", "og17", 24, y=4)], "back": []},
    # accessories
    "dad-cap":        {"blank": "cap", "colours": ["black", "sand", "forest"],
        "front": [P("embroidery_front_large", "raccoon", 6, fit="h", y=0)], "back": []},
    "beanie":         {"blank": "beanie", "colours": ["black", "red", "grey"],
        "front": [P("embroidery_front", "stacked", 4, fit="h", y=0.2)]},
    "tote":           {"blank": "tote", "colours": ["black", "sand"],
        "front": [P("front", "lockup", 24, y=1)]},
    "sticker-pack":   {"blank": "sticker", "colours": ["white", "black"], "front": [P(None, "raccoon", 0)]},
    "og-17-sticker":  {"blank": "sticker", "colours": ["white", "black"], "front": [P(None, "og17", 0)]},
}

# transparent cutouts (garment only) for the lookbook, stage hero and OG section
CUTOUTS = [("bigback-hoodie", "black", "back"), ("varsity-jacket", "red", "back"), ("windbreaker", "grey", "back"), ("og-eq-hoodie", "black", "front")]

# ---------------------------------------------------------------- helpers
def api(path):
    f = os.path.join(CACHE, "api_" + path.strip("/").replace("/", "_") + ".json")
    if os.path.exists(f):
        return json.load(open(f))
    req = urllib.request.Request(API + path, headers={"Authorization": "Bearer " + TOKEN, "User-Agent": "sg-mockups"})
    data = json.load(urllib.request.urlopen(req, timeout=120))
    os.makedirs(CACHE, exist_ok=True); json.dump(data, open(f, "w"))
    return data

def fetch_image(url):
    f = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + ".png")
    if not os.path.exists(f):
        req = urllib.request.Request(url, headers={"User-Agent": "sg-mockups"})
        open(f, "wb").write(urllib.request.urlopen(req, timeout=120).read())
    return Image.open(f).convert("RGBA")

_logo_cache = {}
def logo_image(key, colour, ink=None):
    spec = LOGO[key]
    if colour in MONO and "mono" in spec:
        spec = spec["mono"]
    if isinstance(ink, dict): ink = ink.get(colour)
    f = os.path.join(LOGOS, spec[ink or INK[colour]])
    if f not in _logo_cache:
        im = Image.open(f).convert("RGBA")
        im = im.crop(im.getbbox())
        _logo_cache[f] = im
    return _logo_cache[f]

def blank_data(blank):
    b = BLANKS[blank]
    tpl = api(f"/mockup-generator/templates/{b['pid']}")["result"]
    var = api(f"/products/{b['pid']}")["result"]
    pfs = {p["printfile_id"]: p for p in api(f"/mockup-generator/printfiles/{b['pid']}")["result"]["printfiles"]}
    templates = {t["template_id"]: t for t in tpl["templates"]}
    return b, tpl, var, pfs, templates

def variant_templates(blank, colour):
    """placement -> template dict for the blank in the store colour."""
    b, tpl, var, pfs, templates = blank_data(blank)
    name = b["colours"][colour]
    vid = next(v["id"] for v in var["variants"] if v["color"] == name)
    vm = next(m for m in tpl["variant_mapping"] if m["variant_id"] == vid)
    return {t["placement"]: templates[t["template_id"]] for t in vm["templates"]}, pfs

def area_px(t, scale):
    return (t["print_area_left"] * scale, t["print_area_top"] * scale, t["print_area_width"] * scale, t["print_area_height"] * scale)

def px_per_cm(t, pfs, scale):
    pf = pfs[t["printfile_id"]]
    inches = pf["width"] / pf["dpi"]
    return t["print_area_width"] * scale / (inches * 2.54)

def outside_mask(overlay, is_shading):
    """Soft mask of the studio backdrop around the garment, read from the template:
    a shading overlay is opaque white outside the garment, a photo is fully transparent there."""
    w, h = overlay.size
    alpha = overlay.split()[3]
    if is_shading:
        white = overlay.convert("RGB").point(lambda v: 255 if v >= 240 else 0).convert("L").point(lambda v: 255 if v >= 255 else 0)
        probe = ImageChops.multiply(alpha.point(lambda v: 255 if v >= 254 else 0), white)
    else:
        probe = alpha.point(lambda v: 255 if v <= 1 else 0)
    for pt in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]:
        if probe.getpixel(pt) == 255:          # a zoomed crop has no backdrop: nothing to fill
            ImageDraw.floodfill(probe, pt, 128, thresh=0)
    mask = probe.point(lambda v: 255 if v == 128 else 0)
    return mask.filter(ImageFilter.GaussianBlur(0.8))

def shaded_print(canvas, layer, box):
    """On photo templates with no shading overlay, let the fabric folds show through the ink."""
    x0, y0, x1, y1 = box
    region = canvas.crop((x0, y0, x1, y1)).convert("L")
    lum = region.filter(ImageFilter.GaussianBlur(2))
    mean = sum(lum.getdata()) / max(1, lum.size[0] * lum.size[1])
    if mean < 1: return layer
    ratio = lum.point(lambda v: max(0, min(255, int(128 * ((v / mean) ** 0.7)))))   # 128 = x1.0
    lp = layer.crop((x0, y0, x1, y1))
    rgb = Image.merge("RGB", [ImageChops.multiply(ch, ratio).point(lambda v: min(255, v * 2)) for ch in lp.split()[:3]])
    lp = Image.merge("RGBA", [*rgb.split(), lp.split()[3]])
    out = layer.copy(); out.paste(lp, (x0, y0)); return out

def place_print(canvas, pr, t, pfs, scale, colour, overlay_shading):
    logo = logo_image(pr["logo"], colour, pr.get("ink"))
    if pr["rot"]:
        logo = logo.rotate(pr["rot"], expand=True, resample=Image.BICUBIC)
    ax, ay, aw, ah = area_px(t, scale)
    ppc = px_per_cm(t, pfs, scale)
    if pr["fit"] == "h":
        th = pr["w"] * ppc; tw = th * logo.width / logo.height
    else:
        tw = pr["w"] * ppc; th = tw * logo.height / logo.width
    # never exceed the blank's printable area
    k = min(1.0, aw / tw, ah / th); tw *= k; th *= k
    logo = logo.resize((max(1, round(tw)), max(1, round(th))), Image.LANCZOS)
    cx = ax + aw * pr["x"]
    y = ay + (pr["y"] * ppc if pr["y"] is not None else (ah - th) / 2)
    x = cx - tw / 2
    x = min(max(x, ax), ax + aw - tw); y = min(max(y, ay), ay + ah - th)
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    layer.paste(logo, (round(x), round(y)))
    if pr["opacity"] < 1:
        a = layer.split()[3].point(lambda v: int(v * pr["opacity"])); layer.putalpha(a)
    if not overlay_shading:
        layer = shaded_print(canvas, layer, (round(x), round(y), round(x) + logo.width, round(y) + logo.height))
    canvas.alpha_composite(layer)

def compose(pid, colour, view):
    spec = PRODUCTS[pid]; blank = BLANKS[spec["blank"]]
    tmap, pfs = variant_templates(spec["blank"], colour)
    t = tmap[blank["views"][view]]
    overlay = fetch_image(t["image_url"])
    W, H = overlay.size; scale = W / t["template_width"]
    # 1. backdrop: colour texture, colour photo, or flat colour
    canvas = Image.new("RGBA", (W, H), (255, 255, 255, 255))
    if t.get("background_url"):
        bg = fetch_image(t["background_url"])
        if bg.size != (W, H): bg = bg.resize((W, H), Image.LANCZOS)
        canvas.alpha_composite(bg)
    elif t.get("background_color"):
        # Printful's flat colour for some heathers is close to white; a blank can override the base per colour
        canvas = Image.new("RGBA", (W, H), blank.get("base", {}).get(colour, t["background_color"]))
    # overlay-type template = shading layer over the colour; photo-type = opaque garment photo
    alpha = overlay.split()[3]
    # Printful's rule: a template with a background (texture, colour photo or flat colour) is a shading layer
    # composited over it; a template with none is the finished garment photo itself.
    is_shading = bool(t.get("background_url") or t.get("background_color"))
    # 2. some overlays are an opaque photo with semi-transparent print windows (positioning templates).
    #    Inside a window the overlay is white x alpha (the fabric highlight map) meant to sit over a flat
    #    colour, which never matches the photo around it. Rebuild the fabric tone under each window by
    #    interpolating the photo from the window's four edges, then composite the softened highlights on it.
    band = None
    for plc in blank.get("flatten", {}).get(view, []):
        if plc in tmap and is_shading:
            import numpy as np
            ov = np.asarray(overlay).astype(np.float32)
            a = ov[:, :, 3]; photo = ov[:, :, :3]
            ax, ay, aw, ah = [round(v) for v in area_px(tmap[plc], scale)]
            win = np.zeros((H, W), bool); win[ay:ay + ah, ax:ax + aw] = True
            win &= a < 250
            base = np.array(canvas).astype(np.float32)
            cols = np.where(win.any(axis=0))[0]
            # split the window into separate panels (e.g. either side of a zip)
            runs, st = [], None
            for i, c in enumerate(cols):
                if st is None: st = c
                if i + 1 == len(cols) or cols[i + 1] != c + 1: runs.append((st, c)); st = None
            def smooth(v, k=30):
                ker = np.exp(-0.5 * (np.arange(-k, k + 1) / (k / 2.5)) ** 2); ker /= ker.sum()
                pad_ = np.pad(v, ((k, k), (0, 0)), mode="edge")
                return np.stack([np.convolve(pad_[:, ch], ker, mode="valid") for ch in range(3)], axis=1)
            for (c0, c1) in runs:
                rows = np.where(win[:, c0:c1 + 1].any(axis=1))[0]; r0, r1 = rows[0], rows[-1]
                def strip(y0, y1, x0, x1, axis):
                    m = (a[y0:y1, x0:x1] >= 250)[..., None]
                    px = photo[y0:y1, x0:x1]
                    cnt = m.sum(axis=axis); tot = (px * m).sum(axis=axis)
                    out = tot / np.maximum(cnt, 1)
                    miss = (cnt[:, 0] == 0)
                    if miss.any() and (~miss).any():
                        idx = np.arange(len(out)); out[miss] = np.array([np.interp(idx[miss], idx[~miss], out[~miss, ch]) for ch in range(3)]).T
                    return smooth(out)
                g = 3
                left  = strip(r0, r1 + 1, max(0, c0 - 10), c0 - g, 1)          # per row
                right = strip(r0, r1 + 1, c1 + 1 + g, min(W, c1 + 11), 1)
                top   = strip(max(0, r0 - 10), r0 - g, c0, c1 + 1, 0)           # per column
                bot   = strip(r1 + 1 + g, min(H, r1 + 11), c0, c1 + 1, 0)
                ys = np.arange(r0, r1 + 1); xs = np.arange(c0, c1 + 1)
                dy = ((ys - r0) / max(1, r1 - r0))[:, None, None]; dx = ((xs - c0) / max(1, c1 - c0))[None, :, None]
                hint = left[:, None, :] * (1 - dx) + right[:, None, :] * dx
                vint = top[None, :, :] * (1 - dy) + bot[None, :, :] * dy
                ev = np.minimum(dy, 1 - dy) + 1e-3; eh = np.minimum(dx, 1 - dx) + 1e-3
                fill = (hint * ev + vint * eh) / (ev + eh)
                sub = win[r0:r1 + 1, c0:c1 + 1][..., None]
                base[r0:r1 + 1, c0:c1 + 1, :3] = np.where(sub, fill, base[r0:r1 + 1, c0:c1 + 1, :3])
                base[r0:r1 + 1, c0:c1 + 1, 3] = np.where(sub[..., 0], 255, base[r0:r1 + 1, c0:c1 + 1, 3])
            canvas = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGBA")
            # the highlight map reads a touch strong over a real fabric tone: soften it inside the window
            # inside the window alpha has a baseline (the panel's flat tone), with the fabric highlights above it;
            # drop the baseline so only the highlights land on the rebuilt fabric tone
            floor = np.percentile(a[win], 30) if win.any() else 0
            a2 = np.where(win, np.clip((a - floor) * 0.85, 0, 255), a)
            edge = Image.fromarray((win * 255).astype(np.uint8), "L")
            band = ImageChops.difference(edge.filter(ImageFilter.MaxFilter(7)), edge.filter(ImageFilter.MinFilter(7))).filter(ImageFilter.GaussianBlur(1))
            ov[:, :, 3] = a2
            overlay = Image.fromarray(np.clip(ov, 0, 255).astype(np.uint8), "RGBA")
    if not is_shading:
        canvas.alpha_composite(overlay)   # photo first, prints on top
    # 3. prints
    for pr in spec.get(view, []):
        place_print(canvas, pr, tmap[pr["placement"]], pfs, scale, colour, overlay_shading=is_shading)
    if is_shading:
        canvas.alpha_composite(overlay)
    rgb = canvas.convert("RGB")
    if band is not None:   # soften the seam where a rebuilt window meets the photo
        rgb = Image.composite(rgb.filter(ImageFilter.GaussianBlur(1.6)), rgb, band)
    # 4. studio backdrop
    mask = outside_mask(overlay, is_shading)
    out = Image.composite(Image.new("RGB", rgb.size, BG), rgb, mask)
    return out, mask

def compose_sticker(pid, colour):
    spec = PRODUCTS[pid]
    logo = logo_image(spec["front"][0]["logo"], "white" if colour == "white" else "black")
    W = 1000; canvas = Image.new("RGB", (W, W), BG)
    border = (255, 255, 255) if colour == "white" else (18, 18, 20)
    n = 3 if "pack" in pid else 1
    for i in range(n):
        s = 300 if n == 3 else 420
        lg = logo.copy(); lg.thumbnail((s, s), Image.LANCZOS)
        pad = 18
        tile = Image.new("RGBA", (lg.width + pad * 2, lg.height + pad * 2), (0, 0, 0, 0))
        # die-cut border: the logo silhouette grown by `pad`
        a = Image.new("L", tile.size, 0); a.paste(lg.split()[3], (pad, pad))
        a = a.filter(ImageFilter.MaxFilter(2 * (pad // 2) + 1)).filter(ImageFilter.MaxFilter(2 * (pad // 2) + 1)).point(lambda v: 255 if v > 40 else 0)
        cut = Image.new("RGBA", tile.size, border + (255,)); cut.putalpha(a)
        tile.alpha_composite(cut); tile.alpha_composite(lg, (pad, pad))
        ang = [-9, 6, -3][i] if n == 3 else -6
        tile = tile.rotate(ang, expand=True, resample=Image.BICUBIC)
        shadow = Image.new("RGBA", tile.size, (0, 0, 0, 0)); shadow.putalpha(tile.split()[3].point(lambda v: int(v * 0.35)))
        shadow = shadow.filter(ImageFilter.GaussianBlur(10))
        pos = [(120, 110), (520, 160), (300, 520)][i] if n == 3 else ((W - tile.width) // 2, (W - tile.height) // 2)
        canvas.paste(shadow, (pos[0] + 6, pos[1] + 14), shadow)
        canvas.paste(tile, pos, tile)
    return canvas

def save(img, path, size, q):
    im = img.copy(); im.thumbnail((size, size), Image.LANCZOS)
    im.save(path, "JPEG", quality=q, optimize=True, progressive=True)

def main(only=None):
    os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
    manifest = {}
    for pid, spec in PRODUCTS.items():
        if only and pid not in only: continue
        blank = BLANKS[spec["blank"]]
        views = [v for v in blank["views"] if v == "front" or spec.get(v) is not None or v == "back"]
        if spec["blank"] == "sticker": views = ["front"]
        manifest[pid] = {"blank": blank.get("name", "Die-cut vinyl"), "views": views, "colours": {}}
        d = os.path.join(OUT, pid); os.makedirs(d, exist_ok=True)
        for colour in spec["colours"]:
            manifest[pid]["colours"][colour] = {}
            for view in views:
                base = f"{colour}-{view}"
                if spec["blank"] == "sticker":
                    img, mask = compose_sticker(pid, colour), None
                else:
                    img, mask = compose(pid, colour, view)
                for k, sz in SIZES.items():
                    save(img, os.path.join(d, f"{base}-{k}.jpg"), sz, 86 if k == "m" else 82)
                manifest[pid]["colours"][colour][view] = f"assets/mockups/{pid}/{base}"
                if (pid, colour, view) in CUTOUTS and mask is not None:
                    cut = img.convert("RGBA"); cut.putalpha(ImageChops.invert(mask))
                    cut = cut.crop(cut.getbbox()); cut.thumbnail((1000, 1000), Image.LANCZOS)
                    cut.save(os.path.join(d, f"{base}-cut.png"), optimize=True)
                    manifest[pid]["colours"][colour][view + "Cut"] = f"assets/mockups/{pid}/{base}-cut.png"
                print(f"  {pid} {colour} {view}")
    if not only:
        js = "/* Generated by tools/mockups.py: do not edit by hand. Paths are stems; add -s.jpg (card) or -m.jpg (large). */\nconst MOCKUPS = " + json.dumps(manifest, indent=1) + ";\n"
        open(os.path.join(ROOT, "js", "mockups.js"), "w").write(js)
        print("wrote js/mockups.js")
    else:
        # merge into the existing manifest
        mj = os.path.join(ROOT, "js", "mockups.js")
        if os.path.exists(mj):
            cur = json.loads(open(mj).read().split("const MOCKUPS = ", 1)[1].rstrip().rstrip(";"))
            cur.update(manifest)
            open(mj, "w").write("/* Generated by tools/mockups.py: do not edit by hand. Paths are stems; add -s.jpg (card) or -m.jpg (large). */\nconst MOCKUPS = " + json.dumps(cur, indent=1) + ";\n")

if __name__ == "__main__":
    main(sys.argv[1:] or None)
