/* =========================================================
   Case study: open/close with a card-to-header expand,
   lazy loading, and a gallery that is the only thing that scrolls.
   Nothing in the case study downloads until a card is opened.
   ========================================================= */
(() => {
"use strict";

const html = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPhone = () => matchMedia("(max-width: 767px)").matches;
const DUR = 0.8, EASE = "power2.inOut";      // ease-in-out expand

// One case study per <section class="case" data-case="…">, opened by the card with the same data-case
document.querySelectorAll("section.case[data-case]").forEach(setupCase);

function setupCase(caseEl) {
const key = caseEl.dataset.case;
const HASH = "#" + key;
const sheet = caseEl.querySelector(".case-sheet");
const gallery = caseEl.querySelector(".case-gallery");
const info = caseEl.querySelector(".case-info");
const closeBtn = caseEl.querySelector(".case-close");
const hero = caseEl.querySelector(".case-hero");
const heroSlot = hero.closest(".slot");
const homeCard = document.querySelector(`#cards .card-link[data-case="${key}"]`).closest(".card");
const workCard = document.querySelector(`#work .card-link[data-case="${key}"]`).closest(".wcard");
const fromWork = () => html.classList.contains("work-open");
let card = homeCard, cardLink, cardMedia;
function pickCard() {
  card = fromWork() ? workCard : homeCard;
  cardLink = card.querySelector(".card-link");
  cardMedia = card.querySelector(".card-media");
}
pickCard();

/* ---------- Phone: the text runs through the images ----------
   Each whole paragraph goes in front of the image it talks about (data-before in
   index.html). The images keep their order; not every image has a paragraph. */
const galleryRows = [...gallery.children];
const story = [...galleryRows];
caseEl.querySelectorAll(".case-body [data-before]").forEach(para => {
  const text = para.cloneNode(true);             // with its subtitle, if it has one
  text.className = "case-beat";
  text.removeAttribute("data-p"); text.removeAttribute("data-before");
  const row = gallery.querySelector(`[data-src*="/${para.dataset.before}"]`).closest(".row");
  story.splice(story.indexOf(row), 0, text);
});
let arranged = "desktop";
function arrange() {
  const want = isPhone() ? "phone" : "desktop";
  if (want === arranged) return;
  arranged = want;
  gallery.replaceChildren(...(want === "phone" ? story : galleryRows));
}

let loaded = false, isOpen = false, busy = false, openedFromHome = false;

/* ---------- Loading: only after a card is clicked ---------- */
let playIO = null;
function load() {
  if (loaded) return;
  loaded = true;

  // Header: start with the card image that's already in memory, then swap to the sharp one
  hero.src = card.querySelector(".card-media img").src;
  hero.classList.add("is-loaded");
  const sharp = new Image();
  sharp.onload = () => { hero.src = sharp.src; };
  sharp.src = hero.dataset.src;

  const root = isPhone() ? caseEl : gallery;
  // Fetch images and videos a screen ahead of where you are
  const loadIO = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const slot = e.target;
      slot.querySelectorAll("img[data-src]").forEach(img => {
        if (img === hero) return;
        img.onload = () => img.classList.add("is-loaded");
        img.src = img.dataset.src; img.removeAttribute("data-src");
      });
      slot.querySelectorAll("video[data-src]").forEach(v => {
        v.src = v.dataset.src; v.removeAttribute("data-src");
        v.addEventListener("playing", () => v.classList.add("is-playing"), { once: true });
        playIO.observe(v);
      });
      loadIO.unobserve(slot);
    }
  }, { root, rootMargin: "100% 0px" });

  // Videos loop, but only play while they're on screen
  playIO = new IntersectionObserver(entries => {
    for (const e of entries) {
      const v = e.target;
      if (e.isIntersecting && isOpen && !calm) v.play().catch(() => {});
      else v.pause();
    }
  }, { root, threshold: 0.2 });

  caseEl.querySelectorAll(".slot").forEach(s => loadIO.observe(s));
}

