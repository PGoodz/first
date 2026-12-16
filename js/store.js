/* Straight Goodz storefront — stage, lookbook, catalogue, filters, cart, checkout.
   All content comes from data/catalogue.json (edit it on admin/ or by hand). Product photos are generated
   from the same file by tools/mockups.py into assets/mockups and listed in js/mockups.js (MOCKUPS); model
   photos come from tools/model_shots.py (assets/models, listed per product under "models"); sizes and
   measurements from tools/size_data.py (data/sizes.json). */

let CONFIG = {}, COLOURS = {}, CATS = {}, COLLECTIONS = {}, PRODUCTS = [], LOOKBOOK = [], COPY = {}, SIZES = null;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    fit: p.fit || "unisex",
    models: Array.isArray(p.models) ? p.models.filter(m => m && m.src) : [],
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
/* Model photos for a product in a colour (a photo with no colour shows for every colour). */
const models = (p, colour) => p.models.filter(m => !m.colour || m.colour === colour);
const modelAlt = (p, colour) => `${p.name} in ${COLOURS[colour].label}, worn`;
const FIT_LABEL = { women: "Women's", men: "Men's", unisex: "Unisex" };
/* Sizes a product is made in for a colour ("unavailable": {"white": ["XXL"]} in the catalogue). */
const offered = (p, colour) => p.sizes ? p.sizes.filter(z => !(((p.unavailable || {})[colour]) || []).includes(z)) : null;
const fixSize = (p, colour, size) => { const ok = offered(p, colour); if (!ok) return null; return ok.includes(size) ? size : ok[ok.length - 1] || null; };
/* Numbered pieces ("sleeveNumber" in the catalogue): the buyer is asked for a sleeve number, and each number is sold once. */
const numbered = p => !!(p && p.sleeveNumber);
const TAKEN = {};
/* This browser's hold token: a sleeve number held by your own checkout stays yours if you check out again. */
function holdToken() {
  let t = localStorage.getItem("sg-hold");
  if (!t) { t = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, ""); localStorage.setItem("sg-hold", t); }
  return t;
}
async function loadTaken(id) {
  if (!CONFIG.checkoutApi) return;
  try { const r = await fetch(CONFIG.checkoutApi.replace(/\/$/, "") + "/numbers?product=" + encodeURIComponent(id) + "&hold=" + encodeURIComponent(holdToken()), { cache: "no-store" }); if (r.ok) TAKEN[id] = (await r.json()).taken || []; } catch {}
}
function numberOptions(p, chosen, ignoreLine) {
  const cfg = p.sleeveNumber, taken = new Set(TAKEN[p.id] || []);
  const inCart = new Set(cart.filter(l => l !== ignoreLine && l.id === p.id && l.num != null).map(l => l.num));
  const out = [];
  for (let n = +cfg.min; n <= +cfg.max; n++) {
    const t = taken.has(n), c = inCart.has(n);
    out.push(`<option value="${n}" ${t || c ? "disabled" : ""} ${chosen === n ? "selected" : ""}>${n}${t ? " · taken" : c ? " · in your cart" : ""}</option>`);
  }
  return out.join("");
}
function numberHTML(p, st) {
  const cfg = p.sleeveNumber, total = +cfg.max - +cfg.min + 1, free = total - (TAKEN[p.id] || []).length;
  return `<span class="opt-label">Custom number on the sleeve?</span>
    <div class="num-ask"><button type="button" data-wantnum="0" class="${st.wantNum === false ? "is-on" : ""}">No thanks</button><button type="button" data-wantnum="1" class="${st.wantNum === true ? "is-on" : ""}">Yes, add a number</button></div>
    ${st.wantNum ? `<label class="num-pick"><span>Pick your number · ${cfg.min} to ${cfg.max}</span><select data-num><option value="">Choose a number</option>${numberOptions(p, st.num)}</select></label>
    <p class="num-note">Each number goes on one jacket only. ${free} of ${total} still free.</p>` : ""}`;
}

/* ---------- swipe galleries ----------
   One horizontal scroll-snap track per gallery: swipe, trackpad, arrows or dots move between the
   product views and the model photos. The same component runs the stage, the cards and the quick view. */
