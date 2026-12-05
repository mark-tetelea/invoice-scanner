let currentUser = null;
let appSettings = {};
let capturedFiles = [];
let queueTab = "pending";
let previousScreen = "screenCapture";

// Settings' "restrict to uploader" — deliberately no admin bypass (a stricter
// lock than the normal permission tiers). An invoice with no recorded
// uploader isn't restricted, since there's no identity to compare against.
function isLockedToOthers(invoice) {
  if (!appSettings.restrict_actions_to_uploader) return false;
  if (!invoice.uploaded_by) return false;
  return invoice.uploaded_by !== currentUser?.username;
}

// ─── Credentials (stored in localStorage) ────────────────────────────────────

function savedCreds() {
  const u = localStorage.getItem("inv_user");
  const p = localStorage.getItem("inv_pass");
  return u && p ? btoa(u + ":" + p) : null;
}

function clearCreds() {
  localStorage.removeItem("inv_user");
  localStorage.removeItem("inv_pass");
}

// ─── API ──────────────────────────────────────────────────────────────────────

async function api(path, options = {}) {
  const creds = savedCreds();
  const headers = { ...(options.headers || {}) };
  if (creds) headers["Authorization"] = "Basic " + creds;
  const res = await fetch(`/api${path}`, { ...options, headers });
  if (!res.ok) {
    if (res.status === 401) { showLogin(); throw new Error("Not authenticated"); }
    const body = await res.json().catch(() => ({}));
    const detail = body.detail;
    const msg = typeof detail === "string" ? detail : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

// Money amounts always with 2 decimals (the API sends 1366.8 for 1366.80).
function fmtAmount(value) {
  const n = Number(value);
  return value === null || value === undefined || value === "" || !Number.isFinite(n) ? value : n.toFixed(2);
}

function escapeHtml(str) {
  if (str == null) return "—";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Compact "5m ago" / "2h ago" style timestamp, falling back to a plain date
// once it's old enough that the exact day matters more than the exact minute.
function formatRelativeTime(iso) {
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return t("time_just_now");
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return t("time_min_ago", { n: diffMin });
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return t("time_hours_ago", { n: diffHr });
  const diffDay = Math.round(diffHr / 24);
  if (diffDay === 1) return t("time_yesterday");
  if (diffDay < 7) return t("time_days_ago", { n: diffDay });
  return new Date(iso).toLocaleDateString();
}

function uploadMetaHtml(invoice) {
  if (!invoice.uploaded_by) return "";
  return `<div class="upload-meta">👤 ${escapeHtml(invoice.uploaded_by)} · ${formatRelativeTime(invoice.created_at)}</div>`;
}

// ─── Screen management ────────────────────────────────────────────────────────

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => { s.hidden = true; });
  document.getElementById(id).hidden = false;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.screen === id);
  });
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.screen;
    if (target === "screenQueue") loadQueue();
    showScreen(target);
  });
});

// ─── Login / logout ───────────────────────────────────────────────────────────

function showLogin() {
  currentUser = null;
  document.getElementById("loginScreen").hidden = false;
  document.getElementById("usernameLabel").textContent = "";
}

function hideLogin() {
  document.getElementById("loginScreen").hidden = true;
}

document.getElementById("loginBtn").addEventListener("click", async () => {
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  errEl.hidden = true;
  if (!username || !password) return;

  localStorage.setItem("inv_user", username);
  localStorage.setItem("inv_pass", password);

  const btn = document.getElementById("loginBtn");
  const originalLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = t("logging_in");
  try {
    currentUser = await api("/users/me");
    document.getElementById("usernameLabel").textContent = currentUser.username;
    document.getElementById("sheetUsername").textContent = currentUser.username;
    try { appSettings = await api("/settings"); } catch {}
    hideLogin();
    loadPendingBadge();
  } catch {
    clearCreds();
    errEl.textContent = t("wrong_credentials");
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

document.getElementById("loginPassword").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("loginBtn").click();
});

// ─── Settings sheet ───────────────────────────────────────────────────────────

function openSettings() { document.getElementById("settingsSheet").hidden = false; }
function closeSettings() { document.getElementById("settingsSheet").hidden = true; }

document.getElementById("settingsBtn").addEventListener("click", openSettings);
document.getElementById("sheetBackdrop").addEventListener("click", closeSettings);
document.getElementById("logoutBtn").addEventListener("click", () => {
  clearCreds();
  closeSettings();
  showLogin();
});

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  if (!savedCreds()) { showLogin(); return; }
  try {
    currentUser = await api("/users/me");
    document.getElementById("usernameLabel").textContent = currentUser.username;
    document.getElementById("sheetUsername").textContent = currentUser.username;
  } catch {
    clearCreds();
    showLogin();
    return;
  }
  try {
    appSettings = await api("/settings");
  } catch {
    // non-fatal: keep defaults (no restriction) if this fails
  }
  loadPendingBadge();
}

