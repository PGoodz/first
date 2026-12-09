/* Straight Goodz storefront — catalogue, stage, cart, checkout.
   Edit CONFIG and PRODUCTS. Garment drawing lives in garment.js, motion in motion.js. */

const CONFIG = {
  currency: "CAD",
  // Option A: one checkout URL for the whole store (a Square Online or Stripe checkout page).
  checkoutUrl: "",
  // Option B: per-product payment links on each product below (Square or Stripe payment links).
  // Option C (fallback): shoppers copy their order text and send it to you.
  orderContact: "",   // e.g. "orders@yourdomain.com" or "@straightgoodz on Instagram"
  cartKey: "sg-cart-v1",
};

/* Logo files. `light` goes on dark garments, `dark` on light garments. `wide` logos get a wider print box.
   `back` is the small back-neck print used on tees, crews and hoodies. */
const LOGOS = {
  raccoon: { light: "assets/logos/raccoon-red.png",              dark: "assets/logos/raccoon-red.png",              label: "Raccoon (2026)",         back: { light: "assets/logos/raccoon.png", dark: "assets/logos/raccoon-black.png" } },
  lockup:  { light: "assets/logos/raccoon-lockup-red-white.png", dark: "assets/logos/raccoon-lockup-red-black.png", label: "Raccoon lockup (2026)",  back: { light: "assets/logos/raccoon.png", dark: "assets/logos/raccoon-black.png" } },
  stacked: { light: "assets/logos/sg-stacked-white.png",         dark: "assets/logos/sg-stacked-black.png",         label: "Stacked wordmark (2024)", wide: true, back: { light: "assets/logos/raccoon.png", dark: "assets/logos/raccoon-black.png" } },
  eq:      { light: "assets/logos/sg-entertainment-white.png",   dark: "assets/logos/sg-entertainment-white.png",   label: "Entertainment EQ (2017)", back: { light: "assets/logos/sg-stacked-white.png", dark: "assets/logos/sg-stacked-black.png" } },
  og17:    { light: "assets/logos/sg-2017-stacked-white.png",    dark: "assets/logos/sg-2017-stacked-black.png",    label: "Stacked (2017)",          back: null },
};

const COLOURS = {
  black:  { hex: "#141416", ink: "light", label: "Black" },
  white:  { hex: "#efefeb", ink: "dark",  label: "White" },
  grey:   { hex: "#8d8d8a", ink: "light", label: "Heather grey" },
  forest: { hex: "#1f3a2a", ink: "light", label: "Forest" },
  sand:   { hex: "#d9c9a6", ink: "dark",  label: "Sand" },
  red:    { hex: "#b3261a", ink: "light", label: "Raccoon red" },
};

const APPAREL = ["S", "M", "L", "XL", "XXL"];
const COLLECTIONS = { raccoon: "Raccoon drop", archive: "OG archive" };

