const queueList = document.getElementById("queueList");
const reviewPanel = document.getElementById("reviewPanel");
const filterButtons = document.querySelectorAll(".nav-item[data-tab]");
const sortBar = document.getElementById("sortBar");
const sortOrderSelect = document.getElementById("sortOrder");
const showApprovedCheckbox = document.getElementById("showApproved");
const showRejectedCheckbox = document.getElementById("showRejected");
const queueLayout = document.getElementById("queueLayout");
const uploadInput = document.getElementById("uploadInput");
const uploadBtn = document.getElementById("uploadBtn");

const STANDARD_FIELDS = [
  "vendor_name",
  "invoice_number",
  "invoice_date",
  "currency",
  "total_amount",
  "vat_amount",
];

const _onDecidedPage = window.location.pathname.endsWith("decided.html");
let currentTab = _onDecidedPage ? "decided" : "pending";
let sortOrder = "desc";
let selectedInvoiceId = null;
let invoices = [];
let pendingFocusField = null;
let appSettings = { rejection_codes: [], custom_fields: [], auto_approve_enabled: false, auto_approve_threshold: 0.92, restrict_actions_to_uploader: false };
let currentUser = null;
// Whether the currently-open invoice's fields should render as editable —
// set at the top of renderReview() based on currentUser.can_correct.
let fieldsEditable = true;

if (currentTab === "decided") sortBar.hidden = false;

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentTab = btn.dataset.tab;
    sortBar.hidden = currentTab !== "decided";
    selectedInvoiceId = null;
    // Clicking the tab (including re-clicking the active one) acts as a refresh:
    // fresh queue from the API and the review panel back to its empty state.
    reviewPanel.innerHTML = `<div class="empty-state">${t("empty_select_invoice")}</div>`;
    loadQueue();
  });
});

uploadBtn.addEventListener("click", () => uploadInput.click());

uploadInput.addEventListener("change", async () => {
  if (uploadInput.files.length === 0) return;
  await uploadFiles(Array.from(uploadInput.files));
  uploadInput.value = "";
});

document.addEventListener("paste", async (e) => {
  const items = Array.from(e.clipboardData?.items || []);
  const files = items
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (files.length === 0) return;
  await uploadFiles(files);
});

async function uploadFiles(files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file, file.name || "pasted-image.png");
  }

  uploadBtn.disabled = true;
  const originalLabel = uploadBtn.textContent;
  uploadBtn.textContent = t("uploading");

  try {
    const invoice = await api("/invoices", { method: "POST", body: formData });
    // Upload returns instantly with status=processing; OCR + extraction run in
    // the background. Land on Pending, show the invoice, and let polling fill it in.
    const targetBtn = document.querySelector('[data-tab="pending"]');
    if (!targetBtn) {
      window.location.href = "index.html";
      return;
    }
    filterButtons.forEach((b) => b.classList.remove("active"));
    targetBtn.classList.add("active");
    currentTab = "pending";
    sortBar.hidden = true;
    queueLayout.hidden = false;
    selectedInvoiceId = invoice.id;
    await loadQueue();
    selectInvoice(invoice.id);
  } catch (err) {
    alert(err.message);
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.textContent = originalLabel;
  }
}

async function loadSettings() {
  try {
    appSettings = await api("/settings");
  } catch {
    // non-fatal: keep defaults
  }
}

async function loadCurrentUser() {
  try {
    currentUser = await api("/users/me");
  } catch {
    currentUser = {};
  }
}

function canApprove() { return !!(currentUser?.is_admin || currentUser?.can_approve); }
function canDelete() { return !!(currentUser?.is_admin || currentUser?.can_delete); }
function canCorrect() { return !!(currentUser?.is_admin || currentUser?.can_correct); }

// Settings' "restrict to uploader" — deliberately no admin bypass (a stricter
// lock than the normal permission tiers). An invoice with no recorded
// uploader isn't restricted, since there's no identity to compare against.
function isLockedToOthers(invoice) {
  if (!appSettings.restrict_actions_to_uploader) return false;
  if (!invoice.uploaded_by) return false;
  return invoice.uploaded_by !== currentUser?.username;
}

