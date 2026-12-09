# Straight Goodz — merch store

A self-hosted storefront for Straight Goodz merch. No Shopify, no platform fees, no build step: plain HTML, CSS and JavaScript you can host anywhere (GitHub Pages is wired up below).

## What's in it

| Path | Purpose |
| --- | --- |
| `index.html` | The store page |
| `css/store.css` | Styling (dark theme, Barlow Condensed + Inter) |
| `js/store.js` | Products, mockups, cart, checkout |
| `assets/logos/` | Logo files used on the mockups and the page |

Product mockups are drawn as SVG on the fly, so you never need product photos. Each garment gets the logo printed on it in the right colour for the fabric.

## The raccoon logo

The raccoon mark was traced from the end card of the Stylust "Goblin Mode" Hamilton video (November 2026) and lives in three files:

- `assets/logos/raccoon.svg` — vector, use this for print files
- `assets/logos/raccoon.png` — white, for dark garments and the site
- `assets/logos/raccoon-black.png` — black, for light garments

If you get the original vector from the designer, drop it in over `raccoon.svg` and re-export the two PNGs; nothing else needs to change. If `raccoon.png` is ever missing the site falls back to a dashed "logo goes here" placeholder.

Other logos included:

- `sg-2024-white.png` / `sg-2024-black.png` — the angular wordmark from Samurai Creative (2024)
- `sg-entertainment-white.png` / `sg-entertainment-onblack.jpg` — the Entertainment logo with the equalizer bars (2017)
- `sg-2017-stacked-white.png` / `sg-2017-stacked-black.png` — the stacked Instagram wordmark (2017)

## Edit products and prices

Everything is in the `PRODUCTS` array at the top of `js/store.js`. Each product has a name, collection (`raccoon`, `core`, `archive`), garment type (`tee`, `crew`, `hoodie`, `cap`, `tote`, `sticker`), logo, price in CAD, colours and sizes. Colours are defined in `COLOURS`; add a hex and whether it needs a light or dark logo.

## Take payment

The cart works out of the box. Pick one of three ways to get paid, in `CONFIG` at the top of `js/store.js`:

1. **One checkout page** — set `checkoutUrl` to a hosted checkout, for example a Square Online store page or a Stripe checkout link. The Checkout button sends shoppers there.
2. **Payment links per product** — fill in `paymentLink` on each product with a Square or Stripe payment link. The cart shows one Pay button per item.
3. **Nothing yet** — shoppers get their order as text to copy and send you. Set `orderContact` to the email or handle they should send it to.

Square payment links: Square Dashboard → Online → Payment Links → Create link. Stripe: Dashboard → Payment Links.

## Deploy on GitHub Pages

1. Merge this branch to `main`.
2. In the repository settings open **Pages** and set **Source** to **GitHub Actions**.
3. The workflow in `.github/workflows/pages.yml` publishes the site on every push to `main`.

To use your own domain, add a `CNAME` file with the domain and point the DNS at GitHub Pages.

## Run locally

```
python3 -m http.server 8080
```

Then open http://localhost:8080.