async function loadPendingBadge() {
  try {
    const list = await api("/invoices?status=processing&status=pending&sort_by=created_at&order=desc");
    const badge = document.getElementById("pendingBadge");
    badge.textContent = list.length;
    badge.hidden = list.length === 0;
  } catch {}
}

// ─── Capture screen ───────────────────────────────────────────────────────────

const fileInput    = document.getElementById("fileInput");
const galleryInput = document.getElementById("galleryInput");
const captureIdle  = document.getElementById("captureIdle");
const captureReview = document.getElementById("captureReview");
const pagesStrip   = document.getElementById("pagesStrip");
const retakeBtn    = document.getElementById("retakeBtn");
const addPageBtn   = document.getElementById("addPageBtn");
const uploadBtn    = document.getElementById("uploadBtn");
const extractionCard = document.getElementById("extractionCard");
const captureStatus  = document.getElementById("captureStatus");

function onFilesAdded(files) {
  if (!files.length) return;
  for (const f of files) capturedFiles.push(f);
  renderThumbs();
  captureIdle.hidden = true;
  captureReview.hidden = false;
  extractionCard.hidden = true;
  captureStatus.hidden = true;
}

fileInput.addEventListener("change",    () => { onFilesAdded(Array.from(fileInput.files));    fileInput.value = ""; });
galleryInput.addEventListener("change", () => { onFilesAdded(Array.from(galleryInput.files)); galleryInput.value = ""; });

// Object URLs created for page thumbnails — must be revoked whenever the strip
// is cleared, or every "+ Page" tap leaks another one for the life of the tab.
let _thumbObjectUrls = [];

function clearPageThumbs() {
  _thumbObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  _thumbObjectUrls = [];
  pagesStrip.innerHTML = "";
}

function renderThumbs() {
  clearPageThumbs();
  capturedFiles.forEach((file, i) => {
    if (file.type === "application/pdf") {
      const label = document.createElement("div");
      label.className = "page-thumb-label";
      label.textContent = `PDF\nPage ${i + 1}`;
      pagesStrip.appendChild(label);
    } else {
      const img = document.createElement("img");
      img.className = "page-thumb";
      const url = URL.createObjectURL(file);
      _thumbObjectUrls.push(url);
      img.src = url;
      img.alt = `Page ${i + 1}`;
      pagesStrip.appendChild(img);
    }
  });
}

retakeBtn.addEventListener("click", () => {
  capturedFiles = [];
  captureIdle.hidden = false;
  captureReview.hidden = true;
  extractionCard.hidden = true;
  captureStatus.hidden = true;
  clearPageThumbs();
});

addPageBtn.addEventListener("click", () => fileInput.click());

uploadBtn.addEventListener("click", async () => {
  if (!capturedFiles.length) return;
  uploadBtn.disabled = true;
  const label = uploadBtn.textContent;
  uploadBtn.textContent = t("uploading");
  showCaptureStatus(t("uploading"), "");

  const formData = new FormData();
  capturedFiles.forEach((f) => formData.append("files", f, f.name || "invoice.jpg"));

  try {
    const invoice = await api("/invoices", { method: "POST", body: formData });
    captureStatus.hidden = true;
    capturedFiles = [];
    captureReview.hidden = true;
    captureIdle.hidden = true;
    showExtractionCard(invoice);
    loadPendingBadge();
  } catch (err) {
    showCaptureStatus(err.message, "error");
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.textContent = label;
  }
});

function showCaptureStatus(msg, kind) {
  captureStatus.textContent = msg;
  captureStatus.className = "status" + (kind ? ` ${kind}` : "");
  captureStatus.hidden = !msg;
}

let extractionPollTimer = null;