// Replaces a native <select> with a styled button + dropdown menu, matching
// the app's look instead of the browser's default (unstyleable) popup. The
// original <select> stays in the DOM (hidden) as the source of truth — picking
// an option sets its value and fires a real "change" event, so existing
// listeners and any code reading `select.value` keep working untouched.
function enhanceSelect(selectEl) {
  const wrap = document.createElement("div");
  wrap.className = "custom-select";
  selectEl.parentNode.insertBefore(wrap, selectEl);
  wrap.appendChild(selectEl);
  selectEl.style.display = "none";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "custom-select-btn";
  btn.innerHTML = `<span class="custom-select-label"></span><span class="custom-select-caret">⌄</span>`;

  const menu = document.createElement("ul");
  menu.className = "custom-select-menu";
  menu.hidden = true;

  function syncLabel() {
    const opt = selectEl.options[selectEl.selectedIndex];
    btn.querySelector(".custom-select-label").textContent = opt ? opt.textContent : "";
  }

  function syncOptions() {
    menu.innerHTML = "";
    Array.from(selectEl.options).forEach((opt) => {
      const li = document.createElement("li");
      li.textContent = opt.textContent;
      if (opt.value === selectEl.value) li.classList.add("active");
      li.addEventListener("click", () => {
        selectEl.value = opt.value;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        syncLabel();
        close();
      });
      menu.appendChild(li);
    });
  }

  function open() { syncOptions(); menu.hidden = false; wrap.classList.add("open"); }
  function close() { menu.hidden = true; wrap.classList.remove("open"); }

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (menu.hidden) open(); else close();
  });
  wrap._closeCustomSelect = close;

  wrap.appendChild(btn);
  wrap.appendChild(menu);
  syncLabel();
  return { refresh: syncLabel };
}

// One shared listener for every custom-select instance (including ones created
// later, e.g. a fresh reject modal each time) — enhanceSelect used to add its
// own document click listener per call and never removed it, leaking one per
// modal open. This closes whichever ones are open, however many exist.
document.addEventListener("click", (e) => {
  document.querySelectorAll(".custom-select.open").forEach((wrap) => {
    if (!wrap.contains(e.target)) wrap._closeCustomSelect?.();
  });
});

sortOrderSelect.addEventListener("change", () => {
  sortOrder = sortOrderSelect.value;
  loadQueue();
});
enhanceSelect(sortOrderSelect);

showApprovedCheckbox.addEventListener("change", loadQueue);
showRejectedCheckbox.addEventListener("change", loadQueue);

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

async function loadQueue() {
  try {
    if (currentTab === "pending") {
      invoices = await api("/invoices?status=processing&status=pending&sort_by=created_at&order=desc");
    } else {
      const statuses = [];
      if (showApprovedCheckbox.checked) statuses.push("approved");
      if (showRejectedCheckbox.checked) statuses.push("rejected");
      if (statuses.length === 0) {
        invoices = [];
        renderQueue();
        return;
      }
      const statusParams = statuses.map((s) => `status=${s}`).join("&");
      invoices = await api(`/invoices?${statusParams}&sort_by=decided_at&order=${sortOrder}`);
    }
  } catch (err) {
    // Most commonly a View-less account landing here, or a session that
    // expired mid-use — without this the page just went blank forever.
    invoices = [];
    queueList.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    managePolling();
    return;
  }
  renderQueue();
  const countBadge = document.getElementById("pendingCount");
  if (countBadge && currentTab === "pending") {
    countBadge.textContent = invoices.length;
    countBadge.hidden = invoices.length === 0;
  }
  managePolling();
}

