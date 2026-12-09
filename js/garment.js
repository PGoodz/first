/* garment.js — interactive vector garments for Straight Goodz.
   Each garment is two SVG faces (front/back) inside a 3D stage. One shared
   requestAnimationFrame loop drives spring physics for every visible garment.
   Only `transform` is touched per frame, so everything stays on the compositor. */
(function () {
  "use strict";

  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  let UID = 0;

  /* ---------- colour helpers ---------- */
  function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex([r, g, b]) { return "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
  function mix(hex, to, t) { const a = hexToRgb(hex), b = hexToRgb(to); return rgbToHex(a.map((v, i) => v + (b[i] - v) * t)); }
  const lighten = (h, t) => mix(h, "#ffffff", t);
  const darken = (h, t) => mix(h, "#000000", t);
  function lum(hex) { const [r, g, b] = hexToRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }

  /* ---------- garment shapes (400x400 box) ---------- */
  /* Each returns SVG markup. `c` = base colour, `p` = palette derived from it, `u` = uid for gradient ids. */
  function palette(c) {
    const dark = lum(c) < 0.5;
    return {
      base: c,
      hi: lighten(c, dark ? 0.16 : 0.08),
      lo: darken(c, dark ? 0.30 : 0.16),
      rib: darken(c, dark ? 0.18 : 0.10),
      line: dark ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.18)",
      fold: dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.08)",
      inner: darken(c, 0.55),
    };
  }
  function defs(p, u) {
    return `<defs>
      <linearGradient id="gb${u}" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${p.hi}"/><stop offset=".45" stop-color="${p.base}"/><stop offset="1" stop-color="${p.lo}"/></linearGradient>
      <linearGradient id="gs${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.base}"/><stop offset="1" stop-color="${p.lo}"/></linearGradient>
      <radialGradient id="gh${u}" cx=".35" cy=".2" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>`;
  }
  const folds = (p, d) => d.map(x => `<path d="${x}" fill="none" stroke="${p.fold}" stroke-width="2" stroke-linecap="round"/>`).join("");

  const SHAPES = {
    tee: {
      body: "M118 78 L160 58 Q200 84 240 58 L282 78 L322 128 L278 150 L270 136 L270 342 L130 342 L130 136 L122 150 L78 128 Z",
      front(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M130 136 L130 342 L146 342 L144 150 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M130 136 L122 150 M270 136 L278 150" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 58 Q200 100 240 58 Q200 92 160 58 Z" fill="${p.rib}" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 58 Q200 104 240 58" fill="none" stroke="${p.line}" stroke-width="1"/>
          ${folds(p, ["M150 300 Q165 322 150 338", "M252 290 Q238 316 254 338", "M200 330 Q210 336 222 332"])}
          <path d="M131 334 L269 334" stroke="${p.line}" stroke-width="1"/>`;
      },
      back(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M270 136 L270 342 L254 342 L256 150 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M130 136 L122 150 M270 136 L278 150" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 58 Q200 78 240 58 Q200 72 160 58 Z" fill="${p.rib}" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="192" y="74" width="16" height="9" fill="rgba(255,255,255,.35)"/>
          ${folds(p, ["M160 290 Q172 318 158 338", "M242 300 Q230 322 244 338"])}
          <path d="M131 334 L269 334" stroke="${p.line}" stroke-width="1"/>`;
      },
      print: { x: 140, y: 150, w: 120, h: 120 }, wide: { x: 128, y: 170, w: 144, h: 76 }, backPrint: { x: 182, y: 96, w: 36, h: 36 },
    },
    crew: {
      body: "M118 80 L164 60 Q200 80 236 60 L282 80 L330 190 L292 204 L276 170 L276 330 Q200 344 124 330 L124 170 L108 204 L70 190 Z",
      front(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M124 170 L124 330 Q132 332 140 333 L140 178 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M276 170 L292 204 M124 170 L108 204" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M164 60 Q200 96 236 60 Q200 86 164 60 Z" fill="${p.rib}" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M124 322 Q200 338 276 322 L276 330 Q200 344 124 330 Z" fill="${p.rib}"/>
          <path d="M292 204 L302 200 L310 220 L300 224 Z M108 204 L98 200 L90 220 L100 224 Z" fill="${p.rib}"/>
          ${folds(p, ["M150 280 Q168 306 152 328", "M250 276 Q234 300 250 326"])}`;
      },
      back(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M276 170 L276 330 Q268 332 260 333 L260 178 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M276 170 L292 204 M124 170 L108 204" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M164 60 Q200 76 236 60 Q200 72 164 60 Z" fill="${p.rib}" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M124 322 Q200 338 276 322 L276 330 Q200 344 124 330 Z" fill="${p.rib}"/>
          ${folds(p, ["M160 280 Q176 306 160 328"])}`;
      },
      print: { x: 140, y: 150, w: 120, h: 112 }, wide: { x: 128, y: 170, w: 144, h: 76 }, backPrint: { x: 182, y: 92, w: 36, h: 36 },
    },
    hoodie: {
      body: "M112 96 L150 70 Q200 40 250 70 L288 96 L338 206 L296 222 L280 190 L280 336 Q200 352 120 336 L120 190 L104 222 L62 206 Z",
      front(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M120 190 L120 336 Q130 338 138 339 L138 196 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M280 190 L296 222 M120 190 L104 222" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M156 92 Q200 46 244 92 Q222 112 200 108 Q178 112 156 92 Z" fill="${p.inner}" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M150 96 Q200 40 250 96 Q245 100 240 102 Q200 56 160 102 Q155 100 150 96 Z" fill="${p.rib}"/>
          <path d="M190 108 L186 152 M210 108 L214 152" stroke="${p.rib}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="186" cy="154" r="3" fill="${p.inner}"/><circle cx="214" cy="154" r="3" fill="${p.inner}"/>
          <path d="M140 262 L260 262 L256 322 L144 322 Z" fill="rgba(0,0,0,.08)" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M140 262 L160 272 L160 322 M260 262 L240 272 L240 322" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          <path d="M120 328 Q200 344 280 328 L280 336 Q200 352 120 336 Z" fill="${p.rib}"/>
          <path d="M296 222 L308 218 L318 240 L306 244 Z M104 222 L92 218 L82 240 L94 244 Z" fill="${p.rib}"/>
          ${folds(p, ["M150 200 Q160 230 150 256", "M250 200 Q240 230 250 256"])}`;
      },
      back(p, u) {
        return `${defs(p, u)}
          <path d="${this.body}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="${this.body}" fill="url(#gh${u})"/>
          <path d="M280 190 L280 336 Q270 338 262 339 L262 196 Z" fill="rgba(0,0,0,.10)"/>
          <path d="M280 190 L296 222 M120 190 L104 222" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M146 80 Q200 20 254 80 Q262 108 200 122 Q138 108 146 80 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 30 L200 118" stroke="${p.line}" stroke-width="1.2"/>
          <path d="M120 328 Q200 344 280 328 L280 336 Q200 352 120 336 Z" fill="${p.rib}"/>
          <path d="M296 222 L308 218 L318 240 L306 244 Z M104 222 L92 218 L82 240 L94 244 Z" fill="${p.rib}"/>
          ${folds(p, ["M160 220 Q170 260 158 300", "M242 230 Q232 262 244 300"])}`;
      },
      print: { x: 144, y: 160, w: 112, h: 98 }, wide: { x: 130, y: 172, w: 140, h: 70 }, backPrint: { x: 182, y: 132, w: 36, h: 36 },
    },
    cap: {
      front(p, u) {
        return `${defs(p, u)}
          <path d="M96 232 Q96 110 200 110 Q304 110 304 232 Z" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M96 232 Q96 110 200 110 Q304 110 304 232 Z" fill="url(#gh${u})"/>
          <path d="M200 110 L200 232 M148 124 Q150 170 142 232 M252 124 Q250 170 258 232" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M86 232 L314 232 Q330 250 340 268 Q280 290 200 290 Q120 290 60 268 Q70 250 86 232 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M86 232 L314 232" stroke="${p.line}" stroke-width="2"/>
          <circle cx="200" cy="112" r="6" fill="${p.rib}"/>`;
      },
      back(p, u) {
        return `${defs(p, u)}
          <path d="M96 232 Q96 110 200 110 Q304 110 304 232 Z" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M96 232 Q96 110 200 110 Q304 110 304 232 Z" fill="url(#gh${u})"/>
          <path d="M200 110 L200 232 M148 124 Q150 170 142 232 M252 124 Q250 170 258 232" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 232 Q200 200 240 232 Z" fill="${p.inner}"/>
          <path d="M96 232 L304 232 L300 250 L100 250 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="166" y="236" width="68" height="10" fill="${p.rib}"/><rect x="214" y="233" width="10" height="16" fill="#b8a46b"/>
          <circle cx="200" cy="112" r="6" fill="${p.rib}"/>`;
      },
      print: { x: 158, y: 150, w: 84, h: 66 }, wide: { x: 146, y: 160, w: 108, h: 48 }, backPrint: null,
    },
    tote: {
      front(p, u) {
        return `${defs(p, u)}
          <path d="M150 70 Q150 40 200 40 Q250 40 250 70 L250 130" fill="none" stroke="${p.lo}" stroke-width="10" stroke-linecap="round"/>
          <path d="M160 70 Q160 50 200 50 Q240 50 240 70 L240 130" fill="none" stroke="${p.base}" stroke-width="5" stroke-linecap="round"/>
          <rect x="104" y="128" width="192" height="222" rx="6" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="104" y="128" width="192" height="222" rx="6" fill="url(#gh${u})"/>
          <path d="M104 134 L296 134" stroke="${p.line}" stroke-width="1"/>
          ${folds(p, ["M120 300 Q140 330 118 344", "M282 290 Q262 318 284 344"])}`;
      },
      back(p, u) { return this.front(p, u); },
      print: { x: 128, y: 170, w: 144, h: 140 }, wide: { x: 114, y: 200, w: 172, h: 84 }, backPrint: null,
    },
    sticker: {
      front(p, u) {
        return `${defs(p, u)}
          <rect x="92" y="92" width="216" height="216" rx="36" fill="#f6f6f3" stroke="#d5d5d0" stroke-width="3"/>
          <rect x="106" y="106" width="188" height="188" rx="28" fill="url(#gb${u})"/>
          <rect x="106" y="106" width="188" height="188" rx="28" fill="url(#gh${u})"/>`;
      },
      back() {
        return `<rect x="92" y="92" width="216" height="216" rx="36" fill="#e6e3d8" stroke="#cfcbbd" stroke-width="3"/>
          <path d="M92 200 L308 200" stroke="#cfcbbd" stroke-width="2" stroke-dasharray="6 6"/>
          <text x="200" y="190" text-anchor="middle" font-family="Barlow Condensed,Impact,sans-serif" font-weight="800" font-size="22" fill="#9a9686">PEEL HERE</text>`;
      },
      print: { x: 126, y: 126, w: 148, h: 148 }, wide: { x: 112, y: 150, w: 176, h: 100 }, backPrint: null,
    },
  };

  function printTag(box, src) {
    if (!box || !src) return "";
    return `<image class="print" href="${src}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  function faceSVG(opts, side, uid) {
    const s = SHAPES[opts.type] || SHAPES.tee;
    const p = palette(opts.colour);
    const u = uid + side[0];
    const art = side === "front"
      ? printTag(opts.wide && s.wide ? s.wide : s.print, opts.logo)
      : printTag(s.backPrint, opts.backLogo);
    return `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ""}">${s[side](p, u)}${art}</svg>`;
  }

  /* ---------- the engine ---------- */
  const registry = new Set();
  let raf = null, last = 0;

  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const g = e.target.__garment; if (!g) continue;
      g.visible = e.isIntersecting;
      if (g.visible) wake();
    }
  }, { rootMargin: "80px" });

  function wake() { if (raf == null) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function loop(now) {
    const dt = Math.min(48, now - last) / 16.667; last = now;
    let busy = false;
    for (const g of registry) { if (g.visible && g.step(dt, now)) busy = true; }
    raf = busy ? requestAnimationFrame(loop) : null;
  }

  class Garment {
    constructor(el, opts) {
      this.el = el; this.uid = "g" + (++UID);
      this.opts = Object.assign({ type: "tee", colour: "#141416", logo: "", backLogo: "", wide: false, mode: "drag", idle: true, label: "" }, opts);
      this.rx = 0; this.ry = 0; this.vx = 0; this.vy = 0;
      this.tRy = 0; this.tRx = 0; this.spin = false; this.drag = null; this.hover = null; this.visible = false; this.lastT = ""; this.turns = 0;
      el.classList.add("g3d");
      el.innerHTML = `<div class="g3d-shadow"></div><div class="g3d-stage"><div class="g3d-face g3d-front"></div><div class="g3d-face g3d-back"></div></div>`;
      this.stage = el.querySelector(".g3d-stage"); this.shadow = el.querySelector(".g3d-shadow");
      this.front = el.querySelector(".g3d-front"); this.back = el.querySelector(".g3d-back");
      el.__garment = this;
      this.render();
      this.bind();
      registry.add(this); io.observe(el);
    }
    render() {
      this.front.innerHTML = faceSVG(this.opts, "front", this.uid);
      this.back.innerHTML = faceSVG(this.opts, "back", this.uid);
    }
    set(opts) { Object.assign(this.opts, opts); this.render(); wake(); }
    flip() { this.turns += 1; this.spin = false; this.el.classList.add("is-used"); wake(); }
    showFront() { if (this.turns % 2) this.turns += 1; wake(); }
    get flipped() { return (this.turns % 2) !== 0; }
    destroy() { registry.delete(this); io.unobserve(this.el); this.el.__garment = null; }

    bind() {
      const el = this.el, m = this.opts.mode;
      if (m === "none") return;
      if (FINE) {
        el.addEventListener("pointermove", e => {
          if (this.drag) return;
          const r = el.getBoundingClientRect();
          this.hover = { x: (e.clientX - r.left) / r.width - .5, y: (e.clientY - r.top) / r.height - .5 };
          wake();
        });
        el.addEventListener("pointerleave", () => { this.hover = null; wake(); });
      }
      if (m !== "drag") return;
      el.addEventListener("pointerdown", e => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        el.setPointerCapture(e.pointerId);
        this.drag = { x: e.clientX, y: e.clientY, ry: this.ry, rx: this.rx, lx: e.clientX, lt: performance.now(), v: 0, moved: false };
        this.spin = false; this.vy = 0; el.classList.add("is-drag", "is-used"); wake();
      });
      el.addEventListener("pointermove", e => {
        const d = this.drag; if (!d) return;
        const now = performance.now(), dt = Math.max(1, now - d.lt);
        d.v = (e.clientX - d.lx) / dt * 16.667 * 0.6; d.lx = e.clientX; d.lt = now;
        if (Math.abs(e.clientX - d.x) > 4 || Math.abs(e.clientY - d.y) > 4) d.moved = true;
        this.ry = d.ry + (e.clientX - d.x) * 0.6;
        this.rx = Math.max(-28, Math.min(28, d.rx - (e.clientY - d.y) * 0.25));
      });
      const up = e => {
        const d = this.drag; if (!d) return;
        this.drag = null; el.classList.remove("is-drag");
        if (performance.now() - d.lt > 80) d.v = 0;
        if (Math.abs(d.v) > 1.2) { this.spin = true; this.vy = Math.max(-40, Math.min(40, d.v)); }
        else { this.turns = Math.round(this.ry / 180); this.spin = false; }
        wake();
      };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      el.addEventListener("dragstart", e => e.preventDefault());
    }

    step(dt, now) {
      if (this.drag) { this.apply(); return true; }
      let moving = false;
      if (this.spin) {
        this.ry += this.vy * dt; this.vy *= Math.pow(0.965, dt);
        if (Math.abs(this.vy) < 0.6) { this.spin = false; this.turns = Math.round(this.ry / 180); }
        this.rx += (0 - this.rx) * 0.12 * dt; moving = true;
      } else {
        const t = now / 1000;
        const idle = this.opts.idle && !REDUCE && !this.hover;
        let tRy = this.turns * 180, tRx = 0;
        if (this.hover) { tRy += this.hover.x * 26; tRx = -this.hover.y * 18; }
        else if (idle) { tRy += Math.sin(t * 0.9 + UID) * 6; tRx = Math.sin(t * 0.6) * 2.5; }
        const k = 0.085, dmp = Math.pow(0.80, dt);
        this.vy += (tRy - this.ry) * k * dt; this.vy *= dmp; this.ry += this.vy * dt;
        this.vx += (tRx - this.rx) * k * dt; this.vx *= dmp; this.rx += this.vx * dt;
        moving = idle || Math.abs(tRy - this.ry) > 0.05 || Math.abs(tRx - this.rx) > 0.05 || Math.abs(this.vy) > 0.02 || Math.abs(this.vx) > 0.02;
      }
      this.apply();
      return moving;
    }
    apply() {
      const rx = this.rx.toFixed(2), ry = this.ry.toFixed(2);
      const t = `rotateX(${rx}deg) rotateY(${ry}deg)`;
      if (t !== this.lastT) {
        this.stage.style.transform = t; this.lastT = t;
        const s = Math.sin(this.ry * Math.PI / 180);
        this.shadow.style.transform = `translateX(${(-s * 18).toFixed(1)}%) scaleX(${(0.75 + 0.25 * Math.abs(Math.cos(this.ry * Math.PI / 180))).toFixed(3)})`;
      }
    }
  }

  Garment.SHAPES = SHAPES;
  Garment.svg = opts => faceSVG(Object.assign({ type: "tee", colour: "#141416" }, opts), "front", "s" + (++UID));
  Garment.wake = wake;
  window.Garment = Garment;
})();
