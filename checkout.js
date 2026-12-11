/* ============================================================
   DRELVOX — Paddle checkout for the buy buttons (2026-12-11).

   Owner created the Paddle account + 3 products on 2026-12-11
   (Lifetime one-time, Cloud Basic monthly, Cloud Power monthly).
   Buttons carry data-paddle-price="<price id>" alongside the
   existing data-buy-count attribute, so counting.js keeps
   counting every buy click exactly as before — this file only
   adds the checkout overlay on top.

   The client-side token and price IDs below are Paddle's public
   frontend values (they are meant to ship in page code); no
   secret key ever belongs in this file.

   Honest fallback: if Paddle.js cannot load, or checkout errors
   (for example while Paddle's account/domain approval is still
   pending), the visitor sees a clear notice with the support
   address instead of a silent dead button. No fake success:
   a thank-you is shown only on Paddle's checkout.completed.
   ============================================================ */
(function () {
  "use strict";

  var TOKEN = "live_a20287c4d87eb83ff252557b1d0";
  var PADDLE_JS = "https://cdn.paddle.com/paddle/v2/paddle.js";
  var SUPPORT = "drelvosupport@gmail.com";

  var ready = false;      // Paddle.js loaded + initialised
  var loadFailed = false; // CDN blocked / offline / timed out
  var lastButton = null;  // button that opened the current checkout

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

  function unavailable(button) {
    notice(button,
      "Checkout couldn't open just now — online payment is being " +
      "switched on. Please try again in a little while, or email " +
      SUPPORT + " and we'll help you buy.");
  }

  function onPaddleEvent(ev) {
    if (!ev || !ev.name) return;
    if (ev.name === "checkout.completed") {
      notice(lastButton,
        "Thank you — payment received. Your activation details will " +
        "arrive by email shortly. If nothing arrives, email " +
        SUPPORT + " and we'll sort it out.");
    } else if (ev.name.indexOf("error") !== -1) {
      unavailable(lastButton);
    }
  }

  function init() {
    try {
      window.Paddle.Initialize({
        token: TOKEN,
        eventCallback: onPaddleEvent
      });
      ready = true;
    } catch (e) {
      loadFailed = true;
    }
  }

  if (window.Paddle) {
    init();
  } else {
    var script = document.createElement("script");
    script.src = PADDLE_JS;
    script.async = true;
    script.onload = init;
    script.onerror = function () { loadFailed = true; };
    document.head.appendChild(script);
    setTimeout(function () {
      if (!ready) loadFailed = true;
    }, 10000);
  }

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest
      ? ev.target.closest("[data-paddle-price]") : null;
    if (!el) return;
    ev.preventDefault();
    lastButton = el;

    if (!ready || !window.Paddle || !window.Paddle.Checkout) {
      unavailable(el);
      return;
    }
    try {
      window.Paddle.Checkout.open({
        items: [{ priceId: el.getAttribute("data-paddle-price"),
                  quantity: 1 }],
        settings: { displayMode: "overlay", theme: "dark" }
      });
    } catch (e) {
      unavailable(el);
    }
  });
})();