// While any invoice is still being processed in the background, poll so the
// queue (and an open review panel) fills in as extraction finishes.
let pollTimer = null;
function managePolling() {
  const hasProcessing = invoices.some((inv) => inv.status === "processing");
  if (hasProcessing && !pollTimer) {
    pollTimer = setInterval(pollTick, 2500);
  } else if (!hasProcessing && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function pollTick() {
  await loadQueue();
  // If the invoice open in the review panel just finished processing, refresh it.
  if (selectedInvoiceId && reviewPanel.dataset.processing === "1") {
    const sel = invoices.find((i) => i.id === selectedInvoiceId);
    if (sel && sel.status !== "processing") selectInvoice(selectedInvoiceId);
  }
}

function renderQueue() {
  queueList.innerHTML = "";
  if (invoices.length === 0) {
    queueList.innerHTML = `<div class="empty-state">${t("no_invoices_here")}</div>`;
  }
  for (const invoice of invoices) {
    const item = document.createElement("div");
    item.className = "queue-item" + (invoice.id === selectedInvoiceId ? " selected" : "");

    let badge;
    if (invoice.status === "processing") {
      badge = `<span class="badge processing"><span class="spinner"></span> ${t("badge_processing")}</span>`;
    } else if (invoice.status === "approved" && invoice.approved_by === "auto-approve") {
      badge = `<span class="badge auto-approved">⚡ ${t("badge_auto_approved")}</span>`;
    } else if (invoice.status === "approved") {
      badge = `<span class="badge approved">&#10003; ${t("badge_approved")}</span>`;
    } else if (invoice.status === "rejected") {
      badge = `<span class="badge rejected">&#10007; ${t("badge_rejected")}</span>`;
    } else if (invoice.validation_errors.length > 0) {
      badge = `<span class="badge error">${t("badge_error")}</span>`;
    } else if (invoice.validation_warnings.length > 0) {
      badge = `<span class="badge warning">${t("badge_warning")}</span>`;
    } else {
      badge = `<span class="badge ok">${t("badge_clean")}</span>`;
    }

    const decidedLine = invoice.decided_at
      ? `<div class="decided-date">${new Date(invoice.decided_at).toLocaleString()}</div>`
      : "";

    // Show why an invoice was rejected right in the list, not just after
    // opening it — the code if one was picked, otherwise the free-text reason.
    const rejectionTag = invoice.status === "rejected" && (invoice.rejection_code || invoice.rejection_reason)
      ? `<span class="badge rejection-tag" title="${escapeHtml(invoice.rejection_reason || "")}">${escapeHtml(invoice.rejection_code || invoice.rejection_reason)}</span>`
      : "";

    const thumb = `<img class="q-thumb" src="/api/invoices/${invoice.id}/thumbnail" loading="lazy" alt="" />`;
    if (invoice.status === "processing") {
      item.innerHTML = `
        ${thumb}
        <div class="q-body">
          <div class="vendor">${escapeHtml(invoice.original_filename || t("unknown_vendor"))}</div>
          <div class="meta">${t("processing_hint")}</div>
          ${badge}
          ${uploadMetaHtml(invoice)}
        </div>
      `;
    } else {
      item.innerHTML = `
        ${thumb}
        <div class="q-body">
          <div class="vendor">${escapeHtml(invoice.vendor_name || t("unknown_vendor"))}</div>
          <div class="meta">${escapeHtml(invoice.invoice_number || t("no_number"))} · ${escapeHtml(invoice.currency || window.defaultCurrency)} ${fmtAmount(invoice.total_amount) ?? "?"}</div>
          ${badge}
          ${rejectionTag}
          ${invoice.status === "pending" ? uploadMetaHtml(invoice) : decidedLine}
          ${invoice.status !== "pending" ? uploadMetaHtml(invoice) : ""}
        </div>
      `;
    }
    item.addEventListener("click", () => selectInvoice(invoice.id));
    queueList.appendChild(item);
  }
}

async function selectInvoice(id) {
  selectedInvoiceId = id;
  renderQueue();
  const invoice = await api(`/invoices/${id}`);
  // Rapid J/K paging can fire overlapping GETs that resolve out of order — only
  // render if the user is still looking at this invoice by the time it lands.
  if (id !== selectedInvoiceId) return;
  renderReview(invoice);
}

function confidenceBadge(fieldName, confidence) {
  const score = confidence?.[fieldName];
  if (score === undefined || score === null) return "";
  const pct = Math.round(score * 100);
  const cls = pct >= 92 ? "high" : pct >= 70 ? "mid" : "low";
  return `<span class="confidence-badge ${cls}">${pct}%</span>`;
}

function renderReview(invoice) {
  if (invoice.status === "processing") {
    reviewPanel.dataset.processing = "1";
    reviewPanel.innerHTML = `
      <div class="processing-panel">
        <div class="spinner big"></div>
        <div class="processing-title">${t("badge_processing")}</div>
        <div class="processing-sub">${t("processing_hint")}</div>
        ${uploadMetaHtml(invoice)}
        <img src="/api/invoices/${invoice.id}/image" class="processing-preview" alt="Invoice preview" />
      </div>
    `;
    return;
  }
  delete reviewPanel.dataset.processing;

  const pageState = { pageId: null };
  const mainImageUrl = `/api/invoices/${invoice.id}/image`;
  const pages = invoice.pages || [];
  const confidence = invoice.field_confidence || {};
  const locked = isLockedToOthers(invoice);
  fieldsEditable = canCorrect() && !locked;

  const pageSwitcher = pages.length
    ? `<div class="page-switcher">
        <button class="page-btn active" data-page-id="">${t("page")} 1</button>
        ${pages.map((p) => `<button class="page-btn" data-page-id="${p.id}">${t("page")} ${p.page_number}</button>`).join("")}
      </div>`
    : "";

  // Custom fields from settings
  const customFieldDefs = appSettings.custom_fields || [];
  const customFieldsHtml = customFieldDefs.map((cf) => {
    const val = invoice.extracted_fields?.[cf.name] ?? "";
    return field(cf.name, cf.name.replace(/_/g, " "), val, {
      confidence: confidence,
      evidence: invoice.extracted_fields?.evidence?.[cf.name] ?? null,
      teachable: false,
    });
  }).join("");

  // Rejection detail display for decided invoices
  let rejectionDetail = "";
  if (invoice.status === "rejected") {
    const code = invoice.rejection_code ? `<strong>${escapeHtml(invoice.rejection_code)}</strong> — ` : "";
    rejectionDetail = `<div class="errors">${t("rejected_prefix")} ${code}${escapeHtml(invoice.rejection_reason || "")}</div>`;
  }

  // Drag-and-show (teach) rewrites the vendor's template, same tier as editing
  // fields — hide it entirely rather than show a control that will just 403.
  const teachToolbarHtml = fieldsEditable
    ? `<div class="teach-toolbar">
        <button id="teachToggleBtn" class="teach-toggle">${t("drag_and_show")}</button>
        <span class="teach-hint" id="teachHint" hidden>${t("teach_hint")}</span>
      </div>`
    : "";

  // Footer actions reflect exactly what this account can do — a View-only
  // user never sees Approve/Reject/Delete buttons that would just 403. A
  // locked invoice (Settings' "restrict to uploader") takes priority over the
  // normal permission tiers — even an admin sees the locked note here.
  let footerActionsHtml;
  if (locked) {
    footerActionsHtml = `<em class="view-only-note">${t("locked_to_uploader_note")}</em>`;
  } else if (canApprove() || canDelete()) {
    footerActionsHtml = `
      ${canApprove() ? `<button class="approve" id="approveBtn" ${invoice.validation_errors.length ? "disabled" : ""}>${t("approve")} <span class="kbd-hint">A</span></button>` : ""}
      ${canApprove() ? `<button class="reject" id="rejectBtn">${t("reject")} <span class="kbd-hint">R</span></button>` : ""}
      ${canDelete() ? `<button class="delete-invoice" id="deleteBtn">${t("delete")}</button>` : ""}
    `;
  } else {
    footerActionsHtml = `<em class="view-only-note">${t("view_only_note")}</em>`;
  }

  reviewPanel.innerHTML = `
    <div class="review-grid">
      <div class="image-panel">
        ${pageSwitcher}
        ${teachToolbarHtml}
        <div class="image-wrapper" id="imageWrapper">
          <img src="${mainImageUrl}" alt="Invoice image" id="invoiceImg" draggable="false" />
          <div class="selection-box" id="selectionBox" hidden></div>
          <div class="evidence-box" id="evidenceBox" hidden></div>
        </div>
      </div>
      <div class="fields-panel">
        ${uploadMetaHtml(invoice)}
        ${invoice.validation_errors.length ? `<div class="errors">${invoice.validation_errors.join("<br/>")}</div>` : ""}
        ${invoice.validation_warnings.length ? `<div class="warnings">${invoice.validation_warnings.join("<br/>")}</div>` : ""}
        ${rejectionDetail}

        ${field("vendor_name", t("f_vendor"), invoice.vendor_name, { confidence, evidence: evidenceFor(invoice, "vendor_name"), teachable: true })}
        ${field("invoice_number", t("f_invoice_number"), invoice.invoice_number, { confidence, evidence: evidenceFor(invoice, "invoice_number"), teachable: true })}
        ${field("invoice_date", t("f_invoice_date"), invoice.invoice_date, { placeholder: "DD/MM/YY", confidence, evidence: evidenceFor(invoice, "invoice_date"), teachable: true })}
        ${field("currency", t("f_currency"), invoice.currency || window.defaultCurrency, { confidence, evidence: evidenceFor(invoice, "currency"), teachable: true })}
        ${field("total_amount", t("f_total_amount"), fmtAmount(invoice.total_amount), { confidence, evidence: evidenceFor(invoice, "total_amount"), teachable: true })}
        ${field("vat_amount", t("f_vat_amount"), fmtAmount(invoice.vat_amount), { confidence, evidence: evidenceFor(invoice, "vat_amount"), teachable: true })}
        ${customFieldsHtml}

        <div class="footer-actions" id="footerActions">${footerActionsHtml}</div>
        ${fieldsEditable ? `<div class="kbd-legend">${t("kbd_shortcuts_hint")}</div>` : ""}
      </div>
    </div>
  `;

  if (pages.length) {
    reviewPanel.querySelectorAll(".page-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        reviewPanel.querySelectorAll(".page-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        pageState.pageId = btn.dataset.pageId || null;
        document.getElementById("invoiceImg").src = pageState.pageId
          ? `/api/invoices/${invoice.id}/pages/${pageState.pageId}/image`
          : mainImageUrl;
        document.getElementById("selectionBox").hidden = true;
      });
    });
  }

  if (fieldsEditable) setupTeachUI(invoice, pageState);
  setupEvidenceHighlights(invoice, pageState);

  if (invoice.status !== "pending") {
    document.getElementById("footerActions").innerHTML = `
      <em>${t("already_prefix")} ${t("st_" + invoice.status)}${invoice.approved_by === "auto-approve" ? " " + t("auto_approved_suffix") : ""}.</em>
      ${(canDelete() && !locked) ? `<button class="delete-invoice" id="deleteBtn">${t("delete")}</button>` : ""}
    `;
    document.getElementById("deleteBtn")?.addEventListener("click", () => deleteInvoice(invoice.id));
    return;
  }

  document.getElementById("approveBtn")?.addEventListener("click", () => approve(invoice.id));
  document.getElementById("rejectBtn")?.addEventListener("click", () => showRejectModal(invoice.id));
  document.getElementById("deleteBtn")?.addEventListener("click", () => deleteInvoice(invoice.id));

  if (fieldsEditable) {
    reviewPanel.querySelectorAll("input[data-field]").forEach((input) => {
      input.addEventListener("blur", () => saveField(invoice.id, input.dataset.field, input.value));
      input.addEventListener("keydown", handleFieldKeydown);
      if (input.dataset.field === "invoice_date") {
        input.addEventListener("input", () => formatDateInput(input));
      }
    });
  }

  if (pendingFocusField) {
    const toFocus = reviewPanel.querySelector(`input[data-field="${pendingFocusField}"]`);
    pendingFocusField = null;
    if (toFocus) {
      toFocus.focus();
      toFocus.select();
    }
  }
}

