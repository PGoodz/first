#!/usr/bin/env python3
"""
Straight Goodz mockup generator.

Reads data/catalogue.json (products, colours, logos, prints: edited on the admin page
or by hand), composites the logos onto Printful's studio photographs of the real blank
garments colour by colour, and writes:

    assets/mockups/<product>/<colour>-<view>-{m,s}.jpg   product photos (1000 px / 520 px)
    assets/mockups/<product>/<colour>-<view>-cut.png     transparent cutouts for the lookbook and OG section
    js/mockups.js                                        the manifest the store reads
    assets/blanks/<blank>/<colour>-<view>.jpg            unprinted blanks for the admin's print editor
    data/blanks.json                                     print areas, scale and available colours per blank

Needs a Printful API token (Settings > Stores > API on printful.com):
    PRINTFUL_TOKEN=... python3 tools/mockups.py            # everything
    PRINTFUL_TOKEN=... python3 tools/mockups.py rac-tee    # one product (manifest is merged)
    PRINTFUL_TOKEN=... python3 tools/mockups.py --campaign moth-boy-crop   # Printful's model photos, into assets/campaign/

Template images are cached in tools/.cache so re-runs are fast and offline.
Print placement is in centimetres: `w` is the print width (or height when fit is "h"),
`y` the distance from the top of the blank's print area, `x` the horizontal anchor as a
fraction of the print area (0.5 = centre, 0.76 = wearer's left chest).
"""
import json, os, sys, hashlib, io, math, urllib.request, urllib.error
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
# Printful catalogue product id, which template placement gives each view, per-colour base
# overrides (Printful's flat colour for some heathers is close to white) and quirks.
# Which Printful colour each store colour uses is in the catalogue (colours.<key>.blanks).
BLANKS = {
    "hoodie":      {"pid": 892,  "name": "Bella + Canvas 4719 heavyweight hoodie", "label": "Pullover hoodie",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"Athletic Heather": "#a7a7a5"}},
    "crew":        {"pid": 897,  "name": "Bella + Canvas 4711 heavyweight crewneck", "label": "Crewneck",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"Athletic Heather": "#a7a7a5"}},
    "zip":         {"pid": 692,  "name": "Gildan 18600 heavy blend zip hoodie", "label": "Zip hoodie",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"Sport Grey": "#adadab"}},
    "tee":         {"pid": 1636, "name": "Shaka Wear max heavyweight tee", "label": "Tee",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "flat_views": ["side"]},   # Printful's sleeve template for this tee is a flat print area, not a garment photo: print it, don't show it
    "longsleeve":  {"pid": 356,  "name": "Bella + Canvas 3501 long sleeve", "label": "Longsleeve",
                    "views": {"front": "front", "back": "back", "side": "sleeve_left"},
                    "base": {"Athletic Heather": "#a7a7a5"}},
    "windbreaker": {"pid": 629,  "name": "Independent Trading EXP54LWZ windbreaker", "label": "Windbreaker",
                    "views": {"front": "front", "back": "back"},
                    "flatten": {"front": ["front"]}},   # positioning windows baked into the front photo: rebuild the fabric under them
    "varsity":     {"pid": 1465, "name": "AWDis JH043 letterman jacket", "label": "Varsity jacket",
                    "views": {"front": "chest_left_dtf", "back": "back_dtf", "side": "long_sleeve_left_dtf"}},
    "aop":         {"pid": 1482, "name": "All-over print oversized cotton tee", "label": "All-over tee",
                    "views": {"front": "front_dtfabric", "back": "back_dtfabric", "side": "sleeve_left_dtfabric"},
                    "flat_views": ["side"], "mockup_api": True},   # cut-and-sew: Printful renders the garment photo itself
    "croptee":     {"pid": 636,  "name": "AS Colour 4062 crop tee", "label": "Crop tee",
                    "views": {"front": "front", "back": "back"}},
    "yogashorts":  {"pid": 281,  "name": "All-over print yoga shorts", "label": "Shorts",
                    "views": {"front": "default"}, "extra_placements": ["belt_front", "belt_back"], "mockup_api": True,
                    "mockup_groups": ["Flat"]},   # cut-and-sew: the legs are one print file, the waistband another; Printful's default shot is on a model, the flat one matches the site
    "swimtrunks":  {"pid": 571,  "name": "All-over print recycled swim trunks", "label": "Swim trunks",
                    "views": {"front": "front", "back": "back"}, "extra_placements": ["pocket"], "mockup_api": True,
                    "mockup_groups": ["Flat"]},   # cut-and-sew: one print file for the front and back panels, one for the pocket
    "cap":         {"pid": 206,  "name": "Yupoong 6245CM dad hat", "label": "Dad cap",
                    "views": {"front": "embroidery_front_large", "back": "embroidery_back"}},
    "beanie":      {"pid": 266,  "name": "Yupoong 1501KC cuffed beanie", "label": "Beanie",
                    "views": {"front": "embroidery_front"}},
    "tote":        {"pid": 641,  "name": "AS Colour 1001 cotton tote", "label": "Tote bag",
                    "views": {"front": "front"}},
    "sticker":     {"pid": None, "name": "Die-cut vinyl", "label": "Sticker", "views": {"front": None}},
}

