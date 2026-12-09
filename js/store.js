/* Straight Goodz storefront — catalogue, stage, lookbook, cart, checkout.
   Edit CONFIG and PRODUCTS. Garment drawing lives in garment.js, motion in motion.js. */

const CONFIG = {
  currency: "CAD",
  // Option A: one checkout URL for the whole store (a Square Online or Stripe checkout page).
  checkoutUrl: "",
  // Option B: per-product payment links on each product below (Square or Stripe payment links).
  // Option C (fallback): shoppers copy their order text and send it to you.
  orderContact: "",   // e.g. "orders@yourdomain.com" or "@straightgoodz on Instagram"
  cartKey: "sg-cart-v2",
};

/* Logo files. `light` goes on dark garments, `dark` on light garments, `mono` on coloured garments where red would vanish.
   `wide` logos get the wider chest box. */
const L = "assets/logos/";
const LOGOS = {
  raccoon:  { light: L + "raccoon-red.png",              dark: L + "raccoon-red.png",              mono: { light: L + "raccoon.png", dark: L + "raccoon-black.png" }, label: "Raccoon" },
  raccoonMono: { light: L + "raccoon.png",               dark: L + "raccoon-black.png",            label: "Raccoon, one colour" },
  lockup:   { light: L + "raccoon-lockup-red-white.png", dark: L + "raccoon-lockup-red-black.png", mono: { light: L + "raccoon-lockup-white.png", dark: L + "raccoon-lockup-black.png" }, label: "Raccoon lockup" },
  lockupMono: { light: L + "raccoon-lockup-white.png",   dark: L + "raccoon-lockup-black.png",     label: "Lockup, one colour" },
  stacked:  { light: L + "sg-stacked-white.png",         dark: L + "sg-stacked-black.png",         label: "Stacked wordmark", wide: true },
  sleeve:   { light: L + "sg-2024-white.png",            dark: L + "sg-2024-black.png",            label: "Sleeve wordmark" },
  box:      { light: L + "box-logo.png",                 dark: L + "box-logo.png",                 label: "Box logo" },
  eq:       { light: L + "sg-entertainment-white.png",   dark: L + "sg-entertainment-white.png",   label: "Entertainment EQ (2012)" },
  og17:     { light: L + "sg-2017-stacked-white.png",    dark: L + "sg-2017-stacked-black.png",    label: "Stacked (2017)" },
  tns:      { light: L + "tns-white.png",                dark: L + "tns-black.png",                label: "#TeamNoSleep", wide: true },
  tnsStack: { light: L + "tns-stack-white.png",          dark: L + "tns-stack-black.png",          label: "#TeamNoSleep, stacked", wide: true },
};

const COLOURS = {
  black:  { hex: "#141416", ink: "light", label: "Black" },
  white:  { hex: "#efefeb", ink: "dark",  label: "Off white" },
  grey:   { hex: "#8d8d8a", ink: "light", label: "Heather grey" },
  forest: { hex: "#1f3a2a", ink: "light", label: "Forest" },
  sand:   { hex: "#d9c9a6", ink: "dark",  label: "Sand" },
  red:    { hex: "#b3261a", ink: "light", label: "Raccoon red", mono: true },
  navy:   { hex: "#1b2238", ink: "light", label: "Midnight" },
};

const APPAREL = ["S", "M", "L", "XL", "XXL"];
const CATS = { hoodies: "Hoodies", sweaters: "Sweaters", jackets: "Jackets", tees: "Tees", accessories: "Accessories" };
const COLLECTIONS = { raccoon: "Raccoon drop", archive: "OG archive" };

/* Print shorthand: [place, logo, options]. Places per garment are defined in garment.js. */
const P = (place, logo, o = {}) => Object.assign({ place, logo }, o);

