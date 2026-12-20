/* ============================================================
   DRELVOX — anonymous click / page-view counting.
   (2026-12-10 owner order; widened 2026-12-11 round-3 audit.)

   Free route: the Abacus counter API (abacus.jasoncameron.dev)
   — no account, no key, no cost.

   What is counted (counter NAME only, nothing else sent by us):
   - pageview-<page> for every page (home/pricing/download keep
     their original counter names for continuity);
   - buy clicks via [data-buy-count] (buy-lifetime-40 etc.);
   - download-mac / download-android (release-asset links);
   - support-email-click (mailto to support);
   - utm-<source> when a launch link carries ?utm_source=…
     (sanitised to [a-z0-9-], max 24 chars) so launch posts can
     be told apart;
   - ref-<host> for an external referrer host only (no path,
     no query), sanitised the same way.
   checkout.js additionally counts buy-method-card /
   buy-method-crypto (panel opened — NOT a payment) and
   buy-method-crypto-email (buyer clicked to email the hash).

   Privacy, honestly: NO cookies, NO fingerprinting, no name or
   email. But like any web request, Abacus necessarily receives
   the visitor's IP address and browser user-agent when a
   counter loads — the privacy page says exactly this.
   Do Not Track is honoured. Live-host only, so local previews
   and tests never inflate the numbers. Fire-and-forget.
   NOTE: fetch GET only — sendBeacon POSTs and Abacus answers
   308 -> 403, so beacon counts never land (verified live).
   ============================================================ */
(function () {
  "use strict";
  // Live hosts only: current GitHub Pages host + the Netlify
  // production host after migration (2026-12-19 prep). Deploy
  // previews (<hash>--<site>.netlify.app) and local previews
  // never count, so numbers are never inflated by testing.
  var LIVE_HOST = /^(ahmadmac0037-web\.github\.io|[a-z0-9-]+\.netlify\.app)$/;
  if (!LIVE_HOST.test(location.hostname) ||
      location.hostname.indexOf("--") !== -1) return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;

  var BASE = "https://abacus.jasoncameron.dev/hit/drelvox-site-7f3a9c/";

  function count(name) {
    try {
      fetch(BASE + name, { method: "GET", mode: "no-cors", keepalive: true })
        .catch(function () {});
    } catch (e) { /* counting must never break the page */ }
  }
  function clean(value, max) {
    return String(value || "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
      .slice(0, max || 24);
  }

  var page = location.pathname.split("/").pop() || "index.html";
  var slug = clean(page.replace(/\.html$/, ""), 32) || "index";
  if (slug === "index") count("pageview-home");
  else count("pageview-" + slug);

  try {
    var utm = new URLSearchParams(location.search).get("utm_source");
    if (utm && clean(utm)) count("utm-" + clean(utm));
  } catch (e) { /* no UTM — fine */ }

  try {
    if (document.referrer) {
      var refHost = new URL(document.referrer).hostname;
      if (refHost && refHost !== location.hostname && clean(refHost, 32)) {
        count("ref-" + clean(refHost, 32));
      }
    }
  } catch (e) { /* no referrer — fine */ }

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest ? ev.target : null;
    if (!el) return;
    var buy = el.closest("[data-buy-count]");
    if (buy) count(buy.getAttribute("data-buy-count"));
    var link = el.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (/releases\/download\/.*\.zip($|\?)/.test(href)) count("download-mac");
    else if (/releases\/download\/.*\.apk($|\?)/.test(href)) {
      count("download-android");
    } else if (href.indexOf("mailto:drelvosupport@gmail.com") === 0) {
      count("support-email-click");
    }
  }, true);
})();
