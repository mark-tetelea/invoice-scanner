(async function () {
  const badge = document.getElementById("pendingCount");
  if (!badge) return;
  try {
    const res = await fetch("/api/invoices?status=processing&status=pending", { credentials: "include" });
    if (!res.ok) return;
    const list = await res.json();
    badge.textContent = list.length;
    badge.hidden = list.length === 0;
  } catch {}
})();
