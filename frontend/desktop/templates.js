const templatesList = document.getElementById("templatesList");
const templateSearch = document.getElementById("templateSearch");

let currentUser = null;

// Fields a non-technical user can configure, with the i18n keys for their
// display name and the little "what to type" hint.
const SIMPLE_FIELDS = [
  { key: "invoice_number", name: "f_invoice_number", hint: "tmpl_hint_invoice_number" },
  { key: "invoice_date",   name: "f_invoice_date",   hint: "tmpl_hint_invoice_date" },
  { key: "total_amount",   name: "f_total_amount",   hint: "tmpl_hint_total_amount" },
  { key: "vat_amount",     name: "f_vat_amount",     hint: "tmpl_hint_vat_amount" },
  { key: "currency",       name: "f_currency",       hint: "tmpl_hint_currency" },
];

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, { credentials: "include", ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(formatErrorDetail(body.detail) || `Request failed (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

function formatErrorDetail(detail) {
  if (!detail) return "";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => (typeof e === "string" ? e : e.msg || JSON.stringify(e))).join("; ");
  }
  return JSON.stringify(detail);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function loadTemplates() {
  if (!currentUser) {
    try { currentUser = await api("/users/me"); } catch { currentUser = {}; }
  }
  let templateList;
  try {
    templateList = await api("/templates");
  } catch (err) {
    // Most commonly a View-less account landing here — without this the
    // page just went blank forever with a silent console error.
    templatesList.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    return;
  }
  templatesList.innerHTML = "";
  if (templateList.length === 0) {
    templatesList.innerHTML = `<div class="empty-state">${t("no_templates")}</div>`;
    return;
  }
  for (const tmpl of templateList) templatesList.appendChild(buildCard(tmpl));
  applyFilter();
}

function applyFilter() {
  const q = (templateSearch?.value || "").trim().toLowerCase();
  let anyVisible = false;
  templatesList.querySelectorAll(".template-card").forEach((c) => {
    const match = !q || c.dataset.vendor.includes(q);
    c.style.display = match ? "" : "none";
    if (match) anyVisible = true;
  });
  let noResult = templatesList.querySelector(".tmpl-no-result");
  if (!anyVisible && q) {
    if (!noResult) {
      noResult = document.createElement("div");
      noResult.className = "empty-state tmpl-no-result";
      noResult.textContent = t("tmpl_no_match");
      templatesList.appendChild(noResult);
    }
  } else if (noResult) {
    noResult.remove();
  }
}

if (templateSearch) templateSearch.addEventListener("input", applyFilter);

function buildCard(tmpl) {
  const data = tmpl.template || {};
  const patterns = data.patterns || {};
  const labels = data.field_labels || {};
  const recognize = (data.anchors && data.anchors[0]) || tmpl.vendor_name;
  const isAdmin = !!currentUser?.is_admin;

  const card = document.createElement("div");
  card.className = "template-card";
  card.dataset.vendor = (tmpl.vendor_name || "").toLowerCase();

  const configuredCount = SIMPLE_FIELDS.filter(
    (f) => Object.prototype.hasOwnProperty.call(patterns, f.key)
  ).length;

  const fieldsHtml = SIMPLE_FIELDS.map((f) => {
    const configured = Object.prototype.hasOwnProperty.call(patterns, f.key);
    const label = labels[f.key] || "";
    const statusChip = configured
      ? `<span class="tmpl-chip on">✓ ${t("tmpl_status_set")}</span>`
      : `<span class="tmpl-chip off">${t("tmpl_status_unset")}</span>`;
    return `
      <div class="tmpl-field">
        <div class="tmpl-field-head">
          <span class="tmpl-field-name">${t(f.name)}</span>
          ${statusChip}
        </div>
        <input type="text" class="tmpl-keyword" data-field="${f.key}"
               value="${escapeHtml(label)}" data-original="${escapeHtml(label)}"
               placeholder="${t("tmpl_keyword_ph")}" ${isAdmin ? "" : "disabled"} />
        <div class="tmpl-field-hint">${t(f.hint)}</div>
      </div>`;
  }).join("");

  // Only admins can edit templates now — everyone with View still sees the
  // full card, just without any editable/action controls.
  const actionsHtml = isAdmin
    ? `
      <div class="tmpl-actions">
        <span class="tmpl-msg"></span>
        <button class="approve tmpl-save-btn">${t("save")}</button>
        <button class="reject delete-template-btn">${t("delete")}</button>
      </div>

      <button class="tmpl-advanced-toggle" type="button">${t("tmpl_advanced")}</button>
      <div class="tmpl-advanced" hidden>
        <textarea class="template-json" rows="6">${escapeHtml(JSON.stringify(data, null, 2))}</textarea>
        <button class="approve save-raw-btn">${t("save")}</button>
      </div>`
    : `<div class="tmpl-readonly-note">🔒 ${t("tmpl_admin_only")}</div>`;

  card.innerHTML = `
    <button class="tmpl-card-header" type="button" aria-expanded="false">
      <span class="tmpl-card-title">${escapeHtml(tmpl.vendor_name)}</span>
      <span class="tmpl-card-right">
        <span class="tmpl-card-sub">${configuredCount}/${SIMPLE_FIELDS.length} ${t("tmpl_status_set")}</span>
        <span class="tmpl-chevron">⌄</span>
      </span>
    </button>

    <div class="tmpl-card-body" hidden>
      <div class="tmpl-name-edit">
        <label>${t("tmpl_supplier_name")}</label>
        <input type="text" class="tmpl-vendor-name" value="${escapeHtml(tmpl.vendor_name)}" ${isAdmin ? "" : "disabled"} />
        <span class="template-updated">${t("updated")} ${new Date(tmpl.updated_at).toLocaleString()}</span>
      </div>

      <div class="tmpl-recognize">
        <label>${t("tmpl_recognize_label")}</label>
        <input type="text" class="tmpl-recognize-input" value="${escapeHtml(recognize)}" ${isAdmin ? "" : "disabled"} />
        <div class="tmpl-field-hint">${t("tmpl_recognize_hint")}</div>
      </div>

      <div class="tmpl-fields-grid">${fieldsHtml}</div>

      ${actionsHtml}
    </div>
  `;

  // Collapse / expand
  const header = card.querySelector(".tmpl-card-header");
  const body = card.querySelector(".tmpl-card-body");
  const chevron = card.querySelector(".tmpl-chevron");
  header.addEventListener("click", () => {
    const willOpen = body.hidden;
    body.hidden = !willOpen;
    chevron.textContent = willOpen ? "⌃" : "⌄";
    header.classList.toggle("open", willOpen);
    header.setAttribute("aria-expanded", String(willOpen));
  });

  if (isAdmin) {
    const msg = card.querySelector(".tmpl-msg");

    card.querySelector(".tmpl-save-btn").addEventListener("click", async () => {
      const field_labels = {};
      card.querySelectorAll(".tmpl-keyword").forEach((inp) => {
        if (inp.value.trim() !== (inp.dataset.original || "").trim()) {
          field_labels[inp.dataset.field] = inp.value.trim();
        }
      });
      msg.textContent = "";
      try {
        await api(`/templates/${tmpl.id}/simple`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vendor_name: card.querySelector(".tmpl-vendor-name").value.trim(),
            recognize_text: card.querySelector(".tmpl-recognize-input").value.trim(),
            field_labels,
          }),
        });
        msg.className = "tmpl-msg ok";
        msg.textContent = t("tmpl_saved");
        loadTemplates();
      } catch (err) {
        msg.className = "tmpl-msg err";
        msg.textContent = err.message;
      }
    });

    card.querySelector(".delete-template-btn").addEventListener("click", async () => {
      if (!confirm(t("confirm_delete_template", { vendor: tmpl.vendor_name }))) return;
      try {
        await api(`/templates/${tmpl.id}`, { method: "DELETE" });
        loadTemplates();
      } catch (err) {
        alert(err.message);
      }
    });

    const advToggle = card.querySelector(".tmpl-advanced-toggle");
    const advPanel = card.querySelector(".tmpl-advanced");
    advToggle.addEventListener("click", () => { advPanel.hidden = !advPanel.hidden; });

    card.querySelector(".save-raw-btn").addEventListener("click", async () => {
      let parsed;
      try {
        parsed = JSON.parse(card.querySelector(".template-json").value);
      } catch {
        msg.className = "tmpl-msg err";
        msg.textContent = t("invalid_json");
        return;
      }
      try {
        await api(`/templates/${tmpl.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ template: parsed }),
        });
        loadTemplates();
      } catch (err) {
        msg.className = "tmpl-msg err";
        msg.textContent = err.message;
      }
    });
  }

  return card;
}

loadTemplates();
