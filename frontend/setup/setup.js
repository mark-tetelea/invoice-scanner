(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var providers = {};

  function aiPayload() {
    return {
      provider: $("provider").value,
      base_url: $("baseUrl").value.trim(),
      api_key: $("apiKey").value.trim(),
      model: $("model").value.trim(),
    };
  }

  function refreshProvider() {
    var name = $("provider").value;
    var p = providers[name] || {};
    var none = name === "none";
    $("aiFields").hidden = none;
    $("apiKeyRow").hidden = !p.needs_key;
    $("baseUrlRow").hidden = name === "anthropic" || name === "openrouter" || name === "openai";
    $("baseUrl").value = p.base_url || "";
    $("model").value = p.model || "";
    $("model").placeholder = p.model_hint || "";
    $("apiKey").placeholder = p.key_hint || "";
    $("testResult").hidden = true;
  }

  async function init() {
    var res = await fetch("/api/setup/status");
    var data = await res.json();
    if (!data.setup_required) {
      window.location.replace("/");
      return;
    }
    providers = data.providers || {};
    var sel = $("provider");
    Object.keys(providers).forEach(function (key) {
      var opt = document.createElement("option");
      opt.value = key;
      opt.textContent = providers[key].label;
      sel.appendChild(opt);
    });
    var effective = data.ai_effective || {};
    // Keep what the server's .env chose (a working provider, or "none" on purpose).
    sel.value = effective.enabled || effective.provider === "none" ? effective.provider : "openrouter";
    refreshProvider();
    if (effective.enabled) {
      $("model").value = effective.model || $("model").value;
      $("apiKey").placeholder = "(" + t("setup_key_from_env") + ")";
    }

    var langSel = $("defaultLanguage");
    var names = (window.i18n && window.i18n.LANG_NAMES) || { en: "English" };
    Object.keys(names).forEach(function (code) {
      var opt = document.createElement("option");
      opt.value = code;
      opt.textContent = names[code];
      langSel.appendChild(opt);
    });
    langSel.value = window.i18n ? window.i18n.getLang() : "en";
    $("currency").value = (window.APP_CONFIG && window.APP_CONFIG.default_currency) || "";
  }

  $("provider").addEventListener("change", refreshProvider);

  $("testBtn").addEventListener("click", async function () {
    var out = $("testResult");
    out.hidden = false;
    out.className = "result";
    out.textContent = t("ai_testing");
    try {
      var res = await fetch("/api/setup/test-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aiPayload()),
      });
      var data = await res.json();
      out.className = "result " + (data.ok ? "ok" : "bad");
      out.textContent = data.message || (data.ok ? "OK" : "Failed");
    } catch (e) {
      out.className = "result bad";
      out.textContent = String(e);
    }
  });

  $("setupForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var err = $("formError");
    err.hidden = true;
    if ($("password").value !== $("password2").value) {
      err.textContent = t("setup_password_mismatch");
      err.hidden = false;
      return;
    }
    $("finishBtn").disabled = true;
    try {
      var res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: $("username").value.trim(),
          password: $("password").value,
          app_name: $("appName").value.trim(),
          default_language: $("defaultLanguage").value,
          default_currency: $("currency").value.trim().toUpperCase(),
          ai: aiPayload(),
          load_samples: $("loadSamples").checked,
        }),
      });
      if (!res.ok) {
        var body = await res.json().catch(function () { return {}; });
        var d = body.detail;
        throw new Error(typeof d === "string" ? d : Array.isArray(d) ? d.map(function (x) { return x.msg; }).join("; ") : "Setup failed (" + res.status + ")");
      }
      try { localStorage.setItem("inv_lang", $("defaultLanguage").value); } catch (x) {}
      window.location.replace("/desktop/");
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      $("finishBtn").disabled = false;
    }
  });

  init();
})();