function wireScanAgain() {
  const btn = document.getElementById("scanAgainBtn");
  if (btn) btn.addEventListener("click", () => {
    if (extractionPollTimer) { clearInterval(extractionPollTimer); extractionPollTimer = null; }
    extractionCard.hidden = true;
    clearPageThumbs();
    captureIdle.hidden = false;
  });
}

function showExtractionCard(invoice) {
  if (extractionPollTimer) { clearInterval(extractionPollTimer); extractionPollTimer = null; }

  // Still being read by OCR + AI in the background — show a spinner and poll.
  // The user can hit "Scan another" right away without waiting.
  if (invoice.status === "processing") {
    extractionCard.innerHTML = `
      <div class="card-title">${t("extracting_data")} <span class="s-badge s-pending"><span class="m-spinner"></span> ${t("badge_processing")}</span></div>
      <p class="processing-note">${t("mobile_processing_note")}</p>
      <button class="scan-again-btn" id="scanAgainBtn">${t("scan_another")}</button>
    `;
    extractionCard.hidden = false;
    wireScanAgain();

    extractionPollTimer = setInterval(async () => {
      try {
        const updated = await api(`/invoices/${invoice.id}`);
        if (updated.status !== "processing") {
          clearInterval(extractionPollTimer);
          extractionPollTimer = null;
          // Only replace the card if the user is still looking at it.
          if (!extractionCard.hidden) showExtractionCard(updated);
          loadPendingBadge();
        }
      } catch {}
    }, 2500);
    return;
  }

  const statusText =
    invoice.status === "approved" && invoice.approved_by === "auto-approve" ? "⚡ " + t("badge_auto_approved") :
    invoice.status === "approved" ? "✓ " + t("badge_approved") :
    invoice.status === "rejected" ? "✗ " + t("badge_rejected") : "⏳ " + t("status_pending_review");
  const statusCls =
    invoice.status === "approved" && invoice.approved_by === "auto-approve" ? "s-auto" :
    invoice.status === "approved" ? "s-approved" :
    invoice.status === "rejected" ? "s-rejected" : "s-pending";

  extractionCard.innerHTML = `
    <div class="card-title">${t("extracted_data")} <span class="s-badge ${statusCls}">${statusText}</span></div>
    ${fieldRow(t("f_vendor"), invoice.vendor_name)}
    ${fieldRow(t("f_invoice_number"), invoice.invoice_number)}
    ${fieldRow(t("f_date"), invoice.invoice_date)}
    ${fieldRow(t("f_total"), invoice.total_amount != null ? `${invoice.currency || window.defaultCurrency} ${fmtAmount(invoice.total_amount)}` : null)}
    ${invoice.vat_amount != null ? fieldRow(t("f_vat"), `${invoice.currency || window.defaultCurrency} ${fmtAmount(invoice.vat_amount)}`) : ""}
    <button class="scan-again-btn" id="scanAgainBtn">${t("scan_another")}</button>
  `;
  extractionCard.hidden = false;
  wireScanAgain();
}

function fieldRow(label, value) {
  return `<div class="field-row"><span class="field-label">${escapeHtml(label)}</span><span class="field-value">${escapeHtml(value)}</span></div>`;
}

// ─── Queue screen ─────────────────────────────────────────────────────────────

const queueList = document.getElementById("queueList");

document.querySelectorAll(".q-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".q-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    queueTab = tab.dataset.tab;
    loadQueue();
  });
});

async function loadQueue() {
  queueList.innerHTML = `<div class="empty-state">${t("loading")}</div>`;
  try {
    let invoices;
    if (queueTab === "pending") {
      invoices = await api("/invoices?status=processing&status=pending&sort_by=created_at&order=desc");
    } else {
      invoices = await api("/invoices?status=approved&status=rejected&sort_by=decided_at&order=desc");
    }
    renderQueue(invoices);
    manageQueuePolling(invoices);
  } catch {
    queueList.innerHTML = `<div class="empty-state">${t("failed_to_load")}</div>`;
  }
}

// Refresh the queue while any invoice is still processing so it fills in live.
let queuePollTimer = null;
function manageQueuePolling(invoices) {
  const hasProcessing = invoices.some((inv) => inv.status === "processing");
  const onQueue = !document.getElementById("screenQueue").hidden;
  if (hasProcessing && onQueue && !queuePollTimer) {
    queuePollTimer = setInterval(loadQueue, 2500);
  } else if ((!hasProcessing || !onQueue) && queuePollTimer) {
    clearInterval(queuePollTimer);
    queuePollTimer = null;
  }
}