const PRODUCTS = [
  // ——— Hoodies ———
  { id: "bigback-hoodie", name: "Big Back Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie", price: 95, colours: ["black", "grey", "forest"], sizes: APPAREL, badge: "New",
    prints: { front: [P("leftChest", "raccoon")], back: [P("back", "lockup")] },
    placement: "Left chest raccoon · 14 in lockup across the back",
    desc: "400 gsm brushed fleece, drop shoulder, double-lined hood, flat drawcords. The raccoon sits small on the chest and the full lockup takes the whole back." },
  { id: "lockup-hoodie", name: "Lockup Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie", price: 90, colours: ["black", "white", "red"], sizes: APPAREL, badge: "New", stage: "Hoodie",
    prints: { front: [P("chest", "lockup")], back: [P("backNeck", "raccoonMono")] },
    placement: "Chest lockup · raccoon at the back neck",
    desc: "The flyer logo, front and centre on 400 gsm fleece. Kangaroo pocket, ribbed cuffs and hem." },
  { id: "tns-hoodie", name: "Team No Sleep Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie", price: 95, colours: ["black", "grey", "navy"], sizes: APPAREL, badge: "New", stage: "No Sleep",
    prints: { front: [P("leftChest", "raccoon"), P("sleeve", "tns")], back: [P("back", "lockup")] },
    placement: "Left chest raccoon · #TEAMNOSLEEP down the sleeve · lockup across the back",
    desc: "The late-night hoodie. #TEAMNOSLEEP runs down the left sleeve, raccoon on the chest, full lockup across the back. 400 gsm fleece." },
  { id: "box-hoodie", name: "Box Logo Hoodie", cat: "hoodies", collection: "raccoon", type: "hoodie", price: 90, colours: ["black", "grey", "sand", "navy"], sizes: APPAREL,
    prints: { front: [P("chest", "box", { scale: 0.62 })], back: [P("backNeck", "raccoonMono")] },
    placement: "Red box logo, centre chest · raccoon at the back neck",
    desc: "A small red box with the stacked wordmark, centre chest. Clean, quiet, instantly Goodz." },
  { id: "zip-hoodie", name: "Full Zip Hoodie", cat: "hoodies", collection: "raccoon", type: "zip", price: 110, colours: ["black", "grey", "forest"], sizes: APPAREL, badge: "New", stage: "Zip",
    prints: { front: [P("leftChest", "raccoon"), P("sleeve", "sleeve")], back: [P("back", "lockup")] },
    placement: "Left chest raccoon · wordmark down the sleeve · lockup on the back",
    desc: "Heavyweight zip hoodie with metal zip and split pocket. Raccoon on the chest, wordmark down the left sleeve, lockup on the back." },

  // ——— Sweaters ———
  { id: "stacked-crew", name: "Stacked Crewneck", cat: "sweaters", collection: "raccoon", type: "crew", price: 75, colours: ["black", "grey", "forest", "sand"], sizes: APPAREL, stage: "Crew",
    prints: { front: [P("chest", "stacked", { wide: true }), P("sleeve", "sleeve")], back: [P("backNeck", "raccoonMono")] },
    placement: "Stacked wordmark across the chest · wordmark on the sleeve",
    desc: "Midweight fleece crewneck with wide ribbing. STRAIGHT over GOODZ across the chest, the one-line wordmark down the sleeve." },
  { id: "knit-sweater", name: "Raccoon Knit", cat: "sweaters", collection: "raccoon", type: "sweater", price: 120, colours: ["black", "sand", "forest", "navy"], sizes: APPAREL, badge: "New",
    prints: { front: [P("chest", "raccoon", { scale: 0.8 })], back: [P("backNeck", "raccoonMono")] },
    placement: "Raccoon knitted into the chest",
    desc: "Chunky rib knit with the raccoon worked into the chest. Thick collar, deep cuffs. The winter one." },
  { id: "tonal-crew", name: "Tonal Crewneck", cat: "sweaters", collection: "raccoon", type: "crew", price: 80, colours: ["black", "navy"], sizes: APPAREL,
    prints: { front: [P("chest", "lockupMono", { opacity: 0.35 })], back: [P("backNeck", "raccoonMono", { opacity: 0.5 })] },
    placement: "Black-on-black lockup, high-density print",
    desc: "The lockup printed tone on tone, raised high-density ink you feel before you see. Black on black." },

  // ——— Jackets ———
  { id: "coach-jacket", name: "Coach Jacket", cat: "jackets", collection: "raccoon", type: "coach", price: 140, colours: ["black", "forest", "navy"], sizes: APPAREL, badge: "New", stage: "Coach",
    prints: { front: [P("leftChest", "lockupMono"), P("sleeve", "sleeve")], back: [P("back", "raccoon")] },
    placement: "Left chest lockup · raccoon 13 in on the back · sleeve wordmark",
    desc: "Water-resistant nylon coach jacket with snap front, pointed collar and mesh lining. One-colour lockup on the chest, the big red raccoon on the back." },
  { id: "varsity-jacket", name: "Varsity Jacket", cat: "jackets", collection: "raccoon", type: "varsity", price: 220, colours: ["black", "red"], sizes: APPAREL, badge: "Limited", stage: "Varsity",
    prints: { front: [P("leftChest", "raccoon")], back: [P("back", "lockup")] },
    placement: "Chenille raccoon patch · embroidered lockup on the back",
    desc: "Melton wool body, leather-look sleeves, striped rib collar, cuffs and hem. Chenille raccoon patch on the chest, lockup embroidered across the back. Numbered run of 50." },
  { id: "bomber-jacket", name: "Bomber", cat: "jackets", collection: "raccoon", type: "bomber", price: 180, colours: ["black", "forest"], sizes: APPAREL,
    prints: { front: [P("leftChest", "raccoon"), P("sleeve", "sleeve")], back: [P("back", "lockupMono")] },
    placement: "Left chest raccoon · one-colour lockup on the back · sleeve wordmark",
    desc: "Padded nylon bomber with rib collar, sleeve pocket and two-way zip. Built for the walk home from the show." },

  // ——— Tees ———
  { id: "rac-tee", name: "Raccoon Tee", cat: "tees", collection: "raccoon", type: "tee", price: 40, colours: ["black", "white", "grey"], sizes: APPAREL, badge: "New", stage: "Tee",
    prints: { front: [P("chest", "raccoon")], back: [P("backNeck", "raccoonMono")] },
    placement: "Raccoon 10 in on the chest · small at the back neck",
    desc: "Heavyweight 220 gsm cotton, boxy cut. The red raccoon, big on the chest." },
  { id: "tns-tee", name: "Team No Sleep Tee", cat: "tees", collection: "raccoon", type: "tee", price: 42, colours: ["black", "white", "red"], sizes: APPAREL, badge: "New",
    prints: { front: [P("chest", "tnsStack", { wide: true })], back: [P("backNeck", "raccoonMono")] },
    placement: "#TEAMNOSLEEP stacked across the chest · raccoon at the back neck",
    desc: "For the ones still up at 4am. #TEAMNOSLEEP stacked big across the chest on heavyweight 220 gsm cotton. Raccoon at the back neck." },
  { id: "lockup-tee", name: "Lockup Tee", cat: "tees", collection: "raccoon", type: "tee", price: 42, colours: ["black", "white", "forest"], sizes: APPAREL,
    prints: { front: [P("chest", "lockup")], back: [P("backNeck", "raccoonMono")] },
    placement: "Flyer lockup on the chest",
    desc: "The raccoon locked over the stacked wordmark, exactly as it appears on the flyer." },
  { id: "bigback-tee", name: "Big Back Tee", cat: "tees", collection: "raccoon", type: "tee", price: 44, colours: ["black", "white", "sand"], sizes: APPAREL,
    prints: { front: [P("leftChest", "raccoon")], back: [P("back", "lockup")] },
    placement: "Left chest raccoon · 14 in lockup on the back",
    desc: "Small on the front, huge on the back. The one people read from across the room." },
  { id: "stacked-tee", name: "Stacked Tee", cat: "tees", collection: "raccoon", type: "tee", price: 38, colours: ["black", "white", "red"], sizes: APPAREL,
    prints: { front: [P("chest", "stacked", { wide: true })], back: [P("backNeck", "raccoonMono")] },
    placement: "Stacked wordmark across the chest",
    desc: "STRAIGHT over GOODZ, the current wordmark on its own. 220 gsm cotton." },
  { id: "longsleeve", name: "Longsleeve", cat: "tees", collection: "raccoon", type: "longsleeve", price: 55, colours: ["black", "white"], sizes: APPAREL,
    prints: { front: [P("leftChest", "raccoon"), P("sleeve", "sleeve")], back: [P("back", "lockup")] },
    placement: "Left chest raccoon · wordmark down the sleeve · lockup on the back",
    desc: "Heavyweight longsleeve with the wordmark printed down the left arm." },

  // ——— OG archive ———
  { id: "og-eq-tee", name: "OG Entertainment Tee", cat: "tees", collection: "archive", type: "tee", price: 38, colours: ["black"], sizes: APPAREL, badge: "OG",
    prints: { front: [P("chest", "eq")], back: [P("backNeck", "raccoonMono")] },
    placement: "Original EQ logo on the chest",
    desc: "The original 2012 Straight Goodz Entertainment mark with the equalizer bars. Black only. Printed big." },
  { id: "og-eq-hoodie", name: "OG Entertainment Hoodie", cat: "hoodies", collection: "archive", type: "hoodie", price: 90, colours: ["black"], sizes: APPAREL, badge: "OG",
    prints: { front: [P("chest", "eq")], back: [P("backNeck", "stacked")] },
    placement: "EQ logo on the chest · stacked wordmark at the back neck",
    desc: "The EQ logo on 400 gsm fleece. Stacked wordmark at the back neck so you know it's current stock." },
  { id: "og-17-tee", name: "'17 Stacked Tee", cat: "tees", collection: "archive", type: "tee", price: 38, colours: ["white", "black", "sand"], sizes: APPAREL, badge: "OG",
    prints: { front: [P("chest", "og17")], back: [] },
    placement: "2017 stacked wordmark on the chest",
    desc: "The 2017 stacked wordmark from the Instagram days. Clean and simple." },

  // ——— Accessories ———
  { id: "dad-cap", name: "Raccoon Dad Cap", cat: "accessories", collection: "raccoon", type: "cap", price: 35, colours: ["black", "sand", "forest"], sizes: null,
    prints: { front: [P("chest", "raccoon")], back: [] },
    placement: "Embroidered raccoon, front panel",
    desc: "Unstructured six-panel cap with brass buckle. Raccoon embroidered up front. One size." },
  { id: "beanie", name: "Rib Beanie", cat: "accessories", collection: "raccoon", type: "beanie", price: 30, colours: ["black", "red", "sand"], sizes: null, badge: "New",
    prints: { front: [P("chest", "stacked", { wide: true })], back: [] },
    placement: "Woven label on the cuff",
    desc: "Chunky rib knit beanie with the stacked wordmark on a woven cuff label." },
  { id: "tote", name: "Lockup Tote", cat: "accessories", collection: "raccoon", type: "tote", price: 25, colours: ["black", "sand"], sizes: null,
    prints: { front: [P("chest", "lockup")], back: [] },
    placement: "Lockup, one side",
    desc: "12 oz canvas tote with long handles. Fits records." },
  { id: "sticker-pack", name: "Raccoon Sticker 3-pack", cat: "accessories", collection: "raccoon", type: "sticker", price: 8, colours: ["black", "white"], sizes: null,
    prints: { front: [P("chest", "raccoon")], back: [] },
    placement: "Die-cut vinyl",
    desc: "Weatherproof vinyl. Three per pack for laptops, cases and poles." },
  { id: "og-17-sticker", name: "'17 Stacked Sticker", cat: "accessories", collection: "archive", type: "sticker", price: 5, colours: ["white", "black"], sizes: null, badge: "OG",
    prints: { front: [P("chest", "og17")], back: [] },
    placement: "Die-cut vinyl",
    desc: "3-inch die-cut vinyl sticker." },
];

