#!/usr/bin/env python3
"""
Model photos for the store, generated with OpenAI's image model from the real product photos.

Each shot in data/shots.json names the product(s), the colour, the views to use as references
(the product photos in assets/mockups/), and the person, scene and pose. The script sends those
photos with the prompt to the image edit endpoint, which puts the exact garment on a model, and writes

    assets/models/<shot>-<n>.jpg        the full image (1024 x 1536)
    assets/models/<shot>-<n>-m.jpg      1100 px tall: stage, quick view, lookbook
    assets/models/<shot>-<n>-s.jpg      640 px tall: product cards

then lists the photo under each product's "models" in data/catalogue.json, so the store shows it.
Each image costs about 25 cents, so it only runs the shots you name:

    OPENAI_API_KEY=... python3 tools/model_shots.py bigback-subs            # one shot
    OPENAI_API_KEY=... python3 tools/model_shots.py bigback-subs --n 2      # two takes
    python3 tools/model_shots.py --import moth-boy-fit file1.png file2.png  # add photos made elsewhere
    python3 tools/model_shots.py --edit assets/models/moth-boy-fit-1 "Replace only ..." ref.jpg   # change one detail

A shot can name "identity": a photo (e.g. assets/models/moth-boy-fit-1.jpg) of the person to keep across a series.
Look at every take before publishing it: the model can misdraw a print. Delete a bad take's files
and its entry under the product's "models".
"""
import base64, json, os, sys, subprocess, tempfile, time
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "models")
CAT = os.path.join(ROOT, "data", "catalogue.json")
SHOTS = json.load(open(os.path.join(ROOT, "data", "shots.json")))
MODEL = os.environ.get("OPENAI_IMAGE_MODEL", "gpt-image-2")
KEY = os.environ.get("OPENAI_API_KEY", "proxy-injected")


def prompt_for(shot):
    views = " and ".join(shot["views"])
    who = (f"The model is the same person as in the first reference photo: keep their face, hair, skin tone and build "
           f"exactly, but not that photo's clothes, pose or background. ({shot['person']}.)") if shot.get("identity") else f"The model is {shot['person']}."
    refs = "The other reference photos" if shot.get("identity") else "The reference photos"
    return (f"{SHOTS['style']}\n\n{shot['scene']}\n\n{who} {shot['pose']}\n\n"
            f"They wear {shot['garment']}. {refs} show that exact garment ({views} views): "
            "reproduce its artwork exactly, with the same design, colours, size and position on the garment, "
            "printed flat on the fabric and following its folds. Do not invent other logos, text or graphics, "
            "and do not change the print. No watermark.")


def web_sizes(src, stem):
    im = Image.open(src).convert("RGB")
    im.save(os.path.join(OUT, f"{stem}.jpg"), "JPEG", quality=90, optimize=True, progressive=True)
    for suffix, h, q in (("m", 1100, 84), ("s", 640, 80)):
        c = im.copy(); c.thumbnail((h * 2, h), Image.LANCZOS)
        c.save(os.path.join(OUT, f"{stem}-{suffix}.jpg"), "JPEG", quality=q, optimize=True, progressive=True)


def attach(shot, stem):
    cat = json.load(open(CAT, encoding="utf-8"))
    entry = {"src": f"assets/models/{stem}", "colour": shot["colour"]}
    for p in cat["products"]:
        if p["id"] in shot["products"]:
            ms = p.setdefault("models", [])
            if not any(m["src"] == entry["src"] for m in ms): ms.append(dict(entry))
    with open(CAT, "w", encoding="utf-8") as f:
        json.dump(cat, f, indent=2, ensure_ascii=False); f.write("\n")


def next_n(shot_id):
    n = 1
    while os.path.exists(os.path.join(OUT, f"{shot_id}-{n}.jpg")): n += 1
    return n


