const usersList = document.getElementById("usersList");
const newUserForm = document.getElementById("newUserForm");
const addAccountBtn = document.getElementById("addAccountBtn");
const cancelAddAccountBtn = document.getElementById("cancelAddAccountBtn");
const adminGate = document.getElementById("adminGate");
const adminContent = document.getElementById("adminContent");

let currentUser = null;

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
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Wraps a password <input> with a show/hide eye toggle so admins can check
// what they typed before submitting, instead of typing blind.
function addPasswordToggle(input) {
  const wrap = document.createElement("span");
  wrap.className = "pw-toggle-wrap";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "pw-toggle-btn";
  btn.textContent = "👁";
  btn.setAttribute("aria-label", t("show_password"));
  btn.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "🙈" : "👁";
    btn.setAttribute("aria-label", show ? t("hide_password") : t("show_password"));
  });
  wrap.appendChild(btn);
}

// ─── Permission tiers ────────────────────────────────────────────────────────
// Tier 1: View — Tier 2: Approve & Delete (requires View) — Tier 3: Admin
// (requires Approve & Delete, and transitively View). Checking a tier grants
// everything below it; unchecking a tier revokes everything above it, since a
// higher tier is meaningless without the ones under it.
//
// `changedKey` is whichever box the user just toggled ("is_admin",
// "approve_delete", or "can_view"). Mutates the checkbox DOM to reflect the
// cascade and returns the extra fields (beyond the one the caller already
// knows about) that need to go in the same PATCH/create request.
function cascadeTiers(changedKey, adminBox, approveDeleteBox, viewBox) {
  const extra = {};
  if (changedKey === "is_admin") {
    if (adminBox.checked) {
      if (!approveDeleteBox.checked) {
        approveDeleteBox.checked = true;
        Object.assign(extra, { can_approve: true, can_correct: true, can_delete: true });
      }
      if (!viewBox.checked) {
        viewBox.checked = true;
        extra.can_view = true;
      }
    }
    // Removing Admin doesn't touch what's below it.
  } else if (changedKey === "approve_delete") {
    if (approveDeleteBox.checked) {
      if (!viewBox.checked) {
        viewBox.checked = true;
        extra.can_view = true;
      }
    } else if (adminBox.checked) {
      adminBox.checked = false;
      extra.is_admin = false;
    }
  } else if (changedKey === "can_view") {
    if (!viewBox.checked) {
      if (approveDeleteBox.checked) {
        approveDeleteBox.checked = false;
        Object.assign(extra, { can_approve: false, can_correct: false, can_delete: false });
      }
      if (adminBox.checked) {
        adminBox.checked = false;
        extra.is_admin = false;
      }
    }
  }
  return extra;
}

// ─── Add account ────────────────────────────────────────────────────────────

const newIsAdmin = document.getElementById("newIsAdmin");
const newCanApproveDelete = document.getElementById("newCanApproveDelete");
const newCanView = document.getElementById("newCanView");

addPasswordToggle(document.getElementById("newPassword"));

addAccountBtn.addEventListener("click", () => {
  newUserForm.hidden = false;
  addAccountBtn.hidden = true;
  document.getElementById("newUsername").focus();
});

function closeAddAccountForm() {
  newUserForm.hidden = true;
  addAccountBtn.hidden = false;
  newUserForm.reset();
  newCanView.checked = true;
}

cancelAddAccountBtn.addEventListener("click", closeAddAccountForm);

newIsAdmin.addEventListener("change", () => cascadeTiers("is_admin", newIsAdmin, newCanApproveDelete, newCanView));
newCanApproveDelete.addEventListener("change", () => cascadeTiers("approve_delete", newIsAdmin, newCanApproveDelete, newCanView));
newCanView.addEventListener("change", () => cascadeTiers("can_view", newIsAdmin, newCanApproveDelete, newCanView));

newUserForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const approveDelete = newCanApproveDelete.checked;
  try {
    await api("/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("newUsername").value,
        password: document.getElementById("newPassword").value,
        is_admin: newIsAdmin.checked,
        can_view: newCanView.checked,
        can_approve: approveDelete,
        can_correct: approveDelete,
        can_delete: approveDelete,
      }),
    });
  } catch (err) {
    alert(err.message);
    return;
  }
  closeAddAccountForm();
  loadUsers();
});

// ─── Accounts list ───────────────────────────────────────────────────────────

function roleSummary(user) {
  if (user.is_admin) return t("th_admin");
  const parts = [];
  if (user.can_approve && user.can_correct && user.can_delete) parts.push(t("th_approve_delete"));
  if (user.can_view) parts.push(t("th_view"));
  return parts.length ? parts.join(" · ") : t("no_permissions");
}

async function loadUsers() {
  const userList = await api("/users");
  usersList.innerHTML = "";
  for (const user of userList) usersList.appendChild(buildUserCard(user));
}

