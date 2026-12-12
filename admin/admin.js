/* Straight Goodz admin — edits data/catalogue.json in the browser and commits it (plus any new logo files)
   to GitHub. The repository's workflow then regenerates the product photos and redeploys the site.
   Nothing here needs a server: it runs from the deployed site (…/admin/) or a local preview. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS = "sg-admin-gh";
const BLANK_VIEWS_LABEL = { front: "Front", back: "Back", side: "Sleeve" };
const SLOTS = [
  ["light", "On dark garments", "dark"],
  ["dark", "On light garments", "light"],
  ["monoLight", "One colour · dark garments", "dark"],
  ["monoDark", "One colour · light garments", "light"],
];

let cat = null;          // the catalogue being edited
let blanks = null;       // data/blanks.json: geometry + unprinted photos per blank
let pending = {};        // new logo files: filename -> { b64, url }
let dirty = false;
let sel = -1;            // selected product index
let pe = { view: "front", colour: null, print: -1 };
let source = "";
const logoCache = {};    // url -> { w, h, src } (cropped to the art's bounding box, like the generator does)

/* ---------- small helpers ---------- */
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("is-on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("is-on"), 2200); }
function setStatus(el, msg, cls = "") { const e = typeof el === "string" ? $(el) : el; e.textContent = msg; e.className = "status " + cls; }
function markDirty() { dirty = true; setStatus("#status", "Unsaved changes", "warn"); $("#saveTop").disabled = false; $("#saveMain").disabled = false; renderChecks(); }
const slug = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const camel = s => { const parts = slug(s).split("-").filter(Boolean); return parts.map((p, i) => i ? p[0].toUpperCase() + p.slice(1) : p).join("") || "logo"; };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const gh = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } };
const saveGh = o => localStorage.setItem(LS, JSON.stringify(o));
const ghReady = () => { const g = gh(); return g.owner && g.repo && g.branch && g.token; };

function availableColours(blank) {
  return Object.keys(cat.colours).filter(k => blank === "sticker" || (cat.colours[k].blanks || {})[blank]);
}
function productViews(p) {
  const b = blanks[p.blank]; if (!b) return ["front"];
  if (p.blank === "sticker") return ["front"];
  return b.views.filter(v => v === "front" || v === "back" || (p.prints && p.prints[v] && p.prints[v].length));
}
function geometry(p, colour, view) { const b = blanks[p.blank]; return b && b.colours[colour] && b.colours[colour][view]; }
function logoFile(key, colour, inkOverride) {
  const spec = cat.logos[key]; if (!spec) return "";
  let ink = inkOverride && typeof inkOverride === "object" ? inkOverride[colour] : inkOverride;
  ink = ink || (cat.colours[colour] || {}).ink || "light";
  let name = ink === "light" ? spec.light : spec.dark;
  if ((cat.colours[colour] || {}).mono && spec.monoLight) name = ink === "light" ? spec.monoLight : (spec.monoDark || spec.monoLight);
  return name || "";
}
const logoUrl = name => name ? (pending[name] ? pending[name].url : "../assets/logos/" + name) : "";
function allLogoFiles() {
  const set = new Set(Object.keys(pending));
  Object.values(cat.logos).forEach(l => SLOTS.forEach(([k]) => l[k] && set.add(l[k])));
  return Array.from(set).sort();
}

/* Load a logo and crop it to its opaque bounding box, so sizes match the generator. */
function loadLogo(url) {
  if (!url) return Promise.resolve(null);
  if (logoCache[url]) return Promise.resolve(logoCache[url]);
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) { logoCache[url] = { w: im.naturalWidth, h: im.naturalHeight, src: url }; return res(logoCache[url]); }
        const cc = document.createElement("canvas"); cc.width = x1 - x0 + 1; cc.height = y1 - y0 + 1;
        cc.getContext("2d").drawImage(c, x0, y0, cc.width, cc.height, 0, 0, cc.width, cc.height);
        logoCache[url] = { w: cc.width, h: cc.height, src: cc.toDataURL("image/png") };
      } catch { logoCache[url] = { w: im.naturalWidth, h: im.naturalHeight, src: url }; }
      res(logoCache[url]);
    };
    im.onerror = () => res(null);
    im.src = url;
  });
}

/* ---------- boot ---------- */
async function boot() {
  const g = gh();
  $("#ghOwner").value = g.owner || "PGoodz"; $("#ghRepo").value = g.repo || "first"; $("#ghBranch").value = g.branch || "main"; $("#ghToken").value = g.token || "";
  if (!g.owner) saveGh({ owner: "PGoodz", repo: "first", branch: "main", token: "" });
  try { blanks = await (await fetch("../data/blanks.json", { cache: "no-cache" })).json(); }
  catch { setStatus("#status", "Could not load data/blanks.json. Serve the site over http.", "err"); return; }
  let loaded = false;
  if (ghReady()) { loaded = await loadFromGitHub(true); }
  if (!loaded) {
    try { cat = await (await fetch("../data/catalogue.json", { cache: "no-cache" })).json(); source = "this site"; }
    catch { setStatus("#status", "Could not load data/catalogue.json.", "err"); return; }
  }
  normalise();
  renderAll();
  setStatus("#status", `Loaded from ${source}`, "ok");
  $$("#tabs button").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  if (location.hash) showTab(location.hash.slice(1));
  $("#saveTop").addEventListener("click", save);
  $("#saveMain").addEventListener("click", save);
  $("#addProduct").addEventListener("click", addProduct);
  $("#addLogo").addEventListener("click", addLogo);
  $("#addColour").addEventListener("click", addColour);
  $("#addLook").addEventListener("click", () => { cat.lookbook.push({ id: cat.products[0].id, colour: cat.products[0].colours[0], face: "front", bg: "#d9321f", title: "New tile" }); markDirty(); renderLookbook(); });
  $("#ghTest").addEventListener("click", testGh);
  $("#ghReload").addEventListener("click", async () => { readGhForm(); if (await loadFromGitHub()) { normalise(); pending = {}; dirty = false; renderAll(); setStatus("#status", "Loaded from GitHub", "ok"); } });
  ["ghOwner", "ghRepo", "ghBranch", "ghToken"].forEach(id => $("#" + id).addEventListener("change", readGhForm));
  $("#download").addEventListener("click", () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(cat, null, 1)], { type: "application/json" })); a.download = "catalogue.json"; a.click();
  });
  $("#importFile").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    try { cat = JSON.parse(await f.text()); normalise(); markDirty(); renderAll(); toast("Imported"); } catch { toast("That file is not valid JSON"); }
  });
  window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("resize", layoutPrints);
}

