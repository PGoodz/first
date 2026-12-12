/**
 * Straight Goodz checkout worker.
 *
 * Two jobs, both tiny, both things a static site cannot do on its own:
 *
 *   POST /checkout          cart -> Square payment link. Prices come from the live catalogue, never
 *                           from the browser. Square collects card (or Apple Pay / Google Pay), address
 *                           and tax; the buyer lands
 *                           back on the site when paid.
 *   POST /webhooks/square   Square tells us a payment completed -> we read the order and create the
 *                           matching Printful order (recipient + items by external variant id).
 *
 * Runs on Cloudflare Workers (free tier is plenty). Vars and secrets: see wrangler.toml and README.
 */

const SQUARE = { production: "https://connect.squareup.com", sandbox: "https://connect.squareupsandbox.com" };
const PRINTFUL = "https://api.printful.com";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      if (url.pathname === "/health") return json({ ok: true, square: env.SQUARE_ENV || "production", printful: !!env.PRINTFUL_TOKEN,
        wallets: { apple_pay: env.APPLE_PAY !== "0", google_pay: env.GOOGLE_PAY !== "0", afterpay: env.AFTERPAY === "1" } }, 200, cors);
      if (url.pathname === "/checkout" && request.method === "POST") return json(await checkout(request, env), 200, cors);
      if (url.pathname === "/webhooks/square" && request.method === "POST") return webhook(request, env, ctx);
      return json({ error: "not found" }, 404, cors);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e.stack || e);
      return json({ error: e.message || String(e) }, status, cors);
    }
  },
};

/* ------------------------------------------------------------------ checkout */
async function checkout(request, env) {
  const body = await request.json().catch(() => ({}));
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw err(400, "Cart is empty");
  if (items.length > 30) throw err(400, "Too many lines");

  const cat = await catalogue(env);
  const settings = cat.settings || {};
  const currency = (settings.currency || "CAD").toUpperCase();
  const colours = cat.colours || {};
  const products = Object.fromEntries((cat.products || []).filter(p => !p.hidden).map(p => [p.id, p]));

  const line_items = [];
  let subtotal = 0;
  for (const it of items) {
    const p = products[it.id];
    if (!p) throw err(400, `Unknown product ${it.id}`);
    if (!p.colours.includes(it.colour)) throw err(400, `${p.name}: colour ${it.colour} is not offered`);
    const sizes = Array.isArray(p.sizes) ? p.sizes : (p.sizes && p.sizes !== "none" ? (cat.sizes || {})[p.sizes] || null : null);
    const size = sizes ? String(it.size || "") : "";
    if (sizes && !sizes.includes(size)) throw err(400, `${p.name}: size ${size || "?"} is not offered`);
    const qty = Math.max(1, Math.min(10, parseInt(it.qty, 10) || 1));
    const amount = Math.round(Number(p.price) * 100);
    subtotal += amount * qty;
    const label = colours[it.colour]?.label || it.colour;
    line_items.push({
      name: p.name,
      variation_name: size ? `${label} / ${size}` : label,
      quantity: String(qty),
      base_price_money: { amount, currency },
      metadata: { sku: `${p.id}--${it.colour}--${size || "one"}` },
    });
  }

  const flat = Math.round(Number(settings.shippingFlat ?? 12) * 100);
  const freeOver = Math.round(Number(settings.freeShippingOver ?? 120) * 100);
  const shipping = subtotal >= freeOver ? 0 : flat;

  const site = (env.SITE_URL || "").replace(/\/$/, "");
  const payload = {
    idempotency_key: crypto.randomUUID(),
    description: "Straight Goodz order",
    order: { location_id: env.SQUARE_LOCATION_ID, line_items, metadata: { source: "straightgoodz-site" } },
    checkout_options: {
      ask_for_shipping_address: true,
      allow_tipping: false,
      enable_coupon: false,
      redirect_url: `${site}/?paid=1`,
      ...(env.SUPPORT_EMAIL ? { merchant_support_email: env.SUPPORT_EMAIL } : {}),
      // wallets on Square's checkout page: on unless switched off in wrangler.toml. Square shows each button only
      // on devices that support it, and only if the method is also on in the Square Dashboard
      // (Payment Links > Settings). Afterpay is opt-in: the seller must be approved for it in the Dashboard first.
      accepted_payment_methods: {
        apple_pay: env.APPLE_PAY !== "0",
        google_pay: env.GOOGLE_PAY !== "0",
        ...(env.AFTERPAY === "1" ? { afterpay_clearpay: true } : {}),
      },
      ...(shipping ? { shipping_fee: { name: "Shipping", charge: { amount: shipping, currency } } } : {}),
    },
  };
  const r = await square(env, "POST", "/v2/online-checkout/payment-links", payload);
  if (!r.payment_link?.url) throw err(502, "Square did not return a checkout link");
  return { url: r.payment_link.url, order_id: r.payment_link.order_id, subtotal: subtotal / 100, shipping: shipping / 100 };
}