# Black on black (a colour whose "finish" is "blackout"): a black print on the black blank. Where Printful
# can print it with a sheen the photos show gloss: DTF (a printed film, slightly glossy) on these blanks,
# or black thread on the embroidered ones. Everywhere else it is a matte tonal print.
GLOSS = {"hoodie": "dtf", "zip": "dtf", "longsleeve": "dtf", "croptee": "dtf", "windbreaker": "dtf", "varsity": "dtf",
         "cap": "embroidery", "beanie": "embroidery"}
FINISH_LABEL = {"dtf": "Gloss black DTF print", "embroidery": "Black embroidery", None: "Tonal black print, matte"}
CUT_SEW_LABEL = "Tonal black pattern, matte"

# ---------------------------------------------------------------- catalogue
CATALOGUE = json.load(open(os.path.join(ROOT, "data", "catalogue.json"), encoding="utf-8"))
COLOURS = CATALOGUE["colours"]
LOGO = CATALOGUE["logos"]
PRODUCTS = {p["id"]: p for p in CATALOGUE["products"]}
INK = {k: v["ink"] for k, v in COLOURS.items()}
MONO = {k for k, v in COLOURS.items() if v.get("mono")}

def blank_colour(blank, colour):
    """The Printful colour name for a store colour on a blank, or None if the blank has no such colour."""
    return COLOURS.get(colour, {}).get("blanks", {}).get(blank)

PRINT_DEFAULTS = {"x": 0.5, "y": None, "rot": 0, "opacity": 1.0, "fit": "w", "ink": None}
def finish(colour):
    return COLOURS.get(colour, {}).get("finish")
def prints_for(spec, view):
    """The product's prints for a view, with defaults filled in and the placement resolved from the blank."""
    blank = BLANKS[spec["blank"]]
    out = []
    for pr in spec.get("prints", {}).get(view, []) or []:
        e = dict(PRINT_DEFAULTS); e.update(pr); e["placement"] = blank["views"][view]; e["blank"] = spec["blank"]; out.append(e)
    return out

# transparent cutouts (garment only): lookbook tiles and the OG section
def cutouts():
    c = {(t["id"], t["colour"], t["face"]) for t in CATALOGUE.get("lookbook", [])}
    og = CATALOGUE.get("copy", {}).get("ogProduct")
    if og in PRODUCTS: c.add((og, PRODUCTS[og]["colours"][0], "front"))
    return c
CUTOUTS = cutouts()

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
def logo_name(key, colour, ink=None):
    """The logo file for a colour: the light or dark version, the one-colour version on mono colours, or the
    logo's own "blackout" file (all-over patterns) on black on black."""
    spec = LOGO[key]
    if finish(colour) == "blackout" and spec.get("blackout"): return spec["blackout"]
    if isinstance(ink, dict): ink = ink.get(colour)
    ink = ink or INK[colour]
    name = spec.get("light" if ink == "light" else "dark")
    if colour in MONO and spec.get("monoLight"):
        name = spec["monoLight"] if ink == "light" else spec.get("monoDark", spec["monoLight"])
    return name