function showRejectModal(invoiceId) {
  // Shared codes (everyone sees these) followed by this account's own
  // private codes (only they see these) — combined into one flat list.
  const codes = [...(appSettings.rejection_codes || []), ...(currentUser?.personal_rejection_codes || [])];

  const optionsHtml =
    codes.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("") +
    `<option value="Other…">${t("other_option")}</option>`;

  const backdrop = document.createElement("div");
  backdrop.className = "reject-modal-backdrop";
  backdrop.innerHTML = `
    <div class="reject-modal">
      <div class="reject-modal-header">
        <div class="reject-modal-icon" aria-hidden="true">✕</div>
        <div>
          <h3>${t("reject_invoice")}</h3>
          <p class="reject-modal-sub">${t("reject_invoice_sub")}</p>
        </div>
      </div>
      <div>
        <label>${t("reason_code")}</label>
        <select id="rejectCodeSelect">${optionsHtml}</select>
      </div>
      <div id="rejectOtherWrap" hidden>
        <label>${t("other_reason")}</label>
        <input type="text" id="rejectOtherInput" placeholder="${t("describe_reason")}" />
      </div>
      <div class="reject-modal-actions">
        <button class="delete-invoice" id="rejectCancelBtn">${t("cancel")}</button>
        <button class="reject" id="rejectConfirmBtn">${t("confirm_rejection")}</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const codeSelect = backdrop.querySelector("#rejectCodeSelect");
  const otherWrap = backdrop.querySelector("#rejectOtherWrap");
  const otherInput = backdrop.querySelector("#rejectOtherInput");
  enhanceSelect(codeSelect);

  codeSelect.addEventListener("change", () => {
    otherWrap.hidden = codeSelect.value !== "Other…";
    if (!otherWrap.hidden) otherInput.focus();
  });

  function closeModal() { backdrop.remove(); document.removeEventListener("keydown", onKeydown); }
  function onKeydown(e) { if (e.key === "Escape") closeModal(); }
  document.addEventListener("keydown", onKeydown);

  backdrop.querySelector("#rejectCancelBtn").addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });

  const confirmBtn = backdrop.querySelector("#rejectConfirmBtn");
  confirmBtn.addEventListener("click", async () => {
    const code = codeSelect.value;
    const isOther = code === "Other…";
    const reason = isOther ? otherInput.value.trim() : code;
    if (isOther && !reason) {
      otherInput.focus();
      return;
    }
    confirmBtn.disabled = true;
    try {
      await api(`/invoices/${invoiceId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason,
          rejection_code: isOther ? null : code,
          rejected_by: "desktop-reviewer",
        }),
      });
      closeModal();
      await advanceAfterDecision(invoiceId);
    } catch (err) {
      alert(err.message);
      confirmBtn.disabled = false;
    }
  });
}

