// "Export CSV" on the Approved & Rejected page. Downloads through a normal
// navigation so the browser's saved login (HTTP Basic auth) is sent with it.
(function () {
  "use strict";
  const toggle = document.getElementById("exportToggle");
  const panel = document.getElementById("exportPanel");
  if (!toggle || !panel) return;
  const msg = document.getElementById("exportMsg");

  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
  });

  panel.addEventListener("submit", (e) => {
    e.preventDefault();
    msg.hidden = true;
    const status = document.getElementById("exportStatus").value;
    const from = document.getElementById("exportFrom").value;
    const to = document.getElementById("exportTo").value;
    if (from && to && from > to) {
      msg.textContent = t("export_bad_range");
      msg.hidden = false;
      return;
    }
    const params = new URLSearchParams();
    (status === "both" ? ["approved", "rejected"] : [status]).forEach((s) => params.append("status", s));
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    if (document.getElementById("exportLines").checked) params.set("line_items", "true");
    window.location.href = "/api/export/invoices.csv?" + params.toString();
  });
})();
