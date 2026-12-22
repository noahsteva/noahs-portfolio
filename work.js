/* =========================================================
   Pages: Work (#work) sits to the left of home, About (#about) to the right.
   Going to a page further right swipes everything left and the new page
   slides in from the right; going left does the opposite. Contact (#contact)
   sits above them all: it drops in from the top as the page moves down. Ease-in-out.
   The logo or Back returns. Loaded before case.js so it hears a hash change first.
   ========================================================= */
(() => {
"use strict";

const html = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DUR = 0.8, EASE = "power2.inOut";
// the cursor trail stays put: it shows on Work and About too (pages are see-through over the body colour)
const homeEls = [document.getElementById("track")];
// position on the strip: Work | home | About
const PAGES = {
  work:  { pos: -1, el: document.getElementById("work") },
  home:  { pos: 0,  el: null },
  about: { pos: 1,  el: document.getElementById("about") },
  // Contact sits above all of them: it drops in from the top
  contact: { pos: 0, up: true, el: document.getElementById("contact") },
};
let current = "home", tl = null;

/* The browser tab names the page you're on */
const NAME = "Noah Rubin", HOME_TITLE = document.title;
const TITLES = { work: "Work", about: "About", contact: "Contact", moredent: "MoreDent", ards: "Ards Implants", maoz: "Maoz" };
function setTitle() {
  const t = TITLES[pageOf(location.hash)];
  document.title = t ? `${t} · ${NAME}` : HOME_TITLE;
}

// Change the route without a page jump, and let every listener hear it
window.folioGo = hash => {
  history.pushState(null, "", hash || location.pathname + location.search);
  dispatchEvent(new HashChangeEvent("hashchange"));
};

const els = name => name === "home" ? homeEls : [PAGES[name].el];
function setOpen(name) {
  html.classList.toggle("page-open", name !== "home");
  html.classList.toggle("work-open", name === "work");
  html.classList.toggle("about-open", name === "about");
  html.classList.toggle("contact-open", name === "contact");
}
function reveal(name) {
  if (name === "home") gsap.set(homeEls, { visibility: "visible" });
  else { PAGES[name].el.hidden = false; PAGES[name].el.scrollTop = 0; }
}
function conceal(name) {
  if (name === "home") gsap.set(homeEls, { visibility: "hidden", x: 0, y: 0 });
  else { PAGES[name].el.hidden = true; gsap.set(PAGES[name].el, { clearProps: "transform" }); }
  dispatchEvent(new CustomEvent("folio:pageleave", { detail: name }));
}

function go(to, animate) {
  if (to === current) return;
  const from = current;
  current = to;
  if (tl) tl.progress(1).kill();
  document.getElementById("nav").classList.remove("is-hidden");   // home may have hidden it on scroll
  reveal(to);
  setOpen(to === "home" ? from : to);                 // keep the page lock on until home is back
  dispatchEvent(new CustomEvent("folio:pageenter", { detail: to }));
  const done = () => {
    conceal(from);
    setOpen(to);
    if (to === "home") gsap.set(homeEls, { clearProps: "x,y,visibility" });
  };
  if (!animate || calm) { gsap.set(els(to), { x: 0, y: 0 }); done(); return; }
  tl = gsap.timeline({ onComplete: done });
  if (PAGES[to].up || PAGES[from].up) {
    // Contact: everything moves down as it drops in, and back up as it leaves
    const d = PAGES[to].up ? -1 : 1;                         // -1: new page comes from the top
    tl.fromTo(els(to), { y: () => d * innerHeight }, { y: 0, duration: DUR, ease: EASE }, 0)
      .fromTo(els(from), { y: 0 }, { y: () => -d * innerHeight, duration: DUR, ease: EASE }, 0);
    return;
  }
  const dir = Math.sign(PAGES[to].pos - PAGES[from].pos);   // +1: new page comes from the right
  tl.fromTo(els(to), { x: () => dir * innerWidth }, { x: 0, duration: DUR, ease: EASE }, 0)
    .fromTo(els(from), { x: 0 }, { x: () => -dir * innerWidth, duration: DUR, ease: EASE }, 0);
}

// "#about-edit" is About with the drawing remover switched on (notes.js)
const pageOf = hash => hash.slice(1).replace(/-edit$/, "");

addEventListener("hashchange", () => {
  const h = pageOf(location.hash);
  setTitle();
  if (PAGES[h]) go(h, true);
  else if (!h) {
    // Leaving a case study opened from Work straight for home (the logo):
    // home comes back at once, so the case can collapse into its home card
    if (html.classList.contains("case-open") && current !== "home") {
      go("home", false);
      if (window.folioShowCards) window.folioShowCards();
    } else go("home", true);
  }
  // a case study hash: the page underneath stays where it is
});

// The logo always goes home
document.querySelector(".logo").addEventListener("click", e => {
  e.preventDefault();
  if (location.hash) window.folioGo("");
  else window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });   // already home: back to the top
});

setTitle();
const start = pageOf(location.hash);
if (PAGES[start] && start !== "home") go(start, false);
})();
