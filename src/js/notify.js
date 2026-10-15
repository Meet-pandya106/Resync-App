/**
 * Re-Sync — Cybernetic Notification Engine (P4-T3)
 * Non-blocking, terminal-themed floating notifications to replace native alert() dialogs
 */

(function () {
  function escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  }

  function createNotificationContainer() {
    let container = document.getElementById("notification-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "notification-container";
      container.style.cssText =
        "position: fixed; bottom: 24px; right: 24px; z-index: 999999; display: flex; flex-direction: column; gap: 10px; max-width: 420px; pointer-events: none;";
      document.body.appendChild(container);
    }
    return container;
  }

  function showNotification(type, message, options) {
    options = options || {};
    const container = createNotificationContainer();

    const card = document.createElement("div");
    card.className = "resync-notify resync-notify--" + type;
    card.style.cssText =
      "pointer-events: auto; display: flex; align-items: flex-start; gap: 12px; padding: 14px 18px; background: rgba(10, 10, 10, 0.95); border: 1px solid var(--border-color, #27272a); border-left: 4px solid var(--accent, #f4d900); border-radius: 4px; box-shadow: 0 10px 25px rgba(0,0,0,0.7); color: #ededed; font-family: 'Share Tech Mono', monospace; font-size: 0.85rem; animation: notifySlideIn 0.3s ease forwards; transition: opacity 0.3s, transform 0.3s;";

    const colors = {
      error: { accent: "#ef4444", icon: "[!]" },
      success: { accent: "#10b981", icon: "[OK]" },
      warning: { accent: "#f59e0b", icon: "[?]" },
      info: { accent: "#06b6d4", icon: "[i]" },
    };

    const theme = colors[type] || colors.info;
    card.style.borderLeftColor = theme.accent;

    card.innerHTML =
      '<span style="color:' +
      theme.accent +
      '; font-weight: bold; flex-shrink: 0;">' +
      theme.icon +
      "</span>" +
      '<span style="flex: 1; line-height: 1.4;">' +
      escapeHtml(message) +
      "</span>" +
      '<button class="notify-close-btn" style="background: none; border: none; color: #71717a; cursor: pointer; font-size: 1.1rem; line-height: 1; padding: 0;">&times;</button>';

    const closeBtn = card.querySelector(".notify-close-btn");
    closeBtn.addEventListener("click", function () {
      dismiss(card);
    });

    container.appendChild(card);

    if (!options.persist) {
      setTimeout(function () {
        dismiss(card);
      }, options.duration || 5000);
    }

    function dismiss(el) {
      el.style.opacity = "0";
      el.style.transform = "translateX(20px)";
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 300);
    }
  }

  window.showNotification = showNotification;
})();