/* ---------- Keyboard focus: while a case study is open the page behind it is out of
   reach (the nav stays usable), and focus goes back to the card on close ---------- */
const behind = ["track", "work", "about", "contact"].map(id => document.getElementById(id));
caseEl.tabIndex = -1;
let focusInside = false;
function takeFocus() {
  behind.forEach(el => { el.inert = true; });
  caseEl.focus({ preventScroll: true });
}
function giveFocusBack() {
  behind.forEach(el => { el.inert = false; });
  if (html.classList.contains("about-open") || html.classList.contains("contact-open")) return;   // went to another page
  if (!focusInside) return;
  // The card, or the logo if the cards haven't been scrolled into view yet
  const cardsShown = fromWork() || scrollY > innerHeight * 0.3;
  (cardsShown ? cardLink : document.querySelector(".logo")).focus({ preventScroll: true });
}

/* ---------- Helpers ---------- */
const fades = () => [info, ...gallery.children].filter(el => !el.contains(hero));
const rectOf = el => el.getBoundingClientRect();
const box = r => ({ left: r.left, top: r.top, width: r.width, height: r.height });
const onScreen = r => r.top + r.height > 0 && r.top < innerHeight && r.left + r.width > 0 && r.left < innerWidth;
const pauseAll = () => caseEl.querySelectorAll("video").forEach(v => v.pause());
// Everything on the page behind except the card that's opening
const homeRest = () => fromWork()
  ? [document.querySelector(".work-bottom"), document.getElementById("trail"), ...[...document.querySelectorAll(".wcard")].filter(c => c !== card)]
  : [document.getElementById("intro"), document.getElementById("head"), document.querySelector(".bottom"),
     document.getElementById("trail"), ...[...document.querySelectorAll(".card")].filter(c => c !== card)].filter(Boolean);
const allRest = () => [document.getElementById("intro"), document.getElementById("head"), document.querySelector(".bottom"),
  document.getElementById("trail"), document.querySelector(".work-bottom"), ...document.querySelectorAll(".card, .wcard")].filter(Boolean);

// Where the card ends up: the white sheet, and the header image inside it.
// On phones the text sits above the gallery, so the image lands at the top of the sheet instead.
function targets() {
  const sheetR = rectOf(sheet);
  let imgR = rectOf(heroSlot);
  if (isPhone()) {
    const w = sheetR.width - 32;
    imgR = { left: sheetR.left + 16, top: sheetR.top + 16, width: w, height: w * 544 / 910 };
  }
  return { sheetR, imgR };
}

// A copy of the card that does the morphing, so the real one never leaves the home page
function makeMorph() {
  const m = cardLink.cloneNode(true);
  m.removeAttribute("href"); m.setAttribute("aria-hidden", "true");
  m.classList.add("case-morph");
  document.body.append(m);
  return {
    el: m,
    media: m.querySelector(".card-media"),
    img: m.querySelector(".card-media img"),
    info: m.querySelector(".card-info"),
    inner: m.querySelector(".card-info-inner"),
  };
}

// The card as it looks right now (it may be in its hover state)
function cardState() {
  const cs = getComputedStyle(cardLink);
  return {
    box: box(rectOf(cardLink)),
    pad: cs.paddingTop,
    shadow: cs.boxShadow,
    media: rectOf(cardMedia),
    infoH: rectOf(card.querySelector(".card-info")).height,
    innerO: getComputedStyle(card.querySelector(".card-info-inner")).opacity,
    imgT: getComputedStyle(card.querySelector(".card-media img")).transform,
  };
}

/* ---------- Open: the card lifts out, grows into the sheet,
   and its image grows into the header ---------- */
