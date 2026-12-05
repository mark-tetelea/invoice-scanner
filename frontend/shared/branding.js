/*
 * Applies the branding chosen on the Customize page.
 *
 * Loaded synchronously in every page's <head>, right after /api/public-config.js
 * (which defines window.APP_CONFIG), so colors are set before the first paint.
 * Pages only need these hooks:
 *   - CSS custom properties --brand-* (set on <html> below)
 *   - elements with class .sidebar-brand / .app-title / .login-logo /
 *     .mob-header-title or attribute [data-app-name] get the app name (+ logo)
 */
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {};

  // Fresh install with no accounts yet: everything goes through the setup page.
  if (cfg.setup_required && window.location.pathname.indexOf("/setup/") !== 0) {
    window.location.replace("/setup/");
    return;
  }

  window.defaultCurrency = cfg.default_currency || "";

  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
  }
  function shade(hex, factor) {
    var rgb = hexToRgb(hex);
    if (!rgb) return hex;
    return "#" + rgb.map(function (c) {
      var v = Math.max(0, Math.min(255, Math.round(c * factor)));
      return (v < 16 ? "0" : "") + v.toString(16);
    }).join("");
  }
  function alpha(hex, a) {
    var rgb = hexToRgb(hex);
    return rgb ? "rgba(" + rgb.join(",") + "," + a + ")" : hex;
  }
  // WCAG relative luminance and contrast ratio (1 = none, 21 = black on white).
  function luminance(hex) {
    var rgb = hexToRgb(hex);
    if (!rgb) return 0;
    var c = rgb.map(function (v) {
      v = v / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  // Dark or white text, whichever reads better on the given background.
  var DARK_TEXT = "#261a28";
  function onColor(hex) {
    if (!hexToRgb(hex)) return "#ffffff";
    return contrast(hex, DARK_TEXT) > contrast(hex, "#ffffff") ? DARK_TEXT : "#ffffff";
  }

  var root = document.documentElement.style;
  function brand(name, hex) {
    if (!hexToRgb(hex)) return;
    root.setProperty("--brand-" + name, hex);
    root.setProperty("--brand-" + name + "-hover", shade(hex, 0.85));
    root.setProperty("--brand-" + name + "-soft", alpha(hex, 0.12));
    root.setProperty("--brand-" + name + "-ring", alpha(hex, 0.18));
    root.setProperty("--brand-on-" + name, onColor(hex));
  }
  brand("accent", cfg.accent_color);
  brand("action", cfg.action_color);
  brand("sidebar", cfg.sidebar_color);

  function applyNameAndLogo() {
    var name = cfg.app_name || "Invoice Scanner";
    if (applyNameAndLogo.lastName && document.title.indexOf(applyNameAndLogo.lastName) >= 0) {
      document.title = document.title.replace(applyNameAndLogo.lastName, name);
    }
    applyNameAndLogo.lastName = name;
    if (document.title.indexOf("Invoice Scanner") >= 0) {
      document.title = document.title.replace("Invoice Scanner", name);
    } else if (!document.title) {
      document.title = name;
    }
    var nodes = document.querySelectorAll(
      ".sidebar-brand, .app-title, .login-logo, .mob-header-title, [data-app-name]"
    );
    Array.prototype.forEach.call(nodes, function (el) {
      el.textContent = name;
      if (cfg.logo_url) {
        var img = document.createElement("img");
        img.src = cfg.logo_url;
        img.alt = "";
        img.className = "brand-logo";
        el.insertBefore(img, el.firstChild);
      }
    });
  }

  // For the Customize page's live preview: same helpers the page load uses.
  window.branding = {
    setColor: brand,
    onColor: onColor,
    contrast: contrast,
    applyNameAndLogo: applyNameAndLogo,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyNameAndLogo);
  } else {
    applyNameAndLogo();
  }
})();