function modelSlide(m, size, alt, tag, attrs = "", el = "div") {
  return `<${el} class="sl-slide ms" ${attrs}><img class="ms-bg" src="${m.src}-${size}.jpg" alt="" aria-hidden="true" loading="lazy" decoding="async"><img class="ms-img" src="${m.src}-${size}.jpg" alt="${esc(alt)}" loading="lazy" decoding="async">${tag ? `<span class="face-tag">${tag}</span>` : ""}</${el}>`;
}
function slider(slides, cls = "", attrs = "") {
  const n = slides.length;
  return `<div class="sl ${cls} ${n > 1 ? "is-multi" : ""}" ${attrs}><div class="sl-track">${slides.join("")}</div>${slControls(n)}</div>`;
}
function slControls(n) {
  return `<button type="button" class="sl-arrow sl-prev" data-sl-step="-1" aria-label="Previous photo"></button><button type="button" class="sl-arrow sl-next" data-sl-step="1" aria-label="Next photo"></button>` +
    `<div class="sl-dots">${n > 1 ? Array.from({ length: n }, (_, i) => `<button type="button" data-sl-go="${i}" aria-label="Photo ${i + 1} of ${n}" class="${i ? "" : "is-on"}"></button>`).join("") : ""}</div>`;
}
const slTrack = sl => sl.querySelector(".sl-track");
const slCount = sl => slTrack(sl).children.length;
const slIndex = sl => { const t = slTrack(sl); return Math.round(t.scrollLeft / Math.max(1, t.clientWidth)); };
function slGo(sl, i, smooth = true) {
  const t = slTrack(sl); i = Math.max(0, Math.min(slCount(sl) - 1, i));
  t.scrollTo({ left: i * t.clientWidth, behavior: smooth && !REDUCED ? "smooth" : "auto" });
  if (!smooth || REDUCED) slSync(sl);
}
function slSync(sl) {
  const i = slIndex(sl), n = slCount(sl);
  $$(".sl-dots button", sl).forEach((b, k) => b.classList.toggle("is-on", k === i));
  sl.classList.toggle("is-first", i === 0); sl.classList.toggle("is-last", i >= n - 1);
  if (sl._i !== i) { sl._i = i; sl.dispatchEvent(new CustomEvent("slide", { detail: i })); }
}
function slRefresh(sl) {
  const n = slCount(sl);
  sl.classList.toggle("is-multi", n > 1);
  const dots = $(".sl-dots", sl);
  if (dots) dots.innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<button type="button" data-sl-go="${i}" aria-label="Photo ${i + 1} of ${n}"></button>`).join("") : "";
  sl._i = -1; slSync(sl);
}
document.addEventListener("scroll", e => {
  const t = e.target;
  if (t.classList && t.classList.contains("sl-track")) { cancelAnimationFrame(t._raf); t._raf = requestAnimationFrame(() => slSync(t.parentElement)); }
}, true);

/* ---------- sizes, conversions and filters ----------
   Sizes are converted between the women's and the men's/unisex body charts by measurement (bust or
   chest for tops, waist for bottoms), so a women's US 8 finds the right size in a unisex hoodie. */
const chartOf = p => (p.fit === "women" ? "women" : "men");
const mid = r => Array.isArray(r) ? (r[0] + r[1]) / 2 : r;
function convertSize(fromChart, letter, toChart, bottoms) {
  if (fromChart === toChart || !SIZES) return letter;
  const src = SIZES.charts[fromChart].sizes[letter]; if (!src) return null;
  const v = mid(bottoms ? src.waist : (src.bust || src.chest));
  let best = null, bestD = Infinity;
  for (const [l, s] of Object.entries(SIZES.charts[toChart].sizes)) {
    const r = bottoms ? s.waist : (s.bust || s.chest);
    const d = v < r[0] ? r[0] - v : v > r[1] ? v - r[1] : 0;
    if (d < bestD || (d === bestD && d > 0)) { best = l; bestD = d; }   // ties between two sizes go to the larger
  }
  return best;
}
/* The product's size that matches a filter pick ("women:M"), or null. */
function sizeFor(p, pick) {
  if (pick === "one") return p.sizes ? null : "One size";
  if (!p.sizes) return null;
  const [chart, letter] = pick.split(":");
  const l = convertSize(chart, letter, chartOf(p), p.cat === "bottoms");
  if (!l) return null;
  if (p.sizes.includes(l)) return l;
  // one step below the smallest size made: the smallest is the closest fit (a women's S in a unisex tee that starts at S)
  const i = SIZE_ORDER.indexOf(l), first = p.sizes[0];
  return i >= 0 && SIZE_ORDER.indexOf(first) === i + 1 ? first : null;
}
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"];
const blankInfo = p => (SIZES && SIZES.blanks[p.blank]) || {};
const PRICE = { u50: [0, 49.99, "Under $50"], m100: [50, 100, "$50 to $100"], o100: [100.01, 1e9, "Over $100"] };
const LENGTHS = { Cropped: "Under 21 in at size M", Hip: "21 to 28 in", Regular: "28 to 29.5 in", Long: "29.5 in and up", Shorts: "Bottoms" };
const CUTS = { Fitted: "Close to the body", Regular: "A little room", Relaxed: "Easy, boxy", Oversized: "Big and dropped" };

const F = { gender: "all", cat: "all", sizes: new Set(), system: "letter", length: new Set(), cut: new Set(), colours: new Set(), collections: new Set(), price: new Set(), styles: new Set(), sort: "featured" };
const activeCount = () => F.sizes.size + F.length.size + F.cut.size + F.colours.size + F.collections.size + F.price.size + F.styles.size;

function matches(p, ignore = "") {
  if (ignore !== "gender" && F.gender !== "all" && p.fit !== "unisex" && p.fit !== F.gender) return false;
  if (ignore !== "cat" && F.cat !== "all" && (F.cat === "og" ? p.collection !== "archive" : p.cat !== F.cat)) return false;
  if (F.sizes.size && ![...F.sizes].some(s => sizeFor(p, s))) return false;
  if (F.length.size && !F.length.has(blankInfo(p).length)) return false;
  if (F.cut.size && !F.cut.has(blankInfo(p).cut)) return false;
  if (F.colours.size && !p.colours.some(c => F.colours.has(c))) return false;
  if (F.collections.size && !F.collections.has(p.collection)) return false;
  if (F.styles.size && !(p.styles || []).some(x => F.styles.has(x))) return false;
  if (F.price.size && ![...F.price].some(k => p.price >= PRICE[k][0] && p.price <= PRICE[k][1])) return false;
  return true;
}
function filtered() {
  const list = PRODUCTS.filter(p => matches(p));
  if (F.sort === "low") list.sort((a, b) => a.price - b.price);
  if (F.sort === "high") list.sort((a, b) => b.price - a.price);
  return list;
}
const yourSize = p => { for (const s of F.sizes) { const l = sizeFor(p, s); if (l) return l; } return null; };
const cardColour = p => (F.colours.size && p.colours.find(c => F.colours.has(c))) || p.colours[0];

/* ---------- catalogue ----------
   One clean photo per card. Swipe (or hover, on a computer) moves to the model photo or the back;
   the colour dots switch the card's colour; "Quick add" puts a size straight in the cart. */
const cardState = {};   // product id -> colour shown on its card
/* The side a card leads with: the one carrying the main print (a big back print beats a small chest logo). */
function leadView(p) {
  const size = v => Math.max(0, ...((p.prints && p.prints[v]) || []).map(q => +q.w || 0));
  return hasBack(p) && size("back") > size("front") * 1.5 ? "back" : "front";
}
function cardSlides(p, colour) {
  const lead = leadView(p);
  const order = views(p.id).filter(v => v !== "side").sort((a, b) => (b === lead) - (a === lead));
  const out = order.map(v => ({ src: photo(p.id, colour, v, "s"), alt: photoAlt(p, colour, v), tag: VIEW_LABEL[v], start: 0 }));
  models(p, colour).forEach((m, k) => out.push({ src: `${m.src}-s.jpg`, alt: modelAlt(p, colour), tag: "On model", model: true, start: k + 1 }));
  return out;
}
function cardMedia(p, colour) {
  const slides = cardSlides(p, colour).map((sl, k) =>
    `<button type="button" class="sl-slide pslide ${sl.model ? "pslide--model" : ""}" data-open="${p.id}" data-colour="${colour}" data-start="${sl.start}" aria-label="${esc(p.name)}: ${esc(sl.tag)}"><img src="${sl.src}" alt="${esc(sl.alt)}" loading="lazy" decoding="async"></button>`);
  return slider(slides, "pcard-media");
}
function quickAdd(p, colour) {
  if (numbered(p)) return `<div class="qa"><button type="button" class="qa-one" data-open="${p.id}" data-colour="${colour}">Choose size + sleeve number</button></div>`;
  if (!p.sizes) return `<div class="qa"><button type="button" class="qa-one" data-qa="${p.id}" data-colour="${colour}" data-size="">Quick add · One size</button></div>`;
  const ys = yourSize(p);
  return `<div class="qa"><span class="qa-label">Quick add</span><div class="qa-sizes">${offered(p, colour).map(z => `<button type="button" class="${z === ys ? "is-yours" : ""}" data-qa="${p.id}" data-colour="${colour}" data-size="${z}" aria-label="Add ${esc(p.name)} in size ${z}">${z}</button>`).join("")}</div></div>`;
}
function cardHTML(p, i) {
  const colour = cardState[p.id] && p.colours.includes(cardState[p.id]) ? cardState[p.id] : cardColour(p);
  const badge = p.badge ? `<span class="badge ${p.badge === "OG" ? "badge--og" : p.badge === "Limited" ? "badge--ltd" : ""}">${esc(p.badge)}</span>` : "";
  const max = 6, extra = p.colours.length - max;
  const sw = p.colours.slice(0, max).map(k => `<button type="button" class="swatch dot--${k} ${k === colour ? "is-on" : ""}" style="background:${COLOURS[k].hex}" data-cardcolour="${k}" aria-label="${esc(COLOURS[k].label)}" title="${esc(COLOURS[k].label)}"></button>`).join("") + (extra > 0 ? `<span class="sw-more">+${extra}</span>` : "");
  const info = blankInfo(p); const ys = yourSize(p);
  const meta = [CATS[p.cat], FIT_LABEL[p.fit], info.cut && `${info.cut} fit`].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("");
  const worn = models(p, colour).length;
  return `<article class="card pcard" data-id="${p.id}" style="transition-delay:${(i % 4) * 60}ms">
    <div class="pcard-frame">
      ${cardMedia(p, colour)}
      ${badge}${worn ? `<span class="card-worn" aria-hidden="true">On model</span>` : ""}
      ${quickAdd(p, colour)}
      <button type="button" class="qa-plus" data-open="${p.id}" data-colour="${colour}" aria-label="Choose a size for ${esc(p.name)}">+</button>
    </div>
    <div class="pcard-info">
      <div class="pcard-top"><h3 class="pcard-title"><button type="button" data-open="${p.id}" data-colour="${colour}">${esc(p.name)}</button></h3><span class="price">${money(p.price)}</span></div>
      <p class="pcard-meta">${meta}</p>
      <div class="pcard-row"><span class="swatches">${sw}</span><span class="pcard-colour">${esc(COLOURS[colour].label)}</span>${ys ? `<span class="your-size">Your size · ${esc(ys)}</span>` : ""}</div>
    </div>
  </article>`;
}
/* On a computer, hovering a card shows its model photo (or the back), and leaving returns to the front. */
function wireCards(root) {
  if (!matchMedia("(hover: hover)").matches) return;
  $$(".pcard", root).forEach(c => {
    const sl = $(".pcard-media", c); if (!sl || slCount(sl) < 2) return;
    c.addEventListener("pointerenter", () => { const m = $$(".pslide", sl).findIndex(x => x.classList.contains("pslide--model")); slGo(sl, m > 0 ? m : 1); });
    c.addEventListener("pointerleave", () => slGo(sl, 0));
  });
}
function setCardColour(id, colour) {
  cardState[id] = colour;
  const p = byId(id), el = $(`.pcard[data-id="${id}"]`); if (!el) return;
  const fresh = document.createElement("div"); fresh.innerHTML = cardHTML(p, 0);
  const card = fresh.firstElementChild; card.classList.add("is-in"); card.style.transitionDelay = "0ms";
  el.replaceWith(card); wireCards(card.parentElement === null ? document : card.parentElement);
}

function renderGrid() {
  const grid = $("#grid");
  const list = filtered();
  grid.innerHTML = list.length ? list.map(cardHTML).join("")
    : `<div class="empty"><p>Nothing matches all of that.</p><button class="btn btn-ghost btn-sm" type="button" data-clear>Clear filters</button></div>`;
  wireCards(grid);
  const n = activeCount();
  $("#resultCount").textContent = `${list.length} ${list.length === 1 ? "piece" : "pieces"}${F.gender !== "all" ? ` · ${F.gender === "women" ? "Women" : "Men"} + unisex` : ""}`;
  $("#filterCount").textContent = n || "";
  $("#filterBtn").classList.toggle("has-count", n > 0);
  $("#clearFilters").hidden = n === 0 && F.cat === "all" && F.gender === "all";
  if (window.observeReveals) observeReveals(grid);
}

function renderChips() {
  const chips = [["all", "All"], ...Object.entries(CATS), ["og", "OG"]].filter(([k]) => k === "all" || PRODUCTS.some(p => (k === "og" ? p.collection === "archive" : p.cat === k)));
  $("#catChips").innerHTML = chips.map(([k, v]) => `<button class="chip ${F.cat === k ? "is-active" : ""}" role="tab" aria-selected="${F.cat === k}" data-filter="${k}">${esc(v)}</button>`).join("");
  $$("#fitSeg [data-fit]").forEach(b => { const on = b.dataset.fit === F.gender; b.classList.toggle("is-on", on); b.setAttribute("aria-selected", on); });
}

/* The filter panel: every group shows how many pieces each choice would leave. */
function renderPanel() {
  const box = $("#filterPanel"); if (!box) return;
  const count = (set, key) => { const keep = new Set(set); set.clear(); set.add(key); const n = PRODUCTS.filter(p => matches(p)).length; set.clear(); keep.forEach(k => set.add(k)); return n; };
  const chip = (group, key, label, sub = "", extra = "") => {
    const on = F[group].has(key); const n = count(F[group], key);
    return `<button type="button" class="fchip ${on ? "is-on" : ""} ${n || on ? "" : "is-none"}" data-f="${group}" data-k="${esc(key)}" aria-pressed="${on}" ${extra}>${label}${sub ? `<small>${sub}</small>` : ""}<i>${n}</i></button>`;
  };
  const charts = F.gender === "women" ? ["women"] : F.gender === "men" ? ["men"] : ["women", "men"];
  const sizeLabel = (chart, l, s) => F.system === "us" ? `US ${s.us}` : F.system === "it" ? `IT ${s.it}` : l;
  const sizeSub = (chart, l, s) => F.system === "letter" ? `US ${s.us} · IT ${s.it}` : l;
  const sizeRows = SIZES ? charts.map(c => `<div class="frow"><span class="frow-label">${esc(SIZES.charts[c].label)}</span><div class="fchips">${Object.entries(SIZES.charts[c].sizes).map(([l, s]) => chip("sizes", `${c}:${l}`, sizeLabel(c, l, s), sizeSub(c, l, s))).join("")}</div></div>`).join("") : "";
  const colourKeys = Object.keys(COLOURS).filter(k => PRODUCTS.some(p => p.colours.includes(k)));
  box.innerHTML = `
    <div class="fgroup fgroup--sizes">
      <div class="fgroup-head"><h4>Size</h4>
        <div class="fsys" role="tablist" aria-label="Size system">${[["letter", "Letter"], ["us", "US"], ["it", "Italian"]].map(([k, v]) => `<button type="button" role="tab" data-sys="${k}" class="${F.system === k ? "is-on" : ""}" aria-selected="${F.system === k}">${v}</button>`).join("")}</div>
      </div>
      ${sizeRows}
      <div class="frow"><span class="frow-label">Other</span><div class="fchips">${chip("sizes", "one", "One size", "Caps, beanies, stickers")}</div></div>
      <p class="fnote">Sizes convert between women's and unisex cuts by body measurement, so a women's pick finds the right unisex size. US women's are dress sizes; US men's are jacket sizes (chest in inches).</p>
    </div>
    <div class="fgroup"><h4>Length</h4><div class="fchips">${Object.entries(LENGTHS).map(([k, v]) => chip("length", k, k, v)).join("")}</div></div>
    <div class="fgroup"><h4>Width · cut</h4><div class="fchips">${Object.entries(CUTS).map(([k, v]) => chip("cut", k, k, v)).join("")}</div></div>
    <div class="fgroup"><h4>Colour</h4><div class="fchips">${colourKeys.map(k => chip("colours", k, `<span class="dot dot--${k}" style="background:${COLOURS[k].hex}"></span>${esc(COLOURS[k].label)}`)).join("")}</div></div>
    <div class="fgroup"><h4>Drop</h4><div class="fchips">${Object.entries(COLLECTIONS).map(([k, v]) => chip("collections", k, esc(v))).join("")}</div></div>
    ${STYLES().length ? `<div class="fgroup"><h4>Style</h4><div class="fchips">${STYLES().map(k => chip("styles", k, esc(titleCase(k)))).join("")}</div></div>` : ""}
    <div class="fgroup"><h4>Price</h4><div class="fchips">${Object.entries(PRICE).map(([k, v]) => chip("price", k, v[2])).join("")}</div></div>`;
}
/* Styles are free tags on products ("styles": ["rave", "street"]); the filter appears once any product has one. */
const STYLES = () => [...new Set(PRODUCTS.flatMap(p => p.styles || []))].sort();
const titleCase = s => String(s).replace(/\b\w/g, c => c.toUpperCase());
function refreshShop() { renderChips(); renderPanel(); renderGrid(); }
function setGender(g) {
  F.gender = g;
  if (g !== "all") [...F.sizes].forEach(s => { if (s !== "one" && !s.startsWith(g + ":")) F.sizes.delete(s); });   // drop picks from the hidden chart
  refreshShop();
}
function clearFilters() { ["sizes", "length", "cut", "colours", "collections", "price", "styles"].forEach(k => F[k].clear()); F.cat = "all"; F.gender = "all"; refreshShop(); }

/* ---------- option pickers (shared by stage + modal) ---------- */
function colourPicker(p, current, attr) {
  const how = COLOURS[current].finish === "blackout" && MOCKUPS[p.id] && MOCKUPS[p.id].blackout;
  return `<span class="opt-label">Colour · ${esc(COLOURS[current].label)}${how ? ` <span class="finish">${esc(how)}</span>` : ""}</span>` +
    p.colours.map(k => `<button type="button" class="sw ${k === current ? "is-on" : ""}" data-${attr}="${k}" aria-label="${esc(COLOURS[k].label)}" title="${esc(COLOURS[k].label)}"><span class="dot dot--${k}" style="background:${COLOURS[k].hex}"></span></button>`).join("");
}
function sizePicker(p, current, attr, colour) {
  if (!p.sizes) return `<span class="opt-label">One size <button type="button" class="link" data-sizeguide>Fit guide</button></span>`;
  const chart = SIZES && SIZES.charts[chartOf(p)];
  return `<span class="opt-label">Size · ${FIT_LABEL[p.fit]} <button type="button" class="link" data-sizeguide>Size guide</button></span>` +
    p.sizes.map(s => { const c = chart && chart.sizes[s]; const off = colour && !offered(p, colour).includes(s);
      return off ? `<button type="button" class="is-off" disabled aria-disabled="true" title="Not made in ${esc(COLOURS[colour].label)}">${s}</button>`
        : `<button type="button" class="${s === current ? "is-on" : ""}" data-${attr}="${s}" title="${c ? `US ${c.us} · IT ${c.it}` : ""}">${s}</button>`; }).join("");
}

/* ---------- size guide: the blank's real measurements, plus US and Italian sizes ---------- */
let UNIT = localStorage.getItem("sg-unit") === "cm" ? "cm" : "in";
const fmtLen = v => v == null ? "–" : Array.isArray(v) ? `${fmtLen(v[0])}–${fmtLen(v[1])}` : UNIT === "cm" ? String(Math.round(v * 2.54)) : String(Math.round(v * 4) / 4).replace(/\.0+$/, "");
function sizeGuideHTML(p) {
  const info = blankInfo(p); const g = info.garment || {}, body = info.body || {};
  const chart = SIZES ? SIZES.charts[chartOf(p)].sizes : {};
  const u = UNIT === "cm" ? "cm" : "in";
  const toggle = `<div class="sg-unit" role="tablist" aria-label="Units">${["in", "cm"].map(k => `<button type="button" data-unit="${k}" class="${UNIT === k ? "is-on" : ""}">${k}</button>`).join("")}</div>`;
  if (!p.sizes) {
    const head = g.head && g.head["One size"];
    return `<div class="sg-top"><p class="sg-title">One size</p>${toggle}</div><p class="muted">${head ? `Fits a head circumference of ${fmtLen(head)} ${u}, adjustable.` : "One size, no fitting needed."}</p>`;
  }
  const bodyKey = chartOf(p) === "women" ? "bust" : "chest";
  const cols = [];
  if (p.cat === "bottoms") { cols.push(["Waist", s => body.waist ? body.waist[s] : chart[s] && chart[s].waist]); cols.push(["Hips", s => body.hips ? body.hips[s] : chart[s] && chart[s].hips]); }
  else {
    cols.push([chartOf(p) === "women" ? "Bust" : "Chest", s => chart[s] && chart[s][bodyKey]]);
    if (g.width) cols.push(["Width", s => g.width[s]]);
    if (g.length) cols.push(["Length", s => g.length[s]]);
    if (g.sleeve) cols.push(["Sleeve", s => g.sleeve[s]]);
  }
  const rows = p.sizes.map(s => `<tr><td><b>${s}</b></td>${cols.map(([, f]) => `<td>${fmtLen(f(s))}</td>`).join("")}<td>${chart[s] ? chart[s].us : "–"}</td><td>${chart[s] ? chart[s].it : "–"}</td></tr>`).join("");
  const notes = [info.cut && `${info.cut} fit`, info.length && info.length !== "Shorts" && `${info.length} length`, info.name].filter(Boolean).join(" · ");
  return `<div class="sg-top"><p class="sg-title">${FIT_LABEL[p.fit]} sizing</p>${toggle}</div>
    <div class="sg-scroll"><table><thead><tr><th>Size</th>${cols.map(([h]) => `<th>${h}</th>`).join("")}<th>US</th><th>IT</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted">${esc(notes)}. ${p.cat === "bottoms" ? "Body measurements." : `${chartOf(p) === "women" ? "Bust" : "Chest"} is your body; width, length and sleeve are the garment laid flat.`} All in ${u === "in" ? "inches" : "centimetres"}.${p.fit === "unisex" ? " Unisex cut: women usually take one size down." : ""}</p>`;
}

