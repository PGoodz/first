/* Straight Goodz storefront — no platform, no build step.
   Edit CONFIG and PRODUCTS below. Everything else is plumbing. */

const CONFIG = {
  currency: "CAD",
  // Option A: one checkout URL for the whole store (e.g. a Square Online or Stripe checkout page).
  checkoutUrl: "",
  // Option B: per-product payment links on each product below (Square or Stripe payment links).
  // Option C (fallback): shoppers copy their order text and send it to you.
  orderContact: "",   // e.g. "orders@yourdomain.com" or "@straightgoodz on Instagram"
  cartKey: "sg-cart-v1",
};

/* Logo files. Each mark has a version for dark garments and one for light garments. */
const LOGOS = {
  raccoon:  { light: "assets/logos/raccoon-red.png",           dark: "assets/logos/raccoon-red.png",           label: "Raccoon (2026)" },
  lockup:   { light: "assets/logos/raccoon-lockup-white.png",  dark: "assets/logos/raccoon-lockup-black.png",  label: "Raccoon lockup (2026)" },
  wordmark: { light: "assets/logos/sg-2024-white.png",         dark: "assets/logos/sg-2024-black.png",         label: "Wordmark (2024)", wide: true },
  eq:       { light: "assets/logos/sg-entertainment-white.png", dark: "assets/logos/sg-entertainment-white.png", label: "Entertainment EQ (2017)" },
  stacked:  { light: "assets/logos/sg-2017-stacked-white.png", dark: "assets/logos/sg-2017-stacked-black.png", label: "Stacked (2017)" },
};

const COLOURS = {
  black:  { hex: "#141416", ink: "light", label: "Black" },
  white:  { hex: "#efefeb", ink: "dark",  label: "White" },
  grey:   { hex: "#8d8d8a", ink: "light", label: "Heather grey" },
  forest: { hex: "#1f3a2a", ink: "light", label: "Forest" },
  sand:   { hex: "#d9c9a6", ink: "dark",  label: "Sand" },
  orange: { hex: "#ff6a1f", ink: "dark",  label: "Blaze" },
};

const APPAREL = ["S", "M", "L", "XL", "XXL"];

