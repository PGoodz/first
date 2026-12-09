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
    return `<rect width="400" height="400" filter="url(#fn${u})" clip-path="url(#cp${u})"/>
      <path d="${clip}" fill="none" stroke="#000" stroke-width="22" opacity=".28" filter="url(#fb${u})" clip-path="url(#cp${u})"/>
      <path d="${clip}" fill="url(#gh${u})"/>`;
  }
  const folds = (p, d) => d.map(x => `<path d="${x}" fill="none" stroke="${p.fold}" stroke-width="2.2" stroke-linecap="round"/>`).join("");
  const stitch = (p, d) => `<path d="${d}" fill="none" stroke="${p.stitch}" stroke-width="1" stroke-dasharray="3 3"/>`;
  const rib = (p, u, d) => `<path d="${d}" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1"/><path d="${d}" fill="url(#rb${u})" opacity=".6"/>`;

  /* ---------- silhouettes (400x400) ---------- */
  const B = {
    tee: "M112 86 L162 60 Q200 86 238 60 L288 86 L332 144 L284 168 L276 152 L276 340 L124 340 L124 152 L116 168 L68 144 Z",
    ls:  "M112 86 L162 60 Q200 86 238 60 L288 86 L344 132 L358 294 L318 300 L298 184 L276 192 L276 340 L124 340 L124 192 L102 184 L82 300 L42 294 L56 132 Z",
    hood:"M104 100 L150 72 Q200 44 250 72 L296 100 L352 162 L366 302 L324 310 L304 202 L286 208 L286 346 Q200 360 114 346 L114 208 L96 202 L76 310 L34 302 L48 162 Z",
    crew:"M104 100 L156 74 Q200 96 244 74 L296 100 L352 162 L366 302 L324 310 L304 202 L286 208 L286 346 Q200 360 114 346 L114 208 L96 202 L76 310 L34 302 L48 162 Z",
    jack:"M104 104 L150 82 L186 76 L200 96 L214 76 L250 82 L296 104 L352 166 L366 306 L324 314 L304 206 L286 212 L286 346 L114 346 L114 212 L96 206 L76 314 L34 306 L48 166 Z",
    torso:"M118 106 L156 84 Q200 104 244 84 L282 106 L286 212 L286 346 L114 346 L114 212 Z",
    slR: "M282 106 L296 104 L352 166 L366 306 L324 314 L304 206 L286 212 Z",
    slL: "M118 106 L104 104 L48 166 L34 306 L76 314 L96 206 L114 212 Z",
  };
  const cuffR = "M324 314 L366 306 L364 284 L326 292 Z", cuffL = "M76 314 L34 306 L36 284 L74 292 Z";
  const hemCurve = "M114 338 Q200 352 286 338 L286 346 Q200 360 114 346 Z", hemFlat = "M114 336 L286 336 L286 346 L114 346 Z";
  const sleeves = (p, u) => `<path d="M304 202 L324 310 M96 202 L76 310" fill="none" stroke="${p.line}" stroke-width="1.5"/>${rib(p, u, cuffR)}${rib(p, u, cuffL)}`;
  const armShade = `<path d="M286 208 L304 202 L312 250 L286 262 Z" fill="rgba(0,0,0,.16)"/><path d="M114 208 L96 202 L88 250 L114 262 Z" fill="rgba(0,0,0,.10)"/>`;
  const sideShade = (x1, x2, y1, y2) => `<path d="M${x1} ${y1} L${x1} ${y2} L${x2} ${y2} L${x2} ${y1 + 14} Z" fill="rgba(0,0,0,.10)"/>`;

  const SHAPES = {
    tee: {
      fabric: "jersey", clip: B.tee,
      places: { front: { chest: { x: 140, y: 150, w: 120, h: 120 }, wide: { x: 128, y: 166, w: 144, h: 76 }, leftChest: { x: 226, y: 142, w: 38, h: 38 } },
                back: { back: { x: 136, y: 140, w: 128, h: 150 }, backNeck: { x: 184, y: 94, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.tee)}
          <path d="${B.tee}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(124, 142, 152, 340)}
          <path d="M276 152 L284 168 M124 152 L116 168" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M162 60 Q200 104 238 60 Q200 94 162 60 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M164 66 Q200 102 236 66")}
          ${folds(p, ["M150 300 Q166 322 150 338", "M252 290 Q238 316 254 338", "M196 332 Q210 338 224 332"])}
          ${stitch(p, "M126 334 L274 334")}
          ${finish(p, u, B.tee)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.tee)}
          <path d="${B.tee}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(258, 276, 152, 340)}
          <path d="M276 152 L284 168 M124 152 L116 168" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M162 60 Q200 78 238 60 Q200 74 162 60 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="192" y="76" width="16" height="9" fill="rgba(255,255,255,.35)"/>
          ${folds(p, ["M160 290 Q172 318 158 338", "M242 300 Q230 322 244 338"])}
          ${stitch(p, "M126 334 L274 334")}
          ${finish(p, u, B.tee)}`;
      },
    },
    longsleeve: {
      fabric: "jersey", clip: B.ls,
      places: { front: { chest: { x: 144, y: 150, w: 112, h: 104 }, wide: { x: 132, y: 166, w: 136, h: 70 }, leftChest: { x: 226, y: 142, w: 38, h: 38 }, sleeve: { x: 318, y: 160, w: 22, h: 104, rot: 6 } },
                back: { back: { x: 136, y: 140, w: 128, h: 150 }, backNeck: { x: 184, y: 94, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.ls)}
          <path d="${B.ls}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(124, 142, 192, 340)}${armShade}
          <path d="M298 184 L318 300 M102 184 L82 300" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M318 300 L358 294 L356 274 L320 280 Z")}${rib(p, u, "M82 300 L42 294 L44 274 L80 280 Z")}
          <path d="M162 60 Q200 104 238 60 Q200 94 162 60 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${folds(p, ["M150 300 Q166 322 150 338", "M252 290 Q238 316 254 338", "M330 200 Q338 240 332 270"])}
          ${stitch(p, "M126 334 L274 334")}
          ${finish(p, u, B.ls)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.ls)}
          <path d="${B.ls}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(258, 276, 192, 340)}${armShade}
          <path d="M298 184 L318 300 M102 184 L82 300" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M318 300 L358 294 L356 274 L320 280 Z")}${rib(p, u, "M82 300 L42 294 L44 274 L80 280 Z")}
          <path d="M162 60 Q200 78 238 60 Q200 74 162 60 Z" fill="url(#gr${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${folds(p, ["M160 290 Q172 318 158 338"])}
          ${finish(p, u, B.ls)}`;
      },
    },
    hoodie: {
      fabric: "fleece", clip: B.hood,
      places: { front: { chest: { x: 148, y: 164, w: 104, h: 92 }, wide: { x: 136, y: 174, w: 128, h: 64 }, leftChest: { x: 228, y: 150, w: 36, h: 36 }, sleeve: { x: 322, y: 180, w: 22, h: 100, rot: 7 } },
                back: { back: { x: 138, y: 150, w: 124, h: 150 }, backNeck: { x: 184, y: 132, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 208, 346)}${armShade}${sleeves(p, u)}
          <path d="M150 72 Q200 20 250 72 Q262 114 200 122 Q138 114 150 72 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 92 Q200 50 240 92 Q222 116 200 112 Q178 116 160 92 Z" fill="${p.inner}"/>
          ${stitch(p, "M156 80 Q200 36 244 80")}
          <path d="M190 118 L186 162 M210 118 L214 162" stroke="${p.rib2}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="186" cy="164" r="3.2" fill="${p.metal}"/><circle cx="214" cy="164" r="3.2" fill="${p.metal}"/>
          <path d="M134 262 L266 262 L262 332 Q200 340 138 332 Z" fill="rgba(0,0,0,.07)" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M134 262 L156 276 L156 332 M266 262 L244 276 L244 332" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          ${stitch(p, "M140 268 L260 268")}
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M150 200 Q160 230 150 256", "M250 200 Q240 230 250 256"])}
          ${finish(p, u, B.hood)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 208, 346)}${armShade}${sleeves(p, u)}
          <path d="M146 84 Q200 18 254 84 Q266 118 200 130 Q134 118 146 84 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 28 L200 126" stroke="${p.line}" stroke-width="1.2"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M160 220 Q170 260 158 300", "M242 230 Q232 262 244 300"])}
          ${finish(p, u, B.hood)}`;
      },
    },
    zip: {
      fabric: "fleece", clip: B.hood,
      places: { front: { leftChest: { x: 224, y: 150, w: 40, h: 40 }, rightChest: { x: 136, y: 150, w: 40, h: 40 }, sleeve: { x: 322, y: 180, w: 22, h: 100, rot: 7 } },
                back: { back: { x: 138, y: 150, w: 124, h: 150 }, backNeck: { x: 184, y: 132, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.hood)}
          <path d="${B.hood}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 208, 346)}${armShade}${sleeves(p, u)}
          <path d="M150 72 Q200 20 250 72 Q262 114 200 122 Q138 114 150 72 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 92 Q200 50 240 92 Q222 116 200 112 Q178 116 160 92 Z" fill="${p.inner}"/>
          <path d="M190 118 L186 162 M210 118 L214 162" stroke="${p.rib2}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="186" cy="164" r="3.2" fill="${p.metal}"/><circle cx="214" cy="164" r="3.2" fill="${p.metal}"/>
          <path d="M134 262 L192 262 L192 332 Q160 338 138 332 Z M266 262 L208 262 L208 332 Q240 338 262 332 Z" fill="rgba(0,0,0,.07)" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M134 262 L156 276 L156 332 M266 262 L244 276 L244 332" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          <path d="M194 120 L194 338 M206 120 L206 338" stroke="${p.rib}" stroke-width="4"/>
          <path d="M200 122 L200 338" stroke="${p.metal}" stroke-width="2.2" stroke-dasharray="2 1.5"/>
          <rect x="195" y="124" width="10" height="14" rx="2" fill="${p.metal}"/><rect x="197.5" y="138" width="5" height="12" rx="2" fill="${p.metal}"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M150 200 Q160 230 150 256", "M250 200 Q240 230 250 256"])}
          ${finish(p, u, B.hood)}`;
      },
      back(p, u) { return SHAPES.hoodie.back.call(this, p, u); },
    },
    crew: {
      fabric: "fleece", clip: B.crew,
      places: { front: { chest: { x: 146, y: 150, w: 108, h: 100 }, wide: { x: 132, y: 166, w: 136, h: 66 }, leftChest: { x: 228, y: 138, w: 36, h: 36 }, sleeve: { x: 322, y: 180, w: 22, h: 100, rot: 7 } },
                back: { back: { x: 136, y: 136, w: 128, h: 150 }, backNeck: { x: 184, y: 94, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.crew)}
          <path d="${B.crew}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 208, 346)}${armShade}${sleeves(p, u)}
          ${rib(p, u, "M156 74 Q200 112 244 74 Q200 100 156 74 Z")}
          <path d="M196 102 L200 112 L204 102" fill="none" stroke="${p.line}" stroke-width="1.2"/>
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M150 280 Q168 306 152 330", "M250 276 Q234 300 250 330"])}
          ${finish(p, u, B.crew)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.crew)}
          <path d="${B.crew}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 208, 346)}${armShade}${sleeves(p, u)}
          ${rib(p, u, "M156 74 Q200 90 244 74 Q200 86 156 74 Z")}
          ${rib(p, u, hemCurve)}
          ${folds(p, ["M160 280 Q176 306 160 330"])}
          ${finish(p, u, B.crew)}`;
      },
    },
    sweater: {
      fabric: "knit", clip: B.crew,
      places: { front: { chest: { x: 150, y: 156, w: 100, h: 92 }, wide: { x: 136, y: 170, w: 128, h: 60 }, leftChest: { x: 228, y: 140, w: 36, h: 36 } },
                back: { back: { x: 140, y: 140, w: 120, h: 140 }, backNeck: { x: 184, y: 96, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.crew)}
          <path d="${B.crew}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 208, 346)}${armShade}
          <path d="M304 202 L324 310 M96 202 L76 310" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M324 314 L366 306 L362 276 L328 284 Z")}${rib(p, u, "M76 314 L34 306 L38 276 L72 284 Z")}
          ${rib(p, u, "M156 74 Q200 118 244 74 Q200 104 156 74 Z")}
          ${rib(p, u, "M114 328 Q200 342 286 328 L286 346 Q200 360 114 346 Z")}
          ${folds(p, ["M150 280 Q168 306 152 326", "M250 276 Q234 300 250 326"])}
          ${finish(p, u, B.crew)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.crew)}
          <path d="${B.crew}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 208, 346)}${armShade}
          <path d="M304 202 L324 310 M96 202 L76 310" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M324 314 L366 306 L362 276 L328 284 Z")}${rib(p, u, "M76 314 L34 306 L38 276 L72 284 Z")}
          ${rib(p, u, "M156 74 Q200 94 244 74 Q200 88 156 74 Z")}
          ${rib(p, u, "M114 328 Q200 342 286 328 L286 346 Q200 360 114 346 Z")}
          ${finish(p, u, B.crew)}`;
      },
    },
    coach: {
      fabric: "nylon", clip: B.jack,
      places: { front: { leftChest: { x: 224, y: 146, w: 40, h: 40 }, rightChest: { x: 136, y: 146, w: 40, h: 40 }, sleeve: { x: 322, y: 184, w: 22, h: 100, rot: 7 } },
                back: { back: { x: 134, y: 146, w: 132, h: 150 }, backNeck: { x: 184, y: 104, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 212, 346)}${armShade}
          <path d="M304 206 L324 314 M96 206 L76 314" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, cuffR)}${rib(p, u, cuffL)}${rib(p, u, hemFlat)}
          <path d="M150 82 L186 76 L200 96 L172 112 Z M250 82 L214 76 L200 96 L228 112 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M150 82 Q200 66 250 82" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 96 L200 336" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M206 100 L206 334")}
          ${[132, 176, 220, 264, 308].map(y => `<circle cx="200" cy="${y}" r="4" fill="${p.metal}"/><circle cx="200" cy="${y}" r="1.6" fill="${p.inner}"/>`).join("")}
          <path d="M132 252 L154 300 M268 252 L246 300" fill="none" stroke="${p.line}" stroke-width="2.5"/>
          ${folds(p, ["M150 180 Q160 220 148 250", "M250 180 Q240 220 252 250"])}
          ${finish(p, u, B.jack)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 212, 346)}${armShade}
          <path d="M304 206 L324 314 M96 206 L76 314" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, cuffR)}${rib(p, u, cuffL)}${rib(p, u, hemFlat)}
          <path d="M150 82 Q200 100 250 82 L250 96 Q200 112 150 96 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M120 120 L280 120")}
          ${folds(p, ["M160 240 Q170 280 158 320"])}
          ${finish(p, u, B.jack)}`;
      },
    },
    varsity: {
      fabric: "wool", clip: B.jack,
      places: { front: { leftChest: { x: 220, y: 142, w: 46, h: 46 }, rightChest: { x: 134, y: 142, w: 46, h: 46 } },
                back: { back: { x: 134, y: 146, w: 132, h: 150 }, backNeck: { x: 184, y: 104, w: 32, h: 32 } } },
      stripes(p, u, d, color) {
        return `${rib(p, u, d)}<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="0" clip-path="url(#cp${u})" opacity="0"/>`;
      },
      front(p, u) {
        const s = p.sleeve, sl = lighten(s, 0.12), sd = darken(s, 0.22);
        const acc = p.dark ? "#f0ece0" : "#1a1a1c";
        return `${defs(p, u, this.fabric, B.jack)}
          <linearGradient id="gv${u}" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${sl}"/><stop offset=".5" stop-color="${s}"/><stop offset="1" stop-color="${sd}"/></linearGradient>
          <path d="${B.slR}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/><path d="${B.slL}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${B.torso}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 212, 346)}
          <path d="M286 212 L304 206 L312 250 L286 262 Z" fill="rgba(0,0,0,.14)"/><path d="M114 212 L96 206 L88 250 L114 262 Z" fill="rgba(0,0,0,.10)"/>
          ${rib(p, u, cuffR)}<path d="M327 300 L365 293 M329 308 L366 301" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, cuffL)}<path d="M73 300 L35 293 M71 308 L34 301" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M114 330 L286 330 L286 346 L114 346 Z")}<path d="M114 335 L286 335 M114 341 L286 341" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M156 84 Q200 120 244 84 Q200 106 156 84 Z")}<path d="M160 90 Q200 112 240 90" fill="none" stroke="${acc}" stroke-width="2.5"/>
          <path d="M200 104 L200 330" stroke="${p.line}" stroke-width="1.5"/>
          ${[134, 176, 218, 260, 302].map(y => `<circle cx="200" cy="${y}" r="4" fill="${p.metal}"/>`).join("")}
          <path d="M132 258 L156 300 M268 258 L244 300" fill="none" stroke="${p.line}" stroke-width="2.5"/>
          ${finish(p, u, B.jack)}`;
      },
      back(p, u) {
        const s = p.sleeve, sl = lighten(s, 0.12), sd = darken(s, 0.22);
        const acc = p.dark ? "#f0ece0" : "#1a1a1c";
        return `${defs(p, u, this.fabric, B.jack)}
          <linearGradient id="gv${u}" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${sl}"/><stop offset=".5" stop-color="${s}"/><stop offset="1" stop-color="${sd}"/></linearGradient>
          <path d="${B.slR}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/><path d="${B.slL}" fill="url(#gv${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${B.torso}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 212, 346)}
          ${rib(p, u, cuffR)}<path d="M327 300 L365 293 M329 308 L366 301" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, cuffL)}<path d="M73 300 L35 293 M71 308 L34 301" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M114 330 L286 330 L286 346 L114 346 Z")}<path d="M114 335 L286 335 M114 341 L286 341" stroke="${acc}" stroke-width="2.5"/>
          ${rib(p, u, "M156 84 Q200 100 244 84 L244 96 Q200 112 156 96 Z")}
          ${finish(p, u, B.jack)}`;
      },
    },
    bomber: {
      fabric: "nylon", clip: B.jack,
      places: { front: { leftChest: { x: 224, y: 148, w: 40, h: 40 }, rightChest: { x: 136, y: 148, w: 40, h: 40 }, sleeve: { x: 322, y: 186, w: 22, h: 96, rot: 7 } },
                back: { back: { x: 134, y: 146, w: 132, h: 150 }, backNeck: { x: 184, y: 104, w: 32, h: 32 } } },
      front(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(114, 134, 212, 346)}${armShade}
          <path d="M304 206 L324 314 M96 206 L76 314" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M324 314 L366 306 L362 278 L328 286 Z")}${rib(p, u, "M76 314 L34 306 L38 278 L72 286 Z")}
          ${rib(p, u, "M114 328 L286 328 L286 346 L114 346 Z")}
          ${rib(p, u, "M150 82 L186 76 L200 96 L214 76 L250 82 L250 98 Q200 116 150 98 Z")}
          <path d="M194 96 L194 328 M206 96 L206 328" stroke="${p.rib}" stroke-width="4"/>
          <path d="M200 98 L200 328" stroke="${p.metal}" stroke-width="2.2" stroke-dasharray="2 1.5"/>
          <rect x="195" y="100" width="10" height="14" rx="2" fill="${p.metal}"/>
          <path d="M128 256 L160 256 L164 268 L132 268 Z M272 256 L240 256 L236 268 L268 268 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="52" y="186" width="30" height="40" rx="3" fill="none" stroke="${p.line}" stroke-width="1.5" transform="rotate(8 67 206)"/>
          ${folds(p, ["M150 180 Q160 220 148 250", "M250 180 Q240 220 252 250", "M330 220 Q338 250 332 280"])}
          ${finish(p, u, B.jack)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, B.jack)}
          <path d="${B.jack}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5" stroke-linejoin="round"/>
          ${sideShade(266, 286, 212, 346)}${armShade}
          <path d="M304 206 L324 314 M96 206 L76 314" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${rib(p, u, "M324 314 L366 306 L362 278 L328 286 Z")}${rib(p, u, "M76 314 L34 306 L38 278 L72 286 Z")}
          ${rib(p, u, "M114 328 L286 328 L286 346 L114 346 Z")}
          ${rib(p, u, "M150 82 Q200 100 250 82 L250 98 Q200 116 150 98 Z")}
          ${folds(p, ["M160 240 Q170 280 158 320"])}
          ${finish(p, u, B.jack)}`;
      },
    },
    cap: {
      fabric: "jersey", clip: "M96 232 Q96 110 200 110 Q304 110 304 232 Z",
      places: { front: { chest: { x: 158, y: 150, w: 84, h: 66 }, wide: { x: 146, y: 160, w: 108, h: 48 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 110 L200 232 M148 124 Q150 170 142 232 M252 124 Q250 170 258 232" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M110 226 L290 226")}
          <path d="M86 232 L314 232 Q330 250 340 268 Q280 290 200 290 Q120 290 60 268 Q70 250 86 232 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M86 232 L314 232" stroke="${p.line}" stroke-width="2"/>
          <circle cx="200" cy="112" r="6" fill="${p.rib}"/>
          ${finish(p, u, this.clip)}`;
      },
      back(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M200 110 L200 232 M148 124 Q150 170 142 232 M252 124 Q250 170 258 232" fill="none" stroke="${p.line}" stroke-width="1.5"/>
          <path d="M160 232 Q200 200 240 232 Z" fill="${p.inner}"/>
          <path d="M96 232 L304 232 L300 250 L100 250 Z" fill="url(#gs${u})" stroke="${p.line}" stroke-width="1.5"/>
          <rect x="166" y="236" width="68" height="10" fill="${p.rib}"/><rect x="214" y="233" width="10" height="16" fill="#b8a46b"/>
          <circle cx="200" cy="112" r="6" fill="${p.rib}"/>
          ${finish(p, u, this.clip)}`;
      },
    },
    beanie: {
      fabric: "knit", clip: "M108 236 Q108 104 200 104 Q292 104 292 236 Z",
      places: { front: { chest: { x: 170, y: 214, w: 60, h: 40 }, wide: { x: 150, y: 218, w: 100, h: 34 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <path d="${this.clip}" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          <path d="${this.clip}" fill="url(#rb${u})" opacity=".5"/>
          ${rib(p, u, "M100 206 L300 206 L300 262 Q200 276 100 262 Z")}
          <path d="M100 206 L300 206" stroke="${p.line}" stroke-width="2"/>
          <path d="M200 104 Q214 96 212 86" fill="none" stroke="${p.rib}" stroke-width="5" stroke-linecap="round"/>
          ${finish(p, u, this.clip)}`;
      },
      back(p, u) { return this.front(p, u); },
    },
    tote: {
      fabric: "canvas", clip: "M104 128 h192 v222 h-192 Z",
      places: { front: { chest: { x: 128, y: 170, w: 144, h: 140 }, wide: { x: 114, y: 200, w: 172, h: 84 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <path d="M150 70 Q150 40 200 40 Q250 40 250 70 L250 130" fill="none" stroke="${p.lo}" stroke-width="10" stroke-linecap="round"/>
          <path d="M160 70 Q160 50 200 50 Q240 50 240 70 L240 130" fill="none" stroke="${p.base}" stroke-width="5" stroke-linecap="round"/>
          <rect x="104" y="128" width="192" height="222" rx="6" fill="url(#gb${u})" stroke="${p.line}" stroke-width="1.5"/>
          ${stitch(p, "M110 136 L290 136")}
          ${folds(p, ["M120 300 Q140 330 118 344", "M282 290 Q262 318 284 344"])}
          ${finish(p, u, this.clip)}`;
      },
      back(p, u) { return this.front(p, u); },
    },
    sticker: {
      fabric: "nylon", clip: "M106 106 h188 v188 h-188 Z",
      places: { front: { chest: { x: 126, y: 126, w: 148, h: 148 }, wide: { x: 112, y: 150, w: 176, h: 100 } }, back: {} },
      front(p, u) {
        return `${defs(p, u, this.fabric, this.clip)}
          <rect x="92" y="92" width="216" height="216" rx="36" fill="#f6f6f3" stroke="#d5d5d0" stroke-width="3"/>
          <rect x="106" y="106" width="188" height="188" rx="28" fill="url(#gb${u})"/>
          <rect x="106" y="106" width="188" height="188" rx="28" fill="url(#gh${u})"/>`;
      },
      back() {
        return `<rect x="92" y="92" width="216" height="216" rx="36" fill="#e6e3d8" stroke="#cfcbbd" stroke-width="3"/>
          <path d="M92 200 L308 200" stroke="#cfcbbd" stroke-width="2" stroke-dasharray="6 6"/>
          <text x="200" y="190" text-anchor="middle" font-family="Barlow Condensed,Impact,sans-serif" font-weight="800" font-size="22" fill="#9a9686">PEEL HERE</text>`;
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
      });
      const up = () => {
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
  Garment.wake = wake;
  Garment.svg = (opts, side = "front") => faceSVG(Object.assign({ type: "tee", colour: "#141416", prints: {} }, opts), side, "s" + (++UID));
  window.Garment = Garment;
})();
