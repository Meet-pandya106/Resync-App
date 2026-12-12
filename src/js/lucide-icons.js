/**
 * Re-Sync — Unified Lucide SVG Icon Hydrator & Helper
 * Automatically converts <i data-lucide="..."> elements (including dynamic innerHTML)
 * into crisp inline Lucide SVG icons compatible with strict CSP (script-src 'self').
 */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  function ensureStyles() {
    if (document.getElementById("resync-lucide-styles")) return;
    const style = document.createElement("style");
    style.id = "resync-lucide-styles";
    style.textContent = `
      svg.lucide, .resync-icon {
        width: 1em;
        height: 1em;
        display: inline-block;
        vertical-align: -0.15em;
        flex-shrink: 0;
        stroke-width: 2;
      }
      .lucide-inline-gap {
        margin-right: 4px;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  let isHydrating = false;
  let observer = null;
  let isObserving = false;

  function render(root) {
    ensureStyles();
    if (isHydrating) return;
    if (!window.lucide || typeof window.lucide.createIcons !== "function") return;
    const scope = root && root.nodeType === 1 ? root : document;
    const pending = scope.querySelectorAll ? scope.querySelectorAll("i[data-lucide]") : null;
    if (!pending || !pending.length) return;

    isHydrating = true;
    if (observer && isObserving) {
      observer.takeRecords();
      observer.disconnect();
      isObserving = false;
    }
    try {
      window.lucide.createIcons({
        icons: window.lucide.icons || undefined,
        attrs: {
          "aria-hidden": "true",
        },
      });
      // Prevent hydrated <svg data-lucide> or unknown <i data-lucide> from re-triggering Lucide/MutationObserver
      const renderedSvgs = document.querySelectorAll("svg[data-lucide]");
      for (let i = 0; i < renderedSvgs.length; i++) {
        const svg = renderedSvgs[i];
        const iconName = svg.getAttribute("data-lucide");
        svg.removeAttribute("data-lucide");
        if (iconName) svg.setAttribute("data-lucide-rendered", iconName);
      }
      const remaining = document.querySelectorAll("i[data-lucide]");
      for (let i = 0; i < remaining.length; i++) {
        const el = remaining[i];
        const iconName = el.getAttribute("data-lucide");
        el.removeAttribute("data-lucide");
        if (iconName) el.setAttribute("data-lucide-unknown", iconName);
      }
    } catch (e) {
      // ignore hydration errors on detached nodes
    } finally {
      isHydrating = false;
      if (observer && document.body && !isObserving) {
        observer.takeRecords();
        observer.observe(document.body, { childList: true, subtree: true });
        isObserving = true;
      }
    }
  }

  function iconHtml(name, extraClass) {
    const safeName = String(name || "").replace(/[^a-z0-9-]/gi, "");
    const safeCls = String(extraClass || "").replace(/[^a-z0-9\-_\s]/gi, "");
    const cls = safeCls ? `resync-icon ${safeCls}` : "resync-icon";
    return `<i data-lucide="${safeName}" class="${cls}" aria-hidden="true"></i>`;
  }

  function setWithIcon(el, iconName, text) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    if (iconName) {
      const iEl = document.createElement("i");
      iEl.setAttribute("data-lucide", String(iconName));
      iEl.className = "resync-icon";
      iEl.setAttribute("aria-hidden", "true");
      el.appendChild(iEl);
      if (text) {
        el.appendChild(document.createTextNode(" " + text));
      }
    } else if (text) {
      el.appendChild(document.createTextNode(text));
    }
    render(el);
  }

  function startObserver() {
    ensureStyles();
    render();
    if (typeof MutationObserver !== "function" || !document.body) return;
    observer = new MutationObserver(function (mutations) {
      if (isHydrating) return;
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        if (!added || !added.length) continue;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          if (
            node.nodeType === 1 &&
            ((node.tagName === "I" && node.hasAttribute("data-lucide")) ||
              (node.querySelector && node.querySelector("i[data-lucide]")))
          ) {
            render();
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    isObserving = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }

  window.ResyncIcons = {
    render: render,
    html: iconHtml,
    setWithIcon: setWithIcon,
  };
})();
