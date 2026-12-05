(async function () {
  try {
    const res = await fetch("/api/users/me", { credentials: "include" });
    if (!res.ok) return;
    const user = await res.json();
    if (!user.is_admin) {
      ["adminNavLink", "customizeNavLink"].forEach((id) => {
        const link = document.getElementById(id);
        if (link) link.hidden = true;
      });
    }
    // Without View, Pending/Approved & Rejected/Templates would just 403 —
    // hide them so there's nothing to land on and see an error for.
    if (!user.is_admin && !user.can_view) {
      document.querySelectorAll('.nav-item[data-tab], .nav-item[href="index.html"], .nav-item[href="decided.html"], .nav-item[href="templates.html"]')
        .forEach((el) => { el.hidden = true; });
    }
  } catch {}
})();

// Clicking the section you're already on (the active nav item) reloads it —
// a quick way to refresh the current page's data.
document.querySelectorAll(".nav-item.active").forEach(function (el) {
  el.addEventListener("click", function (e) {
    e.preventDefault();
    window.location.reload();
  });
});