/* Lookbook tiles: product id, colour, which face to show, tile background. */
const LOOKBOOK = [
  { id: "bigback-hoodie", colour: "black", face: "back", bg: "#d9321f", kicker: "01", title: "Big back energy" },
  { id: "varsity-jacket", colour: "black", face: "front", bg: "#efe9dc", kicker: "02", title: "Numbered run of 50" },
  { id: "coach-jacket", colour: "forest", face: "back", bg: "#0f0f11", kicker: "03", title: "Built for the walk home" },
];

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const money = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: CONFIG.currency }).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const byId = id => PRODUCTS.find(p => p.id === id);

function logoSrc(key, col) {
  const lg = LOGOS[key]; if (!lg) return "";
  if (col.mono && lg.mono) return lg.mono[col.ink];
  return lg[col.ink];
}
/* Options for a garment instance from a product + colour key. */
function garmentOpts(p, colourKey) {
  const col = COLOURS[colourKey] || COLOURS.black;
  const resolve = list => (list || []).map(pr => Object.assign({}, pr, { src: logoSrc(pr.logo, col), wide: pr.wide || !!LOGOS[pr.logo].wide }));
  return { type: p.type, colour: col.hex, prints: { front: resolve(p.prints.front), back: resolve(p.prints.back) }, label: `${p.name} in ${col.label}` };
}
const hasBack = p => !!(p.prints.back && p.prints.back.length);