/* ---------- drop stage ---------- */
let STAGE_IDS = [];
let stage = { id: null, colour: null, size: null, view: "front", slides: [] };

function initStage() {
  STAGE_IDS = PRODUCTS.filter(p => p.stage).map(p => p.id);
  if (!STAGE_IDS.length) STAGE_IDS = PRODUCTS.slice(0, 6).map(p => p.id);
  stage.id = STAGE_IDS[0];
  $("#stageGarments").innerHTML = STAGE_IDS.map(id => `<button type="button" role="tab" data-stage="${id}">${esc(byId(id).stage || byId(id).name)}</button>`).join("");
  $("#stageMain").addEventListener("slide", e => {
    const s = stage.slides[e.detail]; if (!s) return;
    stage.view = s.key;
    $$("#stageViews button").forEach((b, k) => b.classList.toggle("is-on", k === e.detail));
  });
  setStageProduct(stage.id);
}
function setStageProduct(id) {
  const p = byId(id);
  stage.id = id; stage.colour = p.colours[0]; stage.size = fixSize(p, stage.colour, p.sizes ? p.sizes[1] || p.sizes[0] : null); stage.view = "front";
  $$("#stageGarments [data-stage]").forEach(b => b.classList.toggle("is-on", b.dataset.stage === id));
  $("#stageCollection").textContent = `${CATS[p.cat]} · ${FIT_LABEL[p.fit]} · ${COLLECTIONS[p.collection]}`;
  $("#stageName").textContent = p.name;
  $("#stagePrice").textContent = money(p.price);
  $("#stageDesc").textContent = p.desc;
  $("#stagePlacement").textContent = p.placement;
  renderStageMedia(true);
  renderStage();
}
function renderStageMedia(swap) {
  const p = byId(stage.id), c = stage.colour;
  stage.slides = [
    ...views(p.id).map(v => ({ key: v, src: photo(p.id, c, v), thumb: photo(p.id, c, v, "s"), label: VIEW_LABEL[v], alt: photoAlt(p, c, v) })),
    ...models(p, c).map((m, i) => ({ key: "m" + i, model: m, thumb: `${m.src}-s.jpg`, label: "On model", alt: modelAlt(p, c) })),
  ];
  const sl = $("#stageMain"), track = slTrack(sl);
  track.innerHTML = stage.slides.map(s => s.model ? modelSlide(s.model, "m", s.alt, "") : `<div class="sl-slide"><img src="${s.src}" alt="${esc(s.alt)}" decoding="async"></div>`).join("");
  if (swap) { track.classList.remove("is-swapping"); void track.offsetWidth; track.classList.add("is-swapping"); }
  $("#stageViews").innerHTML = stage.slides.map((s, k) => `<button type="button" data-sgo="${k}" aria-label="${esc(s.label)}" class="${s.model ? "is-model" : ""}"><img src="${s.thumb}" alt=""><span>${esc(s.label)}</span></button>`).join("");
  const k = Math.max(0, stage.slides.findIndex(s => s.key === stage.view));
  slRefresh(sl); slGo(sl, k, false);
  $$("#stageViews button").forEach((b, j) => b.classList.toggle("is-on", j === k));
}
function renderStage() {
  const p = byId(stage.id);
  $("#stageColours").innerHTML = colourPicker(p, stage.colour, "scolour");
  $("#stageSizes").innerHTML = sizePicker(p, stage.size, "ssize", stage.colour);
}

