/* ============================================================
   DRELVOX — shared site behaviour
   Starfield, scroll reveals, parallax orb, FAQ, counters.
   ============================================================ */
(function () {
  "use strict";
  if (window.__drelvoxJsReady) window.__drelvoxJsReady();

  /* ---------- starfield ---------- */
  var stars = document.querySelector(".stars");
  if (stars) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 56; i++) {
      var s = document.createElement("i");
      var size = (Math.random() * 2 + 1).toFixed(1);
      s.style.width = size + "px";
      s.style.height = size + "px";
      s.style.left = (Math.random() * 100).toFixed(2) + "%";
      s.style.top = (Math.random() * 100).toFixed(2) + "%";
      s.style.animationDelay = (Math.random() * 4).toFixed(2) + "s";
      frag.appendChild(s);
    }
    stars.appendChild(frag);
  }

  /* ---------- header state + scroll progress + mobile nav ---------- */
  var header = document.querySelector("header");
  var progress = document.createElement("div");
  progress.className = "scroll-progress";
  document.body.appendChild(progress);
  var scrollTicking = false;
  function onScrollFrame() {
    scrollTicking = false;
    if (header) header.classList.toggle("scrolled", window.scrollY > 24);
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    progress.style.transform = "scaleX(" + p.toFixed(4) + ")";
  }
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(onScrollFrame);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScrollFrame();

  var burger = document.querySelector(".burger");
  var nav = document.querySelector(".nav nav");
  if (burger && nav) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }
    });
  }

  /* ---------- scroll reveal (IntersectionObserver) ---------- */
  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- hero orb parallax (mouse) ---------- */
  var stage = document.querySelector(".orb-stage");
  var orb = document.querySelector(".orb");
  if (stage && orb && window.matchMedia("(pointer:fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var raf = null;
    stage.addEventListener("mousemove", function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        var r = stage.getBoundingClientRect();
        var dx = (e.clientX - r.left) / r.width - 0.5;
        var dy = (e.clientY - r.top) / r.height - 0.5;
        orb.style.translate = (dx * 22) + "px " + (dy * 18) + "px";
        stage.querySelectorAll(".chip-float").forEach(function (chip, idx) {
          var depth = (idx + 1) * 5;
          chip.style.translate = (dx * depth) + "px " + (dy * depth) + "px";
        });
        raf = null;
      });
    });
    stage.addEventListener("mouseleave", function () { orb.style.translate = ""; });
  }

  /* ---------- card spotlight follows cursor ---------- */
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  document.querySelectorAll(".card").forEach(function (card) {
    var raf = null;
    card.addEventListener("mousemove", function (e) {
      if (raf) return;
      var x = e.clientX, y = e.clientY;
      raf = requestAnimationFrame(function () {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--mx", ((x - r.left) / r.width * 100) + "%");
        card.style.setProperty("--my", ((y - r.top) / r.height * 100) + "%");
        raf = null;
      });
    });
  });

  /* ---------- count-up stats ---------- */
  var nums = document.querySelectorAll("[data-count]");
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (nums.length && "IntersectionObserver" in window && !reduceMotion) {
    // The markup carries the FINAL values, so no-JS, no-IO and
    // reduced-motion visitors all see the truth (perfection pass
    // 2026-12-07: the numbers used to sit at 0 until this animation
    // ran). Only now — JS + IO confirmed — rewind to 0 and let the
    // count-up enhance the values on its way back up.
    nums.forEach(function (el) {
      el.textContent = "0" + (el.getAttribute("data-suffix") || "");
    });
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target, target = parseFloat(el.getAttribute("data-count"));
        var suffix = el.getAttribute("data-suffix") || "";
        var start = null;
        function tick(ts) {
          if (!start) start = ts;
          var p = Math.min((ts - start) / 1500, 1);
          var eased = 1 - Math.pow(1 - p, 4);
          el.textContent = Math.round(target * eased) + suffix;
          if (p < 1) requestAnimationFrame(tick);
          else el.classList.add("done");
        }
        requestAnimationFrame(tick);
        cio.unobserve(el);
      });
    }, { threshold: 0.5 });
    nums.forEach(function (el) { cio.observe(el); });
  }

  /* ---------- hover tilt physics on cards ---------- */
  if (window.matchMedia("(pointer:fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelectorAll(".card, .look-card, .plan, .post").forEach(function (el) {
      var raf = null;
      el.addEventListener("mousemove", function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          var r = el.getBoundingClientRect();
          var dx = (e.clientX - r.left) / r.width - 0.5;
          var dy = (e.clientY - r.top) / r.height - 0.5;
          el.classList.add("tilting");
          el.style.transform = "translateY(-6px) perspective(900px)" +
            " rotateX(" + (-dy * 4.5).toFixed(2) + "deg)" +
            " rotateY(" + (dx * 4.5).toFixed(2) + "deg)";
          raf = null;
        });
      });
      el.addEventListener("mouseleave", function () {
        el.classList.remove("tilting");
        el.style.transform = "";
      });
    });
  }

  /* ---------- "A day with Drelvox" timeline line ---------- */
  var day = document.querySelector(".day");
  if (day) {
    if ("IntersectionObserver" in window &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var dio = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("live");
            dio.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15 });
      dio.observe(day);
    } else {
      day.classList.add("live");
    }
  }

  /* ---------- FAQ accordion ---------- */
  document.querySelectorAll(".faq-item").forEach(function (item) {
    var q = item.querySelector(".faq-q");
    var a = item.querySelector(".faq-a");
    if (!q || !a) return;
    q.addEventListener("click", function () {
      var open = item.classList.contains("open");
      document.querySelectorAll(".faq-item.open").forEach(function (other) {
        other.classList.remove("open");
        other.querySelector(".faq-a").style.maxHeight = null;
        var oq = other.querySelector(".faq-q");
        if (oq) oq.setAttribute("aria-expanded", "false");
      });
      if (!open) {
        item.classList.add("open");
        q.setAttribute("aria-expanded", "true");
        a.style.maxHeight = a.scrollHeight + "px";
      }
    });
  });

  /* ---------- accounts ----------
     Sign-in lives on account.html (see account.js): the header
     "Sign in" links and the footer "Account" link take you there.
     No account behaviour is wired into this shared file. */

  /* ---------- share ---------- */
  document.querySelectorAll(".share-native").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var data = { title: document.title, text: "Someone lives in your Mac now — meet Drelvox, an AI character who talks with you, remembers you, and helps around your Mac.", url: window.location.href };
      if (navigator.share) { navigator.share(data).catch(function () {}); }
      else if (navigator.clipboard) {
        navigator.clipboard.writeText(data.url).then(function () {
          var old = btn.textContent; btn.textContent = "Link copied!";
          setTimeout(function () { btn.textContent = old; }, 2000);
        }).catch(function () { window.prompt("Copy this link:", data.url); });
      } else {
        window.prompt("Copy this link:", data.url);
      }
    });
  });

  /* ---------- connectors "See all" ---------- */
  document.querySelectorAll("[data-see-all]").forEach(function (btn) {
    var panel = document.querySelector("[data-see-all-panel]");
    if (!panel) return;
    btn.addEventListener("click", function () {
      var open = !panel.hasAttribute("hidden");
      if (open) {
        panel.setAttribute("hidden", "");
        btn.setAttribute("aria-expanded", "false");
        btn.textContent = "See all connectors";
      } else {
        panel.removeAttribute("hidden");
        btn.setAttribute("aria-expanded", "true");
        btn.textContent = "Show fewer connectors";
      }
    });
  });

  /* ---------- footer year ---------- */
  var year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
})();