function normalise() {
  cat.settings = cat.settings || {}; cat.copy = cat.copy || {}; cat.categories = cat.categories || {}; cat.collections = cat.collections || {};
  cat.sizes = cat.sizes || { apparel: ["S", "M", "L", "XL", "XXL"] }; cat.colours = cat.colours || {}; cat.logos = cat.logos || {};
  cat.products = cat.products || []; cat.lookbook = cat.lookbook || [];
  cat.products.forEach(p => { p.prints = p.prints || {}; p.colours = p.colours || []; });
}
function showTab(t) {
  $$("#tabs button").forEach(b => b.classList.toggle("is-on", b.dataset.tab === t));
  $$(".panel").forEach(p => p.classList.toggle("is-on", p.dataset.panel === t));
  history.replaceState(null, "", "#" + t);
  if (t === "products") layoutPrints();
}
function renderAll() { renderProducts(); renderEditor(); renderLogos(); renderColours(); renderLookbook(); renderSite(); renderChecks(); }

/* ================= PRODUCTS ================= */
function renderProducts() {
  const ol = $("#plist");
  $("#productCount").textContent = cat.products.length;
  ol.innerHTML = cat.products.map((p, i) => `<li draggable="true" data-i="${i}" class="${i === sel ? "is-on" : ""} ${p.hidden ? "is-hidden" : ""}">
      <span class="grab" title="Drag to reorder">⋮⋮</span>
      <span class="pname">${esc(p.name || "(unnamed)")}<br><span class="pmeta">${esc(cat.categories[p.cat] || p.cat)} · $${p.price ?? 0}${p.hidden ? " · hidden" : ""}</span></span>
      <span>${p.colours.map(c => `<i class="sw" style="background:${esc((cat.colours[c] || {}).hex || "#888")}"></i>`).join("")}</span>
    </li>`).join("");
  $$("li", ol).forEach(li => {
    li.addEventListener("click", () => { sel = +li.dataset.i; pe = { view: "front", colour: null, print: -1 }; renderProducts(); renderEditor(); });
    li.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", "product:" + li.dataset.i); e.dataTransfer.effectAllowed = "move"; });
    li.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("text/plain")) { e.preventDefault(); li.classList.add("drag-over"); } });
    li.addEventListener("dragleave", () => li.classList.remove("drag-over"));
    li.addEventListener("drop", e => {
      e.preventDefault(); li.classList.remove("drag-over");
      const d = e.dataTransfer.getData("text/plain"); if (!d.startsWith("product:")) return;
      const from = +d.slice(8), to = +li.dataset.i; if (from === to) return;
      const [item] = cat.products.splice(from, 1); cat.products.splice(to, 0, item);
      sel = to; markDirty(); renderProducts(); renderEditor();
    });
  });
}

function addProduct() {
  const blank = "tee";
  const id = "new-product-" + (cat.products.length + 1);
  cat.products.push({ id, name: "New product", cat: Object.keys(cat.categories)[0] || "tees", collection: Object.keys(cat.collections)[0] || "raccoon", blank, price: 40,
    colours: availableColours(blank).slice(0, 1), sizes: "apparel", badge: "New", stage: "", placement: "", desc: "", paymentLink: "", prints: { front: [], back: [] } });
  sel = cat.products.length - 1; pe = { view: "front", colour: null, print: -1 };
  markDirty(); renderProducts(); renderEditor(); showTab("products");
}

function renderEditor() {
  const box = $("#productEditor");
  const p = cat.products[sel];
  if (!p) { box.innerHTML = `<p class="hint big">Pick a product on the left, or add a new one.</p>`; return; }
  const blankOpts = Object.keys(blanks).map(k => `<option value="${k}" ${k === p.blank ? "selected" : ""}>${esc(blanks[k].label)} — ${esc(blanks[k].name)}</option>`).join("");
  const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
  const sizesVal = Array.isArray(p.sizes) ? "custom" : (p.sizes || "none");
  const avail = availableColours(p.blank);
  const colourChips = Object.keys(cat.colours).map(k => {
    const ok = avail.includes(k), on = p.colours.includes(k);
    return `<label class="chip ${on ? "is-on" : ""} ${ok ? "" : "is-off"}" title="${ok ? "" : "Not available on this blank (see Colours)"}"><input type="checkbox" data-colour="${k}" ${on ? "checked" : ""} ${ok ? "" : "disabled"}><i class="dot" style="background:${esc(cat.colours[k].hex)}"></i>${esc(cat.colours[k].label)}</label>`;
  }).join("");
  box.innerHTML = `
    <div class="ed-head">
      <div><h2>${esc(p.name)}</h2><span class="id">id: ${esc(p.id)} · photos in assets/mockups/${esc(p.id)}/</span></div>
      <div class="row" style="margin:0">
        <button class="btn btn-sm" id="dupProduct">Duplicate</button>
        <button class="btn btn-sm btn-danger" id="delProduct">Delete</button>
      </div>
    </div>
    <div class="ed-grid">
      <div class="fields" id="pfields">
        <div class="grid2">
          <label>Name <input data-f="name" value="${esc(p.name)}"></label>
          <label>Id (url and file names) <input data-f="id" value="${esc(p.id)}" pattern="[a-z0-9-]+"></label>
        </div>
        <label>Blank (the garment it is printed on) <select data-f="blank">${blankOpts}</select></label>
        <div class="grid3">
          <label>Price <input data-f="price" type="number" min="0" step="1" value="${esc(p.price)}"></label>
          <label>Category <select data-f="cat">${opt(cat.categories, p.cat)}</select></label>
          <label>Collection <select data-f="collection">${opt(cat.collections, p.collection)}</select></label>
        </div>
        <label>Styles (comma separated tags, e.g. rave, street; they become a Style filter in the shop) <input data-f="styles" value="${esc((p.styles || []).join(", "))}" placeholder="none yet"></label>
        ${p.sleeveNumber ? `<label>Sleeve numbers reserved (comma separated; never offered to buyers) <input data-f="numReserved" value="${esc((p.sleeveNumber.reserved || []).join(", "))}" placeholder="none"></label>
        <label>Sleeve numbers approved to sell again (comma separated; a sold number listed here can be picked once more) <input data-f="numAgain" value="${esc((p.sleeveNumber.allowAgain || []).join(", "))}" placeholder="none"></label>` : ""}
        ${p.fulfil === "self" ? `<p class="hint">Made and shipped by you: paid orders for this piece stay out of Printful and show in Square with the size, colour and sleeve number.</p>` : ""}
        <label>Fit (who it is cut for; unisex shows under Women and Men) <select data-f="fit">${opt({ unisex: "Unisex", women: "Women's", men: "Men's" }, p.fit || "unisex")}</select></label>
        <div class="grid3">
          <label>Sizes <select data-f="sizes"><option value="apparel" ${sizesVal === "apparel" ? "selected" : ""}>${esc(cat.sizes.apparel.join(" "))}</option><option value="none" ${sizesVal === "none" ? "selected" : ""}>One size</option><option value="custom" ${sizesVal === "custom" ? "selected" : ""}>Custom…</option></select></label>
          <label>Badge <input data-f="badge" value="${esc(p.badge || "")}" list="badges" placeholder="none"><datalist id="badges"><option value="New"><option value="Limited"><option value="OG"></datalist></label>
          <label>On the drop stage as <input data-f="stage" value="${esc(p.stage || "")}" placeholder="leave blank to keep it off"></label>
        </div>
        ${sizesVal === "custom" ? `<label>Custom sizes (comma separated) <input data-f="sizesCustom" value="${esc(p.sizes.join(", "))}"></label>` : ""}
        <label>Colours (first one is shown first) <div class="chips" id="colourChips">${colourChips}</div></label>
        <label>Placement line (shown under the name) <input data-f="placement" value="${esc(p.placement || "")}"></label>
        <label>Description <textarea data-f="desc">${esc(p.desc || "")}</textarea></label>
        <label>Payment link (Square / Stripe, optional) <input data-f="paymentLink" value="${esc(p.paymentLink || "")}" placeholder="https://"></label>
        <label class="inline"><input type="checkbox" data-f="hidden" ${p.hidden ? "checked" : ""}> Hidden from the shop (kept, not shown)</label>
        <div class="models-ed"><span class="lbl">Model photos (swipe after the product photos; make new ones with tools/model_shots.py)</span>
          ${(p.models || []).map((m, i) => `<div class="model-row" data-mi="${i}"><img src="../${esc(m.src)}-s.jpg" alt=""><label>Photo <input data-m="src" value="${esc(m.src)}"></label><label>Colour <select data-m="colour"><option value="">Every colour</option>${p.colours.map(c => `<option value="${c}" ${c === m.colour ? "selected" : ""}>${esc(cat.colours[c].label)}</option>`).join("")}</select></label><button class="btn btn-sm" data-mup title="Move up">↑</button><button class="btn btn-sm btn-danger" data-mdel>Remove</button></div>`).join("") || `<p class="hint">None yet.</p>`}
          <button class="btn btn-sm" id="addModel" type="button">Add a model photo</button>
        </div>
      </div>
      <div class="pe" id="printEditor"></div>
    </div>`;
  $$("#pfields [data-f]").forEach(el => el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", () => onField(p, el)));
  $$("#colourChips input").forEach(cb => cb.addEventListener("change", () => {
    const k = cb.dataset.colour;
    if (cb.checked) { if (!p.colours.includes(k)) p.colours.push(k); } else p.colours = p.colours.filter(c => c !== k);
    p.colours.sort((a, b) => Object.keys(cat.colours).indexOf(a) - Object.keys(cat.colours).indexOf(b));
    if (!p.colours.includes(pe.colour)) pe.colour = null;
    markDirty(); renderProducts(); $$("#colourChips .chip").forEach(c => c.classList.toggle("is-on", $("input", c).checked)); renderPrintEditor();
  }));
  $$("#pfields .model-row").forEach(row => {
    const i = +row.dataset.mi, m = p.models[i];
    $$("[data-m]", row).forEach(f => f.addEventListener("change", () => { const v = f.value.trim().replace(/-(m|s)\.jpg$/, ""); if (f.dataset.m === "colour" && !v) delete m.colour; else m[f.dataset.m] = v; markDirty(); renderEditor(); }));
    $("[data-mup]", row).addEventListener("click", () => { if (i > 0) { [p.models[i - 1], p.models[i]] = [p.models[i], p.models[i - 1]]; markDirty(); renderEditor(); } });
    $("[data-mdel]", row).addEventListener("click", () => { p.models.splice(i, 1); if (!p.models.length) delete p.models; markDirty(); renderEditor(); });
  });
  $("#addModel").addEventListener("click", () => { (p.models = p.models || []).push({ src: "assets/models/", colour: p.colours[0] }); markDirty(); renderEditor(); });
  $("#dupProduct").addEventListener("click", () => { const c = JSON.parse(JSON.stringify(p)); c.id = p.id + "-copy"; c.name = p.name + " copy"; cat.products.splice(sel + 1, 0, c); sel++; markDirty(); renderProducts(); renderEditor(); });
  $("#delProduct").addEventListener("click", () => { if (!confirm(`Delete "${p.name}"? Its photos are removed on the next publish.`)) return; cat.products.splice(sel, 1); sel = -1; markDirty(); renderProducts(); renderEditor(); });
  renderPrintEditor();
}

function onField(p, el) {
  const f = el.dataset.f;
  if (f === "price") p.price = Math.max(0, parseFloat(el.value) || 0);
  else if (f === "hidden") p.hidden = el.checked;
  else if (f === "id") { const v = slug(el.value); if (v) p.id = v; }
  else if (f === "sizes") { p.sizes = el.value === "custom" ? ["S", "M", "L"] : el.value; markDirty(); renderEditor(); return; }
  else if (f === "sizesCustom") p.sizes = el.value.split(",").map(s => s.trim()).filter(Boolean);
  else if (f === "numReserved" || f === "numAgain") { const v = [...new Set(el.value.split(/[,\s]+/).map(x => x.trim()).filter(x => /^\d{1,3}$/.test(x)).map(Number))].sort((a, b) => a - b); p.sleeveNumber[f === "numReserved" ? "reserved" : "allowAgain"] = v; }
  else if (f === "styles") { const v = el.value.split(",").map(s => s.trim().toLowerCase()).filter(Boolean); if (v.length) p.styles = [...new Set(v)]; else delete p.styles; }
  else if (f === "blank") {
    p.blank = el.value;
    const avail = availableColours(p.blank);
    p.colours = p.colours.filter(c => avail.includes(c)); if (!p.colours.length) p.colours = avail.slice(0, 1);
    const views = blanks[p.blank].views; Object.keys(p.prints).forEach(v => { if (!views.includes(v)) delete p.prints[v]; });
    pe = { view: "front", colour: null, print: -1 };
    markDirty(); renderEditor(); renderProducts(); return;
  }
  else p[f] = el.value;
  if (f === "name" || f === "id") { $(".ed-head h2").textContent = p.name; $(".ed-head .id").textContent = `id: ${p.id} · photos in assets/mockups/${p.id}/`; }
  markDirty(); renderProducts();
}

/* ---------- print editor: drag logos onto the real blank ---------- */
function renderPrintEditor() {
  const box = $("#printEditor"); const p = cat.products[sel]; if (!box || !p) return;
  const b = blanks[p.blank];
  if (!b || p.blank === "sticker") { box.innerHTML = `<p class="hint">Stickers are drawn from the logo itself. Pick the logo:</p><select id="stickerLogo">${Object.keys(cat.logos).map(k => `<option value="${k}" ${(p.prints.front || [])[0] && p.prints.front[0].logo === k ? "selected" : ""}>${esc(cat.logos[k].label)}</option>`).join("")}</select>`;
    const s = $("#stickerLogo"); if (s) s.addEventListener("change", () => { p.prints.front = [{ logo: s.value, w: 0, x: 0.5, y: 0 }]; markDirty(); }); return; }
  if (!pe.colour || !p.colours.includes(pe.colour)) pe.colour = p.colours[0];
  if (!b.views.includes(pe.view)) pe.view = "front";
  const prints = p.prints[pe.view] = p.prints[pe.view] || [];
  const geo = geometry(p, pe.colour, pe.view);
  const viewSeg = b.views.map(v => `<button data-view="${v}" class="${v === pe.view ? "is-on" : ""}">${BLANK_VIEWS_LABEL[v] || v}${(p.prints[v] || []).length ? ` (${p.prints[v].length})` : ""}</button>`).join("");
  const colourSeg = p.colours.map(c => `<button data-pcolour="${c}" class="${c === pe.colour ? "is-on" : ""}" title="${esc(cat.colours[c].label)}"><i class="dot" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${esc(cat.colours[c].hex)};border:1px solid rgba(255,255,255,.25)"></i></button>`).join("");
  const pr = prints[pe.print];
  const stageStyle = geo ? `aspect-ratio:${geo.size[0]}/${geo.size[1]}` : "aspect-ratio:1";
  box.innerHTML = `
    <div class="pe-top">
      <div class="seg" id="viewSeg">${viewSeg}</div>
      <div class="seg" id="colourSeg">${colourSeg}</div>
      <span class="hint" style="margin:0">Drag a logo from the right onto the garment. Drag to move, pull the corner to resize.</span>
    </div>
    <div class="pe-body">
      <div class="stage" id="stage" style="${stageStyle}">
        ${geo ? `<img class="base" src="../${esc(geo.src)}" alt="">` : `<div class="empty">No photo of this blank in ${esc(cat.colours[pe.colour].label)} yet. Publish once, and it will be generated.</div>`}
        <div class="area" id="area"></div>
        <div id="prints"></div>
      </div>
      <div class="palette">
        <h4>Logos</h4>
        <div class="pal" id="pal">${Object.keys(cat.logos).map(k => `<button draggable="true" data-logo="${k}" title="Drag onto the garment, or click to add"><img src="${esc(logoUrl(logoFile(k, pe.colour)))}" alt="">${esc(cat.logos[k].label)}</button>`).join("")}</div>
      </div>
    </div>
    <div class="pr-list" id="prList">${prints.map((q, i) => `<button class="btn btn-sm ${i === pe.print ? "btn-primary" : ""}" data-sel="${i}">${esc((cat.logos[q.logo] || {}).label || q.logo)}</button>`).join("")}</div>
    ${pr ? `<div class="pr-fields">
      <label>Logo <select data-pf="logo">${Object.keys(cat.logos).map(k => `<option value="${k}" ${k === pr.logo ? "selected" : ""}>${esc(cat.logos[k].label)}</option>`).join("")}</select></label>
      <label>${pr.fit === "h" ? "Height" : "Width"} (cm) <input data-pf="w" type="number" step="0.5" min="1" value="${pr.w}"></label>
      <label>Across (0–1) <input data-pf="x" type="number" step="0.01" min="0" max="1" value="${pr.x ?? 0.5}"></label>
      <label>Down (cm) <input data-pf="y" type="number" step="0.5" min="0" value="${pr.y ?? 0}"></label>
      <label>Rotation <select data-pf="rot"><option value="0" ${!pr.rot ? "selected" : ""}>None</option><option value="-90" ${pr.rot === -90 ? "selected" : ""}>Down the sleeve</option><option value="90" ${pr.rot === 90 ? "selected" : ""}>Up the sleeve</option></select></label>
      <label>Size by <select data-pf="fit"><option value="w" ${pr.fit !== "h" ? "selected" : ""}>Width</option><option value="h" ${pr.fit === "h" ? "selected" : ""}>Height</option></select></label>
      <label>Opacity <input data-pf="opacity" type="number" step="0.05" min="0.05" max="1" value="${pr.opacity ?? 1}"></label>
      <label>Art <select data-pf="ink"><option value="" ${!pr.ink ? "selected" : ""}>Auto by colour</option><option value="light" ${pr.ink === "light" ? "selected" : ""}>Dark-garment art</option><option value="dark" ${pr.ink === "dark" ? "selected" : ""}>Light-garment art</option></select></label>
      <button class="btn btn-sm btn-danger" id="delPrint">Remove</button>
    </div>` : `<p class="hint" style="margin:10px 0 0">${prints.length ? "Click a print to edit it." : "No print on this view yet."}</p>`}`;
  $$("#viewSeg button").forEach(bt => bt.addEventListener("click", () => { pe.view = bt.dataset.view; pe.print = -1; renderPrintEditor(); }));
  $$("#colourSeg button").forEach(bt => bt.addEventListener("click", () => { pe.colour = bt.dataset.pcolour; renderPrintEditor(); }));
  $$("#prList [data-sel]").forEach(bt => bt.addEventListener("click", () => { pe.print = +bt.dataset.sel; renderPrintEditor(); }));
  $$(".pr-fields [data-pf]").forEach(el => el.addEventListener("change", () => {
    const f = el.dataset.pf;
    if (f === "w" || f === "x" || f === "y" || f === "opacity") pr[f] = parseFloat(el.value);
    else if (f === "rot") pr.rot = parseInt(el.value, 10) || 0;
    else if (f === "ink") { if (el.value) pr.ink = el.value; else delete pr.ink; }
    else pr[f] = el.value;
    if (f === "opacity" && pr.opacity >= 1) delete pr.opacity;
    if (f === "rot" && !pr.rot) delete pr.rot;
    if (f === "fit" && pr.fit === "w") delete pr.fit;
    markDirty(); renderPrintEditor();
  }));
  const del = $("#delPrint"); if (del) del.addEventListener("click", () => { prints.splice(pe.print, 1); pe.print = -1; markDirty(); renderPrintEditor(); });
  // palette: drag or click to add
  $$("#pal button").forEach(bt => {
    bt.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", "logo:" + bt.dataset.logo); e.dataTransfer.effectAllowed = "copy"; });
    bt.addEventListener("click", () => addPrint(bt.dataset.logo));
  });
  const stage = $("#stage");
  stage.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("text/plain")) { e.preventDefault(); stage.classList.add("is-over"); } });
  stage.addEventListener("dragleave", () => stage.classList.remove("is-over"));
  stage.addEventListener("drop", e => {
    e.preventDefault(); stage.classList.remove("is-over");
    const d = e.dataTransfer.getData("text/plain"); if (!d.startsWith("logo:")) return;
    const r = stage.getBoundingClientRect(); const k = geo ? geo.size[0] / r.width : 1;
    addPrint(d.slice(5), (e.clientX - r.left) * k, (e.clientY - r.top) * k);
  });
  layoutPrints();
}

