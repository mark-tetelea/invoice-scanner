/*
 * Customize page (admins only): look, AI reading, validation rules, webhooks.
 * Talks to GET/PATCH /api/config and friends. Each tab saves on its own.
 * Secrets (AI key, webhook secret) are never sent back by the server; we only
 * send them when the admin typed a new value, or "" via the explicit Remove button.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  async function api(path, options = {}) {
    const response = await fetch(`/api${path}`, { credentials: "include", ...options });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const detail = body.detail;
      let msg = "";
      if (typeof detail === "string") msg = detail;
      else if (Array.isArray(detail)) msg = detail.map((e) => e.msg || JSON.stringify(e)).join("; ");
      throw new Error(msg || `Request failed (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }
  const patchConfig = (partial) =>
    api("/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(partial) });

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function setStatus(el, text, kind) {
    el.textContent = text || "";
    el.className = "status-line" + (kind ? " " + kind : "");
    el.hidden = !text;
  }

  // Disable a button while an async action runs; always re-enable.
  async function busy(btn, fn) {
    btn.disabled = true;
    try { return await fn(); } finally { btn.disabled = false; }
  }

  const HEX = /^#[0-9a-f]{6}$/i;
  const FALLBACK_COLORS = { accent_color: "#de727b", action_color: "#a05b65", sidebar_color: "#302233" };
  const COLORS = [
    { key: "accent_color", brand: "accent", picker: "accentPicker", hex: "accentHex", warn: "accentWarn" },
    { key: "action_color", brand: "action", picker: "actionPicker", hex: "actionHex", warn: "actionWarn" },
    { key: "sidebar_color", brand: "sidebar", picker: "sidebarPicker", hex: "sidebarHex", warn: "sidebarWarn" },
  ];
  const FIELD_LABELS = {
    vendor_name: "f_vendor",
    invoice_number: "f_invoice_number",
    invoice_date: "f_invoice_date",
    total_amount: "f_total_amount",
    vat_amount: "f_vat_amount",
    currency: "f_currency",
  };
  const EVENT_LABELS = { approved: "cz_ev_approved", rejected: "cz_ev_rejected", processed: "cz_ev_processed" };
  // Providers whose server address is fixed — no need to show the field.
  const FIXED_ADDRESS = ["none", "openrouter", "openai", "anthropic"];

  let cfg = null;
  const dirty = { look: false, ai: false, rules: false, connections: false };

  // ── Tabs ──────────────────────────────────────────────────────────────
  const TABS = ["look", "ai", "rules", "connections"];
  function showTab(name) {
    if (TABS.indexOf(name) < 0) name = "look";
    document.querySelectorAll(".tabs .tab").forEach((btn) => {
      const on = btn.dataset.tab === name;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    TABS.forEach((t) => { $("tab-" + t).hidden = t !== name; });
    if (window.location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
  }
  document.querySelectorAll(".tabs .tab").forEach((btn) => {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
  });

  // Remember unsaved edits per tab and warn before leaving the page.
  TABS.forEach((t) => {
    const panel = $("tab-" + t);
    ["input", "change"].forEach((ev) => panel.addEventListener(ev, (e) => {
      if (e.target.id !== "logoFile") dirty[t] = true;
    }));
  });
  window.addEventListener("beforeunload", (e) => {
    if (Object.values(dirty).some(Boolean)) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  // ── Look ──────────────────────────────────────────────────────────────
  function defaultColors() {
    return Object.assign({}, FALLBACK_COLORS, (cfg && cfg.default_colors) || {});
  }

  function applyColor(c, hex) {
    if (!HEX.test(hex)) return;
    hex = hex.toLowerCase();
    $(c.picker).value = hex;
    if ($(c.hex).value.toLowerCase() !== hex) $(c.hex).value = hex;
    $(c.hex).removeAttribute("aria-invalid");
    if (window.branding) {
      window.branding.setColor(c.brand, hex);
      const ratio = window.branding.contrast(hex, window.branding.onColor(hex));
      $(c.warn).hidden = ratio >= 4.5;
    }
  }

  COLORS.forEach((c) => {
    $(c.picker).addEventListener("input", () => applyColor(c, $(c.picker).value));
    $(c.hex).addEventListener("input", () => {
      let v = $(c.hex).value.trim();
      if (v && v[0] !== "#") v = "#" + v;
      if (HEX.test(v)) applyColor(c, v);
      else $(c.hex).setAttribute("aria-invalid", "true");
    });
  });

  $("resetColorsBtn").addEventListener("click", () => {
    const d = defaultColors();
    COLORS.forEach((c) => applyColor(c, d[c.key]));
    dirty.look = true;
  });

  $("appName").addEventListener("input", () => {
    $("previewName").textContent = $("appName").value.trim() || "Invoice Scanner";
  });

  function renderLogo() {
    const url = (window.APP_CONFIG || {}).logo_url;
    const box = $("logoBox");
    box.innerHTML = url ? `<img src="${escapeHtml(url)}" alt="" />` : escapeHtml(t("cz_logo_none"));
    $("logoRemoveBtn").hidden = !url;
  }

  function refreshBrandEverywhere() {
    if (window.branding) window.branding.applyNameAndLogo();
  }

  function renderLook() {
    const b = cfg.branding;
    $("appName").value = b.app_name || "";
    $("previewName").textContent = b.app_name || "Invoice Scanner";
    COLORS.forEach((c) => applyColor(c, b[c.key]));

    const langSel = $("defaultLanguage");
    langSel.innerHTML = "";
    Object.entries(cfg.languages || { en: "English" }).forEach(([code, name]) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = name;
      langSel.appendChild(opt);
    });
    langSel.value = b.default_language || "en";
    $("defaultCurrency").value = cfg.default_currency || "";
    renderLogo();
  }

  $("logoUploadBtn").addEventListener("click", () => $("logoFile").click());
  $("logoFile").addEventListener("change", async () => {
    const file = $("logoFile").files[0];
    $("logoFile").value = "";
    if (!file) return;
    const status = $("logoStatus");
    const form = new FormData();
    form.append("file", file);
    await busy($("logoUploadBtn"), async () => {
      try {
        await api("/config/logo", { method: "POST", body: form });
        window.APP_CONFIG.logo_url = "/api/branding/logo?v=" + Date.now();
        renderLogo();
        refreshBrandEverywhere();
        setStatus(status, t("cz_logo_uploaded"), "ok");
      } catch (err) {
        setStatus(status, err.message, "bad");
      }
    });
  });

  $("logoRemoveBtn").addEventListener("click", async () => {
    if (!confirm(t("cz_confirm_remove_logo"))) return;
    const status = $("logoStatus");
    await busy($("logoRemoveBtn"), async () => {
      try {
        await api("/config/logo", { method: "DELETE" });
        window.APP_CONFIG.logo_url = "";
        renderLogo();
        refreshBrandEverywhere();
        setStatus(status, t("cz_logo_removed"), "ok");
      } catch (err) {
        setStatus(status, err.message, "bad");
      }
    });
  });

  $("saveLookBtn").addEventListener("click", () => busy($("saveLookBtn"), async () => {
    const status = $("lookStatus");
    const branding = {
      app_name: $("appName").value.trim() || "Invoice Scanner",
      default_language: $("defaultLanguage").value,
    };
    for (const c of COLORS) {
      let v = $(c.hex).value.trim().toLowerCase();
      if (v && v[0] !== "#") v = "#" + v;
      if (!HEX.test(v)) {
        $(c.hex).setAttribute("aria-invalid", "true");
        setStatus(status, t("cz_bad_color"), "bad");
        return;
      }
      branding[c.key] = v;
    }
    const currency = $("defaultCurrency").value.trim().toUpperCase();
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
      setStatus(status, t("cz_bad_currency"), "bad");
      return;
    }
    setStatus(status, t("saving"));
    try {
      cfg = await patchConfig({ branding, default_currency: currency });
      Object.assign(window.APP_CONFIG, {
        app_name: cfg.branding.app_name,
        accent_color: cfg.branding.accent_color,
        action_color: cfg.branding.action_color,
        sidebar_color: cfg.branding.sidebar_color,
        default_language: cfg.branding.default_language,
        default_currency: cfg.default_currency,
      });
      renderLook();
      refreshBrandEverywhere();
      dirty.look = false;
      setStatus(status, t("saved_ok"), "ok");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  // ── AI reading ────────────────────────────────────────────────────────
  function preset(name) {
    return (cfg.providers || {})[name] || {};
  }

  function updateAiVisibility() {
    const name = $("aiProvider").value;
    const p = preset(name);
    const none = name === "none";
    $("aiNoneNote").hidden = !none;
    $("aiDetails").hidden = none;
    $("aiBaseUrlRow").hidden = FIXED_ADDRESS.indexOf(name) >= 0;
    $("aiKeyRow").hidden = !(p.needs_key || name === "custom" || cfg.ai.api_key_set);

    const eff = cfg.ai_effective || {};
    const sameAsEffective = eff.provider === name;
    $("aiBaseUrl").placeholder = p.base_url || (sameAsEffective ? eff.base_url : "") || "http://";
    $("aiModel").placeholder = (sameAsEffective && eff.model) || p.model || p.model_hint || "";
    $("aiVisionModel").placeholder = (sameAsEffective && eff.vision_model) || p.vision_model || t("cz_same_as_model");
    if (cfg.ai.api_key_set) $("aiKey").placeholder = t("cz_key_saved_ph");
    else if (sameAsEffective && eff.api_key_set) $("aiKey").placeholder = t("cz_key_env_ph");
    else $("aiKey").placeholder = p.key_hint || "";
    $("aiKeyRemoveBtn").hidden = !cfg.ai.api_key_set;
  }

  function renderEffective() {
    const eff = cfg.ai_effective || {};
    const ai = cfg.ai;
    const fromEnv = `<span class="src">(${escapeHtml(t("cz_from_env"))})</span>`;
    const label = (preset(eff.provider).label || eff.provider || "—");
    let keyText;
    if (ai.api_key_set) keyText = t("cz_key_set_here");
    else if (eff.api_key_set) keyText = t("cz_key_from_env");
    else keyText = preset(eff.provider).needs_key ? t("cz_key_missing") : "—";

    const rows = [
      [t("ai_provider"), escapeHtml(label) + (ai.provider ? "" : fromEnv)],
    ];
    if (eff.provider !== "none") {
      if (FIXED_ADDRESS.indexOf(eff.provider) < 0) {
        rows.push([t("ai_base_url"), escapeHtml(eff.base_url || "—") + (ai.base_url || !eff.base_url ? "" : fromEnv)]);
      }
      rows.push([t("ai_model"), escapeHtml(eff.model || "—") + (ai.model || !eff.model ? "" : fromEnv)]);
      rows.push([t("cz_vision_model"), escapeHtml(eff.vision_model || "—") + (ai.vision_model || !eff.vision_model ? "" : fromEnv)]);
      rows.push([t("cz_eff_vision"), escapeHtml(eff.vision_enabled ? t("cz_on") : t("cz_off")) + (ai.vision_enabled == null ? fromEnv : "")]);
      rows.push([t("ai_api_key"), escapeHtml(keyText)]);
    }
    const ready = eff.enabled
      ? `<span class="badge ok">${escapeHtml(t("cz_ready"))}</span>`
      : eff.provider === "none"
        ? `<span class="badge">${escapeHtml(t("cz_off"))}</span>`
        : `<span class="badge warn">${escapeHtml(t("cz_not_ready"))}</span>`;
    rows.push([t("cz_eff_status"), ready]);

    $("aiEffective").innerHTML =
      `<span class="eyebrow">${escapeHtml(t("cz_in_use"))}</span>` +
      `<dl>${rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${v}</dd>`).join("")}</dl>` +
      `<p class="hint" style="margin-top:10px">${escapeHtml(t("cz_eff_note"))}</p>`;
  }

  function renderAi() {
    const sel = $("aiProvider");
    sel.innerHTML = "";
    Object.entries(cfg.providers || {}).forEach(([name, p]) => {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = p.label || name;
      sel.appendChild(opt);
    });
    const ai = cfg.ai;
    const eff = cfg.ai_effective || {};
    sel.value = ai.provider || eff.provider || "none";
    $("aiBaseUrl").value = ai.base_url || "";
    $("aiModel").value = ai.model || "";
    $("aiVisionModel").value = ai.vision_model || "";
    $("aiVision").checked = ai.vision_enabled != null ? !!ai.vision_enabled : !!eff.vision_enabled;
    $("aiExtra").value = ai.extra_instructions || "";
    $("aiKey").value = "";
    updateAiVisibility();
    renderEffective();
  }

  // Picking a provider fills in its usual address and models.
  $("aiProvider").addEventListener("change", () => {
    const p = preset($("aiProvider").value);
    $("aiBaseUrl").value = p.base_url || "";
    $("aiModel").value = p.model || "";
    $("aiVisionModel").value = p.vision_model || "";
    updateAiVisibility();
  });

  function aiForm() {
    const data = {
      provider: $("aiProvider").value,
      base_url: $("aiBaseUrl").value.trim(),
      model: $("aiModel").value.trim(),
      vision_model: $("aiVisionModel").value.trim(),
      vision_enabled: $("aiVision").checked,
      extra_instructions: $("aiExtra").value.trim(),
    };
    const key = $("aiKey").value.trim();
    if (key) data.api_key = key; // empty = keep the saved key
    return data;
  }

  $("saveAiBtn").addEventListener("click", () => busy($("saveAiBtn"), async () => {
    const status = $("aiStatus");
    setStatus(status, t("saving"));
    try {
      cfg = await patchConfig({ ai: aiForm() });
      renderAi();
      dirty.ai = false;
      setStatus(status, t("saved_ok"), "ok");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  $("testAiBtn").addEventListener("click", () => busy($("testAiBtn"), async () => {
    const status = $("aiStatus");
    setStatus(status, t("ai_testing"));
    try {
      const res = await api("/config/test-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aiForm()),
      });
      setStatus(status, res.message || (res.ok ? "OK" : "Failed"), res.ok ? "ok" : "bad");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  $("aiKeyRemoveBtn").addEventListener("click", () => {
    if (!confirm(t("cz_confirm_remove_key"))) return;
    busy($("aiKeyRemoveBtn"), async () => {
      const status = $("aiStatus");
      try {
        cfg = await patchConfig({ ai: { api_key: "" } });
        renderAi();
        setStatus(status, t("cz_key_removed"), "ok");
      } catch (err) {
        setStatus(status, err.message, "bad");
      }
    });
  });

  // ── Rules ─────────────────────────────────────────────────────────────
  let vatRates = [];

  function fieldLabel(name) {
    return FIELD_LABELS[name] ? t(FIELD_LABELS[name]) : name;
  }

  function renderVat() {
    const box = $("vatTags");
    box.innerHTML = "";
    if (!vatRates.length) {
      box.innerHTML = `<span class="hint" style="margin:0">${escapeHtml(t("cz_vat_none"))}</span>`;
      return;
    }
    vatRates.forEach((rate, i) => {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.innerHTML = `${escapeHtml(rate)} %<button type="button" title="${escapeHtml(t("remove"))}" aria-label="${escapeHtml(t("remove"))}">✕</button>`;
      tag.querySelector("button").addEventListener("click", () => {
        vatRates.splice(i, 1);
        dirty.rules = true;
        renderVat();
      });
      box.appendChild(tag);
    });
  }

  function addVat() {
    const input = $("vatNew");
    const err = $("vatError");
    const v = parseFloat(String(input.value).replace(",", "."));
    if (isNaN(v) || v < 0 || v > 100) {
      setStatus(err, t("cz_vat_invalid"), "bad");
      return;
    }
    err.hidden = true;
    const rounded = Math.round(v * 100) / 100;
    if (vatRates.indexOf(rounded) < 0) vatRates.push(rounded);
    vatRates.sort((a, b) => b - a);
    input.value = "";
    dirty.rules = true;
    renderVat();
  }
  $("vatAddBtn").addEventListener("click", addVat);
  $("vatNew").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addVat(); }
  });

  $("lineCheck").addEventListener("change", () => {
    $("tolerance").disabled = !$("lineCheck").checked;
  });

  function renderRules() {
    const r = cfg.rules;
    const body = $("rulesFields");
    body.innerHTML = "";
    (cfg.standard_fields || Object.keys(FIELD_LABELS)).forEach((name) => {
      const level = (r.required_fields || []).indexOf(name) >= 0 ? "must"
        : (r.recommended_fields || []).indexOf(name) >= 0 ? "nice" : "off";
      const radio = (value, labelKey) =>
        `<td class="center"><input type="radio" name="rf-${escapeHtml(name)}" value="${value}"` +
        ` aria-label="${escapeHtml(fieldLabel(name) + " — " + t(labelKey))}"${level === value ? " checked" : ""} /></td>`;
      const tr = document.createElement("tr");
      tr.dataset.field = name;
      tr.innerHTML = `<td>${escapeHtml(fieldLabel(name))}</td>` +
        radio("must", "cz_must") + radio("nice", "cz_nice") + radio("off", "cz_not_checked");
      body.appendChild(tr);
    });
    $("dupCheck").value = r.duplicate_check || "number";
    $("lineCheck").checked = !!r.check_line_items;
    $("tolerance").value = r.total_tolerance != null ? r.total_tolerance : 0.05;
    $("tolerance").disabled = !r.check_line_items;
    vatRates = (r.vat_rates || []).slice().sort((a, b) => b - a);
    renderVat();
  }

  $("saveRulesBtn").addEventListener("click", () => busy($("saveRulesBtn"), async () => {
    const status = $("rulesStatus");
    const standard = cfg.standard_fields || Object.keys(FIELD_LABELS);
    // Keep any non-standard (custom) field names already in the lists.
    const required = (cfg.rules.required_fields || []).filter((f) => standard.indexOf(f) < 0);
    const recommended = (cfg.rules.recommended_fields || []).filter((f) => standard.indexOf(f) < 0);
    $("rulesFields").querySelectorAll("tr").forEach((tr) => {
      const picked = tr.querySelector("input:checked");
      if (!picked) return;
      if (picked.value === "must") required.push(tr.dataset.field);
      else if (picked.value === "nice") recommended.push(tr.dataset.field);
    });
    const tol = parseFloat(String($("tolerance").value).replace(",", "."));
    setStatus(status, t("saving"));
    try {
      cfg = await patchConfig({
        rules: {
          required_fields: required,
          recommended_fields: recommended,
          duplicate_check: $("dupCheck").value,
          check_line_items: $("lineCheck").checked,
          total_tolerance: isNaN(tol) || tol < 0 ? 0 : tol,
          vat_rates: vatRates,
        },
      });
      renderRules();
      dirty.rules = false;
      setStatus(status, t("saved_ok"), "ok");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  // ── Connections (webhook) ─────────────────────────────────────────────
  function renderConnections() {
    const it = cfg.integrations;
    $("whUrl").value = it.webhook_url || "";
    $("whSecret").value = "";
    $("whSecret").placeholder = it.webhook_secret_set ? t("cz_key_saved_ph") : "";
    $("whSecretRemoveBtn").hidden = !it.webhook_secret_set;
    const box = $("whEvents");
    box.innerHTML = "";
    (cfg.webhook_events || ["approved", "rejected", "processed"]).forEach((ev) => {
      const label = document.createElement("label");
      label.className = "check";
      const checked = (it.webhook_events || []).indexOf(ev) >= 0 ? " checked" : "";
      label.innerHTML = `<input type="checkbox" value="${escapeHtml(ev)}"${checked} /> ` +
        `<span>${escapeHtml(EVENT_LABELS[ev] ? t(EVENT_LABELS[ev]) : ev)}</span>`;
      box.appendChild(label);
    });
  }

  $("saveWhBtn").addEventListener("click", () => busy($("saveWhBtn"), async () => {
    const status = $("whStatus");
    const url = $("whUrl").value.trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      setStatus(status, t("cz_bad_url"), "bad");
      return;
    }
    const data = {
      webhook_url: url,
      webhook_events: Array.from($("whEvents").querySelectorAll("input:checked")).map((i) => i.value),
    };
    const secret = $("whSecret").value.trim();
    if (secret) data.webhook_secret = secret; // empty = keep the saved secret
    setStatus(status, t("saving"));
    try {
      cfg = await patchConfig({ integrations: data });
      renderConnections();
      dirty.connections = false;
      setStatus(status, t("saved_ok"), "ok");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  $("testWhBtn").addEventListener("click", () => busy($("testWhBtn"), async () => {
    const status = $("whStatus");
    setStatus(status, t("cz_sending"));
    try {
      const res = await api("/config/test-webhook", { method: "POST" });
      setStatus(status, res.message || (res.ok ? "OK" : "Failed"), res.ok ? "ok" : "bad");
    } catch (err) {
      setStatus(status, err.message, "bad");
    }
  }));

  $("whSecretRemoveBtn").addEventListener("click", () => {
    if (!confirm(t("cz_confirm_remove_secret"))) return;
    busy($("whSecretRemoveBtn"), async () => {
      const status = $("whStatus");
      try {
        cfg = await patchConfig({ integrations: { webhook_secret: "" } });
        renderConnections();
        setStatus(status, t("cz_secret_removed"), "ok");
      } catch (err) {
        setStatus(status, err.message, "bad");
      }
    });
  });

  // ── Start ─────────────────────────────────────────────────────────────
  async function init() {
    let me;
    try {
      me = await api("/users/me");
    } catch (err) {
      $("loadError").textContent = err.message;
      $("loadError").hidden = false;
      return;
    }
    if (!me.is_admin) {
      $("adminGate").hidden = false;
      return;
    }
    try {
      cfg = await api("/config");
    } catch (err) {
      $("loadError").textContent = t("cz_load_failed") + " " + err.message;
      $("loadError").hidden = false;
      return;
    }
    renderLook();
    renderAi();
    renderRules();
    renderConnections();
    TABS.forEach((t) => { dirty[t] = false; });
    $("czContent").hidden = false;
    showTab(window.location.hash.replace("#", ""));
  }

  init();
})();
