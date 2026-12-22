/* ============================================================
   DRELVOX — account page behaviour (account.html)

   Plain fetch against the Supabase project configured in
   auth-config.js (window.DRELVO_AUTH) — no SDK, no CDN, and no
   other network destination: every call below is built from
   cfg.url. Flows:

   - Continue with Google (authorize redirect; the session comes
     back in the URL hash).
   - Email sign-in (password grant) and create-account (sign-up
     with name/phone metadata; shows the "confirm your email"
     state when the backend sends no session back).
   - Forgot password: POST /auth/v1/recover with redirect_to =
     this page; the answer shown never reveals whether the
     account exists.
   - Recovery landing: a #...&type=recovery hash shows the
     "set a new password" form (PUT /auth/v1/user).
   - Signed-in state: the session lives in localStorage under
     one key; the panel shows who you are and what the account
     owns (GET /rest/v1/entitlements — row-level security means
     a customer only ever sees their own rows).
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.DRELVO_AUTH || { url: "", anonKey: "" };
  var SESSION_KEY = "drelvo.session";
  var NEUTRAL_RESET =
    "If an account exists for that email, a password-reset link " +
    "is on its way. Check your inbox (and the spam folder).";

  function $(id) { return document.getElementById(id); }
  function accountPageUrl() {
    return window.location.origin + window.location.pathname;
  }

  /* ---------- session storage (one key) ---------- */
  function saveSession(session) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
    catch (e) { /* private mode: the page still works for this visit */ }
  }
  function loadSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function sessionFromTokenResponse(data) {
    var now = Math.floor(Date.now() / 1000);
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      expires_at: now + (parseInt(data.expires_in, 10) || 3600),
      user: data.user || null
    };
  }

  /* ---------- tiny API helper (Supabase project URL only) ---------- */
  function api(path, options) {
    options = options || {};
    var headers = { "apikey": cfg.anonKey, "Content-Type": "application/json" };
    if (options.token) headers["Authorization"] = "Bearer " + options.token;
    var signal;
    if (typeof AbortController !== "undefined") {
      var controller = new AbortController();
      signal = controller.signal;
      setTimeout(function () { controller.abort(); }, 15000);
    }
    return fetch(cfg.url + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: signal
    }).then(function (resp) {
      return resp.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
        return { status: resp.status, data: data };
      });
    });
  }
  function errorText(data, fallback) {
    if (data) {
      var keys = ["error_description", "msg", "message", "error"];
      for (var i = 0; i < keys.length; i++) {
        if (typeof data[keys[i]] === "string" && data[keys[i]]) return data[keys[i]];
      }
    }
    return fallback;
  }

  /* ---------- panels ---------- */
  var PANELS = ["signin", "signup", "reset", "newpass", "account"];
  function showPanel(name) {
    PANELS.forEach(function (p) {
      var el = $("panel-" + p);
      if (el) el.hidden = (p !== name);
    });
  }
  function setMsg(id, text, ok) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
  }
  var busyForms = {};
  function setBusy(formId, busy) {
    var form = $(formId);
    if (!form) return;
    busyForms[formId] = !!busy;
    form.setAttribute("aria-busy", busy ? "true" : "false");
    // Inputs too: editing mid-request (or pressing Enter again)
    // must not queue a second, different submission.
    form.querySelectorAll("button, input").forEach(function (b) {
      b.disabled = !!busy;
    });
  }
  function fail(msgId, fieldId, text) {
    setMsg(msgId, text);
    var field = $(fieldId);
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
      field.addEventListener("input", function clearInvalid() {
        field.removeAttribute("aria-invalid");
        field.removeEventListener("input", clearInvalid);
      });
    }
  }
  function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /* ---------- signed-in panel ---------- */
  function describeRows(rows) {
    var now = Date.now() / 1000;
    var lifetime = false, basic = false, power = false, packs = [];
    (rows || []).forEach(function (row) {
      var starts = row.starts_at ? Date.parse(row.starts_at) / 1000 : null;
      var expires = row.expires_at ? Date.parse(row.expires_at) / 1000 : null;
      // Invalid dates never count as owned (server agrees).
      if (starts !== null && (isNaN(starts) || starts > now)) return;
      if (expires !== null && (isNaN(expires) || now >= expires)) return;
      if (row.kind === "lifetime") lifetime = true;
      else if (row.kind === "cloud_basic") basic = true;
      else if (row.kind === "cloud_power") power = true;
      else if (row.kind === "pack" && row.pack && packs.indexOf(row.pack) < 0) {
        packs.push(row.pack);
      }
    });
    var owns = [];
    if (lifetime) owns.push("Drelvox Lifetime — yours for life, on up to 3 Macs");
    if (power) owns.push("Drelvox Cloud Power");
    else if (basic) owns.push("Drelvox Cloud Basic");
    packs.forEach(function (p) { owns.push(p); });
    return owns;
  }

  function showAccount(session) {
    showPanel("account");
    var email = (session.user && session.user.email) || "";
    $("account-email").textContent = email
      ? "Signed in as " + email
      : "Signed in";
    var list = $("account-owns");
    list.innerHTML = "";
    var note = document.createElement("li");
    note.textContent = "Loading what your account owns…";
    list.appendChild(note);
    api("/rest/v1/entitlements?select=*", { token: session.access_token })
      .then(function (res) {
        list.innerHTML = "";
        if (res.status !== 200 || !Array.isArray(res.data)) {
          var li = document.createElement("li");
          li.textContent =
            "We couldn't load your purchases just now — try again in a moment.";
          list.appendChild(li);
          return;
        }
        var owns = describeRows(res.data);
        if (!owns.length) {
          var empty = document.createElement("li");
          empty.textContent =
            "No purchases are linked to this account yet. That is normal today: " +
            "your emailed licence key is your proof of purchase — paste it in " +
            "Drelvox Settings on each Mac to unlock Premium. Lost the key? " +
            "Email drelvosupport@gmail.com from your purchase email.";
          list.appendChild(empty);
          return;
        }
        owns.forEach(function (text) {
          var li = document.createElement("li");
          li.textContent = text;
          list.appendChild(li);
        });
      })
      .catch(function () {
        list.innerHTML = "";
        var li = document.createElement("li");
        li.textContent =
          "We couldn't load your purchases just now — check your connection.";
        list.appendChild(li);
      });
  }

  function enterSignedIn(session) {
    saveSession(session);
    if (session.user && session.user.email) { showAccount(session); return; }
    api("/auth/v1/user", { token: session.access_token })
      .then(function (res) {
        if (res.status === 200 && res.data) session.user = res.data;
        saveSession(session);
        showAccount(session);
      })
      .catch(function () { showAccount(session); });
  }

  function tryRefresh(session) {
    if (!session || !session.refresh_token) return Promise.resolve(null);
    return api("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: { refresh_token: session.refresh_token }
    }).then(function (res) {
      if (res.status === 200 && res.data.access_token) {
        var fresh = sessionFromTokenResponse(res.data);
        if (!fresh.refresh_token) fresh.refresh_token = session.refresh_token;
        if (!fresh.user) fresh.user = session.user;
        return fresh;
      }
      return null;
    }).catch(function () { return null; });
  }

  /* ---------- flows ---------- */
  function onGoogle() {
    window.location = cfg.url +
      "/auth/v1/authorize?provider=google&redirect_to=" +
      encodeURIComponent(accountPageUrl());
  }

  function onSignIn(e) {
    e.preventDefault();
    var email = $("si-email").value.trim();
    var password = $("si-password").value;
    if (busyForms["signin-form"]) return;
    if (!validEmail(email)) { fail("signin-msg", "si-email", "Enter a valid email address."); return; }
    if (!password) { fail("signin-msg", "si-password", "Enter your password."); return; }
    setMsg("signin-msg", "Signing you in…", true); setBusy("signin-form", true);
    api("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email: email, password: password }
    }).then(function (res) {
      setBusy("signin-form", false);
      if (res.status === 200 && res.data.access_token) {
        enterSignedIn(sessionFromTokenResponse(res.data));
      } else {
        setMsg("signin-msg",
          errorText(res.data, "Sign-in failed. Check your email and password."));
      }
    }).catch(function () {
      setBusy("signin-form", false);
      setMsg("signin-msg", "Could not reach the account service — check your connection.");
    });
  }

  function onSignUp(e) {
    e.preventDefault();
    var name = $("su-name").value.trim();
    var email = $("su-email").value.trim();
    var phone = $("su-phone").value.trim();
    var password = $("su-password").value;
    if (busyForms["signup-form"]) return;
    if (!name) { fail("signup-msg", "su-name", "Enter your name."); return; }
    if (!validEmail(email)) { fail("signup-msg", "su-email", "Enter a valid email address."); return; }
    if (phone && (!/^[+()\-.\s\d]+$/.test(phone) || phone.replace(/\D/g, "").length < 7)) {
      fail("signup-msg", "su-phone", "Enter a valid phone number, or leave it blank."); return;
    }
    if (password.length < 6) {
      fail("signup-msg", "su-password", "Choose a password of at least 6 characters.");
      return;
    }
    setMsg("signup-msg", "Creating your account…", true); setBusy("signup-form", true);
    api("/auth/v1/signup", {
      method: "POST",
      body: { email: email, password: password, data: { name: name, phone: phone } }
    }).then(function (res) {
      setBusy("signup-form", false);
      if (res.status === 200 && res.data.access_token) {
        enterSignedIn(sessionFromTokenResponse(res.data));
      } else if ((res.status === 200 || res.status === 201) && res.data.id) {
        // No session came back: email confirmation is on (or the
        // email already has an account — the backend answers the
        // same way on purpose, and so do we).
        // Neutral on purpose: the backend answers the same way
        // for a new email and an existing account, so claiming
        // "account created / email sent" would not always be true.
        $("su-password").value = "";
        setMsg("signup-msg",
          "If " + email + " can be registered, a confirmation email " +
          "is on its way — tap the link in it, then sign in. Already " +
          "have an account? Sign in, or use Forgot password.", true);
      } else {
        setMsg("signup-msg",
          errorText(res.data, "Sign-up failed. Please try again."));
      }
    }).catch(function () {
      setBusy("signup-form", false);
      setMsg("signup-msg", "Could not reach the account service — check your connection.");
    });
  }

  function onReset(e) {
    e.preventDefault();
    var email = $("rs-email").value.trim();
    if (busyForms["reset-form"]) return;
    if (!validEmail(email)) { fail("reset-msg", "rs-email", "Enter a valid email address."); return; }
    setMsg("reset-msg", "Sending…", true); setBusy("reset-form", true);
    api("/auth/v1/recover?redirect_to=" + encodeURIComponent(accountPageUrl()), {
      method: "POST",
      body: { email: email }
    }).then(function (res) {
      setBusy("reset-form", false);
      // A server/rate-limit failure is reported as a failure —
      // claiming a link is on its way would be a fake success.
      // Neither message reveals whether an account exists.
      if (res.status === 429) {
        setMsg("reset-msg", "Too many reset requests — wait a few minutes and try again.");
      } else if (res.status >= 500) {
        setMsg("reset-msg", "The account service could not send a reset link just now — try again in a moment.");
      } else {
        setMsg("reset-msg", NEUTRAL_RESET, true);
      }
    }).catch(function () {
      setBusy("reset-form", false);
      setMsg("reset-msg", "Could not reach the account service — check your connection.");
    });
  }

  var pendingRecovery = null;
  function onNewPassword(e) {
    e.preventDefault();
    if (busyForms["newpass-form"]) return;
    var password = $("np-password").value;
    var confirm = $("np-confirm").value;
    if (password.length < 6) {
      fail("newpass-msg", "np-password", "Choose a password of at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      fail("newpass-msg", "np-confirm", "The two passwords don't match.");
      return;
    }
    if (!pendingRecovery) {
      setMsg("newpass-msg", "This reset link has expired — request a new one.");
      return;
    }
    setMsg("newpass-msg", "Saving your new password…", true); setBusy("newpass-form", true);
    api("/auth/v1/user", {
      method: "PUT",
      token: pendingRecovery.access_token,
      body: { password: password }
    }).then(function (res) {
      setBusy("newpass-form", false);
      if (res.status === 200) {
        pendingRecovery = null;
        $("np-password").value = ""; $("np-confirm").value = "";
        showPanel("signin");
        setMsg("signin-msg",
          "Your password has been updated — sign in with it now.", true);
      } else {
        setMsg("newpass-msg",
          errorText(res.data, "That didn't work — the reset link may have expired. Request a new one."));
      }
    }).catch(function () {
      setBusy("newpass-form", false);
      setMsg("newpass-msg", "Could not reach the account service — check your connection.");
    });
  }

  function onSignOut() {
    var session = loadSession();
    clearSession();
    showPanel("signin");
    setMsg("signin-msg", "You've been signed out.", true);
    if (session && session.access_token) {
      api("/auth/v1/logout", {
        method: "POST", token: session.access_token
      }).catch(function () { /* local sign-out already happened */ });
    }
  }

  /* ---------- landing: hash tokens, saved session ---------- */
  function consumeHash() {
    if (!window.location.hash || window.location.hash.length < 2) return null;
    var params = new URLSearchParams(window.location.hash.slice(1));
    var out = {
      access_token: params.get("access_token"),
      refresh_token: params.get("refresh_token"),
      expires_in: params.get("expires_in"),
      type: params.get("type"),
      error_description: params.get("error_description")
    };
    // Tokens never linger in the address bar / history.
    window.history.replaceState(null, "", window.location.pathname +
      window.location.search);
    return out;
  }

  function init() {
    if (!cfg.url || !cfg.anonKey) {
      // No backend configured in this build of the site: say so
      // plainly instead of showing forms that cannot work.
      showPanel("signin");
      setMsg("signin-msg",
        "Accounts are not switched on in this build of the site yet.");
      return;
    }
    $("google-btn").addEventListener("click", onGoogle);
    $("signin-form").addEventListener("submit", onSignIn);
    $("signup-form").addEventListener("submit", onSignUp);
    $("reset-form").addEventListener("submit", onReset);
    $("newpass-form").addEventListener("submit", onNewPassword);
    $("signout-btn").addEventListener("click", onSignOut);
    $("forgot-link").addEventListener("click", function () {
      $("rs-email").value = $("si-email").value;
      showPanel("reset"); $("rs-email").focus();
    });
    $("show-signup").addEventListener("click", function () {
      showPanel("signup"); $("su-name").focus();
    });
    $("show-signin").addEventListener("click", function () {
      showPanel("signin"); $("si-email").focus();
    });
    $("reset-back").addEventListener("click", function () {
      showPanel("signin"); $("si-email").focus();
    });

    var landed = consumeHash();
    if (landed && landed.error_description) {
      showPanel("signin");
      setMsg("signin-msg", landed.error_description);
      return;
    }
    if (landed && landed.access_token && landed.type === "recovery") {
      pendingRecovery = {
        access_token: landed.access_token,
        refresh_token: landed.refresh_token
      };
      showPanel("newpass");
      return;
    }
    if (landed && landed.access_token) {
      // Email confirmation, Google return, or a magic link.
      enterSignedIn(sessionFromTokenResponse({
        access_token: landed.access_token,
        refresh_token: landed.refresh_token,
        expires_in: landed.expires_in
      }));
      return;
    }
    var saved = loadSession();
    var now = Math.floor(Date.now() / 1000);
    if (saved && saved.access_token && saved.expires_at > now + 30) {
      showAccount(saved);
      return;
    }
    if (saved && saved.refresh_token) {
      tryRefresh(saved).then(function (fresh) {
        if (fresh) { saveSession(fresh); showAccount(fresh); }
        else { clearSession(); showPanel("signin"); }
      });
      return;
    }
    showPanel("signin");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