function openCase(animate) {
  if (isOpen || busy) return;
  isOpen = true;
  pickCard();
  arrange();
  load();
  html.classList.add("case-open");
  caseEl.hidden = false;
  stopGlide();
  gallery.scrollTop = 0; caseEl.scrollTop = 0; info.scrollTop = 0;
  showPara(firstKey, false);

  const from = cardState();
  if (!animate || calm || !onScreen(from.box)) {
    gsap.set(fades(), { opacity: 1 });
    caseEl.querySelectorAll("video[src]").forEach(v => playIO.observe(v));
    takeFocus();
    return;
  }

  busy = true;
  gsap.set(caseEl, { visibility: "hidden" });              // laid out for measuring, not shown yet
  const { sheetR, imgR } = targets();
  const items = fades();
  gsap.set(items, { opacity: 0 });

  const m = makeMorph();
  gsap.set(m.el, { ...from.box, padding: from.pad, boxShadow: from.shadow, borderRadius: 8 });
  gsap.set(m.media, { width: from.media.width, height: from.media.height, borderRadius: 8 });
  gsap.set(m.img, { transform: from.imgT === "none" ? "none" : from.imgT });
  gsap.set(m.info, { height: from.infoH, overflow: "hidden" });
  gsap.set(m.inner, { opacity: from.innerO, transform: "none" });
  card.classList.add("is-flying");
  gsap.set(homeRest(), { transition: "none" });          // the cards' own CSS fade would lag behind

  gsap.timeline({
    onComplete() {
      gsap.set(caseEl, { visibility: "visible" });
      // Desktop: the copy sits exactly on the header, so it can go. Phone: the header is
      // further down, so the image fades away as the text comes in.
      if (isPhone()) gsap.to(m.el, { opacity: 0, duration: 0.4, ease: "power1.out", onComplete: () => m.el.remove() });
      else m.el.remove();
      gsap.to(items, { opacity: 1, duration: 0.45, ease: "power1.out", stagger: 0.05 });
      playIntro();
      takeFocus();
      busy = false;
    },
  })
    .to(homeRest(), { opacity: 0, duration: 0.35, ease: "power1.out" }, 0)
    .to(m.inner, { opacity: 0, duration: 0.2, ease: "power1.out" }, 0)
    .to(m.info, { height: 0, duration: 0.35, ease: EASE }, 0)
    .to(m.el, { ...box(sheetR), padding: 16, borderRadius: "8px 8px 0px 0px",
      boxShadow: "0 0 0 rgba(34,34,34,0)", duration: DUR, ease: EASE }, 0)
    .to(m.media, { width: imgR.width, height: imgR.height, borderRadius: 0, duration: DUR, ease: EASE }, 0)
    .to(m.img, { scale: 1, duration: DUR, ease: EASE }, 0);
}

/* ---------- Close: the same thing played backwards ---------- */
function finishClose() {
  stopGlide();
  caseEl.hidden = true;
  // Going straight from one case study to another: the new one is already open
  const another = document.querySelector(".case:not([hidden])");
  if (!another) html.classList.remove("case-open");
  gsap.set([caseEl, sheet, ...fades()], { clearProps: "opacity,visibility" });
  gsap.set(allRest(), { clearProps: "opacity,transition" });
  homeCard.classList.remove("is-flying"); workCard.classList.remove("is-flying");
  pauseAll();
  isOpen = false; busy = false;
  if (!another) giveFocusBack();
}

