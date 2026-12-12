// End-to-end test of the worker against fake Square and Printful servers. `node worker/test/run.mjs`
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import worker from "../src/index.js";

const cat = JSON.parse(fs.readFileSync(new URL("../../data/catalogue.json", import.meta.url)));
const calls = [];
let printfulOrders = {};

function serve(handler) {
  return new Promise(res => {
    const s = http.createServer(async (req, resp) => {
      let body = ""; for await (const c of req) body += c;
      const out = handler(req.method, req.url, body ? JSON.parse(body) : null);
      resp.writeHead(out.status || 200, { "Content-Type": "application/json" }); resp.end(JSON.stringify(out.body));
    });
    s.listen(0, () => res({ server: s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}

const pfMap = { store_id: "14218236", variants: {
  "rac-tee--black--L": { variant_id: 51645, retail_price: "40.00", files: [{ type: "front", url: "https://x/rac.png" }] },
  "lfdg-hoodie--grey--M": { variant_id: 22959, retail_price: "95.00", files: [{ type: "front", url: "https://x/rac.png" }, { type: "back", url: "https://x/lfdg.png" }] },
  "sticker-pack--black--one": { variant_id: 99999, retail_price: "12.00", files: [{ type: "front", url: "https://x/s.png" }] },
} };
const site = await serve((m, u) => u === "/data/catalogue.json" ? { body: cat } : u === "/data/printful.json" ? { body: pfMap } : { status: 404, body: {} });
const squareOrders = {};
let lastLink = null;
const sq = await serve((m, u, b) => {
  calls.push(["square", m, u]);
  if (m === "POST" && u === "/v2/online-checkout/payment-links") {
    lastLink = b;
    const id = "ORD" + Object.keys(squareOrders).length;
    squareOrders[id] = { id, ...b.order, total_money: { amount: 0, currency: "CAD" },
      fulfillments: [{ type: "SHIPMENT", shipment_details: { recipient: { display_name: "Pat Goodman", email_address: "pat@example.com", phone_number: "4165551234",
        address: { address_line_1: "1 Front St", locality: "Toronto", administrative_district_level_1: "ON", postal_code: "M5J 2X4", country: "CA" } } } }] };
    return { body: { payment_link: { id: "PL1", url: "https://square.link/u/test", order_id: id } } };
  }
  const mo = u.match(/^\/v2\/orders\/(.+)$/);
  if (m === "GET" && mo) return squareOrders[mo[1]] ? { body: { order: squareOrders[mo[1]] } } : { status: 404, body: { errors: [{ code: "NOT_FOUND", detail: "no such order" }] } };
  return { status: 404, body: { errors: [{ code: "NOT_FOUND" }] } };
});
const pf = await serve((m, u, b) => {
  calls.push(["printful", m, u]);
  const ext = u.match(/^\/orders\/@(.+)$/);
  if (m === "GET" && ext) return printfulOrders[ext[1]] ? { body: { code: 200, result: printfulOrders[ext[1]] } } : { status: 404, body: { code: 404, result: "Order not found" } };
  if (m === "POST" && u.startsWith("/orders")) { const o = { id: 9000 + Object.keys(printfulOrders).length, status: u.includes("confirm=true") ? "pending" : "draft", ...b }; printfulOrders[b.external_id] = o; return { body: { code: 200, result: o } }; }
  return { status: 404, body: {} };
});

const env = {
  SITE_URL: site.url, ALLOWED_ORIGINS: site.url, SQUARE_BASE: sq.url, PRINTFUL_BASE: pf.url,
  SQUARE_ACCESS_TOKEN: "sq-test", SQUARE_LOCATION_ID: "LOC1", SQUARE_WEBHOOK_SIGNATURE_KEY: "sigkey", WEBHOOK_URL: "https://checkout.example/webhooks/square",
  PRINTFUL_TOKEN: "pf-test", PRINTFUL_STORE_ID: "123", PRINTFUL_AUTO_CONFIRM: "0",
};
const ctx = { waitUntil() {} };
let failed = 0;
const check = (name, cond, extra = "") => { console.log((cond ? "ok   " : "FAIL ") + name + (extra ? "  " + extra : "")); if (!cond) failed++; };

// 1. checkout with a real cart: two products, shipping under threshold
const p1 = cat.products.find(p => p.id === "rac-tee"), p2 = cat.products.find(p => p.id === "lfdg-hoodie");
let r = await worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", headers: { Origin: site.url, "Content-Type": "application/json" },
  body: JSON.stringify({ items: [{ id: "rac-tee", colour: "black", size: "L", qty: 2 }, { id: "lfdg-hoodie", colour: "grey", size: "M", qty: 1 }] }) }), env, ctx);
let j = await r.json();
check("checkout returns a link", r.status === 200 && j.url === "https://square.link/u/test", JSON.stringify(j));
check("subtotal computed server-side", j.subtotal === p1.price * 2 + p2.price, String(j.subtotal));
check("free shipping over threshold", j.shipping === 0, String(j.shipping));
check("CORS header echoes the site", r.headers.get("Access-Control-Allow-Origin") === site.url);
const order = squareOrders[j.order_id];
check("line items carry sku metadata", order.line_items[0].metadata.sku === "rac-tee--black--L" && order.line_items[1].metadata.sku === "lfdg-hoodie--grey--M");
check("prices in cents from the catalogue", order.line_items[0].base_price_money.amount === Math.round(p1.price * 100));
const wallets = lastLink.checkout_options.accepted_payment_methods || {};
check("checkout offers Apple Pay and Google Pay", wallets.apple_pay === true && wallets.google_pay === true, JSON.stringify(wallets));
check("Afterpay stays off unless switched on", !("afterpay_clearpay" in wallets));

// 2. small cart pays shipping
r = await worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", body: JSON.stringify({ items: [{ id: "sticker-pack", colour: "black", qty: 1 }] }) }), env, ctx);
j = await r.json();
check("flat shipping under threshold", j.shipping === Number(cat.settings.shippingFlat ?? 12), JSON.stringify(j));

// 3. bad carts are refused
for (const [name, items] of [["unknown product", [{ id: "nope", colour: "black", size: "L" }]], ["wrong colour", [{ id: "rac-tee", colour: "pink", size: "L" }]], ["wrong size", [{ id: "rac-tee", colour: "black", size: "XS" }]], ["empty", []]]) {
  r = await worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", body: JSON.stringify({ items }) }), env, ctx);
  check(`refuses ${name}`, r.status === 400, String(r.status));
}

// 4. webhook: bad signature rejected, good signature forwards to Printful, replay is idempotent
const event = JSON.stringify({ type: "payment.updated", data: { object: { payment: { id: "PAY1", status: "COMPLETED", order_id: order.id, buyer_email_address: "pat@example.com" } } } });
const sign = (body, key = env.SQUARE_WEBHOOK_SIGNATURE_KEY) => crypto.createHmac("sha256", key).update(env.WEBHOOK_URL + body).digest("base64");
r = await worker.fetch(new Request(env.WEBHOOK_URL, { method: "POST", headers: { "x-square-hmacsha256-signature": sign(event, "wrong") }, body: event }), env, ctx);
check("webhook with a bad signature is refused", r.status === 401);
r = await worker.fetch(new Request(env.WEBHOOK_URL, { method: "POST", headers: { "x-square-hmacsha256-signature": sign(event) }, body: event }), env, ctx);
j = await r.json();
check("completed payment creates a Printful order", r.status === 200 && j.printful_order, JSON.stringify(j));
const po = printfulOrders["sq-" + order.id];
check("Printful order has the recipient", po && po.recipient.name === "Pat Goodman" && po.recipient.city === "Toronto" && po.recipient.zip === "M5J 2X4" && po.recipient.email === "pat@example.com");
check("Printful items use catalog variant ids and files", po.items.length === 2 && po.items[0].variant_id === 51645 && po.items[0].quantity === 2 && Array.isArray(po.items[0].files));
check("draft until auto-confirm is on", po.status === "draft");
r = await worker.fetch(new Request(env.WEBHOOK_URL, { method: "POST", headers: { "x-square-hmacsha256-signature": sign(event) }, body: event }), env, ctx);
j = await r.json();
check("replayed event does not duplicate", j.skipped === "already created" && Object.keys(printfulOrders).length === 1, JSON.stringify(j));
const pending = JSON.stringify({ type: "payment.updated", data: { object: { payment: { id: "PAY2", status: "PENDING", order_id: order.id } } } });
r = await worker.fetch(new Request(env.WEBHOOK_URL, { method: "POST", headers: { "x-square-hmacsha256-signature": sign(pending) }, body: pending }), env, ctx);
check("pending payment ignored", (await r.json()).ignored === "payment.updated");

for (const s of [site, sq, pf]) s.server.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
