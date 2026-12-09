/* garment.js — interactive vector garments for Straight Goodz.
   Each garment is two SVG faces (front/back) inside a 3D stage. One shared
   requestAnimationFrame loop drives spring physics for every visible garment.
   Only `transform` is touched per frame, so everything stays on the compositor.

   Prints: a product lists prints per face, e.g.
     prints: { front: [{ place: "leftChest", logo: "raccoon" }], back: [{ place: "back", logo: "lockup" }] }
   Each shape defines the placement boxes it supports. */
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

  function palette(c, fabric) {
    const dark = lum(c) < 0.5;
    const sheen = fabric === "nylon" ? 1.6 : fabric === "leather" ? 1.3 : 1;
    return {
      base: c, dark,
      hi: lighten(c, (dark ? 0.14 : 0.07) * sheen),
      lo: darken(c, (dark ? 0.32 : 0.18)),
      rib: darken(c, dark ? 0.16 : 0.09),
      rib2: lighten(c, dark ? 0.08 : 0.0),
      line: dark ? "rgba(255,255,255,.13)" : "rgba(0,0,0,.16)",
      stitch: dark ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.2)",
      fold: dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.07)",
      inner: darken(c, 0.6),
      metal: dark ? "#b9b9b4" : "#6b6b66",
      sleeve: dark ? "#e8e3d6" : "#1c1c1e",
    };
  }

  /* Shared defs for a face: gradients, fabric noise, inner shadow. */
  function defs(p, u, fabric, clip) {
    const freq = fabric === "knit" ? ".35 1.6" : fabric === "fleece" ? ".7" : fabric === "nylon" ? "1.4" : ".95";
    const amt = fabric === "nylon" ? ".05" : fabric === "knit" ? ".16" : ".10";
    return `<defs>
      <linearGradient id="gb${u}" x1="0" y1="0" x2="1" y2="0.25"><stop offset="0" stop-color="${p.hi}"/><stop offset=".48" stop-color="${p.base}"/><stop offset="1" stop-color="${p.lo}"/></linearGradient>
      <linearGradient id="gs${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.base}"/><stop offset="1" stop-color="${p.lo}"/></linearGradient>
      <linearGradient id="gr${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.rib}"/><stop offset=".5" stop-color="${p.rib2}"/><stop offset="1" stop-color="${p.rib}"/></linearGradient>
      <radialGradient id="gh${u}" cx=".32" cy=".18" r=".75"><stop offset="0" stop-color="#fff" stop-opacity="${p.dark ? ".14" : ".22"}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <filter id="fn${u}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 ${amt} 0"/></filter>
      <filter id="fb${u}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
      <clipPath id="cp${u}"><path d="${clip}"/></clipPath>
      <pattern id="rb${u}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1.4" height="4" fill="rgba(0,0,0,.18)"/></pattern>
    </defs>`;
  }
  /* Texture + inner shadow over a body path. */
  function finish(p, u, clip) {
    return `<rect width="400" height="520" filter="url(#fn${u})" clip-path="url(#cp${u})"/>
      <path d="${clip}" fill="none" stroke="#000" stroke-width="22" opacity=".28" filter="url(#fb${u})" clip-path="url(#cp${u})"/>
      <path d="${clip}" fill="url(#gh${u})"/>`;
  }
  const folds = (p, d) => d.map(x => `<path d="${x}" fill="none" stroke="${p.fold}" stroke-width="2.2" stroke-linecap="round"/>`).join("");
  const stitch = (p, d) => `<path d="${d}" fill="none" stroke="${p.stitch}" stroke-width="1" stroke-dasharray="3 3"/>`;
  const rib = (p, u, d) => `<path d="${d}" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1"/><path d="${d}" fill="url(#rb${u})" opacity=".6"/>`;

  /* ---------- mannequin (400x520) ---------- */
  /* Every apparel piece is drawn on a matte dark figure: head, neck, torso, arms slightly away from the body. */
  const MAN = {
    defs: u => `<linearGradient id="mb${u}" x1="0" y1="0" x2="1" y2="0.2"><stop offset="0" stop-color="#303036"/><stop offset=".5" stop-color="#1e1e22"/><stop offset="1" stop-color="#0e0e10"/></linearGradient>
      <radialGradient id="mh${u}" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="#34343a"/><stop offset="1" stop-color="#121214"/></radialGradient>
      <linearGradient id="mf${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1c20"/><stop offset=".72" stop-color="#151518"/><stop offset="1" stop-color="#101012" stop-opacity="0"/></linearGradient>`,
    body: u => `<path d="M128 138 L94 252" fill="none" stroke="url(#mb${u})" stroke-width="40" stroke-linecap="round"/>
      <path d="M94 252 L86 386" fill="none" stroke="url(#mb${u})" stroke-width="30" stroke-linecap="round"/>
      <path d="M272 138 L306 252" fill="none" stroke="url(#mb${u})" stroke-width="40" stroke-linecap="round"/>
      <path d="M306 252 L314 386" fill="none" stroke="url(#mb${u})" stroke-width="30" stroke-linecap="round"/>
      <ellipse cx="85" cy="404" rx="13" ry="18" fill="url(#mh${u})" transform="rotate(4 85 404)"/><ellipse cx="315" cy="404" rx="13" ry="18" fill="url(#mh${u})" transform="rotate(-4 315 404)"/>
      <path d="M130 130 Q200 112 270 130 L276 240 Q272 330 262 380 L252 500 L148 500 L138 380 Q128 330 124 240 Z" fill="url(#mb${u})"/>
      <path d="M138 380 L252 380 L250 500 L150 500 Z" fill="url(#mf${u})"/>
      <path d="M196 392 L200 500 L204 392 Z" fill="#0c0c0e" opacity=".6"/>`,
    head: u => `<path d="M184 96 L216 96 L220 134 L180 134 Z" fill="#17171a"/><ellipse cx="200" cy="64" rx="34" ry="42" fill="url(#mh${u})"/>`,
    bust: u => `<path d="M60 520 Q70 420 174 400 L226 400 Q330 420 340 520 Z" fill="url(#mb${u})"/><path d="M178 330 L222 330 L226 404 L174 404 Z" fill="#17171a"/><ellipse cx="200" cy="262" rx="74" ry="86" fill="url(#mh${u})"/>`,
  };

  /* ---------- silhouettes, fitted to the figure ---------- */
  const B = {
    tee: "M122 130 L166 112 Q200 134 234 112 L278 130 L318 166 L304 226 L272 216 L270 356 L130 356 L128 216 L96 226 L82 166 Z",
    ls:  "M122 130 L166 112 Q200 134 234 112 L278 130 L318 164 L340 374 L300 382 L286 256 L270 244 L270 356 L130 356 L130 244 L114 256 L100 382 L60 374 L82 164 Z",
    hood:"M118 132 L166 114 Q200 136 234 114 L282 132 L322 166 L344 376 L304 384 L290 258 L272 246 L272 368 Q200 380 128 368 L128 246 L110 258 L96 384 L56 376 L78 166 Z",
    jack:"M118 134 L160 118 L186 112 L200 130 L214 112 L240 118 L282 134 L322 168 L344 378 L304 386 L290 260 L272 248 L272 368 L128 368 L128 248 L110 260 L96 386 L56 378 L78 168 Z",
    torso:"M128 134 L166 116 Q200 138 234 116 L272 134 L272 248 L272 368 L128 368 L128 248 Z",
    slR: "M272 134 L282 132 L322 168 L344 378 L304 386 L290 260 L272 248 Z",
    slL: "M128 134 L118 132 L78 168 L56 378 L96 386 L110 260 L128 248 Z",
  };
  const cuffR = "M304 386 L344 378 L342 356 L306 364 Z", cuffL = "M96 386 L56 378 L58 356 L94 364 Z";
  const hemCurve = "M128 360 Q200 372 272 360 L272 368 Q200 380 128 368 Z", hemFlat = "M128 358 L272 358 L272 368 L128 368 Z";
  const sleeves = (p, u) => `<path d="M290 258 L304 384 M110 258 L96 384" fill="none" stroke="${p.line}" stroke-width="1.5"/>${rib(p, u, cuffR)}${rib(p, u, cuffL)}`;
  const armShade = `<path d="M272 246 L290 258 L298 300 L272 306 Z" fill="rgba(0,0,0,.18)"/><path d="M128 246 L110 258 L102 300 L128 306 Z" fill="rgba(0,0,0,.12)"/>`;
  const sideShade = (x1, x2, y1, y2) => `<path d="M${x1} ${y1} L${x1} ${y2} L${x2} ${y2} L${x2} ${y1 + 14} Z" fill="rgba(0,0,0,.12)"/>`;
  const SLEEVE = { x: 300, y: 212, w: 20, h: 112, rot: 6 };

  /* front = figure + (behind head) + head + garment ; back = figure + head + garment */
  /* ghost: the garment alone, no figure (set per render by faceSVG from opts.ghost) */
  let ghostNow = false;
  const onBody = (u, garment, behindHead = "") => ghostNow ? `${MAN.defs(u)}${behindHead}${garment}` : `${MAN.defs(u)}${MAN.body(u)}${behindHead}${MAN.head(u)}${garment}`;
  const onBust = (u, garment) => ghostNow ? `${MAN.defs(u)}${garment}` : `${MAN.defs(u)}${MAN.bust(u)}${garment}`;

  const SHAPES = {
    tee: {
      fabric: "jersey", clip: B.tee,
      places: { front: { chest: { x: 150, y: 176, w: 100, h: 100 }, wide: { x: 138, y: 196, w: 124, h: 64 }, leftChest: { x: 226, y: 166, w: 34, h: 34 } },
                back: { back: { x: 142, y: 168, w: 116, h: 140 }, backNeck: { x: 186, y: 132, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.tee)}` + onBody(u, `
          <path d="${B.tee}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(130, 146, 216, 356)}
          <path d="M128 216 L96 226 M272 216 L304 226" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M166 112 Q200 152 234 112 Q200 142 166 112 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M168 118 Q200 150 232 118")}
          ${folds(p, ["M152 318 Q166 336 152 352", "M248 310 Q236 332 250 352"])}
          ${stitch(p, "M132 350 L268 350")}
          ${finish(p, u, B.tee)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.tee)}` + onBody(u, `
          <path d="${B.tee}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 270, 216, 356)}
          <path d="M128 216 L96 226 M272 216 L304 226" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M166 112 Q200 128 234 112 Q200 124 166 112 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${folds(p, ["M160 310 Q172 334 158 352"])}
          ${stitch(p, "M132 350 L268 350")}
          ${finish(p, u, B.tee)}`);
      },
    },
    longsleeve: {
      fabric: "jersey", clip: B.ls,
      places: { front: { chest: { x: 150, y: 176, w: 100, h: 100 }, wide: { x: 138, y: 196, w: 124, h: 64 }, leftChest: { x: 226, y: 166, w: 34, h: 34 }, sleeve: SLEEVE },
                back: { back: { x: 142, y: 168, w: 116, h: 140 }, backNeck: { x: 186, y: 132, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.ls)}` + onBody(u, `
          <path d="${B.ls}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(130, 146, 244, 356)}
          <path d="M270 244 L286 256 L294 300 L270 304 Z" fill="rgba(0,0,0,.18)"/><path d="M130 244 L114 256 L106 300 L130 304 Z" fill="rgba(0,0,0,.12)"/>
          <path d="M286 256 L300 382 M114 256 L100 382" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M300 382 L340 374 L338 356 L302 362 Z")}${rib(p, u, "M100 382 L60 374 L62 356 L98 362 Z")}
          <path d="M166 112 Q200 152 234 112 Q200 142 166 112 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${folds(p, ["M152 318 Q166 336 152 352", "M312 240 Q320 290 314 340"])}
          ${stitch(p, "M132 350 L268 350")}
          ${finish(p, u, B.ls)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.ls)}` + onBody(u, `
          <path d="${B.ls}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 270, 244, 356)}
          <path d="M286 256 L300 382 M114 256 L100 382" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M300 382 L340 374 L338 356 L302 362 Z")}${rib(p, u, "M100 382 L60 374 L62 356 L98 362 Z")}
          <path d="M166 112 Q200 128 234 112 Q200 124 166 112 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${folds(p, ["M160 310 Q172 334 158 352"])}
          ${finish(p, u, B.ls)}`);
      },
    },
    hoodie: {
      fabric: "fleece", clip: B.hood,
      places: { front: { chest: { x: 150, y: 202, w: 100, h: 86 }, wide: { x: 138, y: 214, w: 124, h: 60 }, leftChest: { x: 228, y: 188, w: 34, h: 34 }, sleeve: SLEEVE },
                back: { back: { x: 142, y: 180, w: 116, h: 140 }, backNeck: { x: 186, y: 168, w: 28, h: 28 } } },
      hoodBack(p, u) { return `<path d="M146 112 Q200 70 254 112 Q266 146 200 152 Q134 146 146 112 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>`; },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 246, 368)}${armShade}${sleeves(p, u)}
          <path d="M150 134 Q200 94 250 134 Q232 164 200 160 Q168 164 150 134 Z" fill="${p.inner}"/>
          <path d="M150 134 Q200 94 250 134" fill="none" stroke="url(#gr${u})" stroke-width="11" stroke-linecap="round"/>
          ${stitch(p, "M154 132 Q200 98 246 132")}
          <path d="M190 158 L186 200 M210 158 L214 200" stroke="${p.rib2}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="186" cy="202" r="3.2" fill="${p.metal}"/><circle cx="214" cy="202" r="3.2" fill="${p.metal}"/>
          <path d="M140 292 L260 292 L256 354 Q200 362 144 354 Z" fill="rgba(0,0,0,.07)" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M140 292 L160 304 L160 354 M260 292 L240 304 L240 354" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          ${stitch(p, "M146 298 L254 298")}
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M150 230 Q160 256 150 284", "M250 230 Q240 256 250 284"])}
          ${finish(p, u, B.hood)}`, this.hoodBack(p, u));
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 246, 368)}${armShade}${sleeves(p, u)}
          <path d="M146 118 Q200 84 254 118 Q266 160 200 170 Q134 160 146 118 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 92 L200 166" stroke="${p.line}" stroke-width="1.2"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M160 250 Q170 290 158 330", "M242 260 Q232 292 244 330"])}
          ${finish(p, u, B.hood)}`);
      },
    },
    zip: {
      fabric: "fleece", clip: B.hood,
      places: { front: { leftChest: { x: 224, y: 184, w: 36, h: 36 }, rightChest: { x: 140, y: 184, w: 36, h: 36 }, sleeve: SLEEVE },
                back: { back: { x: 142, y: 180, w: 116, h: 140 }, backNeck: { x: 186, y: 168, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 246, 368)}${armShade}${sleeves(p, u)}
          <path d="M150 134 Q200 94 250 134 Q232 164 200 160 Q168 164 150 134 Z" fill="${p.inner}"/>
          <path d="M150 134 Q200 94 250 134" fill="none" stroke="url(#gr${u})" stroke-width="11" stroke-linecap="round"/>
          <path d="M190 158 L186 200 M210 158 L214 200" stroke="${p.rib2}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="186" cy="202" r="3.2" fill="${p.metal}"/><circle cx="214" cy="202" r="3.2" fill="${p.metal}"/>
          <path d="M140 292 L192 292 L192 354 Q164 360 144 354 Z M260 292 L208 292 L208 354 Q236 360 256 354 Z" fill="rgba(0,0,0,.07)" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M140 292 L160 304 L160 354 M260 292 L240 304 L240 354" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          <path d="M194 160 L194 362 M206 160 L206 362" stroke="${p.rib}" stroke-width="4"/>
          <path d="M200 162 L200 362" stroke="${p.metal}" stroke-width="2.2" stroke-dasharray="2 1.5"/>
          <rect x="195" y="162" width="10" height="14" rx="2" fill="${p.metal}"/><rect x="197.5" y="176" width="5" height="12" rx="2" fill="${p.metal}"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M150 230 Q160 256 150 284", "M250 230 Q240 256 250 284"])}
          ${finish(p, u, B.hood)}`, SHAPES.hoodie.hoodBack(p, u));
      },
      back(p, u) { return SHAPES.hoodie.back.call(this, p, u); },
    },
    crew: {
      fabric: "fleece", clip: B.hood,
      places: { front: { chest: { x: 150, y: 180, w: 100, h: 100 }, wide: { x: 138, y: 198, w: 124, h: 64 }, leftChest: { x: 228, y: 168, w: 34, h: 34 }, sleeve: SLEEVE },
                back: { back: { x: 142, y: 170, w: 116, h: 140 }, backNeck: { x: 186, y: 134, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 246, 368)}${armShade}${sleeves(p, u)}
          ${rib(p, u, "M166 114 Q200 154 234 114 Q200 142 166 114 Z")}
          <path d="M196 144 L200 154 L204 144" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M152 300 Q168 326 152 352", "M248 296 Q234 322 250 352"])}
          ${finish(p, u, B.hood)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 246, 368)}${armShade}${sleeves(p, u)}
          ${rib(p, u, "M166 114 Q200 130 234 114 Q200 126 166 114 Z")}
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M160 300 Q176 326 160 352"])}
          ${finish(p, u, B.hood)}`);
      },
    },
    sweater: {
      fabric: "knit", clip: B.hood,
      places: { front: { chest: { x: 154, y: 186, w: 92, h: 90 }, wide: { x: 140, y: 200, w: 120, h: 58 }, leftChest: { x: 228, y: 170, w: 34, h: 34 } },
                back: { back: { x: 146, y: 174, w: 108, h: 130 }, backNeck: { x: 186, y: 136, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 246, 368)}${armShade}
          <path d="M290 258 L304 384 M110 258 L96 384" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M304 388 L344 380 L340 350 L308 358 Z")}${rib(p, u, "M96 388 L56 380 L60 350 L92 358 Z")}
          ${rib(p, u, "M166 114 Q200 160 234 114 Q200 146 166 114 Z")}
          ${rib(p, u, "M128 350 Q200 362 272 350 L272 368 Q200 380 128 368 Z")}
          ${folds(p, ["M152 300 Q168 326 152 348", "M248 296 Q234 322 250 348"])}
          ${finish(p, u, B.hood)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}` + onBody(u, `
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 246, 368)}${armShade}
          <path d="M290 258 L304 384 M110 258 L96 384" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M304 388 L344 380 L340 350 L308 358 Z")}${rib(p, u, "M96 388 L56 380 L60 350 L92 358 Z")}
          ${rib(p, u, "M166 114 Q200 134 234 114 Q200 128 166 114 Z")}
          ${rib(p, u, "M128 350 Q200 362 272 350 L272 368 Q200 380 128 368 Z")}
          ${finish(p, u, B.hood)}`);
      },
    },
    coach: {
      fabric: "nylon", clip: B.jack,
      places: { front: { leftChest: { x: 224, y: 178, w: 36, h: 36 }, rightChest: { x: 140, y: 178, w: 36, h: 36 }, sleeve: { x: 300, y: 220, w: 20, h: 106, rot: 6 } },
                back: { back: { x: 142, y: 176, w: 116, h: 140 }, backNeck: { x: 186, y: 142, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}` + onBody(u, `
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 248, 368)}${armShade}
          <path d="M290 260 L304 386 M110 260 L96 386" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, cuffR)}${rib(p, u, cuffL)}${rib(p, u, hemFlat)}
          <path d="M160 118 L186 112 L200 130 L176 148 Z M240 118 L214 112 L200 130 L224 148 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 118 Q200 102 240 118" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 130 L200 358" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M206 134 L206 356")}
          ${[166, 210, 254, 298, 342].map(y => `<circle cx="200" cy="${y}" r="4" fill="${p.metal}"/><circle cx="200" cy="${y}" r="1.6" fill="${p.inner}"/>`).join("")}
          <path d="M138 290 L158 340 M262 290 L242 340" fill="none" stroke="${p.line}" stroke-width="2.5"/>
          ${folds(p, ["M150 214 Q160 254 148 290", "M250 214 Q240 254 252 290"])}
          ${finish(p, u, B.jack)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}` + onBody(u, `
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 248, 368)}${armShade}
          <path d="M290 260 L304 386 M110 260 L96 386" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, cuffR)}${rib(p, u, cuffL)}${rib(p, u, hemFlat)}
          <path d="M160 118 Q200 134 240 118 L240 132 Q200 148 160 132 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M134 156 L266 156")}
          ${folds(p, ["M160 270 Q170 310 158 350"])}
          ${finish(p, u, B.jack)}`);
      },
    },
    varsity: {
      fabric: "wool", clip: B.jack,
      places: { front: { leftChest: { x: 220, y: 174, w: 42, h: 42 }, rightChest: { x: 138, y: 174, w: 42, h: 42 } },
                back: { back: { x: 142, y: 176, w: 116, h: 140 }, backNeck: { x: 186, y: 142, w: 28, h: 28 } } },
      sleeveDefs(p, u) {
        const s = p.sleeve, sl = lighten(s, 0.12), sd = darken(s, 0.22);
        return `<linearGradient id="gv${u}" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${sl}"/><stop offset=".5" stop-color="${s}"/><stop offset="1" stop-color="${sd}"/></linearGradient>`;
      },
      front(p, u) {
        const acc = p.dark ? "#f0ece0" : "#1a1a1c";
        return `${defs(p, u, this.fabric, B.jack)}${this.sleeveDefs(p, u)}` + onBody(u, `
          <path d="${B.slR}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/><path d="${B.slL}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${B.torso}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 248, 368)}
          <path d="M272 248 L290 260 L298 300 L272 306 Z" fill="rgba(0,0,0,.16)"/><path d="M128 248 L110 260 L102 300 L128 306 Z" fill="rgba(0,0,0,.12)"/>
          ${rib(p, u, cuffR)}<path d="M307 372 L343 365 M309 380 L344 373" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, cuffL)}<path d="M93 372 L57 365 M91 380 L56 373" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M128 352 L272 352 L272 368 L128 368 Z")}<path d="M128 357 L272 357 M128 363 L272 363" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M166 116 Q200 152 234 116 Q200 140 166 116 Z")}<path d="M170 122 Q200 144 230 122" fill="none" stroke="${acc}" stroke-width="2.5"/>
          <path d="M200 138 L200 352" stroke="${p.line}" stroke-width="1.5"/>
          ${[168, 210, 252, 294, 336].map(y => `<circle cx="200" cy="${y}" r="4" fill="${p.metal}"/>`).join("")}
          <path d="M138 294 L160 336 M262 294 L240 336" fill="none" stroke="${p.line}" stroke-width="2.5"/>
          ${finish(p, u, B.jack)}`);
      },
      back(p, u) {
        const acc = p.dark ? "#f0ece0" : "#1a1a1c";
        return `${defs(p, u, this.fabric, B.jack)}${this.sleeveDefs(p, u)}` + onBody(u, `
          <path d="${B.slR}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/><path d="${B.slL}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${B.torso}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 248, 368)}
          ${rib(p, u, cuffR)}<path d="M307 372 L343 365 M309 380 L344 373" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, cuffL)}<path d="M93 372 L57 365 M91 380 L56 373" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M128 352 L272 352 L272 368 L128 368 Z")}<path d="M128 357 L272 357 M128 363 L272 363" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M166 116 Q200 132 234 116 L234 128 Q200 144 166 128 Z")}
          ${finish(p, u, B.jack)}`);
      },
    },
    bomber: {
      fabric: "nylon", clip: B.jack,
      places: { front: { leftChest: { x: 224, y: 180, w: 36, h: 36 }, rightChest: { x: 140, y: 180, w: 36, h: 36 }, sleeve: { x: 300, y: 222, w: 20, h: 100, rot: 6 } },
                back: { back: { x: 142, y: 176, w: 116, h: 140 }, backNeck: { x: 186, y: 142, w: 28, h: 28 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}` + onBody(u, `
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(128, 146, 248, 368)}${armShade}
          <path d="M290 260 L304 386 M110 260 L96 386" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M304 388 L344 380 L340 352 L308 360 Z")}${rib(p, u, "M96 388 L56 380 L60 352 L92 360 Z")}
          ${rib(p, u, "M128 350 L272 350 L272 368 L128 368 Z")}
          ${rib(p, u, "M160 118 L186 112 L200 130 L214 112 L240 118 L240 134 Q200 152 160 134 Z")}
          <path d="M194 132 L194 350 M206 132 L206 350" stroke="${p.rib}" stroke-width="4"/>
          <path d="M200 134 L200 350" stroke="${p.metal}" stroke-width="2.2" stroke-dasharray="2 1.5"/>
          <rect x="195" y="136" width="10" height="14" rx="2" fill="${p.metal}"/>
          <path d="M134 292 L166 292 L170 304 L138 304 Z M266 292 L234 292 L230 304 L262 304 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="72" y="218" width="28" height="38" rx="3" fill="none" stroke="${p.line}" stroke-width="1.5" transform="rotate(10 86 237)"/>
          ${folds(p, ["M150 214 Q160 254 148 290", "M250 214 Q240 254 252 290", "M314 250 Q322 290 316 330"])}
          ${finish(p, u, B.jack)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}` + onBody(u, `
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(254, 272, 248, 368)}${armShade}
          <path d="M290 260 L304 386 M110 260 L96 386" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M304 388 L344 380 L340 352 L308 360 Z")}${rib(p, u, "M96 388 L56 380 L60 352 L92 360 Z")}
          ${rib(p, u, "M128 350 L272 350 L272 368 L128 368 Z")}
          ${rib(p, u, "M160 118 Q200 134 240 118 L240 134 Q200 152 160 134 Z")}
          ${folds(p, ["M160 270 Q170 310 158 350"])}
          ${finish(p, u, B.jack)}`);
      },
    },
    cap: {
      fabric: "jersey", clip: "M122 252 Q122 148 200 148 Q278 148 278 252 Z",
      places: { front: { chest: { x: 164, y: 178, w: 72, h: 60 }, wide: { x: 150, y: 190, w: 100, h: 42 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}` + onBust(u, `
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 148 L200 252 M160 160 Q160 206 154 252 M240 160 Q240 206 246 252" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M132 246 L268 246")}
          <path d="M112 252 L288 252 Q306 268 314 290 Q260 310 200 310 Q140 310 86 290 Q94 268 112 252 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M112 252 L288 252" stroke="${p.line}" stroke-width="2"/>
          <circle cx="200" cy="150" r="5" fill="${p.rib}"/>
          ${finish(p, u, this.clip)}`);
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}` + onBust(u, `
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 148 L200 252 M160 160 Q160 206 154 252 M240 160 Q240 206 246 252" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M170 252 Q200 228 230 252 Z" fill="${p.inner}"/>
          <path d="M122 252 L278 252 L274 268 L126 268 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="172" y="256" width="56" height="9" fill="${p.rib}"/><rect x="212" y="253" width="9" height="15" fill="#b8a46b"/>
          <circle cx="200" cy="150" r="5" fill="${p.rib}"/>
          ${finish(p, u, this.clip)}`);
      },
    },
    beanie: {
      fabric: "knit", clip: "M118 262 Q118 128 200 128 Q282 128 282 262 Z",
      places: { front: { chest: { x: 168, y: 240, w: 64, h: 40 }, wide: { x: 150, y: 244, w: 100, h: 32 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}` + onBust(u, `
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${this.clip}" fill="url(#rb${u})" opacity=".5"/>
          ${rib(p, u, "M110 230 L290 230 L290 290 Q200 304 110 290 Z")}
          <path d="M110 230 L290 230" stroke="${p.line}" stroke-width="2"/>
                    ${finish(p, u, this.clip)}`);
      },
      back(p, u) { return this.front(p, u); },
    },
    tote: {
      fabric: "canvas", clip: "M104 188 h192 v222 h-192 Z",
      places: { front: { chest: { x: 128, y: 230, w: 144, h: 140 }, wide: { x: 114, y: 260, w: 172, h: 84 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <path d="M150 130 Q150 100 200 100 Q250 100 250 130 L250 190" fill="none" stroke="${p.lo}" stroke-width="10" stroke-linecap="round"/>
          <path d="M160 130 Q160 110 200 110 Q240 110 240 130 L240 190" fill="none" stroke="${p.base}" stroke-width="5" stroke-linecap="round"/>
          <rect x="104" y="188" width="192" height="222" rx="6" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M110 196 L290 196")}
          ${folds(p, ["M120 360 Q140 390 118 404", "M282 350 Q262 378 284 404"])}
          ${finish(p, u, this.clip)}`;
      },
      back(p, u) { return this.front(p, u); },
    },
    sticker: {
      fabric: "nylon", clip: "M106 166 h188 v188 h-188 Z",
      places: { front: { chest: { x: 126, y: 186, w: 148, h: 148 }, wide: { x: 112, y: 210, w: 176, h: 100 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <rect x="92" y="152" width="216" height="216" rx="36" fill="#f6f6f3" stroke="#d5d5d0" stroke-width="3"/>
          <rect x="106" y="166" width="188" height="188" rx="28" fill="url(#gb${u})"/>
          <rect x="106" y="166" width="188" height="188" rx="28" fill="url(#gh${u})"/>`;
      },
      back() {
        return `<rect x="92" y="152" width="216" height="216" rx="36" fill="#e6e3d8" stroke="#cfcbbd" stroke-width="3"/>
          <path d="M92 260 L308 260" stroke="#cfcbbd" stroke-width="2" stroke-dasharray="6 6"/>
          <text x="200" y="250" text-anchor="middle" font-family="Barlow Condensed,Impact,sans-serif" font-weight="800" font-size="22" fill="#9a9686">PEEL HERE</text>`;
      },
    },
  };

  function printTag(box, src) {
    if (!box || !src) return "";
    const t = box.rot ? ` transform="rotate(${box.rot} ${box.x + box.w / 2} ${box.y + box.h / 2})"` : "";
    const o = box.opacity != null ? ` opacity="${box.opacity}"` : "";
    return `<image class="print" href="${src}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid meet"${t}${o}/>`;
  }

  function faceSVG(opts, side, uid) {
    ghostNow = !!opts.ghost;
    const s = SHAPES[opts.type] || SHAPES.tee;
    const p = palette(opts.colour, s.fabric);
    const u = uid + side[0];
    const places = s.places[side] || {};
    const prints = (opts.prints && opts.prints[side]) || [];
    const art = prints.map(pr => {
      let box = places[pr.place];
      if (pr.place === "chest" && pr.wide && places.wide) box = places.wide;
      if (!box) return "";
      if (pr.scale) { const w = box.w * pr.scale, h = box.h * pr.scale; box = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, rot: box.rot }; }
      if (pr.opacity != null) box = Object.assign({}, box, { opacity: pr.opacity });
      return printTag(box, pr.src);
    }).join("");
    return `<svg viewBox="0 0 400 520" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ""}">${s[side](p, u)}${art}</svg>`;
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
      this.opts = Object.assign({ type: "tee", colour: "#141416", prints: {}, mode: "drag", idle: true, label: "" }, opts);
      this.rx = 0; this.ry = 0; this.vx = 0; this.vy = 0;
      this.spin = false; this.drag = null; this.hover = null; this.visible = false; this.lastT = ""; this.turns = 0;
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
    showBack() { if (this.turns % 2 === 0) this.turns += 1; wake(); }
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
        this.drag = { x: e.clientX, y: e.clientY, ry: this.ry, rx: this.rx, lx: e.clientX, lt: performance.now(), v: 0 };
        this.spin = false; this.vy = 0; el.classList.add("is-drag", "is-used"); wake();
      });
      el.addEventListener("pointermove", e => {
        const d = this.drag; if (!d) return;
        const now = performance.now(), dt = Math.max(1, now - d.lt);
        d.v = (e.clientX - d.lx) / dt * 16.667 * 0.6; d.lx = e.clientX; d.lt = now;
        this.ry = d.ry + (e.clientX - d.x) * 0.6;
        this.rx = Math.max(-28, Math.min(28, d.rx - (e.clientY - d.y) * 0.25));
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) el.dataset.dragged = "1";
      });
      const up = () => {
        const d = this.drag; if (!d) return;
        this.drag = null; el.classList.remove("is-drag");
        if (performance.now() - d.lt > 80) d.v = 0;
        if (Math.abs(d.v) > 1.2) { this.spin = true; this.vy = Math.max(-40, Math.min(40, d.v)); }
        else { this.turns = Math.round(this.ry / 180); this.spin = false; }
        wake();
        setTimeout(() => { delete el.dataset.dragged; }, 0);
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
  Garment.wake = wake;
  Garment.svg = (opts, side = "front") => faceSVG(Object.assign({ type: "tee", colour: "#141416", prints: {} }, opts), side, "s" + (++UID));
  window.Garment = Garment;
})();
