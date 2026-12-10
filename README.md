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
js/store.js           CONFIG, COLOURS, PRODUCTS, LOOKBOOK, stage, modal, cart, checkout
js/mockups.js         generated manifest: which photos exist for each product and colour
assets/mockups/       generated product photos, one folder per product
assets/logos/         logo files (see below)
assets/instagram-qr.png
tools/mockups.py      the photo generator (see "Product photos")
.github/workflows/pages.yml   GitHub Pages deploy
```

## Logos

| File | What it is |
| --- | --- |
| `raccoon-red.png` | The red textured raccoon head, transparent background. Hero, cards, favicon. |
| `raccoon.png` / `raccoon-black.png` | Solid white and black heads for one-colour printing and back-neck prints. |
| `raccoon.svg` | Vector trace of the head. Send this to a printer. |
| `sg-stacked-white.png` / `sg-stacked-black.png` | The official stacked logo, STRAIGHT over GOODZ, cut to transparent from the supplied artwork. |
| `sg-stacked.svg` | Vector of the stacked wordmark. Inlined in the hero. |
| `raccoon-lockup-red-white.png` / `raccoon-lockup-red-black.png` | Red head over the stacked wordmark, matching the flyer. For dark and light garments. |
| `box-logo.png` | White stacked wordmark on a red box. Box logo hoodie. |
| `raccoon-lockup-white.png` / `raccoon-lockup-black.png` | One-colour lockups. |
| `sg-entertainment-white.png` | The original 2012 Entertainment logo with the EQ bars. OG designs only. |
| `tns-white.png` / `tns-black.png` / `tns-red.png` | #TEAMNOSLEEP wordmark, one line. Sleeve prints. |
| `tns-stack-white.png` / `tns-stack-black.png` | #TEAM over NO SLEEP, for chest prints. |
| `sg-2017-stacked-white.png` / `-black.png` | The 2017 stacked wordmark. OG designs. |
| `sg-2024-white.png` / `sg-2024-black.png` | The long one-line 2024 wordmark. Used only for sleeve prints. |

To replace a logo, drop a new file in with the same name. Transparent PNG, at least 2000 px on the long side. Then regenerate the product photos (below).

## Editing products

Open `js/store.js`. Each entry in `PRODUCTS` looks like:

```js
{ id: "bigback-hoodie", name: "Big Back Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie",
  price: 95, colours: ["black", "grey", "forest"], sizes: APPAREL, badge: "New",
  placement: "Left chest raccoon · 14 in lockup across the back",
  desc: "...", paymentLink: "" }
```

- The `id` must match a product in `tools/mockups.py`, which is where the blank, the colours and the prints are defined. The site only shows colours that have photos.
- `cat` is the shop filter: `hoodies`, `sweaters`, `jackets`, `tees`, `accessories`. `collection` is `raccoon` (current) or `archive` (OG).
- `stage` puts the product on the drop stage with that label. Leave it out to keep it off the stage.
- Colours come from `COLOURS`. Add one there and use its key. Set `mono: true` on a colour that should get one-colour prints.

## Taking payment

Set one of these in `CONFIG` at the top of `js/store.js`:

1. **One checkout page.** Put a Square Online or Stripe checkout URL in `checkoutUrl`. The cart button sends shoppers there.
2. **Payment links per product.** Fill `paymentLink` on each product with a Square or Stripe payment link. Checkout lists one link per cart line.
3. **Nothing.** Shoppers copy their order as text and send it to `orderContact`. You reply with a payment link.

## Going live

The workflow in `.github/workflows/pages.yml` deploys the site on every push to `main`.

1. Merge this branch into `main`.
2. In the repository settings, under Pages, set the source to **GitHub Actions**.
3. The site appears at `https://<user>.github.io/<repo>/`. For a custom domain, add it in the same Pages settings and point your DNS at GitHub.

## Local preview

```
python3 -m http.server 8080
```

Then open http://localhost:8080/.

## Product photos

Every product photo in `assets/mockups/` is generated by `tools/mockups.py`. It downloads Printful's studio photography of the real blank in each colour (front, back and sleeve views, with the exact print area for each), composites the logo at the size and position given in centimetres, and saves two JPEGs per view: `-m` (1000 px, stage and quick view) and `-s` (520 px, cards). It also writes `js/mockups.js`, the manifest the site reads, and a few transparent cutouts used by the lookbook and the OG section.

The site deploys from the committed photos, so nothing needs installing to publish it. To regenerate after changing a logo, a print or a colour:

```
pip install pillow numpy
export PRINTFUL_TOKEN=...      # a Printful API token; the template endpoints need one
python3 tools/mockups.py                 # everything
python3 tools/mockups.py tns-hoodie      # one or more product ids
```

Downloads are cached in `tools/.cache/` (ignored by git), so later runs are quick.

Inside the script: `BLANKS` names the Printful product for each garment type and maps the store's colour keys to the blank's colour names; `PRODUCTS` lists each product's colours and prints, using `P(placement, logo, width_cm, x, y)`; `LOGO` maps logo keys to files; `CUTOUTS` lists the transparent renders.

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
| tote | AS Colour 1001 carrie tote |
| sticker | drawn by the script |

If you print with Printful, these are the exact products to order on. If you print elsewhere, the photos still show the right garment shape and print size.