function setupEvidenceHighlights(invoice, pageState) {
  const boxes = invoice.extracted_fields?.boxes || {};
  const overlay = document.getElementById("evidenceBox");
  const img = document.getElementById("invoiceImg");
  if (!overlay || !img) return;

  // Box coordinates are in the stored image's pixel space; `page` is the 0-based
  // index into [main image, ...extra pages] — same order as the page switcher.
  const pageIds = [null, ...(invoice.pages || []).map((p) => p.id)];
  const currentPageIndex = () => Math.max(0, pageIds.indexOf(pageState.pageId));

  function place(box) {
    if (!img.naturalWidth || !img.clientWidth) return;
    const scaleX = img.clientWidth / img.naturalWidth;
    const scaleY = img.clientHeight / img.naturalHeight;
    const pad = 3;
    overlay.style.left = `${box.x * scaleX - pad}px`;
    overlay.style.top = `${box.y * scaleY - pad}px`;
    overlay.style.width = `${box.w * scaleX + pad * 2}px`;
    overlay.style.height = `${box.h * scaleY + pad * 2}px`;
    overlay.hidden = false;
  }

  function show(fieldName, allowPageSwitch) {
    const box = boxes[fieldName];
    if (!box) return;
    if ((box.page || 0) !== currentPageIndex()) {
      if (!allowPageSwitch) return;
      const pageBtn = reviewPanel.querySelectorAll(".page-btn")[box.page];
      if (!pageBtn) return;
      pageBtn.click();
      img.addEventListener("load", () => place(box), { once: true });
      return;
    }
    if (img.complete && img.naturalWidth) place(box);
    else img.addEventListener("load", () => place(box), { once: true });
  }

  const hide = () => { overlay.hidden = true; };

  reviewPanel.querySelectorAll(".field").forEach((wrap) => {
    const input = wrap.querySelector("input[data-field]");
    if (!input || !boxes[input.dataset.field]) return;
    wrap.classList.add("has-evidence-box");
    wrap.addEventListener("mouseenter", () => show(input.dataset.field, false));
    wrap.addEventListener("mouseleave", hide);
    input.addEventListener("focus", () => show(input.dataset.field, true));
    input.addEventListener("blur", hide);
  });
}

