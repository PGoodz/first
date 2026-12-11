/* Straight Goodz storefront — stage, lookbook, catalogue, cart, checkout.
   All content comes from data/catalogue.json (edit it on admin/ or by hand). Product photos are generated
   from the same file by tools/mockups.py into assets/mockups and listed in js/mockups.js (MOCKUPS). */

let CONFIG = {}, COLOURS = {}, CATS = {}, COLLECTIONS = {}, PRODUCTS = [], LOOKBOOK = [], COPY = {};

/* Normalise the catalogue into the shapes the page uses. */
function loadCatalogue(cat) {
  CONFIG = Object.assign({ currency: "CAD", checkoutUrl: "", orderContact: "", cartKey: "sg-cart-v2" }, cat.settings || {});
  COLOURS = cat.colours || {};
  CATS = cat.categories || {};
  COLLECTIONS = cat.collections || {};
  COPY = cat.copy || {};
  const sizes = cat.sizes || {};
  PRODUCTS = (cat.products || []).filter(p => p.id && p.name && !p.hidden).map(p => ({
    ...p,
    colours: (p.colours || []).filter(c => COLOURS[c] && MOCKUPS[p.id] && MOCKUPS[p.id].colours[c]),
    sizes: Array.isArray(p.sizes) ? p.sizes : (p.sizes && p.sizes !== "none" ? sizes[p.sizes] || null : null),
  })).filter(p => p.colours.length && CATS[p.cat] && COLLECTIONS[p.collection]);
  LOOKBOOK = (cat.lookbook || []).filter(t => byId(t.id) && COLOURS[t.colour]).map((t, i) => ({ ...t, kicker: String(i + 1).padStart(2, "0") }));
}

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const money = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: CONFIG.currency }).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const byId = id => PRODUCTS.find(p => p.id === id);

/* Product photos (see tools/mockups.py). size: "s" for cards and thumbnails, "m" for the stage and quick view. */
const VIEW_LABEL = { front: "Front", back: "Back", side: "Side" };
function photo(id, colour, view, size = "m") {
  const m = MOCKUPS[id]; if (!m) return "";
  const c = m.colours[colour] || m.colours[Object.keys(m.colours)[0]];
  return c && c[view] ? `${c[view]}-${size}.jpg` : "";
}
function cutout(id, colour, view) { const c = MOCKUPS[id] && MOCKUPS[id].colours[colour]; return (c && c[view + "Cut"]) || ""; }
const views = id => (MOCKUPS[id] ? MOCKUPS[id].views : ["front"]);
const hasBack = p => views(p.id).includes("back");
const photoAlt = (p, colour, view) => `${p.name} in ${COLOURS[colour].label}, ${VIEW_LABEL[view].toLowerCase()}`;

/* ---------- catalogue ---------- */
let activeFilter = "all";

