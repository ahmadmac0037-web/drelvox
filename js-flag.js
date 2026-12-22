/* Progressive enhancement flag (no-JS audit 2026-12-22).
   Loaded blocking in <head> before style.css paints: adds .js so CSS may
   hide reveal/FAQ/nav states that only JS can undo. Without JS (or if this
   file fails) content stays visible. If main.js never signals ready
   (failed/blocked), .js-fallback un-hides everything after 4s. */
(function () {
  "use strict";
  var el = document.documentElement;
  el.classList.add("js");
  var timer = setTimeout(function () { el.classList.add("js-fallback"); }, 4000);
  window.__drelvoxJsReady = function () { clearTimeout(timer); };
})();