def blackout_weight(im):
    """How much black ink each pixel of a logo gets: its coverage, scaled by its brightness, so the light
    parts of an artwork print and the parts drawn in black (the garment showing, in effect) stay unprinted."""
    import numpy as np
    a = np.asarray(im).astype(np.float32)
    alpha = a[..., 3] / 255.0
    lum = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]) / 255.0
    solid = lum[alpha > 0.5]
    ref = max(0.2, float(np.percentile(solid, 90))) if solid.size else 1.0
    return alpha * np.clip((lum - 0.07) / max(0.05, ref - 0.07), 0, 1)

def blackout_art(im, gloss):
    """The logo as a black print on a black garment: a glossy one (bevelled highlights where the raised ink
    catches the light from the top left, and a soft diagonal sheen) or a matte tonal one."""
    import numpy as np
    w = blackout_weight(im); H, W = w.shape
    if not gloss:
        v = np.full((H, W), 30.0)
        out = np.dstack([v, v, v + 2, w * 242])
        return Image.fromarray(np.clip(out, 0, 255).astype("uint8"), "RGBA")
    sig = max(2.0, W / 420)
    h = np.asarray(Image.fromarray((w * 255).astype("uint8"), "L").filter(ImageFilter.GaussianBlur(sig))).astype(np.float32) / 255.0
    gy, gx = np.gradient(h)
    light = gx + gy                                  # edges facing the top left catch the light
    light = np.clip(light / (np.percentile(np.abs(light[w > 0.1]), 98) + 1e-6 if (w > 0.1).any() else 1), -1, 1)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (xx / W + yy / H) / 2
    band = 0.9 * np.exp(-((u - 0.32) / 0.13) ** 2) + 0.45 * np.exp(-((u - 0.7) / 0.07) ** 2)
    grain = np.asarray(Image.effect_noise((W, H), 18).filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255.0 - 0.5
    v = 24 + 115 * np.maximum(light, 0) - 8 * np.maximum(-light, 0) + 62 * band + 6 * grain   # glossy ink: a bright reflected band across the fill
    out = np.dstack([v, v, v + 4, w * 255])
    return Image.fromarray(np.clip(out, 0, 255).astype("uint8"), "RGBA")

def logo_image(key, colour, ink=None, blank=None):
    name = logo_name(key, colour, ink)
    f = os.path.join(LOGOS, name)
    mode = None
    if finish(colour) == "blackout" and not LOGO[key].get("blackout"):
        mode = "gloss" if GLOSS.get(blank) else "tonal"
    ck = (f, mode)
    if ck not in _logo_cache:
        im = Image.open(f).convert("RGBA")
        im = im.crop(im.getbbox())
        if mode: im = blackout_art(im, mode == "gloss")
        _logo_cache[ck] = im
    return _logo_cache[ck]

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
    name = blank_colour(blank, colour)
    if not name: raise KeyError(f"colour {colour!r} has no Printful colour for blank {blank!r}")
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
    logo = logo_image(pr["logo"], colour, pr.get("ink"), pr.get("blank"))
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

def compose(pid, colour, view, blank_only=False):
    spec = PRODUCTS[pid] if pid else None
    bkey = spec["blank"] if spec else blank_only
    blank = BLANKS[bkey]
    tmap, pfs = variant_templates(bkey, colour)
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
        canvas = Image.new("RGBA", (W, H), blank.get("base", {}).get(blank_colour(bkey, colour), t["background_color"]))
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
    for pr in (prints_for(spec, view) if spec else []):
        place_print(canvas, pr, tmap[pr["placement"]], pfs, scale, colour, overlay_shading=is_shading)
    if is_shading:
        canvas.alpha_composite(overlay)
    rgb = canvas.convert("RGB")
    if band is not None:   # soften the seam where a rebuilt window meets the photo
        rgb = Image.composite(rgb.filter(ImageFilter.GaussianBlur(1.6)), rgb, band)
    # 4. studio backdrop
    mask = outside_mask(overlay, is_shading)
    out = Image.composite(Image.new("RGB", rgb.size, BG), rgb, mask)
    if blank_only:
        t0 = tmap[blank["views"][view]]
        ax, ay, aw, ah = area_px(t0, scale)
        return out, {"area": [round(ax), round(ay), round(aw), round(ah)], "ppc": round(px_per_cm(t0, pfs, scale), 3), "size": [W, H]}
    return out, mask

# ---------------------------------------------------------------- Printful-rendered mockups
PRINT_FILE_BASE = os.environ.get("PRINT_FILE_BASE", "https://raw.githubusercontent.com/PGoodz/first/main/")
STORE_ID = os.environ.get("PRINTFUL_STORE_ID", "14218236")

def api_post(path, body):
    req = urllib.request.Request(API + path, method="POST", data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + TOKEN, "User-Agent": "sg-mockups", "Content-Type": "application/json", "X-PF-Store-Id": STORE_ID})
    return json.load(urllib.request.urlopen(req, timeout=120))

