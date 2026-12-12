#!/usr/bin/env python3
"""
Push the catalogue into a Printful store, so every product on the site exists in Printful with the
right blank, colours, sizes, print files and print positions. Run it once to create everything and
again whenever the catalogue changes: products are matched by external id and updated in place.

    PRINTFUL_TOKEN=... PRINTFUL_STORE_ID=... python3 tools/printful_sync.py            # sync everything
    python3 tools/printful_sync.py --dry-run                                            # show what would be sent
    python3 tools/printful_sync.py lfdg-tee lfdg-hoodie                                 # only these products
    python3 tools/printful_sync.py --check                                              # stock + cost + margin table

Needs a Printful store of type "Manual order / API" (Printful dashboard: Stores > Add store >
Manual order platform / API). PRINTFUL_STORE_ID is that store's id (Stores > the store > URL).
Print files are fetched by Printful from the public repo, so push assets/print/ before syncing.

Print positions use the same centimetre rules as tools/mockups.py and the admin page, converted to
the printfile's pixels, so what Printful prints is what the product photos show.
"""
import json, os, sys, time, urllib.request, urllib.error
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mockups as M

ROOT = M.ROOT
PRINT_DIR = os.path.join(ROOT, "assets", "print")
FILE_BASE = os.environ.get("PRINT_FILE_BASE", "https://raw.githubusercontent.com/PGoodz/first/main/")
STORE_ID = os.environ.get("PRINTFUL_STORE_ID", "")
SIZE_MAP = {"XXL": "2XL", "XXXL": "3XL"}
THREAD = {"light": "#FFFFFF", "dark": "#000000"}


def call(method, path, body=None):
    headers = {"Authorization": "Bearer " + M.TOKEN, "User-Agent": "sg-sync", "Content-Type": "application/json"}
    if STORE_ID: headers["X-PF-Store-Id"] = STORE_ID
    req = urllib.request.Request(M.API + path, method=method, headers=headers,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try: msg = json.load(e)
        except Exception: msg = e.read().decode(errors="replace")
        raise RuntimeError(f"{method} {path} -> {e.code}: {msg if isinstance(msg, str) else msg.get('result') or msg.get('error')}")


# ---------------------------------------------------------------- print files
def print_file(logo_key, colour, ink=None, rot=0):
    """A print-ready PNG (cropped to the artwork, rotated if the print is) under assets/print/, and its public URL.
    On black on black it is the artwork in solid black ink (the light parts of the art; the parts drawn in black stay
    unprinted), which Printful prints as DTF film or black thread where the blank allows it."""
    spec = M.LOGO[logo_key]
    name = M.logo_name(logo_key, colour, ink)
    if isinstance(ink, dict): ink = ink.get(colour)
    ink = ink or M.INK[colour]
    black = M.finish(colour) == "blackout" and not spec.get("blackout")
    stem = os.path.splitext(name)[0] + ("-blackout" if black else "") + (f"-rot{int(rot)}" if rot else "") + ".png"
    out = os.path.join(PRINT_DIR, stem)
    if not os.path.exists(out):
        os.makedirs(PRINT_DIR, exist_ok=True)
        im = Image.open(os.path.join(M.LOGOS, name)).convert("RGBA")
        im = im.crop(im.getbbox())
        if black:
            import numpy as np
            w = M.blackout_weight(im)
            im = Image.fromarray(np.dstack([np.zeros(w.shape + (3,)), w * 255]).astype("uint8"), "RGBA")
        if rot: im = im.rotate(rot, expand=True, resample=Image.BICUBIC)
        im.save(out, optimize=True)
    im = Image.open(out)
    return FILE_BASE + "assets/print/" + stem, im.size, ink


def reachable(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "sg-sync"})
        with urllib.request.urlopen(req, timeout=30) as r: return r.status == 200
    except Exception:
        return False