const PRODUCTS = [
  // ——— Raccoon drop (current logo: raccoon + stacked wordmark) ———
  { id: "rac-tee",        name: "Raccoon Tee",          collection: "raccoon", type: "tee",     logo: "raccoon", price: 40, colours: ["black", "white", "grey"],   sizes: APPAREL, badge: "New", stage: "Raccoon",
    desc: "Heavyweight 220 gsm cotton. The red raccoon, big on the chest, small on the back neck.", paymentLink: "" },
  { id: "rac-lockup-tee", name: "Lockup Tee",           collection: "raccoon", type: "tee",     logo: "lockup",  price: 42, colours: ["black", "white", "forest"], sizes: APPAREL, badge: "New", stage: "Lockup",
    desc: "The raccoon locked over the stacked wordmark. The full current logo, front and centre.", paymentLink: "" },
  { id: "rac-hoodie",     name: "Raccoon Hoodie",       collection: "raccoon", type: "hoodie",  logo: "lockup",  price: 85, colours: ["black", "grey", "red"],    sizes: APPAREL, badge: "New", stage: "Hoodie",
    desc: "400 gsm brushed fleece pullover, kangaroo pocket, roomy fit. Lockup on the chest, raccoon on the back.", paymentLink: "" },
  { id: "stk-tee",        name: "Stacked Tee",          collection: "raccoon", type: "tee",     logo: "stacked", price: 38, colours: ["black", "white", "red"],    sizes: APPAREL, stage: "Stacked",
    desc: "STRAIGHT over GOODZ, the current wordmark on its own. 220 gsm cotton.", paymentLink: "" },
  { id: "stk-crew",       name: "Stacked Crewneck",     collection: "raccoon", type: "crew",    logo: "stacked", price: 70, colours: ["black", "grey", "forest"],  sizes: APPAREL,
    desc: "Midweight fleece crewneck with ribbed cuffs and hem. Stacked wordmark across the chest.", paymentLink: "" },
  { id: "rac-cap",        name: "Raccoon Dad Cap",      collection: "raccoon", type: "cap",     logo: "raccoon", price: 35, colours: ["black", "sand"],            sizes: null, badge: "New",
    desc: "Unstructured six-panel cap, brass buckle. Raccoon embroidered up front. One size.", paymentLink: "" },
  { id: "rac-tote",       name: "Raccoon Tote",         collection: "raccoon", type: "tote",    logo: "lockup",  price: 25, colours: ["black", "sand"],            sizes: null,
    desc: "12 oz canvas tote with long handles. Fits records.", paymentLink: "" },
  { id: "rac-sticker",    name: "Raccoon Sticker 3-pack", collection: "raccoon", type: "sticker", logo: "raccoon", price: 8, colours: ["black", "white"],         sizes: null,
    desc: "Die-cut vinyl, weatherproof. Three per pack for laptops, cases and poles.", paymentLink: "" },

  // ——— OG archive (original EQ logo + the 2017 stacked mark) ———
  { id: "og-eq-tee",      name: "OG Entertainment Tee", collection: "archive", type: "tee",     logo: "eq",      price: 38, colours: ["black"],                    sizes: APPAREL, badge: "OG",
    desc: "The original Straight Goodz Entertainment mark with the equalizer bars. Black only. Printed big.", paymentLink: "" },
  { id: "og-eq-hoodie",   name: "OG Entertainment Hoodie", collection: "archive", type: "hoodie", logo: "eq",    price: 85, colours: ["black"],                    sizes: APPAREL, badge: "OG",
    desc: "The EQ logo on 400 gsm fleece. Stacked wordmark on the back neck so you know it's current stock.", paymentLink: "" },
  { id: "og-eq-tote",     name: "OG Entertainment Tote", collection: "archive", type: "tote",   logo: "eq",      price: 25, colours: ["black"],                    sizes: null, badge: "OG",
    desc: "12 oz canvas tote, EQ logo printed full-size.", paymentLink: "" },
  { id: "og-17-tee",      name: "'17 Stacked Tee",      collection: "archive", type: "tee",     logo: "og17",    price: 38, colours: ["white", "black", "sand"],   sizes: APPAREL, badge: "OG",
    desc: "The 2017 stacked wordmark from the Instagram days. Clean and simple.", paymentLink: "" },
  { id: "og-17-sticker",  name: "'17 Stacked Sticker",  collection: "archive", type: "sticker", logo: "og17",    price: 5,  colours: ["white", "black"],           sizes: null, badge: "OG",
    desc: "3-inch die-cut vinyl sticker.", paymentLink: "" },
];

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const money = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: CONFIG.currency }).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const byId = id => PRODUCTS.find(p => p.id === id);

/* Options for a garment instance from a product + colour key. */
function garmentOpts(p, colourKey) {
  const col = COLOURS[colourKey] || COLOURS.black;
  const logo = LOGOS[p.logo];
  const back = logo.back ? (col.ink === "light" ? logo.back.light : logo.back.dark) : "";
  return { type: p.type, colour: col.hex, logo: col.ink === "light" ? logo.light : logo.dark, backLogo: back, wide: !!logo.wide, label: `${p.name} in ${col.label}` };
}

/* ---------- catalogue ---------- */
let activeFilter = "all";
const cardGarments = new Map();