def task_files(pid, colour):
    """The variant id and the print files (public URLs, positioned in printfile pixels) for one product and
    colour, as Printful's mockup generator wants them. Cut-and-sew blanks get the whole print file; everything
    else is positioned by the catalogue's centimetre rules, the same as the Printful sync."""
    spec = PRODUCTS[pid]; blank = BLANKS[spec["blank"]]
    var = api(f"/products/{blank['pid']}")["result"]
    vid = next(v["id"] for v in var["variants"] if v["color"] == blank_colour(spec["blank"], colour))
    pfdata = api(f"/mockup-generator/printfiles/{blank['pid']}")["result"]
    printfiles = {p["printfile_id"]: p for p in pfdata["printfiles"]}
    vpf = next(v["placements"] for v in pfdata["variant_printfiles"] if v["variant_id"] == vid)
    files = []
    for view, prints in spec.get("prints", {}).items():
        placement = blank["views"].get(view) or (view if view in blank.get("extra_placements", []) else None)
        if not placement or not prints or placement not in vpf: continue
        pf = printfiles[vpf[placement]]
        if blank.get("mockup_api"):
            fname = logo_name(prints[0]["logo"], colour)
            pos = {"area_width": pf["width"], "area_height": pf["height"], "width": pf["width"], "height": pf["height"], "top": 0, "left": 0}
            body = open(os.path.join(LOGOS, fname), "rb").read()
            url = PRINT_FILE_BASE + "assets/logos/" + fname + "?v=" + hashlib.sha1(body).hexdigest()[:10]   # a new file is a new render, never a cached one
        else:
            import printful_sync as PS
            pr = dict(PRINT_DEFAULTS); pr.update(prints[0])
            url, size_px, _ = PS.print_file(pr["logo"], colour, pr.get("ink"), pr["rot"])
            pos = PS.position(pr, pf, size_px, pr["rot"])
        files.append({"placement": placement, "image_url": url, "position": pos})
        if placement.startswith("sleeve_left"):
            files.append({"placement": placement.replace("sleeve_left", "sleeve_right"), "image_url": url, "position": pos})
    return vid, files

def mockup_task(blank, vid, files, option_groups=None):
    """Run one mockup-generator task (cached by its inputs) and return Printful's result."""
    key = hashlib.sha1(json.dumps([vid, files, option_groups], sort_keys=True).encode()).hexdigest()
    cache = os.path.join(CACHE, f"mg_{key}.json")
    if os.path.exists(cache):
        return json.load(open(cache))
    body = {"variant_ids": [vid], "format": "jpg", "files": files}
    if option_groups: body["option_groups"] = list(option_groups)
    import time
    for attempt in range(4):
        try:
            task = api_post(f"/mockup-generator/create-task/{blank['pid']}", body)["result"]; break
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 3: raise
            time.sleep(40)   # over Printful's two-tasks-a-minute limit: wait and try again
    for _ in range(40):
        time.sleep(6)
        res = json.load(urllib.request.urlopen(urllib.request.Request(API + f"/mockup-generator/task?task_key={task['task_key']}",
            headers={"Authorization": "Bearer " + TOKEN, "User-Agent": "sg-mockups", "X-PF-Store-Id": STORE_ID}), timeout=120))["result"]
        if res["status"] == "completed": break
        if res["status"] == "failed": raise RuntimeError(f"mockup task failed: {res.get('error')}")
    json.dump(res, open(cache, "w"))
    time.sleep(31)   # Printful allows two mockup tasks a minute
    return res

