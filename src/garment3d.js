/* Straight Goodz 3D garment engine.
 * Real WebGL garments built from parametric cloth surfaces, worn on a matte mannequin.
 * Replaces window.Garment (the SVG engine in js/garment.js stays as a fallback and for cart thumbnails).
 *
 * API (same as the SVG engine):
 *   new Garment(el, { type, colour, prints:{front:[{place,src,scale,opacity,wide}], back:[...]}, mode:'drag'|'tilt'|'none', idle, label })
 *   .set(opts) .flip() .showFront() .showBack() .destroy()
 *   opts.ghost      — hide the mannequin: garment only, framed tight (cards, quick view, lookbook)
 *   opts.hoverFlip  — tilt mode only; false keeps the face fixed on hover (used when front and back are both shown)
 *   Garment.svg(opts, side)  -> static SVG string (cart thumbnails), from the SVG engine
 *   Garment.wake()
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

(() => {
  const SVG = window.Garment;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { return; }
  if (!renderer || !renderer.getContext()) return;
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const ENV = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
  const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const col = h => new THREE.Color(h);
  const lighten = (h, t) => col(h).lerp(new THREE.Color(1, 1, 1), t);
  const darken = (h, t) => col(h).lerp(new THREE.Color(0, 0, 0), t);
  const lum = h => { const c = col(h); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };

  /* ======================= fabric normal maps (procedural, tileable) ======================= */
  const HF = {
    jersey: (x, y, vn, N) => 0.5 + 0.2 * Math.sin(x * TAU * 24 / N) * (0.7 + 0.3 * Math.sin(y * TAU * 48 / N)) + 0.14 * (vn(x, y, 8, 1) - 0.5),
    fleece: (x, y, vn) => 0.5 + 0.32 * (vn(x, y, 16, 2) - 0.5) + 0.22 * (vn(x, y, 6, 3) - 0.5),
    knit:   (x, y, vn, N) => 0.5 + 0.3 * Math.sin(x * TAU * 8 / N + 0.9 * Math.sin(y * TAU * 16 / N)) + 0.1 * (vn(x, y, 8, 4) - 0.5),
    rib:    (x, y, vn, N) => 0.5 + 0.42 * Math.sin(x * TAU * 10 / N) + 0.06 * (vn(x, y, 8, 5) - 0.5),
    nylon:  (x, y, vn, N) => 0.5 + 0.11 * (Math.sin(x * TAU * 40 / N) + Math.sin(y * TAU * 40 / N)) + 0.08 * (vn(x, y, 4, 6) - 0.5),
    wool:   (x, y, vn, N) => 0.5 + 0.26 * (vn(x, y, 8, 7) - 0.5) + 0.1 * Math.sin(x * TAU * 20 / N),
    canvas: (x, y, vn, N) => 0.5 + 0.2 * (Math.sin(x * TAU * 20 / N) + Math.sin(y * TAU * 20 / N)) + 0.06 * (vn(x, y, 4, 8) - 0.5),
    leather:(x, y, vn) => 0.5 + 0.3 * (vn(x, y, 4, 9) - 0.5) + 0.2 * (vn(x, y, 12, 10) - 0.5),
  };
  const STRENGTH = { jersey: 1.6, fleece: 1.2, knit: 2.4, rib: 2.6, nylon: 1.4, wool: 1.8, canvas: 2.2, leather: 1.0 };
  const nmCache = {};
  function normalMap(kind) {
    if (nmCache[kind]) return nmCache[kind];
    const N = 256, h = new Float32Array(N * N);
    const vn = (x, y, g, seed) => {
      const cells = N / g, gx = Math.floor(x / g), gy = Math.floor(y / g), fx = x / g - gx, fy = y / g - gy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const r = (i, j) => { const s = Math.sin(((i % cells) + cells) % cells * 127.1 + ((j % cells) + cells) % cells * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
      const a = r(gx, gy), b = r(gx + 1, gy), c = r(gx, gy + 1), d = r(gx + 1, gy + 1);
      return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    };
    const f = HF[kind] || HF.fleece;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = f(x, y, vn, N);
    const c = document.createElement("canvas"); c.width = c.height = N;
    const ctx = c.getContext("2d"), img = ctx.createImageData(N, N), d = img.data, s = STRENGTH[kind] || 1.5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N];
      const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      let nx = -dx * s, ny = dy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * N + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = MAX_ANISO;
    return (nmCache[kind] = t);
  }

  /* ======================= materials ======================= */
  const FABRIC = {
    jersey:  { nm: "jersey",  tile: 2.4, roughness: 0.9,  sheen: 0.55, ns: 0.55 },
    fleece:  { nm: "fleece",  tile: 4,   roughness: 0.95, sheen: 0.75, ns: 0.7 },
    knit:    { nm: "knit",    tile: 5,   roughness: 0.95, sheen: 0.85, ns: 1.1 },
    rib:     { nm: "rib",     tile: 2.2, roughness: 0.95, sheen: 0.6,  ns: 1.0 },
    nylon:   { nm: "nylon",   tile: 2,   roughness: 0.52, sheen: 0.15, clearcoat: 0.12, ns: 0.35 },
    wool:    { nm: "wool",    tile: 3.5, roughness: 0.9,  sheen: 0.6,  ns: 0.55 },
    canvas:  { nm: "canvas",  tile: 2.5, roughness: 0.95, sheen: 0.3,  ns: 0.8 },
    leather: { nm: "leather", tile: 7,   roughness: 0.48, sheen: 0.1,  clearcoat: 0.55, ns: 0.3 },
  };
  function fabricMat(fab, hex, o = {}) {
    const F = FABRIC[fab] || FABRIC.fleece, c = col(hex);
    const nm = normalMap(F.nm).clone();
    const rep = o.rep || [1, 1];
    nm.repeat.set(rep[0] / F.tile, rep[1] / F.tile);
    const m = new THREE.MeshPhysicalMaterial({
      color: o.map ? 0xffffff : c, map: o.map || null, normalMap: nm, normalScale: new THREE.Vector2(F.ns, F.ns),
      roughness: F.roughness, metalness: 0, sheen: F.sheen * (lum(hex) < 0.08 ? 0.45 : 1), sheenRoughness: 0.8, sheenColor: lighten(hex, 0.12),
      clearcoat: F.clearcoat || 0, clearcoatRoughness: 0.55, envMapIntensity: 0.28, side: o.side || THREE.FrontSide,
    });
    if (o.alphaMap) { m.alphaMap = o.alphaMap; m.transparent = true; }
    return m;
  }
  function metalMat(hex = 0xb9bcc2) {
    return new THREE.MeshStandardMaterial({ color: hex, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.7 });
  }
  const MANNEQUIN = 0x1c1c20;
  function mannequinMat(o = {}) {
    return new THREE.MeshPhysicalMaterial({ color: MANNEQUIN, roughness: 0.55, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4, envMapIntensity: 0.3, ...o });
  }

  /* ======================= canvases for prints ======================= */
  function makeMap(W, H) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return { c, ctx: c.getContext("2d"), t };
  }
  const IMG = {}, IMG_WAIT = {};
  function image(src, onload) {
    if (IMG[src]) { if (IMG[src].complete && IMG[src].naturalWidth) return IMG[src]; }
    else { const im = new Image(); im.crossOrigin = "anonymous"; IMG[src] = im; IMG_WAIT[src] = []; im.onload = () => { IMG_WAIT[src].forEach(f => f()); IMG_WAIT[src] = []; }; im.onerror = im.onload; im.src = src; }
    if (onload) IMG_WAIT[src].push(onload);
    return null;
  }
  function drawPrint(ctx, img, cx, cy, dw, dh, opacity, rot) {
    ctx.save(); ctx.translate(cx, cy); if (rot) ctx.rotate(rot);
    ctx.globalAlpha = opacity == null ? 1 : opacity;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh); ctx.restore();
  }
  function fitBox(img, w, h) { const ar = img.naturalWidth / img.naturalHeight; let dw = w, dh = w / ar; if (dh > h) { dh = h; dw = h * ar; } return [dw, dh]; }

  /* ======================= geometry ======================= */
  function profileAt(prof, y) {
    if (y <= prof[0].y) return prof[0];
    const last = prof[prof.length - 1]; if (y >= last.y) return last;
    for (let i = 0; i < prof.length - 1; i++) {
      const A = prof[i], B = prof[i + 1];
      if (y >= A.y && y <= B.y) { let t = (y - A.y) / (B.y - A.y); t = t * t * (3 - 2 * t); return { a: A.a + (B.a - A.a) * t, b: A.b + (B.b - A.b) * t, e: A.e + (B.e - A.e) * t }; }
    }
    return last;
  }
  function ringXZ(r, th) { const c = Math.cos(th), s = Math.sin(th); return [r.a * Math.sign(c) * Math.pow(Math.abs(c), 2 / r.e), r.b * Math.sign(s) * Math.pow(Math.abs(s), 2 / r.e)]; }
  function perimeter(r) { let L = 0, p = ringXZ(r, 0); for (let i = 1; i <= 128; i++) { const q = ringXZ(r, i / 128 * TAU); L += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return L; }
  /* front of the garment is at u = 0.25, back at u = 0.75, side seams at u = 0 / 0.5.
     u runs by arc length around the ring (not by angle), so prints keep their real width on flat chests. */
  const thetaOf = u => Math.PI - TAU * u;
  function ringAtU(r) {
    const N = 256, pts = new Array(N + 1), cum = new Float32Array(N + 1);
    pts[0] = ringXZ(r, thetaOf(0));
    for (let i = 1; i <= N; i++) { pts[i] = ringXZ(r, thetaOf(i / N)); cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
    const L = cum[N];
    return u => {
      const target = Math.min(1, Math.max(0, u)) * L; let lo = 0, hi = N;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= target) lo = mid; else hi = mid; }
      const seg = cum[hi] - cum[lo] || 1, t = (target - cum[lo]) / seg;
      return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
    };
  }
  function zFront(prof, y, x) { const r = profileAt(prof, y); const t = Math.min(1, Math.abs(x / r.a)); return r.b * Math.pow(1 - Math.pow(t, r.e), 1 / r.e); }

  function gridGeo(pos, uv, rows, cols, closedU) {
    const idx = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (closedU) {
      const n = g.attributes.normal;
      for (let i = 0; i <= rows; i++) { const a = i * (cols + 1), b = a + cols; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b); const l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
    }
    return g;
  }
  /* Flip winding if normals point toward the axis (centre function gives the local axis point). */
  function orient(g, centreOf) {
    const p = g.attributes.position, n = g.attributes.normal; let dot = 0;
    for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 64))) { const c = centreOf(p.getX(i), p.getY(i), p.getZ(i)); dot += (p.getX(i) - c[0]) * n.getX(i) + (p.getY(i) - c[1]) * n.getY(i) + (p.getZ(i) - c[2]) * n.getZ(i); }
    if (dot < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
    return g;
  }
  /* Surface of revolution-ish body: superellipse rings along y. uRange = [u0,u1] | fn(t) -> [u0,u1] | null (closed). */
  function surface({ prof, y0, y1, rows = 36, cols = 96, uRange = null, off = 0, vLocal = false, vScale = 1 }) {
    const pos = [], uv = [], closed = !uRange;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, y = y0 + (y1 - y0) * t, r = profileAt(prof, y), at = ringAtU(r);
      const [ua, ub] = closed ? [0, 1] : (typeof uRange === "function" ? uRange(t) : uRange);
      for (let j = 0; j <= cols; j++) {
        const u = ua + (ub - ua) * j / cols; let [x, z] = at(u);
        if (off) { let nx = x / (r.a * r.a), nz = z / (r.b * r.b); const l = Math.hypot(nx, nz) || 1; x += nx / l * off; z += nz / l * off; }
        pos.push(x, y, z); uv.push(u, vLocal ? t : y / vScale);
      }
    }
    return orient(gridGeo(pos, uv, rows, cols, closed), (x, y) => [0, y, 0]);
  }
  /* Strip joining the boundary of an offset patch back to the body (pocket edges). */
  function rimStrip(prof, pts, off, cols = 24) {
    /* pts: array of {y,u}; strip between offset and non-offset points */
    const pos = [], uv = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i < pts.length; i++) {
      const { y, u } = pts[i], r = profileAt(prof, y); let [x, z] = ringAtU(r)(u);
      if (k === 1) { let nx = x / (r.a * r.a), nz = z / (r.b * r.b); const l = Math.hypot(nx, nz) || 1; x += nx / l * off; z += nz / l * off; }
      pos.push(x, y, z); uv.push(i / (pts.length - 1), k);
    }
    const g = gridGeo(pos, uv, 1, pts.length - 1, false);
    return g;
  }
  /* Tube with varying radius along a smoothed polyline. u around (0.5 = outer side for the right arm), v along. */
  function tube({ pts, radius, segs = 30, cols = 26, ref = V3(0, 0, 1), closedEnd = false }) {
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
    const pos = [], uv = [], frames = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs, P = curve.getPointAt(s), T = curve.getTangentAt(s).normalize();
      const Nn = new THREE.Vector3().crossVectors(T, ref).normalize(), B = new THREE.Vector3().crossVectors(T, Nn).normalize();
      const r = radius(s); frames.push({ P, T, N: Nn, B, r, s });
      for (let j = 0; j <= cols; j++) {
        const ph = j / cols * TAU, cx = Math.cos(ph), sx = Math.sin(ph);
        pos.push(P.x + r * (cx * Nn.x + sx * B.x), P.y + r * (cx * Nn.y + sx * B.y), P.z + r * (cx * Nn.z + sx * B.z)); uv.push(j / cols, s);
      }
    }
    const g = orient(gridGeo(pos, uv, segs, cols, true), (x, y, z) => { let best = frames[0], bd = 1e9; for (const f of frames) { const d = (f.P.x - x) ** 2 + (f.P.y - y) ** 2 + (f.P.z - z) ** 2; if (d < bd) { bd = d; best = f; } } return [best.P.x, best.P.y, best.P.z]; });
    g.userData.frames = frames; g.userData.length = curve.getLength();
    return g;
  }
  function ellipsoid(rx, ry, rz, x, y, z, mat, seg = 40) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), mat);
    m.scale.set(rx, ry, rz); m.position.set(x, y, z); return m;
  }

  /* ======================= body profiles (cm, y up, hem at y=0) ======================= */
  const PROF = {
    tee:    [{ y: 0, a: 25, b: 15, e: 2.6 }, { y: 14, a: 25, b: 15, e: 2.6 }, { y: 32, a: 25.5, b: 15.5, e: 2.6 }, { y: 46, a: 27, b: 16.5, e: 2.5 }, { y: 54, a: 27.5, b: 15.5, e: 2.4 }, { y: 59, a: 26, b: 13, e: 2.3 }, { y: 62, a: 21, b: 11.5, e: 2.2 }, { y: 64, a: 11, b: 9, e: 2.2 }, { y: 65, a: 10, b: 8.5, e: 2.2 }],
    fleece: [{ y: 0, a: 26, b: 16, e: 2.7 }, { y: 14, a: 26.5, b: 16.5, e: 2.7 }, { y: 32, a: 27, b: 17, e: 2.7 }, { y: 46, a: 28.5, b: 18, e: 2.6 }, { y: 54, a: 29, b: 17, e: 2.5 }, { y: 59, a: 27.5, b: 14, e: 2.3 }, { y: 62, a: 22, b: 12, e: 2.2 }, { y: 64.5, a: 11.5, b: 9.5, e: 2.2 }, { y: 65.5, a: 10.5, b: 9, e: 2.2 }],
    jacket: [{ y: 0, a: 26.5, b: 16.5, e: 2.9 }, { y: 14, a: 27, b: 17, e: 2.9 }, { y: 32, a: 27.5, b: 17.5, e: 2.9 }, { y: 46, a: 29, b: 18.5, e: 2.8 }, { y: 54, a: 29.5, b: 17.5, e: 2.6 }, { y: 59, a: 28, b: 14.5, e: 2.4 }, { y: 62, a: 22.5, b: 12.5, e: 2.2 }, { y: 64.5, a: 12, b: 10, e: 2.2 }, { y: 65.5, a: 11, b: 9.5, e: 2.2 }],
    man:    [{ y: -44, a: 15.5, b: 10, e: 2.4 }, { y: -14, a: 18, b: 11.5, e: 2.4 }, { y: 0, a: 19.5, b: 12.5, e: 2.4 }, { y: 22, a: 19.5, b: 12.5, e: 2.4 }, { y: 42, a: 21.5, b: 13.5, e: 2.3 }, { y: 52, a: 22.5, b: 13, e: 2.3 }, { y: 57, a: 21, b: 12, e: 2.2 }, { y: 61, a: 12, b: 9, e: 2.1 }, { y: 62.5, a: 7, b: 6.5, e: 2.1 }],
  };
  const ARM = {
    S: V3(20.5, 52, 0), E: V3(31, 29, 1.5), W: V3(33, 4, 5),
    short: [V3(20.5, 52, 0), V3(25.5, 42, 0.7), V3(29.5, 32.5, 1.3)],
    long: [V3(20.5, 52, 0), V3(31, 29, 1.5), V3(32.6, 10, 4)],
    cuff: [V3(32.6, 10, 4), V3(33, 4, 5)],
    man: [V3(19.5, 54, 0), V3(31, 29, 1.5), V3(33, 4, 5), V3(33.2, 0.5, 5.6)],
  };
  const mirror = pts => pts.map(p => V3(-p.x, p.y, p.z));

  const TYPES = {
    tee:        { fabric: "jersey", prof: "tee",    sleeve: "short", neck: "rib", neckT: 0.9, hem: "plain" },
    longsleeve: { fabric: "jersey", prof: "tee",    sleeve: "long",  neck: "rib", neckT: 0.9, hem: "plain", cuff: "rib" },
    hoodie:     { fabric: "fleece", prof: "fleece", sleeve: "long",  hood: true, pocket: "kangaroo", hem: "rib", cuff: "rib", strings: true },
    zip:        { fabric: "fleece", prof: "fleece", sleeve: "long",  hood: true, pocket: "split", hem: "rib", cuff: "rib", strings: true, zip: true },
    crew:       { fabric: "fleece", prof: "fleece", sleeve: "long",  neck: "rib", neckT: 1.3, hem: "rib", cuff: "rib" },
    sweater:    { fabric: "knit",   prof: "fleece", sleeve: "long",  neck: "rib", neckT: 2.1, hem: "rib", hemH: 7, cuff: "rib", cuffL: 8, chunky: true },
    coach:      { fabric: "nylon",  prof: "jacket", sleeve: "long",  collar: "flat", hem: "rib", cuff: "rib", snaps: true, welts: true, seam: true },
    varsity:    { fabric: "wool",   prof: "jacket", sleeve: "long",  neck: "rib", neckT: 1.6, hem: "rib", cuff: "rib", snaps: true, welts: true, stripes: true, sleeveFab: "leather", seam: true },
    bomber:     { fabric: "nylon",  prof: "jacket", sleeve: "long",  neck: "rib", neckT: 1.6, hem: "rib", cuff: "rib", zip: true, welts: true, sleevePocket: true },
    cap: {}, beanie: {}, tote: {}, sticker: {},
  };
  /* print placements, in cm on the body: u around (0.25 front / 0.75 back), x = sideways offset, y = centre height */
  function placesFor(type, T) {
    const hood = !!T.hood;
    return {
      chest:      { u: 0.25, x: 0, y: hood ? 41 : 43, w: 30, h: hood ? 24 : 28, wide: 34 },
      wide:       { u: 0.25, x: 0, y: hood ? 41 : 43, w: 34, h: 16, wide: 34 },
      leftChest:  { u: 0.25, x: 9.5, y: 47, w: 9.5, h: 9.5 },
      rightChest: { u: 0.25, x: -9.5, y: 47, w: 9.5, h: 9.5 },
      back:       { u: 0.75, x: 0, y: hood ? 31 : 38, w: 34, h: hood ? 30 : 34, wide: 38 },
      backNeck:   { u: 0.75, x: 0, y: hood ? 45 : 55, w: 7, h: 7 },
    };
  }

  /* ======================= builders ======================= */
  function buildApparel(G, type, o, inst) {
    const T = TYPES[type], prof = PROF[T.prof], hex = o.colour, dark = lum(hex) < 0.35;
    const yTop = prof[prof.length - 1].y;
    const Cmid = perimeter(profileAt(prof, 40));
    const live = inst.mode !== "tilt";
    const map = makeMap(live ? 2048 : 1024, live ? 1024 : 512);
    inst.maps.push(map);
    const bodyMat = fabricMat(T.fabric, hex, { map: map.t, rep: [Cmid, yTop] });
    const ribHex = "#" + darken(hex, dark ? 0.08 : 0.1).getHexString();
    const ribMat = fabricMat("rib", ribHex, { rep: [Cmid, 6] });
    const places = placesFor(type, T);
    const hemH = T.hem === "rib" ? (T.hemH || 5) : 0;
    const sleeveFab = T.sleeveFab || T.fabric;
    const sleeveHex = T.sleeveFab === "leather" ? (dark ? "#e9e3d3" : "#1b1b1e") : hex;

    /* mannequin (skipped for ghost renders: the garment alone, as in a studio ghost-mannequin shot) */
    if (!inst.ghost) {
    const fade = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#fff"); g.addColorStop(0.72, "#fff"); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); return t; })();
    const manMat = mannequinMat();
    const manFade = mannequinMat({ alphaMap: fade, transparent: true });
    G.add(new THREE.Mesh(surface({ prof: PROF.man, y0: -44, y1: 62.5, rows: 48, vLocal: true }), manFade));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 18, 32), manMat); neck.position.y = 66; G.add(neck);
    G.add(ellipsoid(9.6, 12.2, 10.6, 0, 85, 0.6, manMat, 48));
    for (const side of [1, -1]) {
      const pts = side > 0 ? ARM.man : mirror(ARM.man);
      G.add(new THREE.Mesh(tube({ pts, radius: s => 5.4 - 1.8 * s, segs: 24, cols: 20 }), manMat));
      const hand = ellipsoid(4.3, 8.6, 2.9, side * 33.6, -4.5, 6.2, manMat, 24); hand.rotation.z = -side * 0.08; G.add(hand);
    }
    }

    /* body */
    G.add(new THREE.Mesh(surface({ prof, y0: hemH, y1: yTop, rows: 44, vScale: yTop }), bodyMat));
    if (hemH) G.add(new THREE.Mesh(surface({ prof, y0: 0, y1: hemH + 0.4, rows: 6, off: -0.5, vLocal: true }), T.stripes ? stripeRib(ribHex, dark, Cmid, hemH) : ribMat));

    /* sleeves + arms */
    const sleeveMat = fabricMat(sleeveFab, sleeveHex, { side: THREE.DoubleSide, rep: [50, 60] });
    let sleeveMap = null;
    const needSleeve = (o.prints.front || []).some(p => p.place === "sleeve");
    for (const side of [1, -1]) {
      const path = T.sleeve === "short" ? ARM.short : ARM.long;
      const pts = side > 0 ? path : mirror(path);
      const radius = T.sleeve === "short" ? (s => 8.6 - 0.8 * s) : (s => 8.8 - 1.9 * s - 1.2 * s * s);
      const g = tube({ pts, radius, segs: 30, cols: 28 });
      let mat = sleeveMat;
      if (side > 0 && needSleeve) {
        sleeveMap = makeMap(1024, 1024); inst.maps.push(sleeveMap);
        mat = fabricMat(sleeveFab, sleeveHex, { side: THREE.DoubleSide, map: sleeveMap.t, rep: [50, 60] });
        const frames = g.userData.frames, L = g.userData.length;
        inst.painters.push(() => {
          const { c, ctx } = sleeveMap; ctx.fillStyle = sleeveHex; ctx.fillRect(0, 0, c.width, c.height);
          for (const pr of o.prints.front) {
            if (pr.place !== "sleeve") continue;
            const img = image(pr.src, inst.repaint); if (!img) continue;
            const s = 0.42, fr = frames[Math.round(s * (frames.length - 1))], C = TAU * fr.r;
            const w = 4.6, h = 30; const ar = img.naturalWidth / img.naturalHeight; let dl = h, dw = h / ar; if (dw > w) { dw = w; dl = w * ar; }
            const cx = 0.5 * c.width, cy = (1 - s) * c.height;
            drawPrint(ctx, img, cx, cy, dl / L * c.height, dw / C * c.width, pr.opacity, -Math.PI / 2);
          }
          sleeveMap.t.needsUpdate = true;
        });
      }
      G.add(new THREE.Mesh(g, mat));
      if (T.sleeve === "long") {
        const cpts = side > 0 ? ARM.cuff : mirror(ARM.cuff);
        const cg = tube({ pts: [cpts[0].clone().lerp(cpts[1], -0.1), cpts[0].clone().lerp(cpts[1], 0.5), cpts[1].clone().lerp(cpts[0], -0.15)], radius: () => T.chunky ? 5.6 : 5.2, segs: 6, cols: 24 });
        G.add(new THREE.Mesh(cg, T.stripes ? stripeRib(ribHex, dark, 33, 6, true) : fabricMat("rib", ribHex, { side: THREE.DoubleSide, rep: [33, 6] })));
      }
    }

    /* neck */
    if (T.neck === "rib") {
      const r = profileAt(prof, yTop);
      const nk = new THREE.Mesh(new THREE.TorusGeometry(r.a - 0.6, T.neckT, 12, 64), T.stripes ? stripeRib(ribHex, dark, 60, 4, true) : fabricMat("rib", ribHex, { rep: [60, 3] }));
      nk.scale.set(1, r.b / r.a, 1); nk.rotation.x = Math.PI / 2; nk.position.y = yTop; G.add(nk);
    }
    if (T.hood) {
      const pouch = ellipsoid(14.5, 8.5, 9.5, 0, 57.5, -12, fabricMat(T.fabric, hex, { rep: [60, 30] }), 40);
      G.add(pouch);
      const r = profileAt(prof, yTop);
      const face = new THREE.Mesh(new THREE.TorusGeometry(r.a - 0.3, 1.9, 14, 64, Math.PI * 1.3), fabricMat(T.fabric, hex, { rep: [60, 10] }));
      face.scale.set(1, r.b / r.a, 1); face.rotation.set(Math.PI / 2, 0, Math.PI / 2 - Math.PI * 0.65); face.position.y = yTop + 0.4; G.add(face);
      if (T.strings) {
        const zf = zFront(prof, 54, 3.3) + 1.1;
        for (const s of [1, -1]) {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 19, 10), fabricMat("rib", ribHex, { rep: [2, 20] }));
          st.position.set(s * 3.3, 52.5, zf); st.rotation.z = -s * 0.05; G.add(st);
          const ag = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 12), metalMat(0x8a8d93)); ag.position.set(s * 3.8, 42.5, zf + 0.1); G.add(ag);
        }
      }
    }
    if (T.collar === "flat") {
      const cg = new THREE.RingGeometry(9.4, 13, 64, 1, Math.PI * 0.78, Math.PI * 1.44);
      const cm = new THREE.Mesh(cg, fabricMat(T.fabric, hex, { side: THREE.DoubleSide, rep: [40, 8] }));
      cm.rotation.set(Math.PI / 2 - 0.5, 0, 0); cm.scale.set(1, 0.9, 1); cm.position.set(0, yTop - 0.6, -2.5); G.add(cm);
    }
    /* pocket */
    if (T.pocket) {
      const y0 = hemH + 3.5, y1 = 27, wB = 16 / Cmid, wT = 12.5 / Cmid, off = 1.4;
      const halves = T.pocket === "split" ? [[0.25 - wB, 0.25 - 1.6 / Cmid, 0.25 - wT, 0.25 - 1.6 / Cmid], [0.25 + 1.6 / Cmid, 0.25 + wB, 0.25 + 1.6 / Cmid, 0.25 + wT]] : [[0.25 - wB, 0.25 + wB, 0.25 - wT, 0.25 + wT]];
      const pm = fabricMat(T.fabric, hex, { rep: [Cmid, yTop], map: map.t });
      for (const [b0, b1, t0, t1] of halves) {
        const ur = t => [b0 + (t0 - b0) * t, b1 + (t1 - b1) * t];
        G.add(new THREE.Mesh(surface({ prof, y0, y1, rows: 12, cols: 32, uRange: ur, off, vScale: yTop }), pm));
        const top = [], left = [], right = [];
        for (let i = 0; i <= 12; i++) { const t = i / 12; top.push({ y: y1, u: t0 + (t1 - t0) * t }); left.push({ y: y0 + (y1 - y0) * t, u: b0 + (t0 - b0) * t }); right.push({ y: y0 + (y1 - y0) * t, u: b1 + (t1 - b1) * t }); }
        const em = fabricMat(T.fabric, "#" + darken(hex, 0.25).getHexString(), { side: THREE.DoubleSide, rep: [8, 2] });
        for (const e of [top, left, right]) G.add(new THREE.Mesh(rimStrip(prof, e, off), em));
      }
    }
    /* zip */
    if (T.zip) {
      const y0 = hemH + 0.5, y1 = T.hood ? yTop - 1 : yTop - 1.5;
      const n = 30, pos = [], uv = [];
      for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, z = zFront(prof, y, 0) + 0.35; pos.push(-0.8, y, z, 0.8, y, z); uv.push(0, i / n, 1, i / n); }
      const zg = new THREE.BufferGeometry(); zg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); zg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      const zi = []; for (let i = 0; i < n; i++) { const a = i * 2; zi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } zg.setIndex(zi); zg.computeVertexNormals();
      const zm = metalMat(0x7d8188); zm.normalMap = normalMap("rib").clone(); zm.normalMap.repeat.set(1, 40); zm.normalScale = new THREE.Vector2(0.8, 0.8); zm.roughness = 0.4;
      G.add(new THREE.Mesh(zg, zm));
      const pull = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 0.5), metalMat(0xc4c7cc)); pull.position.set(0, y1 - 2.2, zFront(prof, y1 - 2.2, 0) + 0.7); G.add(pull);
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.3), metalMat(0xc4c7cc)); tab.position.set(0, y1 - 4.6, zFront(prof, y1 - 4.6, 0) + 0.75); G.add(tab);
    }
    if (T.snaps) {
      const sm = metalMat(0xc9ccd1);
      for (let i = 0; i < 5; i++) { const y = hemH + 6 + i * 11.5; const s = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.35, 20), sm); s.rotation.x = Math.PI / 2; s.position.set(0, y, zFront(prof, y, 0) + 0.3); G.add(s); }
    }
    if (T.welts) {
      const wm = fabricMat(T.fabric, "#" + darken(hex, 0.3).getHexString(), { rep: [10, 1] });
      for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 0.4), wm); const x = s * 15; w.position.set(x, 23, zFront(prof, 23, x) + 0.1); w.rotation.z = s * 0.4; w.rotation.y = -s * 0.5; G.add(w); }
    }
    if (T.sleevePocket) {
      const sg = G.children.find(m => m.geometry && m.geometry.userData.frames && m.position.x === 0 && m.geometry.attributes.position.getX(0) < 0);
      if (sg) { const fr = sg.geometry.userData.frames[9]; const pk = new THREE.Mesh(new THREE.BoxGeometry(6.5, 9, 0.7), fabricMat(T.fabric, hex, { rep: [6, 9] })); const n = fr.N.clone().multiplyScalar(-1); pk.position.copy(fr.P).add(n.clone().multiplyScalar(fr.r + 0.2)); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(fr.T, n), fr.T, n); pk.quaternion.setFromRotationMatrix(m); G.add(pk); }
    }

    /* paint the body map: colour, side shading, seams, then prints */
    inst.painters.push(() => {
      const { c, ctx } = map, W = c.width, H = c.height;
      ctx.globalAlpha = 1; ctx.fillStyle = hex; ctx.fillRect(0, 0, W, H);
      for (const u of [0, 0.5, 1]) { const g = ctx.createLinearGradient((u - 0.06) * W, 0, (u + 0.06) * W, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, dark ? "rgba(0,0,0,.22)" : "rgba(0,0,0,.14)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect((u - 0.06) * W, 0, 0.12 * W, H); }
      const tg = ctx.createLinearGradient(0, 0, 0, H * 0.12); tg.addColorStop(0, "rgba(0,0,0,.18)"); tg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = tg; ctx.fillRect(0, 0, W, H * 0.12);
      ctx.strokeStyle = dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.09)"; ctx.lineWidth = Math.max(1, W / 1024);
      const yToPx = y => (1 - y / yTop) * H;
      for (const u of [0.002, 0.5, 0.998]) { ctx.beginPath(); ctx.moveTo(u * W, yToPx(hemH)); ctx.lineTo(u * W, yToPx(yTop - 6)); ctx.stroke(); }
      if (!hemH) { ctx.beginPath(); ctx.moveTo(0, yToPx(2.2)); ctx.lineTo(W, yToPx(2.2)); ctx.stroke(); }
      if (T.seam) { ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = Math.max(1.5, W / 700); ctx.beginPath(); ctx.moveTo(0.25 * W, yToPx(hemH)); ctx.lineTo(0.25 * W, yToPx(yTop - 2)); ctx.stroke(); }
      const sides = [["front", o.prints.front || []], ["back", o.prints.back || []]];
      for (const [, list] of sides) for (const pr of list) {
        const box = places[pr.place]; if (!box) continue;
        const img = image(pr.src, inst.repaint); if (!img) continue;
        const C = perimeter(profileAt(prof, box.y));
        let w = (pr.wide && box.wide ? box.wide : box.w) * (pr.scale || 1), h = box.h * (pr.scale || 1);
        const [dw, dh] = fitBox(img, w, h);
        drawPrint(ctx, img, (box.u + box.x / C) * W, yToPx(box.y), dw / C * W, dh / yTop * H, pr.opacity, 0);
      }
      map.t.needsUpdate = true;
    });
    if (inst.ghost) {
      /* garment only: hem at 0, shoulders at yTop, hood pouch to ~67, long sleeves down to ~2 */
      const top = T.hood ? yTop + 3 : yTop + 1.5, bottom = T.sleeve === "long" ? -1 : -0.5;
      const width = T.sleeve === "long" ? 80 : 72;   /* cuff to cuff, sleeves included */
      return { centre: V3(0, (top + bottom) / 2, 0), height: (top - bottom) * 1.12, width: width * 1.1, fov: 11 };
    }
    return { centre: V3(0, 40, 0), height: 122 };
  }
  function stripeRib(ribHex, dark, cw, ch, tubeV) {
    const c = document.createElement("canvas"); c.width = 16; c.height = 128; const x = c.getContext("2d");
    x.fillStyle = ribHex; x.fillRect(0, 0, 16, 128); x.fillStyle = dark ? "#ece6d6" : "#1a1a1c";
    x.fillRect(0, 34, 16, 18); x.fillRect(0, 76, 16, 18);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (tubeV) { /* along the tube v axis: stripes already run across v */ }
    return fabricMat("rib", ribHex, { map: t, rep: [cw, ch], side: THREE.DoubleSide });
  }

  function buildHead(G, type, o, inst) {
    const hex = o.colour, dark = lum(hex) < 0.35;
    const manMat = mannequinMat();
    G.add(ellipsoid(9.6, 12.2, 10.6, 0, 0, 0, manMat, 48));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.8, 16, 32), manMat); neck.position.y = -16; G.add(neck);
    const sh = ellipsoid(21, 7.5, 12, 0, -30, 0, manMat, 40); G.add(sh);
    const live = inst.mode !== "tilt";
    const map = makeMap(live ? 2048 : 1024, live ? 1024 : 512); inst.maps.push(map);
    if (type === "cap") {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(12.6, 64, 32, 0, TAU, 0, Math.PI * 0.56), fabricMat("jersey", hex, { map: map.t, rep: [79, 22] }));
      crown.scale.set(1, 0.9, 1.04); crown.position.y = 1; G.add(crown);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), fabricMat("jersey", hex, {})); btn.position.y = 12.4; G.add(btn);
      /* brim */
      const rows = 10, cols = 40, pos = [], uv = [], R = 12.4, yb = -1.6;
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
        const t = i / rows, s = j / cols * 2 - 1, th = s * 0.78, L = 7.4 * t;
        const x = (R + L) * Math.sin(th), z = (R + L) * Math.cos(th) * 1.04, y = yb - 2.6 * t * t - 2.2 * s * s * t;
        pos.push(x, y, z); uv.push(j / cols, t);
      }
      const bg = gridGeo(pos, uv, rows, cols, false);
      const brim = new THREE.Mesh(bg, fabricMat("jersey", hex, { side: THREE.DoubleSide, rep: [20, 8] })); G.add(brim);
      const band = new THREE.Mesh(new THREE.TorusGeometry(12.5, 0.7, 10, 64), fabricMat("jersey", hex, { rep: [79, 2] })); band.rotation.x = Math.PI / 2; band.position.y = -1.4; band.scale.set(1, 1.04, 1); G.add(band);
      inst.painters.push(() => {
        const { c, ctx } = map, W = c.width, H = c.height; ctx.fillStyle = hex; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.12)"; ctx.lineWidth = Math.max(1, W / 1024);
        for (let k = 0; k < 6; k++) { const u = (k / 6 + 1 / 12) * W; ctx.beginPath(); ctx.moveTo(u, 0); ctx.lineTo(u, H); ctx.stroke(); }
        for (const pr of (o.prints.front || []).filter(p => p.place === "chest" || p.place === "wide")) {
          const img = image(pr.src, inst.repaint); if (!img) continue;
          const w = pr.wide ? 10.5 : 8.5, h = 6.2; const [dw, dh] = fitBox(img, w * (pr.scale || 1), h * (pr.scale || 1));
          const th = 0.34 * Math.PI, C = TAU * 12.6 * Math.sin(th), Hh = 12.6 * 0.95 * Math.PI * 0.56;
          drawPrint(ctx, img, 0.25 * W, (th / (Math.PI * 0.56)) * H, dw / C * W, dh / Hh * H, pr.opacity, 0);
        }
        map.t.needsUpdate = true;
      });
    } else {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(12.3, 64, 32, 0, TAU, 0, Math.PI * 0.6), fabricMat("knit", hex, { rep: [77, 24] }));
      dome.scale.set(1, 1.14, 1.04); dome.position.y = 1; G.add(dome);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(12.9, 12.7, 7.5, 64, 1, true, -Math.PI, TAU), fabricMat("rib", hex, { map: map.t, rep: [80, 7.5], side: THREE.DoubleSide }));
      cuff.scale.set(1, 1, 1.04); cuff.position.y = -3.5; G.add(cuff);
      inst.painters.push(() => {
        const { c, ctx } = map, W = c.width, H = c.height; ctx.fillStyle = hex; ctx.fillRect(0, 0, W, H);
        for (const pr of (o.prints.front || []).filter(p => p.place === "chest" || p.place === "wide")) {
          const img = image(pr.src, inst.repaint); if (!img) continue;
          const w = pr.wide ? 11 : 8.5, h = 5.2; const [dw, dh] = fitBox(img, w * (pr.scale || 1), h * (pr.scale || 1));
          const C = TAU * 12.8;
          drawPrint(ctx, img, 0.5 * W, 0.5 * H, dw / C * W, dh / 7.5 * H, pr.opacity, 0);
        }
        map.t.needsUpdate = true;
      });
    }
    return { centre: V3(0, -5, 0), height: 58 };
  }
  function buildTote(G, o, inst) {
    const hex = o.colour, live = inst.mode !== "tilt";
    const map = makeMap(live ? 1024 : 512, live ? 1024 : 512); inst.maps.push(map);
    const side = fabricMat("canvas", hex, { rep: [40, 40] });
    const front = fabricMat("canvas", hex, { map: map.t, rep: [38, 42] });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(38, 42, 6, 1, 1, 1), [side, side, side, side, front, side]); bag.position.y = -4; G.add(bag);
    for (const s of [1, -1]) {
      const h = tube({ pts: [V3(-11, 16, s * 2.4), V3(-12, 30, s * 2.6), V3(0, 38, s * 2.8), V3(12, 30, s * 2.6), V3(11, 16, s * 2.4)], radius: () => 1.2, segs: 24, cols: 12 });
      G.add(new THREE.Mesh(h, fabricMat("canvas", hex, { rep: [8, 60] })));
    }
    inst.painters.push(() => {
      const { c, ctx } = map, W = c.width, H = c.height; ctx.fillStyle = hex; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 2; ctx.strokeRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94);
      for (const pr of (o.prints.front || []).filter(p => p.place === "chest" || p.place === "wide")) {
        const img = image(pr.src, inst.repaint); if (!img) continue;
        const [dw, dh] = fitBox(img, 22 * (pr.scale || 1), 22 * (pr.scale || 1));
        drawPrint(ctx, img, 0.5 * W, 0.5 * H, dw / 38 * W, dh / 42 * H, pr.opacity, 0);
      }
      map.t.needsUpdate = true;
    });
    return { centre: V3(0, 6, 0), height: 72 };
  }
  function buildSticker(G, o, inst) {
    const hex = o.colour;
    const map = makeMap(1024, 1024); inst.maps.push(map);
    const shape = new THREE.Shape(); const r = 2.4, s = 6;
    shape.moveTo(-s + r, -s); shape.lineTo(s - r, -s); shape.quadraticCurveTo(s, -s, s, -s + r); shape.lineTo(s, s - r); shape.quadraticCurveTo(s, s, s - r, s); shape.lineTo(-s + r, s); shape.quadraticCurveTo(-s, s, -s, s - r); shape.lineTo(-s, -s + r); shape.quadraticCurveTo(-s, -s, -s + r, -s);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false });
    map.t.repeat.set(1 / 12, 1 / 12); map.t.offset.set(0.5, 0.5);
    const top = new THREE.MeshPhysicalMaterial({ map: map.t, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 1 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xf3f3ef, roughness: 0.6 });
    const m = new THREE.Mesh(g, [top, edge]); m.rotation.z = -0.12; G.add(m);
    inst.painters.push(() => {
      const { c, ctx } = map, W = c.width, H = c.height;
      ctx.fillStyle = "#f6f6f3"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = hex; const p = W * 0.07, rr = W * 0.16;
      ctx.beginPath(); ctx.roundRect(p, p, W - 2 * p, H - 2 * p, rr); ctx.fill();
      for (const pr of (o.prints.front || []).filter(p => p.place === "chest" || p.place === "wide")) {
        const img = image(pr.src, inst.repaint); if (!img) continue;
        const [dw, dh] = fitBox(img, 9 * (pr.scale || 1), 9 * (pr.scale || 1));
        drawPrint(ctx, img, 0.5 * W, 0.5 * H, dw / 12 * W, dh / 12 * H, pr.opacity, 0);
      }
      map.t.needsUpdate = true;
    });
    return { centre: V3(0, 0, 0), height: 20 };
  }

  /* ======================= scene / instance ======================= */
  const registry = new Set();
  let loopOn = false;
  const io = new IntersectionObserver(es => { for (const e of es) { const g = e.target.__g; if (g) { g.visible = e.isIntersecting; if (g.visible) { g.dirty = true; wake(); } } } }, { rootMargin: "120px" });
  function wake() { if (!loopOn) { loopOn = true; requestAnimationFrame(loop); } }
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(50, now - last); last = now; let any = false;
    for (const g of registry) { if (g.visible && g.scene) { if (g.step(dt, now)) any = true; } }
    if (any) requestAnimationFrame(loop); else loopOn = false;
  }
  function ensureSize(w, h) {
    const c = renderer.domElement; if (w > c.width || h > c.height) renderer.setSize(Math.min(4096, Math.max(w, c.width)), Math.min(4096, Math.max(h, c.height)), false);
  }
  const sp = (c, t, k) => c + (t - c) * k;

  class Garment {
    constructor(el, opts = {}) {
      this.el = el; this.opts = opts; this.mode = opts.mode || "drag"; this.idle = !!opts.idle && !REDUCED && this.mode !== "tilt"; this.ghost = !!opts.ghost; this.hoverFlip = opts.hoverFlip !== false;
      el.classList.add("g3d--gl"); el.innerHTML = "";
      this.canvas = document.createElement("canvas"); this.canvas.className = "g3d-canvas"; this.canvas.setAttribute("role", "img");
      if (opts.label) this.canvas.setAttribute("aria-label", opts.label);
      el.appendChild(this.canvas); this.ctx = this.canvas.getContext("2d");
      this.ry = 0; this.rx = 0; this.target = 0; this.turns = 0; this.vy = 0; this.spin = false; this.drag = null; this.hover = null; this.used = false;
      this.visible = false; this.dirty = true; this.maps = []; this.painters = []; this.scene = null; this.painted = false; this.hovering = false; this.t0 = performance.now();
      this.repaint = () => { this.paint(); this.dirty = true; wake(); };
      el.__g = this; registry.add(this); io.observe(el);
      this.ro = new ResizeObserver(() => { this.dirty = true; wake(); }); this.ro.observe(el);
      this.build();
      this.bind();
    }
    build() {
      this.disposeScene();
      const o = this.opts;
      const scene = new THREE.Scene(); scene.environment = ENV;
      const key = new THREE.DirectionalLight(0xfff1e4, 2.0); key.position.set(-70, 130, 160);
      const fill = new THREE.DirectionalLight(0xdfe7ff, 0.55); fill.position.set(130, 40, 90);
      const rim = new THREE.DirectionalLight(0xffffff, 1.3); rim.position.set(50, 110, -160);
      const rim2 = new THREE.DirectionalLight(0xff4a30, 0.7); rim2.position.set(-120, 60, -120);
      scene.add(key, fill, rim, rim2, new THREE.HemisphereLight(0x3a3a42, 0x060607, 0.3));
      const pivot = new THREE.Group(), G = new THREE.Group(); pivot.add(G); scene.add(pivot);
      const type = TYPES[o.type] ? o.type : "tee";
      let frame;
      if (type === "cap" || type === "beanie") frame = buildHead(G, type, o, this);
      else if (type === "tote") frame = buildTote(G, o, this);
      else if (type === "sticker") frame = buildSticker(G, o, this);
      else frame = buildApparel(G, type, o, this);
      G.position.copy(frame.centre).negate(); pivot.position.copy(frame.centre);
      const fov = frame.fov || 18;
      const cam = new THREE.PerspectiveCamera(fov, 1, 10, 4000);
      const d = (frame.height / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      cam.position.set(0, frame.centre.y + (frame.fov ? 0 : frame.height * 0.08), d); cam.lookAt(frame.centre);
      this.scene = scene; this.camera = cam; this.pivot = pivot; this.frame = frame; this.flat = type === "sticker" || type === "tote";
      this.paint(); this.dirty = true; wake();
    }
    paint() { for (const p of this.painters) p(); this.painted = true; }
    disposeScene() {
      if (!this.scene) return;
      this.scene.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { const ms = Array.isArray(m.material) ? m.material : [m.material]; for (const mt of ms) { for (const k of ["map", "normalMap", "alphaMap"]) if (mt[k]) mt[k].dispose(); mt.dispose(); } } });
      this.scene = null; this.painters = []; this.maps = [];
    }
    set(opts) { Object.assign(this.opts, opts); this.build(); }
    flip() { this.turns += 1; this.spin = false; this.used = true; this.el.classList.add("is-used"); wake(); }
    showFront() { this.turns = Math.round(this.ry / 360) * 2; this.spin = false; if (!this.rendered) this.ry = this.turns * 180; wake(); }
    showBack() { this.turns = Math.round(this.ry / 360) * 2 + 1; this.spin = false; if (!this.rendered) this.ry = this.turns * 180; wake(); }
    destroy() { registry.delete(this); io.unobserve(this.el); this.ro.disconnect(); this.disposeScene(); this.el.__g = null; }
    bind() {
      const el = this.el;
      if (this.mode === "none") return;
      if (this.mode === "tilt") {
        el.addEventListener("pointerenter", e => { if (e.pointerType === "touch") return; this.hovering = true; if (!this.scene) this.build(); clearTimeout(this.hT); if (this.hoverFlip) this.hT = setTimeout(() => { this.turns = 1; wake(); }, 450); wake(); });
        el.addEventListener("pointermove", e => { if (!this.hovering) return; const r = el.getBoundingClientRect(); this.hover = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 }; wake(); });
        el.addEventListener("pointerleave", () => { this.hovering = false; this.hover = null; clearTimeout(this.hT); if (this.hoverFlip) this.turns = 0; wake(); });
        return;
      }
      el.addEventListener("pointerdown", e => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        el.setPointerCapture(e.pointerId);
        this.drag = { x: e.clientX, y: e.clientY, ry: this.ry, rx: this.rx, lx: e.clientX, lt: performance.now(), v: 0 };
        this.spin = false; this.vy = 0; this.used = true; el.classList.add("is-drag", "is-used"); wake();
      });
      el.addEventListener("pointermove", e => {
        const d = this.drag; if (!d) return;
        const now = performance.now(), dt = Math.max(1, now - d.lt);
        d.v = (e.clientX - d.lx) / dt * 16.667 * 0.6; d.lx = e.clientX; d.lt = now;
        this.ry = d.ry + (e.clientX - d.x) * 0.6;
        this.rx = Math.max(-25, Math.min(25, d.rx - (e.clientY - d.y) * 0.2));
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) el.dataset.dragged = "1";
        wake();
      });
      const up = () => {
        const d = this.drag; if (!d) return;
        this.drag = null; el.classList.remove("is-drag");
        if (performance.now() - d.lt > 80) d.v = 0;
        if (Math.abs(d.v) > 1.2) { this.spin = true; this.vy = Math.max(-40, Math.min(40, d.v)); }
        else { this.turns = Math.round(this.ry / 180); this.spin = false; }
        wake(); setTimeout(() => { delete el.dataset.dragged; }, 0);
      };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      el.addEventListener("dragstart", e => e.preventDefault());
    }
    /* returns true while still animating */
    step(dt, now) {
      let moving = false;
      if (this.drag) moving = true;
      else if (this.spin) { this.ry += this.vy; this.vy *= 0.955; if (Math.abs(this.vy) < 0.35) { this.spin = false; this.turns = Math.round(this.ry / 180); } moving = true; }
      else {
        let target = this.turns * 180, rxT = 0;
        if (this.hover) { target += this.hover.x * 16; rxT = -this.hover.y * 10; }
        if (this.idle && !this.used && !this.hover) { const t = (now - this.t0) / 1000; target += Math.sin(t * 0.7) * 7; rxT = Math.sin(t * 0.45) * 2; moving = true; }
        this.ry = sp(this.ry, target, 0.1); this.rx = sp(this.rx, rxT, 0.12);
        if (Math.abs(this.ry - target) > 0.02 || Math.abs(this.rx - rxT) > 0.02) moving = true; else { this.ry = target; this.rx = rxT; }
      }
      if (moving || this.dirty) { this.render(); this.dirty = false; }
      if (!moving && this.mode === "tilt" && !this.hovering && this.painted && this.allLoaded()) this.disposeScene();
      return moving;
    }
    allLoaded() {
      const o = this.opts; const all = [...(o.prints.front || []), ...(o.prints.back || [])];
      return all.every(p => { const im = IMG[p.src]; return im && im.complete; });
    }
    render() {
      if (!this.scene) return;
      const r = this.el.getBoundingClientRect(); if (r.width < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, this.mode === "tilt" ? 1.5 : 2);
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      ensureSize(w, h);
      this.pivot.rotation.y = THREE.MathUtils.degToRad(this.ry);
      this.pivot.rotation.x = THREE.MathUtils.degToRad(this.rx * (this.flat ? 0.6 : 1));
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      if (this.frame.width) {
        const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        this.camera.position.z = Math.max(this.frame.height / 2 / t, this.frame.width / 2 / (t * this.camera.aspect));
      }
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
      renderer.render(this.scene, this.camera);
      const src = renderer.domElement;
      this.ctx.clearRect(0, 0, w, h);
      this.ctx.drawImage(src, 0, src.height - h, w, h, 0, 0, w, h);
      this.rendered = true;
    }
  }
  Garment.svg = (opts, side) => SVG ? SVG.svg(opts, side) : "";
  Garment.wake = wake;
  Garment.SHAPES = SVG ? SVG.SHAPES : {};
  Garment.three = THREE;
  window.Garment = Garment;
  window.Garment3D = true;
})();