function addPrint(logo, px, py) {
  const p = cat.products[sel]; const geo = geometry(p, pe.colour, pe.view);
  const prints = p.prints[pe.view] = p.prints[pe.view] || [];
  const side = pe.view === "side";
  const q = side ? { logo, w: 5, x: 0.5, y: 3, rot: -90, fit: "h" } : { logo, w: 20, x: 0.5, y: 3 };
  if (geo) {
    const [ax, ay, aw, ah] = geo.area; const ppc = geo.ppc;
    q.w = side ? Math.min(6, Math.round(ah / ppc * 0.3)) : Math.round(Math.min(aw / ppc * 0.7, 26));
    if (px != null) { q.x = +clamp((px - ax) / aw, 0, 1).toFixed(2); q.y = +clamp((py - ay) / ppc, 0, ah / ppc).toFixed(1); }
  }
  prints.push(q); pe.print = prints.length - 1; markDirty(); renderPrintEditor();
}

/* Position each print on the stage exactly as the generator will (same maths, in centimetres). */
async function layoutPrints() {
  const p = cat.products[sel]; const stage = $("#stage"); const wrap = $("#prints"); if (!p || !stage || !wrap) return;
  const geo = geometry(p, pe.colour, pe.view); const area = $("#area");
  const r = stage.getBoundingClientRect(); if (!r.width) return;
  if (!geo) { area.hidden = true; wrap.innerHTML = ""; return; }
  const s = r.width / geo.size[0]; const [ax, ay, aw, ah] = geo.area;
  area.hidden = false; Object.assign(area.style, { left: ax * s + "px", top: ay * s + "px", width: aw * s + "px", height: ah * s + "px" });
  const prints = p.prints[pe.view] || [];
  const dims = await Promise.all(prints.map(q => loadLogo(logoUrl(logoFile(q.logo, pe.colour, q.ink)))));
  wrap.innerHTML = prints.map((q, i) => {
    const d = dims[i]; if (!d) return "";
    const bx = printBox(q, geo, d);
    const rot = q.rot || 0, swapped = rot % 180 !== 0;
    const iw = (swapped ? bx.h : bx.w) * s, ih = (swapped ? bx.w : bx.h) * s;
    return `<div class="pr ${i === pe.print ? "is-on" : ""}" data-i="${i}" style="left:${bx.x * s}px;top:${bx.y * s}px;width:${bx.w * s}px;height:${bx.h * s}px;opacity:${q.opacity ?? 1}">
      <img src="${d.src}" style="width:${iw}px;height:${ih}px;transform:translate(-50%,-50%) rotate(${rot}deg)" alt=""><span class="hd"></span></div>`;
  }).join("");
  $$(".pr", wrap).forEach(el => bindDrag(el, geo, s));
}

