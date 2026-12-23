(() => {
"use strict";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DPR = () => Math.min(2, window.devicePixelRatio || 1);

/* =========================================================
   1. Nav: fade up on scroll down, fade in and down on scroll up
   ========================================================= */
{
  const nav = document.getElementById("nav");
  let lastY = scrollY, ticking = false;
  const update = () => {
    const y = scrollY, dy = y - lastY;
    if (y < 8) nav.classList.remove("is-hidden");
    else if (dy > 4) nav.classList.add("is-hidden");
    else if (dy < -4) nav.classList.remove("is-hidden");
    if (Math.abs(dy) > 4 || y < 8) lastY = y;
    ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
}

/* =========================================================
   2. Spinning head: crayon GIF on top, photo revealed under the cursor
      Both are 26 frames at 40ms, drawn from one clock so they stay in sync.
   ========================================================= */
{
  const FRAMES = 26, FRAME_MS = 40;
  const DIAMETER = 284, FEATHER = 0.5;          // 284px circle, 50% feather
  // Photo GIF sits ~32px (of 1080) lower than the drawing: nudge it up so eyes, nose and mouth line up
  const PHOTO_SCALE = 1.0, PHOTO_DY = -32 / 1080;
  const wrap = document.getElementById("head");
  const cv = document.getElementById("headCanvas");
  const ctx = cv.getContext("2d");
  const mask = document.createElement("canvas");
  const mctx = mask.getContext("2d");

  const load = dir => {
    const pics = {};                             // one image per file, shared by the frames that repeat it
    return folioHead.frames(dir).map(src => {
      if (!pics[src]) { const img = pics[src] = new Image(); img.decoding = "async"; img.src = src; }
      return pics[src];
    });
  };
  const crayon = load("crayon"), photo = load("photo");

  let size = 0;
  const fit = () => {
    const r = wrap.getBoundingClientRect();
    size = Math.round(r.width * DPR());
    cv.width = cv.height = mask.width = mask.height = size;
  };
  new ResizeObserver(fit).observe(wrap);
  fit();

  // pointer in canvas pixels, eased; reveal radius eases in and out
  let target = null, pos = null, reveal = 0;
  const toLocal = e => {
    const r = cv.getBoundingClientRect(), k = size / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, inside:
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
  };
  addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    const p = toLocal(e);
    target = p.inside ? p : null;
    if (target && !pos) pos = { x: p.x, y: p.y };
  }, { passive: true });
  document.addEventListener("pointerleave", () => { target = null; });
  // Phones: the reveal follows your finger while it touches the head
  const onTouch = e => {
    const t = e.touches[0];
    if (!t) { target = null; return; }
    const p = toLocal(t);
    target = p.inside ? p : null;
    if (target && !pos) pos = { x: p.x, y: p.y };
  };
  addEventListener("touchstart", onTouch, { passive: true });
  addEventListener("touchmove", onTouch, { passive: true });
  addEventListener("touchend", onTouch, { passive: true });
  addEventListener("touchcancel", () => { target = null; }, { passive: true });

  const ready = () => Promise.all([...new Set([...crayon, ...photo])].map(i => i.decode().catch(() => {})));

  ready().then(() => {
    wrap.classList.add("ready");
    const t0 = performance.now();
    const draw = now => {
      const f = calm ? 0 : Math.floor(Math.max(0, now - t0) / FRAME_MS) % FRAMES;
      const R = (DIAMETER / 2) * (size / wrap.getBoundingClientRect().width);

      reveal += ((target ? 1 : 0) - reveal) * 0.18;
      if (target && pos) { pos.x += (target.x - pos.x) * 0.35; pos.y += (target.y - pos.y) * 0.35; }

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(crayon[f], 0, 0, size, size);

      if (pos && reveal > 0.01) {
        const r = R * reveal;
        const grad = (c) => {
          const g = c.createRadialGradient(pos.x, pos.y, r * (1 - FEATHER), pos.x, pos.y, r);
          g.addColorStop(0, "rgba(0,0,0,1)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          return g;
        };
        // photo, cut to a soft circle
        mctx.globalCompositeOperation = "source-over";
        mctx.clearRect(0, 0, size, size);
        const ps = size * PHOTO_SCALE, po = (size - ps) / 2;
        mctx.drawImage(photo[f], po, po + PHOTO_DY * size, ps, ps);
        mctx.globalCompositeOperation = "destination-in";
        mctx.fillStyle = grad(mctx);
        mctx.fillRect(0, 0, size, size);
        // remove the crayon in the same soft circle, then lay the photo in
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = grad(ctx);
        ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(mask, 0, 0);
      } else if (!target) {
        pos = null;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
}

/* =========================================================
   3. Pastel trail: soft round grainy brush along the mouse path.
      Each new mouse movement picks the next of five greens.
   ========================================================= */
if (!calm) {
  const cv = document.getElementById("trail");
  const ctx = cv.getContext("2d");
  const COLOURS = ["#2E541E", "#0DAC0D", "#529965", "#55B70B", "#013F12"];
  const SIZE = 110;           // brush diameter, css px
  const LIFE = 600;           // ms a stamp lives; the alpha curve keeps the visible trail short
  const SPACING = 8;          // px between stamps
  const ALPHA = 0.2;          // per-stamp opacity (they overlap)
  const GRAIN = 0.5;          // how much paper grain eats into the colour
  const NEW_STROKE_MS = 180;  // a pause this long starts a new stroke / colour

  let dpr = DPR(), grain = null;
  const makeGrain = () => {
    // a small tile of random specks, repeated over the screen like paper tooth
    const T = 256, t = document.createElement("canvas");
    t.width = t.height = T;
    const c = t.getContext("2d"), id = c.createImageData(T, T);
    for (let i = 0; i < T * T; i++) {
      const r = Math.random();
      id.data[i * 4 + 3] = r < GRAIN ? 255 * (1 - r / GRAIN) ** 0.6 : 0;
    }
    c.putImageData(id, 0, 0);
    grain = ctx.createPattern(t, "repeat");
    grain.setTransform(new DOMMatrix().scale(dpr * 1.5));   // specks about 1.5 css px
  };
  const fit = () => { dpr = DPR(); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; makeGrain(); };
  ctx.imageSmoothingEnabled = true;
  addEventListener("resize", fit); fit();

  // one soft disc per colour: solid core, long feathered edge
  const discs = COLOURS.map(col => {
    const d = Math.ceil(SIZE * 2), b = document.createElement("canvas");
    b.width = b.height = d;
    const c = b.getContext("2d"), g = c.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2);
    g.addColorStop(0, col);
    g.addColorStop(0.5, col);
    g.addColorStop(1, col + "00");
    c.fillStyle = g; c.fillRect(0, 0, d, d);
    return b;
  });

  const stamps = [];
  const FOLLOW = 0.18;        // how quickly the brush catches up with the cursor (per 60fps frame)
  const RAMP = 200;           // ms for a new stroke to fade and grow in
  let target = null, brush = null, lastMove = 0, strokeStart = 0, colour = -1, angle = 0, raf = 0, carry = 0, prevT = 0;

  const lerpAngle = (a, b, t) => {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  };

  addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    const now = performance.now();
    if (!target || now - lastMove > NEW_STROKE_MS) {
      colour = (colour + 1) % COLOURS.length;   // new movement, new green
      strokeStart = now; carry = 0;
      if (!brush || !target) brush = { x: e.clientX, y: e.clientY };
    }
    lastMove = now;
    target = { x: e.clientX, y: e.clientY };
    if (!raf) { prevT = now; raf = requestAnimationFrame(frame); }
  }, { passive: true });
  document.addEventListener("pointerleave", () => { target = null; brush = null; });

  // lay stamps along the path the brush travelled this frame
  const emit = (from, to, now) => {
    const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy);
    if (dist < 0.3) return;
    angle = lerpAngle(angle, Math.atan2(dy, dx), Math.min(1, dist / 40));
    const ramp = Math.min(1, (now - strokeStart) / RAMP);
    const k0 = ramp * ramp * (3 - 2 * ramp);     // smoothstep
    let t = SPACING - carry;
    while (t <= dist) {
      const k = t / dist;
      stamps.push({ x: from.x + dx * k, y: from.y + dy * k, a: angle, c: colour, born: now, k: k0 });
      t += SPACING;
    }
    carry = dist - (t - SPACING);
  };

  function frame(now) {
    const dt = Math.min(64, now - prevT); prevT = now;
    // the brush eases toward the cursor, so it glides to a stop
    if (brush && target) {
      const f = 1 - Math.pow(1 - FOLLOW, dt / 16.67);
      const next = { x: brush.x + (target.x - brush.x) * f, y: brush.y + (target.y - brush.y) * f };
      emit(brush, next, now);
      brush = next;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, cv.width, cv.height);
    let i = 0;
    while (i < stamps.length && now - stamps[i].born > LIFE) i++;
    if (i) stamps.splice(0, i);
    for (const s of stamps) {
      const age = (now - s.born) / LIFE;           // 0 → 1
      ctx.globalAlpha = ALPHA * s.k * (1 - age) ** 2.4;   // long, soft tail
      const r = SIZE / 2 * (0.6 + 0.4 * s.k) * (1 - age * 0.35);
      ctx.setTransform(dpr, 0, 0, dpr, s.x * dpr, s.y * dpr);
      ctx.rotate(s.a);
      ctx.drawImage(discs[s.c], -r * 1.12, -r, r * 2.24, r * 2);  // slightly long along the motion
    }
    // paper grain: knock specks out of the colour so it reads as pastel
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = "source-over";
    const gliding = brush && target && Math.hypot(target.x - brush.x, target.y - brush.y) > 0.5;
    raf = stamps.length || gliding ? requestAnimationFrame(frame) : 0;
  }
}

/* =========================================================
   Cards on touch screens: tap opens the info, tap again closes,
   double tap opens the case study (so does one tap on its button)
   ========================================================= */
{
  const cards = [...document.querySelectorAll(".card")];
  let lastTap = 0, lastCard = null;
  cards.forEach(card => {
    const link = card.querySelector(".card-link");
    link.addEventListener("click", e => {
      if (matchMedia("(hover: hover)").matches) return;   // mouse: hover handles it
      if (e.target.closest(".card-view")) return;           // the button: the link simply opens
      e.preventDefault();
      const now = performance.now();
      if (lastCard === card && now - lastTap < 350) {
        location.href = link.href;
        card.classList.add("is-open");
        lastTap = 0; return;
      }
      lastTap = now; lastCard = card;
      const open = !card.classList.contains("is-open");
      cards.forEach(c => c.classList.remove("is-open"));
      card.classList.toggle("is-open", open);
    });
  });
  // tapping anywhere else closes an open card
  document.addEventListener("click", e => {
    if (!e.target.closest(".card")) cards.forEach(c => c.classList.remove("is-open"));
  });
}

/* =========================================================
   4. Scroll: intro masks up line by line, hint goes,
      projects rise from the bottom. Head and links stay put.
   ========================================================= */
{
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const intro = document.getElementById("intro");
  const hint = document.getElementById("hint");
  const cards = gsap.utils.toArray(".card");

  document.fonts.ready.then(() => {
    // The intro wraps naturally, so it is re-split into lines whenever its width or text style changes
    // (a change of height alone can switch the layout)
    let split = null, tl = null;
    const shape = () => { const s = getComputedStyle(intro); return [innerWidth, intro.clientWidth, s.fontSize, s.textAlign].join(); };
    let last = shape();
    const build = () => {
      const progress = tl ? tl.scrollTrigger.progress : 0;
      if (tl) { tl.scrollTrigger.kill(); tl.kill(); }
      if (split) split.revert();
      split = SplitText.create(intro, { type: "lines", mask: "lines", linesClass: "line", aria: "auto" });
      split.masks && split.masks.forEach(m => m.classList.add("line-mask"));

      tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: "#track",
          start: "top top",
          end: "bottom bottom",
          scrub: calm ? true : 0.8,
          snap: calm ? false : { snapTo: [0, 1], duration: { min: 0.3, max: 0.8 }, delay: 0.08, ease: "power2.inOut" },
        },
      });
      tl.to(split.lines, { yPercent: -110, duration: 0.35, stagger: 0.08 }, 0)
        .to(hint, { autoAlpha: 0, y: -8, duration: 0.2 }, 0)
        .fromTo(cards,
          { y: () => innerHeight * 1.05 },
          { y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out", immediateRender: true }, 0.15);
      tl.progress(progress);
    };
    // Used when a case study closes into its home card: jump straight to the cards
    window.folioShowCards = () => {
      window.scrollTo(0, ScrollTrigger.maxScroll(window));
      ScrollTrigger.update();
      tl.progress(1);
      document.getElementById("cards").classList.add("is-live");
      // that jump counts as a scroll down; keep the nav showing anyway
      requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("nav").classList.remove("is-hidden")));
    };
    build();
    let rt = 0;
    addEventListener("resize", () => {
      const now = shape();
      if (now === last) return;
      last = now;
      clearTimeout(rt); rt = setTimeout(build, 150);
    });

    // Cards can't be hovered until they've arrived
    const cardsEl = document.getElementById("cards");
    // Tabbing to a card brings the cards up; the pinned stage itself must never scroll
    const stage = document.getElementById("stage");
    stage.addEventListener("scroll", () => { stage.scrollTop = 0; stage.scrollLeft = 0; });
    cardsEl.addEventListener("focusin", e => {
      if (e.target.matches(":focus-visible")) window.scrollTo(0, ScrollTrigger.maxScroll(window));
    });
    ScrollTrigger.create({
      trigger: "#track", start: "top top", end: "bottom bottom",
      onUpdate: self => cardsEl.classList.toggle("is-live", self.progress > 0.6),
    });
  });
}

})();
