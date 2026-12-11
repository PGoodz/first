# Straight Goodz — merch store

A self-hosted storefront for Straight Goodz. No Shopify, no platform fees, no build step: plain HTML, CSS and JavaScript that any static host can serve. Product photos are generated offline from studio shots of the real blanks (see "Product photos").

## What's in it

- **Hero** with the red raccoon, pointer parallax, and the stacked wordmark drawn on behind it.
- **The drop stage**: one featured piece at a time, with front, back and sleeve views and a colour picker. Every view is a photo of the actual blank with the print composited at its real size and position.
- **Product cards, quick view, lookbook and OG**: ghost-garment product photography, the garment alone on a light studio backdrop, front and back side by side. The quick view adds the side view where there is a sleeve print.
- **Garments**: tee, longsleeve, pullover hoodie, zip hoodie, crewneck, windbreaker, varsity jacket, cap, beanie, tote and sticker, each on a named blank (see the table below).
- **Lookbook**: three editorial tiles with garments on coloured backgrounds. Edit `LOOKBOOK` in `js/store.js`.
- **Scroll motion**: progress bar, parallax layers, staggered reveals, velocity-aware marquees, and a sticky "Lineage" section that steps through the logos as you scroll.
- **Catalogue, cart and checkout**: filters, colour and size pickers, a cart that persists in the browser, and three checkout modes.

Everything respects `prefers-reduced-motion`.

## Files

```
index.html            page structure
css/store.css         styles
js/motion.js          scroll-driven motion (parallax, reveals, marquee, lineage, cursor)
js/store.js           stage, lookbook, catalogue, cart, checkout (reads data/catalogue.json)
js/mockups.js         generated manifest: which photos exist for each product and colour
data/catalogue.json   THE CONTENT: products, prints, colours, logos, lookbook, copy, checkout settings
data/blanks.json      generated: print areas and available colours of each blank, for the admin
admin/                the admin page (see below)
assets/mockups/       generated product photos, one folder per product
assets/blanks/        generated unprinted blank photos, used by the admin's print editor
assets/logos/         logo files
tools/mockups.py      the photo generator (see "Product photos")
tools/printful_sync.py   pushes the catalogue into a Printful store (see "Fulfilment with Printful")
tools/art/            drawn artwork: the Moth Boy print and the Bats & Subs pattern (see "Drawn artwork")
assets/print/         print-ready files, cropped, that Printful fetches for sync and model photos
assets/campaign/      Printful's model photos of a product, from `tools/mockups.py --campaign`
worker/               Cloudflare Worker: Square checkout + automatic Printful orders (see worker/README.md)
.github/workflows/build.yml   regenerates photos and deploys on every push to main
```

## The admin page

Open `/admin/` on the live site (or `http://localhost:8080/admin/` on a local preview). It edits `data/catalogue.json` in the browser:

- **Products**: add, duplicate, delete, hide, drag to reorder. Name, price, category, blank, colours, sizes, badge, drop-stage label, placement line, description, payment link.
- **Prints**: drag a logo from the palette onto the real photo of the blank, drag it to move, pull the corner to resize. Front, back and sleeve. Everything is in centimetres and lands exactly where the generator will print it.
- **Logos**: drop transparent PNGs to add or replace a logo. Each logo has a dark-garment version and a light-garment version, and optional one-colour versions for red garments.
- **Colours**: swatch, label, ink, and which colour of each blank it maps to.
- **Lookbook**, **Site & checkout** copy, and **Publish**.

**Save & publish** writes one commit to GitHub (the catalogue plus any new logo files). The workflow then regenerates every product photo and redeploys the site. Allow a few minutes; the Publish tab links to the progress page.

### One-time setup

1. **Printful token.** On printful.com go to Settings > Stores > API and create a token (it only needs the mockup generator; no store or orders). In the GitHub repository go to Settings > Secrets and variables > Actions and add a secret named `PRINTFUL_TOKEN`.
2. **GitHub Pages.** Repository Settings > Pages: set the source to **GitHub Actions**. The site deploys from `main` on every push.
3. **Admin token.** On GitHub go to Settings > Developer settings > Personal access tokens > Fine-grained tokens. Make one for this repository only, with **Contents: read and write**, and an expiry you are happy with. Paste it into the admin's Publish tab. It is stored only in that browser.
4. **Custom domain.** Repository Settings > Pages > Custom domain: enter `merch.straightgoodz.ca`. At your DNS provider add a CNAME record for `merch` pointing at `<user>.github.io`. Tick "Enforce HTTPS" once the certificate is issued.