function printBox(q, geo, d) {
  const [ax, ay, aw, ah] = geo.area; const ppc = geo.ppc;
  let lw = d.w, lh = d.h; if ((q.rot || 0) % 180 !== 0) [lw, lh] = [lh, lw];
  let tw, th;
  if (q.fit === "h") { th = q.w * ppc; tw = th * lw / lh; } else { tw = q.w * ppc; th = tw * lh / lw; }
  const k = Math.min(1, aw / tw, ah / th); tw *= k; th *= k;
  const cx = ax + aw * (q.x ?? 0.5);
  let y = ay + (q.y != null ? q.y * ppc : (ah - th) / 2), x = cx - tw / 2;
  x = clamp(x, ax, Math.max(ax, ax + aw - tw)); y = clamp(y, ay, Math.max(ay, ay + ah - th));
  return { x, y, w: tw, h: th };
}

function bindDrag(el, geo, s) {
  const p = cat.products[sel]; const prints = p.prints[pe.view]; const i = +el.dataset.i; const q = prints[i];
  const [ax, ay, aw, ah] = geo.area; const ppc = geo.ppc;
  let mode = null, sx = 0, sy = 0, start = null;
  el.addEventListener("pointerdown", e => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    mode = e.target.classList.contains("hd") ? "size" : "move";
    sx = e.clientX; sy = e.clientY; start = { x: parseFloat(el.style.left) / s, y: parseFloat(el.style.top) / s, w: parseFloat(el.style.width) / s, h: parseFloat(el.style.height) / s };
    if (pe.print !== i) { pe.print = i; $$(".pr").forEach(o => o.classList.toggle("is-on", o === el)); }
  });
  el.addEventListener("pointermove", e => {
    if (!mode) return;
    const dx = (e.clientX - sx) / s, dy = (e.clientY - sy) / s;
    if (mode === "move") {
      const nx = clamp(start.x + dx, ax, ax + aw - start.w), ny = clamp(start.y + dy, ay, ay + ah - start.h);
      q.x = +((nx + start.w / 2 - ax) / aw).toFixed(3); q.y = +((ny - ay) / ppc).toFixed(1);
      el.style.left = nx * s + "px"; el.style.top = ny * s + "px";
    } else {
      const cm = q.fit === "h" ? (start.h + dy) / ppc : (start.w + dx) / ppc;
      q.w = +clamp(cm, 1, 60).toFixed(1);
      const d = logoCache[logoUrl(logoFile(q.logo, pe.colour, q.ink))]; if (!d) return;
      const bx = printBox(q, geo, d); const rot = q.rot || 0, sw = rot % 180 !== 0;
      Object.assign(el.style, { left: bx.x * s + "px", top: bx.y * s + "px", width: bx.w * s + "px", height: bx.h * s + "px" });
      const im = $("img", el); im.style.width = (sw ? bx.h : bx.w) * s + "px"; im.style.height = (sw ? bx.w : bx.h) * s + "px";
    }
  });
  const end = () => { if (!mode) return; mode = null; markDirty(); renderPrintEditor(); };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}

