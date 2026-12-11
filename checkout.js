/* ============================================================
   DRELVOX — buy-button behaviour while payment is switched on
   (2026-12-11).

   Paddle rejected the Drelvox application on 2026-12-11
   (AI/Bots & Chatbots category), so the Paddle overlay wiring
   added earlier that day has been REMOVED: a rejected
   account's checkout must never be what a visitor (or a
   payment-provider reviewer) meets on a buy click.

   Until the replacement provider (Freemius) approves the
   product and real checkout is wired here, pricing-page buy
   buttons show an honest "payment opening soon" notice with
   the support address. Homepage buy buttons are plain links
   to pricing.html. counting.js keeps counting every buy
   click via data-buy-count, exactly as before.

   No fake success, no dead button, no third-party checkout
   script loaded.
   ============================================================ */
(function () {
  "use strict";

  var SUPPORT = "drelvosupport@gmail.com";

  function notice(button, text) {
    if (!button || !button.parentNode) return;
    var box = button.parentNode.querySelector(".checkout-note");
    if (!box) {
      box = document.createElement("p");
      box.className = "checkout-note";
      box.setAttribute("role", "alert");
      box.style.cssText =
        "margin-top:14px;font-size:14px;line-height:1.55;" +
        "color:var(--muted,#9aa3b2)";
      button.parentNode.insertBefore(box, button.nextSibling);
    }
    box.textContent = text;
  }

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest
      ? ev.target.closest("[data-checkout-plan]") : null;
    if (!el) return;
    ev.preventDefault();
    notice(el,
      "Online payment is opening soon. Email " + SUPPORT +
      " and we'll let you know the moment checkout is live — " +
      "or help you buy directly.");
  });
})();
