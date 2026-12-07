/* Drelvox — live particle beings.
 *
 * Turns a being's static artwork into a living point cloud, the same
 * idea as the app: the <img> is sampled into thousands of dots, and
 * the dots ARE the figure — drifting, breathing, shimmering, and
 * streaming into formation the first time they appear.
 *
 * The static <img> stays in the DOM underneath as the fallback:
 * no-JS, reduced-motion, or any failure here leaves it untouched.
 * Performance guards: one shared rAF loop, dot cap, DPR cap,
 * IntersectionObserver pause, and adaptive dot thinning if frames
 * run long — the scroll stays smooth.
 */
(function () {
  "use strict";

  if (!window.HTMLCanvasElement || !window.IntersectionObserver) return;
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  var MAX_DOTS = 6000;      // hard cap per being
  var MIN_DOTS = 1400;      // adaptive thinning floor
  var DPR_CAP = 1.5;
  var SAMPLE_W = 168;       // sampling grid width (px)

  /* Radial falloff (owner fix 2026-12-02): the source artwork's glow
   * fills its whole rectangular frame, so an unweighted sample fills
   * the rectangle too and the box edge shows against the page. Dots
   * are thinned and dimmed by an elliptical radial fade centred on
   * the figure, so the cloud dissolves into the page at the rim and
   * no rectangular edge survives. Bright figure dots (hair, shoulder
   * highlights) keep part of their presence — the fade bites hardest
   * on the dim ambient glow that made the box visible. */
  var FADE_CX = 0.5, FADE_CY = 0.46;   // figure centre (normalised)
  var FADE_RX = 0.52, FADE_RY = 0.52;  // ellipse radii (normalised)
  var FADE_R0 = 0.70;                  // full strength inside this r
  var FADE_R1 = 1.05;                  // fully dissolved at this r
  function radialFade(nx, ny, lum) {
    var ex = (nx - FADE_CX) / FADE_RX, ey = (ny - FADE_CY) / FADE_RY;
    var rr = Math.sqrt(ex * ex + ey * ey);
    var base;
    if (rr <= FADE_R0) base = 1;
    else if (rr >= FADE_R1) base = 0;
    else {
      var t = (rr - FADE_R0) / (FADE_R1 - FADE_R0);
      base = 1 - t * t * (3 - 2 * t);
    }
    return base + (1 - base) * lum * 0.4;
  }

  var instances = [];
  var rafId = null;
  var lastT = 0;   // frame timestamp EMA source — MUST be declared:
                   // in strict mode, frame() reading an undeclared
                   // lastT threw ReferenceError on the first frame and
                   // killed the whole loop (owner bug 2026-12-01: hero
                   // stayed a static picture on every browser).

  /* ---------- colour-bucketed glow sprites ---------- */
  function makeSprite(r, g, b) {
    var c = document.createElement("canvas");
    c.width = c.height = 32;
    var x = c.getContext("2d");
    var grad = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    var rgb = r + "," + g + "," + b;
    grad.addColorStop(0, "rgba(" + rgb + ",1)");
    grad.addColorStop(0.35, "rgba(" + rgb + ",0.85)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    x.fillStyle = grad;
    x.fillRect(0, 0, 32, 32);
    return c;
  }

  /* ---------- one live being ---------- */
  function Being(img) {
    this.img = img;
    this.parent = img.parentElement;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "being-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.ctx = this.canvas.getContext("2d");
    this.parent.appendChild(this.canvas);
    this.dots = null;
    this.buckets = null;
    this.active = false;
    this.formed = false;      // becomes true after first frame
    this.startAt = 0;         // formation start (ms)
    this.stride = 1;          // adaptive thinning
    this.ema = 16;            // frame-time EMA
    this.frames = 0;
    this.aspect = 0;
    var self = this;
    this.io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        self.active = entries[i].isIntersecting && !document.hidden;
        if (self.active && !self.startAt) self.startAt = performance.now();
      }
      kick();
    }, { rootMargin: "80px" });
    this.io.observe(this.canvas);
    this.resize();
  }

  Being.prototype.resize = function () {
    var w = this.img.clientWidth, h = this.img.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    var aspect = w / h;
    if (this.dots && Math.abs(aspect - this.aspect) > 0.03) this.sample();
    this.aspect = aspect;
  };

  Being.prototype.sample = function () {
    var img = this.img;
    var natW = img.naturalWidth, natH = img.naturalHeight;
    var boxW = img.clientWidth, boxH = img.clientHeight;
    if (!natW || !natH || !boxW || !boxH) return;

    var style = window.getComputedStyle(img);
    var fit = style.objectFit || "fill";
    var pos = (style.objectPosition || "50% 50%").split(/\s+/);
    function posVal(v, horizontal) {
      if (v === "left" || v === "top") return 0;
      if (v === "right" || v === "bottom") return 1;
      if (v === "center") return 0.5;
      var n = parseFloat(v);
      return isNaN(n) ? 0.5 : n / 100;
    }
    var posX = posVal(pos[0], true);
    var posY = posVal(pos.length > 1 ? pos[1] : "50%", false);

    var scale = fit === "cover"
      ? Math.max(boxW / natW, boxH / natH)
      : Math.min(boxW / natW, boxH / natH);
    var drawnW = natW * scale, drawnH = natH * scale;
    var offX = (boxW - drawnW) * posX, offY = (boxH - drawnH) * posY;

    var SW = SAMPLE_W, SH = Math.max(2, Math.round(SAMPLE_W * boxH / boxW));
    var off = document.createElement("canvas");
    off.width = SW; off.height = SH;
    var octx = off.getContext("2d", { willReadFrequently: true });
    octx.drawImage(img,
      (offX / boxW) * SW, (offY / boxH) * SH,
      (drawnW / boxW) * SW, (drawnH / boxH) * SH);
    var data;
    try {
      data = octx.getImageData(0, 0, SW, SH).data;
    } catch (e) {
      return; // tainted or unreadable — static image stays
    }

    var cand = [];
    for (var y = 0; y < SH; y++) {
      for (var x = 0; x < SW; x++) {
        var i = (y * SW + x) * 4;
        var a = data[i + 3];
        if (a < 110) continue;
        var r = data[i], g = data[i + 1], b = data[i + 2];
        var lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (lum < 0.07) continue;
        var fade = radialFade(x / SW, y / SH, lum);
        if (Math.random() > (0.22 + 0.78 * lum) * fade) continue;
        cand.push([x / SW, y / SH, r, g, b, lum, fade]);
      }
    }
    if (cand.length < 60) return;
    // thin to cap by random sampling
    if (cand.length > MAX_DOTS) {
      for (var k = cand.length - 1; k > 0; k--) {
        var j = (Math.random() * (k + 1)) | 0;
        var tmp = cand[k]; cand[k] = cand[j]; cand[j] = tmp;
      }
      cand.length = MAX_DOTS;
    }

    var n = cand.length;
    var dots = {
      n: n,
      hx: new Float32Array(n), hy: new Float32Array(n),
      sx: new Float32Array(n), sy: new Float32Array(n),
      ph1: new Float32Array(n), ph2: new Float32Array(n),
      ph3: new Float32Array(n), spd: new Float32Array(n),
      size: new Float32Array(n), lum: new Float32Array(n),
      fade: new Float32Array(n),
      bucket: new Uint8Array(n), delay: new Float32Array(n)
    };
    var bucketSum = {}, bucketCount = {};
    for (var d = 0; d < n; d++) {
      var c = cand[d];
      dots.hx[d] = c[0]; dots.hy[d] = c[1];
      dots.sx[d] = 0.5 + (Math.random() - 0.5) * 1.5;
      dots.sy[d] = 0.5 + (Math.random() - 0.5) * 1.5;
      dots.ph1[d] = Math.random() * 6.283;
      dots.ph2[d] = Math.random() * 6.283;
      dots.ph3[d] = Math.random() * 6.283;
      dots.spd[d] = 0.5 + Math.random() * 0.9;
      dots.lum[d] = c[5];
      dots.fade[d] = c[6];
      dots.size[d] = 1.5 + c[5] * 2.1;
      var dcx = c[0] - 0.5, dcy = c[1] - 0.45;
      dots.delay[d] = Math.sqrt(dcx * dcx + dcy * dcy) * 0.9 + Math.random() * 0.25;
      var key = ((c[2] >> 6) << 4) | ((c[3] >> 6) << 2) | (c[4] >> 6);
      dots.bucket[d] = key;
      if (!bucketSum[key]) { bucketSum[key] = [0, 0, 0]; bucketCount[key] = 0; }
      bucketSum[key][0] += c[2]; bucketSum[key][1] += c[3]; bucketSum[key][2] += c[4];
      bucketCount[key]++;
    }
    var buckets = {};
    for (var key2 in bucketSum) {
      var s = bucketSum[key2], cnt = bucketCount[key2];
      buckets[key2] = makeSprite(
        Math.round(s[0] / cnt), Math.round(s[1] / cnt), Math.round(s[2] / cnt));
    }
    this.dots = dots;
    this.buckets = buckets;
  };

  Being.prototype.draw = function (now) {
    var dots = this.dots;
    if (!dots) return;
    var ctx = this.ctx, W = this.w, H = this.h;
    if (!W || !H) return;
    var T = now / 1000;
    var elapsed = (now - this.startAt) / 1000;
    var breathe = 1 + 0.010 * Math.sin(T * 0.45);
    var sizeScale = Math.max(0.7, Math.min(1.6, W / 230));
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    var stride = this.stride;
    var offset = this.frames % stride;
    for (var d = offset; d < dots.n; d += stride) {
      // formation: scatter -> home, eased, delayed by distance
      var p = (elapsed - dots.delay[d] * 0.9) / 1.7;
      if (p > 1) p = 1; else if (p < 0) p = 0;
      var e = 1 - Math.pow(1 - p, 3);
      var hx = 0.5 + (dots.hx[d] - 0.5) * breathe;
      var hy = 0.5 + (dots.hy[d] - 0.5) * breathe;
      var driftX = Math.sin(T * dots.spd[d] + dots.ph1[d]) * 0.0042;
      var driftY = Math.cos(T * dots.spd[d] * 0.8 + dots.ph2[d]) * 0.0042;
      var x = (dots.sx[d] + (hx + driftX - dots.sx[d]) * e) * W;
      var y = (dots.sy[d] + (hy + driftY - dots.sy[d]) * e) * H;
      var shimmer = 0.60 + 0.40 * Math.sin(T * (0.7 + dots.spd[d]) + dots.ph3[d]);
      ctx.globalAlpha = Math.max(0, Math.min(1,
        shimmer * (0.25 + 0.75 * e) * dots.fade[d]));
      var s = dots.size[d] * sizeScale * (0.8 + 0.2 * e);
      ctx.drawImage(this.buckets[dots.bucket[d]], x - s, y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (!this.formed) {
      this.formed = true;
      this.parent.classList.add("being-live");
    }
  };

  /* ---------- shared loop ---------- */
  function kick() {
    if (rafId !== null) return;
    var any = false;
    for (var i = 0; i < instances.length; i++) if (instances[i].active) any = true;
    if (any) rafId = requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = null;
    var dt = lastT ? now - lastT : 16;
    lastT = now;
    var any = false;
    for (var i = 0; i < instances.length; i++) {
      var b = instances[i];
      if (!b.active) continue;
      any = true;
      try {
        if (!b.dots) {
          b.sample();
          if (!b.dots) {
            // Sampling can fail transiently (image not decoded yet on a
            // slow phone). Retry on later frames instead of giving up
            // forever; only stop after ~3 s of failed attempts.
            b.sampleTries = (b.sampleTries || 0) + 1;
            if (b.sampleTries > 180) b.active = false;
            continue;
          }
        }
        b.ema = b.ema * 0.95 + dt * 0.05;
        b.frames++;
        if (b.frames % 90 === 0) {
          if (b.ema > 27 && b.stride < 4 && b.dots.n / (b.stride + 1) >= MIN_DOTS / 2) b.stride++;
          else if (b.ema < 15 && b.stride > 1) b.stride--;
        }
        b.draw(now);
      } catch (e) {
        // One bad instance must never kill the shared loop or the
        // other beings; disable only this instance.
        b.active = false;
      }
    }
    if (any && !document.hidden) rafId = requestAnimationFrame(frame);
    else lastT = 0;
  }

  document.addEventListener("visibilitychange", function () {
    for (var i = 0; i < instances.length; i++) {
      if (document.hidden) instances[i].active = false;
    }
    if (!document.hidden) {
      // observers re-fire on next intersection check; nudge via kick after a tick
      setTimeout(function () {
        for (var i = 0; i < instances.length; i++) {
          var r = instances[i].canvas.getBoundingClientRect();
          instances[i].active = r.bottom > 0 && r.top < window.innerHeight;
          if (instances[i].active && !instances[i].startAt) {
            instances[i].startAt = performance.now();
          }
        }
        kick();
      }, 60);
    }
  });

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      for (var i = 0; i < instances.length; i++) instances[i].resize();
    }, 180);
  });

  /* ---------- init ---------- */
  function init() {
    var imgs = document.querySelectorAll("img[data-being-live]");
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        function go() {
          try { instances.push(new Being(img)); } catch (e) { /* fallback stays */ }
        }
        if (img.complete && img.naturalWidth) go();
        else img.addEventListener("load", go, { once: true });
      })(imgs[i]);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
