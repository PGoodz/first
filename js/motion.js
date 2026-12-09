/* motion.js — scroll-driven motion for Straight Goodz.
   One scroll listener, one rAF loop, transforms only. Respects prefers-reduced-motion. */
(function () {
  "use strict";
  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- reveals ---------- */
  const rio = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add("is-in"); rio.unobserve(e.target); }
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  function observeReveals(root = document) { $$(".rv, .card", root).forEach(el => { if (!el.classList.contains("is-in")) rio.observe(el); }); }
  window.observeReveals = observeReveals;

  /* ---------- scroll state ---------- */
  const header = $("#siteHeader"), bar = $("#progressBar");
  const hero = $("#hero"), heroInner = $(".hero-inner"), rac = $("#heroRaccoon");
  const par = $$("[data-parallax]").map(el => ({ el, k: parseFloat(el.dataset.parallax) || 0, sec: el.closest("section, header, footer") || el }));
  const lineage = $("#lineage"), linBar = $("#lineageBar"), linYear = $("#lineageYear");
  const linSteps = $$("#lineageSteps li"), linFigs = $$("#lineageStack .lin");
  const YEARS = ["2012", "2017", "2024", "2026"];
  let linIdx = -1;

  let y = window.scrollY, lastY = y, vel = 0, ticking = false, docH = 1, vh = innerHeight;
  function measure() { docH = Math.max(1, document.documentElement.scrollHeight - innerHeight); vh = innerHeight; }
  measure(); addEventListener("resize", measure, { passive: true });

  function onScroll() {
    y = window.scrollY;
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  }
  addEventListener("scroll", onScroll, { passive: true });

  function frame() {
    ticking = false;
    vel = y - lastY; lastY = y;
    header.classList.toggle("is-solid", y > 40);
    bar.style.transform = `scaleX(${(y / docH).toFixed(4)})`;

    if (!REDUCE) {
      for (const p of par) {
        const r = p.sec.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const centre = r.top + r.height / 2 - vh / 2;   // px from viewport centre
        p.el.style.transform = `translate3d(0,${(-centre * p.k).toFixed(1)}px,0)`;
      }
      if (hero) {
        const t = clamp(y / (vh * 0.9), 0, 1);
        heroInner.style.opacity = (1 - t * 1.1).toFixed(3);
        heroInner.style.transform = `translate3d(0,${(t * 120).toFixed(1)}px,0) scale(${(1 - t * 0.08).toFixed(3)})`;
      }
    }
    if (lineage) {
      const r = lineage.getBoundingClientRect();
      const span = Math.max(1, r.height - vh);
      const t = clamp(-r.top / span, 0, 1);
      linBar.style.transform = `scaleX(${t.toFixed(4)})`;
      const idx = clamp(Math.floor(t * 4 - 0.0001), 0, 3);
      if (idx !== linIdx) {
        linIdx = idx;
        linSteps.forEach((li, i) => li.classList.toggle("is-on", i === idx));
        linFigs.forEach((f, i) => { f.classList.toggle("is-on", i === idx); f.classList.toggle("is-past", i < idx); });
        linYear.textContent = YEARS[idx];
      }
    }
  }

  /* ---------- hero pointer parallax ---------- */
  if (hero && rac && FINE && !REDUCE) {
    let tx = 0, ty = 0, cx = 0, cy = 0, run = false;
    function ease() {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      rac.style.setProperty("--mx", cx.toFixed(1) + "px");
      rac.style.setProperty("--my", cy.toFixed(1) + "px");
      rac.style.setProperty("--mr", (cx * 0.06).toFixed(2) + "deg");
      if (Math.abs(tx - cx) > 0.1 || Math.abs(ty - cy) > 0.1) requestAnimationFrame(ease); else run = false;
    }
    const kick = () => { if (!run) { run = true; requestAnimationFrame(ease); } };
    hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - .5) * 36; ty = ((e.clientY - r.top) / r.height - .5) * 26; kick();
    });
    hero.addEventListener("pointerleave", () => { tx = ty = 0; kick(); });
  }

  /* ---------- marquees (scroll velocity aware) ---------- */
  const tracks = $$(".marquee-track").map(el => {
    const html = el.innerHTML; let n = 1;
    while (el.scrollWidth < innerWidth * 2 && n < 8) { el.innerHTML += html; n++; }
    return { el, x: 0, w: el.scrollWidth / n };
  });
  let mLast = 0;
  function marquee(now) {
    const dt = Math.min(48, now - mLast) / 16.667; mLast = now;
    const boost = REDUCE ? 0 : clamp(Math.abs(vel) * 0.12, 0, 6);
    vel *= 0.9;
    for (const t of tracks) {
      const r = t.el.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      t.x -= (REDUCE ? 0.4 : 1.1 + boost) * dt;
      if (t.x <= -t.w) t.x += t.w;
      t.el.style.transform = `translate3d(${t.x.toFixed(1)}px,0,0)`;
    }
    requestAnimationFrame(marquee);
  }
  if (tracks.length) requestAnimationFrame(now => { mLast = now; marquee(now); });

  /* ---------- tilt cards (data-tilt) ---------- */
  if (FINE && !REDUCE) {
    $$("[data-tilt]").forEach(el => {
      el.addEventListener("pointermove", e => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, yy = (e.clientY - r.top) / r.height - .5;
        el.style.transform = `perspective(900px) rotateX(${(-yy * 14).toFixed(2)}deg) rotateY(${(x * 14).toFixed(2)}deg) translateZ(6px)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
  }

  /* ---------- custom cursor ---------- */
  const cur = $("#cursor");
  if (cur && FINE && !REDUCE) {
    let cx = -100, cy = -100, px = -100, py = -100, on = false;
    function move() {
      px += (cx - px) * 0.35; py += (cy - py) * 0.35;
      cur.style.left = px.toFixed(1) + "px"; cur.style.top = py.toFixed(1) + "px";
      if (Math.abs(cx - px) > 0.2 || Math.abs(cy - py) > 0.2) requestAnimationFrame(move); else on = false;
    }
    addEventListener("pointermove", e => {
      cx = e.clientX; cy = e.clientY;
      document.body.classList.add("has-cursor");
      const hot = e.target.closest && e.target.closest("a, button, .g3d, [data-open]");
      cur.classList.toggle("is-hot", !!hot);
      if (!on) { on = true; requestAnimationFrame(move); }
    }, { passive: true });
    document.documentElement.addEventListener("mouseleave", () => document.body.classList.remove("has-cursor"));
  }

  observeReveals();
  frame();
})();
