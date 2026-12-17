// End-to-end test of the worker against fake Square and Printful servers. `node worker/test/run.mjs`
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import worker, { NumberHolds } from "../src/index.js";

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
    squareOrders[id] = { id, ...b.order, state: "OPEN", created_at: new Date().toISOString(), total_money: { amount: 0, currency: "CAD" },
      fulfillments: [{ type: "SHIPMENT", shipment_details: { recipient: { display_name: "Pat Goodman", email_address: "pat@example.com", phone_number: "4165551234",
        address: { address_line_1: "1 Front St", locality: "Toronto", administrative_district_level_1: "ON", postal_code: "M5J 2X4", country: "CA" } } } }] };
    return { body: { payment_link: { id: "PL1", url: "https://square.link/u/test", order_id: id } } };
  }
  if (m === "POST" && u === "/v2/orders/search") return { body: { orders: searchLag ? [] : Object.values(squareOrders) } };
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
// the sleeve-number lock, as Cloudflare would run it: one instance with its own storage
const lockStore = new Map();
const lock = new NumberHolds({ storage: { get: async k => lockStore.get(k), put: async (k, v) => { lockStore.set(k, structuredClone(v)); } } });
env.HOLDS = { idFromName: n => n, get: () => ({ fetch: (url, init) => lock.fetch(new Request(url, init)) }) };
const expireHolds = () => { const h = lockStore.get("holds") || {}; for (const k of Object.keys(h)) h[k].until = Date.now() - 1; lockStore.set("holds", h); };
let searchLag = false;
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

