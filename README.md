# Straight Goodz — merch store

A self-hosted storefront for Straight Goodz. No Shopify, no platform fees, no build step: plain HTML, CSS and JavaScript that any static host can serve.

## What's in it

- **Hero** with the red raccoon, pointer parallax, and the stacked wordmark drawn on behind it.
- **The drop stage**: an interactive vector garment you drag to spin, flip for the back print, and recolour. Four garments on the stage, plus every product card and the quick-view modal use the same engine.
- **Scroll motion**: progress bar, parallax layers, staggered reveals, velocity-aware marquees, and a sticky "Lineage" section that steps through the logos as you scroll.
- **Catalogue, cart and checkout**: filters, colour and size pickers, a cart that persists in the browser, and three checkout modes.

Everything respects `prefers-reduced-motion`.

## Files

```
index.html            page structure
css/store.css         styles
js/garment.js         3D garment engine (SVG faces, spring physics, drag + hover tilt)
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
| `sg-stacked-white.png` / `sg-stacked-black.png` | The current logo: the 2024 angular wordmark cut and stacked, STRAIGHT over GOODZ. |
| `sg-stacked.svg` | Vector of the stacked wordmark. Inlined in the hero. |
| `raccoon-lockup-red-white.png` / `raccoon-lockup-red-black.png` | Red head over the stacked wordmark, for dark and light garments. |
| `raccoon-lockup-white.png` / `raccoon-lockup-black.png` | One-colour lockups. |
| `sg-entertainment-white.png` | The original 2017 Entertainment logo with the EQ bars. OG designs only. |
| `sg-2017-stacked-white.png` / `-black.png` | The 2017 stacked wordmark. OG designs. |
| `sg-2024-white.png` / `sg-2024-black.png` | The long one-line 2024 wordmark. Kept on file, no longer printed on anything. |

To replace a logo, drop a new file in with the same name. Transparent PNG, at least 2000 px on the long side.

## Editing products

Open `js/store.js`. Each entry in `PRODUCTS` looks like:

```js
{ id: "rac-tee", name: "Raccoon Tee", collection: "raccoon", type: "tee", logo: "raccoon",
  price: 40, colours: ["black", "white", "grey"], sizes: APPAREL, badge: "New", stage: "Raccoon",
  desc: "...", paymentLink: "" }
```

- `type` is one of `tee`, `crew`, `hoodie`, `cap`, `tote`, `sticker`.
- `logo` is a key from `LOGOS`. Each logo has a version for dark and light garments, and a `back` print for the back neck.
- `collection` is `raccoon` (current) or `archive` (OG).
- `stage` puts the product on the drop stage with that label. Leave it out to keep it off the stage.
- Colours come from `COLOURS`. Add one there and use its key.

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
