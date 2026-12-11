/* ============================================================
   DRELVOX — anonymous click / page-view counting (2026-12-10).

   Owner's order: know how many people click the buy/payment
   buttons. Free route: the Abacus counter API
   (abacus.jasoncameron.dev) — no account, no key, no cost.
   (The Supabase route was checked first: the project exists,
   but creating a site_events table needs dashboard/admin
   access that is not available from here; the ready-to-run
   SQL for that migration is in WEBSITE-GROWTH-STATUS.md.)

   Privacy: NO personal data, NO cookies, NO fingerprinting.
   Each event is just a counter name — pageview-home,
   pageview-pricing, pageview-download, buy-lifetime-40,
   buy-cloud-basic-10, buy-cloud-power-30. Nothing about the
   visitor is sent or stored. Do Not Track is honoured.

   Only counts on the live site, so local previews and tests
   never inflate the numbers. Fire-and-forget: a blocked or
   failed request never affects the page or the click.
   NOTE (2026-12-11 fix): fetch GET only — sendBeacon sends a
   POST, which Abacus answers with a 308 to a 403 page, so
   beacon counts never landed. Verified live 2026-12-11.
   ============================================================ */
(function () {
  "use strict";
  if (location.hostname !== "ahmadmac0037-web.github.io") return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;

  var BASE = "https://abacus.jasoncameron.dev/hit/drelvox-site-7f3a9c/";

  function count(name) {
    var url = BASE + name;
    try {
      fetch(url, { method: "GET", mode: "no-cors", keepalive: true })
        .catch(function () {});
    } catch (e) { /* counting must never break the page */ }
  }

  var page = location.pathname.split("/").pop() || "index.html";
  if (page === "index.html") count("pageview-home");
  else if (page === "pricing.html") count("pageview-pricing");
  else if (page === "download.html") count("pageview-download");

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest
      ? ev.target.closest("[data-buy-count]") : null;
    if (el) count(el.getAttribute("data-buy-count"));
  }, true);
})();
