# Checkout worker

A small Cloudflare Worker that gives the static site a real checkout and hands paid orders to Printful.

```
browser cart  --POST /checkout-->  worker  --creates payment link-->  Square
buyer pays on Square's hosted page, lands back on the site with ?paid=1
Square  --payment.updated webhook-->  worker  --reads the order, creates order-->  Printful
```

- Prices, colours and sizes are checked against the live `data/catalogue.json`; the browser only sends ids and quantities.
- Shipping is a flat charge below the free-shipping threshold (both in the catalogue settings, editable in the admin). Square collects the address and tax.
- Each Square line item carries the Printful external variant id (`product--colour--size`), the same id `tools/printful_sync.py` gives the variants, so the Printful order maps exactly.
- Webhooks are verified with Square's HMAC signature. Printful orders are keyed by the Square order id, so a retried webhook never creates a duplicate.
- Orders are created as Printful drafts by default. Flip `PRINTFUL_AUTO_CONFIRM` to `"1"` to send them to production automatically.

## Set up (once)

On Windows, from this folder: `powershell -ExecutionPolicy Bypass -File setup.ps1`. It walks through Cloudflare login, deploy, Square keys and webhook, and Printful keys. On Mac or Linux the same steps by hand:

```
npx wrangler login
npx wrangler deploy                                   # prints https://straightgoodz-checkout.<you>.workers.dev
npx wrangler secret put SQUARE_ACCESS_TOKEN           # Square Developer dashboard > app > Credentials > Production
npx wrangler secret put SQUARE_LOCATION_ID            # Square dashboard > Account > Locations
npx wrangler secret put SQUARE_WEBHOOK_SIGNATURE_KEY  # after registering the webhook below
npx wrangler secret put PRINTFUL_TOKEN
npx wrangler secret put PRINTFUL_STORE_ID             # the Manual order / API store
```

Register the webhook in Square Developer dashboard > Webhooks > Subscriptions: URL `https://<worker>/webhooks/square`, events `payment.updated` and `payment.created`, API version `2025-04-16`. Copy its signature key into the secret above.

Then put the worker URL in the admin page (Site & checkout > Checkout worker URL) and publish. `wrangler.toml` holds the non-secret settings: the site URL, allowed origins, Square environment.

## Test

`node worker/test/run.mjs` runs the worker against fake Square and Printful servers: checkout pricing, cart validation, CORS, webhook signature, Printful order creation and idempotency.

For a live test without charging a card, set `SQUARE_ENV = "sandbox"` in `wrangler.toml` and use a sandbox access token and location; Square's sandbox checkout accepts test card 4111 1111 1111 1111.

## Apple Pay and Google Pay

The payment links ask Square for Apple Pay and Google Pay (`accepted_payment_methods` in `src/index.js`). Square shows each button only on devices that support it (Apple Pay in Safari on Apple devices, Google Pay in Chrome and on Android), and only if the method is also on for the account: Square Dashboard > Payment Links > Settings > General. Apple Pay needs no domain verification here, because the checkout page is Square's.

Switches in `wrangler.toml`: `APPLE_PAY` and `GOOGLE_PAY` (`"0"` hides one), `AFTERPAY` (`"1"` once Square has approved the account for Afterpay in the Dashboard). Cash App Pay and bank transfers are for US sellers only. Square's sandbox shows cards only, so test the wallets on the live checkout with a small order. After changing the worker, redeploy it: `npx wrangler deploy` from this folder.

## Live status (2026-12-11)

- Square is on **production** (location `LGGAMC16089YM`), with Apple Pay and Google Pay on, and the
  `payment.updated` / `payment.created` webhook registered to `/webhooks/square`.
- Paid orders go to Printful as drafts (`PRINTFUL_AUTO_CONFIRM = "0"`): approve them in Printful.
- The Printful private token "Straight Goodz checkout" (scope: manage orders) **expires 2027-12-11**.
  A calendar reminder is set for 2027-12-08. Renew with a new token, then `npx wrangler secret put PRINTFUL_TOKEN`.
- The Square production access token does not expire. Replace it in the Square Developer console if it ever leaks,
  then rerun `finish-square.ps1`.
- `finish-square.ps1` redoes the whole switch from a `SECRETS.txt` file (see the top of the script).

## Varsity jacket: made by you, with sleeve numbers

- Products with `"fulfil": "self"` (the varsity jacket) are never sent to Printful. The Square order line says
  "Made and shipped by Straight Goodz" and carries the size, colour and sleeve number; you make and ship it.
- `"sleeveNumber": {"min": 0, "max": 100, "reserved": [], "allowAgain": []}` asks each buyer for an optional
  sleeve number. A number is taken once it is on a paid Square order, and held for 30 minutes while someone is
  checking out with it. `GET /numbers?product=varsity-jacket` lists taken numbers; the shop greys them out and
  `/checkout` refuses them. Reserve numbers, or approve one to sell again, in the admin (or in the catalogue).