function setupTeachUI(invoice, pageState) {
  const toggleBtn = document.getElementById("teachToggleBtn");
  const hint = document.getElementById("teachHint");
  const wrapper = document.getElementById("imageWrapper");
  const img = document.getElementById("invoiceImg");
  const box = document.getElementById("selectionBox");
  const fieldsPanel = document.querySelector(".fields-panel");
  const teachButtons = document.querySelectorAll(".field-teach-btn");

  let teachMode = false;
  let selectedField = null;
  let dragStart = null;

  toggleBtn.addEventListener("click", () => {
    teachMode = !teachMode;
    toggleBtn.classList.toggle("active", teachMode);
    fieldsPanel.classList.toggle("teach-active", teachMode);
    hint.hidden = !teachMode;
    box.hidden = true;
    selectedField = null;
    teachButtons.forEach((b) => b.classList.remove("active"));
  });

  teachButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      selectedField = btn.dataset.teachField;
      teachButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  wrapper.addEventListener("mousedown", (e) => {
    if (!teachMode || !selectedField) return;
    e.preventDefault();
    const rect = wrapper.getBoundingClientRect();
    dragStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    box.hidden = false;
    box.style.left = `${dragStart.x}px`;
    box.style.top = `${dragStart.y}px`;
    box.style.width = "0px";
    box.style.height = "0px";
  });

  // Bound to `document`, not `wrapper` — a drag that ends with the mouse
  // released outside the image (easy to do while dragging near an edge) would
  // otherwise never see mouseup, leaving dragStart set so the next mousemove
  // over the image resumes resizing a stale box instead of starting fresh.
  document.addEventListener("mousemove", (e) => {
    if (!teachMode || !dragStart) return;
    const rect = wrapper.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const left = Math.min(dragStart.x, x);
    const top = Math.min(dragStart.y, y);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${Math.abs(x - dragStart.x)}px`;
    box.style.height = `${Math.abs(y - dragStart.y)}px`;
  });

  document.addEventListener("mouseup", async (e) => {
    if (!teachMode || !dragStart) return;
    const rect = wrapper.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const left = Math.min(dragStart.x, x);
    const top = Math.min(dragStart.y, y);
    const width = Math.abs(x - dragStart.x);
    const height = Math.abs(y - dragStart.y);
    dragStart = null;

    if (width < 8 || height < 8) {
      box.hidden = true;
      return;
    }

    const scaleX = img.naturalWidth / img.clientWidth;
    const scaleY = img.naturalHeight / img.clientHeight;
    const naturalBox = {
      x: Math.round(left * scaleX),
      y: Math.round(top * scaleY),
      width: Math.round(width * scaleX),
      height: Math.round(height * scaleY),
    };

    try {
      const updated = await api(`/invoices/${invoice.id}/teach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field_name: selectedField, ...naturalBox, page_id: pageState.pageId }),
      });
      renderReview(updated);
    } catch (err) {
      alert(err.message);
      box.hidden = true;
    }
  });
}