function closeCase(animate) {
  if (!isOpen || busy) return;
  // Changing the hash clears the focus before we get here, so "nowhere" counts as inside
  focusInside = document.activeElement === document.body || caseEl.contains(document.activeElement);
  pickCard();                                       // Work, or home if the logo sent us there
  card.classList.add("is-flying");                 // hidden while the copy flies back to it
  const to = cardState();

  if (!animate || calm || !onScreen(to.box)) { finishClose(); return; }
  busy = true;
  pauseAll();
  const items = fades();

  gsap.to(items, {
    opacity: 0, duration: 0.2, ease: "power1.in",
    onComplete() {
      stopGlide();
      gallery.scrollTop = 0; caseEl.scrollTop = 0;
      const { sheetR, imgR } = targets();
      const m = makeMorph();
      gsap.set(m.el, { ...box(sheetR), padding: 16, borderRadius: "8px 8px 0px 0px", boxShadow: "0 0 0 rgba(34,34,34,0)" });
      gsap.set(m.media, { width: imgR.width, height: imgR.height, borderRadius: 0 });
      gsap.set(m.info, { height: 0, overflow: "hidden" });
      gsap.set(m.inner, { opacity: 0 });
      gsap.set(caseEl, { visibility: "hidden" });

      gsap.timeline({
        onComplete() { m.el.remove(); finishClose(); },
      })
        .to(m.el, { ...to.box, padding: to.pad, borderRadius: 8, boxShadow: to.shadow, duration: DUR, ease: EASE }, 0)
        .to(m.media, { width: to.media.width, height: to.media.height, borderRadius: 8, duration: DUR, ease: EASE }, 0)
        .to(homeRest(), { opacity: 1, duration: 0.4, ease: "power1.in" }, DUR * 0.55);
    },
  });
}

/* ---------- Text: one paragraph at a time on desktop,
   swapped in line by line as the images it talks about come up ---------- */
const body = caseEl.querySelector(".case-body");
const paras = [...body.querySelectorAll("[data-p]")];   // a paragraph, or a subtitle with its paragraph
const rows = [...gallery.querySelectorAll(".row[data-p]")];
const firstKey = rows[0].dataset.p;
let splits = [], splitW = 0, current = null, swapTl = null;

function split() {
  if (isPhone()) { unsplit(); return; }
  const w = body.clientWidth;
  if (splits.length && w === splitW) return;
  unsplit();
  splitW = w;
  splits = paras.map(p => {
    const s = SplitText.create(p.children.length ? [...p.children] : p, { type: "lines", mask: "lines", linesClass: "case-line", aria: "none" });
    s.masks && s.masks.forEach(m => m.classList.add("case-line-mask"));
    return s;
  });
}
function unsplit() {
  if (swapTl) swapTl.kill();
  splits.forEach(s => s.revert()); splits = []; splitW = 0;
}
const linesOf = key => { const i = paras.findIndex(p => p.dataset.p === key); return splits[i] ? splits[i].lines : []; };

function showPara(key, animate) {
  if (isPhone()) { paras.forEach(p => p.classList.add("is-on")); current = key; return; }
  if (key === current) return;
  const prev = current;
  current = key;
  split();
  const next = paras.find(p => p.dataset.p === key);
  if (swapTl) {                                    // a swap was mid-way: tidy up anything else
    swapTl.kill(); swapTl = null;
    gsap.set(paras, { clearProps: "visibility" });
    paras.forEach(p => {
      if (p.dataset.p === prev || p === next) return;
      p.classList.remove("is-on"); gsap.set(linesOf(p.dataset.p), { yPercent: 0 });
    });
  }
  if (!animate || calm || !prev) {
    paras.forEach(p => p.classList.toggle("is-on", p === next));
    gsap.set(splits.flatMap(s => s.lines), { yPercent: 0 });
    return;
  }
  const out = linesOf(prev), inn = linesOf(key);
  const prevEl = paras.find(p => p.dataset.p === prev);
  gsap.set(inn, { yPercent: 105 });
  next.classList.add("is-on");
  swapTl = gsap.timeline({
    onComplete() { paras.forEach(p => p !== next && p.classList.remove("is-on")); gsap.set(out, { yPercent: 0 }); gsap.set(paras, { clearProps: "visibility" }); },
  })
    .to(out, { yPercent: -105, duration: 0.35, ease: "power2.in", stagger: 0.03 }, 0)
    .set(prevEl, { visibility: "hidden" })                   // old lines gone before the new ones rise
    .to(inn, { yPercent: 0, duration: 0.6, ease: "power3.out", stagger: 0.06 });
}

