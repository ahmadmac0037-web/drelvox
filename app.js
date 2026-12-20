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

  // Safe Markdown: HTML is escaped FIRST, then a small Markdown
  // subset is applied to the escaped text. Links only http(s).
  function renderMarkdown(src) {
    var text = String(src == null ? "" : src);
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
        html.push("<p>" + inline(para.join("<br>")) + "</p>");
        para = [];
      }
    }
    function flushList() {
      if (list) { html.push("</" + list + ">"); list = null; }
    }
    function inline(t) {
      t = t.replace(/`([^`\n]+)`/g, "<code>$1</code>");
      t = t.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
      t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
      t = t.replace(/(^|[^_])_([^_\n]+)_/g, "$1<em>$2</em>");
      return t;
    }
    lines.forEach(function (line) {
      var block = line.match(/^\u0001(\d+)\u0001$/);
      if (block) {
        flushPara(); flushList();
        html.push(blocks[Number(block[1])]);
        return;
      }
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); flushList();
        var lvl = h[1].length + 1;
        html.push("<h" + lvl + ">" + inline(h[2]) + "</h" + lvl + ">");
        return;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
        flushPara(); flushList(); html.push("<hr>"); return;
      }
      var ul = line.match(/^\s*[-*]\s+(.*)$/);
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        var kind = ul ? "ul" : "ol";
        if (list !== kind) { flushList(); html.push("<" + kind + ">"); list = kind; }
        html.push("<li>" + inline((ul || ol)[1]) + "</li>");
        return;
      }
      var quote = line.match(/^&gt;\s?(.*)$/);
      if (quote) {
        flushPara(); flushList();
        html.push("<blockquote>" + inline(quote[1]) + "</blockquote>");
        return;
      }
      if (!line.trim()) { flushPara(); flushList(); return; }
      flushList();
      para.push(line);
    });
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

  var api = {
    escapeHtml: escapeHtml, renderMarkdown: renderMarkdown,
    isRtlText: isRtlText, conversationTitle: conversationTitle,
    searchConversations: searchConversations,
    exportMarkdown: exportMarkdown,
    languageInstruction: languageInstruction,
    systemPrompt: systemPrompt, stripTags: stripTags,
    CLOUD_URL: CLOUD_URL, WEB_VERSION: WEB_VERSION
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof document === "undefined") return; // Node tests stop here

  /* ---------- browser state ---------- */
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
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

  var settings = Object.assign(
    { language: "en", voiceOut: false, voiceRate: 1, voiceURI: "",
      research: false },
    jGet(SETTINGS_KEY, {}));
  var conversations = jGet(CONV_KEY, []);
  if (!Array.isArray(conversations)) conversations = [];
  var activeId = null;
  var installId = lsGet(INSTALL_KEY) || "";
  if (installId.length < 16) { installId = uid(); lsSet(INSTALL_KEY, installId); }
  var aborter = null;      // AbortController while a turn runs
  var lastTier = null;     // tier reported by the server, if any
  var connection = "checking"; // checking | reachable | unreachable

  function saveSettings() { lsSet(SETTINGS_KEY, JSON.stringify(settings)); }
  function saveConversations() { lsSet(CONV_KEY, JSON.stringify(conversations)); }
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
  function licencePayload() {
    var key = (lsGet(LICENCE_KEY) || "").trim();
    if (key) return { source: "drelvo-key", license_key: key };
    var s = session();
    if (s) return { source: "account", access_token: s.access_token };
    return { source: "free", uid: installId };
  }
  function planLabel() {
    if (lastTier === "basic") return "Cloud Basic";
    if (lastTier === "power") return "Cloud Power";
    if (lastTier === "free") return "Free · 30 messages/day";
    if ((lsGet(LICENCE_KEY) || "").trim()) return "Licence key saved";
    var s = session();
    if (s) return "Signed in" + (s.user && s.user.email ? " as " + s.user.email : "");
    return "Free · 30 messages/day";
  }
  function renderStatus() {
    var el = $("model-status");
    var conn = connection === "reachable"
      ? '<span class="ok">● Cloud reachable</span>'
      : connection === "unreachable"
        ? '<span class="bad">● Cloud not reachable from this browser yet</span>'
        : "● Checking cloud connection…";
    el.innerHTML = "Drelvox Cloud · " + escapeHtml(planLabel()) + " · " + conn;
    var s = session();
    $("account-link").textContent = s && s.user && s.user.email
      ? s.user.email : "Sign in";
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
      });
    });
  }
  // Honest connection probe: the free "verify" action meters
  // nothing and calls no model. If the browser cannot reach the
  // endpoint (network, or the CORS-enabled cloud update not yet
  // deployed), we say exactly that instead of pretending.
  function probeConnection() {
    cloudPost({ action: "verify", licence: { source: "free" } })
      .then(function (r) {
        connection = (r.status === 200 && r.data.ok) ? "reachable" : "unreachable";
        renderStatus();
      })
      .catch(function () { connection = "unreachable"; renderStatus(); });
  }

  /* ---------- research (real fetches, real citations) ---------- */
  function researchSources(query) {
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
      return fetch(wiki).then(function (r) {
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
      return fetch(ddg).then(function (r) {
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
      title.type = "button";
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
    input.setAttribute("aria-label", "Conversation title");
    row.appendChild(input);
    input.focus(); input.select();
    function commit() {
      var v = input.value.trim();
      if (v) { conv.title = v; conv.updatedAt = Date.now(); saveConversations(); }
      renderAll();
    }
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") commit();
      if (e.key === "Escape") renderAll();
    });
    input.addEventListener("blur", commit);
  }

  function messageNode(msg, conv) {
    var wrap = el("div", "msg " + msg.role);
    wrap.appendChild(el("div", "who",
      msg.role === "user" ? "You" : msg.role === "error" ? "Error"
        : msg.role === "note" ? "Note" : "Drelvox"));
    var bubble = el("div", "bubble");
    if (settings.language === "ur" || isRtlText(msg.content)) {
      bubble.setAttribute("dir", "rtl");
    }
    bubble.innerHTML = renderMarkdown(msg.content);
    if (msg.sources && msg.sources.length) {
      var src = el("div", "sources");
      src.appendChild(el("strong", null, "Sources actually fetched:"));
      var ol = el("ol");
      msg.sources.forEach(function (s) {
        var li = el("li");
        var a = el("a", null, s.title);
        a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
        li.appendChild(a);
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
    if (msg.role === "assistant") {
      action("🔊 Listen", function () { speak(msg.content); });
      var isLast = conv && conv.messages[conv.messages.length - 1] === msg;
      if (isLast && !aborter) {
        action("↻ Regenerate", function () { regenerate(); });
      }
    }
    if (msg.role === "error" && !aborter) {
      action("↻ Retry", function () { retryLast(); });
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
    box.scrollTop = box.scrollHeight;
  }
  function renderAll() { renderConvList(); renderMessages(); renderStatus(); }

  function copyText(text) {
    function done() { flashHint("Copied."); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        fallbackCopy(text); done();
      });
    } else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = el("textarea"); ta.value = text;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }
  var hintTimer = null;
  function flashHint(text) {
    $("voice-hint").textContent = text;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { renderVoiceHint(); }, 2500);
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
  function pushMessage(conv, role, content, sources) {
    var msg = { id: uid(), role: role, content: content, at: Date.now() };
    if (sources && sources.length) msg.sources = sources;
    conv.messages.push(msg);
    conv.updatedAt = Date.now();
    if (role === "user" && conv.title === "New conversation") {
      conv.title = conversationTitle(conv.messages);
    }
    saveConversations();
    return msg;
  }
  function setBusy(busy) {
    $("send-btn").disabled = busy;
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

  function runTurn(conv) {
    if (aborter) return Promise.resolve();
    aborter = new AbortController();
    setBusy(true);
    showTyping();
    var lastUser = "";
    for (var i = conv.messages.length - 1; i >= 0; i--) {
      if (conv.messages[i].role === "user") {
        lastUser = conv.messages[i].content; break;
      }
    }
    var researchPromise = settings.research
      ? researchSources(lastUser)
      : Promise.resolve(null);
    return researchPromise.then(function (research) {
      if (research && !research.sources.length) {
        pushMessage(conv, "note",
          "Research mode: no sources could be fetched" +
          (research.errors.length
            ? " (" + research.errors.join("; ") + ")" : "") +
          ". The answer below has no citations — none were invented.");
        renderMessages(); showTyping();
      }
      return cloudPost({
        licence: licencePayload(),
        messages: buildCloudMessages(conv, research)
      }, aborter.signal).then(function (r) {
        hideTyping();
        var d = r.data || {};
        if (r.status === 200 && d.ok && d.reply) {
          if (d.tier) lastTier = d.tier;
          connection = "reachable";
          pushMessage(conv, "assistant", d.reply,
            research ? research.sources : null);
          if (settings.voiceOut) speak(d.reply);
        } else {
          // Real server error, shown as-is (free limit, licence,
          // quota, update gate…). Never a fake reply.
          pushMessage(conv, "error",
            (d.message || ("Drelvox Cloud answered HTTP " + r.status +
              " without a message.")) +
            (d.error ? "\n\n(`" + d.error + "`)" : ""));
        }
      });
    }).catch(function (err) {
      hideTyping();
      if (err && err.name === "AbortError") {
        pushMessage(conv, "note",
          "Stopped. If the request had already reached Drelvox " +
          "Cloud, that turn may still count toward your daily limit.");
      } else {
        connection = "unreachable";
        pushMessage(conv, "error",
          "Could not reach Drelvox Cloud from this browser. " +
          "Check your connection and try again. (If this keeps " +
          "happening on the live site, the browser-enabled cloud " +
          "update may not be deployed yet — email " +
          "drelvosupport@gmail.com.)");
      }
    }).then(function () {
      aborter = null;
      setBusy(false);
      renderAll();
    });
  }
  function sendCurrent() {
    var input = $("input");
    var text = input.value.trim();
    if (!text || aborter) return;
    var conv = ensureConv();
    pushMessage(conv, "user", text);
    input.value = ""; autoGrow();
    renderAll();
    runTurn(conv);
  }
  function regenerate() {
    var conv = activeConv();
    if (!conv || aborter) return;
    // Drop trailing assistant/error/note messages, re-ask.
    while (conv.messages.length &&
           conv.messages[conv.messages.length - 1].role !== "user") {
      conv.messages.pop();
    }
    if (!conv.messages.length) return;
    saveConversations(); renderAll();
    runTurn(conv);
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
    select.value = settings.voiceURI || "";
    var note = $("voice-note");
    if (!("speechSynthesis" in window)) {
      note.textContent = "This browser has no speech synthesis, " +
        "so replies cannot be read aloud here.";
      return;
    }
    var ur = urduVoice();
    note.textContent = ur
      ? "An Urdu voice is installed in this browser: " + ur.name +
        " (" + ur.lang + ")."
      : "No Urdu (ur-PK) voice is installed in this browser, so " +
        "Urdu/Roman Urdu will be read by a non-Urdu browser voice " +
        "and may sound wrong. This is your browser's voice, not " +
        "a Drelvox Pakistani Urdu voice.";
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) {
      flashHint("Speech is not available in this browser.");
      return;
    }
    speechSynthesis.cancel();
    var clean = String(text || "")
      .replace(/```[\s\S]*?```/g, " code block ")
      .replace(/[#>*_`[\]()]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return;
    var u = new SpeechSynthesisUtterance(clean);
    u.rate = settings.voiceRate || 1;
    var vs = browserVoices(), chosen = null;
    vs.forEach(function (v) {
      if (v.voiceURI === settings.voiceURI) chosen = v;
    });
    if (!chosen && settings.language !== "en") chosen = urduVoice();
    if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
    else u.lang = settings.language === "en" ? "en-US" : "ur-PK";
    speechSynthesis.speak(u);
  }

  /* ---------- voice in (Web Speech API where available) ---------- */
  var Recognition = window.SpeechRecognition ||
    window.webkitSpeechRecognition || null;
  var recognizer = null;
  function renderVoiceHint() {
    $("voice-hint").textContent = Recognition
      ? "🎙️ Voice input uses your browser's speech recognition."
      : "🎙️ Voice input is not available in this browser " +
        "(try Chrome/Edge). Typing works everywhere.";
    $("mic-btn").disabled = !Recognition;
    $("mic-btn").title = Recognition ? "Voice input"
      : "Voice input unavailable in this browser";
  }
  function toggleMic() {
    if (!Recognition) { renderVoiceHint(); return; }
    if (recognizer) { recognizer.stop(); return; }
    recognizer = new Recognition();
    recognizer.lang = settings.language === "en" ? "en-US" : "ur-PK";
    recognizer.interimResults = true;
    var base = $("input").value;
    recognizer.onresult = function (e) {
      var text = "";
      for (var i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
      }
      $("input").value = (base ? base + " " : "") + text;
      autoGrow();
    };
    recognizer.onerror = function (e) {
      flashHint("Voice input error: " + (e.error || "unknown") +
        ". Check microphone permission.");
    };
    recognizer.onend = function () {
      recognizer = null;
      $("mic-btn").classList.remove("listening");
    };
    try {
      recognizer.start();
      $("mic-btn").classList.add("listening");
      flashHint("Listening… tap 🎙️ again to stop.");
    } catch (e) {
      recognizer = null;
      flashHint("Voice input could not start in this browser.");
    }
  }

  /* ---------- wiring ---------- */
  function autoGrow() {
    var input = $("input");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
    input.setAttribute("dir",
      settings.language === "ur" || isRtlText(input.value) ? "rtl" : "ltr");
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
    if ("speechSynthesis" in window) speechSynthesis.cancel();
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
    applySettingsToUI(); renderMessages();
  });
  $("set-voice-out").addEventListener("change", function (e) {
    settings.voiceOut = e.target.checked; saveSettings();
    if (!settings.voiceOut && "speechSynthesis" in window) {
      speechSynthesis.cancel();
    }
  });
  $("set-voice-rate").addEventListener("input", function (e) {
    settings.voiceRate = Number(e.target.value) || 1; saveSettings();
    $("voice-rate-label").textContent = settings.voiceRate.toFixed(1) + "×";
  });
  $("set-voice").addEventListener("change", function (e) {
    settings.voiceURI = e.target.value; saveSettings();
  });
  $("verify-licence").addEventListener("click", function () {
    var key = $("set-licence").value.trim().toUpperCase();
    var msg = $("licence-msg");
    if (!key) { msg.textContent = "Paste a licence key first."; return; }
    if (!/^(DRELVO|ZUNAI)-/.test(key)) {
      msg.textContent = "That looks like a Freemius key. Activate " +
        "it in the Mac/Android app, or sign in with the account " +
        "that holds your Cloud plan. Manual DRELVO- keys work here.";
      return;
    }
    msg.textContent = "Verifying with Drelvox Cloud…";
    cloudPost({ action: "verify",
      licence: { source: "drelvo-key", license_key: key } })
      .then(function (r) {
        if (r.status === 200 && r.data.ok) {
          lsSet(LICENCE_KEY, key);
          lastTier = r.data.tier || lastTier;
          msg.textContent = "Licence verified and saved in this browser" +
            (r.data.tier ? " (" + r.data.tier + ")" : "") + ".";
        } else {
          msg.textContent = (r.data && r.data.message) ||
            "That licence could not be verified.";
        }
        renderStatus();
      })
      .catch(function () {
        msg.textContent = "Could not reach Drelvox Cloud to verify " +
          "— the key was not saved.";
      });
  });
  $("clear-licence").addEventListener("click", function () {
    try { localStorage.removeItem(LICENCE_KEY); } catch (e) {}
    $("set-licence").value = "";
    $("licence-msg").textContent = "Saved key removed from this browser.";
    lastTier = null; renderStatus();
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
  probeConnection();
})();
