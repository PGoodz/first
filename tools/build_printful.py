#!/usr/bin/env python3
"""
Build data/printful.json: every sellable variant (product-colour-size) mapped to its Printful catalog
variant id and ready-to-print files, so the checkout worker can create a Printful order straight from a
cart line with no per-store product setup. Also writes the cropped/rotated print PNGs into assets/print/.

    python3 tools/build_printful.py

Orders are created with catalog variant_ids and public file URLs (confirmed working against the account's
store), so no "Manual order / API platform" store is needed. The worker still needs a Printful API token
with the `orders` scope as a Cloudflare secret.
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import printful_sync as S
M = S.M

AOP_SIZES = {"2XS", "XS", "S", "M", "L", "XL", "2XL", "3XL"}


def variant_files_for(spec, colour):
    """[(size, variant_id)], shared files — reusing the sync builder, which already positions every print."""
    payload, note = S.build(spec, colour)
    if payload is None:
        return None, note
    files = payload["sync_variants"][0]["files"]
    out = {}
    for v in payload["sync_variants"]:
        size = v["external_id"].rsplit("--", 1)[1]        # already "S" / "one" etc.
        out[size] = {"variant_id": v["variant_id"], "retail_price": v["retail_price"], "files": files}
    return out, note


def main():
    cat = M.CATALOGUE
    index = {}
    skipped = []
    for spec in cat["products"]:
        if spec.get("hidden"):
            continue
        if spec.get("fulfil") == "self":
            skipped.append((spec["id"], "made and shipped by Straight Goodz")); continue
        blank = M.BLANKS[spec["blank"]]
        if blank["pid"] is None:
            skipped.append((spec["id"], "no Printful blank")); continue
        for colour in spec["colours"]:
            variants, note = variant_files_for(spec, colour)
            if variants is None:
                skipped.append((f"{spec['id']}/{colour}", note)); continue
            off = set((spec.get("unavailable") or {}).get(colour, []))
            for size, info in variants.items():
                if size in off: continue
                sku = f"{spec['id']}--{colour}--{size}"
                index[sku] = info
                print(f"  {sku}: variant {info['variant_id']}, {len(info['files'])} files")
    out = {"store_id": S.STORE_ID, "variants": index}
    json.dump(out, open(os.path.join(M.ROOT, "data", "printful.json"), "w"), indent=1)
    print(f"\nwrote data/printful.json: {len(index)} variants")
    if skipped:
        print("skipped:", ", ".join(f"{a} ({b})" for a, b in skipped))


if __name__ == "__main__":
    main()