def compose_api(pid, colour):
    """For cut-and-sew blanks (all-over print) Printful's mockup generator renders the garment from
    the print files, which must be public. Returns {view: image} for front and back, on the studio backdrop."""
    spec = PRODUCTS[pid]; blank = BLANKS[spec["blank"]]
    vid, files = task_files(pid, colour)
    res = mockup_task(blank, vid, files, blank.get("mockup_groups"))
    out = {}
    for m in res["mockups"]:
        if m.get("placement") == "back": out.setdefault("back", m["mockup_url"]); continue   # some blanks return each side as its own render
        if m.get("placement") in ("pocket", "label_inside"): continue
        out.setdefault("front", m["mockup_url"])
        for e in m.get("extra", []):
            if str(e.get("option", "")).lower().startswith("back"): out.setdefault("back", e["url"])
    imgs = {}
    for view, url in out.items():
        im = fetch_image(url).convert("RGB")
        # Printful renders on pure white; flood the backdrop (not the garment) with the studio colour
        for xy in ((0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1)):
            ImageDraw.floodfill(im, xy, BG, thresh=14)
        imgs[view] = im
    return imgs

def campaign(only, groups=("Women's", "Women's Lifestyle", "Women's Lifestyle 2", "Women's Lifestyle 3", "Women's 2", "Women's 3")):
    """Model photos from Printful's mockup generator, for the lookbook and social: Printful's own models and
    styles, so what they offer is what you get. Writes assets/campaign/<product>-<colour>-<style>.jpg.
    The print files must be public (PRINT_FILE_BASE), like the all-over tees."""
    cdir = os.path.join(ROOT, "assets", "campaign"); os.makedirs(cdir, exist_ok=True)
    for pid in only:
        spec = PRODUCTS[pid]; blank = BLANKS[spec["blank"]]
        pfdata = api(f"/mockup-generator/printfiles/{blank['pid']}")["result"]
        want = [g for g in groups if g in pfdata.get("option_groups", [])]
        if not want:
            print(f"  - {pid}: no model styles on this blank ({', '.join(pfdata.get('option_groups', []))})"); continue
        for colour in spec["colours"]:
            vid, files = task_files(pid, colour)
            res = mockup_task(blank, vid, files, want)
            n = 0
            for m in res["mockups"]:
                shots = [(m.get("placement", "front"), m["mockup_url"])] + [(str(e.get("option", "")) + "-" + str(e.get("option_group", "")), e["url"]) for e in m.get("extra", [])]
                for label, url in shots:
                    slug = "".join(c if c.isalnum() else "-" for c in label.lower()).strip("-") or "shot"
                    path = os.path.join(cdir, f"{pid}-{colour}-{slug}.jpg")
                    fetch_image(url).convert("RGB").save(path, "JPEG", quality=88, optimize=True); n += 1
            print(f"  {pid} {colour}: {n} model photos")

def compose_sticker(pid, colour):
    spec = PRODUCTS[pid]
    logo = logo_image(prints_for(spec, "front")[0]["logo"], "white" if colour == "white" else "black")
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

