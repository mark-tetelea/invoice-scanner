(function () {
  if (!window.matchMedia("(max-width: 767px)").matches) return;

  const tr = (key, fallback) => (typeof window.t === "function" ? window.t(key) : fallback);
  const path = window.location.pathname.split("/").pop() || "index.html";
  const on = (p) => path === p;

  // ── Header ───────────────────────────────────────────────────────
  const header = document.createElement("header");
  header.className = "mob-header";
  header.innerHTML = `<span class="mob-header-title">Invoice Scanner</span>`;
  document.body.prepend(header);

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Simple line icons (inherit the text color) instead of emoji, which render
  // differently on every phone and clash with the flat theme.
  const svg = (body) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const ICONS = {
    list: svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
    done: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/>'),
    camera: svg('<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.5-2h7.6l1.5 2h2.2A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/>'),
    more: svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>'),
    file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
    shield: svg('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>'),
    sliders: svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  };

  // ── Bottom nav ───────────────────────────────────────────────────
  const nav = document.createElement("nav");
  nav.className = "mob-nav";
  nav.innerHTML = `
    <a class="mob-btn${on("index.html") || on("") ? " active" : ""}" href="index.html" id="mobPendingLink">
      <span class="mob-icon">${ICONS.list}</span>
      <span>${esc(tr("nav_pending", "Pending"))} <span class="mob-badge" id="mobBadge" hidden></span></span>
    </a>
    <a class="mob-btn${on("decided.html") ? " active" : ""}" href="decided.html" id="mobDecidedLink">
      <span class="mob-icon">${ICONS.done}</span>
      <span>${esc(tr("nav_decided_short", "Decided"))}</span>
    </a>
    <button class="mob-btn" id="mobUploadBtn">
      <span class="mob-icon">${ICONS.camera}</span>
      <span>${esc(tr("upload", "Upload"))}</span>
    </button>
    <button class="mob-btn${on("templates.html") || on("settings.html") || on("admin.html") || on("customize.html") ? " active" : ""}" id="mobMoreBtn">
      <span class="mob-icon">${ICONS.more}</span>
      <span>${esc(tr("nav_more", "More"))}</span>
    </button>
  `;
  document.body.appendChild(nav);

  // ── More sheet ───────────────────────────────────────────────────
  const sheet = document.createElement("div");
  sheet.className = "mob-more-sheet";
  sheet.hidden = true;
  sheet.innerHTML = `
    <div class="mob-more-backdrop"></div>
    <div class="mob-more-panel">
      <a class="mob-more-item${on("templates.html") ? " active" : ""}" href="templates.html" id="mobTemplatesLink">${ICONS.file} ${esc(tr("nav_templates", "Templates"))}</a>
      <a class="mob-more-item${on("settings.html") ? " active" : ""}" href="settings.html">${ICONS.gear} ${esc(tr("settings", "Settings"))}</a>
      <a class="mob-more-item${on("admin.html") ? " active" : ""}" id="mobAdminLink" href="admin.html" hidden>${ICONS.shield} ${esc(tr("nav_admin", "Admin"))}</a>
      <a class="mob-more-item${on("customize.html") ? " active" : ""}" id="mobCustomizeLink" href="customize.html" hidden>${ICONS.sliders} ${esc(tr("nav_customize", "Customize"))}</a>
      <div class="mob-more-lang">
        <select data-lang-switch>
          <option value="en">English</option>
          <option value="ro">Română</option>
          <option value="ru">Русский</option>
        </select>
      </div>
    </div>
  `;
  document.body.appendChild(sheet);

  document.getElementById("mobMoreBtn").addEventListener("click", () => { sheet.hidden = false; });
  sheet.querySelector(".mob-more-backdrop").addEventListener("click", () => { sheet.hidden = true; });

  // Build the same custom language dropup used on the desktop sidebar — i18n.js
  // only auto-wires selects present at initial page load, so this element
  // (injected after that ran) needs wiring explicitly.
  if (window.i18n) window.i18n.wireLangSwitchers(sheet);

  // ── Upload ───────────────────────────────────────────────────────
  document.getElementById("mobUploadBtn").addEventListener("click", () => {
    const input = document.getElementById("uploadInput");
    if (input) {
      input.click();
    } else {
      window.location.href = "index.html";
    }
  });

  // ── Review panel overlay on mobile ───────────────────────────────
  const reviewPanel = document.getElementById("reviewPanel");
  if (reviewPanel) {
    const backBtn = document.createElement("button");
    backBtn.className = "mob-back-btn";
    backBtn.textContent = "← " + tr("back", "Back");
    backBtn.addEventListener("click", () => reviewPanel.classList.remove("mob-open"));
    reviewPanel.prepend(backBtn);

    document.addEventListener("click", (e) => {
      if (e.target.closest(".queue-item")) {
        requestAnimationFrame(() => reviewPanel.classList.add("mob-open"));
      }
    });
  }

  // ── Pending badge ────────────────────────────────────────────────
  (async function loadBadge() {
    try {
      const res = await fetch("/api/invoices?status=processing&status=pending&sort_by=created_at&order=desc", { credentials: "include" });
      if (!res.ok) return;
      const list = await res.json();
      const badge = document.getElementById("mobBadge");
      if (badge) { badge.textContent = list.length; badge.hidden = list.length === 0; }
    } catch {}
  })();

  // ── Admin link (show only for admins) + hide View-gated links for
  // accounts without View, so there's nothing to land on and 403 for ────
  (async function checkPermissions() {
    try {
      const res = await fetch("/api/users/me", { credentials: "include" });
      if (!res.ok) return;
      const user = await res.json();
      if (user.is_admin) {
        ["mobAdminLink", "mobCustomizeLink"].forEach((id) => {
          const link = document.getElementById(id);
          if (link) link.hidden = false;
        });
      }
      if (!user.is_admin && !user.can_view) {
        ["mobPendingLink", "mobDecidedLink", "mobTemplatesLink"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.hidden = true;
        });
      }
    } catch {}
  })();
})();
