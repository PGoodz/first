#!/usr/bin/env python3
"""
Size data for the store's filters and size guides: writes data/sizes.json.

    python3 tools/size_data.py

From Printful (GET /products/{id}/sizes) it takes each blank's garment measurements, laid flat, in
inches: length, chest width and sleeve, or waist and hips for the shorts and the fit range for
hats. Those drive the per-product size guide and the Length and Width filters, which read size M:

    Length  Cropped < 21 in · Hip 21 to 28 · Regular 28 to 29.5 · Long 29.5 and up · Shorts (bottoms)
    Width   by ease, the garment's chest (2 x flat width) minus the body chest of a size M:
            Fitted < 2 in · Regular 2 to 4.5 · Relaxed 4.5 to 7 · Oversized 7 and up
            (a blank can override this in CUT below, where Printful's numbers disagree with the cut)

The body charts (women's and men's/unisex: letter, US and Italian sizes, bust or chest, waist,
hips) are standard tables kept in CHARTS below. The store converts between them by body
measurement, so a women's US 8 finds the matching size in a unisex hoodie.
"""
import json, os, re, sys, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mockups as M

ROOT = M.ROOT
OUT = os.path.join(ROOT, "data", "sizes.json")
SIZE_NAME = {"2XL": "XXL", "3XL": "3XL", "2XS": "XXS"}
CUT = {"tee": "Relaxed", "longsleeve": "Regular", "aop": "Oversized", "yogashorts": "Fitted", "swimtrunks": "Regular"}   # where the blank's own cut wins
PRODUCT_MEASURE_LABELS = {"aop": {"A": "Chest width", "B": "Length", "C": "Sleeve length"}}

# Standard body charts, inches. us/it are the labels shown on the size chips.
CHARTS = {
  "women": {"label": "Women's", "sizes": {
    "XS":  {"us": "0–2",   "it": "36–38", "bust": [31, 32.5],   "waist": [24, 25],     "hips": [34, 35]},
    "S":   {"us": "4–6",   "it": "40–42", "bust": [33, 34.5],   "waist": [26, 27],     "hips": [36, 37]},
    "M":   {"us": "8–10",  "it": "44–46", "bust": [35, 36.5],   "waist": [28, 29],     "hips": [38, 39]},
    "L":   {"us": "12–14", "it": "48–50", "bust": [37.5, 39.5], "waist": [30.5, 32],  "hips": [40.5, 42]},
    "XL":  {"us": "16–18", "it": "52–54", "bust": [40.5, 42.5], "waist": [33.5, 35],  "hips": [43.5, 45]},
    "XXL": {"us": "20–22", "it": "56–58", "bust": [43.5, 46],   "waist": [36.5, 38],  "hips": [46.5, 48]}}},
  "men": {"label": "Men's / unisex", "sizes": {
    "XS":  {"us": "34", "it": "42–44", "chest": [31, 34], "waist": [26, 28]},
    "S":   {"us": "36", "it": "44–46", "chest": [34, 37], "waist": [28, 30]},
    "M":   {"us": "40", "it": "48–50", "chest": [37, 40], "waist": [32, 34]},
    "L":   {"us": "44", "it": "52–54", "chest": [40, 44], "waist": [36, 38]},
    "XL":  {"us": "48", "it": "56–58", "chest": [44, 48], "waist": [40, 42]},
    "XXL": {"us": "52", "it": "60–62", "chest": [48, 52], "waist": [44, 46]},
    "3XL": {"us": "56", "it": "64–66", "chest": [52, 56], "waist": [48, 50]}}},
}


def num(v):
    v = str(v).strip()
    m = re.match(r"^(\d+)\s+(\d+)/(\d+)$", v)
    if m: return round(int(m[1]) + int(m[2]) / int(m[3]), 2)
    return round(float(v), 2)


def value(v):
    if v.get("value") is not None: return num(v["value"])
    return [num(v["min_value"]), num(v["max_value"])]


def key_for(label):
    l = label.lower()
    if "sleeve" in l: return "sleeve"
    if "length" in l: return "length"
    if "chest" in l or "width" in l: return "width"
    if "waist" in l: return "waist"
    if "hip" in l: return "hips"
    if "head" in l: return "head"
    return None


def blank_sizes(blank):
    pid = M.BLANKS[blank]["pid"]
    d = M.api(f"/products/{pid}/sizes")["result"]
    tables = {t["type"]: t for t in d["size_tables"]}
    out = {"garment": {}, "body": {}}
    pm = tables.get("product_measure")
    if pm:
        for m in pm["measurements"]:
            label = PRODUCT_MEASURE_LABELS.get(blank, {}).get(m["type_label"], m["type_label"])
            k = key_for(label)
            if blank in ("yogashorts", "swimtrunks", "cap", "beanie") or not k: continue   # the shorts' A/B/C diagram has no labels to trust; hats are by head size only
            out["garment"][k] = {SIZE_NAME.get(v["size"], v["size"]): value(v) for v in m["values"]}
    my = tables.get("measure_yourself")
    if my and blank in ("yogashorts", "swimtrunks"):
        for m in my["measurements"]:
            k = key_for(m["type_label"])
            if k in ("waist", "hips"): out["body"][k] = {SIZE_NAME.get(v["size"], v["size"]): value(v) for v in m["values"]}
    if blank in ("cap", "beanie"):
        for m in pm["measurements"]:
            if "head" in m["type_label"].lower() or m["type_label"] == "A":
                out["garment"]["head"] = {"One size": value(m["values"][0])}
    return out


def buckets(blank, data, cat):
    g = data["garment"]
    if blank in ("yogashorts", "swimtrunks"): return "Shorts", CUT[blank]
    if "length" not in g or "M" not in g["length"]: return None, CUT.get(blank)
    L = g["length"]["M"]
    length = "Cropped" if L < 21 else "Hip" if L < 28 else "Regular" if L < 29.5 else "Long"
    cut = CUT.get(blank)
    if not cut and "width" in g and "M" in g["width"]:
        chart = CHARTS["women" if blank == "croptee" else "men"]["sizes"]["M"]
        body = sum(chart.get("bust") or chart["chest"]) / 2
        ease = 2 * g["width"]["M"] - body
        cut = "Fitted" if ease < 2 else "Regular" if ease < 4.5 else "Relaxed" if ease < 7 else "Oversized"
    return length, cut


def main():
    out = {"unit": "in", "charts": CHARTS, "blanks": {}}
    for blank, b in M.BLANKS.items():
        if b["pid"] is None: continue
        try: data = blank_sizes(blank)
        except Exception as e: print(f"  ! {blank}: {e}"); continue
        data["length"], data["cut"] = buckets(blank, data, None)
        data["name"] = b["name"]
        out["blanks"][blank] = data
        print(f"  {blank:12} length {data['length']!s:8} cut {data['cut']!s:9} garment {sorted(data['garment'])} body {sorted(data['body'])}")
    json.dump(out, open(OUT, "w"), indent=1, ensure_ascii=False)
    print("wrote data/sizes.json")


if __name__ == "__main__":
    main()