function renderGrid() {
  const grid = $("#grid");
  for (const g of cardGarments.values()) g.destroy();
  cardGarments.clear();
  const list = PRODUCTS.filter(p => activeFilter === "all" || p.collection === activeFilter);
  grid.innerHTML = list.map((p, i) => {
    const badge = p.badge ? `<span class="badge ${p.badge === "OG" ? "badge--og" : ""}">${esc(p.badge)}</span>` : "";
    const sw = p.colours.map(k => `<span class="swatch" style="background:${COLOURS[k].hex}" title="${esc(COLOURS[k].label)}"></span>`).join("");
    return `<article class="card" data-id="${p.id}" style="transition-delay:${(i % 4) * 70}ms">
      <button class="card-media" data-open="${p.id}" aria-label="Quick view ${esc(p.name)}"><div class="g3d" data-garment="${p.id}"></div>${badge}</button>
      <div class="card-body">
        <h3 class="card-title">${esc(p.name)}</h3>
        <p class="card-sub">${esc(LOGOS[p.logo].label)} · ${p.sizes ? "S–XXL" : "One size"}</p>
        <div class="card-row">
          <span class="price">${money(p.price)}</span>
          <span class="swatches">${sw}</span>
        </div>
        <button class="btn btn-ghost card-add" data-open="${p.id}">Choose options</button>
      </div>
    </article>`;
  }).join("");
  $$("[data-garment]", grid).forEach(el => {
    const p = byId(el.dataset.garment);
    cardGarments.set(p.id, new Garment(el, Object.assign(garmentOpts(p, p.colours[0]), { mode: "tilt", idle: true })));
  });
  if (window.observeReveals) observeReveals(grid);
}