Without a GitHub token the admin's Save button downloads `catalogue.json`; commit it (and any new logo files into `assets/logos/`) by hand to publish.

Anyone with the link can open `/admin/`, but nobody can publish without a token, so it is safe to leave it there. The page is marked `noindex`.

## Editing by hand

Everything the admin edits is plain JSON in `data/catalogue.json`. A product looks like:

```json
{ "id": "bigback-hoodie", "name": "Big Back Hoodie", "cat": "hoodies", "collection": "raccoon", "blank": "hoodie",
  "price": 95, "colours": ["black", "grey", "forest"], "sizes": "apparel", "badge": "New", "stage": "",
  "placement": "Left chest raccoon · 14 in lockup across the back", "desc": "...", "paymentLink": "",
  "prints": { "front": [{ "logo": "raccoon", "w": 9, "x": 0.76, "y": 1.5 }],
              "back":  [{ "logo": "lockup", "w": 30, "x": 0.5, "y": 7 }] } }
```

- `blank` is one of the garments in the table below. `colours` must be available on that blank (see `colours` in the file).
- A print has `logo` (a key from `logos`), `w` width in cm (or height when `fit` is `"h"`), `x` across the print area as a fraction (0.5 = centre, 0.76 = wearer's left chest), `y` cm down from the top of the print area, and optionally `rot` (−90 for down the sleeve), `opacity`, `ink` (`"light"` or `"dark"` to force the art version).
- `sizes` is `"apparel"`, `"none"`, or a list. `stage` is the tab label on the drop stage; leave it empty to keep the product off the stage. `hidden: true` keeps a product but hides it.
- `categories`, `collections` and `sizes.apparel` are edited here only.

Commit the file to `main` and the workflow does the rest. To preview locally, run the generator (below) and `python3 -m http.server 8080`.

## Taking payment

Three modes, in order of preference. All are set in the admin page under Site & checkout.

1. **Square checkout with automatic Printful orders** (the launch setup). Deploy the small worker in `worker/` (see `worker/README.md`) and put its URL in "Checkout worker URL". The cart checks out on Square's hosted page, and each paid order is created in Printful by itself.
2. **A single checkout page URL** (Square Online, Stripe or anything else). The cart's Checkout button goes there.
3. **Nothing configured**: shoppers copy their order text and send it to the order contact.

## Fulfilment with Printful

The product photos are composited on Printful's own studio shots of each blank, so what Printful ships is what the site shows. `tools/printful_sync.py` pushes the whole catalogue into a Printful store: one Printful product per catalogue product and colour, with every size, the retail price, and the print files positioned in the printfile's pixels by the same centimetre rules the photos use.

1. In the Printful dashboard add a store of type **Manual order platform / API** (Stores > Add store). The token on file is for the account, so it works for the new store too; note the store id from the store's URL.
2. Push `main` so `assets/print/` and `assets/mockups/` are public (Printful fetches print files by URL).
3. Run:

```
PRINTFUL_TOKEN=... PRINTFUL_STORE_ID=... python3 tools/printful_sync.py --dry-run   # look first
PRINTFUL_TOKEN=... PRINTFUL_STORE_ID=... python3 tools/printful_sync.py             # create or replace everything
python3 tools/printful_sync.py --check                                              # stock by region, base cost, margin
```

Products are matched by external id (`<product>--<colour>`), so re-running after a catalogue change replaces them in place. Stickers have no Printful blank and are skipped. Caps and beanies are set up as embroidery with white or black thread; Printful charges a one-time digitising fee per embroidery file.

Known limits from `--check` at the time of writing: Printful's Canadian facility stocks only the longsleeve, cap and beanie. The hoodies, crewnecks, zip, tees and windbreaker ship from the US. The Shaka Wear tee, the windbreaker and the varsity jacket are not offered to Canadian addresses at all, and the AS Colour tote is out of stock everywhere (it is hidden in the catalogue). Base costs in `--check` cover one print placement; Printful adds a few dollars for each extra placement (back, sleeve) and shipping is on top.

Orders: with a Manual order / API store, orders placed on the site arrive as the order email from checkout and are entered in Printful by hand (Orders > New order, pick the synced product), or a small webhook service can create them automatically from a payment provider's event. The admin's checkout settings are unchanged either way.

## Going live

The workflow in `.github/workflows/build.yml` regenerates the photos and deploys the site on every push to `main`.

1. Merge this branch into `main`.
2. Do the one-time setup under "The admin page" above (Printful secret, Pages source, admin token, custom domain).
3. The site appears at `https://<user>.github.io/<repo>/`, or at the custom domain once DNS resolves.

## Local preview

```
python3 -m http.server 8080
```

Then open http://localhost:8080/.

## Product photos

Every product photo in `assets/mockups/` is generated by `tools/mockups.py` from `data/catalogue.json`. It downloads Printful's studio photography of the real blank in each colour (front, back and sleeve views, with the exact print area for each), composites the logo at the size and position given in centimetres, and saves two JPEGs per view: `-m` (1000 px, stage and quick view) and `-s` (520 px, cards). It also writes `js/mockups.js` (the manifest the site reads), transparent cutouts for the lookbook and OG section, and the unprinted blanks plus `data/blanks.json` that the admin's print editor uses.

The workflow runs it on every push to `main`. To run it yourself:

```
pip install pillow numpy
export PRINTFUL_TOKEN=...      # a Printful API token; the template endpoints need one
python3 tools/mockups.py                 # everything
python3 tools/mockups.py tns-hoodie      # one or more product ids
```

Downloads are cached in `tools/.cache/` (ignored by git), so later runs are quick.

Inside the script, `BLANKS` names the Printful product behind each garment type and which template gives each view. Adding a new kind of garment means adding it there (its Printful product id from the catalogue API), then mapping colours to it on the admin's Colours tab.

| Store type | Blank |
| --- | --- |
| tee | Shaka Wear SHMHSS max heavyweight tee (7.5 oz) |
| longsleeve | Bella + Canvas 3501 |
| hoodie | Bella + Canvas 4719 oversized heavyweight hoodie (10 oz) |
| zip | Gildan 18600 heavy blend zip hoodie |
| crew | Bella + Canvas 4711 oversized heavyweight crewneck |
| windbreaker | Independent Trading EXP54LWZ lightweight windbreaker |
| varsity | AWDis JH043 heavyweight letterman jacket |
| cap | Yupoong 6245CM dad hat |
| beanie | Yupoong 1501KC cuffed beanie |
| croptee | AS Colour 4062 women's crop tee |
| yogashorts | Printful all-over print yoga shorts (cut and sewn; legs and waistband are separate print files) |
| tote | AS Colour 1001 carrie tote |
| sticker | drawn by the script |

If you print with Printful, these are the exact products to order on. If you print elsewhere, the photos still show the right garment shape and print size.

Cut-and-sew blanks (`aop`, `yogashorts`) are rendered by Printful's mockup generator from the print files, which it fetches from the public repo: set `PRINT_FILE_BASE` to the raw URL of the branch you pushed when you run the generator somewhere other than `main`. A blank can name `mockup_groups` to pick Printful's shot style (the shorts use `Flat`, to match the ghost photos) and `extra_placements` for print files that are not a view, like the shorts' waistband (`belt_front`, `belt_back` in the product's `prints`).

