/* =========================================================
   Loading screen. A crayon scribble bar extends as fonts, the
   spinning head frames and the card images load. Then the green
   is scribbled out, revealing the page, and whatever is on screen
   plays its entry animation.
   ========================================================= */
(() => {
"use strict";

const html = document.documentElement;
const loader = document.getElementById("loader");
const bar = loader.querySelector(".loader-bar");
const wipe = loader.querySelector(".loader-wipe");
const inner = loader.querySelector(".loader-inner");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CREAM = "#DDD7CF";
const GREEN = getComputedStyle(html).getPropertyValue("--green").trim() || "#2e541e";
const MIN_MS = 1000, MAX_MS = 9000;
const t0 = performance.now();
const DPR = () => Math.min(2, devicePixelRatio || 1);

/* ---------- What we wait for ---------- */
const img = src => new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = src; });
const jobs = [document.fonts ? document.fonts.ready : Promise.resolve()];
for (const dir of ["crayon", "photo"]) folioHead.files(dir).forEach(s => jobs.push(img(s)));
new Set([...document.querySelectorAll("#cards img, .wcard img")].map(i => i.getAttribute("src"))).forEach(s => jobs.push(img(s)));
let done = 0;
jobs.forEach(j => j.then(() => done++));
const progress = () => done / jobs.length;
const allLoaded = Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, MAX_MS))]);

/* ---------- The scribble bar: zigzag crayon strokes laid down as it fills ---------- */
const BW = 250, BH = 28;
const bctx = bar.getContext("2d");
(() => { const d = DPR(); bar.width = BW * d; bar.height = BH * d; bctx.scale(d, d); })();
bctx.lineCap = "round"; bctx.lineJoin = "round";
let penX = 0, penY = BH - 4, up = true, shown = 0;
function scribbleTo(x) {
  while (penX < x) {
    const nx = Math.min(BW, penX + 3 + Math.random() * 3);
    const ny = up ? 2 + Math.random() * 5 : BH - 2 - Math.random() * 5;
    // a few rough passes per stroke so it reads as crayon, not a vector line
    for (let k = 0; k < 3; k++) {
      bctx.strokeStyle = CREAM;
      bctx.globalAlpha = 0.55 + Math.random() * 0.35;
      bctx.lineWidth = 1.6 + Math.random() * 1.6;
      bctx.beginPath();
      bctx.moveTo(penX + (Math.random() - 0.5) * 1.5, penY + (Math.random() - 0.5) * 1.5);
      bctx.lineTo(nx + (Math.random() - 0.5) * 1.5, ny + (Math.random() - 0.5) * 1.5);
      bctx.stroke();
    }
    penX = nx; penY = ny; up = !up;
  }
  bctx.globalAlpha = 1;
}

/* ---------- Hide what will animate in, so nothing pops before the entry ---------- */
const page = html.classList.contains("contact-open") ? "contact" : html.classList.contains("work-open") ? "work"
  : html.classList.contains("about-open") ? "about" : html.classList.contains("case-open") ? "case" : "home";
const nav = [...document.querySelectorAll(".nav-pill, .nav-right")];
const q = s => [...document.querySelectorAll(s)];
const sets = {
  home:    { lead: () => q("#intro .line"), head: q("#head"), rest: q("#hint > *, .bottom .text-links") },
  work:    { lead: () => [], head: [], rest: q(".wcard, .work-bottom") },
  about:   { lead: () => [], head: q(".about-portrait"), rest: q(".about-intro, #aboutHint > *") },
  contact: { lead: () => [], head: [], rest: q(".contact-field, .contact-row") },
  case:    { lead: () => [], head: [], rest: [] },
}[page];
gsap.config({ nullTargetWarn: false });              // some pages have no head or lead lines
if (!calm) {
  gsap.set(nav, { y: -24, autoAlpha: 0 });
  gsap.set(sets.head, { autoAlpha: 0, scale: 0.94 });
  gsap.set(sets.rest, { autoAlpha: 0, y: 16 });
}

function entry() {
  if (calm) return;
  const lines = sets.lead();                          // the intro is split into lines once fonts are in
  const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
  tl.to(nav, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.08, clearProps: "transform,opacity,visibility" }, 0);
  if (lines.length) tl.from(lines, { yPercent: 110, duration: 0.7, stagger: 0.08, ease: "power3.out" }, 0.1);
  tl.to(sets.head, { autoAlpha: 1, scale: 1, duration: 0.9, clearProps: "transform,opacity,visibility" }, 0.2);
  tl.to(sets.rest, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07, clearProps: "transform,opacity,visibility" }, 0.5);
}