function handleFieldKeydown(e) {
  const input = e.target;
  const allFields = [...STANDARD_FIELDS, ...(appSettings.custom_fields || []).map((cf) => cf.name)];
  const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
  if (e.key !== "Enter" && !(e.key === "ArrowRight" && atEnd)) return;

  e.preventDefault();
  const nextField = allFields[allFields.indexOf(input.dataset.field) + 1];
  if (nextField) pendingFocusField = nextField;
  input.blur();
}

function formatDateInput(input) {
  const digits = input.value.replace(/\D/g, "").slice(0, 6);
  let formatted = digits.slice(0, 2);
  if (digits.length >= 2) formatted += `/${digits.slice(2, 4)}`;
  if (digits.length >= 4) formatted += `/${digits.slice(4, 6)}`;
  input.value = formatted;
}

function evidenceFor(invoice, fieldName) {
  return invoice.extracted_fields?.evidence?.[fieldName] ?? null;
}

// Money amounts always with 2 decimals (the API sends 1366.8 for 1366.80).
function fmtAmount(value) {
  const n = Number(value);
  return value === null || value === undefined || value === "" || !Number.isFinite(n) ? value : n.toFixed(2);
}

function escapeHtml(str) {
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

function field(name, label, value, opts = {}) {
  const placeholderAttr = opts.placeholder ? ` placeholder="${opts.placeholder}"` : "";
  const evidenceHtml = opts.evidence
    ? `<div class="evidence">${t("found")} "${escapeHtml(opts.evidence)}"</div>`
    : "";
  const teachBtn = opts.teachable && fieldsEditable
    ? `<button type="button" class="field-teach-btn" data-teach-field="${escapeHtml(name)}" title="${t("pick_from_image")}">🎯</button>`
    : "";
  const confBadge = confidenceBadge(name, opts.confidence);
  // Confidence is also carried by the input's underline color, so low-trust
  // fields stand out without reading the percentage badge.
  const score = opts.confidence?.[name];
  let confClass = "";
  if (score !== undefined && score !== null) {
    const pct = Math.round(score * 100);
    confClass = pct >= 92 ? "conf-hi" : pct >= 70 ? "conf-md" : "conf-lo";
  }
  return `
    <div class="field">
      <label>${escapeHtml(label)} ${teachBtn}${confBadge}</label>
      <input type="text"${confClass ? ` class="${confClass}"` : ""} data-field="${escapeHtml(name)}" value="${escapeHtml(String(value ?? ""))}"${placeholderAttr}${fieldsEditable ? "" : " disabled"} />
      ${evidenceHtml}
    </div>
  `;
}

async function saveField(invoiceId, fieldName, value) {
  await api(`/invoices/${invoiceId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ [fieldName]: value, corrected_by: "desktop-reviewer" }),
  });
  const invoice = await api(`/invoices/${invoiceId}`);
  // The user may have already switched to a different invoice while this was
  // in flight (e.g. blurred the field, then quickly clicked another queue row)
  // — don't clobber the panel with this invoice's data if so.
  if (invoiceId !== selectedInvoiceId) return;
  renderReview(invoice);
}

async function approve(invoiceId) {
  // Disabling immediately (native click doesn't fire on a disabled button)
  // stops a fast double "A" press or double-click from firing two concurrent
  // approve requests.
  const btn = document.getElementById("approveBtn");
  if (btn) btn.disabled = true;
  try {
    await api(`/invoices/${invoiceId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved_by: "desktop-reviewer" }),
    });
    await advanceAfterDecision(invoiceId);
  } catch (err) {
    alert(err.message);
    if (btn) btn.disabled = false;
  }
}