/* ---------- hero: three campaign photos (catalogue copy.heroPhotos, or the first lookbook photos) ---------- */
function initHero() {
  const box = $("#heroShots"); if (!box) return;
  const fromCopy = Array.isArray(COPY.heroPhotos) && COPY.heroPhotos.length;
  const picks = (fromCopy ? COPY.heroPhotos.map(h => ({ ...h, look: LOOKBOOK.findIndex(t => t.photo === h.photo) }))
    : LOOKBOOK.map((t, i) => ({ photo: t.photo, id: t.id, title: t.title, look: i })).filter(h => h.photo)).slice(0, 3);
  box.innerHTML = picks.map((h, i) => {
    const p = byId(h.id); const title = h.title || (p && p.name) || "";
    const act = h.look >= 0 ? `data-look="${h.look}"` : p ? `data-open="${p.id}"` : "";
    return `<button type="button" class="hero-shot" ${act} aria-label="Shop the look: ${esc(title)}"><img src="${h.photo}-m.jpg" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"><span><small>Shop the look</small><b>${esc(title)}</b></span></button>`;
  }).join("");
}

/* ---------- shop by: photo tiles that open the shop already filtered (catalogue copy.shopBy overrides) ---------- */
const SHOP_BY_DEFAULT = [
  { label: "Women", fit: "women", img: "assets/models/aop-w-whiteblack-front-1-m.jpg" },
  { label: "Men", fit: "men", img: "assets/models/aop-m-redblack-front-1-m.jpg" },
  { label: "Hoodies", cat: "hoodies", img: "assets/models/painted-subs-1-m.jpg" },
  { label: "Tees", cat: "tees", img: "assets/models/rac-barrier-1-m.jpg" },
  { label: "Day series", style: "day series", img: "assets/models/trunks-pool-1-m.jpg" },
  { label: "Late Night series", colour: "blackout", img: "assets/mockups/lfdg-hoodie/blackout-back-m.jpg", product: true },
];
let TILES = [];
function applyTile(t) {
  ["sizes", "length", "cut", "colours", "collections", "price", "styles"].forEach(k => F[k] && F[k].clear());
  F.gender = t.fit || "all"; F.cat = t.cat || "all";
  if (t.colour) F.colours.add(t.colour);
  if (t.collection) F.collections.add(t.collection);
  if (t.style) F.styles.add(t.style);
}
function tileCount(t) {
  const keep = JSON.stringify({ ...F, sizes: [...F.sizes], length: [...F.length], cut: [...F.cut], colours: [...F.colours], collections: [...F.collections], price: [...F.price], styles: [...F.styles] });
  applyTile(t); const n = PRODUCTS.filter(p => matches(p)).length;
  const k = JSON.parse(keep); Object.keys(k).forEach(key => { F[key] = Array.isArray(k[key]) ? new Set(k[key]) : k[key]; });
  return n;
}
function initShopBy() {
  const row = $("#shopbyRow"); if (!row) return;
  TILES = (Array.isArray(COPY.shopBy) && COPY.shopBy.length ? COPY.shopBy : SHOP_BY_DEFAULT).map(t => ({ ...t, n: tileCount(t) })).filter(t => t.n);
  row.innerHTML = TILES.map((t, i) => `<button type="button" class="tile ${t.product ? "tile--product" : ""} rv" style="--i:${i}" data-tile="${i}"><img src="${t.img}" alt="" loading="lazy" decoding="async"><span><b>${esc(t.label)}</b><small>${t.n} ${t.n === 1 ? "piece" : "pieces"}</small></span></button>`).join("");
  if (window.observeReveals) observeReveals(row);
}