def position(pr, pf, size_px, rot):
    """Printful file position in printfile pixels from the catalogue's centimetre placement."""
    dpi = pf["dpi"]; aw, ah = pf["width"], pf["height"]
    lw, lh = size_px
    if pr["fit"] == "h":
        h = pr["w"] / 2.54 * dpi; w = h * lw / lh
    else:
        w = pr["w"] / 2.54 * dpi; h = w * lh / lw
    k = min(1.0, aw / w, ah / h); w *= k; h *= k
    left = aw * pr["x"] - w / 2
    top = pr["y"] / 2.54 * dpi if pr["y"] is not None else (ah - h) / 2
    left = min(max(left, 0), aw - w); top = min(max(top, 0), ah - h)
    return {"area_width": aw, "area_height": ah, "width": round(w), "height": round(h),
            "top": round(top), "left": round(left), "limit_to_print_area": True}


# ---------------------------------------------------------------- products
def variant_lookup(blank):
    b, tpl, var, pfs, templates = M.blank_data(blank)
    pfdata = M.api(f"/mockup-generator/printfiles/{b['pid']}")["result"]
    printfiles = {p["printfile_id"]: p for p in pfdata["printfiles"]}
    vpf = {v["variant_id"]: dict(v["placements"]) for v in pfdata["variant_printfiles"]}
    if M.GLOSS.get(blank) == "dtf":
        # DTF placements (front_dtf, back_dtf…) and their print areas are listed per technique
        dtf = M.api(f"/mockup-generator/printfiles/{b['pid']}?technique=DTFILM")["result"]
        printfiles.update({p["printfile_id"]: p for p in dtf["printfiles"]})
        for v in dtf["variant_printfiles"]:
            vpf.setdefault(v["variant_id"], {}).update(v["placements"])
    return var["variants"], printfiles, vpf


def build(spec, colour):
    """The sync product payload for one product in one colour, or None with a reason."""
    blank = M.BLANKS[spec["blank"]]
    if blank["pid"] is None:
        return None, "no Printful blank (made elsewhere)"
    pf_colour = M.blank_colour(spec["blank"], colour)
    if not pf_colour:
        return None, f"colour {colour} has no Printful colour on this blank"
    variants, printfiles, vpf = variant_lookup(spec["blank"])
    sizes = spec["sizes"]
    if sizes == "apparel": sizes = M.CATALOGUE["sizes"]["apparel"]
    elif sizes == "none" or not sizes: sizes = [None]
    chosen = []
    for s in sizes:
        want = SIZE_MAP.get(s, s)
        v = next((v for v in variants if v["color"] == pf_colour and (want is None or v["size"] == want)), None)
        if v: chosen.append((s, v))
        else: print(f"    ! {spec['id']} {colour}: no variant for size {s}")
    if not chosen:
        return None, "no variants"
    # files are the same for every size: build them from the first variant's printfiles
    placements = vpf[chosen[0][1]["id"]]
    files, warnings = [], []
    blackout = M.finish(colour) == "blackout"
    for view, prints in spec.get("prints", {}).items():
        placement = blank["views"].get(view) or (view if view in blank.get("extra_placements", []) else None)
        if not placement or not prints: continue
        if blackout and M.GLOSS.get(spec["blank"]) == "dtf" and placement + "_dtf" in placements:
            placement += "_dtf"          # black on black prints as DTF film, which has a slight sheen
        if len(prints) > 1:
            warnings.append(f"{view}: {len(prints)} prints on one placement; Printful takes one file per placement, using the first")
        pr = dict(M.PRINT_DEFAULTS); pr.update(prints[0])
        pf = printfiles[placements[placement]]
        url, size_px, ink = print_file(pr["logo"], colour, pr.get("ink"), pr["rot"])
        f = {"type": placement, "url": url, "position": position(pr, pf, size_px, pr["rot"])}
        if placement.startswith("embroidery"):
            f["options"] = [{"id": "thread_colors", "value": ["#000000" if blackout else THREAD[ink]]}]
        files.append(f)
    label = M.COLOURS[colour]["label"]
    thumb = FILE_BASE + f"assets/mockups/{spec['id']}/{colour}-front-m.jpg"
    payload = {
        "sync_product": {"external_id": f"{spec['id']}--{colour}", "name": f"{spec['name']} — {label}", "thumbnail": thumb},
        "sync_variants": [{
            "external_id": f"{spec['id']}--{colour}--{s or 'one'}",
            "variant_id": v["id"], "retail_price": f"{spec['price']:.2f}", "files": files,
        } for s, v in chosen],
    }
    return payload, "; ".join(warnings)