def export_blanks():
    """Unprinted blank photos and print-area geometry for the admin's print editor (data/blanks.json, assets/blanks/)."""
    out = {}
    bdir = os.path.join(ROOT, "assets", "blanks")
    for key, blank in BLANKS.items():
        if blank["pid"] is None:
            out[key] = {"name": blank["name"], "label": blank["label"], "views": ["front"], "available": [], "colours": {}}
            continue
        var = api(f"/products/{blank['pid']}")["result"]
        avail = {}
        for v in var["variants"]:
            avail.setdefault(v["color"], v.get("color_code") or "#888888")
        entry = {"name": blank["name"], "label": blank["label"], "views": list(blank["views"]),
                 "available": [{"name": n, "hex": h} for n, h in avail.items()], "colours": {}}
        os.makedirs(os.path.join(bdir, key), exist_ok=True)
        for colour in COLOURS:
            if not blank_colour(key, colour): continue
            entry["colours"][colour] = {}
            for view in blank["views"]:
                try:
                    img, geo = compose(None, colour, view, blank_only=key)
                except Exception as e:
                    print(f"  ! blank {key} {colour} {view}: {e}"); continue
                path = os.path.join(bdir, key, f"{colour}-{view}.jpg")
                save(img, path, 800, 80)
                k = 800 / max(img.size)
                entry["colours"][colour][view] = {"src": f"assets/blanks/{key}/{colour}-{view}.jpg",
                    "area": [round(v * k, 1) for v in geo["area"]], "ppc": round(geo["ppc"] * k, 3),
                    "size": [round(geo["size"][0] * k), round(geo["size"][1] * k)]}
                print(f"  blank {key} {colour} {view}")
        out[key] = entry
    json.dump(out, open(os.path.join(ROOT, "data", "blanks.json"), "w"), indent=1)
    print("wrote data/blanks.json")

def product_views(spec):
    blank = BLANKS[spec["blank"]]
    if spec["blank"] == "sticker": return ["front"]
    pr = spec.get("prints", {})
    flat = set(blank.get("flat_views", []))
    return [v for v in blank["views"] if v not in flat and (v in ("front", "back") or pr.get(v))]

def main(only=None):
    os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
    manifest = {}
    for pid, spec in PRODUCTS.items():
        if only and pid not in only: continue
        blank = BLANKS[spec["blank"]]
        views = product_views(spec)
        manifest[pid] = {"blank": blank["name"], "views": views, "colours": {}}
        if any(finish(c) == "blackout" for c in spec["colours"]):
            manifest[pid]["blackout"] = CUT_SEW_LABEL if blank.get("mockup_api") else FINISH_LABEL[GLOSS.get(spec["blank"])]
        d = os.path.join(OUT, pid); os.makedirs(d, exist_ok=True)
        for colour in spec["colours"]:
            if spec["blank"] != "sticker" and not blank_colour(spec["blank"], colour):
                print(f"  ! {pid}: colour {colour} is not available on {spec['blank']}, skipped"); continue
            manifest[pid]["colours"][colour] = {}
            rendered = compose_api(pid, colour) if blank.get("mockup_api") else None
            for view in views:
                base = f"{colour}-{view}"
                if rendered is not None:
                    if view not in rendered: continue
                    img, mask = rendered[view], None
                elif spec["blank"] == "sticker":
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
    head = "/* Generated by tools/mockups.py from data/catalogue.json: do not edit by hand. Paths are stems; add -s.jpg (card) or -m.jpg (large). */\nconst MOCKUPS = "
    mj = os.path.join(ROOT, "js", "mockups.js")
    if only and os.path.exists(mj):
        cur = json.loads(open(mj).read().split("const MOCKUPS = ", 1)[1].rstrip().rstrip(";"))
        cur.update(manifest); manifest = cur
    # drop products that are no longer in the catalogue, and their photos
    for pid in list(manifest):
        if pid not in PRODUCTS:
            del manifest[pid]
            d = os.path.join(OUT, pid)
            if os.path.isdir(d):
                for f in os.listdir(d): os.remove(os.path.join(d, f))
                os.rmdir(d)
    open(mj, "w").write(head + json.dumps(manifest, indent=1) + ";\n")
    print("wrote js/mockups.js")
    if not only:
        export_blanks()

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--blanks" in sys.argv: export_blanks()
    elif "--campaign" in sys.argv: campaign(args or list(PRODUCTS))
    else: main(args or None)