/* ================= LOGOS ================= */
function renderLogos() {
  const grid = $("#logoGrid");
  grid.innerHTML = Object.entries(cat.logos).map(([k, l]) => `<div class="logo-card" data-key="${k}">
    <div class="lh"><input value="${esc(l.label || k)}" data-label><span class="key">${k}</span><button class="btn btn-sm btn-danger" data-del>Delete</button></div>
    <div class="slots">${SLOTS.map(([slot, title, bg]) => `<div class="slot" data-slot="${slot}">
        ${slot.startsWith("mono") && l[slot] ? `<button class="x" data-clear title="Remove">×</button>` : ""}
        <div class="prev ${bg}">${l[slot] ? `<img src="${esc(logoUrl(l[slot]))}" alt="">` : `<span class="hint" style="margin:0">drop a PNG</span>`}</div>
        <div class="sl">${title}</div><div class="fn">${esc(l[slot] || (slot.startsWith("mono") ? "optional" : "required"))}</div>
        <input type="file" accept="image/png,image/svg+xml,image/webp">
      </div>`).join("")}</div>
  </div>`).join("");
  $$(".logo-card", grid).forEach(card => {
    const k = card.dataset.key; const l = cat.logos[k];
    $("[data-label]", card).addEventListener("input", e => { l.label = e.target.value; markDirty(); });
    $("[data-del]", card).addEventListener("click", () => {
      const used = cat.products.filter(p => Object.values(p.prints).some(v => (v || []).some(q => q.logo === k))).map(p => p.name);
      if (used.length) return alert(`"${l.label}" is used on: ${used.join(", ")}. Change those prints first.`);
      if (confirm(`Delete logo "${l.label}"?`)) { delete cat.logos[k]; markDirty(); renderLogos(); }
    });
    $$(".slot", card).forEach(slot => {
      const key = slot.dataset.slot; const input = $("input", slot);
      slot.addEventListener("click", e => { if (!e.target.closest("[data-clear]")) input.click(); });
      input.addEventListener("change", () => input.files[0] && takeFile(input.files[0], l, key));
      slot.addEventListener("dragover", e => { e.preventDefault(); slot.classList.add("is-over"); });
      slot.addEventListener("dragleave", () => slot.classList.remove("is-over"));
      slot.addEventListener("drop", e => { e.preventDefault(); slot.classList.remove("is-over"); const f = e.dataTransfer.files[0]; if (f) takeFile(f, l, key); });
      const clr = $("[data-clear]", slot); if (clr) clr.addEventListener("click", e => { e.stopPropagation(); delete l[key]; if (key === "monoLight") delete l.monoDark; markDirty(); renderLogos(); });
    });
  });
}
function takeFile(file, logo, slot) {
  if (!/\.(png|svg|webp)$/i.test(file.name)) return toast("Use a transparent PNG");
  const name = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const rd = new FileReader();
  rd.onload = () => {
    const url = rd.result; pending[name] = { b64: url.split(",")[1], url };
    logo[slot] = name; delete logoCache[url];
    if (slot === "light" && !logo.dark) logo.dark = name;
    markDirty(); renderLogos(); toast(`${name} added — saved when you publish`);
  };
  rd.readAsDataURL(file);
}
function addLogo() {
  const label = prompt("Name for the new logo (e.g. Summer drop mark)"); if (!label) return;
  let key = camel(label); while (cat.logos[key]) key += "2";
  cat.logos[key] = { label, light: "", dark: "" }; markDirty(); renderLogos();
  toast("Now drop the PNG files on the new card");
}