function renderQueue(invoices) {
  if (!invoices.length) {
    queueList.innerHTML = `<div class="empty-state">${t("no_invoices_here")}</div>`;
    return;
  }
  queueList.innerHTML = "";
  invoices.forEach((inv) => {
    const card = document.createElement("div");
    card.className = "q-card";
    const badge =
      inv.status === "processing"
        ? `<span class="s-badge s-pending"><span class="m-spinner"></span> ${t("badge_processing")}</span>`
        : inv.status === "approved" && inv.approved_by === "auto-approve"
        ? `<span class="s-badge s-auto">⚡ ${t("badge_auto_short")}</span>`
        : inv.status === "approved"
        ? `<span class="s-badge s-approved">✓ ${t("badge_approved")}</span>`
        : inv.status === "rejected"
        ? `<span class="s-badge s-rejected">✗ ${t("badge_rejected")}</span>`
        : `<span class="s-badge s-pending">${t("badge_pending")}</span>`;
    const dateStr = new Date(inv.decided_at || inv.created_at).toLocaleDateString();
    const isProcessing = inv.status === "processing";
    const vendorLine = isProcessing
      ? escapeHtml(inv.original_filename || t("new_invoice"))
      : escapeHtml(inv.vendor_name || t("unknown_vendor"));
    const metaLine = isProcessing
      ? t("reading_invoice")
      : `${escapeHtml(inv.invoice_number || t("no_number"))} · ${escapeHtml(inv.currency || window.defaultCurrency)} ${fmtAmount(inv.total_amount) ?? "?"}`;
    // Show why it was rejected right in the list, not just after opening it.
    const rejectionTag = inv.status === "rejected" && (inv.rejection_code || inv.rejection_reason)
      ? `<span class="s-badge s-rejection-tag">${escapeHtml(inv.rejection_code || inv.rejection_reason)}</span>`
      : "";
    card.innerHTML = `
      <div class="q-vendor">${vendorLine}</div>
      <div class="q-meta">${metaLine}</div>
      ${uploadMetaHtml(inv)}
      <div class="q-bottom">
        ${badge}${rejectionTag}
        <div class="q-actions">
          <span class="q-date">${dateStr}</span>
          ${currentUser?.can_delete && !isProcessing && !isLockedToOthers(inv) ? `<button class="q-delete-btn" data-id="${inv.id}">🗑</button>` : ""}
        </div>
      </div>
    `;
    card.addEventListener("click", (e) => {
      if (e.target.closest(".q-delete-btn")) return;
      if (isProcessing) return;
      showDetail(inv.id, "screenQueue");
    });
    const delBtn = card.querySelector(".q-delete-btn");
    if (delBtn) {
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm(t("confirm_delete_permanent_short"))) return;
        try {
          await api(`/invoices/${inv.id}`, { method: "DELETE" });
          loadPendingBadge();
          loadQueue();
        } catch (err) { alert(err.message); }
      });
    }
    queueList.appendChild(card);
  });
}

// ─── Detail screen ────────────────────────────────────────────────────────────

const detailContent = document.getElementById("detailContent");

document.getElementById("backBtn").addEventListener("click", () => {
  if (previousScreen === "screenQueue") loadQueue();
  showScreen(previousScreen);
});

async function showDetail(invoiceId, fromScreen) {
  previousScreen = fromScreen;
  showScreen("screenDetail");
  detailContent.innerHTML = `<div class="empty-state">${t("loading")}</div>`;
  try {
    const invoice = await api(`/invoices/${invoiceId}`);
    renderDetail(invoice);
  } catch {
    detailContent.innerHTML = `<div class="empty-state">${t("failed_to_load_invoice")}</div>`;
  }
}