/* ---------- lookbook: the model photo, flip to see the piece (and back) ---------- */
function initLookbook() {
  const wrap = $("#lookbook"); if (!wrap) return;
  wrap.innerHTML = LOOKBOOK.map((t, i) => {
    const p = byId(t.id); const light = parseInt(t.bg.slice(1), 16) > 0x888888;
    const piece = cutout(t.id, t.colour, t.face) || photo(t.id, t.colour, t.face);
    const shop = [t.id, ...(t.also || [])].map(byId).filter(Boolean);
    const label = q => shop.length > 1 ? `Shop the ${esc((q.stage || CATS[q.cat]).toLowerCase())}` : "Shop this";
    const start = q => { const k = models(q, t.colour).findIndex(m => t.photo && m.src === t.photo); return k >= 0 ? k + 1 : 0; };
    return `<article class="look ${light ? "look--light" : ""} ${t.photo ? "look--photo" : ""} rv" style="--i:${i % 4};--look:${t.bg}">
      <div class="look-model"><img class="look-img" src="${piece}" alt="${esc(photoAlt(p, t.colour, t.face))}" loading="lazy" decoding="async"></div>
      ${t.photo ? `<div class="look-photo"><img src="${t.photo}-m.jpg" alt="${esc(modelAlt(p, t.colour))}" loading="lazy" decoding="async"></div>
        <button class="look-flip" type="button" data-flip aria-pressed="false"><span class="on-photo">See the piece</span><span class="on-piece">See it worn</span></button>` : ""}
      <div class="look-copy">
        <p class="eyebrow">${t.kicker} · Lookbook</p>
        <h3>${esc(t.title)}</h3>
        <p class="look-name">${shop.map(q => esc(q.name)).join(" + ")} · ${esc(COLOURS[t.colour].label)} · ${money(shop.reduce((s, q) => s + q.price, 0))}</p>
        <div class="look-actions"><button class="btn btn-primary btn-sm" type="button" data-look="${i}">Shop the look${shop.length > 1 ? ` · ${shop.length} pieces` : ""}</button>${shop.length === 1 ? `<button class="btn ${t.photo || !light ? "btn-ghost" : "btn-dark"} btn-sm" type="button" data-open="${p.id}" data-colour="${p.colours.includes(t.colour) ? t.colour : p.colours[0]}" data-start="${start(p)}">Details</button>` : ""}</div>
      </div>
    </article>`;
  }).join("");
  if (window.observeReveals) observeReveals(wrap);
}

