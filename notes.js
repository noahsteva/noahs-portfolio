/* =========================================================
   "Leave a mark": visitors draw a picture on a note. On Submit the
   drawing is trimmed to a transparent PNG and lands, small and
   slightly tilted, somewhere on About that is clear of the spinning
   portrait, the nav bar and every piece of text.

   Storage: a Supabase database that every visitor shares. The browser
   can only read approved drawings. New ones go to the "draw" function
   (it lives in the Supabase project), which checks them on the server: it shows
   them, holds them for approval, or refuses them.

   Edit mode: open About as #about-edit and sign in. Each drawing gets
   a ✕, and one that is waiting for approval gets a ✓ too. The database
   itself checks who is signed in, so the page can't be talked round.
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
const W = 340, H = 300, MAX_NOTES = 50, SIZE = 90, SMALLEST = 36, SAVE = 360;   // SIZE: the longer side of a landed drawing, down to SMALLEST when crowded; SAVE: of its file
const GREEN = getComputedStyle(document.documentElement).getPropertyValue("--green").trim() || "#2e541e";

/* ---------- Storage (shared, on Supabase) ---------- */
// This key is meant to be public: the database's own rules decide what it can do
const DB = "https://qahbmnhpkmtbthfegouv.supabase.co", DB_KEY = "sb_publishable_eplyl4icfRpyP4WDQnanjA_HUhz9-FV";
const SESSION = "folio-edit";                        // the sign-in, remembered until the tab closes
const session = {
  get() { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch { return null; } },
  set(s) { try { s ? sessionStorage.setItem(SESSION, JSON.stringify(s)) : sessionStorage.removeItem(SESSION); } catch {} }
};
async function call(path, { method = "GET", body, token, wait = 15000 } = {}) {
  const headers = { apikey: DB_KEY };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), wait);
  try {
    const res = await fetch(DB + path, { method, headers, body: body && JSON.stringify(body), signal: stop.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(`Request failed (${res.status})`), { status: res.status, data });
    return data;
  } finally { clearTimeout(t); }
}
async function signIn(grant, body) {
  const r = await call(`/auth/v1/token?grant_type=${grant}`, { method: "POST", body });
  session.set({ token: r.access_token, refresh: r.refresh_token, until: Date.now() + (r.expires_in - 60) * 1000 });
}
async function token() {
  const s = session.get();
  if (!s) return null;
  if (Date.now() < s.until) return s.token;
  try { await signIn("refresh_token", { refresh_token: s.refresh }); return session.get().token; }
  catch { session.set(null); syncEdit(); return null; }
}
const editing = () => about.classList.contains("notes-edit");
const store = {
  // The newest 50 that are public: a 51st takes the oldest one's place (it stays in the database).
  // In edit mode the ones waiting for approval come first, on top of those 50.
  async list() {
    const all = editing() && await token();
    const get = (status, limit) => call(`/rest/v1/drawings?select=id,drawing,ratio,rot,status&status=eq.${status}&order=created_at.desc&limit=${limit}`, { token: all });
    const [held, shown] = await Promise.all([all ? get("held", 50) : [], get("shown", MAX_NOTES)]);
    return [...held, ...shown];
  },
  add: note => call("/functions/v1/draw", { method: "POST", body: note, wait: 40000 }),
  async approve(id) { return call(`/rest/v1/drawings?id=eq.${id}`, { method: "PATCH", body: { status: "shown" }, token: await token() }); },
  async remove(id) { return call(`/rest/v1/drawings?id=eq.${id}`, { method: "DELETE", token: await token() }); }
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
  const k = Math.min(1, SAVE / Math.max(w, h));
  const out = document.createElement("canvas"); out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k));
  const o = out.getContext("2d"); o.imageSmoothingQuality = "high";
  o.drawImage(pad, x0, y0, w, h, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/* ---------- Open / close ---------- */
let opener = null;
const behind = [document.getElementById("nav"), about];      // out of reach while the card is open
const lock = on => behind.forEach(el => { el.inert = on; });
function open() {
  opener = document.activeElement;
  drawn = false; sizePad(); card.classList.remove("has-mark", "is-sent"); say("");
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
const flag = dialog.querySelector(".note-flag"), submit = dialog.querySelector(".note-submit");
function say(text, good) {
  flag.textContent = text;
  flag.classList.toggle("is-on", !!text);
  flag.classList.toggle("is-good", !!good);
}
const WHY = {
  422: "That one can’t go up here. Try drawing something else.",
  429: "That’s enough drawings for today. Come back tomorrow!"
};
let sending = false;
submit.addEventListener("click", async () => {
  if (sending) return;
  const png = drawn && trimmed();
  if (!png) { if (!calm) gsap.fromTo(card, { x: -6 }, { x: 0, duration: 0.4, ease: "elastic.out(1,0.3)" }); return; }
  sending = true; say("Sending…", true); card.classList.add("is-sending");
  let note = null, why = "";
  try { note = await store.add({ drawing: png, rot: +(Math.random() * 16 - 8).toFixed(1) }); }
  catch (e) { why = WHY[e.status] || "Something went wrong. Please try again."; }
  sending = false; card.classList.remove("is-sending");
  if (!note) { say(why); return; }
  if (note.status !== "shown") {
    say("Thank you! It will appear once I’ve had a look.", true);
    card.classList.add("is-sent");
    if (!dialog.hidden) dialog.querySelector(".note-close").focus({ preventScroll: true });
    return;
  }
  await close();
  // glide to where it will land, then it pops in
  await reload();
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

function footprint(n, size) {
  const w = n.ratio >= 1 ? size : size * n.ratio, h = n.ratio >= 1 ? size / n.ratio : size;
  const a = Math.abs(n.rot) * Math.PI / 180;
  return { w, h, bw: w * Math.cos(a) + h * Math.sin(a), bh: w * Math.sin(a) + h * Math.cos(a) };
}

let notes = [], fresh = 0, renders = 0;              // fresh: when the list was last loaded
const reload = () => { fresh = 0; return render(); };
async function render() {
  if (about.hidden) return;
  const turn = ++renders;
  if (!fresh || Date.now() - fresh > 30000) {
    try { notes = await store.list(); fresh = Date.now(); }
    catch (e) { console.warn("Drawings didn’t load:", e.message); }   // the page is fine without them
  }
  if (turn !== renders || about.hidden) return;      // a newer call has taken over
  const areaW = inner.clientWidth;
  // the landing area: anywhere on About that is clear (beside the portrait first, on wide screens)
  const areaH = inner.offsetHeight;
  const intro = about.querySelector(".about-intro");
  const topH = intro.offsetTop + intro.offsetHeight;
  const blocked = blockers();
  const good = notes.filter(n => n.drawing && n.drawing.startsWith("data:image/png"));
  // Newest first, so a fresh drawing always finds a spot
  const place = size => {
    const placed = [];
    for (const n of good) {
      const f = footprint(n, size), rnd = seeded(n.id);
      const maxX = Math.max(0, areaW - f.bw), maxY = Math.max(0, areaH - f.bh);
      const at = (x, y) => {
        const box = { l: x, t: y, r: x + f.bw, b: y + f.bh, n, f };
        return !blocked.some(b => hit(box, b)) && !placed.some(b => hit(box, b)) && placed.push(box);
      };
      let done = false;
      // try the top (around the portrait) first, then anywhere clear on the page
      for (let i = 0; i < 300 && !done; i++) done = at(rnd() * maxX, rnd() * (i < 150 ? Math.max(0, topH - f.bh) : maxY));
      // no luck: look through the whole page in small steps, starting somewhere random
      const cols = Math.floor(maxX / 10) + 1, rows = Math.floor(maxY / 10) + 1, from = Math.floor(rnd() * cols * rows);
      for (let i = 0; i < cols * rows && !done; i++) { const k = (from + i) % (cols * rows); done = at((k % cols) * 10, Math.floor(k / cols) * 10); }
      if (!done) break;                // full at this size
    }
    return placed;                     // one without a clear spot waits rather than cover anything
  };
  // Full size while they all fit; on a crowded page (a phone, mostly) they shrink together
  let best = [];
  for (let size = SIZE; size >= SMALLEST && best.length < good.length; size -= 6) {
    const p = place(size);
    if (p.length > best.length) best = p;
  }
  const nodes = [];
  for (const spot of best) {
    const { n, f } = spot;
    const el = document.createElement("div");
    el.className = n.status === "held" ? "landed is-held" : "landed"; el.dataset.id = n.id;
    el.style.cssText = `left:${spot.l + (f.bw - f.w) / 2}px;top:${spot.t + (f.bh - f.h) / 2}px;width:${f.w}px;height:${f.h}px;--rot:${n.rot}deg`;
    const img = new Image(); img.alt = "A drawing left by a visitor"; img.src = n.drawing; el.append(img);
    if (editing()) {
      if (n.status === "held") el.append(tool("landed-approve", "Approve this drawing", "M1 7.5l4 4L13 2.5", () => store.approve(n.id)));
      el.append(tool("landed-remove", "Remove this drawing", "M1 1l12 12M13 1L1 13", () => store.remove(n.id)));
    }
    nodes.push(el);
  }
  landing.replaceChildren(...nodes);
}
function tool(name, label, path, act) {
  const b = document.createElement("button");
  b.type = "button"; b.className = `landed-tool ${name}`; b.setAttribute("aria-label", label);
  b.innerHTML = `<svg width="9" height="9" viewBox="0 0 14 14" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await act(); } catch (e) { console.warn(e.message); }
    reload();
  });
  return b;
}
function land(id) {
  const el = landing.querySelector(`[data-id="${id}"] img`);
  if (!el || calm) return;
  gsap.fromTo(el, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.7)" });
}

/* ---------- Edit mode (#about-edit) ---------- */
const gate = document.getElementById("editDialog");
const gateForm = gate.querySelector("form"), gateNote = gate.querySelector(".edit-note");

function showGate(on) {
  if (gate.hidden === !on) return;
  gate.hidden = !on;
  lock(on);
  gateForm.reset(); gateNote.textContent = "";
  if (on) gateForm.elements.email.focus({ preventScroll: true });
}
function syncEdit() {
  const wanted = location.hash === "#about-edit", ok = !!session.get(), was = editing();
  about.classList.toggle("notes-edit", wanted && ok);
  if (was !== editing()) reload();
  showGate(wanted && !ok);
}
const leaveGate = () => { showGate(false); location.hash = "#about"; };
gateForm.addEventListener("submit", async e => {
  e.preventDefault();
  const go = gateForm.querySelector("[type=submit]");
  go.disabled = true; gateNote.textContent = "";
  const { email, password } = gateForm.elements;
  let why = "";
  try { await signIn("password", { email: email.value.trim(), password: password.value }); }
  catch (err) { why = err.status === 400 ? "That email or password isn’t right." : err.status === 429 ? "Too many tries. Please wait a few minutes." : "Something went wrong. Please try again."; }
  go.disabled = false;
  if (why) { gateNote.textContent = why; password.select(); return; }
  syncEdit();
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
