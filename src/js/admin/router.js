/**
 * Re-Sync Admin Console Hash Router
 * Maps URL hash routes to view renderers with DOM isolation and link state tracking.
 */

class AdminRouter {
  constructor() {
    this.container = null;
    this.currentRoute = null;
    this.abortController = null;

    this.routes = {
      overview: (c) => window.AdminViews.renderOverview(c),
      dashboard: (c) => window.AdminViews.renderOverview(c),
      users: (c) => window.AdminViews.renderUsers(c),
      challenges: (c) => window.AdminViews.renderChallenges(c),
      submissions: (c) => window.AdminViews.renderSubmissions(c),
      runner: (c) => window.AdminViews.renderRunner(c),
      system: (c) => window.AdminViews.renderSystem(c),
      audit: (c) => window.AdminViews.renderAudit(c),
      payments: (c) => window.AdminViews.renderPayments(c),
      ai: (c) => window.AdminViews.renderAi(c),
      settings: (c) => window.AdminViews.renderSettings(c),
      approvals: (c) => window.AdminViews.renderApprovals(c),
      incidents: (c) => window.AdminViews.renderIncidents(c),
      email: (c) => window.AdminViews.renderEmail(c),
      entitlements: (c) => window.AdminViews.renderEntitlements(c),
    };

    this.handleHashChange = this.handleHashChange.bind(this);
  }

  init(containerElement) {
    this.container = containerElement || document.getElementById("admin-content");
    window.addEventListener("hashchange", this.handleHashChange);

    // Initial dispatch
    if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/") {
      window.location.hash = "#/overview";
    } else {
      this.handleHashChange();
    }
  }

  destroy() {
    window.removeEventListener("hashchange", this.handleHashChange);
  }

  handleHashChange() {
    const rawHash = window.location.hash.replace(/^#\/?/, "");
    const parts = rawHash.split("/").filter(Boolean);
    const viewName = parts[0] || "overview";

    if (!this.routes[viewName]) {
      console.warn(`[AdminRouter] Route not found: ${viewName}, redirecting to overview`);
      window.location.hash = "#/overview";
      return;
    }

    this.currentRoute = viewName;
    this.updateActiveNavLinks(viewName);

    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();

    // Render target view with robust error boundary
    const renderFn = this.routes[viewName];
    if (this.container && typeof renderFn === "function") {
      try {
        const renderPromise = renderFn(this.container);
        if (renderPromise && typeof renderPromise.catch === "function") {
          renderPromise.catch((err) => {
            console.error(`[AdminRouter] Async view error in route "${viewName}":`, err);
            this.renderErrorState(viewName, err);
          });
        }
      } catch (err) {
        console.error(`[AdminRouter] Synchronous view error in route "${viewName}":`, err);
        this.renderErrorState(viewName, err);
      }
    }
  }

  renderErrorState(viewName, err) {
    if (!this.container) return;
    const errBox = document.createElement("div");
    errBox.className = "view-error-boundary";
    errBox.style.cssText =
      "margin: 2rem; padding: 1.5rem; background: var(--black-2); border: 1px solid var(--magenta); border-radius: 6px;";

    const title = document.createElement("h3");
    title.style.cssText =
      "color: var(--magenta); font-family: 'Share Tech Mono', monospace; margin-bottom: 0.5rem;";
    title.textContent = `[ VIEW EXECUTION FAULT: /${viewName} ]`;

    const desc = document.createElement("p");
    desc.style.cssText = "color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1rem;";
    desc.textContent = `An error occurred while executing the ${viewName} module: ${err && err.message ? err.message : String(err)}`;

    const btn = document.createElement("button");
    btn.className = "btn btn-primary";
    btn.textContent = "RELOAD VIEW";
    btn.addEventListener("click", () => this.handleHashChange());

    errBox.appendChild(title);
    errBox.appendChild(desc);
    errBox.appendChild(btn);

    this.container.replaceChildren(errBox);
  }

  updateActiveNavLinks(activeRoute) {
    const links = document.querySelectorAll(".nav-link[data-route]");
    links.forEach((link) => {
      const target = link.getAttribute("data-route");
      if (target === activeRoute || (activeRoute === "overview" && target === "dashboard")) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });
  }
}

window.adminRouter = new AdminRouter();
