/* ============================================================
   DRELVOX — buy buttons -> Freemius checkout (2026-12-11).

   Freemius is the merchant of record (product 48529). Each buy
   button links straight to that plan's Freemius checkout; the
   href in the HTML is already the checkout URL, so buying works
   with JavaScript off too. This script only re-asserts the
   correct URL per data-checkout-plan, as a safety net.

   After payment Freemius emails a licence key; the buyer pastes
   it in Drelvox Settings -> Licence key to unlock Premium.
   counting.js keeps counting every buy click via data-buy-count.
   No sandbox links here, ever.
   ============================================================ */
(function () {
  "use strict";

  var CHECKOUT = {
    "lifetime": "https://checkout.freemius.com/app/48529/plan/85782/licenses/3/",
    "cloud-basic": "https://checkout.freemius.com/app/48529/plan/85783/",
    "cloud-power": "https://checkout.freemius.com/app/48529/plan/85784/"
  };

  var buttons = document.querySelectorAll("[data-checkout-plan]");
  for (var i = 0; i < buttons.length; i++) {
    var url = CHECKOUT[buttons[i].getAttribute("data-checkout-plan")];
    if (url) buttons[i].setAttribute("href", url);
  }
})();