function buildUserCard(user) {
  const card = document.createElement("div");
  card.className = "acct-card";

  const star = user.is_protected
    ? ` <span class="acct-star" title="${t("protected_account")}">★</span>`
    : "";
  // A protected account keeps full access permanently — lock all three tiers.
  const lockTiers = user.is_protected;
  // A regular admin can't touch another admin's account at all — only a
  // protected (star) admin can, or the admin editing their own account.
  const otherAdminLock = !currentUser.is_protected && user.is_admin && user.id !== currentUser.id;
  const anyLock = lockTiers || otherAdminLock;
  // Only a protected account can hand the star to someone else.
  const canGrantStar = currentUser.is_protected;

  const lockNotice = otherAdminLock
    ? `<div class="acct-lock-notice">🔒 ${t("admin_locked_notice")}</div>`
    : "";

  const starToggleHtml = canGrantStar
    ? `
        <div class="acct-toggle-item acct-toggle-star">
          <span>★ ${t("th_protected")}</span>
          <label class="toggle-switch">
            <input type="checkbox" data-perm="is_protected" ${user.is_protected ? "checked" : ""} />
            <span class="slider"></span>
          </label>
        </div>`
    : "";

  card.innerHTML = `
    <button class="acct-card-header" type="button" aria-expanded="false">
      <span class="acct-card-title">${escapeHtml(user.username)}${star}</span>
      <span class="acct-card-right">
        <span class="acct-card-sub">${roleSummary(user)}</span>
        <span class="acct-chevron">⌄</span>
      </span>
    </button>

    <div class="acct-card-body" hidden>
      ${lockNotice}
      <div class="acct-field-row">
        <label>${t("ph_username")}</label>
        <input type="text" class="user-username-input" value="${escapeHtml(user.username)}"
               data-original="${escapeHtml(user.username)}" ${user.is_protected || otherAdminLock ? "disabled" : ""} />
      </div>

      <div class="acct-field-row">
        <label>${t("telegram_id_label")}</label>
        <input type="text" inputmode="numeric" class="user-telegram-input"
               value="${user.telegram_id ?? ""}" data-original="${user.telegram_id ?? ""}"
               placeholder="${t("telegram_id_ph")}" ${otherAdminLock ? "disabled" : ""} />
      </div>
      <div class="acct-field-hint">${t("telegram_id_hint")}</div>

      <div class="acct-toggles-grid">
        <div class="acct-toggle-item">
          <span>${t("th_admin")}</span>
          <label class="toggle-switch">
            <input type="checkbox" data-perm="is_admin" ${user.is_admin ? "checked" : ""} ${anyLock ? "disabled" : ""} />
            <span class="slider"></span>
          </label>
        </div>
        <div class="acct-toggle-item">
          <span>${t("th_approve_delete")}</span>
          <label class="toggle-switch">
            <input type="checkbox" data-perm="approve_delete" ${user.can_approve && user.can_correct && user.can_delete ? "checked" : ""} ${anyLock ? "disabled" : ""} />
            <span class="slider"></span>
          </label>
        </div>
        <div class="acct-toggle-item">
          <span>${t("th_view")}</span>
          <label class="toggle-switch">
            <input type="checkbox" data-perm="can_view" ${user.can_view ? "checked" : ""} ${anyLock ? "disabled" : ""} />
            <span class="slider"></span>
          </label>
        </div>
        ${starToggleHtml}
      </div>

      <div class="acct-password-row">
        <button class="delete-invoice change-password-btn" type="button" ${otherAdminLock ? "disabled" : ""}>${t("change_password")}</button>
        <div class="password-inline" hidden>
          <input type="password" class="new-password-input" placeholder="${t("ph_new_password")}" />
          <button class="approve confirm-password-btn" type="button">${t("save")}</button>
          <button class="delete-invoice cancel-password-btn" type="button">${t("cancel")}</button>
        </div>
        <span class="user-row-msg"></span>
      </div>

      <div class="acct-card-footer">
        <button class="reject delete-user-btn" ${user.is_protected || otherAdminLock ? "disabled" : ""}>${t("delete_account")}</button>
      </div>
    </div>
  `;

  // Collapse / expand
  const header = card.querySelector(".acct-card-header");
  const body = card.querySelector(".acct-card-body");
  const chevron = card.querySelector(".acct-chevron");
  header.addEventListener("click", () => {
    const willOpen = body.hidden;
    body.hidden = !willOpen;
    chevron.textContent = willOpen ? "⌃" : "⌄";
    header.classList.toggle("open", willOpen);
    header.setAttribute("aria-expanded", String(willOpen));
  });

  // Username edit
  const usernameInput = card.querySelector(".user-username-input");
  usernameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") usernameInput.blur();
    if (e.key === "Escape") { usernameInput.value = usernameInput.dataset.original; usernameInput.blur(); }
  });
  usernameInput.addEventListener("blur", async () => {
    const newValue = usernameInput.value.trim();
    const original = usernameInput.dataset.original;
    if (newValue === original) return;
    if (!newValue) { usernameInput.value = original; return; }
    try {
      await api(`/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: newValue }),
      });
      usernameInput.dataset.original = newValue;
      card.querySelector(".acct-card-title").innerHTML = `${escapeHtml(newValue)}${star}`;
    } catch (err) {
      alert(err.message);
      usernameInput.value = original;
    }
  });

  // Telegram ID — pasted in from what the person gets back from the bot's
  // /whoami command. Blank clears the link (bot falls back to its own login).
  const telegramInput = card.querySelector(".user-telegram-input");
  telegramInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") telegramInput.blur();
    if (e.key === "Escape") { telegramInput.value = telegramInput.dataset.original; telegramInput.blur(); }
  });
  telegramInput.addEventListener("blur", async () => {
    const raw = telegramInput.value.trim();
    const original = telegramInput.dataset.original;
    if (raw === original) return;
    if (raw && !/^\d+$/.test(raw)) {
      alert(t("telegram_id_invalid"));
      telegramInput.value = original;
      return;
    }
    try {
      await api(`/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegram_id: raw ? Number(raw) : null }),
      });
      telegramInput.dataset.original = raw;
    } catch (err) {
      alert(err.message);
      telegramInput.value = original;
    }
  });

  // Permission toggles (tiered: see cascadeTiers above)
  const adminBox = card.querySelector('input[data-perm="is_admin"]');
  const approveDeleteBox = card.querySelector('input[data-perm="approve_delete"]');
  const viewBox = card.querySelector('input[data-perm="can_view"]');

  [adminBox, approveDeleteBox, viewBox].forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      let body;
      if (checkbox.dataset.perm === "approve_delete") {
        body = { can_approve: checkbox.checked, can_correct: checkbox.checked, can_delete: checkbox.checked };
      } else if (checkbox.dataset.perm === "is_admin") {
        body = { is_admin: checkbox.checked };
      } else {
        body = { can_view: checkbox.checked };
      }
      Object.assign(body, cascadeTiers(checkbox.dataset.perm, adminBox, approveDeleteBox, viewBox));

      api(`/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(() => {
        card.querySelector(".acct-card-sub").textContent = roleSummary({
          ...user,
          is_admin: adminBox.checked,
          can_approve: approveDeleteBox.checked,
          can_correct: approveDeleteBox.checked,
          can_delete: approveDeleteBox.checked,
          can_view: viewBox.checked,
        });
      }).catch((err) => {
        alert(err.message);
        loadUsers();
      });
    });
  });

  // Star (protected) toggle — granting/revoking changes what the other toggles
  // can do, so just reload the whole list to reflect the new locked state.
  const starBox = card.querySelector('input[data-perm="is_protected"]');
  if (starBox) {
    starBox.addEventListener("change", async () => {
      try {
        await api(`/users/${user.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_protected: starBox.checked }),
        });
        loadUsers();
      } catch (err) {
        alert(err.message);
        starBox.checked = !starBox.checked;
      }
    });
  }

  // Change password
  const rowMsg = card.querySelector(".user-row-msg");
  const changePasswordBtn = card.querySelector(".change-password-btn");
  const passwordInline = card.querySelector(".password-inline");
  const newPasswordInput = card.querySelector(".new-password-input");
  addPasswordToggle(newPasswordInput);

  changePasswordBtn.addEventListener("click", () => {
    changePasswordBtn.hidden = true;
    passwordInline.hidden = false;
    newPasswordInput.focus();
  });
  card.querySelector(".cancel-password-btn").addEventListener("click", () => {
    newPasswordInput.value = "";
    passwordInline.hidden = true;
    changePasswordBtn.hidden = false;
  });
  card.querySelector(".confirm-password-btn").addEventListener("click", async () => {
    const newPassword = newPasswordInput.value;
    if (!newPassword) return;
    try {
      await api(`/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      newPasswordInput.value = "";
      passwordInline.hidden = true;
      changePasswordBtn.hidden = false;
      rowMsg.textContent = t("password_changed");
      setTimeout(() => { rowMsg.textContent = ""; }, 3000);
    } catch (err) {
      alert(err.message);
    }
  });
  newPasswordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") card.querySelector(".confirm-password-btn").click();
    if (e.key === "Escape") card.querySelector(".cancel-password-btn").click();
  });

  // Delete account
  card.querySelector(".delete-user-btn").addEventListener("click", async () => {
    if (!confirm(t("confirm_delete_account", { username: user.username }))) return;
    try {
      await api(`/users/${user.id}`, { method: "DELETE" });
      loadUsers();
    } catch (err) {
      alert(err.message);
    }
  });

  return card;
}

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  try {
    const me = await api("/users/me");
    if (!me.is_admin) {
      adminGate.hidden = false;
      return;
    }
    currentUser = me;
  } catch {
    adminGate.hidden = false;
    return;
  }
  adminContent.hidden = false;
  loadUsers();
}

init();
