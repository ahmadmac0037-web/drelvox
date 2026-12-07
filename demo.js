/* ============================================================
   DRELVOX — character switcher demo (characters.html)
   A simplified, static mirror of the app's character stage:
   pick a look, and the stage portrait moves through its
   expression set — listening, thinking, talking, happy.
   ============================================================ */
(function () {
  "use strict";

  var CHARACTERS = [
    { id: "nyra", name: "Nyra", gender: "female", tier: "free", tierLabel: "Free · Every account",
      persona: "Your default companion — warm, funny, and she remembers everything.",
      voice: "Warm, friendly best-friend voice — natural conversational pace, expressive but never over the top." },
    { id: "luna", name: "Luna", gender: "female", tier: "premium", tierLabel: "Premium look",
      persona: "The calm one — a serene presence for quiet evenings and deep, unhurried talks.",
      voice: "Soft, calm and serene — slow, gentle delivery with a quiet warmth." },
    { id: "ember", name: "Ember", gender: "female", tier: "premium", tierLabel: "Premium look",
      persona: "Pure sunshine — cheerful, quick and always ready with energy when yours runs out.",
      voice: "Bright, cheerful and energetic — quick, upbeat delivery with a ready smile in it." },
    { id: "aurelia", name: "Aurelia", gender: "female", tier: "premium", tierLabel: "Premium look",
      persona: "Poised and elegant — quiet confidence, impeccable taste, never in a hurry.",
      voice: "Elegant, warm and measured — poised, unhurried delivery with quiet confidence." },
    { id: "vex", name: "Vex", gender: "female", tier: "premium", tierLabel: "Premium look",
      persona: "Sharp and fearless — dry wit, bold opinions, zero small talk wasted.",
      voice: "Bold, quick and dry-witted — sharp, confident delivery that never wastes a word." },
    { id: "zavian", name: "Zavian", gender: "male", tier: "premium", tierLabel: "Premium look",
      persona: "The easygoing friend — relaxed, warm, and always in your corner.",
      voice: "Friendly, warm and easygoing — relaxed pace, like a good friend on call." },
    { id: "sterling", name: "Sterling", gender: "male", tier: "premium", tierLabel: "Premium look",
      persona: "Cool under pressure — composed, precise, and quietly unshakeable.",
      voice: "Cool, composed and understated — low-key, precise delivery; calm under any pressure." },
    { id: "theo", name: "Theo", gender: "male", tier: "premium", tierLabel: "Premium look",
      persona: "The thoughtful explainer — the friend who makes hard things feel simple.",
      voice: "Warm, thoughtful and clear — friendly scholarly delivery that makes hard things feel simple." },
    { id: "ren", name: "Ren", gender: "male", tier: "premium", tierLabel: "Premium look",
      persona: "The wise mentor — patient, gentle, and quietly profound when it counts.",
      voice: "Calm, wise and soft-spoken — slow, gentle delivery with a mentor's patience." },
    { id: "jett", name: "Jett", gender: "male", tier: "premium", tierLabel: "Premium look",
      persona: "The playful spark — fast, funny, and genuinely impossible to bore.",
      voice: "Energetic, playful and upbeat — fast, expressive delivery with a grin in it." }
  ];

  var EXPRESSIONS = [
    { id: "base", label: "Neutral" },
    { id: "listening", label: "Listening" },
    { id: "thinking", label: "Thinking" },
    { id: "talking", label: "Talking" },
    { id: "happy", label: "Happy" }
  ];
  /* The "alive" loop, with a natural dwell time per mood (ms). */
  var CYCLE = [
    { id: "listening", dwell: 1700 },
    { id: "thinking", dwell: 1500 },
    { id: "talking", dwell: 2400 },
    { id: "happy", dwell: 1700 },
    { id: "base", dwell: 1900 }
  ];

  function baseSrc(c) {
    return c.id === "nyra" ? "assets/expressions/nyra-base.webp"
                           : "assets/looks/" + c.id + ".webp";
  }
  function exprSrc(c, expr) {
    return expr === "base" ? baseSrc(c)
                           : "assets/expressions/" + c.id + "-" + expr + ".webp";
  }

  var stage = document.getElementById("demoStage");
  var thumbs = document.getElementById("demoThumbs");
  var exprRow = document.getElementById("demoExprs");
  if (!stage || !thumbs || !exprRow) return;

  var nameEl = document.getElementById("demoName");
  var tierEl = document.getElementById("demoTier");
  var personaEl = document.getElementById("demoPersona");
  var voiceEl = document.getElementById("demoVoice");

  var current = CHARACTERS[0];
  var currentExpr = "base";
  var layers = {};        /* expr id -> <img> on the stage */
  var exprButtons = {};   /* expr id -> <button> */
  var cycleTimer = null;
  var cycleIdx = 0;
  var cycling = false;

  /* ---------- stage ---------- */
  var badge = document.createElement("span");
  badge.className = "badge free stage-badge";
  badge.textContent = "Free";
  var caption = document.createElement("div");
  caption.className = "stage-name";
  stage.appendChild(badge);
  stage.appendChild(caption);

  function buildLayers(c) {
    Object.keys(layers).forEach(function (k) { layers[k].remove(); });
    layers = {};
    EXPRESSIONS.forEach(function (e) {
      var img = document.createElement("img");
      img.src = exprSrc(c, e.id);
      img.alt = c.name + " — " + e.label.toLowerCase() + " expression";
      img.loading = e.id === "base" ? "eager" : "lazy";
      if (e.id === currentExpr) img.classList.add("show");
      stage.insertBefore(img, badge);
      layers[e.id] = img;
    });
    badge.textContent = c.tier === "free" ? "Free" : "Premium";
    badge.className = "badge stage-badge " + c.tier;
    caption.innerHTML = "";
    caption.appendChild(document.createTextNode(c.name));
    var sub = document.createElement("span");
    sub.textContent = c.tier === "free" ? "Free with every account" : "Premium look";
    caption.appendChild(sub);
  }

  function setExpression(expr) {
    currentExpr = expr;
    Object.keys(layers).forEach(function (k) {
      layers[k].classList.toggle("show", k === expr);
    });
    Object.keys(exprButtons).forEach(function (k) {
      exprButtons[k].classList.toggle("active", k === expr);
    });
  }

  /* ---------- the alive cycle ---------- */
  function cycleStep() {
    if (!cycling) return;
    var step = CYCLE[cycleIdx % CYCLE.length];
    cycleIdx++;
    setExpression(step.id);
    cycleTimer = setTimeout(cycleStep, step.dwell);
  }
  var playBtn = document.createElement("button");
  playBtn.type = "button";
  playBtn.className = "expr-btn play";
  function setCycling(on) {
    cycling = on;
    playBtn.classList.toggle("on", on);
    playBtn.textContent = on ? "⏸ Pause the life" : "▶ Bring to life";
    if (on) { cycleIdx = 0; cycleStep(); }
    else if (cycleTimer) { clearTimeout(cycleTimer); cycleTimer = null; }
  }
  playBtn.addEventListener("click", function () { setCycling(!cycling); });

  /* ---------- expression buttons ---------- */
  EXPRESSIONS.forEach(function (e) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "expr-btn" + (e.id === "base" ? " active" : "");
    b.textContent = e.label;
    b.addEventListener("click", function () {
      setCycling(false);
      setExpression(e.id);
    });
    exprRow.appendChild(b);
    exprButtons[e.id] = b;
  });
  exprRow.appendChild(playBtn);

  /* ---------- character thumbs + info ---------- */
  function selectCharacter(c, focusThumb) {
    current = c;
    buildLayers(c);
    setExpression("base");
    nameEl.textContent = c.name;
    tierEl.textContent = c.tierLabel;
    personaEl.textContent = c.persona;
    voiceEl.innerHTML = "";
    var mic = document.createTextNode("🎙️ ");
    var bold = document.createElement("b");
    bold.textContent = c.gender === "female" ? "Her voice: " : "His voice: ";
    voiceEl.appendChild(mic);
    voiceEl.appendChild(bold);
    voiceEl.appendChild(document.createTextNode(c.voice));
    thumbs.querySelectorAll(".demo-thumb").forEach(function (t) {
      t.classList.toggle("active", t.getAttribute("data-id") === c.id);
    });
    if (focusThumb) {
      var active = thumbs.querySelector(".demo-thumb.active");
      if (active) active.focus();
    }
    /* Warm the cache for this character's expressions. */
    EXPRESSIONS.forEach(function (e) { var i = new Image(); i.src = exprSrc(c, e.id); });
  }

  CHARACTERS.forEach(function (c) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "demo-thumb" + (c.id === current.id ? " active" : "");
    b.setAttribute("data-id", c.id);
    b.setAttribute("role", "tab");
    b.setAttribute("aria-label", "Show " + c.name);
    b.title = c.name;
    var img = document.createElement("img");
    img.src = baseSrc(c);
    img.alt = "";
    img.loading = "lazy";
    b.appendChild(img);
    b.addEventListener("click", function () { selectCharacter(c, false); });
    thumbs.appendChild(b);
  });

  selectCharacter(current, false);

  /* Auto-start the alive cycle — unless the visitor prefers stillness,
     or the demo is far down the page (start when it scrolls into view). */
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion && "IntersectionObserver" in window) {
    var dio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { setCycling(true); dio.disconnect(); }
      });
    }, { threshold: 0.35 });
    dio.observe(stage);
  }
})();