def existing_products():
    out, offset = {}, 0
    while True:
        r = call("GET", f"/store/products?status=all&limit=100&offset={offset}")
        for p in r["result"]:
            if p.get("external_id"): out[p["external_id"]] = p["id"]
        offset += 100
        if offset >= r["paging"]["total"]: break
    return out


def sync(only=None, dry=False):
    if not dry and not STORE_ID:
        print("PRINTFUL_STORE_ID is not set: pass the id of your Manual order / API store (see the docstring)."); sys.exit(1)
    existing = {} if dry else existing_products()
    todo = [p for p in M.CATALOGUE["products"] if not p.get("hidden") and p.get("fulfil") != "self" and (not only or p["id"] in only)]
    created = updated = skipped = failed = 0
    for spec in todo:
        for colour in spec["colours"]:
            payload, note = build(spec, colour)
            if payload is None:
                print(f"  - {spec['id']} {colour}: skipped ({note})"); skipped += 1; continue
            if note: print(f"    ~ {spec['id']} {colour}: {note}")
            for f in payload["sync_variants"][0]["files"]:
                if not dry and not reachable(f["url"]):
                    print(f"    ! {f['url']} is not public yet: commit and push assets/print/ first"); break
            ext = payload["sync_product"]["external_id"]
            if dry:
                print(f"  {ext}: {len(payload['sync_variants'])} variants, files "
                      + ", ".join(f"{f['type']} {f['position']['width']}x{f['position']['height']}px @({f['position']['left']},{f['position']['top']})"
                                  for f in payload["sync_variants"][0]["files"]))
                continue
            try:
                if ext in existing:
                    # Printful updates a sync product and its variants in one PUT when variants carry their ids;
                    # the simplest reliable way to keep files and prices exact is to replace it.
                    call("DELETE", f"/store/products/{existing[ext]}")
                    call("POST", "/store/products", payload); updated += 1
                    print(f"  = {ext} replaced")
                else:
                    call("POST", "/store/products", payload); created += 1
                    print(f"  + {ext} created")
                time.sleep(0.6)   # Printful's rate limit: ~120 calls a minute
            except RuntimeError as e:
                failed += 1; print(f"  ! {ext}: {e}")
    print(f"\ncreated {created}, replaced {updated}, skipped {skipped}, failed {failed}")


# ---------------------------------------------------------------- stock / margin check
def check():
    """Per blank: where Printful stocks it, whether it can ship to Canada, base cost, and the margin at the catalogue price."""
    usd_cad = float(os.environ.get("USD_CAD", "1.38"))
    print(f"{'product':22} {'blank':34} {'CA stock':9} {'US stock':9} {'base USD':>8} {'~CAD':>6} {'price':>6} {'margin':>7}")
    seen = {}
    for spec in M.CATALOGUE["products"]:
        if spec.get("hidden"): continue
        b = M.BLANKS[spec["blank"]]
        if b["pid"] is None:
            print(f"{spec['id']:22} {b['name'][:34]:34} {'n/a':9} {'n/a':9}"); continue
        if spec["blank"] not in seen:
            var = M.api(f"/products/{b['pid']}")["result"]["variants"]
            regions = {}
            for v in var:
                for a in v.get("availability_status", []):
                    regions.setdefault(a["region"], [0, 0])
                    regions[a["region"]][0 if a["status"] == "in_stock" else 1] += 1
            seen[spec["blank"]] = (var, regions)
        var, regions = seen[spec["blank"]]
        pf_colour = M.blank_colour(spec["blank"], spec["colours"][0])
        v = next((v for v in var if v["color"] == pf_colour), var[0])
        base = float(v["price"]); cad = base * usd_cad
        ca = regions.get("CA"); us = regions.get("US")
        fmt = lambda r: "none" if not r else f"{r[0]}/{r[0]+r[1]}"
        print(f"{spec['id']:22} {b['name'][:34]:34} {fmt(ca):9} {fmt(us):9} {base:8.2f} {cad:6.0f} {spec['price']:6.0f} {spec['price']-cad:7.0f}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--check" in sys.argv: check()
    else: sync(args or None, dry="--dry-run" in sys.argv)