/* ---------- shop the look: every piece of an outfit, sized and added in one go ---------- */
const lookModal = $("#lookModal");
const lk = { i: -1, items: [] };
function openLook(i) {
  const t = LOOKBOOK[i]; if (!t) return;
  lk.i = i;
  lk.items = [t.id, ...(t.also || [])].map(byId).filter(Boolean).map(p => { const colour = p.colours.includes(t.colour) ? t.colour : p.colours[0]; return { id: p.id, colour, size: yourSize(p) && offered(p, colour).includes(yourSize(p)) ? yourSize(p) : null, on: true, num: undefined }; });
  lk.items.filter(x => numbered(byId(x.id))).forEach(x => loadTaken(x.id).then(() => { if (!lookModal.hidden) renderLook(); }));
  const img = $("#lookImg"); const first = byId(t.id);
  img.src = t.photo ? `${t.photo}-m.jpg` : (cutout(t.id, t.colour, t.face) || photo(t.id, t.colour, t.face));
  img.alt = first ? modelAlt(first, t.colour) : "";
  $(".look-shot").classList.toggle("is-piece", !t.photo);
  $(".look-shot").style.setProperty("--look", t.bg || "#141416");
  $("#lookKicker").textContent = `Shop the look · ${t.kicker}`;
  $("#lookTitle").textContent = t.title;
  renderLook();
  lookModal.hidden = false; document.body.classList.add("is-locked");
  $("#lookAdd").focus({ preventScroll: true });
}
function closeLook() { lookModal.hidden = true; document.body.classList.remove("is-locked"); }
function renderLook() {
  $("#lookItems").innerHTML = lk.items.map((it, k) => {
    const p = byId(it.id); const chart = SIZES && SIZES.charts[chartOf(p)];
    const sizes = p.sizes ? offered(p, it.colour).map(z => { const c = chart && chart.sizes[z]; return `<button type="button" class="${z === it.size ? "is-on" : ""}" data-lsize="${k}" data-v="${z}" title="${c ? `US ${c.us} · IT ${c.it}` : ""}">${z}</button>`; }).join("") : `<span class="look-one">One size</span>`;
    const num = numbered(p) ? `<div class="opt opt--sm look-num"><span class="opt-label">Custom number on the sleeve?</span><select data-lnum="${k}" aria-label="Sleeve number for ${esc(p.name)}"><option value="" ${it.num === undefined ? "selected" : ""}>Choose: number or no number</option><option value="none" ${it.num === null ? "selected" : ""}>No number</option>${numberOptions(p, it.num)}</select></div>` : "";
    const cols = p.colours.map(c => `<button type="button" class="sw ${c === it.colour ? "is-on" : ""}" data-lcol="${k}" data-v="${c}" aria-label="${esc(COLOURS[c].label)}" title="${esc(COLOURS[c].label)}"><span class="dot dot--${c}" style="background:${COLOURS[c].hex}"></span></button>`).join("");
    return `<div class="look-item ${it.on ? "" : "is-off"}" data-k="${k}">
      <label class="look-check"><input type="checkbox" data-lon="${k}" ${it.on ? "checked" : ""}><span class="sr-only">Include ${esc(p.name)}</span></label>
      <button type="button" class="look-thumb" data-open="${p.id}" data-colour="${it.colour}" aria-label="Details of ${esc(p.name)}"><img src="${photo(p.id, it.colour, leadView(p), "s")}" alt=""></button>
      <div class="look-info">
        <div class="look-name"><b>${esc(p.name)}</b><span>${money(p.price)}</span></div>
        <div class="opt opt--sm"><span class="opt-label">Colour · ${esc(COLOURS[it.colour].label)}</span>${cols}</div>
        <div class="opt opt--sm look-sizes"><span class="opt-label">Size · ${FIT_LABEL[p.fit]} <button type="button" class="link" data-open="${p.id}" data-colour="${it.colour}" data-guide="1">Size guide</button></span>${sizes}</div>${num}
      </div>
    </div>`;
  }).join("");
  const on = lk.items.filter(x => x.on); const total = on.reduce((t, x) => t + Math.round(byId(x.id).price * 100), 0) / 100;
  $("#lookCount").textContent = `${on.length} of ${lk.items.length} ${lk.items.length === 1 ? "piece" : "pieces"}`;
  $("#lookTotal").textContent = money(total);
  const free = +CONFIG.freeShippingOver || 0, after = subtotal() + total;
  $("#lookShip").textContent = free ? (after >= free ? "With your cart, this ships free in Canada." : `${money(free - after)} more for free shipping in Canada.`) : "";
  $("#lookAdd").disabled = !on.length;
  $("#lookAdd").textContent = on.length > 1 ? `Add the look to cart · ${money(total)}` : on.length ? `Add to cart · ${money(total)}` : "Pick at least one piece";
}
function addLook() {
  const on = lk.items.filter(x => x.on);
  const noNum = on.find(x => numbered(byId(x.id)) && x.num === undefined);
  if (noNum) {
    const row = $(`.look-item[data-k="${lk.items.indexOf(noNum)}"]`);
    row.classList.remove("is-missing"); void row.offsetWidth; row.classList.add("is-missing");
    toast(`Would you like a number on the sleeve of the ${byId(noNum.id).name}?`); return;
  }
  const missing = on.find(x => byId(x.id).sizes && !x.size);
  if (missing) {
    const row = $(`.look-item[data-k="${lk.items.indexOf(missing)}"]`);
    row.classList.remove("is-missing"); void row.offsetWidth; row.classList.add("is-missing");
    toast(`Pick a size for the ${byId(missing.id).name}`); return;
  }
  on.forEach(x => addToCart(x.id, x.colour, x.size, 1, true, x.num ?? null));
  closeLook(); openCart();
  toast(on.length > 1 ? `Added the look · ${on.length} pieces` : `Added ${byId(on[0].id).name}`);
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
let pm = { id: null, colour: null, size: null, second: "back", wantNum: null, num: null };

function openProduct(id, opts = {}) {
  const p = byId(id);
  if (!p) return;
  pm.id = id; pm.colour = p.colours.includes(opts.colour) ? opts.colour : p.colours[0];
  pm.size = fixSize(p, pm.colour, opts.size || yourSize(p) || (p.sizes ? p.sizes[1] || p.sizes[0] : null));
  pm.wantNum = null; pm.num = null;
  if (numbered(p)) loadTaken(p.id).then(() => { if (pm.id === p.id && !modal.hidden) renderNumber(); });
  $("#pmCollection").textContent = `${CATS[p.cat]} · ${FIT_LABEL[p.fit]} · ${COLLECTIONS[p.collection]}`;
  $("#pmTitle").textContent = p.name;
  $("#pmPrice").textContent = money(p.price);
  $("#pmDesc").textContent = p.desc;
  $("#pmPlacement").textContent = p.placement;
  pm.second = "back";
  $("#pmPair").classList.toggle("is-single", !hasBack(p));
  $("#sizeGuide").hidden = !opts.guide;
  renderPM(true);
  modal.hidden = false;
  document.body.classList.add("is-locked");
  slGo($("#pmMedia"), opts.start || 0, false);
  $("#pmAdd").focus({ preventScroll: true });
  $(".modal-card", modal).scrollTop = 0;
  const hash = `#p=${id}`;
  if (location.hash !== hash) { if (location.hash.startsWith("#p=")) history.replaceState({ pm: id }, "", hash); else history.pushState({ pm: id }, "", hash); }
}
function renderPM(rebuild) {
  const p = byId(pm.id);
  const front = $("#pmFront"), second = $("#pmBack");
  front.src = photo(p.id, pm.colour, "front"); front.alt = photoAlt(p, pm.colour, "front");
  if (hasBack(p)) { second.src = photo(p.id, pm.colour, pm.second); second.alt = photoAlt(p, pm.colour, pm.second); }
  const vs = views(p.id).filter(v => v !== "front");
  $("#pmSecondTag").textContent = VIEW_LABEL[pm.second];
  $("#pmViewToggle").innerHTML = vs.length > 1 ? vs.map(v => `<button type="button" class="${v === pm.second ? "is-on" : ""}" data-pmview="${v}">${VIEW_LABEL[v]}</button>`).join("") : "";
  if (rebuild) {
    const sl = $("#pmMedia"), track = slTrack(sl), keep = slIndex(sl);
    $$(".ms", track).forEach(el => el.remove());
    track.insertAdjacentHTML("beforeend", models(p, pm.colour).map(m => modelSlide(m, "m", modelAlt(p, pm.colour), "On model")).join(""));
    slRefresh(sl); slGo(sl, Math.min(keep, slCount(sl) - 1), false);
  }
  $("#pmColours").innerHTML = colourPicker(p, pm.colour, "colour");
  $("#pmSizes").innerHTML = sizePicker(p, pm.size, "size", pm.colour);
  renderNumber();
  $("#sizeGuide").innerHTML = sizeGuideHTML(p);
  renderMore(p);
}
function renderNumber() {
  const p = byId(pm.id);
  let nb = $("#pmNumber");
  if (!nb) { nb = document.createElement("div"); nb.id = "pmNumber"; nb.className = "opt pm-number"; $("#pmSizes").after(nb); }
  nb.hidden = !numbered(p);
  nb.innerHTML = numbered(p) ? numberHTML(p, pm) : "";
}
function flagNumber(msg) {
  const nb = $("#pmNumber"); toast(msg);
  if (nb) { nb.classList.remove("is-missing"); void nb.offsetWidth; nb.classList.add("is-missing"); nb.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
}
function renderMore(p) {
  const box = $("#pmMore"); if (!box) return;
  const li = LOOKBOOK.findIndex(t => [t.id, ...(t.also || [])].includes(p.id) && (t.also || []).length);
  const mates = li >= 0 ? [LOOKBOOK[li].id, ...LOOKBOOK[li].also].filter(id => id !== p.id).map(byId).filter(Boolean) : [];
  const like = PRODUCTS.filter(q => q.id !== p.id && !mates.includes(q) && (q.cat === p.cat || q.collection === p.collection)).slice(0, 4);
  box.innerHTML = (mates.length ? `<div class="pm-with"><p class="recs-title">Wear it with</p>${mates.map(q => miniCard(q, false)).join("")}<button type="button" class="btn btn-ghost btn-sm btn-wide" data-look="${li}">Shop the whole look</button></div>` : "") +
    (like.length ? `<div class="pm-like"><p class="recs-title">You may also like</p><div class="pm-like-row">${like.map(q => `<button type="button" class="like" data-open="${q.id}" data-colour="${q.colours[0]}"><img src="${photo(q.id, q.colours[0], leadView(q), "s")}" alt="" loading="lazy"><span>${esc(q.name)}</span><b>${money(q.price)}</b></button>`).join("")}</div></div>` : "");
}
function closeProduct(fromHistory) {
  if (modal.hidden) return;
  modal.hidden = true; document.body.classList.remove("is-locked");
  if (!fromHistory && location.hash.startsWith("#p=")) {
    if (history.state && history.state.pm) history.back(); else history.replaceState(null, "", location.pathname + location.search);
  }
}
addEventListener("popstate", () => { const m = location.hash.match(/^#p=([\w-]+)/); if (m && byId(m[1])) openProduct(m[1]); else closeProduct(true); });

/* ---------- cart ---------- */
let cart = [];
function loadCart() { try { cart = JSON.parse(localStorage.getItem(CONFIG.cartKey) || "[]"); } catch { cart = []; } cart = cart.filter(l => byId(l.id) && COLOURS[l.colour]); }
function saveCart() { try { localStorage.setItem(CONFIG.cartKey, JSON.stringify(cart)); } catch {} }
const lineKey = l => `${l.id}|${l.colour}|${l.size || ""}|${l.num ?? ""}`;

function addToCart(id, colour, size, qty = 1, quiet = false, num = null) {
  num = num === null || num === undefined || num === "" ? null : +num;
  if (num !== null && cart.some(l => l.id === id && l.num === num)) { toast(`Number ${num} is already in your cart`); return; }
  const k = lineKey({ id, colour, size, num });
  const ex = cart.find(l => lineKey(l) === k);
  if (ex) ex.qty += qty; else cart.push(num !== null ? { id, colour, size, qty: 1, num } : { id, colour, size, qty });
  saveCart(); renderCart();
  const cc = $("#cartCount"); cc.classList.remove("is-pop"); void cc.offsetWidth; cc.classList.add("is-pop");
  if (!quiet) toast(`Added ${byId(id).name}${size ? ` · ${size}` : ""}${num !== null ? ` · #${num}` : ""}`, { label: "View cart", run: openCart });
}
function setQty(k, qty) {
  cart = cart.map(l => lineKey(l) === k ? { ...l, qty } : l).filter(l => l.qty > 0);
  saveCart(); renderCart();
}
function subtotal() { return cart.reduce((s, l) => s + Math.round(byId(l.id).price * 100) * l.qty, 0) / 100; }   // in cents, so 269.99 adds up exactly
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
        <div class="ci-thumb"><img src="${photo(p.id, l.colour, leadView(p), "s")}" alt="" loading="lazy"></div>
        <div>
          <p class="ci-name">${esc(p.name)}</p>
          <p class="ci-meta">${esc(COLOURS[l.colour].label)}${l.size ? " · " + l.size : ""}${l.num != null ? ` · Sleeve #${l.num}` : ""}</p>
          <div class="qty"><button data-dec aria-label="Decrease">−</button><span>${l.qty}</span><button data-inc aria-label="Increase">+</button></div>
        </div>
        <div class="ci-right"><strong>${money(p.price * l.qty)}</strong><button class="ci-remove" data-remove>Remove</button></div>
      </div>`;
    }).join("");
  }
  $("#cartSubtotal").textContent = money(subtotal());
  $("#checkoutBtn").disabled = cart.length === 0;
  $("#checkoutFallback").hidden = true;
  const free = +CONFIG.freeShippingOver || 0, flat = +CONFIG.shippingFlat || 0, sub = subtotal();
  const meter = $("#shipMeter");
  meter.hidden = !free || !cart.length;
  if (free) {
    const left = free - sub;
    $("#shipText").innerHTML = left > 0 ? `You're <b>${money(left)}</b> away from free shipping in Canada` : `<b>Free shipping</b> in Canada is on`;
    $("#shipBar").style.transform = `scaleX(${Math.min(1, sub / free).toFixed(3)})`;
    meter.classList.toggle("is-done", left <= 0);
  }
  $("#cartShip").textContent = !cart.length ? "–" : free && sub >= free ? "Free" : money(flat);
  renderRecs();
}

/* ---------- suggestions: what goes with the cart (pieces from the same looks first, then other kinds of piece) ---------- */
function recsFor(exclude, n) {
  const inCart = new Set(exclude);
  const cats = new Set([...inCart].map(id => byId(id) && byId(id).cat));
  const mates = new Set(LOOKBOOK.flatMap(t => { const ids = [t.id, ...(t.also || [])]; return ids.some(id => inCart.has(id)) ? ids : []; }));
  const gap = (+CONFIG.freeShippingOver || 0) - subtotal();
  const fit = p => gap <= 0 || !inCart.size ? 0 : p.price >= gap && p.price <= gap + 45 ? 45 : p.price > gap + 90 ? -40 : p.price < gap ? 10 : 0;   // close the free-shipping gap without overshooting
  const womenIn = [...inCart].some(id => byId(id) && byId(id).fit === "women");
  const who = p => p.fit === "unisex" || mates.has(p.id) ? 0 : p.fit === "women" && !womenIn && inCart.size ? -30 : 0;   // follow the shopper
  const score = p => (mates.has(p.id) ? 100 : 0) + (cats.has(p.cat) ? 0 : 25) + (p.models.length ? 10 : 0) + fit(p) + who(p) - PRODUCTS.indexOf(p) * 0.1;
  const ranked = PRODUCTS.filter(p => !inCart.has(p.id) && p.collection !== "archive" && (F.gender === "all" || p.fit === "unisex" || p.fit === F.gender)).sort((a, b) => score(b) - score(a));
  const out = [], seen = new Set();
  for (const p of ranked) { if (out.length >= n) break; if (seen.has(p.cat) && !mates.has(p.id)) continue; out.push(p); seen.add(p.cat); }   // one per kind of piece
  return out;
}
function miniCard(p, withSizes) {
  const colour = p.colours[0];
  const sizes = !withSizes ? "" : numbered(p) ? `<div class="mini-sizes"><button type="button" data-open="${p.id}" data-colour="${colour}">Choose</button></div>` : p.sizes ? `<div class="mini-sizes">${offered(p, colour).map(z => `<button type="button" data-qa="${p.id}" data-colour="${colour}" data-size="${z}" aria-label="Add ${esc(p.name)} in ${z}">${z}</button>`).join("")}</div>`
    : `<div class="mini-sizes"><button type="button" data-qa="${p.id}" data-colour="${colour}" data-size="">Add</button></div>`;
  return `<div class="mini">
    <button type="button" class="mini-img" data-open="${p.id}" data-colour="${colour}" aria-label="${esc(p.name)}"><img src="${photo(p.id, colour, leadView(p), "s")}" alt="" loading="lazy"></button>
    <div class="mini-info"><button type="button" class="mini-name" data-open="${p.id}" data-colour="${colour}">${esc(p.name)}</button><span class="mini-price">${money(p.price)}</span>${sizes}</div>
  </div>`;
}
function renderRecs() {
  const box = $("#cartRecs"); if (!box) return;
  const recs = recsFor(cart.map(l => l.id), 3);
  box.innerHTML = recs.length ? `<p class="recs-title">${cart.length ? "Complete your order" : "Start with these"}</p>${recs.map(p => miniCard(p, true)).join("")}` : "";
}

function orderText() {
  const lines = cart.map(l => {
    const p = byId(l.id);
    return `${l.qty} × ${p.name} — ${COLOURS[l.colour].label}${l.size ? ", " + l.size : ""}${l.num != null ? ", sleeve #" + l.num : ""} — ${money(p.price * l.qty)}`;
  });
  return `STRAIGHT GOODZ ORDER\n${lines.join("\n")}\nSubtotal: ${money(subtotal())}\n\nName:\nShipping address:\nEmail:`;
}

async function checkout() {
  if (!cart.length) return;
  if (CONFIG.checkoutApi) {
    const btn = $("#checkoutBtn"); btn.disabled = true; btn.textContent = "Opening secure checkout…";
    try {
      const r = await fetch(CONFIG.checkoutApi.replace(/\/$/, "") + "/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hold: holdToken(), items: cart.map(l => ({ id: l.id, colour: l.colour, size: l.size, qty: l.qty, ...(l.num != null ? { num: l.num } : {}) })) }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409) cart.filter(l => l.num != null).forEach(l => loadTaken(l.id));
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
function toast(msg, action) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" data-toast-act>${esc(action.label)}</button>` : ""}`;
  t._act = action && action.run; t.classList.toggle("has-act", !!action); t.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), action ? 3600 : 1800);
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
  set("#annShip", CONFIG.shippingNote); set("#annMade", CONFIG.productionNote); set("#annEx", CONFIG.exchangeNote);
  const ship = $("#helpShipping");
  if (ship) ship.innerHTML = [CONFIG.productionNote && `<p>${esc(CONFIG.productionNote)}.</p>`,
    CONFIG.shippingFlat != null && `<p>Shipping in Canada is a flat ${money(+CONFIG.shippingFlat)}${CONFIG.freeShippingOver ? `, free on orders over ${money(+CONFIG.freeShippingOver)}` : ""}. Your cart shows how close you are.</p>`,
    `<p>Orders ship across Canada and the US. You get an email when yours is on its way.</p>`].filter(Boolean).join("");
  const ret = $("#helpReturns");
  if (ret) ret.innerHTML = `<p>${esc(CONFIG.exchangeNote || "Exchanges within 30 days")}. </p><p>Message us on Instagram with your order number to start one.</p>`;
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
    const [res, sz] = await Promise.all([fetch("data/catalogue.json", { cache: "no-cache" }), fetch("data/sizes.json", { cache: "no-cache" }).catch(() => null)]);
    if (sz && sz.ok) SIZES = await sz.json().catch(() => null);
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
  initHero();
  initOg();
  refreshShop();
  initShopBy();
  renderCart();
  const deep = location.hash.match(/^#p=([\w-]+)/); if (deep && byId(deep[1])) openProduct(deep[1]);

  const shop = $("#shop");
  $$("[data-filter-link]").forEach(a => a.addEventListener("click", () => {
    F.cat = a.dataset.filterLink; refreshShop();
    if (a.dataset.scroll) $(a.dataset.scroll).scrollIntoView({ behavior: "smooth" });
  }));
  $$("[data-fit-link]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); setGender(a.dataset.fitLink); shop.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" }); }));
  $("#filterBtn").addEventListener("click", () => {
    const p = $("#filterPanel"), open = p.hidden;
    p.hidden = !open; $("#filterBtn").setAttribute("aria-expanded", open);
  });
  $("#sortSel").addEventListener("change", e => { F.sort = e.target.value; renderGrid(); });
  $("#stageAdd").addEventListener("click", () => {
    if (numbered(byId(stage.id))) { openProduct(stage.id, { colour: stage.colour, size: stage.size }); flagNumber("Would you like a custom number on the sleeve?"); return; }
    addToCart(stage.id, stage.colour, stage.size); openCart();
  });

  document.addEventListener("click", e => {
    const t = e.target;
    const step = t.closest("[data-sl-step]");
    if (step) { const sl = step.closest(".sl"); slGo(sl, slIndex(sl) + +step.dataset.slStep); return; }
    const go = t.closest("[data-sl-go]");
    if (go) { slGo(go.closest(".sl"), +go.dataset.slGo); return; }
    if (t.closest("[data-sizeguide]")) {
      if (modal.hidden) openProduct(stage.id, { colour: stage.colour, guide: true });
      else { const sg = $("#sizeGuide"); sg.hidden = !sg.hidden; if (!sg.hidden) sg.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      return;
    }
    const unit = t.closest("[data-unit]");
    if (unit) { UNIT = unit.dataset.unit; localStorage.setItem("sg-unit", UNIT); $("#sizeGuide").innerHTML = sizeGuideHTML(byId(pm.id)); return; }
    const flip = t.closest("[data-flip]");
    if (flip) { const look = flip.closest(".look"); const on = look.classList.toggle("is-piece"); flip.setAttribute("aria-pressed", on); return; }
    const open = t.closest("[data-open]");
    if (open) { if (!lookModal.hidden) closeLook(); openProduct(open.dataset.open, { colour: open.dataset.colour, start: +open.dataset.start || 0, guide: !!open.dataset.guide }); return; }
    if (t.closest("[data-close]")) { closeProduct(); return; }
    if (t.closest("[data-close-cart]")) { closeCart(); return; }
    if (t.closest("[data-clear]") || t.closest("#clearFilters")) { clearFilters(); return; }
    const lookBtn = t.closest("[data-look]");
    if (lookBtn) { closeProduct(); openLook(+lookBtn.dataset.look); return; }
    if (t.closest("[data-close-look]")) { closeLook(); return; }
    const ls = t.closest("[data-lsize]");
    if (ls) { const it = lk.items[+ls.dataset.lsize]; it.size = ls.dataset.v; it.on = true; renderLook(); return; }
    const lc = t.closest("[data-lcol]");
    if (lc) { const it = lk.items[+lc.dataset.lcol]; it.colour = lc.dataset.v; if (it.size) it.size = fixSize(byId(it.id), it.colour, it.size); renderLook(); return; }
    const qa = t.closest("[data-qa]");
    if (qa) { addToCart(qa.dataset.qa, qa.dataset.colour, qa.dataset.size || null); qa.classList.add("is-added"); setTimeout(() => qa.classList.remove("is-added"), 900); return; }
    const cc = t.closest("[data-cardcolour]");
    if (cc) { setCardColour(cc.closest(".pcard").dataset.id, cc.dataset.cardcolour); return; }
    const ta = t.closest("[data-toast-act]");
    if (ta) { const f = $("#toast")._act; $("#toast").classList.remove("is-on"); if (f) f(); return; }
    const sb = t.closest("[data-shop]");
    if (sb) { e.preventDefault(); const [k, v] = sb.dataset.shop.split(":"); applyTile({ [k]: v }); refreshShop(); shop.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" }); return; }
    const hl = t.closest("[data-help]");
    if (hl) { const d = document.getElementById(hl.dataset.help); if (d) d.open = true; return; }
    const tile = t.closest("[data-tile]");
    if (tile) { applyTile(TILES[+tile.dataset.tile]); refreshShop(); shop.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" }); return; }
    const chip = t.closest("#catChips [data-filter]");
    if (chip) { F.cat = chip.dataset.filter; refreshShop(); return; }
    const fit = t.closest("#fitSeg [data-fit]");
    if (fit) { setGender(fit.dataset.fit); return; }
    const sys = t.closest("[data-sys]");
    if (sys) { F.system = sys.dataset.sys; renderPanel(); return; }
    const fc = t.closest("[data-f]");
    if (fc && fc.closest("#filterPanel")) { const set = F[fc.dataset.f], k = fc.dataset.k; set.has(k) ? set.delete(k) : set.add(k); refreshShop(); return; }
    const st = t.closest("#stageGarments [data-stage]");
    if (st) { setStageProduct(st.dataset.stage); return; }
    const sc = t.closest("#stageColours [data-scolour]");
    if (sc) { stage.colour = sc.dataset.scolour; stage.size = fixSize(byId(stage.id), stage.colour, stage.size); renderStageMedia(false); renderStage(); return; }
    const sv = t.closest("#stageViews [data-sgo]");
    if (sv) { slGo($("#stageMain"), +sv.dataset.sgo); return; }
    const pv = t.closest("#pmViewToggle [data-pmview]");
    if (pv) { pm.second = pv.dataset.pmview; renderPM(false); return; }
    const ss = t.closest("#stageSizes [data-ssize]");
    if (ss) { stage.size = ss.dataset.ssize; renderStage(); return; }
    const colourBtn = t.closest("#pmColours [data-colour]");
    if (colourBtn) { pm.colour = colourBtn.dataset.colour; pm.size = fixSize(byId(pm.id), pm.colour, pm.size); renderPM(true); return; }
    const wn = t.closest("#pmNumber [data-wantnum]");
    if (wn) { pm.wantNum = wn.dataset.wantnum === "1"; if (!pm.wantNum) pm.num = null; renderNumber(); if (pm.wantNum) $("#pmNumber select")?.focus(); return; }
    const sizeBtn = t.closest("#pmSizes [data-size]");
    if (sizeBtn) { pm.size = sizeBtn.dataset.size; renderPM(false); return; }
    const ci = t.closest(".ci");
    if (ci) {
      const k = ci.dataset.key; const line = cart.find(l => lineKey(l) === k); if (!line) return;
      if (t.closest("[data-inc]")) { if (line.num != null) { toast(`Number ${line.num} goes on one jacket only`); return; } setQty(k, line.qty + 1); }
      else if (t.closest("[data-dec]")) setQty(k, line.qty - 1);
      else if (t.closest("[data-remove]")) setQty(k, 0);
    }
  });
  $("#lookAdd").addEventListener("click", addLook);
  lookModal.addEventListener("change", e => {
    const on = e.target.closest("[data-lon]"); if (on) { lk.items[+on.dataset.lon].on = on.checked; renderLook(); return; }
    const ln = e.target.closest("[data-lnum]"); if (ln) { lk.items[+ln.dataset.lnum].num = ln.value === "" ? undefined : ln.value === "none" ? null : +ln.value; }
  });
  $("#pmAdd").addEventListener("click", () => {
    const p = byId(pm.id);
    if (numbered(p)) {
      if (pm.wantNum === null) { flagNumber("Would you like a custom number on the sleeve?"); return; }
      if (pm.wantNum && pm.num === null) { flagNumber("Pick your sleeve number"); return; }
      if (pm.wantNum && (TAKEN[p.id] || []).includes(pm.num)) { flagNumber(`Number ${pm.num} is taken. Pick another.`); return; }
    }
    const before = cart.length;
    addToCart(pm.id, pm.colour, pm.size, 1, false, pm.wantNum ? pm.num : null);
    if (numbered(p) && cart.length === before && pm.wantNum) return;
    closeProduct(); openCart();
  });
  modal.addEventListener("change", e => { const sel = e.target.closest("#pmNumber [data-num]"); if (sel) { pm.num = sel.value === "" ? null : +sel.value; } });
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
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeProduct(); closeCart(); closeLook(); return; }
    const sl = e.target.closest && e.target.closest(".sl.is-multi");
    if (sl && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.target.closest("input, select, textarea")) { e.preventDefault(); slGo(sl, slIndex(sl) + (e.key === "ArrowRight" ? 1 : -1)); }
  });
  addEventListener("resize", () => $$(".sl.is-multi").forEach(sl => slGo(sl, sl._i > 0 ? sl._i : 0, false)), { passive: true });
}
boot();
