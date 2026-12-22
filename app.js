/* ============================================================
   DRELVOX — browser web app (website/app.html)
   Real chat via Drelvox Cloud (Supabase Edge Function
   cloud-chat): free tier by install id, account session from
   account.html (localStorage "drelvo.session"), or a manual
   DRELVO- licence key. History/settings live ONLY in this
   browser. No fake replies: every failure shows the real
   server/network error. Research mode cites only sources it
   actually fetched (Wikipedia / DuckDuckGo); if fetching
   fails it says so and invents no citation.
   ============================================================ */
(function () {
  "use strict";

  var CLOUD_URL =
    "https://mbrureyzghbyjjdtrmph.supabase.co/functions/v1/cloud-chat";
  var WEB_VERSION = "1.0.0";
  var CONV_KEY = "drelvox.web.conversations.v1";
  var SETTINGS_KEY = "drelvox.web.settings.v1";
  var INSTALL_KEY = "drelvox.web.installId";
  var LICENCE_KEY = "drelvox.web.licence";
  var SESSION_KEY = "drelvo.session"; // written by account.js

  /* ---------- pure helpers (unit-tested in Node) ---------- */
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;",
               '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Per-block direction: a mixed Urdu/English reply must not force
  // every paragraph into the bubble's overall direction (trailing
  // punctuation and prices land on the wrong side). Urdu-dominant
  // blocks also get lang="ur" so screen readers use Urdu speech.
  function blockDir(text) {
    return isRtlText(text) ? ' dir="rtl" lang="ur"' : ' dir="ltr"';
  }

  // Safe Markdown: HTML is escaped FIRST, then a small Markdown
  // subset is applied to the escaped text. Links only http(s).
  function renderMarkdown(src) {
    // \u0001 is the code-block placeholder sentinel; strip it from
    // the source so a reply cannot forge/duplicate a code block.
    var text = String(src == null ? "" : src).replace(/\u0001/g, "");
    var blocks = [];
    text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)(?:```|$)/g,
      function (_m, _lang, code) {
        blocks.push("<pre><code>" + escapeHtml(code.replace(/\n$/, "")) +
          "</code></pre>");
        return "\u0001" + (blocks.length - 1) + "\u0001";
      });
    var lines = escapeHtml(text).split("\n");
    var html = [], list = null, para = [];
    function flushPara() {
      if (para.length) {
        html.push("<p" + blockDir(para.join(" ")) + ">" +
          inline(para.join("<br>")) + "</p>");
        para = [];
      }
    }
    function flushList() {
      if (list) { html.push("</" + list + ">"); list = null; }
    }
    function inline(t) {
      // Code spans and links are tokenised FIRST and restored last:
      // emphasis rules must never run inside code (a link written
      // in backticks stays literal) or inside a generated href
      // (underscores in a URL used to mangle the attribute).
      var tokens = [];
      function token(html) {
        tokens.push(html);
        return "\u0002" + (tokens.length - 1) + "\u0002";
      }
      t = t.replace(/\u0002/g, "");
      t = t.replace(/`([^`\n]+)`/g, function (_m, code) {
        return token("<code>" + code + "</code>");
      });
      // http(s) only, case-insensitive scheme, one level of
      // balanced parentheses allowed in the URL. Image syntax
      // renders as a plain link: external images are never loaded
      // (no tracker pixels from a reply).
      t = t.replace(/!?\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/gi,
        function (_m, label, url) {
          return token('<a href="' + url +
            '" target="_blank" rel="noopener noreferrer">' +
            label + "</a>");
        });
      t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
      t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
      // Underscore emphasis only at word boundaries, so
      // snake_case_name is never italicised mid-word.
      t = t.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,;:!?])/g,
        "$1<em>$2</em>");
      t = t.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
      return t.replace(/\u0002(\d+)\u0002/g, function (_m, i) {
        return tokens[Number(i)] || "";
      });
    }
    function tableCells(line) {
      var s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
      return s.split("|").map(function (c) { return c.trim(); });
    }
    function isTableSep(line) {
      return /^\s*\|?[\s:|-]+\|?\s*$/.test(line) &&
        line.indexOf("-") >= 0 && line.indexOf("|") >= 0;
    }
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      var block = line.match(/^\u0001(\d+)\u0001$/);
      if (block) {
        flushPara(); flushList();
        html.push(blocks[Number(block[1])] || "");
        continue;
      }
      // Pipe table: header row + separator row + body rows.
      // Cells are already HTML-escaped; wrapper scrolls sideways
      // so a wide table never breaks the bubble layout.
      if (line.indexOf("|") >= 0 && li + 1 < lines.length &&
          isTableSep(lines[li + 1])) {
        flushPara(); flushList();
        var head = tableCells(line);
        var rows = [];
        li += 2;
        while (li < lines.length && lines[li].indexOf("|") >= 0 &&
               lines[li].trim()) {
          rows.push(tableCells(lines[li])); li++;
        }
        li--;
        var tbl = '<div class="table-wrap"><table><thead><tr>' +
          head.map(function (c) {
            return "<th" + blockDir(c) + ">" + inline(c) + "</th>";
          }).join("") + "</tr></thead><tbody>" +
          rows.map(function (r) {
            return "<tr>" + head.map(function (_h, ci) {
              var c = r[ci] || "";
              return "<td" + blockDir(c) + ">" + inline(c) + "</td>";
            }).join("") + "</tr>";
          }).join("") + "</tbody></table></div>";
        html.push(tbl);
        continue;
      }
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); flushList();
        var lvl = h[1].length + 1;
        html.push("<h" + lvl + blockDir(h[2]) + ">" + inline(h[2]) +
          "</h" + lvl + ">");
        continue;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
        flushPara(); flushList(); html.push("<hr>"); continue;
      }
      var ul = line.match(/^\s*[-*]\s+(.*)$/);
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        var kind = ul ? "ul" : "ol";
        if (list !== kind) { flushList(); html.push("<" + kind + ">"); list = kind; }
        html.push("<li" + blockDir((ul || ol)[1]) + ">" +
          inline((ul || ol)[1]) + "</li>");
        continue;
      }
      var quote = line.match(/^&gt;\s?(.*)$/);
      if (quote) {
        flushPara(); flushList();
        html.push("<blockquote" + blockDir(quote[1]) + ">" +
          inline(quote[1]) + "</blockquote>");
        continue;
      }
      if (!line.trim()) { flushPara(); flushList(); continue; }
      flushList();
      para.push(line);
    }
    flushPara(); flushList();
    return html.join("\n");
  }

  function isRtlText(s) {
    var t = String(s || "");
    var rtl = (t.match(/[\u0590-\u08FF]/g) || []).length;
    var ltr = (t.match(/[A-Za-z]/g) || []).length;
    return rtl > 0 && rtl >= ltr;
  }

  function conversationTitle(messages) {
    for (var i = 0; i < (messages || []).length; i++) {
      if (messages[i].role === "user" && messages[i].content.trim()) {
        var t = messages[i].content.trim().replace(/\s+/g, " ");
        return t.length > 48 ? t.slice(0, 48) + "…" : t;
      }
    }
    return "New conversation";
  }

  function searchConversations(convs, query) {
    var q = String(query || "").trim().toLowerCase();
    if (!q) return convs.slice();
    return convs.filter(function (c) {
      if ((c.title || "").toLowerCase().indexOf(q) >= 0) return true;
      return (c.messages || []).some(function (m) {
        return (m.content || "").toLowerCase().indexOf(q) >= 0;
      });
    });
  }

  function exportMarkdown(conv) {
    var out = ["# " + (conv.title || "Drelvox conversation"), "",
      "Exported from the Drelvox web app · " +
        new Date(conv.updatedAt || Date.now()).toISOString(), ""];
    (conv.messages || []).forEach(function (m) {
      out.push("## " + (m.role === "user" ? "You" : "Drelvox"), "",
        m.content || "", "");
      if (m.sources && m.sources.length) {
        out.push("Sources:");
        m.sources.forEach(function (s, i) {
          out.push((i + 1) + ". [" + s.title + "](" + s.url + ")");
        });
        out.push("");
      }
    });
    return out.join("\n");
  }

  function languageInstruction(lang) {
    if (lang === "ur") {
      return "Reply in Pakistani Urdu written in Urdu script " +
        "(right-to-left). Use natural Pakistani vocabulary.";
    }
    if (lang === "roman") {
      return "Reply in Roman Urdu (Pakistani Urdu written in Latin " +
        "letters), natural and easy to read. Do not use Hindi " +
        "vocabulary or Devanagari.";
    }
    return "Reply in English unless the user writes in another " +
      "language, then match the user's language.";
  }

  function systemPrompt(lang) {
    return "You are Drelvox, a warm AI companion in the browser. " +
      "Be helpful, honest and concise. Never invent facts, " +
      "citations or capabilities; if you do not know, say so. " +
      languageInstruction(lang);
  }

  // Strip HTML tags/entities from a Wikipedia snippet (text only).
  function stripTags(s) {
    return String(s || "")
      .replace(/<[^>]*>/g, "")
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&").trim();
  }

  // Legacy TTS cleanup: crude Markdown strip, text otherwise as-is.
  function legacySpeechText(text) {
    return String(text || "")
      .replace(/```[\s\S]*?```/g, " code block ")
      .replace(/[#>*_`[\]()]/g, " ").replace(/\s+/g, " ").trim();
  }

  // Split plain speech text into short chunks. One very long
  // utterance can stall or stop part-way in some browsers
  // (notably Chrome), so the legacy path chunks like the Urdu
  // frontend path already does. Sentence ends are preferred;
  // a single over-long sentence is cut at a word boundary.
  function splitSpeechChunks(text, max) {
    var limit = max || 180;
    var rest = String(text || "").replace(/\s+/g, " ").trim();
    var chunks = [];
    while (rest.length > limit) {
      var cut = -1;
      var windowText = rest.slice(0, limit + 1);
      var sentence = /[.!?؟۔…]["')\]]?\s/g, m;
      while ((m = sentence.exec(windowText)) !== null) {
        cut = m.index + m[0].length;
      }
      if (cut < limit * 0.4) {
        cut = windowText.lastIndexOf(" ");
        if (cut <= 0) cut = limit;
      }
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks.filter(function (c) { return !!c; });
  }

  // Recognition follows the reply-language setting. There is no
  // Roman Urdu recognition locale, so Roman Urdu dictation uses
  // ur-PK and the transcript may come back in Urdu script — the
  // UI says so instead of promising Roman text.
  function recognitionLang(language) {
    return language === "en" ? "en-US" : "ur-PK";
  }

  // Honest wording per recognition failure. "Check microphone
  // permission" for every error was wrong: no-speech, network
  // and language failures have nothing to do with permission.
  // "aborted" is the user stopping — silent, not an error.
  function recognitionErrorMessage(code) {
    switch (code) {
      case "aborted":
        return null;
      case "not-allowed":
      case "service-not-allowed":
        return "Microphone access was blocked. Allow the " +
          "microphone for this site in your browser, then try " +
          "again — or just type.";
      case "no-speech":
        return "No speech was heard. Tap 🎙️ and speak right " +
          "away — voice input stops after a pause.";
      case "audio-capture":
        return "No microphone was found on this device. " +
          "Typing works everywhere.";
      case "network":
        return "Voice input needs the browser maker's online " +
          "speech service, and it could not be reached. " +
          "Check your connection, or type instead.";
      case "language-not-supported":
        return "This browser's speech recognition does not " +
          "support the selected language. Try English in " +
          "Settings, or type instead.";
      default:
        return "Voice input failed" +
          (code ? " (" + code + ")" : "") +
          ". You can type your message instead.";
    }
  }

  // Utterance errors caused by our own cancel() are not failures.
  function isSpeechCancelError(code) {
    return code === "canceled" || code === "cancelled" ||
      code === "interrupted";
  }

  // Decide what the browser voice should actually read.
  // Urdu-script text (or Urdu reply language) always goes through
  // the Urdu frontend (urdu-frontend.js) when it is loaded, so
  // numbers/currency/dates are spoken as Urdu words and long
  // replies are queued as short chunks. Roman Urdu is converted
  // to spoken Urdu script ONLY when the voice that will speak is
  // really an Urdu voice; with no Urdu voice installed, Roman
  // text stays Roman so a non-Urdu voice can still read it.
  // English is never sent through the frontend (it would turn
  // "$40" into Urdu words). Any frontend failure falls back to
  // the legacy cleanup, so speech never breaks.
  function speechPlan(text, language, voiceIsUrdu, frontend) {
    var raw = String(text || "");
    var urduScript = isRtlText(raw);
    var wantUrdu = urduScript || language === "ur" ||
      (language === "roman" && !!voiceIsUrdu);
    if (wantUrdu && frontend &&
        typeof frontend.splitChunks === "function") {
      try {
        var chunks = frontend.splitChunks(raw, 180)
          .filter(function (c) { return c && c.trim(); });
        if (chunks.length) {
          return { chunks: chunks, lang: "ur-PK", urdu: true };
        }
      } catch (e) { /* fall through to legacy */ }
    }
    var clean = legacySpeechText(raw);
    return {
      chunks: splitSpeechChunks(clean, 180),
      lang: language === "en" && !urduScript ? "en-US" : "ur-PK",
      urdu: false
    };
  }

  /* ---------- error / retry honesty (unit-tested) ---------- */
  // A chat turn must never spin forever: the cloud call is aborted
  // after this long and the user is told it timed out (the turn may
  // still have reached the server and counted).
  var CHAT_TIMEOUT_MS = 120000;
  var VERIFY_TIMEOUT_MS = 15000;

  // Classify a cloud HTTP error. Only transient failures are
  // retryable: re-sending after a daily-limit, licence, update or
  // bad-request refusal would just fail again (and a limit retry
  // teaches the user to hammer a cap that resets on its own).
  // Server message/error are shown only when they are strings.
  function cloudErrorInfo(status, data) {
    var d = data && typeof data === "object" ? data : {};
    var code = typeof d.error === "string" ? d.error : "";
    var message = typeof d.message === "string" && d.message.trim()
      ? d.message
      : "Drelvox Cloud answered HTTP " + status + " without a message.";
    var kind = "server", retryable = true;
    if (status === 429 || code === "limit_reached" ||
        code === "too_many_attempts" || code === "free_month_over") {
      kind = "limit"; retryable = false;
    } else if (status === 403 || code === "licence_invalid") {
      kind = "auth"; retryable = false;
      if (!/sign in|renew|licence|license/i.test(message)) {
        message += "\n\nCheck your licence key in Settings, or " +
          "sign in again — then send your message again.";
      }
    } else if (status === 426 || code === "update_required") {
      kind = "update"; retryable = false;
    } else if (status === 400 || status === 405 || status === 413 ||
        code === "bad_request" || code === "too_large") {
      kind = "request"; retryable = false;
    } else if (code === "quota_exhausted" || code === "unavailable") {
      kind = "quota"; retryable = true;
    }
    if (code && message.indexOf(code) < 0) {
      message += "\n\n(`" + code + "`)";
    }
    return { kind: kind, retryable: retryable, message: message };
  }

  // Network failure wording: offline is stated as offline (no
  // stale "cloud update may not be deployed" claim), and the user
  // is warned a retry may count as another turn if the first
  // request did reach the server. Their message stays in history.
  function networkErrorMessage(online) {
    if (online === false) {
      return "You are offline, so nothing was sent. Your message " +
        "is saved above — reconnect and tap Retry.";
    }
    return "Could not reach Drelvox Cloud from this browser. " +
      "Your message is saved above. If the request did reach " +
      "the server, that turn may still count toward your daily " +
      "limit, and Retry sends it as a new turn.";
  }

  // Saved settings are user-controlled data too: a corrupt,
  // old-format or hand-edited value must not leave a blank
  // language select, a "NaN×" voice-rate label, or a garbage
  // speech rate. Unknown keys are dropped, never carried along.
  var DEFAULT_SETTINGS = { language: "en", voiceOut: false,
    voiceRate: 1, voiceURI: "", research: false };
  function sanitizeSettings(raw) {
    var s = (raw && typeof raw === "object" && !Array.isArray(raw))
      ? raw : {};
    var rate = Number(s.voiceRate);
    if (!isFinite(rate)) rate = DEFAULT_SETTINGS.voiceRate;
    rate = Math.min(1.6, Math.max(0.6, Math.round(rate * 10) / 10));
    return {
      language: (s.language === "roman" || s.language === "ur")
        ? s.language : "en",
      voiceOut: s.voiceOut === true,
      voiceRate: rate,
      voiceURI: typeof s.voiceURI === "string" ? s.voiceURI : "",
      research: s.research === true
    };
  }

  // Stored history is user-controlled data: a corrupt or old-format
  // entry must not crash the whole app on boot. Keep only
  // well-formed conversations/messages.
  function sanitizeConversations(raw) {
    if (!Array.isArray(raw)) return [];
    var roles = { user: 1, assistant: 1, error: 1, note: 1 };
    var out = [];
    raw.forEach(function (c) {
      if (!c || typeof c !== "object" || typeof c.id !== "string") return;
      var msgs = [];
      (Array.isArray(c.messages) ? c.messages : []).forEach(function (m) {
        if (!m || typeof m !== "object" || !roles[m.role] ||
            typeof m.content !== "string") return;
        var msg = { id: typeof m.id === "string" ? m.id : "",
          role: m.role, content: m.content,
          at: typeof m.at === "number" ? m.at : 0 };
        if (Array.isArray(m.sources)) {
          msg.sources = m.sources.filter(function (s) {
            return s && typeof s.title === "string" &&
              typeof s.url === "string" && typeof s.via === "string";
          });
          if (!msg.sources.length) delete msg.sources;
        }
        if (m.role === "error" && m.retryable === false) {
          msg.retryable = false;
        }
        msgs.push(msg);
      });
      out.push({
        id: c.id,
        title: typeof c.title === "string" && c.title
          ? c.title : "New conversation",
        createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : 0,
        messages: msgs
      });
    });
    return out;
  }

  var api = {
    escapeHtml: escapeHtml, renderMarkdown: renderMarkdown,
    cloudErrorInfo: cloudErrorInfo,
    networkErrorMessage: networkErrorMessage,
    sanitizeConversations: sanitizeConversations,
    sanitizeSettings: sanitizeSettings,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    CHAT_TIMEOUT_MS: CHAT_TIMEOUT_MS,
    VERIFY_TIMEOUT_MS: VERIFY_TIMEOUT_MS,
    isRtlText: isRtlText, conversationTitle: conversationTitle,
    searchConversations: searchConversations,
    exportMarkdown: exportMarkdown,
    languageInstruction: languageInstruction,
    systemPrompt: systemPrompt, stripTags: stripTags,
    legacySpeechText: legacySpeechText, speechPlan: speechPlan,
    splitSpeechChunks: splitSpeechChunks,
    recognitionLang: recognitionLang,
    recognitionErrorMessage: recognitionErrorMessage,
    isSpeechCancelError: isSpeechCancelError,
    CLOUD_URL: CLOUD_URL, WEB_VERSION: WEB_VERSION
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof document === "undefined") return; // Node tests stop here

  /* ---------- browser state ---------- */
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function jGet(k, fb) {
    try { var v = JSON.parse(lsGet(k) || "null"); return v == null ? fb : v; }
    catch (e) { return fb; }
  }
  function uid() {
    var a = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (b) {
      return ("0" + b.toString(16)).slice(-2);
    }).join("");
  }

  var settings = sanitizeSettings(jGet(SETTINGS_KEY, {}));
  var conversations = sanitizeConversations(jGet(CONV_KEY, []));
  var activeId = null;
  var turnConvId = null;   // conversation the running turn belongs to
  var installId = lsGet(INSTALL_KEY) || "";
  if (installId.length < 16) { installId = uid(); lsSet(INSTALL_KEY, installId); }
  var aborter = null;      // AbortController while a turn runs
  var speakingId = null;   // message id being read aloud, if any
  var speakSeq = 0;        // invalidates stale utterance events
  var recognizer = null;   // active SpeechRecognition, if any
  var lastTier = null;     // tier reported by the server, if any
  // Set when the server says the signed-in account has no active
  // Cloud plan/Lifetime: signing in alone must not take away the
  // free 30/day, so turns then go as free until the session or
  // saved key changes (storage event / reload re-checks).
  var accountNoPlan = false;
  var connection = "checking"; // checking | reachable | unreachable

  var settingsSaveWarned = false;
  function saveSettings() {
    var ok = lsSet(SETTINGS_KEY, JSON.stringify(settings));
    var msg = $("settings-msg");
    if (!ok) {
      // A setting that only looks saved is a fake success: say
      // plainly that it will not survive a reload.
      if (msg) msg.textContent = "Warning: this browser refused " +
        "to save settings (storage full or blocked), so this " +
        "change will not survive a reload.";
      if (!settingsSaveWarned) {
        settingsSaveWarned = true;
        flashHint("Settings could not be saved in this browser " +
          "(storage full or blocked) — the change will not " +
          "survive a reload.");
      }
    } else if (msg && settingsSaveWarned) {
      msg.textContent = "";
      settingsSaveWarned = false;
    }
    return ok;
  }
  var saveWarned = false;
  function saveConversations() {
    if (!lsSet(CONV_KEY, JSON.stringify(conversations)) && !saveWarned) {
      saveWarned = true;
      var n = $("history-note");
      if (n) n.textContent = "Warning: this browser refused to save " +
        "history (storage full or blocked), so conversations may " +
        "not survive a reload. Export anything you need to keep.";
    }
  }
  function activeConv() {
    for (var i = 0; i < conversations.length; i++) {
      if (conversations[i].id === activeId) return conversations[i];
    }
    return null;
  }
  function session() {
    var s = jGet(SESSION_KEY, null);
    if (!s || !s.access_token) return null;
    if (s.expires_at && Date.now() / 1000 > s.expires_at) return null;
    return s;
  }
  // An expired stored session must not silently drop the user to
  // the free tier: the status line says so and asks for sign-in.
  function sessionExpired() {
    var s = jGet(SESSION_KEY, null);
    return !!(s && s.access_token && s.expires_at &&
      Date.now() / 1000 > s.expires_at);
  }
  function licencePayload() {
    var key = (lsGet(LICENCE_KEY) || "").trim();
    if (key) return { source: "drelvo-key", license_key: key };
    var s = session();
    if (s && !accountNoPlan) {
      return { source: "account", access_token: s.access_token };
    }
    return { source: "free", uid: installId };
  }
  function planLabel() {
    if (lastTier === "basic") return "Cloud Basic";
    if (lastTier === "power") return "Cloud Power";
    if (lastTier === "free") return "Free · 30 messages/day";
    if ((lsGet(LICENCE_KEY) || "").trim()) return "Licence key saved";
    var s = session();
    if (s && accountNoPlan) {
      return "Signed in" + (s.user && s.user.email ? " as " + s.user.email : "") +
        " · Free · 30 messages/day (no Cloud plan linked to this account)";
    }
    if (s) return "Signed in" + (s.user && s.user.email ? " as " + s.user.email : "");
    if (sessionExpired()) {
      return "Session expired — sign in again (free tier until then)";
    }
    return "Free · 30 messages/day";
  }
  function renderStatus() {
    var el = $("model-status");
    // No service worker / offline mode exists: say so plainly
    // instead of "checking" or a generic unreachable.
    var conn = (typeof navigator !== "undefined" &&
        navigator.onLine === false)
      ? '<span class="bad">● Offline — Drelvox Cloud needs an ' +
        'internet connection</span>'
      : connection === "reachable"
      ? '<span class="ok">● Cloud reachable</span>'
      : connection === "unreachable"
        ? '<span class="bad">● Cloud not reachable from this browser yet</span>'
        : "● Checking cloud connection…";
    el.innerHTML = "Drelvox Cloud · " + escapeHtml(planLabel()) + " · " + conn;
    var fp = $("fineprint");
    if (fp) {
      fp.textContent = (lastTier === "basic" || lastTier === "power")
        ? "Your Cloud plan limits apply (Basic 300/day, Power " +
          "1,050/day), shared across your devices. Replies come " +
          "from the real Drelvox Cloud endpoint — if it cannot " +
          "answer, you will see the real error, never a made-up reply."
        : "Free plan: 30 messages a day on Drelvox Cloud. " +
          "Replies come from the real Drelvox Cloud endpoint — " +
          "if it cannot answer, you will see the real error, " +
          "never a made-up reply.";
    }
    var s = session();
    $("account-link").textContent = s && s.user && s.user.email
      ? s.user.email : sessionExpired() ? "Sign in again" : "Sign in";
  }

  /* ---------- cloud calls ---------- */
  function cloudPost(body, signal) {
    body.app_version = WEB_VERSION;
    body.platform = "web";
    return fetch(CLOUD_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal
    }).then(function (resp) {
      return resp.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
        return { status: resp.status, data: data };
      }, function () {
        // Body unreadable but the server did answer: report the
        // HTTP status honestly instead of "could not reach".
        return { status: resp.status, data: {} };
      });
    });
  }
  // Honest connection probe: the free "verify" action meters
  // nothing and calls no model. If the browser cannot reach the
  // endpoint (network, or the CORS-enabled cloud update not yet
  // deployed), we say exactly that instead of pretending.
  function timeoutSignal(ms) {
    if (typeof AbortController === "undefined") return undefined;
    var c = new AbortController();
    setTimeout(function () { c.abort(); }, ms);
    return c.signal;
  }
  var probeSeq = 0;
  function probeConnection() {
    var seq = ++probeSeq;
    cloudPost({ action: "verify", licence: { source: "free" } },
      timeoutSignal(10000))
      .then(function (r) {
        if (seq !== probeSeq) return; // a newer probe owns the status
        connection = (r.status === 200 && r.data.ok) ? "reachable" : "unreachable";
        renderStatus();
      })
      .catch(function () {
        if (seq !== probeSeq) return;
        connection = "unreachable"; renderStatus();
      });
  }
  // Fetch with a timeout that also honours the turn's Stop button,
  // so stopping during research does not wait out the full timeout
  // and then send the chat request anyway.
  function fetchWithTimeout(url, ms, outerSignal) {
    if (typeof AbortController === "undefined") return fetch(url);
    var c = new AbortController();
    var timer = setTimeout(function () { c.abort(); }, ms);
    function onOuter() { c.abort(); }
    if (outerSignal) {
      if (outerSignal.aborted) c.abort();
      else outerSignal.addEventListener("abort", onOuter);
    }
    return fetch(url, { signal: c.signal }).then(function (r) {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener("abort", onOuter);
      return r;
    }, function (e) {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener("abort", onOuter);
      throw e;
    });
  }

  /* ---------- research (real fetches, real citations) ---------- */
  function researchSources(query, outerSignal) {
    // Only a bounded search phrase leaves the browser, not a whole
    // long message pasted into a URL.
    query = String(query || "").slice(0, 300);
    var lang = settings.language === "ur" ? "ur" : "en";
    var wikiHost = lang === "ur" ? "https://ur.wikipedia.org"
                                 : "https://en.wikipedia.org";
    var wiki = wikiHost + "/w/api.php" +
      "?action=query&list=search&format=json&origin=*&srlimit=4&srsearch=" +
      encodeURIComponent(query);
    var ddg = "https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=" +
      encodeURIComponent(query);
    var sources = [], errors = [];
    function wikiFetch() {
      return fetchWithTimeout(wiki, 10000, outerSignal).then(function (r) {
        if (!r.ok) throw new Error("Wikipedia HTTP " + r.status);
        return r.json();
      }).then(function (d) {
        ((d.query && d.query.search) || []).forEach(function (hit) {
          sources.push({
            title: hit.title,
            url: wikiHost + "/wiki/" +
              encodeURIComponent(hit.title.replace(/ /g, "_")),
            snippet: stripTags(hit.snippet),
            via: "Wikipedia"
          });
        });
      }).catch(function (e) { errors.push(String(e.message || e)); });
    }
    function ddgFetch() {
      return fetchWithTimeout(ddg, 10000, outerSignal).then(function (r) {
        if (!r.ok) throw new Error("DuckDuckGo HTTP " + r.status);
        return r.json();
      }).then(function (d) {
        if (d.AbstractText && d.AbstractURL) {
          sources.push({
            title: d.Heading || query, url: d.AbstractURL,
            snippet: stripTags(d.AbstractText),
            via: "DuckDuckGo" + (d.AbstractSource ? " / " + d.AbstractSource : "")
          });
        }
        (d.RelatedTopics || []).slice(0, 3).forEach(function (t) {
          if (t && t.FirstURL && t.Text) {
            sources.push({ title: stripTags(t.Text).slice(0, 80),
              url: t.FirstURL, snippet: stripTags(t.Text), via: "DuckDuckGo" });
          }
        });
      }).catch(function (e) { errors.push(String(e.message || e)); });
    }
    return Promise.all([wikiFetch(), ddgFetch()]).then(function () {
      // De-duplicate by URL, keep order, cap at 6.
      var seen = {}, out = [];
      sources.forEach(function (s) {
        if (!seen[s.url] && out.length < 6) { seen[s.url] = 1; out.push(s); }
      });
      return { sources: out, errors: errors };
    });
  }

  /* ---------- rendering ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function renderConvList() {
    var list = $("conv-list");
    list.innerHTML = "";
    var shown = searchConversations(
      conversations.slice().sort(function (a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }), $("search").value);
    if (!shown.length) {
      list.appendChild(el("p", "empty-list",
        conversations.length ? "No conversation matches your search."
                             : "No conversations yet."));
      return;
    }
    shown.forEach(function (conv) {
      var row = el("div", "conv" + (conv.id === activeId ? " active" : ""));
      var title = el("button", "t", conv.title || "New conversation");
      title.type = "button"; title.setAttribute("dir", "auto");
      title.title = conv.title || "";
      title.addEventListener("click", function () {
        activeId = conv.id; renderAll(); closeSidebarMobile();
      });
      var rename = el("button", "mini", "✎");
      rename.type = "button"; rename.title = "Rename"; rename.setAttribute("aria-label", "Rename conversation");
      rename.addEventListener("click", function () { startRename(row, conv); });
      var del = el("button", "mini", "🗑");
      del.type = "button"; del.title = "Delete"; del.setAttribute("aria-label", "Delete conversation");
      del.addEventListener("click", function () {
        if (aborter && conv.id === turnConvId) {
          flashHint("A reply is still coming for this conversation " +
            "— stop it first, then delete.");
          return;
        }
        if (!window.confirm("Delete this conversation from this browser?")) return;
        conversations = conversations.filter(function (c) { return c.id !== conv.id; });
        if (activeId === conv.id) {
          activeId = conversations.length ? conversations[0].id : null;
        }
        saveConversations(); renderAll();
      });
      row.appendChild(title); row.appendChild(rename); row.appendChild(del);
      list.appendChild(row);
    });
  }
  function startRename(row, conv) {
    row.innerHTML = "";
    var input = el("input", "rename");
    input.value = conv.title || "";
    input.setAttribute("aria-label", "Conversation title"); input.maxLength = 200;
    input.setAttribute("dir", "auto");
    row.appendChild(input);
    input.focus(); input.select();
    var settled = false;
    function commit() {
      if (settled) return; settled = true;
      var v = input.value.trim();
      if (v) { conv.title = v; conv.updatedAt = Date.now(); saveConversations(); }
      renderAll();
    }
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") commit();
      // Escape cancels: without the settled flag the blur that
      // follows would commit the cancelled title anyway.
      if (e.key === "Escape") { settled = true; renderAll(); }
    });
    input.addEventListener("blur", commit);
  }

  function messageNode(msg, conv) {
    var wrap = el("div", "msg " + msg.role);
    wrap.appendChild(el("div", "who",
      msg.role === "user" ? "You" : msg.role === "error" ? "Error"
        : msg.role === "note" ? "Note" : "Drelvox"));
    var bubble = el("div", "bubble");
    if (isRtlText(msg.content)) {
      bubble.setAttribute("dir", "rtl");
      bubble.setAttribute("lang", "ur");
    }
    bubble.innerHTML = renderMarkdown(msg.content);
    // Copy button on every code block (copies the raw code text).
    bubble.querySelectorAll("pre").forEach(function (pre) {
      var btn = el("button", "code-copy", "Copy");
      btn.type = "button";
      btn.addEventListener("click", function () {
        copyText(pre.querySelector("code").textContent);
      });
      pre.appendChild(btn);
    });
    if (msg.sources && msg.sources.length) {
      var src = el("div", "sources");
      src.appendChild(el("strong", null, "Sources actually fetched:"));
      var ol = el("ol");
      msg.sources.forEach(function (s) {
        var li = el("li");
        // Source URLs come from an API / stored history: only
        // http(s) becomes a link, anything else (javascript:,
        // data:) renders as plain text.
        if (/^https?:\/\//i.test(String(s.url || ""))) {
          var a = el("a", null, s.title);
          a.href = s.url; a.target = "_blank";
          a.rel = "noopener noreferrer";
          li.appendChild(a);
        } else {
          li.appendChild(el("span", null, s.title));
        }
        li.appendChild(document.createTextNode(" — " + s.via));
        ol.appendChild(li);
      });
      src.appendChild(ol);
      bubble.appendChild(src);
    }
    wrap.appendChild(bubble);
    var actions = el("div", "msg-actions");
    function action(label, fn) {
      var b = el("button", null, label); b.type = "button";
      b.addEventListener("click", fn); actions.appendChild(b); return b;
    }
    if (msg.role === "assistant" || msg.role === "user") {
      action("Copy", function () { copyText(msg.content); });
    }
    var isLast = conv && conv.messages[conv.messages.length - 1] === msg;
    if (msg.role === "assistant") {
      var lb = action(speakingId === msg.id && msg.id
        ? "⏹ Stop" : "🔊 Listen",
        function () { speak(msg.content, msg.id); });
      lb.setAttribute("data-listen", msg.id || "");
      lb.setAttribute("aria-pressed",
        speakingId === msg.id && msg.id ? "true" : "false");
      if (isLast && !aborter) {
        action("↻ Regenerate", function () { regenerate(); });
      }
    }
    // Retry only on the LAST message: retrying an older error used
    // to drop whatever reply came after it. Limit/licence/update
    // refusals are not retryable — re-sending fails the same way.
    if (msg.role === "error" && isLast && !aborter &&
        msg.retryable !== false) {
      action("↻ Retry", function () { retryLast(); });
    }
    // A conversation ending on the user's message means the turn
    // was interrupted (reload/close) before any reply or error was
    // saved. Offer Retry instead of forcing a duplicate retype.
    if (msg.role === "user" && isLast && !aborter) {
      var rb = action("↻ Retry", function () { retryLast(); });
      rb.title = "Send this message again. If the first attempt " +
        "reached Drelvox Cloud, it may already have counted " +
        "toward your daily limit.";
    }
    if (actions.children.length) wrap.appendChild(actions);
    return wrap;
  }

  function renderMessages() {
    var box = $("messages");
    box.innerHTML = "";
    var conv = activeConv();
    $("conv-title").textContent = conv ? (conv.title || "Drelvox") : "Drelvox";
    if (!conv || !conv.messages.length) {
      var w = el("div", "welcome");
      var h = el("h2");
      h.innerHTML = 'Assalam-o-Alaikum. <span class="grad">Main Drelvox hoon.</span>';
      w.appendChild(h);
      w.appendChild(el("p", null,
        "Ask me anything — English, Roman Urdu ya Urdu. Turn on " +
        "Research mode and I will fetch real sources and cite them. " +
        "Your history stays in this browser."));
      var sug = el("div", "suggest");
      ["Mujhe ek achi si subah ki dua sunao",
       "Explain photosynthesis simply",
       "Research: who wrote the Pakistan national anthem?"]
        .forEach(function (text) {
          var b = el("button", "chip", text); b.type = "button";
          b.addEventListener("click", function () {
            $("input").value = text; autoGrow(); $("input").focus();
          });
          sug.appendChild(b);
        });
      w.appendChild(sug);
      box.appendChild(w);
      return;
    }
    conv.messages.forEach(function (m) { box.appendChild(messageNode(m, conv)); });
    // Switching conversations mid-turn must not lose the typing
    // indicator (or show it in the wrong conversation).
    if (aborter && conv.id === turnConvId) showTyping();
    box.scrollTop = box.scrollHeight;
  }
  function renderAll() { renderConvList(); renderMessages(); renderStatus(); }

  function copyText(text) {
    function done(ok) {
      flashHint(ok ? "Copied." : "Copy failed in this browser — select the text and copy it manually.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { done(true); },
        function () { done(fallbackCopy(text)); });
    } else { done(fallbackCopy(text)); }
  }
  function fallbackCopy(text) {
    var ta = el("textarea"); ta.value = text;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  var hintTimer = null;
  function listeningHint() {
    return "🎙️ Listening… speak now; it stops after a pause, " +
      "or tap 🎙️ to stop." +
      (settings.language === "roman"
        ? " Urdu dictation may appear in Urdu script." : "");
  }
  function flashHint(text) {
    $("voice-hint").textContent = text;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      // While dictating, the listening state must stay visible —
      // reverting to the idle hint would hide that the mic is on.
      if (recognizer) $("voice-hint").textContent = listeningHint();
      else renderVoiceHint();
    }, 2500);
  }

  /* ---------- conversation flow ---------- */
  function newConversation() {
    var conv = { id: uid(), title: "New conversation",
      createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    conversations.unshift(conv);
    activeId = conv.id;
    saveConversations(); renderAll();
    $("input").focus();
    return conv;
  }
  function ensureConv() { return activeConv() || newConversation(); }
  function pushMessage(conv, role, content, sources, extra) {
    // Another tab may have replaced the conversations array while
    // a turn ran: write into the live object with this id. If it
    // was deleted there, respect the deletion — do not resurrect.
    if (conversations.indexOf(conv) < 0) {
      var live = null;
      conversations.forEach(function (c) { if (c.id === conv.id) live = c; });
      if (!live) return null;
      conv = live;
    }
    var msg = { id: uid(), role: role, content: content, at: Date.now() };
    if (sources && sources.length) msg.sources = sources;
    if (extra && extra.retryable === false) msg.retryable = false;
    conv.messages.push(msg);
    conv.updatedAt = Date.now();
    if (role === "user" && conv.title === "New conversation") {
      conv.title = conversationTitle(conv.messages);
    }
    saveConversations();
    return msg;
  }
  function syncSend() {
    $("send-btn").disabled = !!aborter || !$("input").value.trim();
  }
  function setBusy(busy) {
    syncSend();
    $("stop-btn").hidden = !busy;
    renderMessages();
  }
  function showTyping() {
    var box = $("messages");
    var wrap = el("div", "msg assistant");
    wrap.id = "typing";
    wrap.appendChild(el("div", "who", "Drelvox"));
    var bubble = el("div", "bubble typing");
    bubble.innerHTML = "<i></i><i></i><i></i>";
    bubble.setAttribute("aria-label", "Drelvox is thinking");
    wrap.appendChild(bubble);
    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
  }
  function hideTyping() {
    var t = $("typing"); if (t) t.remove();
  }

  function buildCloudMessages(conv, research) {
    var msgs = [{ role: "system", content: systemPrompt(settings.language) }];
    var history = conv.messages.filter(function (m) {
      return m.role === "user" || m.role === "assistant";
    }).slice(-20);
    history.forEach(function (m) {
      msgs.push({ role: m.role, content: m.content });
    });
    if (research) {
      var last = msgs[msgs.length - 1];
      if (research.sources.length) {
        var ctx = research.sources.map(function (s, i) {
          return "[" + (i + 1) + "] " + s.title + " (" + s.via + ") " +
            s.url + "\n" + s.snippet;
        }).join("\n\n");
        last.content += "\n\n[Research sources fetched just now. " +
          "Answer using them where relevant and cite as [1], [2]… " +
          "exactly matching this list. Do not invent any other " +
          "citation or URL.]\n" + ctx;
      } else {
        last.content += "\n\n[Research mode was on but no sources " +
          "could be fetched. Do not invent citations or URLs; " +
          "answer from general knowledge and say sources were " +
          "unavailable.]";
      }
    }
    return msgs;
  }

  // Resolves true only when a real reply was saved, so callers
  // (regenerate) can restore the previous reply on any failure
  // instead of silently losing a good answer.
  function runTurn(conv) {
    if (aborter) return Promise.resolve(false);
    aborter = new AbortController();
    turnConvId = conv.id;
    var timedOut = false;
    var sentToCloud = false;
    var timer = setTimeout(function () {
      timedOut = true;
      if (aborter) aborter.abort();
    }, CHAT_TIMEOUT_MS);
    setBusy(true);
    var lastUser = "";
    for (var i = conv.messages.length - 1; i >= 0; i--) {
      if (conv.messages[i].role === "user") {
        lastUser = conv.messages[i].content; break;
      }
    }
    var researchPromise = settings.research
      ? researchSources(lastUser, aborter.signal)
      : Promise.resolve(null);
    return researchPromise.then(function (research) {
      if (aborter.signal.aborted) {
        // Stopped (or timed out) during research: nothing was
        // sent to Drelvox Cloud, so no turn was used. Say that,
        // not the generic "may still count".
        var e = new Error("aborted-before-send");
        e.name = "AbortError"; e.beforeSend = true;
        throw e;
      }
      if (research && !research.sources.length) {
        pushMessage(conv, "note",
          "Research mode: no sources could be fetched" +
          (research.errors.length
            ? " (" + research.errors.join("; ") + ")" : "") +
          ". The answer below has no citations \u2014 none were invented.");
        renderMessages();
      }
      sentToCloud = true;
      var payload = licencePayload();
      var cloudMessages = buildCloudMessages(conv, research);
      return cloudPost({
        licence: payload,
        messages: cloudMessages
      }, aborter.signal).then(function (r) {
        // Signed in but no plan linked: the proof refusal happens
        // before metering, so retry this same turn once as free
        // instead of blocking a user who still has free messages.
        var rd = r.data && typeof r.data === "object" ? r.data : {};
        if (r.status === 403 && payload.source === "account" &&
            typeof rd.message === "string" &&
            /no active Cloud plan/i.test(rd.message)) {
          accountNoPlan = true;
          pushMessage(conv, "note",
            "Your account has no Cloud plan linked yet, so this " +
            "and following messages use the free plan " +
            "(30/day). Signing in alone does not unlock Premium.");
          renderMessages();
          return cloudPost({
            licence: { source: "free", uid: installId },
            messages: cloudMessages
          }, aborter.signal);
        }
        return r;
      }).then(function (r) {
        hideTyping();
        // Any HTTP answer proves the cloud is reachable, even a
        // refusal \u2014 the status line must not keep saying
        // "not reachable" after a limit/licence error.
        connection = "reachable";
        var d = r.data && typeof r.data === "object" ? r.data : {};
        if (r.status === 200 && d.ok &&
            typeof d.reply === "string" && String(d.reply).trim()) {
          if (typeof d.tier === "string") lastTier = d.tier;
          var savedReply = pushMessage(conv, "assistant", d.reply,
            research ? research.sources : null);
          if (settings.voiceOut) {
            speak(d.reply, savedReply && savedReply.id);
          }
          return true;
        }
        // Real server error, shown as-is (free limit, licence,
        // quota, update gate\u2026). Never a fake reply.
        var info = cloudErrorInfo(r.status, d);
        pushMessage(conv, "error", info.message, null,
          { retryable: info.retryable });
        return false;
      });
    }).catch(function (err) {
      hideTyping();
      if (err && err.name === "AbortError") {
        if (timedOut) {
          pushMessage(conv, "error",
            "Drelvox Cloud did not answer within " +
            Math.round(CHAT_TIMEOUT_MS / 1000) + " seconds, so " +
            "this was stopped. Your message is saved above. If " +
            "the request reached the server, that turn may still " +
            "count toward your daily limit; Retry sends it as a " +
            "new turn.");
        } else if (err.beforeSend || !sentToCloud) {
          pushMessage(conv, "note",
            "Stopped before anything was sent \u2014 no turn was used.");
        } else {
          pushMessage(conv, "note",
            "Stopped. If the request had already reached Drelvox " +
            "Cloud, that turn may still count toward your daily limit.");
        }
      } else {
        connection = "unreachable";
        pushMessage(conv, "error", networkErrorMessage(
          typeof navigator === "undefined" ? true : navigator.onLine));
      }
      return false;
    }).then(function (ok) {
      clearTimeout(timer);
      aborter = null;
      turnConvId = null;
      setBusy(false);
      renderAll();
      return ok;
    });
  }
  function sendCurrent() {
    var input = $("input");
    var text = input.value.trim();
    if (!text || aborter) return;
    // A recognizer still running would write its transcript back
    // into the cleared composer, resurrecting the sent message.
    abortRecognition();
    var conv = ensureConv();
    pushMessage(conv, "user", text);
    input.value = ""; autoGrow();
    renderAll();
    runTurn(conv);
  }
  function regenerate() {
    var conv = activeConv();
    if (!conv || aborter) return;
    // Stash trailing assistant/error/note messages and re-ask.
    // If the new turn fails, the previous reply is restored
    // (before the new error) instead of being lost.
    var stash = [];
    while (conv.messages.length &&
           conv.messages[conv.messages.length - 1].role !== "user") {
      stash.unshift(conv.messages.pop());
    }
    if (!conv.messages.length) {
      conv.messages = stash; return;
    }
    saveConversations(); renderAll();
    runTurn(conv).then(function (ok) {
      if (ok) return;
      var old = null;
      stash.forEach(function (m) {
        if (m.role === "assistant") old = m;
      });
      if (!old) return;
      var live = activeConv() && activeConv().id === conv.id
        ? activeConv() : conv;
      if (conversations.indexOf(live) < 0) return;
      var at = live.messages.length;
      if (at && live.messages[at - 1].role === "error") at--;
      live.messages.splice(at, 0, old);
      saveConversations(); renderAll();
    });
  }
  function retryLast() { regenerate(); }

  /* ---------- voice out (browser TTS, honest labels) ---------- */
  function browserVoices() {
    return ("speechSynthesis" in window)
      ? speechSynthesis.getVoices() : [];
  }
  function urduVoice() {
    var vs = browserVoices();
    for (var i = 0; i < vs.length; i++) {
      if (/^ur([-_]|$)/i.test(vs[i].lang || "")) return vs[i];
    }
    return null;
  }
  function renderVoiceSettings() {
    var select = $("set-voice");
    var vs = browserVoices();
    select.innerHTML = "";
    var auto = el("option", null, "Automatic (browser default)");
    auto.value = ""; select.appendChild(auto);
    vs.forEach(function (v) {
      var o = el("option", null, v.name + " — " + v.lang);
      o.value = v.voiceURI;
      select.appendChild(o);
    });
    // A saved voice that is no longer installed must not leave
    // the select blank while the setting still claims it: fall
    // back to Automatic, honestly. Only once voices have
    // actually loaded — an empty list may just be early.
    if (settings.voiceURI && vs.length &&
        !vs.some(function (v) { return v.voiceURI === settings.voiceURI; })) {
      settings.voiceURI = "";
      saveSettings();
    }
    select.value = settings.voiceURI || "";
    var note = $("voice-note");
    if (!("speechSynthesis" in window)) {
      note.textContent = "This browser has no speech synthesis, " +
        "so replies cannot be read aloud here.";
      // Dead controls would promise a feature this browser
      // cannot do — disable them, the note says why.
      $("set-voice-out").disabled = true;
      $("set-voice-rate").disabled = true;
      select.disabled = true;
      return;
    }
    var ur = urduVoice();
    note.textContent = ur
      ? "An Urdu voice is installed in this browser: " + ur.name +
        " (" + ur.lang + "). Roman Urdu, numbers and prices are " +
        "converted to spoken Urdu form before this voice reads " +
        "them. It is still your browser's voice, not a Drelvox " +
        "Pakistani Urdu voice."
      : "No Urdu (ur-PK) voice is installed in this browser, so " +
        "Urdu/Roman Urdu will be read by a non-Urdu browser voice " +
        "and may sound wrong. This is your browser's voice, not " +
        "a Drelvox Pakistani Urdu voice.";
  }
  function syncListenButtons() {
    document.querySelectorAll("[data-listen]").forEach(function (b) {
      var on = !!speakingId &&
        b.getAttribute("data-listen") === speakingId;
      b.textContent = on ? "⏹ Stop" : "🔊 Listen";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function stopSpeech() {
    speakSeq++;
    speakingId = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    syncListenButtons();
  }
  function speak(text, id) {
    if (!("speechSynthesis" in window)) {
      flashHint("Speech is not available in this browser.");
      return;
    }
    // Listen on the message already being read is its Stop —
    // before this, a long reply could not be stopped from the
    // message at all (the composer Stop only shows mid-turn).
    if (id && speakingId === id) { stopSpeech(); return; }
    // The mic must not transcribe the reply being read aloud.
    abortRecognition();
    stopSpeech();
    var seq = speakSeq;
    var vs = browserVoices(), explicit = null;
    vs.forEach(function (v) {
      if (v.voiceURI === settings.voiceURI) explicit = v;
    });
    var autoUrdu = urduVoice();
    // The voice that will actually speak decides whether Roman
    // Urdu may be converted to Urdu script (see speechPlan).
    var voiceIsUrdu = explicit
      ? /^ur([-_]|$)/i.test(explicit.lang || "")
      : !!autoUrdu;
    var frontend = (typeof UrduFrontend !== "undefined")
      ? UrduFrontend : null;
    var plan = speechPlan(text, settings.language, voiceIsUrdu,
      frontend);
    if (!plan.chunks.length) {
      flashHint("There is nothing to read aloud in this reply.");
      return;
    }
    var chosen = explicit;
    if (!chosen && (plan.urdu || settings.language !== "en")) {
      chosen = autoUrdu;
    }
    speakingId = id || "auto";
    syncListenButtons();
    plan.chunks.forEach(function (chunk, i) {
      var u = new SpeechSynthesisUtterance(chunk);
      u.rate = settings.voiceRate || 1;
      if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
      else u.lang = plan.lang;
      var last = i === plan.chunks.length - 1;
      u.onend = function () {
        if (last && seq === speakSeq) {
          speakingId = null; syncListenButtons();
        }
      };
      u.onerror = function (e) {
        if (seq !== speakSeq || isSpeechCancelError(e.error)) return;
        speakingId = null; syncListenButtons();
        speechSynthesis.cancel(); // drop the rest of the queue
        flashHint("Reading aloud failed in this browser" +
          (e.error ? " (" + e.error + ")" : "") +
          ". The reply text above is complete.");
      };
      speechSynthesis.speak(u);
    });
  }

  /* ---------- voice in (Web Speech API where available) ---------- */
  var Recognition = window.SpeechRecognition ||
    window.webkitSpeechRecognition || null;
  function renderVoiceHint() {
    if (recognizer) {
      $("voice-hint").textContent = listeningHint();
      return;
    }
    $("voice-hint").textContent = Recognition
      ? "🎙️ Voice input uses your browser's speech recognition, which may send your voice to the browser maker's service. It listens in the reply language from Settings and stops after a pause."
      : "🎙️ Voice input is not available in this browser " +
        "(try Chrome/Edge). Typing works everywhere.";
    $("mic-btn").disabled = !Recognition;
    $("mic-btn").title = Recognition ? "Voice input"
      : "Voice input unavailable in this browser";
    $("mic-btn").setAttribute("aria-pressed", "false");
    $("mic-btn").setAttribute("aria-label", "Voice input");
  }
  function finishRecognition(rec) {
    // Identity guard: a stale recognizer's late onend/onerror
    // must not clear a newer session's state.
    if (recognizer !== rec) return;
    recognizer = null;
    $("mic-btn").classList.remove("listening");
    renderVoiceHint();
  }
  // Discard dictation without a late final transcript: used on
  // send (composer already cleared) and before reading aloud.
  function abortRecognition() {
    if (!recognizer) return;
    var rec = recognizer;
    recognizer = null;
    rec.onresult = rec.onerror = rec.onend = null;
    try { rec.abort(); } catch (e) { /* already ended */ }
    $("mic-btn").classList.remove("listening");
    renderVoiceHint();
  }
  function toggleMic() {
    if (!Recognition) { renderVoiceHint(); return; }
    // User stop keeps the final transcript (stop, not abort).
    if (recognizer) { recognizer.stop(); return; }
    // Reading aloud and dictating at once makes the mic
    // transcribe Drelvox's own voice.
    stopSpeech();
    var rec = new Recognition();
    recognizer = rec;
    rec.lang = recognitionLang(settings.language);
    rec.interimResults = true;
    rec.continuous = false; // one phrase; hint says it pauses out
    var base = $("input").value;
    rec.onresult = function (e) {
      if (recognizer !== rec) return;
      var text = "";
      for (var i = 0; i < e.results.length; i++) {
        var alt = e.results[i] && e.results[i][0];
        if (alt && alt.transcript) text += alt.transcript;
      }
      $("input").value = (base ? base + " " : "") + text;
      autoGrow();
    };
    rec.onerror = function (e) {
      var message = recognitionErrorMessage(e.error);
      finishRecognition(rec);
      if (message) flashHint(message);
    };
    rec.onend = function () { finishRecognition(rec); };
    try {
      rec.start();
      $("mic-btn").classList.add("listening");
      $("mic-btn").setAttribute("aria-pressed", "true");
      $("mic-btn").setAttribute("aria-label",
        "Stop voice input");
      $("voice-hint").textContent = listeningHint();
    } catch (e) {
      finishRecognition(rec);
      flashHint("Voice input could not start in this browser.");
    }
  }

  /* ---------- wiring ---------- */
  function autoGrow() {
    var input = $("input");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
    input.setAttribute("dir", "auto");
    if (isRtlText(input.value)) input.setAttribute("lang", "ur");
    else input.removeAttribute("lang");
    syncSend();
  }
  function closeSidebarMobile() {
    $("sidebar").classList.remove("open");
    $("scrim").hidden = true;
  }
  function applySettingsToUI() {
    $("set-language").value = settings.language;
    $("set-voice-out").checked = !!settings.voiceOut;
    $("set-voice-rate").value = settings.voiceRate;
    $("voice-rate-label").textContent =
      Number(settings.voiceRate).toFixed(1) + "×";
    $("research-toggle").checked = !!settings.research;
    autoGrow();
  }

  $("new-chat").addEventListener("click", function () {
    newConversation(); closeSidebarMobile();
  });
  $("search").addEventListener("input", renderConvList);
  $("search").addEventListener("keydown", function (e) {
    if (e.key === "Escape" && e.target.value) {
      e.target.value = ""; renderConvList();
    }
  });
  $("composer").addEventListener("submit", function (e) {
    e.preventDefault(); sendCurrent();
  });
  $("input").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault(); sendCurrent();
    }
  });
  $("input").addEventListener("input", autoGrow);
  $("stop-btn").addEventListener("click", function () {
    if (aborter) aborter.abort();
    stopSpeech();
  });
  $("mic-btn").addEventListener("click", toggleMic);
  $("research-toggle").addEventListener("change", function (e) {
    settings.research = e.target.checked; saveSettings();
    flashHint(settings.research
      ? "Research on: real Wikipedia/DuckDuckGo sources will be cited."
      : "Research off.");
  });
  $("export-btn").addEventListener("click", function () {
    var conv = activeConv();
    if (!conv || !conv.messages.length) { flashHint("Nothing to export yet."); return; }
    var blob = new Blob([exportMarkdown(conv)],
      { type: "text/markdown;charset=utf-8" });
    var a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = (conv.title || "drelvox").replace(/[^\w\- ]+/g, "")
      .trim().replace(/\s+/g, "-").toLowerCase() + ".md";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  });
  $("copy-all-btn").addEventListener("click", function () {
    var conv = activeConv();
    if (!conv || !conv.messages.length) { flashHint("Nothing to copy yet."); return; }
    copyText(exportMarkdown(conv));
  });
  $("open-sidebar").addEventListener("click", function () {
    $("sidebar").classList.add("open"); $("scrim").hidden = false;
  });
  $("close-sidebar").addEventListener("click", closeSidebarMobile);
  $("scrim").addEventListener("click", closeSidebarMobile);

  $("open-settings").addEventListener("click", function () {
    $("settings-modal").hidden = false;
    $("set-licence").value = lsGet(LICENCE_KEY) || "";
    renderVoiceSettings();
  });
  $("close-settings").addEventListener("click", function () {
    $("settings-modal").hidden = true;
  });
  $("settings-modal").addEventListener("click", function (e) {
    if (e.target === $("settings-modal")) $("settings-modal").hidden = true;
  });
  $("set-language").addEventListener("change", function (e) {
    settings.language = e.target.value; saveSettings();
    // Speech already running is in the old language/voice and
    // dictation was started with the old recognition language —
    // neither may carry on under the new setting.
    stopSpeech(); abortRecognition();
    applySettingsToUI(); renderMessages(); renderVoiceHint();
  });
  $("set-voice-out").addEventListener("change", function (e) {
    settings.voiceOut = e.target.checked; saveSettings();
    if (!settings.voiceOut) stopSpeech();
  });
  $("set-voice-rate").addEventListener("input", function (e) {
    settings.voiceRate = Number(e.target.value) || 1; saveSettings();
    $("voice-rate-label").textContent = settings.voiceRate.toFixed(1) + "×";
  });
  $("set-voice").addEventListener("change", function (e) {
    settings.voiceURI = e.target.value; saveSettings();
    // The old voice must not keep reading after the user picks
    // a different one; the next Listen uses the new voice.
    stopSpeech();
  });
  $("reset-settings").addEventListener("click", function () {
    settings = sanitizeSettings(DEFAULT_SETTINGS);
    stopSpeech(); abortRecognition();
    var ok = saveSettings();
    applySettingsToUI(); renderVoiceSettings();
    renderMessages(); renderVoiceHint();
    $("settings-msg").textContent = ok
      ? "Settings reset to defaults. Conversations, your " +
        "saved licence key and sign-in were not touched."
      : "Settings reset for this session, but this browser " +
        "refused to save them, so they will not survive a reload.";
  });
  var licenceBusy = false;
  $("verify-licence").addEventListener("click", function () {
    if (licenceBusy) return;
    var key = $("set-licence").value.trim().toUpperCase();
    var msg = $("licence-msg");
    if (!key) { msg.textContent = "Paste a licence key first."; return; }
    if (!/^(DRELVO|ZUNAI)-/.test(key)) {
      msg.textContent = "That looks like a Freemius key. Activate " +
        "it in the Mac/Android app, or sign in with the account " +
        "that holds your Cloud plan. Manual DRELVO- keys work here.";
      return;
    }
    licenceBusy = true;
    $("verify-licence").disabled = true;
    $("clear-licence").disabled = true;
    msg.textContent = "Verifying with Drelvox Cloud…";
    cloudPost({ action: "verify",
      licence: { source: "drelvo-key", license_key: key } },
      timeoutSignal(VERIFY_TIMEOUT_MS))
      .then(function (r) {
        connection = "reachable";
        var d = r.data && typeof r.data === "object" ? r.data : {};
        if (r.status === 200 && d.ok) {
          if (typeof d.tier === "string") lastTier = d.tier;
          msg.textContent = lsSet(LICENCE_KEY, key)
            ? "Licence verified and saved in this browser" +
              (d.tier ? " (" + d.tier + ")" : "") + "."
            : "Licence verified, but this browser refused to save " +
              "it (storage blocked), so it will not survive a reload.";
        } else {
          msg.textContent = cloudErrorInfo(r.status, d).message;
        }
        renderStatus();
      })
      .catch(function (err) {
        msg.textContent = err && err.name === "AbortError"
          ? "Verification timed out — the key was not saved. " +
            "Check your connection and try again."
          : "Could not reach Drelvox Cloud to verify " +
            "— the key was not saved.";
      })
      .then(function () {
        // Re-enabled only when the request settles, so Remove
        // cannot race a verify that would re-save the key after.
        licenceBusy = false;
        $("verify-licence").disabled = false;
        $("clear-licence").disabled = false;
      });
  });
  $("clear-licence").addEventListener("click", function () {
    if (licenceBusy) return;
    var removed = true;
    try { localStorage.removeItem(LICENCE_KEY); } catch (e) { removed = false; }
    $("set-licence").value = "";
    $("licence-msg").textContent = removed
      ? "Saved key removed from this browser."
      : "This browser refused to remove the saved key.";
    lastTier = null; renderStatus();
  });

  $("delete-all-convs").addEventListener("click", function () {
    if (aborter) {
      $("data-msg").textContent = "A reply is still coming — " +
        "stop it first, then delete.";
      return;
    }
    if (!conversations.length) {
      $("data-msg").textContent = "There are no conversations to delete.";
      return;
    }
    if (!window.confirm("Delete ALL conversations from this browser? " +
        "This cannot be undone.")) return;
    conversations = []; activeId = null;
    try { localStorage.removeItem(CONV_KEY); } catch (e) {}
    saveConversations(); renderAll();
    $("data-msg").textContent = "All conversations deleted from this browser.";
  });

  // Another tab deleting/editing must win here too: without this,
  // a stale tab re-saves deleted conversations on its next message.
  window.addEventListener("storage", function (e) {
    if (e.key === CONV_KEY) {
      conversations = sanitizeConversations(jGet(CONV_KEY, []));
      if (activeId && !activeConv()) {
        activeId = conversations.length ? conversations[0].id : null;
      }
      renderAll();
    } else if (e.key === SETTINGS_KEY) {
      var prev = settings;
      settings = sanitizeSettings(jGet(SETTINGS_KEY, {}));
      // A change in another tab applies here in full, not just
      // to the controls: old-language speech/dictation stops,
      // bubbles re-render in the new direction, and the voice
      // select shows the voice that will actually speak.
      if (settings.language !== prev.language) {
        stopSpeech(); abortRecognition(); renderMessages();
      } else if (settings.voiceURI !== prev.voiceURI ||
          (prev.voiceOut && !settings.voiceOut)) {
        stopSpeech();
      }
      applySettingsToUI(); renderVoiceSettings(); renderVoiceHint();
    } else if (e.key === SESSION_KEY || e.key === LICENCE_KEY) {
      // Sign-out / key change in another tab: the old tier label
      // must not keep claiming a plan that is no longer sent.
      lastTier = null; accountNoPlan = false;
      renderStatus();
    }
  });

  // Closing/reloading mid-turn loses the reply (the turn may
  // still count): warn instead of silently dropping it. The
  // saved user message gets a Retry button after reload.
  window.addEventListener("beforeunload", function (e) {
    if (aborter) { e.preventDefault(); e.returnValue = ""; }
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault(); newConversation();
    }
    if (e.key === "Escape") {
      $("settings-modal").hidden = true;
      closeSidebarMobile();
    }
  });
  if ("speechSynthesis" in window) {
    speechSynthesis.onvoiceschanged = renderVoiceSettings;
  }

  /* ---------- boot ---------- */
  if (conversations.length) {
    activeId = conversations.slice().sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    })[0].id;
  }
  applySettingsToUI();
  renderVoiceHint();
  renderVoiceSettings();
  renderAll();
  window.addEventListener("offline", renderStatus);
  window.addEventListener("online", function () {
    connection = "checking"; renderStatus(); probeConnection();
  });
  probeConnection();
})();
