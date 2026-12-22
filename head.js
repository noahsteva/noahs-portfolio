/* =========================================================
   The two spinning heads. Each is 26 frames at 40ms, but only 8
   different pictures, so each picture is listed (and downloaded) once.
   Phones get a smaller set. Used by main.js, about.js and loader.js.
   ========================================================= */
window.folioHead = (() => {
"use strict";
const FRAMES = [0,0,0,0,4,4,4,7,7,7,10,10,10,10,14,14,14,17,17,17,20,20,20,20,24,24];
const base = matchMedia("(max-width: 767px), (max-height: 500px)").matches ? "assets/head/phone/" : "assets/head/";
const src = (dir, n) => `${base}${dir}/${String(n).padStart(2, "0")}.webp`;
return {
  frames: dir => FRAMES.map(n => src(dir, n)),                  // 26 paths, with repeats
  files: dir => [...new Set(FRAMES)].map(n => src(dir, n)),     // the 8 files behind them
};
})();