// The first paragraph rises in once the expand lands
function playIntro() {
  if (isPhone() || calm) return;
  split();
  gsap.fromTo(linesOf(current), { yPercent: 105 }, { yPercent: 0, duration: 0.6, ease: "power3.out", stagger: 0.06, delay: 0.1 });
}

// Whichever row has reached the middle of the gallery decides the paragraph
gallery.addEventListener("scroll", () => {
  if (!isOpen || isPhone()) return;
  const mid = rectOf(gallery).top + gallery.clientHeight * 0.5;
  let key = rows[0].dataset.p;
  for (const r of rows) { if (rectOf(r).top <= mid) key = r.dataset.p; else break; }
  if (gallery.scrollTop + gallery.clientHeight >= gallery.scrollHeight - 2) key = rows[rows.length - 1].dataset.p;   // the end: always the last one
  showPara(key, true);
}, { passive: true });

// Opened from a direct link, the text may be split before its font arrives: split it again
document.fonts.ready.then(() => {
  if (!isOpen || isPhone() || !splits.length) return;
  const key = current; current = null; unsplit(); showPara(key || firstKey, false);
});

let lastW = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === lastW) return;
  lastW = innerWidth;
  if (!isOpen) { unsplit(); return; }
  const key = current; current = null; unsplit(); arrange(); showPara(key || firstKey, false);
});

/* ---------- Routing: the case's #hash opens it, leaving it closes ---------- */
function sync(animate) {
  if (location.hash === HASH) openCase(animate);
  else closeCase(animate);
}
addEventListener("hashchange", () => { openedFromHome = location.hash === HASH; sync(true); });

function goHome() {
  if (!isOpen) return;
  if (openedFromHome) history.back();                      // back to the home entry → hashchange closes
  else window.folioGo("");                                  // opened from a direct link: home, without a jump
}
closeBtn.addEventListener("click", goHome);
addEventListener("keydown", e => { if (e.key === "Escape" && isOpen) goHome(); });


/* ---------- Scrolling anywhere moves the gallery (desktop), with a gentle glide.
   The wheel sets a target and the gallery eases towards it, always clamped
   to the gallery's real length so nothing gets cut off at either end. ---------- */
const GLIDE = 0.14;                 // share of the remaining distance covered each frame
let glideTo = null, glideRaf = 0;
const maxScroll = () => gallery.scrollHeight - gallery.clientHeight;
let glidePos = 0;                   // kept as a float: the browser rounds scrollTop
function stopGlide() { cancelAnimationFrame(glideRaf); glideRaf = 0; glideTo = null; }
function glideStep() {
  glideTo = Math.min(Math.max(glideTo, 0), maxScroll());
  const d = glideTo - glidePos;
  if (Math.abs(d) < 0.5) { gallery.scrollTop = glideTo; stopGlide(); return; }
  glidePos += d * GLIDE;
  gallery.scrollTop = glidePos;
  glideRaf = requestAnimationFrame(glideStep);
}
caseEl.addEventListener("wheel", e => {
  if (isPhone() || busy) return;
  // On short screens the text column is taller than the window: with the pointer over it,
  // the wheel moves the text first, then the gallery
  if (info.contains(e.target)) {
    const room = e.deltaY > 0 ? info.scrollHeight - info.clientHeight - info.scrollTop : info.scrollTop;
    if (room > 1) return;
  }
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? gallery.clientHeight : 1);
  if (calm) { gallery.scrollBy(0, dy); return; }
  if (glideTo === null) glidePos = gallery.scrollTop;
  glideTo = Math.min(Math.max((glideTo ?? gallery.scrollTop) + dy, 0), maxScroll());
  if (!glideRaf) glideRaf = requestAnimationFrame(glideStep);
}, { passive: false });
// Keyboard or scrollbar moves take over from any glide in progress
gallery.addEventListener("keydown", stopGlide);
gallery.addEventListener("pointerdown", stopGlide);

// Opened straight from a link to #moredent: show it without the expand
if (location.hash === HASH) openCase(false);

}

})();