function renderGrid() {
  const grid = $("#grid");
  const list = PRODUCTS.filter(p => activeFilter === "all" || (activeFilter === "og" ? p.collection === "archive" : p.cat === activeFilter));
  grid.innerHTML = list.map((p, i) => {
    const badge = p.badge ? `<span class="badge ${p.badge === "OG" ? "badge--og" : p.badge === "Limited" ? "badge--ltd" : ""}">${esc(p.badge)}</span>` : "";
    const sw = p.colours.map(k => `<span class="swatch" style="background:${COLOURS[k].hex}" title="${esc(COLOURS[k].label)}"></span>`).join("");
    return `<article class="card" data-id="${p.id}" style="transition-delay:${(i % 4) * 70}ms">
      <button class="card-media ${hasBack(p) ? "card-media--pair" : "card-media--single"}" data-open="${p.id}" aria-label="Quick view ${esc(p.name)}">
        <span class="card-face"><img src="${photo(p.id, p.colours[0], "front", "s")}" alt="${esc(photoAlt(p, p.colours[0], "front"))}" loading="lazy" decoding="async"><span class="face-tag">Front</span></span>
        ${hasBack(p) ? `<span class="card-face"><img src="${photo(p.id, p.colours[0], "back", "s")}" alt="${esc(photoAlt(p, p.colours[0], "back"))}" loading="lazy" decoding="async"><span class="face-tag">Back</span></span>` : ""}
        ${badge}
      </button>
      <div class="card-body">
        <p class="card-cat">${esc(CATS[p.cat])} · ${esc(COLLECTIONS[p.collection])}</p>
        <h3 class="card-title">${esc(p.name)}</h3>
        <p class="card-sub">${esc(p.placement)}</p>
        <div class="card-row">
          <span class="price">${money(p.price)}</span>
          <span class="swatches">${sw}</span>
        </div>
        <button class="btn btn-ghost card-add" data-open="${p.id}">Choose options</button>
      </div>
    </article>`;
  }).join("");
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
    p.colours.map(k => `<button type="button" class="sw ${k === current ? "is-on" : ""}" data-${attr}="${k}" aria-label="${esc(COLOURS[k].label)}" title="${esc(COLOURS[k].label)}"><span class="dot" style="background:${COLOURS[k].hex}"></span></button>`).join("");
}
function sizePicker(p, current, attr) {
  return p.sizes
    ? `<span class="opt-label">Size <button type="button" class="link" data-sizeguide>Size guide</button></span>` + p.sizes.map(s => `<button type="button" class="${s === current ? "is-on" : ""}" data-${attr}="${s}">${s}</button>`).join("")
    : `<span class="opt-label">One size</span>`;
}

/* ---------- drop stage ---------- */
let STAGE_IDS = [];
let stage = { id: null, colour: null, size: null, view: "front" };

function initStage() {
  STAGE_IDS = PRODUCTS.filter(p => p.stage).map(p => p.id);
  if (!STAGE_IDS.length) STAGE_IDS = PRODUCTS.slice(0, 6).map(p => p.id);
  stage.id = STAGE_IDS[0];
  $("#stageGarments").innerHTML = STAGE_IDS.map(id => `<button type="button" role="tab" data-stage="${id}">${esc(byId(id).stage || byId(id).name)}</button>`).join("");
  setStageProduct(stage.id);
}
function setStageProduct(id) {
  const p = byId(id);
  stage.id = id; stage.colour = p.colours[0]; stage.size = p.sizes ? p.sizes[1] : null; stage.view = "front";
  $$("#stageGarments [data-stage]").forEach(b => b.classList.toggle("is-on", b.dataset.stage === id));
  $("#stageCollection").textContent = `${CATS[p.cat]} · ${COLLECTIONS[p.collection]}`;
  $("#stageName").textContent = p.name;
  $("#stagePrice").textContent = money(p.price);
  $("#stageDesc").textContent = p.desc;
  $("#stagePlacement").textContent = p.placement;
  renderStage();
}
function renderStage() {
  const p = byId(stage.id);
  const img = $("#stageImg");
  const src = photo(p.id, stage.colour, stage.view);
  if (img.getAttribute("src") !== src) { img.classList.add("is-swapping"); img.src = src; img.alt = photoAlt(p, stage.colour, stage.view); }
  $("#stageViews").innerHTML = views(p.id).map(v => `<button type="button" class="${v === stage.view ? "is-on" : ""}" data-sview="${v}" aria-label="${VIEW_LABEL[v]}"><img src="${photo(p.id, stage.colour, v, "s")}" alt=""><span>${VIEW_LABEL[v]}</span></button>`).join("");
  $("#stageColours").innerHTML = colourPicker(p, stage.colour, "scolour");
  $("#stageSizes").innerHTML = sizePicker(p, stage.size, "ssize");
}

