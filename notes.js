/* =========================================================
   "Leave a mark": visitors draw a picture on a note. On Submit the
   drawing is trimmed to a transparent PNG and lands, small and
   slightly tilted, somewhere on About that is clear of the spinning
   portrait, the nav bar and every piece of text.

   Edit mode: open About as #about-edit, enter the password, and each
   drawing gets a ✕. The password check runs in the browser, so it keeps
   people out of the page but can't protect shared data: that needs the
   server sign-in described below.

   Storage: for now drawings are kept in this browser (localStorage),
   so each visitor only sees their own. When the site goes online,
   swap `store` for the shared database (same three functions), check
   each drawing with an AI moderation model on the server before it is
   saved, and put edit mode behind a sign-in.
   ========================================================= */
(() => {
"use strict";

const about = document.getElementById("about");
const inner = about.querySelector(".about-inner");
const openBtn = document.getElementById("leaveMark");
const dialog = document.getElementById("noteDialog");
const card = dialog.querySelector(".note-card");
const pad = dialog.querySelector(".note-pad");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const W = 340, H = 300, MAX_NOTES = 40, SIZE = 90;   // SIZE: the longer side of a landed drawing
const GREEN = getComputedStyle(document.documentElement).getPropertyValue("--green").trim() || "#2e541e";

/* ---------- Storage (local for now) ---------- */
const KEY = "folio-drawings";
const store = {
  async list() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  },
  async add(note) {
    const all = (await this.list()).concat(note).slice(-MAX_NOTES);
    for (;;) {
      try { localStorage.setItem(KEY, JSON.stringify(all)); break; }
      catch { if (!all.length) break; all.shift(); }        // full: drop the oldest
    }
  },
  async remove(id) {
    localStorage.setItem(KEY, JSON.stringify((await this.list()).filter(n => n.id !== id)));
  }
};

/* ---------- Drawing pad ---------- */
const ctx = pad.getContext("2d");
let dpr = 1, drawn = false, drawing = false, lastPt = null;
function sizePad() {
  dpr = Math.min(2, devicePixelRatio || 1);
  pad.width = W * dpr; pad.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2.5; ctx.strokeStyle = GREEN; ctx.fillStyle = GREEN;
}
const pt = e => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
pad.addEventListener("pointerdown", e => {
  if (e.button > 0) return;
  drawing = true; lastPt = pt(e);
  pad.setPointerCapture(e.pointerId);
  // a single tap still leaves a dot
  ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, 1.25, 0, Math.PI * 2); ctx.fill();
  if (!drawn) { drawn = true; card.classList.add("has-mark"); }
  e.preventDefault();
});
pad.addEventListener("pointermove", e => {
  if (!drawing) return;
  const p = pt(e);
  ctx.beginPath(); ctx.moveTo(lastPt.x, lastPt.y); ctx.lineTo(p.x, p.y); ctx.stroke();
  lastPt = p;
});
const lift = () => { drawing = false; };
pad.addEventListener("pointerup", lift);
pad.addEventListener("pointercancel", lift);