### Model photos

```
python3 tools/mockups.py --campaign moth-boy-crop bats-subs-shorts
```

asks Printful's mockup generator for every "Women's" and "Women's Lifestyle" style the blank offers and saves the photos to `assets/campaign/`. They are Printful's models in Printful's settings: useful for the lookbook and social, but you get whoever they photographed. Needs the print files to be public, like the all-over tees.

## Drawn artwork

Two prints are drawn by scripts in `tools/art/`, as SVG rendered with the headless Chromium that ships with Playwright (`require('playwright')` must work; the fonts are Barlow Condensed, the site's headline face, bundled as `.woff`):

- `moth_boy.py` writes `assets/logos/moth-boy-on-black.png` and `moth-boy-on-white.png`: the MOTH BOY headline, a red panel with the moth (feathered antennae, glowing eyes, eyespots on the wings) and the stacked wordmark. Black, white and red.
- `bats_subs_pattern.py` writes `assets/logos/bats-subs.png` (7050 × 2700, the shorts' legs) and `bats-subs-belt.png` (3000 × 1050, the waistband): bats, kettlebells on skulls, skulls, dumbbells, plates, chains, pentagrams, moons and sparkles, with the raccoon and subwoofers. Bone white and red on black. Change the motif lists or counts in `scatter()` to re-mix it; the seeds keep a run reproducible.

Run either script and commit the PNGs; the workflow does not re-draw them.