const PRODUCTS = [
  // ——— Raccoon drop ———
  { id: "rac-tee",     name: "Raccoon Tee",            collection: "raccoon", type: "tee",     logo: "raccoon",  price: 40, colours: ["black", "white", "grey"], sizes: APPAREL, badge: "New",
    desc: "Heavyweight 220 gsm cotton tee. The red raccoon, big on the chest.", paymentLink: "" },
  { id: "rac-lockup-tee", name: "Raccoon Lockup Tee",  collection: "raccoon", type: "tee",     logo: "lockup",   price: 42, colours: ["black", "white", "forest"], sizes: APPAREL, badge: "New",
    desc: "Raccoon head stacked over the wordmark. One-colour print, tonal on any fabric.", paymentLink: "" },
  { id: "rac-hoodie",  name: "Raccoon Hoodie",         collection: "raccoon", type: "hoodie",  logo: "lockup",   price: 85, colours: ["black", "grey"], sizes: APPAREL, badge: "New",
    desc: "Brushed fleece pullover, kangaroo pocket, roomy fit. Raccoon lockup front and centre.", paymentLink: "" },
  { id: "rac-cap",     name: "Raccoon Dad Cap",        collection: "raccoon", type: "cap",     logo: "raccoon",  price: 35, colours: ["black", "sand"], sizes: null, badge: "New",
    desc: "Unstructured six-panel cap with brass buckle. One size.", paymentLink: "" },
  { id: "rac-sticker", name: "Raccoon Sticker (3 pack)", collection: "raccoon", type: "sticker", logo: "raccoon", price: 8, colours: ["black", "white"], sizes: null, badge: "New",
    desc: "Die-cut vinyl, weatherproof. Three per pack for laptops, cases and poles.", paymentLink: "" },
  { id: "rac-tote",    name: "Raccoon Tote",           collection: "raccoon", type: "tote",    logo: "raccoon",  price: 25, colours: ["black", "sand"], sizes: null, badge: "New",
    desc: "12 oz canvas tote with long handles. Fits records.", paymentLink: "" },

  // ——— 2024 wordmark ———
  { id: "wm-tee",      name: "Wordmark Tee",           collection: "core", type: "tee",   logo: "wordmark", price: 38, colours: ["black", "white", "orange"], sizes: APPAREL,
    desc: "The angular 2024 wordmark across the chest. 220 gsm cotton.", paymentLink: "" },
  { id: "wm-crew",     name: "Wordmark Crewneck",      collection: "core", type: "crew",  logo: "wordmark", price: 70, colours: ["black", "grey", "forest"], sizes: APPAREL,
    desc: "Midweight fleece crewneck, ribbed cuffs and hem.", paymentLink: "" },
  { id: "wm-cap",      name: "Wordmark Snapback",      collection: "core", type: "cap",   logo: "wordmark", price: 38, colours: ["black"], sizes: null,
    desc: "Structured flat-brim snapback, wordmark embroidered on the front panel.", paymentLink: "" },

  // ——— Archive ———
  { id: "eq-hoodie",   name: "Entertainment EQ Hoodie", collection: "archive", type: "hoodie", logo: "eq",      price: 85, colours: ["black"], sizes: APPAREL, badge: "Archive",
    desc: "The original Straight Goodz Entertainment mark with the equalizer bars. Black only, as it should be.", paymentLink: "" },
  { id: "eq-tote",     name: "Entertainment EQ Tote",   collection: "archive", type: "tote",   logo: "eq",      price: 25, colours: ["black"], sizes: null, badge: "Archive",
    desc: "12 oz canvas tote, EQ logo printed full-size.", paymentLink: "" },
  { id: "st-tee",      name: "Stacked Logo Tee",        collection: "archive", type: "tee",    logo: "stacked", price: 38, colours: ["white", "black", "sand"], sizes: APPAREL, badge: "Archive",
    desc: "The 2017 stacked wordmark from the Instagram days. Clean and simple.", paymentLink: "" },
  { id: "st-sticker",  name: "Stacked Sticker",         collection: "archive", type: "sticker", logo: "stacked", price: 5, colours: ["white", "black"], sizes: null, badge: "Archive",
    desc: "3-inch die-cut vinyl sticker.", paymentLink: "" },
];

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const money = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: CONFIG.currency }).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const byId = id => PRODUCTS.find(p => p.id === id);

let raccoonReady = null; // null = unknown, true/false after probe

function probeRaccoon() {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => res(true);
    im.onerror = () => res(false);
    im.src = LOGOS.raccoon.light;
  });
}