/* ================= COLOURS ================= */
function renderColours() {
  const bl = Object.keys(blanks).filter(k => k !== "sticker");
  const t = $("#ctable");
  t.innerHTML = `<tr><th>Swatch</th><th>Label</th><th>Ink</th><th>One colour</th>${bl.map(k => `<th>${esc(blanks[k].label)}</th>`).join("")}<th></th></tr>` +
    Object.entries(cat.colours).map(([k, c]) => `<tr data-key="${k}">
      <td><input type="color" value="${esc(c.hex || "#888888")}" data-c="hex"><div class="key">${k}</div></td>
      <td><input value="${esc(c.label || k)}" data-c="label"></td>
      <td><select data-c="ink"><option value="light" ${c.ink === "light" ? "selected" : ""}>Dark garment → light art</option><option value="dark" ${c.ink === "dark" ? "selected" : ""}>Light garment → dark art</option></select></td>
      <td><input type="checkbox" data-c="mono" ${c.mono ? "checked" : ""}></td>
      ${bl.map(b => { const cur = (c.blanks || {})[b] || "";
        return `<td><div class="pc"><i style="background:${esc((blanks[b].available.find(a => a.name === cur) || {}).hex || "transparent")}"></i><select data-b="${b}"><option value="">not available</option>${blanks[b].available.map(a => `<option value="${esc(a.name)}" ${a.name === cur ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></div></td>`; }).join("")}
      <td><button class="btn btn-sm btn-danger" data-del>×</button></td>
    </tr>`).join("");
  $$("tr[data-key]", t).forEach(tr => {
    const k = tr.dataset.key; const c = cat.colours[k];
    $$("[data-c]", tr).forEach(el => el.addEventListener("change", () => { const f = el.dataset.c; c[f] = f === "mono" ? el.checked : el.value; markDirty(); renderProducts(); }));
    $$("[data-b]", tr).forEach(sl => sl.addEventListener("change", () => {
      c.blanks = c.blanks || {}; if (sl.value) c.blanks[sl.dataset.b] = sl.value; else delete c.blanks[sl.dataset.b];
      const hex = (blanks[sl.dataset.b].available.find(a => a.name === sl.value) || {}).hex || "transparent"; $("i", sl.parentNode).style.background = hex;
      markDirty();
    }));
    $("[data-del]", tr).addEventListener("click", () => {
      const used = cat.products.filter(p => p.colours.includes(k)).map(p => p.name);
      if (used.length) return alert(`"${c.label}" is used on: ${used.join(", ")}. Remove it from those products first.`);
      if (confirm(`Delete colour "${c.label}"?`)) { delete cat.colours[k]; markDirty(); renderColours(); }
    });
  });
}
function addColour() {
  const label = prompt("Name for the new colour (e.g. Bone)"); if (!label) return;
  let key = slug(label).replace(/-/g, ""); while (cat.colours[key]) key += "2";
  cat.colours[key] = { label, hex: "#888888", ink: "light", mono: false, blanks: {} }; markDirty(); renderColours();
  toast("Pick the matching colour of each blank");
}

/* ================= LOOKBOOK ================= */
function renderLookbook() {
  const box = $("#looks");
  box.innerHTML = cat.lookbook.map((t, i) => {
    const p = cat.products.find(q => q.id === t.id) || cat.products[0]; const views = p ? productViews(p) : ["front"];
    const geo = p && geometry(p, t.colour, t.face);
    return `<div class="look" data-i="${i}">
      <div class="prev" style="background:${esc(t.bg)}">${t.photo ? `<img src="../${esc(t.photo)}-s.jpg" alt="" style="object-fit:cover;width:100%;height:100%">` : geo ? `<img src="../${esc(geo.src)}" alt="">` : ""}</div>
      <label>Product <select data-l="id">${cat.products.map(q => `<option value="${q.id}" ${q.id === t.id ? "selected" : ""}>${esc(q.name)}</option>`).join("")}</select></label>
      <div class="grid3">
        <label>Colour <select data-l="colour">${(p ? p.colours : []).map(c => `<option value="${c}" ${c === t.colour ? "selected" : ""}>${esc(cat.colours[c].label)}</option>`).join("")}</select></label>
        <label>Face <select data-l="face">${views.map(v => `<option value="${v}" ${v === t.face ? "selected" : ""}>${BLANK_VIEWS_LABEL[v]}</option>`).join("")}</select></label>
        <label>Tile colour <input type="color" data-l="bg" value="${esc(t.bg)}"></label>
      </div>
      <label>Title <input data-l="title" value="${esc(t.title)}"></label>
      <div class="grid2">
        <label>Model photo <select data-l="photo"><option value="">None: show the piece</option>${(p && p.models || []).map(m => `<option value="${esc(m.src)}" ${m.src === t.photo ? "selected" : ""}>${esc(m.src.split("/").pop())}</option>`).join("")}</select></label>
        <label>Also shop <select data-l="also"><option value="">Nothing else</option>${cat.products.filter(q => q.id !== t.id).map(q => `<option value="${q.id}" ${(t.also || [])[0] === q.id ? "selected" : ""}>${esc(q.name)}</option>`).join("")}</select></label>
      </div>
      <div class="row" style="margin:0"><button class="btn btn-sm" data-up>↑</button><button class="btn btn-sm" data-down>↓</button><button class="btn btn-sm btn-danger" data-del>Remove</button></div>
    </div>`;
  }).join("");
  $$(".look", box).forEach(el => {
    const i = +el.dataset.i; const t = cat.lookbook[i];
    $$("[data-l]", el).forEach(f => f.addEventListener("change", () => {
      if (f.dataset.l === "photo" || f.dataset.l === "also") {
        if (!f.value) delete t[f.dataset.l]; else t[f.dataset.l] = f.dataset.l === "also" ? [f.value] : f.value;
        markDirty(); renderLookbook(); return;
      }
      t[f.dataset.l] = f.value;
      if (f.dataset.l === "id") { const p = cat.products.find(q => q.id === t.id); t.colour = p.colours[0]; t.face = "back"; if (!productViews(p).includes("back")) t.face = "front"; delete t.photo; }
      markDirty(); renderLookbook();
    }));
    $("[data-up]", el).addEventListener("click", () => { if (i > 0) { [cat.lookbook[i - 1], cat.lookbook[i]] = [cat.lookbook[i], cat.lookbook[i - 1]]; markDirty(); renderLookbook(); } });
    $("[data-down]", el).addEventListener("click", () => { if (i < cat.lookbook.length - 1) { [cat.lookbook[i + 1], cat.lookbook[i]] = [cat.lookbook[i], cat.lookbook[i + 1]]; markDirty(); renderLookbook(); } });
    $("[data-del]", el).addEventListener("click", () => { cat.lookbook.splice(i, 1); markDirty(); renderLookbook(); });
  });
}

/* ================= SITE & CHECKOUT ================= */
function renderSite() {
  const s = cat.settings, c = cat.copy;
  const f = (label, obj, key, type = "input", extra = "") => `<label>${label} ${type === "textarea" ? `<textarea data-o="${obj}" data-k="${key}">${esc((obj === "s" ? s : c)[key] || "")}</textarea>` : `<input data-o="${obj}" data-k="${key}" value="${esc((obj === "s" ? s : c)[key] || "")}" ${extra}>`}</label>`;
  $("#siteForm").innerHTML = `
    <h2>Site copy</h2>
    <div class="card"><div class="fields">
      ${f("Hero kicker (small line above the headline)", "c", "heroKicker")}
      <label>Headline, one line per row. Put *asterisks* around a word to outline it. <textarea data-o="c" data-k="heroLines">${esc((c.heroLines || []).join("\n"))}</textarea></label>
      ${f("Hero paragraph", "c", "heroLede", "textarea")}
      ${f("Lookbook title", "c", "lookbookTitle")}
      <label>Product shown in the OG section <select data-o="c" data-k="ogProduct">${cat.products.map(p => `<option value="${p.id}" ${p.id === c.ogProduct ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
      ${f("Instagram URL", "s", "instagram")}
    </div></div>
    <h2>Checkout</h2>
    <div class="card"><div class="fields">
      <label>Entry password (visitors must type it once before they see the store; leave empty for no gate). Currently: <strong>${s.gateHash ? "set" : "not set"}</strong>
        <input type="text" id="gatePassword" placeholder="type a new password, or leave blank to keep the current one" autocomplete="off"></label>
      <label><input type="checkbox" id="gateClear"> Remove the entry password</label>
      ${f("Currency (ISO code)", "s", "currency", "input", 'maxlength="3"')}
      ${f("Checkout worker URL (Square checkout + Printful orders, see worker/README.md). If set, the cart checks out through Square.", "s", "checkoutApi", "input", 'placeholder="https://straightgoodz-checkout.<you>.workers.dev"')}
      ${f("Flat shipping charge at checkout", "s", "shippingFlat", "input", 'type="number" min="0" step="0.5"')}
      ${f("Free shipping when the subtotal reaches", "s", "freeShippingOver", "input", 'type="number" min="0" step="1"')}
      ${f("Checkout page URL (used only when there is no worker URL). If set, the cart's checkout button goes here.", "s", "checkoutUrl", "input", 'placeholder="https://"')}
      ${f("Order contact, used when there is no checkout URL or payment links (email or @handle)", "s", "orderContact")}
      ${f("Shipping note", "s", "shippingNote")}
      ${f("Production note", "s", "productionNote")}
      ${f("Exchange note", "s", "exchangeNote")}
    </div></div>
    <p class="hint">Categories and collections are edited in the JSON file (keys <code>categories</code> and <code>collections</code>).</p>`;
  const hashText = async t => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
  $("#gatePassword").addEventListener("input", async e => { const v = e.target.value.trim().toLowerCase(); if (v) { s.gateHash = await hashText(v); $("#gateClear").checked = false; markDirty(); } });
  $("#gateClear").addEventListener("change", e => { if (e.target.checked) { delete s.gateHash; $("#gatePassword").value = ""; markDirty(); } });
  $$("#siteForm [data-k]").forEach(el => el.addEventListener("input", () => {
    const obj = el.dataset.o === "s" ? s : c; const k = el.dataset.k;
    obj[k] = k === "heroLines" ? el.value.split("\n").map(l => l.trim()).filter(Boolean) : el.value; markDirty();
  }));
}

/* ================= PUBLISH ================= */
function readGhForm() { saveGh({ owner: $("#ghOwner").value.trim(), repo: $("#ghRepo").value.trim(), branch: $("#ghBranch").value.trim() || "main", token: $("#ghToken").value.trim() }); renderChecks(); }
function ghFetch(path, opts = {}) {
  const g = gh();
  return fetch(`https://api.github.com/repos/${g.owner}/${g.repo}${path}`, { ...opts, headers: { Authorization: "Bearer " + g.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.headers || {}) } })
    .then(async r => { const j = r.status === 204 ? {} : await r.json(); if (!r.ok) throw new Error(j.message || r.statusText); return j; });
}
async function testGh() {
  readGhForm(); if (!ghReady()) return setStatus("#ghStatus", "Fill in all four fields", "warn");
  try { const r = await ghFetch(""); await ghFetch(`/git/ref/heads/${gh().branch}`); setStatus("#ghStatus", `Connected to ${r.full_name} (${gh().branch})`, "ok"); }
  catch (e) { setStatus("#ghStatus", "Failed: " + e.message, "err"); }
}
async function loadFromGitHub(quiet) {
  try {
    const r = await ghFetch(`/contents/data/catalogue.json?ref=${encodeURIComponent(gh().branch)}`);
    cat = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.content.replace(/\n/g, "")), c => c.charCodeAt(0))));
    source = `GitHub (${gh().owner}/${gh().repo}@${gh().branch})`; return true;
  } catch (e) { if (!quiet) setStatus("#ghStatus", "Could not load from GitHub: " + e.message, "err"); return false; }
}
function problems() {
  const out = [];
  const ids = new Set();
  cat.products.forEach(p => {
    if (!/^[a-z0-9-]+$/.test(p.id)) out.push(`Product "${p.name}": id must be lowercase letters, digits and dashes.`);
    if (ids.has(p.id)) out.push(`Two products share the id "${p.id}".`); ids.add(p.id);
    if (!blanks[p.blank]) out.push(`"${p.name}": unknown blank "${p.blank}".`);
    const avail = availableColours(p.blank);
    p.colours.forEach(c => { if (!cat.colours[c]) out.push(`"${p.name}": unknown colour "${c}".`); else if (!avail.includes(c)) out.push(`"${p.name}": ${cat.colours[c].label} is not available on the ${blanks[p.blank] ? blanks[p.blank].label : p.blank} (see Colours).`); });
    if (!p.colours.length) out.push(`"${p.name}" has no colours and will not show.`);
    Object.entries(p.prints).forEach(([v, list]) => (list || []).forEach(q => { if (!cat.logos[q.logo]) out.push(`"${p.name}" ${v}: unknown logo "${q.logo}".`); }));
    (p.models || []).forEach(m => { if (!/^assets\/models\/[\w-]+$/.test(m.src)) out.push(`"${p.name}": model photo "${m.src}" should look like assets/models/<name> (no -m.jpg).`); if (m.colour && !p.colours.includes(m.colour)) out.push(`"${p.name}": a model photo is set to ${m.colour}, which the product does not come in.`); });
  });
  Object.entries(cat.logos).forEach(([k, l]) => { if (!l.light || !l.dark) out.push(`Logo "${l.label || k}" is missing a file.`); });
  cat.lookbook.forEach(t => { if (!cat.products.find(p => p.id === t.id)) out.push(`Lookbook tile "${t.title}" points at a missing product.`); });
  return out;
}
function renderChecks() {
  const ul = $("#checks"); const pr = problems();
  const n = Object.keys(pending).length;
  ul.innerHTML = (pr.length ? pr.map(x => `<li class="bad">⚠ ${esc(x)}</li>`).join("") : `<li>✓ Catalogue looks good</li>`) +
    `<li>${n ? `${n} new logo file${n > 1 ? "s" : ""} to upload` : "No new logo files"}</li>` +
    `<li>${ghReady() ? "GitHub connection configured" : "No GitHub token: Save will download the file instead"}</li>`;
  const g = gh();
  $("#links").innerHTML = g.owner && g.repo ? `<a href="https://github.com/${esc(g.owner)}/${esc(g.repo)}/actions" target="_blank" rel="noopener">Build progress (GitHub Actions)</a> · <a href="https://github.com/${esc(g.owner)}/${esc(g.repo)}/blob/${esc(g.branch)}/data/catalogue.json" target="_blank" rel="noopener">catalogue.json on GitHub</a>` : "";
}
async function save() {
  renderChecks();
  const pr = problems(); if (pr.length && !confirm(`There are ${pr.length} problem(s) (see Publish). Save anyway?`)) { showTab("publish"); return; }
  if (!ghReady()) { showTab("publish"); $("#download").click(); setStatus("#saveStatus", "No GitHub token set, so the file was downloaded. Commit data/catalogue.json (and any new logo files) to the repository to publish.", "warn"); return; }
  const g = gh(); const st = $("#saveStatus");
  $("#saveTop").disabled = true; $("#saveMain").disabled = true;
  try {
    setStatus(st, "Reading the branch…");
    const ref = await ghFetch(`/git/ref/heads/${g.branch}`); const head = ref.object.sha;
    const commit = await ghFetch(`/git/commits/${head}`);
    setStatus(st, "Uploading…");
    const tree = [];
    const catBlob = await ghFetch("/git/blobs", { method: "POST", body: JSON.stringify({ content: JSON.stringify(cat, null, 1) + "\n", encoding: "utf-8" }) });
    tree.push({ path: "data/catalogue.json", mode: "100644", type: "blob", sha: catBlob.sha });
    for (const [name, f] of Object.entries(pending)) {
      const b = await ghFetch("/git/blobs", { method: "POST", body: JSON.stringify({ content: f.b64, encoding: "base64" }) });
      tree.push({ path: "assets/logos/" + name, mode: "100644", type: "blob", sha: b.sha });
    }
    const newTree = await ghFetch("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
    const n = Object.keys(pending).length;
    const msg = `Update catalogue from admin${n ? ` (+${n} logo file${n > 1 ? "s" : ""})` : ""}`;
    const newCommit = await ghFetch("/git/commits", { method: "POST", body: JSON.stringify({ message: msg, tree: newTree.sha, parents: [head] }) });
    await ghFetch(`/git/refs/heads/${g.branch}`, { method: "PATCH", body: JSON.stringify({ sha: newCommit.sha }) });
    pending = {}; dirty = false;
    setStatus(st, `Saved as ${newCommit.sha.slice(0, 7)}. GitHub is now regenerating the photos and redeploying; allow a few minutes, then reload the store.`, "ok");
    setStatus("#status", "Saved", "ok"); toast("Saved to GitHub"); renderChecks();
  } catch (e) {
    setStatus(st, "Save failed: " + e.message, "err"); $("#saveTop").disabled = false; $("#saveMain").disabled = false; showTab("publish");
  }
}

boot();
