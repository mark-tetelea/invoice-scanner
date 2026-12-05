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

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let currentSettings = null;
let currentPersonalCodes = [];

async function loadSettings() {
  currentSettings = await api("/settings");
  renderSettings();
}

function renderSettings() {
  const s = currentSettings;
  document.getElementById("autoApproveToggle").checked = s.auto_approve_enabled;
  document.getElementById("autoApproveThreshold").value = Math.round((s.auto_approve_threshold || 0.92) * 100);
  document.getElementById("restrictToUploaderToggle").checked = !!s.restrict_actions_to_uploader;
  renderRejectionCodes(s.rejection_codes || []);
  renderCustomFields(s.custom_fields || []);
}

function renderRejectionCodes(codes) {
  const list = document.getElementById("rejectionCodesList");
  list.innerHTML = "";
  codes.forEach((code, i) => {
    const pill = document.createElement("div");
    pill.className = "tag-pill";
    pill.innerHTML = `<span>${escapeHtml(code)}</span><button title="${t("remove")}" data-index="${i}">✕</button>`;
    pill.querySelector("button").addEventListener("click", async () => {
      const updated = [...(currentSettings.rejection_codes || [])];
      updated.splice(i, 1);
      await patchSettings({ rejection_codes: updated });
    });
    list.appendChild(pill);
  });
}

function renderMyRejectionCodes(codes) {
  const list = document.getElementById("myRejectionCodesList");
  list.innerHTML = "";
  codes.forEach((code, i) => {
    const pill = document.createElement("div");
    pill.className = "tag-pill";
    pill.innerHTML = `<span>${escapeHtml(code)}</span><button title="${t("remove")}" data-index="${i}">✕</button>`;
    pill.querySelector("button").addEventListener("click", async () => {
      const updated = [...currentPersonalCodes];
      updated.splice(i, 1);
      await patchMyRejectionCodes(updated);
    });
    list.appendChild(pill);
  });
}

async function patchMyRejectionCodes(updated) {
  const me = await api("/users/me/rejection-codes", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ personal_rejection_codes: updated }),
  });
  currentPersonalCodes = me.personal_rejection_codes || [];
  renderMyRejectionCodes(currentPersonalCodes);
}

function renderCustomFields(fields) {
  const list = document.getElementById("customFieldsList");
  list.innerHTML = "";
  fields.forEach((cf, i) => {
    const row = document.createElement("div");
    row.className = "custom-field-row";
    row.innerHTML = `
      <input class="field-name" type="text" value="${escapeHtml(cf.name)}" data-idx="${i}" data-key="name" />
      <input type="text" value="${escapeHtml(cf.description)}" data-idx="${i}" data-key="description" placeholder="${t("llm_description_ph_short")}" />
      <button title="${t("remove")}" aria-label="${t("remove")}" data-index="${i}">✕</button>
    `;
    row.querySelector("button").addEventListener("click", async () => {
      const updated = [...(currentSettings.custom_fields || [])];
      updated.splice(i, 1);
      await patchSettings({ custom_fields: updated });
    });
    row.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("blur", async () => {
        const updated = (currentSettings.custom_fields || []).map((f, idx) =>
          idx === parseInt(inp.dataset.idx) ? { ...f, [inp.dataset.key]: inp.value } : f
        );
        await patchSettings({ custom_fields: updated });
      });
    });
    list.appendChild(row);
  });
}

async function patchSettings(partial) {
  currentSettings = await api("/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(partial),
  });
  renderSettings();
}

document.getElementById("saveAutoApproveBtn").addEventListener("click", async () => {
  const enabled = document.getElementById("autoApproveToggle").checked;
  const pct = parseInt(document.getElementById("autoApproveThreshold").value);
  if (isNaN(pct) || pct < 0 || pct > 100) {
    alert(t("threshold_range"));
    return;
  }
  await patchSettings({ auto_approve_enabled: enabled, auto_approve_threshold: pct / 100 });
  alert(t("auto_approve_saved"));
});

document.getElementById("restrictToUploaderToggle").addEventListener("change", async (e) => {
  await patchSettings({ restrict_actions_to_uploader: e.target.checked });
});

document.getElementById("addRejectionCodeBtn").addEventListener("click", async () => {
  const input = document.getElementById("newRejectionCode");
  const code = input.value.trim();
  if (!code) return;
  const updated = [...(currentSettings.rejection_codes || []), code];
  await patchSettings({ rejection_codes: updated });
  input.value = "";
});

document.getElementById("newRejectionCode").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("addRejectionCodeBtn").click();
});

document.getElementById("addMyRejectionCodeBtn").addEventListener("click", async () => {
  const input = document.getElementById("newMyRejectionCode");
  const code = input.value.trim();
  if (!code) return;
  await patchMyRejectionCodes([...currentPersonalCodes, code]);
  input.value = "";
});

document.getElementById("newMyRejectionCode").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("addMyRejectionCodeBtn").click();
});

document.getElementById("addCustomFieldBtn").addEventListener("click", async () => {
  const nameInput = document.getElementById("newCfName");
  const descInput = document.getElementById("newCfDesc");
  // Restricted to alnum/underscore since this becomes an HTML attribute value
  // (data-field) verbatim wherever the invoice review panel renders it.
  const name = nameInput.value.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
  const description = descInput.value.trim();
  if (!name || !description) {
    alert(t("name_desc_required"));
    return;
  }
  const updated = [...(currentSettings.custom_fields || []), { name, description }];
  await patchSettings({ custom_fields: updated });
  nameInput.value = "";
  descInput.value = "";
});

function permissionSummary(user) {
  if (user.is_admin) return t("th_admin");
  const parts = [];
  if (user.can_approve && user.can_correct && user.can_delete) parts.push(t("th_approve_delete"));
  if (user.can_view) parts.push(t("th_view"));
  return parts.length ? parts.join(" · ") : t("no_permissions");
}

async function init() {
  const me = await api("/users/me");
  document.getElementById("accountUsername").textContent = me.username;
  document.getElementById("accountPermissions").textContent = permissionSummary(me);

  // Auto-approve / rejection codes / custom fields all change behavior for
  // every invoice and every user — only show them to accounts that can
  // actually save them (Approve & Delete, or Admin, which bypasses the check).
  // My rejection codes lives in the same section since only accounts that can
  // reject an invoice in the first place have any use for a rejection code.
  if (me.is_admin || me.can_approve) {
    document.getElementById("approveOnlySettings").hidden = false;
    currentPersonalCodes = me.personal_rejection_codes || [];
    renderMyRejectionCodes(currentPersonalCodes);
    loadSettings();
  }
}

init();

document.getElementById("logoutBtn").addEventListener("click", () => {
  window.location.href = "/api/logout";
});