/* ---------- mockups ---------- */
/* Every garment is drawn in a 400x400 box. `print` is the rectangle the logo sits in. */
const GARMENTS = {
  tee: {
    draw: (c, shade) => `
      <path d="M118 78 L160 58 Q200 84 240 58 L282 78 L322 128 L278 150 L270 136 L270 342 L130 342 L130 136 L122 150 L78 128 Z" fill="${c}" stroke="${shade}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M160 58 Q200 100 240 58" fill="none" stroke="${shade}" stroke-width="3"/>
      <path d="M130 136 L122 150 M270 136 L278 150" stroke="${shade}" stroke-width="2"/>`,
    print: { x: 142, y: 150, w: 116, h: 110 },
    wide: { x: 126, y: 168, w: 148, h: 56 },
  },
  crew: {
    draw: (c, shade) => `
      <path d="M118 80 L164 60 Q200 80 236 60 L282 80 L330 190 L292 204 L276 170 L276 330 Q200 344 124 330 L124 170 L108 204 L70 190 Z" fill="${c}" stroke="${shade}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M164 60 Q200 94 236 60" fill="none" stroke="${shade}" stroke-width="4"/>
      <path d="M124 322 Q200 336 276 322" fill="none" stroke="${shade}" stroke-width="3"/>`,
    print: { x: 142, y: 150, w: 116, h: 104 },
    wide: { x: 126, y: 168, w: 148, h: 56 },
  },
  hoodie: {
    draw: (c, shade) => `
      <path d="M112 96 L150 70 Q200 40 250 70 L288 96 L338 206 L296 222 L280 190 L280 336 Q200 352 120 336 L120 190 L104 222 L62 206 Z" fill="${c}" stroke="${shade}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M156 92 Q200 46 244 92 Q222 112 200 108 Q178 112 156 92 Z" fill="${c}" stroke="${shade}" stroke-width="3"/>
      <path d="M190 108 L186 150 M210 108 L214 150" stroke="${shade}" stroke-width="3" stroke-linecap="round"/>
      <path d="M140 262 L260 262 L256 320 L144 320 Z" fill="none" stroke="${shade}" stroke-width="2"/>`,
    print: { x: 146, y: 158, w: 108, h: 96 },
    wide: { x: 132, y: 170, w: 136, h: 52 },
  },
  cap: {
    draw: (c, shade) => `
      <path d="M96 232 Q96 110 200 110 Q304 110 304 232 Z" fill="${c}" stroke="${shade}" stroke-width="2"/>
      <path d="M200 110 L200 232 M148 124 Q150 170 142 232 M252 124 Q250 170 258 232" fill="none" stroke="${shade}" stroke-width="2"/>
      <path d="M86 232 L314 232 Q330 250 340 268 Q280 290 200 290 Q120 290 60 268 Q70 250 86 232 Z" fill="${c}" stroke="${shade}" stroke-width="2"/>
      <circle cx="200" cy="112" r="6" fill="${shade}"/>`,
    print: { x: 158, y: 152, w: 84, h: 64 },
    wide: { x: 146, y: 164, w: 108, h: 40 },
  },
  tote: {
    draw: (c, shade) => `
      <path d="M150 70 Q150 40 200 40 Q250 40 250 70 L250 130" fill="none" stroke="${shade}" stroke-width="10" stroke-linecap="round"/>
      <path d="M160 70 Q160 50 200 50 Q240 50 240 70 L240 130" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>
      <rect x="104" y="128" width="192" height="222" rx="8" fill="${c}" stroke="${shade}" stroke-width="2"/>`,
    print: { x: 128, y: 170, w: 144, h: 140 },
    wide: { x: 114, y: 208, w: 172, h: 64 },
  },
  sticker: {
    draw: (c, shade) => `
      <rect x="92" y="92" width="216" height="216" rx="40" fill="#f6f6f3" stroke="#d5d5d0" stroke-width="3"/>
      <rect x="106" y="106" width="188" height="188" rx="32" fill="${c}"/>`,
    print: { x: 128, y: 128, w: 144, h: 144 },
    wide: { x: 112, y: 150, w: 176, h: 100 },
  },
};

function shadeOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.55 ? "rgba(0,0,0,.28)" : "rgba(255,255,255,.22)";
}