/* ---------- Scribbled out: huge crayon strokes erase the green ---------- */
function scribbleOut() {
  return new Promise(resolve => {
    const W = innerWidth, H = innerHeight, d = DPR();
    wipe.width = W * d; wipe.height = H * d;
    const c = wipe.getContext("2d");
    c.scale(d, d);
    c.fillStyle = GREEN; c.fillRect(0, 0, W, H);
    loader.classList.add("is-wiping");
    if (calm) { gsap.to(loader, { autoAlpha: 0, duration: 0.3, onComplete: resolve }); return; }
    const LW = Math.max(W, H) * 0.14;               // stroke width
    const step = LW * 0.8;                         // how far each zig moves along
    const pts = [];
    let x = -LW, top = true;
    while (x < W + LW) { pts.push({ x, y: top ? -LW * 1.3 : H + LW * 1.3 }); x += step * (0.8 + Math.random() * 0.4); top = !top; }
    // and scribble back across, between the first strokes, so no green is left
    for (let i = pts.length - 2; i >= 0; i--) pts.push({ x: (pts[i].x + pts[i + 1].x) / 2, y: pts[i].y });
    c.globalCompositeOperation = "destination-out";
    // the crayon tip: solid in the middle, breaking into specks towards its edge
    const SPACING = LW * 0.12;
    const tip = document.createElement("canvas"), TS = 128;
    tip.width = tip.height = TS;
    const tc = tip.getContext("2d"), id = tc.createImageData(TS, TS);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const d = Math.hypot(x - TS / 2 + 0.5, y - TS / 2 + 0.5) / (TS / 2);
      const keep = d < 0.62 ? 1 : d > 1 ? 0 : Math.pow(1 - (d - 0.62) / 0.38, 1.6);
      id.data[(y * TS + x) * 4 + 3] = Math.random() < keep ? 255 : 0;
    }
    tc.putImageData(id, 0, 0);
    const DUR = 1300, start = performance.now();
    let drawn = 0;                                   // how far along the zigzag, in segments
    gsap.to(inner, { autoAlpha: 0, duration: 0.2 });
    const frame = now => {
      const t = Math.min(1, (now - start) / DUR);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;   // ease-in-out
      const target = e * (pts.length - 1);
      // lay down the zigzag from where we got to last frame, up to the eased target,
      // stamping a grainy crayon tip along it so the edge stays rough
      for (let i = Math.floor(drawn); i < Math.ceil(target) && i < pts.length - 1; i++) {
        const f0 = Math.max(drawn, i) - i, f1 = Math.min(target, i + 1) - i;
        if (f1 <= f0) continue;
        const A = pts[i], B = pts[i + 1], len = Math.hypot(B.x - A.x, B.y - A.y);
        for (let f = f0; f < f1; f += SPACING / len) {
          const r = LW * (0.9 + Math.random() * 0.2);
          c.drawImage(tip, A.x + (B.x - A.x) * f - r / 2, A.y + (B.y - A.y) * f - r / 2, r, r);
        }
      }
      drawn = target;
      if (t < 1) requestAnimationFrame(frame);
      else gsap.to(wipe, { autoAlpha: 0, duration: 0.25, onComplete: resolve });   // clear any crumbs
    };
    requestAnimationFrame(frame);
  });
}

/* ---------- Run ---------- */
let finished = false;
allLoaded.then(() => { finished = true; });
function tick() {
  const want = (finished ? 1 : progress()) * BW;
  shown += (want - shown) * 0.12 + (want > shown ? 0.6 : 0);  // eases, but always creeps forward
  if (shown > want) shown = want;
  scribbleTo(shown);
  const ready = finished && shown >= BW - 0.5 && performance.now() - t0 >= MIN_MS;
  if (!ready) return requestAnimationFrame(tick);
  setTimeout(() => {
    setTimeout(entry, calm ? 0 : 350);                // the page starts arriving as the green is erased
    scribbleOut().then(() => {
      loader.hidden = true;
      html.classList.remove("is-loading");
    });
  }, 150);
}
requestAnimationFrame(tick);
})();
