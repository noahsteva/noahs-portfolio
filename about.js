/* =========================================================
   About: spinning portrait (GIF 1 frames), roles that slide in
   from their side as they scroll into view, and a gentle glide.
   ========================================================= */
(() => {
"use strict";

const about = document.getElementById("about");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPhone = () => matchMedia("(max-width: 767px)").matches;
let active = false;

/* ---------- Portrait: the 26 photo frames at 40ms, same clock as home ---------- */
const img = document.getElementById("aboutPortrait");
const FRAME_MS = 40;
const srcs = folioHead.frames("photo"), FRAMES = srcs.length;
let raf = 0, t0 = 0, last = "";
function spin(now) {
  const f = Math.floor(Math.max(0, now - t0) / FRAME_MS) % FRAMES;
  if (srcs[f] !== last) { img.src = last = srcs[f]; }
  raf = requestAnimationFrame(spin);
}
function startSpin() {
  if (calm || raf) return;
  folioHead.files("photo").forEach(s => { const i = new Image(); i.src = s; });    // already cached by home
  t0 = performance.now(); raf = requestAnimationFrame(spin);
}
function stopSpin() { cancelAnimationFrame(raf); raf = 0; }

/* ---------- Roles: Ards from the left, MoreDent from the right, Reebelo from the left ---------- */
const roles = [...about.querySelectorAll(".role")];
const io = new IntersectionObserver(entries => {
  // roles that arrive together still come in one after another
  entries.filter(e => e.isIntersecting).forEach((e, i) => {
    // the <li> stays put so it can be watched; its inside does the sliding
    gsap.to(e.target.firstElementChild, { x: 0, opacity: 1, duration: 1.1, ease: "power2.inOut", delay: i * 0.25 });
    io.unobserve(e.target);
  });
}, { root: about, threshold: 0.35 });
function armRoles() {
  roles.forEach(el => {
    const inner = el.firstElementChild;
    if (calm) { gsap.set(inner, { x: 0, opacity: 1 }); return; }
    const dir = el.dataset.from === "right" ? 1 : -1;
    gsap.set(inner, { x: () => dir * innerWidth * 0.6, opacity: 0 });
    io.observe(el);
  });
}

/* ---------- Gentle glide (desktop wheel), clamped so nothing is cut off ---------- */
const GLIDE = 0.14;
let to = null, pos = 0, gRaf = 0;
const max = () => about.scrollHeight - about.clientHeight;
function stopGlide() { cancelAnimationFrame(gRaf); gRaf = 0; to = null; }
function step() {
  to = Math.min(Math.max(to, 0), max());
  const d = to - pos;
  if (Math.abs(d) < 0.5) { about.scrollTop = to; stopGlide(); return; }
  pos += d * GLIDE; about.scrollTop = pos;
  gRaf = requestAnimationFrame(step);
}
about.addEventListener("wheel", e => {
  if (isPhone() || calm) return;
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? about.clientHeight : 1);
  if (to === null) pos = about.scrollTop;
  to = Math.min(Math.max((to ?? about.scrollTop) + dy, 0), max());
  if (!gRaf) gRaf = requestAnimationFrame(step);
}, { passive: false });
about.addEventListener("pointerdown", stopGlide);
// used by the notes: glide to a point and say roughly how long it takes (ms)
window.folioAboutGlideTo = y => {
  if (isPhone() || calm) { about.scrollTo({ top: y, behavior: calm ? "auto" : "smooth" }); return calm ? 0 : 600; }
  const dist = Math.abs(about.scrollTop - y);
  if (dist < 1) return 0;
  if (to === null) pos = about.scrollTop;
  to = y;
  if (!gRaf) gRaf = requestAnimationFrame(step);
  return Math.min(900, 250 + dist * 0.25);
};
about.addEventListener("keydown", stopGlide);

/* ---------- Scroll hint: gone as soon as the page moves ---------- */
const hint = document.getElementById("aboutHint");
about.addEventListener("scroll", () => hint.classList.toggle("is-gone", about.scrollTop > 24), { passive: true });
// bottom of the first screen, but always above the work history (phones show it early)
function placeHint() {
  if (about.hidden) return;
  const list = about.querySelector(".about-roles"), intro = about.querySelector(".about-intro");
  const top = Math.min(about.clientHeight - 80, list.offsetTop - hint.offsetHeight - 24);
  hint.style.top = Math.max(top, intro.offsetTop + intro.offsetHeight + 12) + "px";    // and never over the intro
}
addEventListener("resize", placeHint);
if (document.fonts) document.fonts.ready.then(placeHint);

/* ---------- Each visit starts fresh ---------- */
addEventListener("folio:pageenter", e => {
  if (e.detail !== "about" || active) return;
  active = true; stopGlide(); armRoles(); startSpin();
  hint.classList.remove("is-gone"); requestAnimationFrame(placeHint);
});
addEventListener("folio:pageleave", e => {
  if (e.detail !== "about") return;
  active = false; stopGlide(); stopSpin(); roles.forEach(el => io.unobserve(el));
});
// opened straight on #about: work.js fires pageenter before this file loads
if (!about.hidden) { active = true; armRoles(); startSpin(); requestAnimationFrame(placeHint); }
})();
