# Straight Goodz — merch store

A self-hosted storefront for Straight Goodz. No Shopify, no platform fees, no build step: plain HTML, CSS and JavaScript that any static host can serve.

## What's in it

- **Hero** with the red raccoon, pointer parallax, and the stacked wordmark drawn on behind it.
- **The drop stage**: a real-time 3D garment (WebGL, three.js) worn on a dark mannequin, that you drag to spin 360°, flip for the back print, and recolour. Logos are projected onto the cloth at real-world sizes, so a 28 cm chest print is 28 cm on the model.
- **Product cards, quick view, lookbook and OG**: the same engine in "ghost" mode, the garment alone with no figure, shot straight on against a light studio backdrop. Cards and the quick view show front and back side by side; each panel can still be dragged to spin. The mannequin only appears on the drop stage.
- **Garments**: tee, longsleeve, pullover hoodie, zip hoodie, crewneck, knit sweater, coach jacket, varsity jacket, bomber, cap, beanie, tote and sticker. Each has a front and back with real print placements: chest, left chest, back, back neck and sleeve.
- **Lookbook**: three editorial tiles with garments on coloured backgrounds. Edit `LOOKBOOK` in `js/store.js`.
- **Scroll motion**: progress bar, parallax layers, staggered reveals, velocity-aware marquees, and a sticky "Lineage" section that steps through the logos as you scroll.
- **Catalogue, cart and checkout**: filters, colour and size pickers, a cart that persists in the browser, and three checkout modes.

Everything respects `prefers-reduced-motion`.

## Files

```
index.html            page structure
css/store.css         styles
src/garment3d.js      3D garment engine source (parametric cloth meshes, fabric materials, print projection, drag physics)
js/garment3d.bundle.js  built engine (three.js bundled in; rebuild with `npm run build`)
js/garment.js         SVG fallback engine, used when WebGL is unavailable and for cart thumbnails
js/motion.js          scroll-driven motion (parallax, reveals, marquee, lineage, cursor)
js/store.js           CONFIG, LOGOS, COLOURS, PRODUCTS, stage, modal, cart, checkout
assets/logos/         logo files (see below)
assets/instagram-qr.png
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

To replace a logo, drop a new file in with the same name. Transparent PNG, at least 2000 px on the long side.

## Editing products

Open `js/store.js`. Each entry in `PRODUCTS` looks like:

```js
{ id: "bigback-hoodie", name: "Big Back Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie",
  price: 95, colours: ["black", "grey", "forest"], sizes: APPAREL, badge: "New",
  prints: { front: [P("leftChest", "raccoon")], back: [P("back", "lockup")] },
  placement: "Left chest raccoon · 14 in lockup across the back",
  desc: "...", paymentLink: "" }
```

- `type` is one of `tee`, `longsleeve`, `hoodie`, `zip`, `crew`, `sweater`, `coach`, `varsity`, `bomber`, `cap`, `beanie`, `tote`, `sticker`.
- `prints` lists what goes where. Places: `chest`, `leftChest`, `rightChest`, `sleeve` on the front; `back`, `backNeck` on the back. Options: `scale` (0 to 1), `opacity` (for tonal prints), `wide` (use the wider chest box).
- `logo` keys come from `LOGOS`. Each has a version for dark and light garments; the raccoon and lockup also have one-colour versions used on red garments.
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

## Rebuilding the 3D engine

The site runs from the committed `js/garment3d.bundle.js`, so nothing needs installing to deploy it. To change the garments, edit `src/garment3d.js` and rebuild:

```
npm install
npm run build
```

Garment shapes live in `PROF` (body cross-sections in cm), `ARM` (sleeve paths) and `TYPES` (which parts each garment gets). Print sizes and positions in cm are in `placesFor`.