// Cut the drawing down to its strokes, as a transparent PNG
function trimmed() {
  const { width: cw, height: ch } = pad;
  const data = ctx.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (data[(y * cw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const padPx = Math.round(3 * dpr);
  x0 = Math.max(0, x0 - padPx); y0 = Math.max(0, y0 - padPx);
  x1 = Math.min(cw - 1, x1 + padPx); y1 = Math.min(ch - 1, y1 + padPx);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  out.getContext("2d").drawImage(pad, x0, y0, w, h, 0, 0, w, h);
  return { png: out.toDataURL("image/png"), ratio: w / h };
}

/* ---------- Open / close ---------- */
let opener = null;
const behind = [document.getElementById("nav"), about];      // out of reach while the card is open
const lock = on => behind.forEach(el => { el.inert = on; });
function open() {
  opener = document.activeElement;
  drawn = false; sizePad(); card.classList.remove("has-mark");
  dialog.hidden = false;
  lock(true);
  dialog.querySelector(".note-close").focus({ preventScroll: true });
  if (!calm) gsap.fromTo(card, { scale: 0.9, opacity: 0, rotate: -2 }, { scale: 1, opacity: 1, rotate: 0, duration: 0.35, ease: "power2.out" });
}
function close() {
  if (dialog.hidden) return Promise.resolve();
  return new Promise(done => {
    const end = () => { dialog.hidden = true; lock(false); gsap.set(card, { clearProps: "all" }); done(); };
    if (calm) return end();
    gsap.to(card, { scale: 0.9, opacity: 0, duration: 0.25, ease: "power2.in", onComplete: end });
  });
}
const closeAndReturn = () => close().then(() => opener && opener.focus({ preventScroll: true }));
openBtn.addEventListener("click", open);
dialog.querySelector(".note-close").addEventListener("click", closeAndReturn);
dialog.addEventListener("pointerdown", e => { if (e.target === dialog) closeAndReturn(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !dialog.hidden) closeAndReturn(); });
addEventListener("folio:pageleave", e => { if (e.detail === "about") { dialog.hidden = true; lock(false); } });

/* ---------- Submit ---------- */
dialog.querySelector(".note-submit").addEventListener("click", async () => {
  const pic = drawn && trimmed();
  if (!pic) { if (!calm) gsap.fromTo(card, { x: -6 }, { x: 0, duration: 0.4, ease: "elastic.out(1,0.3)" }); return; }
  const note = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    drawing: pic.png, ratio: +pic.ratio.toFixed(3),
    rot: +(Math.random() * 16 - 8).toFixed(1), at: Date.now()
  };
  await store.add(note);
  await close();
  // glide to where it will land, then it pops in
  await render();
  const el = landing.querySelector(`[data-id="${note.id}"]`);
  if (el && !calm) gsap.set(el.firstChild, { scale: 0, opacity: 0 });
  const y = el ? Math.max(0, el.offsetTop - about.clientHeight * 0.4) : 0;
  const wait = window.folioAboutGlideTo ? window.folioAboutGlideTo(y) : 0;
  setTimeout(() => land(note.id), Math.min(wait || 0, 900) + 100);
});

/* ---------- Placement: never on the portrait, the nav bar or any text ---------- */
const landing = document.createElement("div");
landing.className = "notes-landing";
inner.prepend(landing);

// Same drawing, same spot on the same screen size: a tiny seeded random from its id
function seeded(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const GAP = 12;   // breathing room around everything
function blockers() {
  const base = inner.getBoundingClientRect();
  const rel = r => ({ l: r.left - base.left - GAP, t: r.top - base.top - GAP, r: r.right - base.left + GAP, b: r.bottom - base.top + GAP });
  const els = [about.querySelector(".about-portrait"), ...about.querySelectorAll(".about-intro, .role, .about-skills h2, .skill, #leaveMark, .mark-squiggle, .about-hint, .about-bottom a")];
  const list = [];
  for (const el of els) {
    // text: each line's own box, so drawings can tuck beside short lines
    let rects = [el.getBoundingClientRect()];
    if (el.matches(".about-intro")) { const g = document.createRange(); g.selectNodeContents(el); rects = [...g.getClientRects()]; }
    rects.forEach(r => r.width && list.push(rel(r)));
  }
  // the nav bar, while the page sits at the top
  const nav = document.querySelector(".nav");
  if (nav) { const n = nav.getBoundingClientRect(); list.push({ l: -1e4, t: -1e4, r: 1e4, b: n.bottom - (base.top + about.scrollTop) + GAP }); }
  return list;
}
const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

function footprint(n) {
  const w = n.ratio >= 1 ? SIZE : SIZE * n.ratio, h = n.ratio >= 1 ? SIZE / n.ratio : SIZE;
  const a = Math.abs(n.rot) * Math.PI / 180;
  return { w, h, bw: w * Math.cos(a) + h * Math.sin(a), bh: w * Math.sin(a) + h * Math.cos(a) };
}

async function render() {
  if (about.hidden) return;
  const notes = await store.list();
  const areaW = inner.clientWidth;
  // the landing area: anywhere on About that is clear (beside the portrait first, on wide screens)
  const areaH = inner.offsetHeight;
  const intro = about.querySelector(".about-intro");
  const topH = intro.offsetTop + intro.offsetHeight;
  const blocked = blockers();
  const placed = [];
  const nodes = [];
  // newest first, so a fresh drawing always finds a spot
  for (const n of notes.slice().reverse()) {
    if (!n.drawing || !n.drawing.startsWith("data:image/png")) continue;
    const f = footprint(n), rnd = seeded(n.id);
    let spot = null;
    for (let i = 0; i < 300 && !spot; i++) {
      // try the top (around the portrait) first, then anywhere clear on the page
      const h = i < 150 ? topH : areaH;
      const x = rnd() * Math.max(0, areaW - f.bw), y = rnd() * Math.max(0, h - f.bh);
      const box = { l: x, t: y, r: x + f.bw, b: y + f.bh };
      if (blocked.some(b => hit(box, b)) || placed.some(b => hit(box, b))) continue;
      spot = box;
    }
    if (!spot) continue;               // no clear spot left: it waits rather than cover anything
    placed.push(spot);
    const el = document.createElement("div");
    el.className = "landed"; el.dataset.id = n.id;
    el.style.cssText = `left:${spot.l + (f.bw - f.w) / 2}px;top:${spot.t + (f.bh - f.h) / 2}px;width:${f.w}px;height:${f.h}px;--rot:${n.rot}deg`;
    const img = new Image(); img.alt = "A drawing left by a visitor"; img.src = n.drawing; el.append(img);
    const x = document.createElement("button");
    x.type = "button"; x.className = "landed-remove"; x.setAttribute("aria-label", "Remove this drawing");
    x.innerHTML = '<svg width="9" height="9" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener("click", async () => { await store.remove(n.id); render(); });
    el.append(x);
    nodes.push(el);
  }
  landing.replaceChildren(...nodes);
}
function land(id) {
  const el = landing.querySelector(`[data-id="${id}"] img`);
  if (!el || calm) return;
  gsap.fromTo(el, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.7)" });
}

/* ---------- Edit mode (#about-edit) ---------- */
// Only a salted hash of the password is kept here, never the password itself
const EDIT_SALT = "51dbd8119ffb2d57d880eba835800b8f", EDIT_HASH = "7a361c18cf73e76c1cd12e431f58d966053f1a87d8c60a82030d1b56066e5434", EDIT_ROUNDS = 600000;
const EDIT_OK = "folio-edit";                        // remembered until the tab closes
const gate = document.getElementById("editDialog");
const gateForm = gate.querySelector("form"), gateInput = gateForm.elements.password, gateNote = gate.querySelector(".edit-note");
const bytes = hex => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
const unlocked = () => { try { return sessionStorage.getItem(EDIT_OK) === "1"; } catch { return false; } };

async function rightPassword(text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(text), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(EDIT_SALT), iterations: EDIT_ROUNDS }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("") === EDIT_HASH;
}
function showGate(on) {
  if (gate.hidden === !on) return;
  gate.hidden = !on;
  lock(on);
  gateForm.reset(); gateNote.textContent = "";
  if (on) gateInput.focus({ preventScroll: true });
}
function syncEdit() {
  const wanted = location.hash === "#about-edit", ok = unlocked();
  about.classList.toggle("notes-edit", wanted && ok);
  showGate(wanted && !ok);
}
const leaveGate = () => { showGate(false); location.hash = "#about"; };
gateForm.addEventListener("submit", async e => {
  e.preventDefault();
  const go = gateForm.querySelector("[type=submit]");
  go.disabled = true; gateNote.textContent = "";
  const ok = await rightPassword(gateInput.value.trim()).catch(() => false);
  go.disabled = false;
  if (!ok) { gateNote.textContent = "That password isn’t right."; gateInput.select(); return; }
  try { sessionStorage.setItem(EDIT_OK, "1"); } catch {}
  if (location.hash === "#about-edit") { showGate(false); about.classList.add("notes-edit"); }
});
gate.querySelector(".note-close").addEventListener("click", leaveGate);
gate.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); leaveGate(); } });
addEventListener("hashchange", syncEdit);
syncEdit();

let rT = 0;
const later = () => { clearTimeout(rT); rT = setTimeout(render, 150); };
addEventListener("resize", later);
if (document.fonts) document.fonts.ready.then(later);            // text boxes settle once fonts load
addEventListener("folio:pageenter", e => { if (e.detail === "about") requestAnimationFrame(render); });
if (!about.hidden) requestAnimationFrame(render);
})();
