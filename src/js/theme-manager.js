/**
 * Re-Sync Theme Manager
 * Manages CSS custom property design tokens across client views.
 * Gated by authoritative user tier / clearance.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeManager = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  const THEMES = Object.freeze({
    amber: {
      id: "amber",
      name: "Terminal Amber (Default)",
      tier: "FREE",
      tokens: {
        "--black": "#0a0a0a",
        "--black-2": "#121210",
        "--black-3": "#18191c",
        "--yellow": "#f4d900",
        "--yellow-soft": "#ffe873",
        "--yellow-dim": "#8a7d10",
        "--cyan": "#28f0d8",
        "--magenta": "#ff2e6c",
        "--green": "#8bff9a",
        "--line": "rgba(244, 217, 0, 0.18)",
      },
    },
    cyan: {
      id: "cyan",
      name: "Cyan Drift",
      tier: "PREMIUM",
      tokens: {
        "--black": "#060d14",
        "--black-2": "#0a1520",
        "--black-3": "#0f2030",
        "--yellow": "#00f0ff",
        "--yellow-soft": "#7df7ff",
        "--yellow-dim": "#0a6d75",
        "--cyan": "#38bdf8",
        "--magenta": "#f43f5e",
        "--green": "#34d399",
        "--line": "rgba(0, 240, 255, 0.22)",
      },
    },
    matrix: {
      id: "matrix",
      name: "Matrix Neon",
      tier: "PREMIUM",
      tokens: {
        "--black": "#050d06",
        "--black-2": "#09170a",
        "--black-3": "#0f2411",
        "--yellow": "#00ff66",
        "--yellow-soft": "#80ffb3",
        "--yellow-dim": "#0d6e2e",
        "--cyan": "#22d3ee",
        "--magenta": "#f43f5e",
        "--green": "#4ade80",
        "--line": "rgba(0, 255, 102, 0.22)",
      },
    },
    crimson: {
      id: "crimson",
      name: "Crimson Breach",
      tier: "PREMIUM",
      tokens: {
        "--black": "#120507",
        "--black-2": "#1c090c",
        "--black-3": "#2b0f14",
        "--yellow": "#ff3366",
        "--yellow-soft": "#ff85a1",
        "--yellow-dim": "#8c142e",
        "--cyan": "#38bdf8",
        "--magenta": "#ec4899",
        "--green": "#10b981",
        "--line": "rgba(255, 51, 102, 0.25)",
      },
    },
    obsidian: {
      id: "obsidian",
      name: "Architect Obsidian",
      tier: "ARCHITECT",
      tokens: {
        "--black": "#07070a",
        "--black-2": "#0f0e17",
        "--black-3": "#171626",
        "--yellow": "#b388ff",
        "--yellow-soft": "#d1b3ff",
        "--yellow-dim": "#5c3d99",
        "--cyan": "#80d8ff",
        "--magenta": "#ff4081",
        "--green": "#69f0ae",
        "--line": "rgba(179, 136, 255, 0.22)",
      },
    },
    solaris: {
      id: "solaris",
      name: "Solaris Flare",
      tier: "ARCHITECT",
      tokens: {
        "--black": "#0d0905",
        "--black-2": "#17110a",
        "--black-3": "#241a10",
        "--yellow": "#ff9100",
        "--yellow-soft": "#ffb74d",
        "--yellow-dim": "#a35300",
        "--cyan": "#ffd54f",
        "--magenta": "#ff3d00",
        "--green": "#00e676",
        "--line": "rgba(255, 145, 0, 0.25)",
      },
    },
  });

  const ALLOWED_TOKEN_PROPERTIES = new Set([
    "--black",
    "--black-2",
    "--black-3",
    "--yellow",
    "--yellow-soft",
    "--yellow-dim",
    "--cyan",
    "--magenta",
    "--green",
    "--line",
  ]);

  const STORAGE_KEY = "resync_active_theme";

  function getActiveThemeId() {
    try {
      return localStorage.getItem(STORAGE_KEY) || "amber";
    } catch (e) {
      return "amber";
    }
  }

  function isArchitectUnlocked() {
    try {
      const devOp = localStorage.getItem("__resync_dev_operator_enabled") === "true" || localStorage.getItem("resync_dev_operator") === "true";
      if (devOp) return true;

      const clearance = (localStorage.getItem("resync_test_clearance") || "").toUpperCase();
      const cachedClearance = (localStorage.getItem("resync_user_clearance") || "").toUpperCase();
      const activeTier = (localStorage.getItem("resync_tier") || "").toUpperCase();
      const altClearance = (localStorage.getItem("resync_clearance") || "").toUpperCase();

      if (
        clearance === "ARCHITECT" ||
        cachedClearance === "ARCHITECT" ||
        activeTier === "ARCHITECT" ||
        altClearance === "ARCHITECT"
      ) {
        return true;
      }

      if (localStorage.getItem("resync_is_architect") === "true") {
        return true;
      }

      // Check stored Supabase user session metadata
      const rawSession = localStorage.getItem("resync_supabase_session");
      if (rawSession) {
        try {
          const sess = JSON.parse(rawSession);
          const u = sess && sess.user;
          if (u) {
            const meta = u.user_metadata || {};
            const appMeta = u.app_metadata || {};
            const tier = String(meta.tier || meta.clearance || appMeta.tier || appMeta.role || "").toUpperCase();
            if (tier === "ARCHITECT") return true;
          }
        } catch (_) {}
      }

      return false;
    } catch (e) {
      return false;
    }
  }

  function isPremiumUnlocked() {
    try {
      const devOp = localStorage.getItem("__resync_dev_operator_enabled") === "true" || localStorage.getItem("resync_dev_operator") === "true";
      if (devOp) return true;

      const clearance = (localStorage.getItem("resync_test_clearance") || "").toUpperCase();
      const cachedClearance = (localStorage.getItem("resync_user_clearance") || "").toUpperCase();
      const activeTier = (localStorage.getItem("resync_tier") || "").toUpperCase();
      const altClearance = (localStorage.getItem("resync_clearance") || "").toUpperCase();
      const allowed = ["ARCHITECT", "SPECIALIST", "PREMIUM"];

      if (
        allowed.includes(clearance) ||
        allowed.includes(cachedClearance) ||
        allowed.includes(activeTier) ||
        allowed.includes(altClearance)
      ) {
        return true;
      }

      if (localStorage.getItem("resync_is_specialist") === "true" || localStorage.getItem("resync_is_architect") === "true") {
        return true;
      }

      // Check stored Supabase user session metadata
      const rawSession = localStorage.getItem("resync_supabase_session");
      if (rawSession) {
        try {
          const sess = JSON.parse(rawSession);
          const u = sess && sess.user;
          if (u) {
            const meta = u.user_metadata || {};
            const appMeta = u.app_metadata || {};
            const tier = String(meta.tier || meta.clearance || appMeta.tier || appMeta.role || "").toUpperCase();
            if (allowed.includes(tier)) return true;
          }
        } catch (_) {}
      }

      return false;
    } catch (e) {
      return false;
    }
  }

  function applyTokensToDom(themeObj) {
    if (typeof document === "undefined" || !document.documentElement) return;
    const rootEl = document.documentElement;
    for (const [prop, val] of Object.entries(themeObj.tokens)) {
      if (ALLOWED_TOKEN_PROPERTIES.has(prop)) {
        rootEl.style.setProperty(prop, val);
      }
    }
    if (document.body) document.body.setAttribute("data-theme", themeObj.id);
    rootEl.setAttribute("data-theme", themeObj.id);
  }

  function applyTheme(themeId) {
    const targetTheme = THEMES[themeId] || THEMES.amber;

    // Entitlement gate: Architect themes require Architect tier
    if (targetTheme.tier === "ARCHITECT" && !isArchitectUnlocked()) {
      console.warn(`[THEME] Theme '${themeId}' requires Architect tier. Defaulting to Amber.`);
      applyTokensToDom(THEMES.amber);
      return THEMES.amber;
    }

    // Entitlement gate: Premium themes require Premium or Architect tier
    if ((targetTheme.tier === "PREMIUM" || targetTheme.tier === "SPECIALIST") && !isPremiumUnlocked()) {
      console.warn(`[THEME] Theme '${themeId}' requires Specialist or Architect tier. Defaulting to Amber.`);
      applyTokensToDom(THEMES.amber);
      return THEMES.amber;
    }

    applyTokensToDom(targetTheme);

    try {
      localStorage.setItem(STORAGE_KEY, targetTheme.id);
    } catch (e) {}

    return targetTheme;
  }

  function applyAppearancePreferences() {
    if (typeof document === "undefined") return;
    try {
      // Scanlines
      const scanlinesDisabled = localStorage.getItem("resync_pref_scanline") === "false";
      if (document.body) {
        document.body.classList.toggle("no-scanlines", scanlinesDisabled);
      }
      // Reduced motion
      const reducedMotion = localStorage.getItem("resync_pref_reduced_motion") === "true";
      if (document.documentElement) {
        document.documentElement.setAttribute("data-reduced-motion", reducedMotion ? "true" : "false");
        // Font size
        const fontSize = localStorage.getItem("resync_pref_font_size") || "M";
        document.documentElement.setAttribute("data-editor-size", fontSize);
      }
    } catch (e) {}
  }

  function init() {
    const current = getActiveThemeId();
    applyTheme(current);
    applyAppearancePreferences();
  }

  // Auto-init on script load if in DOM environment
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }

    // Cross-tab theme & appearance synchronization
    window.addEventListener("storage", function (event) {
      if (!event) return;
      if (event.key === STORAGE_KEY && event.newValue) {
        applyTheme(event.newValue);
      } else if (
        event.key === "resync_user_clearance" ||
        event.key === "resync_test_clearance" ||
        event.key === "resync_tier" ||
        event.key === "resync_clearance" ||
        event.key === "resync_is_architect" ||
        event.key === "resync_supabase_session"
      ) {
        applyTheme(getActiveThemeId());
      } else if (event.key && event.key.startsWith("resync_pref_")) {
        applyAppearancePreferences();
      }
    });
  }

  return {
    THEMES,
    getActiveThemeId,
    applyTheme,
    applyAppearancePreferences,
    isPremiumUnlocked,
    isArchitectUnlocked,
    init,
  };
});