/* ------------------------------------------------------------------ webhook */
async function webhook(request, env, ctx) {
  const raw = await request.text();
  const sig = request.headers.get("x-square-hmacsha256-signature") || "";
  const notifyUrl = env.WEBHOOK_URL || request.url;
  if (!(await validSignature(env.SQUARE_WEBHOOK_SIGNATURE_KEY, notifyUrl, raw, sig))) {
    return json({ error: "bad signature" }, 401);
  }
  const event = JSON.parse(raw);
  const payment = event?.data?.object?.payment;
  const relevant = (event.type === "payment.updated" || event.type === "payment.created") && payment?.status === "COMPLETED" && payment.order_id;
  if (!relevant) return json({ ok: true, ignored: event.type });
  if (!env.PRINTFUL_TOKEN) return json({ ok: true, skipped: "no printful token; order recorded in Square only" });
  try {
    const result = await forwardToPrintful(env, payment);
    return json({ ok: true, ...result });
  } catch (e) {
    console.error("printful forward failed", e.stack || e);
    // non-2xx makes Square retry the event (for up to 24 hours), and the external id keeps it idempotent
    return json({ error: e.message || String(e) }, 500);
  }
}

async function forwardToPrintful(env, payment) {
  const order = (await square(env, "GET", `/v2/orders/${payment.order_id}`)).order;
  if (!order) throw err(502, "Square order not found");
  if (order.metadata?.source !== "straightgoodz-site") return { skipped: "not a site order" };

  const externalId = `sq-${order.id}`;
  const existing = await printful(env, "GET", `/orders/@${externalId}`).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (existing?.result?.id) return { skipped: "already created", printful_order: existing.result.id };

  // data/printful.json maps each cart sku to its Printful catalog variant id and positioned print files,
  // so an order is created straight from the catalogue — no per-store sync products needed.
  const map = (await printfulMap(env)).variants || {};
  const items = [];
  for (const li of order.line_items || []) {
    const entry = li.metadata?.sku && map[li.metadata.sku];
    if (!entry) continue;
    items.push({
      variant_id: entry.variant_id,
      quantity: parseInt(li.quantity, 10) || 1,
      retail_price: ((li.base_price_money?.amount || 0) / 100).toFixed(2),
      files: entry.files,
    });
  }
  if (!items.length) return { skipped: "no fulfillable items" };

  const rcpt = order.fulfillments?.find(f => f.shipment_details?.recipient)?.shipment_details?.recipient;
  const addr = rcpt?.address || payment.shipping_address || payment.billing_address;
  if (!addr) throw err(422, "Order has no shipping address");
  const name = rcpt?.display_name || [addr.first_name, addr.last_name].filter(Boolean).join(" ") || "Customer";
  const recipient = {
    name,
    address1: addr.address_line_1 || "",
    address2: [addr.address_line_2, addr.address_line_3].filter(Boolean).join(", "),
    city: addr.locality || "",
    state_code: addr.administrative_district_level_1 || "",
    country_code: addr.country || "CA",
    zip: addr.postal_code || "",
    email: rcpt?.email_address || payment.buyer_email_address || "",
    phone: rcpt?.phone_number || "",
  };
  const confirm = env.PRINTFUL_AUTO_CONFIRM === "1";
  const created = await printful(env, "POST", `/orders?confirm=${confirm}`, {
    external_id: externalId, shipping: "STANDARD", recipient, items,
    retail_costs: { currency: order.total_money?.currency || "CAD" },
  });
  return { printful_order: created.result?.id, status: created.result?.status, confirmed: confirm };
}

let _mapCache = null, _mapAt = 0;
async function printfulMap(env) {
  if (_mapCache && Date.now() - _mapAt < 60000) return _mapCache;
  const src = `${(env.SITE_URL || "").replace(/\/$/, "")}/data/printful.json`;
  const r = await fetch(src, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (!r.ok) throw err(502, `Printful map unavailable (${r.status})`);
  _mapCache = await r.json(); _mapAt = Date.now();
  return _mapCache;
}

async function validSignature(key, notifyUrl, body, header) {
  if (!key || !header) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(notifyUrl + body));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  if (expected.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------------------------------------------ helpers */
async function catalogue(env) {
  const src = `${(env.SITE_URL || "").replace(/\/$/, "")}/data/catalogue.json`;
  const r = await fetch(src, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (!r.ok) throw err(502, `Catalogue unavailable (${r.status})`);
  return r.json();
}

async function square(env, method, path, body) {
  const base = env.SQUARE_BASE || SQUARE[env.SQUARE_ENV === "sandbox" ? "sandbox" : "production"];
  const r = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${env.SQUARE_ACCESS_TOKEN}`, "Square-Version": env.SQUARE_VERSION || "2025-04-16", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw err(r.status >= 500 ? 502 : 400, `Square: ${j.errors?.map(e => e.detail || e.code).join("; ") || r.status}`);
  return j;
}

async function printful(env, method, path, body) {
  const headers = { Authorization: `Bearer ${env.PRINTFUL_TOKEN}`, "Content-Type": "application/json" };
  if (env.PRINTFUL_STORE_ID) headers["X-PF-Store-Id"] = env.PRINTFUL_STORE_ID;
  const r = await fetch((env.PRINTFUL_BASE || PRINTFUL) + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = err(r.status, `Printful: ${j.error?.message || j.result || r.status}`); throw e; }
  return j;
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || env.SITE_URL || "").split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
  const ok = allowed.includes(origin) || allowed.includes("*") || /^http:\/\/localhost(:\d+)?$/.test(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : allowed[0] || "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
}
function err(status, message) { const e = new Error(message); e.status = status; return e; }
