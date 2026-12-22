/* ============================================================
   DRELVOX — buy-method chooser (2026-12-11, Ahmad's order).

   Clicking any buy button opens a chooser with three methods:
   1. Card — Freemius checkout (merchant of record, product
      48529); licence key emailed instantly after payment.
   2. Crypto — USDT on BNB Smart Chain (BEP20) to the wallet
      below; buyer emails the transaction hash + plan to
      support and the licence key is emailed after confirmation.
   3. JazzCash / EasyPaisa — coming soon (NayaPay Business
      pending); shown honestly, never faked as live.

   The href in the HTML stays the Freemius checkout URL, so
   buying by card still works with JavaScript off.
   counting.js keeps counting every buy click via data-buy-count;
   this script additionally counts the chosen method
   (buy-method-card / buy-method-crypto), live host only.
   No personal number/IBAN anywhere. No test-mode links, ever.
   ============================================================ */
(function () {
  "use strict";

  var PLANS = {
    "lifetime": {
      name: "Lifetime",
      price: "$40 one-time",
      usdt: "40",
      checkout: "https://checkout.freemius.com/app/48529/plan/85782/licenses/3/"
    },
    "cloud-basic": {
      name: "Cloud Basic",
      price: "$10/month",
      usdt: "10",
      checkout: "https://checkout.freemius.com/app/48529/plan/85783/licenses/1/"
    },
    "cloud-power": {
      name: "Cloud Power",
      price: "$30/month",
      usdt: "30",
      checkout: "https://checkout.freemius.com/app/48529/plan/85784/licenses/1/"
    }
  };
  var CRYPTO_ADDRESS = "0x88C8e1A45A99cC13ea8C624175d8c2d027aba8BA";
  var SUPPORT_EMAIL = "drelvosupport@gmail.com";

  function countMethod(name) {
    // Live hosts only (GitHub Pages today, Netlify production
    // after migration; previews/local never count) — same
    // allowlist as counting.js.
    var LIVE_HOST = /^(ahmadmac0037-web\.github\.io|[a-z0-9-]+\.netlify\.app)$/;
    if (!LIVE_HOST.test(location.hostname) ||
        location.hostname.indexOf("--") !== -1) return;
    if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
    try {
      fetch("https://abacus.jasoncameron.dev/hit/drelvox-site-7f3a9c/" + name,
            { method: "GET", mode: "no-cors", keepalive: true })
        .catch(function () {});
    } catch (e) { /* counting must never break buying */ }
  }

  /* Chooser styles live in style.css (.dx-*) — a runtime-injected
     <style> element would be blocked by CSP style-src 'self'. */

  var overlay = document.createElement("div");
  overlay.className = "dx-chooser";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Choose how to pay");
  document.body.appendChild(overlay);

  var lastFocus = null;

  function close() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function open(plan) {
    lastFocus = document.activeElement;
    var mailto = "mailto:" + SUPPORT_EMAIL +
      "?subject=" + encodeURIComponent("Drelvox crypto payment — " + plan.name) +
      "&body=" + encodeURIComponent(
        "Hi, I paid " + plan.usdt + " USDT (BEP20) for Drelvox " + plan.name +
        ".\nTransaction hash: \nPlease email my licence key to this address.");
    overlay.innerHTML =
      '<div class="dx-card">' +
        '<button class="dx-close" type="button" aria-label="Close">✕</button>' +
        "<h2>Buy Drelvox " + plan.name + "</h2>" +
        '<p class="dx-sub">' + plan.price + " — choose how you would like to pay.</p>" +
        '<a class="dx-method" data-dx-method="card" href="' + plan.checkout + '">' +
          "<b>Card</b>" +
          "<span>Secure checkout — your licence key arrives by email right away.</span>" +
        "</a>" +
        '<button class="dx-method" type="button" data-dx-method="crypto">' +
          "<b>Crypto — USDT</b>" +
          "<span>Pay exactly " + plan.usdt + " USDT on BNB Smart Chain (BEP20) only. Licence key emailed after confirmation — usually within one business day.</span>" +
        "</button>" +
        '<div class="dx-crypto" hidden>' +
          "<p>Send exactly <b>" + plan.usdt + " USDT</b> to this address:</p>" +
          '<div class="dx-addr"><code>' + CRYPTO_ADDRESS + "</code>" +
          '<button class="dx-copy" type="button">Copy</button></div>' +
          '<p class="dx-warn">BNB Smart Chain (BEP20) network only — sending on any other network will lose the payment.</p>' +
          "<p>After paying, email your transaction hash and plan to " +
          '<a class="dx-mail" href="' + mailto + '">' + SUPPORT_EMAIL + "</a>" +
          " and your licence key will be emailed to you once the payment is confirmed. One transaction hash activates one licence, once. Underpaid? Email us — top up within 7 days or ask for a refund minus the network fee. Crypto Cloud covers about 31 days from key issue and never auto-renews.</p>" +
        "</div>" +
        '<p class="dx-sub"><a class="dx-mail" href="after-checkout.html">Already paid, or closed checkout without finishing?</a></p>' +
        '<div class="dx-method dx-soon" aria-disabled="true">' +
          "<b>JazzCash / EasyPaisa" + '<span class="dx-badge">Coming soon</span></b>' +
          "<span>Local payment for Pakistan is on its way.</span>" +
        "</div>" +
      "</div>";
    overlay.hidden = false;
    document.body.style.overflow = "hidden";

    overlay.querySelector(".dx-close").addEventListener("click", close);
    var mailLink = overlay.querySelector(".dx-mail");
    if (mailLink) mailLink.addEventListener("click", function () { countMethod("buy-method-crypto-email"); });
    overlay.querySelector('[data-dx-method="card"]')
      .addEventListener("click", function () { countMethod("buy-method-card"); });
    var cryptoBtn = overlay.querySelector('[data-dx-method="crypto"]');
    var cryptoPanel = overlay.querySelector(".dx-crypto");
    cryptoBtn.addEventListener("click", function () {
      cryptoPanel.hidden = !cryptoPanel.hidden;
      if (!cryptoPanel.hidden) countMethod("buy-method-crypto");
    });
    var copyBtn = overlay.querySelector(".dx-copy");
    copyBtn.addEventListener("click", function () {
      function done() {
        copyBtn.textContent = "Copied";
        setTimeout(function () { copyBtn.textContent = "Copy"; }, 2000);
      }
      function fallbackCopy() {
        var ta = document.createElement("textarea");
        ta.value = CRYPTO_ADDRESS;
        document.body.appendChild(ta);
        ta.select();
        try {
          if (document.execCommand("copy")) done();
          else window.prompt("Copy this address:", CRYPTO_ADDRESS);
        } catch (e) { window.prompt("Copy this address:", CRYPTO_ADDRESS); }
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(CRYPTO_ADDRESS).then(done, fallbackCopy);
      } else { fallbackCopy(); }
    });
    overlay.querySelector(".dx-close").focus();
  }

  overlay.addEventListener("click", function (ev) {
    if (ev.target === overlay) close();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && !overlay.hidden) close();
  });

  var buttons = document.querySelectorAll("[data-checkout-plan]");
  for (var i = 0; i < buttons.length; i++) {
    (function (btn) {
      var plan = PLANS[btn.getAttribute("data-checkout-plan")];
      if (!plan) return;
      btn.setAttribute("href", plan.checkout);
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        open(plan);
      });
    })(buttons[i]);
  }
})();