/* ---------- lookbook ---------- */
function initLookbook() {
  const wrap = $("#lookbook"); if (!wrap) return;
  wrap.innerHTML = LOOKBOOK.map((t, i) => {
    const p = byId(t.id); const light = parseInt(t.bg.slice(1), 16) > 0x888888;
    return `<article class="look ${light ? "look--light" : ""} rv" style="--i:${i};--look:${t.bg}">
      <div class="look-model"><img class="look-img" src="${cutout(t.id, t.colour, t.face) || photo(t.id, t.colour, t.face)}" alt="${esc(photoAlt(p, t.colour, t.face))}" loading="lazy" decoding="async" data-parallax="0.06"></div>
      <div class="look-copy">
        <p class="eyebrow">${t.kicker} · Lookbook</p>
        <h3>${esc(t.title)}</h3>
        <p class="look-name">${esc(p.name)} · ${esc(COLOURS[t.colour].label)} · ${money(p.price)}</p>
        <button class="btn ${light ? "btn-dark" : "btn-ghost"} btn-sm" type="button" data-open="${p.id}">Shop this</button>
      </div>
    </article>`;
  }).join("");
  if (window.observeReveals) observeReveals(wrap);
}

/* ---------- OG section ---------- */
function initOg() {
  const el = $("#ogModel"); if (!el) return;
  const p = byId(COPY.ogProduct) || PRODUCTS.find(q => q.collection === "archive"); if (!p) { el.closest(".og").hidden = true; return; }
  el.src = cutout(p.id, p.colours[0], "front") || photo(p.id, p.colours[0], "front");
  el.alt = photoAlt(p, p.colours[0], "front");
  el.addEventListener("click", () => openProduct(p.id));
}

/* ---------- quick view ---------- */
const modal = $("#productModal");
let pm = { id: null, colour: null, size: null, second: "back" };