function setFilter(f) {
  activeFilter = f;
  $$(".chip").forEach(b => {
    const on = b.dataset.filter === f;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  renderGrid();
}

/* ---------- option pickers (shared by stage + modal) ---------- */
function colourPicker(p, current, attr) {
  return `<span class="opt-label">Colour · ${esc(COLOURS[current].label)}</span>` +
    p.colours.map(k => `<button type="button" class="sw ${k === current ? "is-on" : ""}" data-${attr}="${k}"><span class="dot" style="background:${COLOURS[k].hex}"></span>${esc(COLOURS[k].label)}</button>`).join("");
}
function sizePicker(p, current, attr) {
  return p.sizes
    ? `<span class="opt-label">Size</span>` + p.sizes.map(s => `<button type="button" class="${s === current ? "is-on" : ""}" data-${attr}="${s}">${s}</button>`).join("")
    : `<span class="opt-label">One size</span>`;
}

/* ---------- drop stage ---------- */
const STAGE_IDS = PRODUCTS.filter(p => p.stage).map(p => p.id);
let stage = { id: STAGE_IDS[0], colour: null, size: null, garment: null };

function initStage() {
  $("#stageGarments").innerHTML = STAGE_IDS.map(id => `<button type="button" role="tab" data-stage="${id}">${esc(byId(id).stage)}</button>`).join("");
  stage.garment = new Garment($("#stageModel"), Object.assign(garmentOpts(byId(stage.id), byId(stage.id).colours[0]), { mode: "drag", idle: true }));
  setStageProduct(stage.id);
}
function setStageProduct(id) {
  const p = byId(id);
  stage.id = id; stage.colour = p.colours[0]; stage.size = p.sizes ? p.sizes[1] : null;
  $$("#stageGarments [data-stage]").forEach(b => b.classList.toggle("is-on", b.dataset.stage === id));
  $("#stageCollection").textContent = COLLECTIONS[p.collection];
  $("#stageName").textContent = p.name;
  $("#stagePrice").textContent = money(p.price);
  $("#stageDesc").textContent = p.desc;
  stage.garment.showFront();
  renderStage();
}
function renderStage() {
  const p = byId(stage.id);
  stage.garment.set(garmentOpts(p, stage.colour));
  $("#stageColours").innerHTML = colourPicker(p, stage.colour, "scolour");
  $("#stageSizes").innerHTML = sizePicker(p, stage.size, "ssize");
}

/* ---------- OG model ---------- */
function initOG() {
  const p = byId("og-eq-hoodie");
  new Garment($("#ogModel"), Object.assign(garmentOpts(p, "black"), { mode: "drag", idle: true }));
}

/* ---------- quick view ---------- */
const modal = $("#productModal");
let pm = { id: null, colour: null, size: null, garment: null };

function openProduct(id) {
  const p = byId(id);
  if (!p) return;
  pm.id = id; pm.colour = p.colours[0]; pm.size = p.sizes ? p.sizes[1] || p.sizes[0] : null;
  $("#pmCollection").textContent = COLLECTIONS[p.collection];
  $("#pmTitle").textContent = p.name;
  $("#pmPrice").textContent = money(p.price);
  $("#pmDesc").textContent = p.desc;
  if (!pm.garment) pm.garment = new Garment($("#pmModel"), Object.assign(garmentOpts(p, pm.colour), { mode: "drag", idle: true }));
  pm.garment.showFront();
  renderPM();
  modal.hidden = false;
  document.body.classList.add("is-locked");
  Garment.wake();
  $("#pmAdd").focus();
}
function renderPM() {
  const p = byId(pm.id);
  pm.garment.set(garmentOpts(p, pm.colour));
  $("#pmColours").innerHTML = colourPicker(p, pm.colour, "colour");
  $("#pmSizes").innerHTML = sizePicker(p, pm.size, "size");
}
function closeProduct() { modal.hidden = true; document.body.classList.remove("is-locked"); }

/* ---------- cart ---------- */
let cart = [];
function loadCart() { try { cart = JSON.parse(localStorage.getItem(CONFIG.cartKey) || "[]"); } catch { cart = []; } cart = cart.filter(l => byId(l.id) && COLOURS[l.colour]); }
function saveCart() { try { localStorage.setItem(CONFIG.cartKey, JSON.stringify(cart)); } catch {} }
const lineKey = l => `${l.id}|${l.colour}|${l.size || ""}`;

function addToCart(id, colour, size, qty = 1) {
  const k = lineKey({ id, colour, size });
  const ex = cart.find(l => lineKey(l) === k);
  if (ex) ex.qty += qty; else cart.push({ id, colour, size, qty });
  saveCart(); renderCart();
  const cc = $("#cartCount"); cc.classList.remove("is-pop"); void cc.offsetWidth; cc.classList.add("is-pop");
  toast(`Added ${byId(id).name}`);
}
function setQty(k, qty) {
  cart = cart.map(l => lineKey(l) === k ? { ...l, qty } : l).filter(l => l.qty > 0);
  saveCart(); renderCart();
}
function subtotal() { return cart.reduce((s, l) => s + byId(l.id).price * l.qty, 0); }
function cartCount() { return cart.reduce((s, l) => s + l.qty, 0); }

function renderCart() {
  const n = cartCount();
  const cc = $("#cartCount");
  cc.textContent = n; cc.dataset.zero = n === 0 ? "true" : "false";
  const box = $("#cartItems");
  if (!cart.length) {
    box.innerHTML = `<p class="cart-empty">Your cart is empty.</p>`;
  } else {
    box.innerHTML = cart.map(l => {
      const p = byId(l.id); const k = lineKey(l);
      return `<div class="ci" data-key="${esc(k)}">
        <div class="ci-thumb">${Garment.svg(garmentOpts(p, l.colour))}</div>
        <div>
          <p class="ci-name">${esc(p.name)}</p>
          <p class="ci-meta">${esc(COLOURS[l.colour].label)}${l.size ? " · " + l.size : ""}</p>
          <div class="qty"><button data-dec aria-label="Decrease">−</button><span>${l.qty}</span><button data-inc aria-label="Increase">+</button></div>
        </div>
        <div class="ci-right"><strong>${money(p.price * l.qty)}</strong><button class="ci-remove" data-remove>Remove</button></div>
      </div>`;
    }).join("");
  }
  $("#cartSubtotal").textContent = money(subtotal());
  $("#checkoutBtn").disabled = cart.length === 0;
  $("#checkoutFallback").hidden = true;
}

function orderText() {
  const lines = cart.map(l => {
    const p = byId(l.id);
    return `${l.qty} × ${p.name} — ${COLOURS[l.colour].label}${l.size ? ", " + l.size : ""} — ${money(p.price * l.qty)}`;
  });
  return `STRAIGHT GOODZ ORDER\n${lines.join("\n")}\nSubtotal: ${money(subtotal())}\n\nName:\nShipping address:\nEmail:`;
}

function checkout() {
  if (!cart.length) return;
  if (CONFIG.checkoutUrl) { window.location.href = CONFIG.checkoutUrl; return; }
  const fb = $("#checkoutFallback");
  const links = cart.map(l => byId(l.id).paymentLink).filter(Boolean);
  if (links.length === cart.length) {
    fb.hidden = false;
    fb.innerHTML = `<p>Pay for each item below. Each link opens a secure checkout.</p>` +
      cart.map(l => { const p = byId(l.id); return `<a class="btn btn-ghost btn-wide" target="_blank" rel="noopener" href="${esc(p.paymentLink)}">Pay · ${esc(p.name)} × ${l.qty}</a>`; }).join("");
    return;
  }
  fb.hidden = false;
  $("#orderEmail").textContent = CONFIG.orderContact || "us";
  $("#orderText").value = orderText();
}

/* ---------- drawer ---------- */
const drawer = $("#cartDrawer");
function openCart() { renderCart(); drawer.hidden = false; document.body.classList.add("is-locked"); }
function closeCart() { drawer.hidden = true; document.body.classList.remove("is-locked"); }

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), 1800);
}