function renderDetail(invoice) {
  const isPending = invoice.status === "pending";
  const locked = isLockedToOthers(invoice);
  const canAct = currentUser?.can_approve && isPending && !locked;
  const statusCls =
    invoice.status === "approved" && invoice.approved_by === "auto-approve" ? "s-auto" :
    invoice.status === "approved" ? "s-approved" :
    invoice.status === "rejected" ? "s-rejected" : "s-pending";
  const statusText =
    invoice.status === "approved" && invoice.approved_by === "auto-approve" ? "⚡ " + t("badge_auto_approved") :
    invoice.status === "approved" ? "✓ " + t("badge_approved") :
    invoice.status === "rejected" ? "✗ " + t("badge_rejected") : "⏳ " + t("badge_pending");

  detailContent.innerHTML = `
    <img src="/api/invoices/${invoice.id}/image" class="detail-img" alt="Invoice" />
    <div class="detail-card">
      <div class="card-title">${t("invoice_data")} <span class="s-badge ${statusCls}">${statusText}</span></div>
      ${fieldRow(t("f_vendor"), invoice.vendor_name)}
      ${fieldRow(t("f_invoice_number"), invoice.invoice_number)}
      ${fieldRow(t("f_date"), invoice.invoice_date)}
      ${invoice.total_amount != null ? fieldRow(t("f_total"), `${invoice.currency || window.defaultCurrency} ${fmtAmount(invoice.total_amount)}`) : ""}
      ${invoice.vat_amount != null ? fieldRow(t("f_vat"), `${invoice.currency || window.defaultCurrency} ${fmtAmount(invoice.vat_amount)}`) : ""}
      ${invoice.uploaded_by ? fieldRow(t("uploaded_by_label"), `${invoice.uploaded_by} · ${formatRelativeTime(invoice.created_at)}`) : ""}
    </div>
    ${invoice.status !== "pending" ? `
    <div class="detail-card">
      <div class="card-title">${t("decision")}</div>
      ${invoice.rejection_reason ? fieldRow(t("reason"), invoice.rejection_reason) : ""}
      ${invoice.decided_at ? fieldRow(t("f_date"), new Date(invoice.decided_at).toLocaleString()) : ""}
    </div>` : ""}
    ${canAct ? `
    <div id="actionArea">
      <div class="action-row">
        <button class="btn-approve" id="approveBtn">✓ ${t("approve")}</button>
        <button class="btn-reject" id="openRejectBtn">✗ ${t("reject")}</button>
      </div>
      <div id="rejectForm" hidden>
        <input type="text" id="rejectReason" class="reject-input" placeholder="${t("reason_for_rejection")}" />
        <div class="action-row" style="margin-top:8px">
          <button class="btn-secondary" id="cancelRejectBtn">${t("cancel")}</button>
          <button class="btn-reject" id="confirmRejectBtn">${t("confirm")}</button>
        </div>
      </div>
    </div>` : isPending ? `<p class="awaiting-label">${locked ? t("locked_to_uploader_note") : t("awaiting_review")}</p>` : ""}
    ${currentUser?.can_delete && !locked ? `<button class="btn-delete" id="deleteBtn">🗑 ${t("delete_invoice")}</button>` : ""}
  `;

  if (currentUser?.can_delete && !locked) {
    document.getElementById("deleteBtn").addEventListener("click", async () => {
      if (!confirm(t("confirm_delete_permanent_short"))) return;
      try {
        await api(`/invoices/${invoice.id}`, { method: "DELETE" });
        loadPendingBadge();
        if (previousScreen === "screenQueue") loadQueue();
        showScreen(previousScreen);
      } catch (err) { alert(err.message); }
    });
  }

  if (canAct) {
    document.getElementById("approveBtn").addEventListener("click", async () => {
      try {
        await api(`/invoices/${invoice.id}/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approved_by: currentUser.username }),
        });
        loadPendingBadge();
        showDetail(invoice.id, previousScreen);
      } catch (err) { alert(err.message); }
    });

    document.getElementById("openRejectBtn").addEventListener("click", () => {
      document.getElementById("rejectForm").hidden = false;
      document.getElementById("openRejectBtn").hidden = true;
    });

    document.getElementById("cancelRejectBtn").addEventListener("click", () => {
      document.getElementById("rejectForm").hidden = true;
      document.getElementById("openRejectBtn").hidden = false;
    });

    document.getElementById("confirmRejectBtn").addEventListener("click", async () => {
      const reason = document.getElementById("rejectReason").value.trim();
      if (!reason) { document.getElementById("rejectReason").focus(); return; }
      try {
        await api(`/invoices/${invoice.id}/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason, rejected_by: currentUser.username }),
        });
        loadPendingBadge();
        showDetail(invoice.id, previousScreen);
      } catch (err) { alert(err.message); }
    });
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────
init();