def generate(shot, takes=1):
    refs = []
    if shot.get("identity"):   # a photo of the model to keep the same person across a series
        refs.append(os.path.join(ROOT, shot["identity"]))
    for pid in shot["products"]:
        for v in shot["views"]:
            f = os.path.join(ROOT, "assets", "mockups", pid, f"{shot['colour']}-{v}-m.jpg")
            if os.path.exists(f): refs.append(f)
    if not refs: sys.exit(f"{shot['id']}: no product photos found; run tools/mockups.py first")
    with tempfile.TemporaryDirectory() as tmp:
        pf = os.path.join(tmp, "prompt.txt"); open(pf, "w").write(prompt_for(shot))
        for _ in range(takes):
            out = os.path.join(tmp, "out.json")
            cmd = ["curl", "-s", "-m", "600", "https://api.openai.com/v1/images/edits", "-H", f"Authorization: Bearer {KEY}",
                   "-F", f"model={MODEL}", "-F", f"prompt=<{pf}", "-F", "size=1024x1536", "-F", "quality=high", "-F", "n=1", "-o", out]
            for r in refs: cmd[-2:-2] = ["-F", f"image[]=@{r}"]
            subprocess.run(cmd, check=True)
            d = json.load(open(out))
            if "data" not in d: sys.exit(f"{shot['id']}: {d.get('error', d)}")
            png = os.path.join(tmp, "shot.png"); open(png, "wb").write(base64.b64decode(d["data"][0]["b64_json"]))
            stem = f"{shot['id']}-{next_n(shot['id'])}"
            web_sizes(png, stem); attach(shot, stem)
            print(f"  {stem}  ({d.get('usage', {}).get('total_tokens', '?')} tokens)")


def edit(stem, instruction, refs):
    """Change one thing in an existing model photo (say, a print that was redesigned) and keep the rest:
    the photo is sent first, the references after it. The photo is replaced under the same name."""
    src = os.path.join(ROOT, stem + ".jpg")
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "in.png"); Image.open(src).convert("RGB").save(png)
        pf = os.path.join(tmp, "prompt.txt")
        open(pf, "w").write("Edit the first image. Keep the person, face, hair, pose, expression, every other garment, the background, "
                            "the lighting, the framing and the camera angle exactly the same. " + instruction + " No watermark.")
        out = os.path.join(tmp, "out.json")
        cmd = ["curl", "-s", "-m", "600", "https://api.openai.com/v1/images/edits", "-H", f"Authorization: Bearer {KEY}",
               "-F", f"model={MODEL}", "-F", f"image[]=@{png}"] + sum((["-F", f"image[]=@{os.path.join(ROOT, r)}"] for r in refs), []) + \
              ["-F", f"prompt=<{pf}", "-F", "size=1024x1536", "-F", "quality=high", "-F", "n=1", "-o", out]
        subprocess.run(cmd, check=True)
        d = json.load(open(out))
        if "data" not in d: sys.exit(f"{stem}: {d.get('error', d)}")
        res = os.path.join(tmp, "res.png"); open(res, "wb").write(base64.b64decode(d["data"][0]["b64_json"]))
        web_sizes(res, os.path.basename(stem))
        print(f"  edited {stem}  ({d.get('usage', {}).get('total_tokens', '?')} tokens)")


def main():
    args = sys.argv[1:]
    os.makedirs(OUT, exist_ok=True)
    if args and args[0] == "--edit":
        stem, instruction, *refs = args[1:]
        return edit(stem, instruction, refs)
    shots = {s["id"]: s for s in SHOTS["shots"]}
    if args and args[0] == "--import":
        shot = shots[args[1]]
        for f in args[2:]:
            stem = f"{shot['id']}-{next_n(shot['id'])}"; web_sizes(f, stem); attach(shot, stem); print("  imported", stem)
        return
    takes = 1
    if "--n" in args: i = args.index("--n"); takes = int(args[i + 1]); del args[i:i + 2]
    if not args: sys.exit("Name the shots to generate (ids in data/shots.json). Each image costs money.")
    for sid in args:
        if sid not in shots or shots[sid].get("imported"): sys.exit(f"unknown or imported-only shot: {sid}")
        print(sid); generate(shots[sid], takes)


if __name__ == "__main__":
    main()
