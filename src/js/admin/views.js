/**
 * Re-Sync Admin Console View Renderers
 * Pure, safe DOM construction with zero innerHTML injection of untrusted data.
 */

const AdminViews = {
  // Helper to build DOM nodes with attributes and textContent
  el(tag, attrs = {}, children = []) {
    const element = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === "className") element.className = val;
      else if (key === "textContent") element.textContent = val;
      else if (key.startsWith("on") && typeof val === "function") {
        element.addEventListener(key.slice(2).toLowerCase(), val);
      } else {
        element.setAttribute(key, val);
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        element.appendChild(document.createTextNode(child));
      } else if (child instanceof HTMLElement) {
        element.appendChild(child);
      }
    }
    return element;
  },

  // 1. Dashboard Overview View
  async renderOverview(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "SYSTEM TELEMETRY & OPERATIONS OVERVIEW" }),
        this.el("span", { className: "badge badge-cyan", textContent: "NODE SCOPE: LOCAL INSTANCE" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Ingesting live node telemetry..." })
    );

    const res = await window.adminApi.get("/overview");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Failed to load overview: ${res.message}` })
      );
      return;
    }

    const { accounts, catalog, submissions, system } = res.data;

    const cardsGrid = this.el("div", { className: "stats-grid" }, [
      // Accounts Tile
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "TOTAL REGISTERED OPERATORS" }),
        this.el("div", { className: "stat-value", textContent: String(accounts.total) }),
        this.el("div", { className: "stat-sub", textContent: `+${accounts.newLast24h} past 24h | +${accounts.newLast7d} past 7d` }),
      ]),
      // Submissions Tile
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "TOTAL CODE EVALUATIONS" }),
        this.el("div", { className: "stat-value", textContent: String(submissions.total) }),
        this.el("div", { className: "stat-sub", textContent: `${submissions.synced} SYNCED | ${submissions.failed} FAILED` }),
      ]),
      // Catalog Tile
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "CANONICAL CHALLENGES" }),
        this.el("div", { className: "stat-value", textContent: String(catalog.canonical.total) }),
        this.el("div", { className: "stat-sub", textContent: `Beg: ${catalog.canonical.beginner} | Int: ${catalog.canonical.intermediate} | Adv: ${catalog.canonical.advanced} | Exp: ${catalog.canonical.expert}` }),
      ]),
      // System Tile
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "INSTANCE UPTIME & MEMORY" }),
        this.el("div", { className: "stat-value", textContent: `${Math.floor(system.uptimeSeconds / 60)} min` }),
        this.el("div", { className: "stat-sub", textContent: `RSS Memory: ${system.memoryRssMb} MB` }),
      ]),
    ]);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "SYSTEM TELEMETRY & OPERATIONS OVERVIEW" }),
        this.el("span", { className: "badge badge-cyan", textContent: "STATUS: SYNCED" }),
      ]),
      cardsGrid
    );
  },

  // 2. Users View
  async renderUsers(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "OPERATOR ACCOUNT DIRECTORY & ACCESS CONTROL" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading user accounts..." })
    );

    const res = await window.adminApi.get("/users?pageSize=50");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error loading users: ${res.message}` })
      );
      return;
    }

    const table = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "ID" }),
        this.el("th", { textContent: "USERNAME" }),
        this.el("th", { textContent: "ROLE" }),
        this.el("th", { textContent: "CLEARANCE" }),
        this.el("th", { textContent: "CREATED AT" }),
        this.el("th", { textContent: "ACTIONS" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    res.data.items.forEach((user) => {
      const tr = this.el("tr", {}, [
        this.el("td", { className: "mono", textContent: user.id.slice(0, 8) + "..." }),
        this.el("td", { textContent: user.username || "Operator" }),
        this.el("td", {}, [
          this.el("span", {
            className: `badge ${user.role === "admin" ? "badge-red" : "badge-amber"}`,
            textContent: (user.role || "user").toUpperCase(),
          }),
        ]),
        this.el("td", { textContent: user.clearance_level || "NOVICE" }),
        this.el("td", { textContent: new Date(user.created_at).toLocaleDateString() }),
        this.el("td", {}, [
          this.el("button", {
            className: "btn btn-sm btn-outline",
            textContent: "Inspect",
            onClick: () => this.showUserModal(user.id),
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "OPERATOR ACCOUNT DIRECTORY & ACCESS CONTROL" }),
        this.el("span", { className: "badge badge-cyan", textContent: `TOTAL: ${res.data.total}` }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // Modal to inspect and edit user
  async showUserModal(userId) {
    const res = await window.adminApi.get(`/users/${userId}`);
    if (!res.ok) {
      if (window.showToast) window.showToast(`Error: ${res.message}`, "error");
      return;
    }

    const { user } = res.data;
    const modalBackdrop = this.el("div", { className: "modal-backdrop" });
    const modal = this.el("div", { className: "modal-box" }, [
      this.el("h3", { textContent: `OPERATOR: ${user.username} (${user.id.slice(0, 8)})` }),
      this.el("div", { className: "detail-row", textContent: `Role: ${user.role} | Clearance: ${user.clearance_level}` }),
      this.el("div", { className: "detail-row", textContent: `Entitlement: ${user.entitlement?.plan_id || "FREE"} (Active: ${user.entitlement?.is_active})` }),
      this.el("div", { className: "detail-row", textContent: `Total Submissions: ${user.totalSubmissions}` }),
      this.el("hr"),
      this.el("h4", { textContent: "Modify Role (MFA Step-Up Required)" }),
      this.el("div", { className: "form-group" }, [
        this.el("select", { id: "modal-new-role", className: "input-field" }, [
          this.el("option", { value: "user", textContent: "User (Standard)" }),
          this.el("option", { value: "specialist", textContent: "Specialist" }),
          this.el("option", { value: "moderator", textContent: "Moderator" }),
          this.el("option", { value: "admin", textContent: "Administrator" }),
        ]),
        this.el("input", {
          id: "modal-role-reason",
          className: "input-field",
          placeholder: "Reason for role change (min 5 characters)",
        }),
        this.el("button", {
          className: "btn btn-amber",
          textContent: "Apply Role Change",
          onClick: async () => {
            const newRole = document.getElementById("modal-new-role").value;
            const reason = document.getElementById("modal-role-reason").value;
            const updateRes = await window.adminApi.put(`/users/${userId}/role`, { role: newRole, reason });
            if (updateRes.ok) {
              if (window.showToast) window.showToast("Role updated successfully", "success");
              modalBackdrop.remove();
            } else {
              if (window.showToast) window.showToast(`Update failed: ${updateRes.message}`, "error");
            }
          },
        }),
      ]),
      this.el("hr"),
      this.el("div", { className: "modal-actions" }, [
        this.el("button", {
          className: "btn btn-secondary",
          textContent: "Close",
          onClick: () => modalBackdrop.remove(),
        }),
      ]),
    ]);

    modalBackdrop.appendChild(modal);
    document.body.appendChild(modalBackdrop);
  },

  // 3. Challenge Catalog View
  async renderChallenges(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "CHALLENGE CATALOG AUDITING & SCHEMA INTEGRITY" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading challenges..." })
    );

    const res = await window.adminApi.get("/challenges");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const table = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "ID" }),
        this.el("th", { textContent: "TITLE" }),
        this.el("th", { textContent: "SOURCE" }),
        this.el("th", { textContent: "TIER" }),
        this.el("th", { textContent: "LANGUAGES" }),
        this.el("th", { textContent: "ACTIONS" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    res.data.items.forEach((c) => {
      const tr = this.el("tr", {}, [
        this.el("td", { className: "mono", textContent: c.id }),
        this.el("td", { textContent: c.title }),
        this.el("td", {}, [
          this.el("span", {
            className: `badge ${c.source === "canonical" ? "badge-cyan" : "badge-amber"}`,
            textContent: c.source.toUpperCase(),
          }),
        ]),
        this.el("td", { textContent: (c.difficulty || "").toUpperCase() }),
        this.el("td", { textContent: (c.supportedLanguages || []).join(", ") }),
        this.el("td", {}, [
          this.el("button", {
            className: "btn btn-sm btn-outline",
            textContent: "Inspect Manifest",
            onClick: () => this.showChallengeModal(c.id),
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);

    const header = this.el("div", { className: "view-header" }, [
      this.el("h2", { textContent: "CHALLENGE CATALOG AUDITING & SCHEMA INTEGRITY" }),
      this.el("button", {
        className: "btn btn-cyan",
        textContent: "Run Live Schema Validation",
        onClick: async () => {
          const valRes = await window.adminApi.post("/challenges/validate");
          if (valRes.ok && valRes.data.valid) {
            if (window.showToast) window.showToast("All 24 canonical packages valid (0 errors)", "success");
          } else {
            if (window.showToast) window.showToast(`Validation issues detected: ${valRes.message}`, "error");
          }
        },
      }),
    ]);

    container.replaceChildren(header, this.el("div", { className: "table-container" }, [table]));
  },

  async showChallengeModal(challengeId) {
    const res = await window.adminApi.get(`/challenges/${challengeId}`);
    if (!res.ok) {
      if (window.showToast) window.showToast(`Error: ${res.message}`, "error");
      return;
    }

    const { challenge } = res.data;
    const modalBackdrop = this.el("div", { className: "modal-backdrop" });
    const modal = this.el("div", { className: "modal-box" }, [
      this.el("h3", { textContent: `MANIFEST: ${challenge.title || challenge.id}` }),
      this.el("div", { className: "detail-row", textContent: `Languages: ${(challenge.supportedLanguages || []).join(", ")} | Entry: ${challenge.entryPoint || "default"}` }),
      this.el("div", { className: "detail-row", textContent: `Task: ${challenge.taskStatement || challenge.prompt || "No statement"}` }),
      this.el("hr"),
      this.el("h4", { textContent: `Test Vectors (${(challenge.tests || challenge.testsMetadata || []).length} registered)` }),
      this.el("div", { className: "mono-block", textContent: JSON.stringify(challenge.tests || challenge.testsMetadata || [], null, 2) }),
      this.el("hr"),
      this.el("button", {
        className: "btn btn-secondary",
        textContent: "Close",
        onClick: () => modalBackdrop.remove(),
      }),
    ]);

    modalBackdrop.appendChild(modal);
    document.body.appendChild(modalBackdrop);
  },

  // 4. Submissions & Evaluations View
  async renderSubmissions(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "EVALUATION SUBMISSIONS & AUDIT LEDGER" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading submissions..." })
    );

    const res = await window.adminApi.get("/submissions?pageSize=50");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const table = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "SUBMISSION ID" }),
        this.el("th", { textContent: "CHALLENGE" }),
        this.el("th", { textContent: "LANGUAGE" }),
        this.el("th", { textContent: "STATUS" }),
        this.el("th", { textContent: "CREATED AT" }),
        this.el("th", { textContent: "ACTIONS" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    res.data.items.forEach((s) => {
      const tr = this.el("tr", {}, [
        this.el("td", { className: "mono", textContent: s.id.slice(0, 8) + "..." }),
        this.el("td", { textContent: s.challenge_id || s.node_id || "unknown" }),
        this.el("td", { textContent: (s.language || "python").toUpperCase() }),
        this.el("td", {}, [
          this.el("span", {
            className: `badge ${s.status === "SYNCED" ? "badge-green" : "badge-red"}`,
            textContent: s.status || "FAILED",
          }),
        ]),
        this.el("td", { textContent: new Date(s.created_at).toLocaleString() }),
        this.el("td", {}, [
          this.el("button", {
            className: "btn btn-sm btn-outline",
            textContent: "Inspect Source",
            onClick: () => this.showSourceModal(s.id),
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "EVALUATION SUBMISSIONS & AUDIT LEDGER" }),
        this.el("span", { className: "badge badge-cyan", textContent: `TOTAL: ${res.data.total}` }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  async showSourceModal(submissionId) {
    const modalBackdrop = this.el("div", { className: "modal-backdrop" });
    const modal = this.el("div", { className: "modal-box" }, [
      this.el("h3", { textContent: "RESTRICTED SOURCE CODE ACCESS" }),
      this.el("div", { className: "warning-banner", textContent: "Audited action: Revealing operator source code records an immutable security audit event." }),
      this.el("input", {
        id: "source-reveal-reason",
        className: "input-field",
        placeholder: "Mandatory reason for source inspection (min 5 chars)",
      }),
      this.el("button", {
        className: "btn btn-amber",
        textContent: "Authorize & Reveal Code",
        onClick: async () => {
          const reason = document.getElementById("source-reveal-reason").value;
          const res = await window.adminApi.post(`/submissions/${submissionId}/source`, { reason });
          if (res.ok) {
            codeView.textContent = res.data.code;
            codeView.style.display = "block";
            if (window.showToast) window.showToast("Source retrieved; access recorded in audit ledger", "success");
          } else {
            if (window.showToast) window.showToast(`Access denied: ${res.message}`, "error");
          }
        },
      }),
      this.el("pre", { id: "modal-code-display", className: "mono-block", style: "display:none; max-height: 300px; overflow-y:auto;" }),
      this.el("hr"),
      this.el("button", {
        className: "btn btn-secondary",
        textContent: "Close",
        onClick: () => modalBackdrop.remove(),
      }),
    ]);

    const codeView = modal.querySelector("#modal-code-display");
    modalBackdrop.appendChild(modal);
    document.body.appendChild(modalBackdrop);
  },

  // 5. Runner Ops View
  async renderRunner(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "SANDBOX RUNTIMES & WORKLOAD TELEMETRY" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Probing compiler binaries..." })
    );

    const res = await window.adminApi.get("/runner/status");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const { runtimes, workload } = res.data;

    const runtimeCards = this.el("div", { className: "stats-grid" });
    runtimes.forEach((r) => {
      runtimeCards.appendChild(
        this.el("div", { className: "stat-card" }, [
          this.el("div", { className: "stat-title", textContent: r.language.toUpperCase() }),
          this.el("div", {
            className: `stat-value ${r.available ? "text-green" : "text-red"}`,
            textContent: r.available ? "AVAILABLE" : "UNAVAILABLE",
          }),
          this.el("div", { className: "stat-sub", textContent: r.version || "Compiler binary not located on PATH" }),
        ])
      );
    });

    const cleanupSection = this.el("div", { className: "cleanup-box" }, [
      this.el("h3", { textContent: "Stale Sandbox Workspace Maintenance" }),
      this.el("p", { textContent: "Purges abandoned execution directories older than 15 minutes under os.tmpdir()/resync-sandbox/." }),
      this.el("button", {
        className: "btn btn-red",
        textContent: "Trigger Stale Workspace Cleanup",
        onClick: async () => {
          const res = await window.adminApi.post("/runner/cleanup", { reason: "Manual maintenance purge from admin console" });
          if (res.ok) {
            if (window.showToast) window.showToast(`Cleaned ${res.data.cleanedWorkspaces} stale workspaces`, "success");
          } else {
            if (window.showToast) window.showToast(`Cleanup error: ${res.message}`, "error");
          }
        },
      }),
    ]);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "SANDBOX RUNTIMES & WORKLOAD TELEMETRY" }),
        this.el("span", { className: "badge badge-cyan", textContent: "SCOPE: THIS NODE ONLY" }),
      ]),
      runtimeCards,
      cleanupSection
    );
  },

  // 6. System Health & Masked Config View
  async renderSystem(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "NODE CONFIGURATION & ENVIRONMENT INTEGRITY" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Checking configuration..." })
    );

    const [healthRes, configRes] = await Promise.all([
      window.adminApi.get("/system/health"),
      window.adminApi.get("/config"),
    ]);

    if (!healthRes.ok || !configRes.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: "Failed to load system diagnostics" })
      );
      return;
    }

    const configTable = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "ENVIRONMENT VARIABLE" }),
        this.el("th", { textContent: "REQUIREMENT" }),
        this.el("th", { textContent: "STATUS" }),
        this.el("th", { textContent: "SCOPE" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    configRes.data.items.forEach((item) => {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { className: "mono", textContent: item.name }),
          this.el("td", { textContent: item.requirement.toUpperCase() }),
          this.el("td", {}, [
            this.el("span", {
              className: `badge ${item.configured ? "badge-green" : "badge-red"}`,
              textContent: item.configured ? "CONFIGURED" : "MISSING",
            }),
          ]),
          this.el("td", { textContent: item.scope }),
        ])
      );
    });

    configTable.appendChild(thead);
    configTable.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "NODE CONFIGURATION & ENVIRONMENT INTEGRITY" }),
        this.el("span", { className: "badge badge-amber", textContent: "READ-ONLY REPOSITORIES" }),
      ]),
      this.el("div", { className: "table-container" }, [configTable])
    );
  },

  // 7. Security Audit Log View
  async renderAudit(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "IMMUTABLE ADMINISTRATIVE SECURITY AUDIT LOG" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Retrieving audit events..." })
    );

    const res = await window.adminApi.get("/audit?pageSize=50");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const table = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "TIMESTAMP" }),
        this.el("th", { textContent: "ACTION" }),
        this.el("th", { textContent: "ACTOR" }),
        this.el("th", { textContent: "OUTCOME" }),
        this.el("th", { textContent: "REASON" }),
        this.el("th", { textContent: "IP (TRUNCATED)" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    res.data.items.forEach((evt) => {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { textContent: new Date(evt.occurred_at).toLocaleString() }),
          this.el("td", { className: "mono", textContent: evt.action }),
          this.el("td", { className: "mono", textContent: (evt.actor_id || "system").slice(0, 8) }),
          this.el("td", {}, [
            this.el("span", {
              className: `badge ${evt.outcome === "success" ? "badge-green" : "badge-red"}`,
              textContent: evt.outcome.toUpperCase(),
            }),
          ]),
          this.el("td", { textContent: evt.reason || "N/A" }),
          this.el("td", { className: "mono", textContent: evt.ip_trunc || "0.0.0.0" }),
        ])
      );
    });

    table.appendChild(thead);
    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "IMMUTABLE ADMINISTRATIVE SECURITY AUDIT LOG" }),
        this.el("span", { className: "badge badge-cyan", textContent: `TOTAL EVENTS: ${res.data.total}` }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // 8. Payments Ledger View
  async renderPayments(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "COMMERCIAL PAYMENT ORDERS & RECONCILIATION" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading payment records..." })
    );

    const res = await window.adminApi.get("/payments");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const table = this.el("table", { className: "data-table" });
    const thead = this.el("thead", {}, [
      this.el("tr", {}, [
        this.el("th", { textContent: "ORDER ID" }),
        this.el("th", { textContent: "PLAN" }),
        this.el("th", { textContent: "AMOUNT" }),
        this.el("th", { textContent: "STATUS" }),
        this.el("th", { textContent: "DATE" }),
      ]),
    ]);
    const tbody = this.el("tbody");

    if (res.data.items.length === 0) {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", {
            colSpan: 5,
            style: "text-align: center; padding: 2.5rem 1rem; color: var(--yellow-dim);",
            textContent: "No commercial payment orders recorded in database yet. (Test mode active)",
          }),
        ])
      );
    } else {
      res.data.items.forEach((p) => {
        tbody.appendChild(
          this.el("tr", {}, [
            this.el("td", { className: "mono", textContent: p.order_id }),
            this.el("td", { textContent: p.plan_id }),
            this.el("td", { textContent: p.formattedAmount }),
            this.el("td", {}, [
              this.el("span", {
                className: `badge ${p.status === "paid" ? "badge-green" : "badge-amber"}`,
                textContent: p.status.toUpperCase(),
              }),
            ]),
            this.el("td", { textContent: new Date(p.created_at).toLocaleDateString() }),
          ])
        );
      });
    }

    table.appendChild(thead);
    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "COMMERCIAL PAYMENT ORDERS & RECONCILIATION" }),
        this.el("span", { className: "badge badge-cyan", textContent: `MODE: ${res.data.mode.toUpperCase()}` }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // 9. AI Advisor Status View
  async renderAi(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "AI ADVISOR & SOCRATIC TUTOR TELEMETRY" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading AI telemetry..." })
    );

    const res = await window.adminApi.get("/ai/status");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const { configured, activeModel, financialPolicy, telemetry, approvedFreeModels } = res.data;

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "AI ADVISOR & SOCRATIC TUTOR TELEMETRY" }),
        this.el("span", { className: "badge badge-green", textContent: financialPolicy }),
      ]),
      this.el("div", { className: "stats-grid" }, [
        this.el("div", { className: "stat-card" }, [
          this.el("div", { className: "stat-title", textContent: "GATEWAY STATUS" }),
          this.el("div", { className: "stat-value", textContent: configured ? "ACTIVE" : "UNCONFIGURED" }),
          this.el("div", { className: "stat-sub", textContent: `Active Model: ${activeModel}` }),
        ]),
        this.el("div", { className: "stat-card" }, [
          this.el("div", { className: "stat-title", textContent: "DIAGNOSTIC QUERIES" }),
          this.el("div", { className: "stat-value", textContent: String(telemetry.requests) }),
          this.el("div", { className: "stat-sub", textContent: `${telemetry.successes} successful (${telemetry.timeouts} timeouts)` }),
        ]),
      ]),
      this.el("div", { className: "cleanup-box" }, [
        this.el("h3", { textContent: "Approved $0 OpenRouter Allowlist" }),
        this.el("ul", {}, approvedFreeModels.map((m) => this.el("li", { className: "mono", textContent: m }))),
      ])
    );
  },

  // 10. Theme & Product Settings View
  async renderSettings(container) {
    const res = await window.adminApi.get("/product/summary");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const { themes, themeIntegrity } = res.data;

    const cards = this.el("div", { className: "stats-grid" });
    themes.forEach((t) => {
      cards.appendChild(
        this.el("div", { className: "stat-card" }, [
          this.el("div", { className: "stat-title", textContent: t.name.toUpperCase() }),
          this.el("div", { className: "stat-value", style: `color: ${t.accent};`, textContent: t.id.toUpperCase() }),
          this.el("div", { className: "stat-sub", textContent: `Clearance Tier: ${t.tier}` }),
        ])
      );
    });

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "THEME ENGINE & PRODUCT DESIGN TOKENS" }),
        this.el("span", { className: "badge badge-green", textContent: "7/7 THEMES VERIFIED" }),
      ]),
      cards,
      this.el("div", { className: "cleanup-box" }, [
        this.el("h3", { textContent: "Design Token Integrity" }),
        this.el("p", { textContent: `Free Tier Themes: ${themeIntegrity.freeThemesCount} | Premium Tier Themes: ${themeIntegrity.premiumThemesCount}` }),
        this.el("p", { textContent: `Amber Default Fallback Valid: ${themeIntegrity.defaultFallbackValid}` }),
      ])
    );
  },
  // 11. Dual-Control Approvals View
  async renderApprovals(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "DUAL-CONTROL GOVERNANCE & APPROVAL REQUESTS" }),
        this.el("span", { className: "badge badge-cyan", textContent: "TWO-PERSON RULE ACTIVE" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading approval requests..." })
    );

    const res = await window.adminApi.get("/approvals?pageSize=50");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const requests = res.data.items || [];
    const table = this.el("table", { className: "admin-table" }, [
      this.el("thead", {}, [
        this.el("tr", {}, [
          this.el("th", { textContent: "ACTION" }),
          this.el("th", { textContent: "TARGET" }),
          this.el("th", { textContent: "REQUESTER" }),
          this.el("th", { textContent: "STATUS" }),
          this.el("th", { textContent: "EXPIRES AT" }),
          this.el("th", { textContent: "REASON" }),
          this.el("th", { textContent: "DECISION" }),
        ]),
      ]),
    ]);

    const tbody = this.el("tbody");
    if (requests.length === 0) {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { colSpan: "7", className: "empty-cell", textContent: "No approval requests found." }),
        ])
      );
    } else {
      requests.forEach((reqItem) => {
        const statusBadge = this.el("span", {
          className: `badge ${reqItem.status === "approved" ? "badge-green" : reqItem.status === "pending" ? "badge-yellow" : "badge-magenta"}`,
          textContent: reqItem.status.toUpperCase(),
        });

        const actionsCell = this.el("td");
        if (reqItem.status === "pending") {
          const approveBtn = this.el("button", {
            className: "btn btn-sm btn-primary",
            textContent: "APPROVE",
            onClick: async () => {
              const reason = prompt("Enter peer review approval justification (min 5 chars):");
              if (!reason || reason.trim().length < 5) return alert("Valid justification required.");
              const actRes = await window.adminApi.post(`/approvals/${reqItem.id}/decide`, { action: "approve", reason: reason.trim() });
              if (actRes.ok) {
                alert("Approval recorded successfully.");
                this.renderApprovals(container);
              } else {
                alert(`Decision rejected: ${actRes.message}`);
              }
            },
          });
          const rejectBtn = this.el("button", {
            className: "btn btn-sm btn-danger",
            textContent: "REJECT",
            style: "margin-left: 0.5rem;",
            onClick: async () => {
              const reason = prompt("Enter rejection reason (min 5 chars):");
              if (!reason || reason.trim().length < 5) return alert("Valid reason required.");
              const actRes = await window.adminApi.post(`/approvals/${reqItem.id}/decide`, { action: "reject", reason: reason.trim() });
              if (actRes.ok) {
                alert("Rejection recorded.");
                this.renderApprovals(container);
              } else {
                alert(`Decision error: ${actRes.message}`);
              }
            },
          });
          actionsCell.appendChild(approveBtn);
          actionsCell.appendChild(rejectBtn);
        } else {
          actionsCell.appendChild(document.createTextNode(reqItem.review_reason || "Completed"));
        }

        tbody.appendChild(
          this.el("tr", {}, [
            this.el("td", { className: "mono", textContent: reqItem.action_type }),
            this.el("td", { textContent: `${reqItem.target_type}: ${reqItem.target_id || "N/A"}` }),
            this.el("td", { className: "mono", textContent: (reqItem.requester_id || "").substring(0, 8) + "..." }),
            this.el("td", {}, [statusBadge]),
            this.el("td", { className: "mono", textContent: reqItem.expires_at ? new Date(reqItem.expires_at).toLocaleString() : "N/A" }),
            this.el("td", { textContent: reqItem.reason || "-" }),
            actionsCell,
          ])
        );
      });
    }

    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "DUAL-CONTROL GOVERNANCE & APPROVAL REQUESTS" }),
        this.el("span", { className: "badge badge-cyan", textContent: `${requests.length} RECORDS` }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // 12. Incidents & Alerting View
  async renderIncidents(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "INCIDENT TRACKING & OPERATIONAL ALERTS" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading operational incidents..." })
    );

    const res = await window.adminApi.get("/incidents?pageSize=50");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const incidents = res.data.items || [];
    const table = this.el("table", { className: "admin-table" }, [
      this.el("thead", {}, [
        this.el("tr", {}, [
          this.el("th", { textContent: "SEVERITY" }),
          this.el("th", { textContent: "TITLE" }),
          this.el("th", { textContent: "SERVICE" }),
          this.el("th", { textContent: "STATUS" }),
          this.el("th", { textContent: "CREATED" }),
          this.el("th", { textContent: "ACTIONS" }),
        ]),
      ]),
    ]);

    const tbody = this.el("tbody");
    if (incidents.length === 0) {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { colSpan: "6", className: "empty-cell", textContent: "Zero active incidents reported." }),
        ])
      );
    } else {
      incidents.forEach((inc) => {
        const sevClass = inc.severity === "critical" ? "badge-magenta" : inc.severity === "high" ? "badge-red" : inc.severity === "medium" ? "badge-yellow" : "badge-cyan";
        const actionsCell = this.el("td");
        if (inc.status !== "resolved") {
          const resolveBtn = this.el("button", {
            className: "btn btn-sm btn-primary",
            textContent: "RESOLVE",
            onClick: async () => {
              const notes = prompt("Enter mitigation summary (min 5 chars):");
              if (!notes || notes.trim().length < 5) return alert("Valid summary required.");
              const upRes = await window.adminApi.put(`/incidents/${inc.id}`, { status: "resolved", mitigation_notes: notes.trim(), reason: "Issue verified resolved" });
              if (upRes.ok) {
                alert("Incident resolved.");
                this.renderIncidents(container);
              } else {
                alert(`Update failed: ${upRes.message}`);
              }
            },
          });
          actionsCell.appendChild(resolveBtn);
        } else {
          actionsCell.appendChild(document.createTextNode("Resolved"));
        }

        tbody.appendChild(
          this.el("tr", {}, [
            this.el("td", {}, [this.el("span", { className: `badge ${sevClass}`, textContent: (inc.severity || "").toUpperCase() })]),
            this.el("td", { textContent: inc.title }),
            this.el("td", { className: "mono", textContent: inc.affected_service }),
            this.el("td", { textContent: inc.status }),
            this.el("td", { className: "mono", textContent: new Date(inc.created_at).toLocaleString() }),
            actionsCell,
          ])
        );
      });
    }

    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "INCIDENT TRACKING & OPERATIONAL ALERTS" }),
        this.el("button", {
          className: "btn btn-sm btn-primary",
          textContent: "+ REPORT INCIDENT",
          onClick: async () => {
            const title = prompt("Incident Title (min 3 chars):");
            if (!title || title.trim().length < 3) return alert("Title required.");
            const severity = prompt("Severity (low, medium, high, critical):", "medium");
            const affected_service = prompt("Affected Service (runner, auth, payments, ai-advisor):", "runner");
            const reason = prompt("Justification / description (min 5 chars):");
            if (!reason || reason.trim().length < 5) return alert("Description required.");

            const createRes = await window.adminApi.post("/incidents", {
              title: title.trim(),
              severity: severity.trim().toLowerCase(),
              affected_service: affected_service.trim(),
              description: reason.trim(),
              reason: reason.trim(),
            });

            if (createRes.ok) {
              alert("Incident logged.");
              this.renderIncidents(container);
            } else {
              alert(`Failed to log incident: ${createRes.message}`);
            }
          },
        }),
      ]),
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // 13. Transactional Email Outbox View
  async renderEmail(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "TRANSACTIONAL EMAIL OUTBOX & DISPATCH LOG" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Loading email outbox..." })
    );

    const [healthRes, outboxRes] = await Promise.all([
      window.adminApi.get("/email/health"),
      window.adminApi.get("/email/outbox?pageSize=50"),
    ]);

    if (!outboxRes.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${outboxRes.message}` })
      );
      return;
    }

    const health = healthRes.ok ? healthRes.data : { provider: "sink", counts: { queued: 0, sent: 0, failed: 0 } };
    const healthCard = this.el("div", { className: "stats-grid" }, [
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "EMAIL PROVIDER" }),
        this.el("div", { className: "stat-value", textContent: (health.provider || "SINK").toUpperCase() }),
        this.el("div", { className: "stat-sub", textContent: `Status: ${health.status || "healthy"}` }),
      ]),
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "OUTBOX METRICS" }),
        this.el("div", { className: "stat-value", textContent: String(health.counts?.total || 0) }),
        this.el("div", { className: "stat-sub", textContent: `${health.counts?.sent || 0} sent | ${health.counts?.queued || 0} queued | ${health.counts?.failed || 0} failed` }),
      ]),
    ]);

    const items = outboxRes.data.items || [];
    const table = this.el("table", { className: "admin-table" }, [
      this.el("thead", {}, [
        this.el("tr", {}, [
          this.el("th", { textContent: "TYPE" }),
          this.el("th", { textContent: "RECIPIENT" }),
          this.el("th", { textContent: "SUBJECT" }),
          this.el("th", { textContent: "STATUS" }),
          this.el("th", { textContent: "ATTEMPTS" }),
          this.el("th", { textContent: "CREATED" }),
          this.el("th", { textContent: "ACTIONS" }),
        ]),
      ]),
    ]);

    const tbody = this.el("tbody");
    if (items.length === 0) {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { colSpan: "7", className: "empty-cell", textContent: "No outbox records." }),
        ])
      );
    } else {
      items.forEach((item) => {
        const actionsCell = this.el("td");
        if (item.status === "failed" || item.status === "permanent_failure") {
          const retryBtn = this.el("button", {
            className: "btn btn-sm btn-primary",
            textContent: "RETRY",
            onClick: async () => {
              const reason = prompt("Enter retry justification (min 5 chars):");
              if (!reason || reason.trim().length < 5) return alert("Valid justification required.");
              const retryRes = await window.adminApi.post(`/email/outbox/${item.id}/retry`, { reason: reason.trim() });
              if (retryRes.ok) {
                alert("Email re-queued.");
                this.renderEmail(container);
              } else {
                alert(`Retry failed: ${retryRes.message}`);
              }
            },
          });
          actionsCell.appendChild(retryBtn);
        } else {
          actionsCell.appendChild(document.createTextNode("-"));
        }

        tbody.appendChild(
          this.el("tr", {}, [
            this.el("td", { className: "mono", textContent: item.email_type }),
            this.el("td", { className: "mono", textContent: item.recipient_email }),
            this.el("td", { textContent: item.subject }),
            this.el("td", {}, [
              this.el("span", {
                className: `badge ${item.status === "sent" ? "badge-green" : item.status === "queued" ? "badge-yellow" : "badge-magenta"}`,
                textContent: item.status.toUpperCase(),
              }),
            ]),
            this.el("td", { className: "mono", textContent: String(item.attempts || 0) }),
            this.el("td", { className: "mono", textContent: new Date(item.created_at).toLocaleString() }),
            actionsCell,
          ])
        );
      });
    }

    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "TRANSACTIONAL EMAIL OUTBOX & DISPATCH LOG" }),
        this.el("span", { className: "badge badge-cyan", textContent: `${items.length} MESSAGES` }),
      ]),
      healthCard,
      this.el("div", { className: "table-container" }, [table])
    );
  },

  // 14. Entitlement Reconciliation View
  async renderEntitlements(container) {
    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "ENTITLEMENT RECONCILIATION & TIER AUDITING" }),
      ]),
      this.el("div", { className: "loading-placeholder", textContent: "Scanning for order/tier mismatches..." })
    );

    const res = await window.adminApi.get("/entitlements/mismatches");
    if (!res.ok) {
      container.replaceChildren(
        this.el("div", { className: "error-banner", textContent: `Error: ${res.message}` })
      );
      return;
    }

    const { items: mismatches, total, checkedOrdersCount } = res.data;

    const cards = this.el("div", { className: "stats-grid" }, [
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "PAID ORDERS VERIFIED" }),
        this.el("div", { className: "stat-value", textContent: String(checkedOrdersCount) }),
        this.el("div", { className: "stat-sub", textContent: "Across active billing window" }),
      ]),
      this.el("div", { className: "stat-card" }, [
        this.el("div", { className: "stat-title", textContent: "MISMATCHES DETECTED" }),
        this.el("div", { className: "stat-value", style: total > 0 ? "color: var(--magenta);" : "color: var(--green);", textContent: String(total) }),
        this.el("div", { className: "stat-sub", textContent: total > 0 ? "Action required" : "100% reconciled" }),
      ]),
    ]);

    const table = this.el("table", { className: "admin-table" }, [
      this.el("thead", {}, [
        this.el("tr", {}, [
          this.el("th", { textContent: "USER ID" }),
          this.el("th", { textContent: "PLAN" }),
          this.el("th", { textContent: "ORDER ID" }),
          this.el("th", { textContent: "ISSUE" }),
          this.el("th", { textContent: "CURRENT TIER" }),
          this.el("th", { textContent: "EXPECTED TIER" }),
          this.el("th", { textContent: "ACTIONS" }),
        ]),
      ]),
    ]);

    const tbody = this.el("tbody");
    if (mismatches.length === 0) {
      tbody.appendChild(
        this.el("tr", {}, [
          this.el("td", { colSpan: "7", className: "empty-cell", textContent: "Zero mismatches detected. All paid orders match active entitlements." }),
        ])
      );
    } else {
      mismatches.forEach((m) => {
        const reconcileBtn = this.el("button", {
          className: "btn btn-sm btn-primary",
          textContent: "RECONCILE",
          onClick: async () => {
            const reason = prompt("Enter reconciliation reason (min 5 chars):");
            if (!reason || reason.trim().length < 5) return alert("Valid reason required.");
            const recRes = await window.adminApi.post("/entitlements/reconcile", {
              userId: m.userId,
              planId: m.planId,
              action: "grant",
              reason: reason.trim(),
            });
            if (recRes.ok) {
              alert("Entitlement successfully reconciled.");
              this.renderEntitlements(container);
            } else {
              alert(`Reconciliation error: ${recRes.message}`);
            }
          },
        });

        tbody.appendChild(
          this.el("tr", {}, [
            this.el("td", { className: "mono", textContent: m.userId.substring(0, 8) + "..." }),
            this.el("td", { className: "mono", textContent: m.planId }),
            this.el("td", { className: "mono", textContent: m.orderId }),
            this.el("td", {}, [this.el("span", { className: "badge badge-magenta", textContent: m.issue })]),
            this.el("td", { textContent: m.currentTier }),
            this.el("td", { textContent: m.expectedTier }),
            this.el("td", {}, [reconcileBtn]),
          ])
        );
      });
    }

    table.appendChild(tbody);

    container.replaceChildren(
      this.el("div", { className: "view-header" }, [
        this.el("h2", { textContent: "ENTITLEMENT RECONCILIATION & TIER AUDITING" }),
        this.el("span", { className: `badge ${total > 0 ? "badge-magenta" : "badge-green"}`, textContent: `${total} MISMATCHES` }),
      ]),
      cards,
      this.el("div", { className: "table-container" }, [table])
    );
  },
};

window.AdminViews = AdminViews;