function mockupSVG(product, colourKey) {
  const g = GARMENTS[product.type];
  const col = COLOURS[colourKey] || COLOURS.black;
  const logo = LOGOS[product.logo];
  const src = col.ink === "light" ? logo.light : logo.dark;
  const p = (logo.wide && g.wide) ? g.wide : g.print;
  let art;
  if (product.logo === "raccoon" && raccoonReady === false) {
    const fg = col.ink === "light" ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.5)";
    art = `<g transform="translate(${p.x} ${p.y})">
      <rect width="${p.w}" height="${p.h}" rx="10" fill="none" stroke="${fg}" stroke-width="2" stroke-dasharray="6 5"/>
      <text x="${p.w / 2}" y="${p.h / 2 - 2}" text-anchor="middle" fill="${fg}" font-family="Barlow Condensed, Impact, sans-serif" font-weight="800" font-size="20">RACCOON</text>
      <text x="${p.w / 2}" y="${p.h / 2 + 16}" text-anchor="middle" fill="${fg}" font-family="Inter, sans-serif" font-size="10">logo goes here</text>
    </g>`;
  } else {
    art = `<image href="${src}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return `<svg viewBox="0 0 400 400" role="img" aria-label="${esc(product.name)} in ${esc(col.label)}" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="400" fill="#1d1d21"/>
    ${g.draw(col.hex, shadeOf(col.hex))}
    ${art}
  </svg>`;
}

/* ---------- catalogue ---------- */
let activeFilter = "all";
function renderGrid() {
  const grid = $("#grid");
  const list = PRODUCTS.filter(p => activeFilter === "all" || p.collection === activeFilter);
  grid.innerHTML = list.map(p => {
    const c0 = p.colours[0];
    const badge = p.badge ? `<span class="badge ${p.badge === "Archive" ? "badge--archive" : ""}">${esc(p.badge)}</span>` : "";
    const sw = p.colours.map(k => `<span class="swatch" style="background:${COLOURS[k].hex}" title="${esc(COLOURS[k].label)}"></span>`).join("");
    return `<article class="card" data-id="${p.id}">
      <button class="card-media" data-open="${p.id}" aria-label="Quick view ${esc(p.name)}">${mockupSVG(p, c0)}${badge}</button>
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

/* ---------- quick view ---------- */
const modal = $("#productModal");
let pm = { id: null, colour: null, size: null };

function openProduct(id) {
  const p = byId(id);
  if (!p) return;
  pm = { id, colour: p.colours[0], size: p.sizes ? p.sizes[1] || p.sizes[0] : null };
  $("#pmCollection").textContent = { raccoon: "Raccoon drop", core: "Wordmark", archive: "Archive" }[p.collection];
  $("#pmTitle").textContent = p.name;
  $("#pmPrice").textContent = money(p.price);
  $("#pmDesc").textContent = p.desc;
  renderPM();
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  $("#pmAdd").focus();
}
function renderPM() {
  const p = byId(pm.id);
  $("#pmMedia").innerHTML = mockupSVG(p, pm.colour);
  $("#pmColours").innerHTML = `<span class="opt-label">Colour · ${esc(COLOURS[pm.colour].label)}</span>` +
    p.colours.map(k => `<button type="button" class="sw ${k === pm.colour ? "is-on" : ""}" data-colour="${k}"><span class="dot" style="background:${COLOURS[k].hex}"></span>${esc(COLOURS[k].label)}</button>`).join("");
  $("#pmSizes").innerHTML = p.sizes
    ? `<span class="opt-label">Size</span>` + p.sizes.map(s => `<button type="button" class="${s === pm.size ? "is-on" : ""}" data-size="${s}">${s}</button>`).join("")
    : `<span class="opt-label">One size</span>`;
}
function closeProduct() { modal.hidden = true; document.body.style.overflow = ""; }

/* ---------- cart ---------- */
let cart = [];
function loadCart() { try { cart = JSON.parse(localStorage.getItem(CONFIG.cartKey) || "[]"); } catch { cart = []; } }
function saveCart() { try { localStorage.setItem(CONFIG.cartKey, JSON.stringify(cart)); } catch {} }
const lineKey = l => `${l.id}|${l.colour}|${l.size || ""}`;

function addToCart(id, colour, size, qty = 1) {
  const k = lineKey({ id, colour, size });
  const ex = cart.find(l => lineKey(l) === k);
  if (ex) ex.qty += qty; else cart.push({ id, colour, size, qty });
  saveCart(); renderCart();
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
        <div class="ci-thumb">${mockupSVG(p, l.colour)}</div>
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
  const links = cart.map(l => byId(l.id).paymentLink).filter(Boolean);
  if (links.length === cart.length) {
    // Every line has its own payment link: open the first, list the rest.
    const fb = $("#checkoutFallback");
    fb.hidden = false;
    fb.innerHTML = `<p>Pay for each item below. Each link opens a secure checkout.</p>` +
      cart.map(l => { const p = byId(l.id); return `<a class="btn btn-ghost btn-wide" target="_blank" rel="noopener" href="${esc(p.paymentLink)}">Pay · ${esc(p.name)} × ${l.qty}</a>`; }).join("");
    return;
  }
  const fb = $("#checkoutFallback");
  fb.hidden = false;
  $("#orderEmail").textContent = CONFIG.orderContact || "us";
  $("#orderText").value = orderText();
}

/* ---------- drawer ---------- */
const drawer = $("#cartDrawer");
function openCart() { renderCart(); drawer.hidden = false; document.body.style.overflow = "hidden"; }
function closeCart() { drawer.hidden = true; document.body.style.overflow = ""; }

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), 1800);
}