/* ---------- boot ---------- */
function boot() {
  $("#year").textContent = new Date().getFullYear();
  loadCart();
  initStage();
  initOG();
  renderGrid();
  renderCart();

  $$(".chip").forEach(b => b.addEventListener("click", () => setFilter(b.dataset.filter)));
  $$("[data-filter-link]").forEach(a => a.addEventListener("click", () => {
    setFilter(a.dataset.filterLink);
    if (a.dataset.scroll) $(a.dataset.scroll).scrollIntoView({ behavior: "smooth" });
  }));
  $("#stageFlip").addEventListener("click", () => stage.garment.flip());
  $("#pmFlip").addEventListener("click", () => pm.garment && pm.garment.flip());
  $("#stageAdd").addEventListener("click", () => { addToCart(stage.id, stage.colour, stage.size); openCart(); });

  document.addEventListener("click", e => {
    const t = e.target;
    const open = t.closest("[data-open]");
    if (open) { openProduct(open.dataset.open); return; }
    if (t.closest("[data-close]")) { closeProduct(); return; }
    if (t.closest("[data-close-cart]")) { closeCart(); return; }
    const st = t.closest("#stageGarments [data-stage]");
    if (st) { setStageProduct(st.dataset.stage); return; }
    const sc = t.closest("#stageColours [data-scolour]");
    if (sc) { stage.colour = sc.dataset.scolour; renderStage(); return; }
    const ss = t.closest("#stageSizes [data-ssize]");
    if (ss) { stage.size = ss.dataset.ssize; renderStage(); return; }
    const colourBtn = t.closest("#pmColours [data-colour]");
    if (colourBtn) { pm.colour = colourBtn.dataset.colour; renderPM(); return; }
    const sizeBtn = t.closest("#pmSizes [data-size]");
    if (sizeBtn) { pm.size = sizeBtn.dataset.size; renderPM(); return; }
    const ci = t.closest(".ci");
    if (ci) {
      const k = ci.dataset.key; const line = cart.find(l => lineKey(l) === k); if (!line) return;
      if (t.closest("[data-inc]")) setQty(k, line.qty + 1);
      else if (t.closest("[data-dec]")) setQty(k, line.qty - 1);
      else if (t.closest("[data-remove]")) setQty(k, 0);
    }
  });
  $("#pmAdd").addEventListener("click", () => { addToCart(pm.id, pm.colour, pm.size); closeProduct(); openCart(); });
  $("#cartBtn").addEventListener("click", openCart);
  const hdr = $("#siteHeader"), menuBtn = $("#menuBtn");
  menuBtn.addEventListener("click", () => { const open = hdr.classList.toggle("is-open"); menuBtn.setAttribute("aria-expanded", open ? "true" : "false"); });
  $$("#siteNav a").forEach(a => a.addEventListener("click", () => { hdr.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); }));
  $("#checkoutBtn").addEventListener("click", checkout);
  $("#copyOrder").addEventListener("click", async () => {
    const ta = $("#orderText"); ta.select();
    try { await navigator.clipboard.writeText(ta.value); toast("Order copied"); }
    catch { toast("Select the text and copy it"); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeProduct(); closeCart(); } });
}
boot();