function openProduct(id, showGuide = false) {
  const p = byId(id);
  if (!p) return;
  pm.id = id; pm.colour = p.colours[0]; pm.size = p.sizes ? p.sizes[1] || p.sizes[0] : null;
  $("#pmCollection").textContent = `${CATS[p.cat]} · ${COLLECTIONS[p.collection]}`;
  $("#pmTitle").textContent = p.name;
  $("#pmPrice").textContent = money(p.price);
  $("#pmDesc").textContent = p.desc;
  $("#pmPlacement").textContent = p.placement;
  pm.second = "back";
  $("#pmMedia").classList.toggle("is-single", !hasBack(p));
  $("#sizeGuide").hidden = !showGuide;
  renderPM();
  modal.hidden = false;
  document.body.classList.add("is-locked");
  $("#pmAdd").focus();
}
function renderPM() {
  const p = byId(pm.id);
  const front = $("#pmFront"), second = $("#pmBack");
  front.src = photo(p.id, pm.colour, "front"); front.alt = photoAlt(p, pm.colour, "front");
  if (hasBack(p)) { second.src = photo(p.id, pm.colour, pm.second); second.alt = photoAlt(p, pm.colour, pm.second); }
  const vs = views(p.id).filter(v => v !== "front");
  $("#pmSecondTag").textContent = VIEW_LABEL[pm.second];
  $("#pmViewToggle").innerHTML = vs.length > 1 ? vs.map(v => `<button type="button" class="${v === pm.second ? "is-on" : ""}" data-pmview="${v}">${VIEW_LABEL[v]}</button>`).join("") : "";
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
        <div class="ci-thumb"><img src="${photo(p.id, l.colour, "front", "s")}" alt="" loading="lazy"></div>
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

async function checkout() {
  if (!cart.length) return;
  if (CONFIG.checkoutApi) {
    const btn = $("#checkoutBtn"); btn.disabled = true; btn.textContent = "Opening secure checkout…";
    try {
      const r = await fetch(CONFIG.checkoutApi.replace(/\/$/, "") + "/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart.map(l => ({ id: l.id, colour: l.colour, size: l.size, qty: l.qty })) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || "Checkout is unavailable right now");
      sessionStorage.setItem("sg-pending-order", "1");
      window.location.href = j.url;
    } catch (e) {
      toast(e.message || "Checkout failed. Try again in a moment.");
      btn.disabled = false; btn.textContent = "Checkout";
    }
    return;
  }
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

/* ---------- site copy ---------- */
function applyCopy() {
  const set = (sel, v) => { const el = $(sel); if (el && v != null && v !== "") el.textContent = v; };
  set("#heroKicker", COPY.heroKicker);
  set("#heroLede", COPY.heroLede);
  set("#lookbookTitle", COPY.lookbookTitle);
  if (Array.isArray(COPY.heroLines) && COPY.heroLines.length) {
    $("#heroTitle").innerHTML = COPY.heroLines.map(l => `<span class="line">${esc(l).replace(/\*([^*]+)\*/g, "<em>$1</em>")}</span>`).join("");
  }
  $$("[data-ig]").forEach(a => { if (CONFIG.instagram) a.href = CONFIG.instagram; });
  const notes = $("#pmNotes");
  if (notes) notes.innerHTML = [CONFIG.shippingNote, CONFIG.productionNote, CONFIG.exchangeNote].filter(Boolean).map(n => `<li>${esc(n)}</li>`).join("");
}

/* ---------- boot ---------- */
function afterPayment() {
  if (new URLSearchParams(location.search).get("paid") !== "1") return;
  cart = []; saveCart(); renderCart();
  history.replaceState(null, "", location.pathname);
  setTimeout(() => toast("Paid. Thank you. Your order is being made and you will get an email when it ships."), 600);
}

/* ---------- entry gate (soft password while the store is in preview) ---------- */
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function gate() {
  const hash = CONFIG.gateHash;
  const el = $("#gate");
  if (!hash || !el || !window.crypto?.subtle) return;
  if (localStorage.getItem("sg-gate") === hash) return;
  el.hidden = false; document.body.classList.add("is-locked");
  setTimeout(() => $("#gatePass")?.focus(), 50);
  $("#gateForm").addEventListener("submit", async e => {
    e.preventDefault();
    const h = await sha256($("#gatePass").value.trim().toLowerCase());
    if (h === hash) {
      localStorage.setItem("sg-gate", hash);
      el.hidden = true; document.body.classList.remove("is-locked");
    } else {
      $("#gateErr").hidden = false; $("#gatePass").value = "";
      el.classList.remove("is-shake"); void el.offsetWidth; el.classList.add("is-shake");
    }
  });
}

async function boot() {
  $("#year").textContent = new Date().getFullYear();
  try {
    const res = await fetch("data/catalogue.json", { cache: "no-cache" });
    loadCatalogue(await res.json());
  } catch (e) {
    console.error("Could not load data/catalogue.json", e);
    $("#grid").innerHTML = `<p class="muted">The catalogue could not be loaded. Serve the site over http (python3 -m http.server) rather than opening the file directly.</p>`;
    return;
  }
  applyCopy();
  gate();
  afterPayment();
  loadCart();
  initStage();
  initLookbook();
  initOg();
  renderGrid();
  renderCart();

  $$(".chip").forEach(b => b.addEventListener("click", () => setFilter(b.dataset.filter)));
  $$("[data-filter-link]").forEach(a => a.addEventListener("click", () => {
    setFilter(a.dataset.filterLink);
    if (a.dataset.scroll) $(a.dataset.scroll).scrollIntoView({ behavior: "smooth" });
  }));
  $("#stageAdd").addEventListener("click", () => { addToCart(stage.id, stage.colour, stage.size); openCart(); });

  document.addEventListener("click", e => {
    const t = e.target;
    if (t.closest("[data-sizeguide]")) {
      if (modal.hidden) openProduct(stage.id, true);
      else { const sg = $("#sizeGuide"); sg.hidden = !sg.hidden; }
      return;
    }
    const open = t.closest("[data-open]");
    if (open) { openProduct(open.dataset.open); return; }
    if (t.closest("[data-close]")) { closeProduct(); return; }
    if (t.closest("[data-close-cart]")) { closeCart(); return; }
    const st = t.closest("#stageGarments [data-stage]");
    if (st) { setStageProduct(st.dataset.stage); return; }
    const sc = t.closest("#stageColours [data-scolour]");
    if (sc) { stage.colour = sc.dataset.scolour; renderStage(); return; }
    const sv = t.closest("#stageViews [data-sview]");
    if (sv) { stage.view = sv.dataset.sview; renderStage(); return; }
    const pv = t.closest("#pmViewToggle [data-pmview]");
    if (pv) { pm.second = pv.dataset.pmview; renderPM(); return; }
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