/* ---------- catalogue ---------- */
let activeFilter = "all";
const cardGarments = new Map();

function renderGrid() {
  const grid = $("#grid");
  for (const g of cardGarments.values()) g.destroy();
  cardGarments.clear();
  const list = PRODUCTS.filter(p => activeFilter === "all" || (activeFilter === "og" ? p.collection === "archive" : p.cat === activeFilter));
  grid.innerHTML = list.map((p, i) => {
    const badge = p.badge ? `<span class="badge ${p.badge === "OG" ? "badge--og" : p.badge === "Limited" ? "badge--ltd" : ""}">${esc(p.badge)}</span>` : "";
    const sw = p.colours.map(k => `<span class="swatch" style="background:${COLOURS[k].hex}" title="${esc(COLOURS[k].label)}"></span>`).join("");
    return `<article class="card" data-id="${p.id}" style="transition-delay:${(i % 4) * 70}ms">
      <button class="card-media ${hasBack(p) ? "card-media--pair" : "card-media--single"}" data-open="${p.id}" aria-label="Quick view ${esc(p.name)}">
        <span class="card-face"><span class="g3d g3d--ghost" data-garment="${p.id}" data-face="front"></span><span class="face-tag">Front</span></span>
        ${hasBack(p) ? `<span class="card-face"><span class="g3d g3d--ghost" data-garment="${p.id}" data-face="back"></span><span class="face-tag">Back</span></span>` : ""}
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
  $$("[data-garment]", grid).forEach(el => {
    const p = byId(el.dataset.garment), face = el.dataset.face;
    const g = new Garment(el, Object.assign(garmentOpts(p, p.colours[0]), { mode: "tilt", ghost: true, hoverFlip: false, label: `${p.name}, ${face}` }));
    if (face === "back") g.showBack();
    cardGarments.set(`${p.id}:${face}`, g);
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
    p.colours.map(k => `<button type="button" class="sw ${k === current ? "is-on" : ""}" data-${attr}="${k}" aria-label="${esc(COLOURS[k].label)}" title="${esc(COLOURS[k].label)}"><span class="dot" style="background:${COLOURS[k].hex}"></span></button>`).join("");
}
function sizePicker(p, current, attr) {
  return p.sizes
    ? `<span class="opt-label">Size <button type="button" class="link" data-sizeguide>Size guide</button></span>` + p.sizes.map(s => `<button type="button" class="${s === current ? "is-on" : ""}" data-${attr}="${s}">${s}</button>`).join("")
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
  $("#stageCollection").textContent = `${CATS[p.cat]} · ${COLLECTIONS[p.collection]}`;
  $("#stageName").textContent = p.name;
  $("#stagePrice").textContent = money(p.price);
  $("#stageDesc").textContent = p.desc;
  $("#stagePlacement").textContent = p.placement;
  stage.garment.showFront();
  renderStage();
}
function renderStage() {
  const p = byId(stage.id);
  stage.garment.set(garmentOpts(p, stage.colour));
  $("#stageColours").innerHTML = colourPicker(p, stage.colour, "scolour");
  $("#stageSizes").innerHTML = sizePicker(p, stage.size, "ssize");
}

/* ---------- lookbook ---------- */
function initLookbook() {
  const wrap = $("#lookbook"); if (!wrap) return;
  wrap.innerHTML = LOOKBOOK.map((t, i) => {
    const p = byId(t.id); const light = parseInt(t.bg.slice(1), 16) > 0x888888;
    return `<article class="look ${light ? "look--light" : ""} rv" style="--i:${i};--look:${t.bg}">
      <div class="look-model"><div class="g3d" data-look="${i}" data-hint="Drag"></div></div>
      <div class="look-copy">
        <p class="eyebrow">${t.kicker} · Lookbook</p>
        <h3>${esc(t.title)}</h3>
        <p class="look-name">${esc(p.name)} · ${esc(COLOURS[t.colour].label)} · ${money(p.price)}</p>
        <button class="btn ${light ? "btn-dark" : "btn-ghost"} btn-sm" type="button" data-open="${p.id}">Shop this</button>
      </div>
    </article>`;
  }).join("");
  $$("[data-look]", wrap).forEach(el => {
    const t = LOOKBOOK[+el.dataset.look]; const p = byId(t.id);
    const g = new Garment(el, Object.assign(garmentOpts(p, t.colour), { mode: "drag", ghost: true, idle: true }));
    if (t.face === "back") g.showBack();
  });
  if (window.observeReveals) observeReveals(wrap);
}

/* ---------- OG section ---------- */
function initOg() {
  const el = $("#ogModel"); if (!el) return;
  const p = byId("og-eq-hoodie") || byId("og-eq-tee"); if (!p) return;
  el.addEventListener("click", e => { if (!el.dataset.dragged) openProduct(p.id); });
  new Garment(el, Object.assign(garmentOpts(p, p.colours[0]), { mode: "drag", ghost: true, idle: true }));
}

/* ---------- quick view ---------- */
const modal = $("#productModal");
let pm = { id: null, colour: null, size: null, front: null, back: null };

function openProduct(id, showGuide = false) {
  const p = byId(id);
  if (!p) return;
  pm.id = id; pm.colour = p.colours[0]; pm.size = p.sizes ? p.sizes[1] || p.sizes[0] : null;
  $("#pmCollection").textContent = `${CATS[p.cat]} · ${COLLECTIONS[p.collection]}`;
  $("#pmTitle").textContent = p.name;
  $("#pmPrice").textContent = money(p.price);
  $("#pmDesc").textContent = p.desc;
  $("#pmPlacement").textContent = p.placement;
  const single = !hasBack(p);
  $("#pmMedia").classList.toggle("is-single", single);
  $("#sizeGuide").hidden = !showGuide;
  const mk = sel => new Garment($(sel), Object.assign(garmentOpts(p, pm.colour), { mode: "drag", ghost: true }));
  if (!pm.front) pm.front = mk("#pmFront");
  if (!pm.back) pm.back = mk("#pmBack");
  pm.front.showFront(); pm.back.showBack();
  renderPM();
  modal.hidden = false;
  document.body.classList.add("is-locked");
  Garment.wake();
  $("#pmAdd").focus();
}
function renderPM() {
  const p = byId(pm.id);
  const o = garmentOpts(p, pm.colour); pm.front.set(o); pm.back.set(o);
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
  initLookbook();
  initOg();
  renderGrid();
  renderCart();

  $$(".chip").forEach(b => b.addEventListener("click", () => setFilter(b.dataset.filter)));
  $$("[data-filter-link]").forEach(a => a.addEventListener("click", () => {
    setFilter(a.dataset.filterLink);
    if (a.dataset.scroll) $(a.dataset.scroll).scrollIntoView({ behavior: "smooth" });
  }));
  $("#stageFlip").addEventListener("click", () => stage.garment.flip());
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