// 5. varsity jacket: made by Straight Goodz, $269.99, with a sleeve number sold once
const post = items => worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", headers: { Origin: site.url }, body: JSON.stringify({ items }) }), env, ctx);
const vj = cat.products.find(p => p.id === "varsity-jacket");
check("varsity is priced at 269.99 and made in-house", vj.price === 269.99 && vj.fulfil === "self" && vj.sleeveNumber);
r = await post([{ id: "varsity-jacket", colour: "black", size: "L", qty: 1, num: 23 }, { id: "rac-tee", colour: "black", size: "L", qty: 1 }]);
j = await r.json();
const vOrder = squareOrders[j.order_id];
const vLine = vOrder && vOrder.line_items[0];
check("numbered jacket checks out", r.status === 200 && vLine, JSON.stringify(j));
check("sleeve number is on the Square order", vLine.metadata.sleeve_number === "23" && /Sleeve number: 23/.test(vLine.note) && /#23/.test(vLine.variation_name), JSON.stringify(vLine));
check("jacket line is marked as made by Straight Goodz", vLine.metadata.fulfil === "self");
check("jacket charged 269.99", vLine.base_price_money.amount === 26999);
r = await post([{ id: "varsity-jacket", colour: "red", size: "M", qty: 1, num: 23 }]);
check("a number held by another checkout is refused", r.status === 409, String(r.status));
r = await worker.fetch(new Request("https://checkout.example/numbers?product=varsity-jacket", { headers: { Origin: site.url } }), env, ctx);
j = await r.json();
check("numbers endpoint lists taken numbers", r.status === 200 && j.taken.includes(23) && j.min === 0 && j.max === 100, JSON.stringify(j));
for (const [name, items, code] of [
  ["number above 100", [{ id: "varsity-jacket", colour: "black", size: "L", num: 101 }], 400],
  ["a number that is not a number", [{ id: "varsity-jacket", colour: "black", size: "L", num: "7a" }], 400],
  ["two jackets on one number", [{ id: "varsity-jacket", colour: "black", size: "L", qty: 2, num: 7 }], 400],
  ["the same number twice in one cart", [{ id: "varsity-jacket", colour: "black", size: "L", num: 8 }, { id: "varsity-jacket", colour: "red", size: "L", num: 8 }], 409],
  ["a number on a piece without the option", [{ id: "rac-tee", colour: "black", size: "L", num: 5 }], 400],
  ["a crop size not made in white", [{ id: "moth-boy-crop", colour: "white", size: "XXL" }], 400],
]) { r = await post(items); check(`refuses ${name}`, r.status === code, String(r.status)); }
r = await post([{ id: "varsity-jacket", colour: "black", size: "S", qty: 1 }]);
check("a jacket without a number is fine", r.status === 200);
r = await post([{ id: "varsity-jacket", colour: "black", size: "S", num: 0 }]);
check("number 0 is allowed", r.status === 200);
// an unpaid checkout older than 30 minutes lets the number go
squareOrders[vOrder.id].created_at = new Date(Date.now() - 31 * 60 * 1000).toISOString(); expireHolds();
r = await post([{ id: "varsity-jacket", colour: "black", size: "L", num: 23 }]);
j = await r.json();
check("an abandoned checkout frees its number after 30 minutes", r.status === 200, JSON.stringify(j));
// paid orders keep the number for good
squareOrders[j.order_id].tenders = [{ id: "T1" }]; squareOrders[j.order_id].created_at = new Date(Date.now() - 86400000).toISOString();
r = await post([{ id: "varsity-jacket", colour: "black", size: "L", num: 23 }]);
check("a paid number stays taken", r.status === 409, String(r.status));
// the owner can approve a repeat, or reserve numbers
vj.sleeveNumber.allowAgain = [23]; vj.sleeveNumber.reserved = [1];
r = await post([{ id: "varsity-jacket", colour: "black", size: "L", num: 23 }]);
check("a number the owner approved can be sold again", r.status === 200);
r = await post([{ id: "varsity-jacket", colour: "black", size: "L", num: 1 }]);
check("a reserved number is refused", r.status === 409, String(r.status));
vj.sleeveNumber.allowAgain = []; vj.sleeveNumber.reserved = [];
// the lock: Square's search can lag, so two checkouts a second apart must still not share a number
searchLag = true;
const postAs = (hold, items) => worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", headers: { Origin: site.url }, body: JSON.stringify({ hold, items }) }), env, ctx);
r = await postAs("buyer-aaaa-1111", [{ id: "varsity-jacket", colour: "black", size: "L", num: 77 }]);
check("first buyer gets number 77", r.status === 200);
r = await postAs("buyer-bbbb-2222", [{ id: "varsity-jacket", colour: "red", size: "M", num: 77 }]);
check("a second buyer a moment later is refused, even before Square's search catches up", r.status === 409, String(r.status));
r = await postAs("buyer-aaaa-1111", [{ id: "varsity-jacket", colour: "black", size: "L", num: 77 }, { id: "rac-tee", colour: "black", size: "L" }]);
check("the first buyer can change the cart and check out again", r.status === 200, String(r.status));
r = await worker.fetch(new Request("https://checkout.example/numbers?product=varsity-jacket&hold=buyer-bbbb-2222"), env, ctx);
check("number 77 shows as taken to other buyers", (await r.json()).taken.includes(77));
r = await worker.fetch(new Request("https://checkout.example/numbers?product=varsity-jacket&hold=buyer-aaaa-1111"), env, ctx);
check("but not to the buyer holding it", !(await r.json()).taken.includes(77));
searchLag = false;
// anti-hoarding: one browser cannot hold more than a few numbers at once, nor one internet address
expireHolds();
const postIp = (hold, ip, items) => worker.fetch(new Request("https://checkout.example/checkout", { method: "POST", headers: { Origin: site.url, "CF-Connecting-IP": ip }, body: JSON.stringify({ hold, items }) }), env, ctx);
const jk = n => ({ id: "varsity-jacket", colour: "black", size: "L", num: n });
r = await postIp("hoarder-0001", "9.9.9.9", [jk(50), jk(51), jk(52), jk(53)]);
check("a buyer can hold four numbers", r.status === 200, String(r.status));
r = await postIp("hoarder-0001", "9.9.9.9", [jk(50), jk(51), jk(52), jk(53), jk(54)]);
check("but not a fifth", r.status === 429, String(r.status));
r = await postIp("hoarder-0002", "9.9.9.9", [jk(60), jk(61), jk(62), jk(63)]);
r = await postIp("hoarder-0003", "9.9.9.9", [jk(70)]);
check("one internet address cannot hoard with new browsers", r.status === 429, String(r.status));
r = await postIp("someone-else-1", "8.8.8.8", [jk(70)]);
check("another buyer is not affected", r.status === 200, String(r.status));
r = await worker.fetch(new Request("https://checkout.example/numbers?product=varsity-jacket"), env, ctx);
check("the numbers endpoint never shows internet addresses", !JSON.stringify(await r.json()).includes("9.9.9.9"));
expireHolds();

// paying for a jacket + tee sends only the tee to Printful
const vEvent = JSON.stringify({ type: "payment.updated", data: { object: { payment: { id: "PAYV", status: "COMPLETED", order_id: vOrder.id } } } });
r = await worker.fetch(new Request(env.WEBHOOK_URL, { method: "POST", headers: { "x-square-hmacsha256-signature": sign(vEvent) }, body: vEvent }), env, ctx);
j = await r.json();
const vpo = printfulOrders["sq-" + vOrder.id];
check("the jacket stays out of Printful; the tee goes", r.status === 200 && vpo && vpo.items.length === 1 && vpo.items[0].variant_id === 51645, JSON.stringify(j));

for (const s of [site, sq, pf]) s.server.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