async function deleteInvoice(invoiceId) {
  if (!confirm(t("confirm_delete_permanent"))) return;
  try {
    await api(`/invoices/${invoiceId}`, { method: "DELETE" });
  } catch (err) {
    alert(err.message);
    return;
  }
  if (currentTab === "pending") {
    await advanceAfterDecision(invoiceId);
    return;
  }
  selectedInvoiceId = null;
  await loadQueue();
  reviewPanel.innerHTML = `<div class="empty-state">${t("deleted_select_another")}</div>`;
}

// After a decision, load the invoice that now sits at the same position in the
// queue — the reviewer works straight down the list without touching the mouse.
async function advanceAfterDecision(decidedId) {
  const prevIndex = invoices.findIndex((i) => i.id === decidedId);
  selectedInvoiceId = null;
  await loadQueue();
  if (currentTab === "pending" && invoices.length > 0) {
    const next = invoices[Math.min(Math.max(prevIndex, 0), invoices.length - 1)];
    selectInvoice(next.id);
    return;
  }
  reviewPanel.innerHTML = `<div class="empty-state">${t("all_done")}</div>`;
}

function moveSelection(delta) {
  if (invoices.length === 0) return;
  const idx = invoices.findIndex((i) => i.id === selectedInvoiceId);
  const next = idx === -1
    ? (delta > 0 ? 0 : invoices.length - 1)
    : Math.min(Math.max(idx + delta, 0), invoices.length - 1);
  if (!invoices[next] || invoices[next].id === selectedInvoiceId) return;
  selectInvoice(invoices[next].id);
  const el = queueList.children[next];
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
}

// Keyboard review flow: J/K (or arrows) walk the queue, A approves, R rejects.
// Inactive while typing in a field or while the reject modal is open.
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
  if (document.querySelector(".reject-modal-backdrop")) return;
  const key = e.key.toLowerCase();
  if (key === "j" || key === "arrowdown") {
    e.preventDefault();
    moveSelection(1);
  } else if (key === "k" || key === "arrowup") {
    e.preventDefault();
    moveSelection(-1);
  } else if (key === "a") {
    const btn = document.getElementById("approveBtn");
    if (btn && !btn.disabled) {
      e.preventDefault();
      btn.click();
    }
  } else if (key === "r") {
    const btn = document.getElementById("rejectBtn");
    if (btn) {
      e.preventDefault();
      btn.click();
    }
  }
});

// currentUser must be known before the queue can be clicked — renderReview()
// reads it synchronously to decide which buttons/fields to show, with no
// re-render once it resolves. Loading it in parallel with the queue left a
// window where a fast click landed before currentUser was set, incorrectly
// rendering the invoice as view-only for users who actually have full access.
(async () => {
  await loadCurrentUser();
  await Promise.all([loadSettings(), loadQueue()]);
})();