/* ---------- raccoon placeholder (hero + logos section) ---------- */
function raccoonPlaceholder() {
  return `<div class="raccoon-missing">
    <svg viewBox="0 0 120 100" aria-hidden="true"><path d="M20 30 L35 12 L48 30 Q60 24 72 30 L85 12 L100 30 Q112 50 100 78 Q60 100 20 78 Q8 50 20 30Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M30 46 Q45 40 56 52 M90 46 Q75 40 64 52" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="46" cy="52" r="4" fill="currentColor"/><circle cx="74" cy="52" r="4" fill="currentColor"/><path d="M54 68 Q60 74 66 68" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/></svg>
    <b>Raccoon logo</b>
    <small>Drop the file in as<br><code>assets/logos/raccoon.png</code></small>
  </div>`;
}

/* ---------- boot ---------- */
async function boot() {
  $("#year").textContent = new Date().getFullYear();
  const eq = $(".hero-eq");
  eq.innerHTML = Array.from({ length: 28 }, (_, i) => {
    const lo = (0.15 + ((i * 37) % 50) / 100).toFixed(2), hi = (0.6 + ((i * 53) % 40) / 100).toFixed(2);
    return `<span style="--lo:${lo};--hi:${hi};animation-delay:${-(i * 173 % 2400)}ms"></span>`;
  }).join("");

  loadCart();
  raccoonReady = await probeRaccoon();
  document.body.classList.toggle("has-raccoon", raccoonReady);
  if (!raccoonReady) {
    ["#heroRaccoon", "#archiveRaccoon"].forEach(sel => {
      const img = $(sel); if (!img) return;
      const ph = document.createElement("div"); ph.innerHTML = raccoonPlaceholder();
      ph.firstElementChild.style.cssText = sel === "#heroRaccoon" ? "" : "aspect-ratio:4/3";
      img.replaceWith(ph.firstElementChild);
    });
  }
  renderGrid();
  renderCart();

  // events
  $$(".chip").forEach(b => b.addEventListener("click", () => setFilter(b.dataset.filter)));
  $$("[data-filter-link]").forEach(a => a.addEventListener("click", () => setFilter(a.dataset.filterLink)));
  document.addEventListener("click", e => {
    const open = e.target.closest("[data-open]");
    if (open) { openProduct(open.dataset.open); return; }
    if (e.target.closest("[data-close]")) { closeProduct(); return; }
    if (e.target.closest("[data-close-cart]")) { closeCart(); return; }
    const colourBtn = e.target.closest("#pmColours [data-colour]");
    if (colourBtn) { pm.colour = colourBtn.dataset.colour; renderPM(); return; }
    const sizeBtn = e.target.closest("#pmSizes [data-size]");
    if (sizeBtn) { pm.size = sizeBtn.dataset.size; renderPM(); return; }
    const ci = e.target.closest(".ci");
    if (ci) {
      const k = ci.dataset.key; const line = cart.find(l => lineKey(l) === k); if (!line) return;
      if (e.target.closest("[data-inc]")) setQty(k, line.qty + 1);
      else if (e.target.closest("[data-dec]")) setQty(k, line.qty - 1);
      else if (e.target.closest("[data-remove]")) setQty(k, 0);
    }
  });
  $("#pmAdd").addEventListener("click", () => { addToCart(pm.id, pm.colour, pm.size); closeProduct(); openCart(); });
  $("#cartBtn").addEventListener("click", openCart);
  $("#checkoutBtn").addEventListener("click", checkout);
  $("#copyOrder").addEventListener("click", async () => {
    const ta = $("#orderText"); ta.select();
    try { await navigator.clipboard.writeText(ta.value); toast("Order copied"); }
    catch { toast("Select the text and copy it"); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeProduct(); closeCart(); } });
}
boot();
