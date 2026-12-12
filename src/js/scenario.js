/*
 * Re-Sync — Scenario Workspace Controller
 * Features:
 * - Tree / DAG Graph Rendering & Drag/Pan/Zoom
 * - Real-time Dependency Failure Propagation & Cascade Resync
 * - Dynamic Behavioral Test Runner
 * - Live Security Threat Scanner & Exploit Rate Calculator (HUD)
 * - Epic Game Finish Screen with Security Grading
 */
(function () {
  "use strict";

  // ---------------- Setup ----------------

  const params = new URLSearchParams(window.location.search);
  const scenarioKey = params.get("id") || "python";
  const scenario = window.ResyncScenarios[scenarioKey] || window.ResyncScenarios["python"];

  if (!scenario) {
    document.body.innerHTML =
      '<p style="color:#ff2e6c;font-family:monospace;padding:40px;">Unknown scenario: ' +
      scenarioKey +
      '</p>';
    return;
  }

  const PROGRESS_KEY = "resync_progress_v2_" + scenario.key;
  const POSITIONS_KEY = "resync_positions_v2_" + scenario.key;
  const START_TIME_KEY = "resync_starttime_" + scenario.key;

  if (!sessionStorage.getItem(START_TIME_KEY)) {
    sessionStorage.setItem(START_TIME_KEY, String(Date.now()));
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveProgress(prog) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog));
    // Also sync to remote Supabase user data if connected
    if (window.ResyncAuth && window.ResyncAuth.saveUserData) {
      window.ResyncAuth.saveUserData(PROGRESS_KEY, prog);
    }
  }

  let progress = loadProgress(); // { [nodeId]: { status: "SYNCED"|"FAILED"|"UNSYNC", code: string, exploitRate: number } }

  function loadPositions() {
    try {
      const raw = localStorage.getItem(POSITIONS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function savePositions(pos) {
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(pos));
  }

  let positions = loadPositions();

  // ---------------- DOM References ----------------

  const scenarioTitle = document.getElementById("scenarioTitle");
  const syncPercentText = document.getElementById("syncPercentText");
  const progressTrack = document.getElementById("progressTrack");
  const canvasWrap = document.getElementById("canvasWrap");
  const canvasInner = document.getElementById("canvasInner");
  const nodeLayer = document.getElementById("nodeLayer");
  const edgeLayer = document.getElementById("edgeLayer");
  const exitBtn = document.getElementById("exitBtn");
  const zoomIn = document.getElementById("zoomIn");
  const zoomOut = document.getElementById("zoomOut");
  const zoomReset = document.getElementById("zoomReset");

  const editorPanel = document.getElementById("editorPanel");
  const editorTag = document.getElementById("editorTag");
  const editorDeps = document.getElementById("editorDeps");
  const editorTitle = document.getElementById("editorTitle");
  const editorPrompt = document.getElementById("editorPrompt");
  const editorClose = document.getElementById("editorClose");
  const nodeTabBar = document.getElementById("nodeTabBar");

  const promptBlock = document.getElementById("promptBlock");
  const promptToggleBtn = document.getElementById("promptToggleBtn");
  const securityHud = document.getElementById("securityHud");
  const hudToggleBtn = document.getElementById("hudToggleBtn");

  const exploitRateBadge = document.getElementById("exploitRateBadge");
  const exploitBarFill = document.getElementById("exploitBarFill");
  const threatList = document.getElementById("threatList");

  const gutter = document.getElementById("gutter");
  const codeHighlight = document.getElementById("codeHighlight");
  const codeInput = document.getElementById("codeInput");
  const codeScroll = document.getElementById("codeScroll");
  const runBtn = document.getElementById("runBtn");
  const resetBtn = document.getElementById("resetBtn");
  const resultTag = document.getElementById("resultTag");
  const consoleOut = document.getElementById("consoleOut");
  const aiAssistBtn = document.getElementById("aiAssistBtn");
  const toast = document.getElementById("toast");

  // Diagnostics Dock References
  const diagnosticsDock = document.getElementById("diagnosticsDock");
  const dockTabs = document.getElementById("dockTabs");
  const tabTests = document.getElementById("tabTests");
  const tabAi = document.getElementById("tabAi");
  const tabTestCount = document.getElementById("tabTestCount");
  const tabAiDot = document.getElementById("tabAiDot");
  const dockStatusSummary = document.getElementById("dockStatusSummary");
  const dockCollapseBtn = document.getElementById("dockCollapseBtn");
  const dockSurface = document.getElementById("dockSurface");
  const valPanel = document.getElementById("valPanel");
  const valSummaryBadge = document.getElementById("valSummaryBadge");
  const valList = document.getElementById("valList");
  const aiDiagPanel = document.getElementById("aiDiagPanel");
  const aiStatusPill = document.getElementById("aiStatusPill");
  const aiDiagBody = document.getElementById("aiDiagBody");

  // Exclusive Architect Chatbot DOM References
  const tabChat = document.getElementById("tabChat");
  const tabChatDot = document.getElementById("tabChatDot");
  const chatPanel = document.getElementById("chatPanel");
  const chatToggleBtn = document.getElementById("chatToggleBtn");
  const chatHeightToggleBtn = document.getElementById("chatHeightToggleBtn");
  const chatClearBtn = document.getElementById("chatClearBtn");
  const chatMessagesContainer = document.getElementById("chatMessagesContainer");
  const chatEmptyBanner = document.getElementById("chatEmptyBanner");
  const chatInput = document.getElementById("chatInput");
  const chatSendBtn = document.getElementById("chatSendBtn");
  const chatIncludeCode = document.getElementById("chatIncludeCode");
  const chatTurnCounter = document.getElementById("chatTurnCounter");
  const chatClearancePill = document.getElementById("chatClearancePill");

  let lastFailureContext = null;
  let hasAiAnalysis = false;

  const completeOverlay = document.getElementById("completeOverlay");
  const completeText = document.getElementById("completeText");
  const victoryGrade = document.getElementById("victoryGrade");
  const statNodesSynced = document.getElementById("statNodesSynced");
  const statSecurityScore = document.getElementById("statSecurityScore");
  const statTimeElapsed = document.getElementById("statTimeElapsed");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  function safeEscape(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  const safeName = safeEscape(scenario.name || scenario.title || "CodeSpace");
  const rawTagline = scenario.tagline || scenario.tag || scenario.summary || "";
  const safeTagline = rawTagline ? safeEscape(rawTagline) : "";
  scenarioTitle.innerHTML = `// <span>${safeName}</span>${safeTagline ? " — " + safeTagline : ""}`;

  // ---------------- Entitlement Gate for Specialist & Architect Scenarios ----------------
  async function verifyScenarioAccess() {
    const isSpecialistTrack = scenarioKey === "c" || scenarioKey === "java";
    const isExpertTrack = scenarioKey === "cpp";
    const isAdvancedCanonical = Boolean(scenario && (scenario.difficultyTier === "advanced" || scenario.difficulty === 3));
    const isExpertCanonical = Boolean(scenario && (scenario.difficultyTier === "expert" || (scenario.difficulty && scenario.difficulty >= 4)));

    if (!isSpecialistTrack && !isExpertTrack && !isAdvancedCanonical && !isExpertCanonical) {
      return;
    }

    if (
      localStorage.getItem("__resync_dev_operator_enabled") === "true" ||
      localStorage.getItem("resync_dev_operator") === "true"
    ) {
      return;
    }

    // Authoritative check via server-side entitlement
    try {
      if (!window.ResyncAuth) return;
      const session = await window.ResyncAuth.getValidSession();
      if (!session || !session.access_token) {
        // In local automated test harness without Supabase
        if (window.__RESYNC_TEST_PROFILE__ && (localStorage.getItem("resync_test_clearance") === "SPECIALIST" || localStorage.getItem("resync_test_clearance") === "ARCHITECT")) {
          return;
        }
        window.location.replace("upgrade.html?reason=upgrade_required");
        return;
      }

      if (window.ResyncApi) {
        const url = await window.ResyncApi.getApiUrl("/api/client/entitlement");
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          credentials: "omit",
        });
        if (res.ok) {
          const data = await res.json();
          const verifiedClearance = data.is_architect || data.clearance === "ARCHITECT" ? "ARCHITECT" : data.clearance === "SPECIALIST" || data.is_specialist ? "SPECIALIST" : data.clearance || "GUEST";
          localStorage.setItem("resync_user_clearance", verifiedClearance);
          if (window.ThemeManager) {
            window.ThemeManager.applyTheme(window.ThemeManager.getActiveThemeId());
          }

          if (isExpertTrack || isExpertCanonical) {
            if (verifiedClearance === "ARCHITECT" || data.is_architect) {
              return;
            }
          } else if (isSpecialistTrack || isAdvancedCanonical) {
            if (
              verifiedClearance === "SPECIALIST" ||
              verifiedClearance === "ARCHITECT" ||
              data.is_architect ||
              data.is_specialist
            ) {
              return;
            }
          }
        }
      }
      window.location.replace("upgrade.html?reason=upgrade_required");
    } catch (e) {
      console.warn("Entitlement verification error:", e);
      window.location.replace("upgrade.html?reason=upgrade_required");
    }
  }

  verifyScenarioAccess();

  // ---------------- Dependency & Propagation State Machine ----------------

  const nodeMap = {};
  scenario.nodes.forEach((n) => {
    nodeMap[n.id] = n;
  });

  // Calculate the current live state of every node
  function getNodeState(nodeId) {
    const node = nodeMap[nodeId];
    if (!node) return "LOCKED";

    const nodeProg = progress[nodeId];

    // Check upstream dependencies
    if (node.dependencies && node.dependencies.length > 0) {
      for (let i = 0; i < node.dependencies.length; i++) {
        const depId = node.dependencies[i];
        const depState = getNodeState(depId);

        if (depState === "FAILED" || depState === "UNSYNC") {
          return "UNSYNC";
        }
        if (depState !== "SYNCED") {
          return "LOCKED";
        }
      }
    }

    // If all dependencies are SYNCED
    if (nodeProg && nodeProg.status === "SYNCED") {
      return "SYNCED";
    }
    if (nodeProg && nodeProg.status === "FAILED") {
      return "FAILED";
    }
    return "READY";
  }

  // Get all downstream descendants of a node (recursive)
  function getDescendantIds(nodeId) {
    const descendants = [];
    const queue = [nodeId];
    const visited = new Set();

    while (queue.length > 0) {
      const current = queue.shift();
      const node = nodeMap[current];
      if (node && node.children) {
        node.children.forEach((childId) => {
          if (!visited.has(childId)) {
            visited.add(childId);
            descendants.push(childId);
            queue.push(childId);
          }
        });
      }
    }
    return descendants;
  }

  // ---------------- Header Progress & Sync Status ----------------

  function updateSyncMetrics() {
    let syncedCount = 0;
    scenario.nodes.forEach((n) => {
      if (getNodeState(n.id) === "SYNCED") syncedCount++;
    });

    const percent = Math.round((syncedCount / scenario.nodes.length) * 100);
    syncPercentText.textContent = percent + "%";
    syncPercentText.style.color =
      percent === 100 ? "var(--green)" : percent > 50 ? "var(--cyan)" : "var(--yellow)";

    progressTrack.innerHTML = scenario.nodes
      .map((n) => {
        const state = getNodeState(n.id);
        let cls = "progress-pip";
        if (state === "SYNCED") cls += " done";
        else if (state === "FAILED") cls += " failed";
        else if (activeNodeId === n.id) cls += " current";
        return `<div class="${cls}" title="${n.name}: ${state}"></div>`;
      })
      .join("");
  }

  // ---------------- Canvas Pan/Zoom Controls ----------------

  let scale = 1;
  let panX = 60;
  let panY = 50;
  let isPanning = false;
  let panStart = { x: 0, y: 0 };
  let panOrigin = { x: 0, y: 0 };

  function applyTransform() {
    canvasInner.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  }

  canvasWrap.addEventListener("mousedown", function (e) {
    if (e.target.closest(".node")) return;
    isPanning = true;
    canvasWrap.classList.add("panning");
    panStart = { x: e.clientX, y: e.clientY };
    panOrigin = { x: panX, y: panY };
  });

  window.addEventListener("mousemove", function (e) {
    if (!isPanning) return;
    panX = panOrigin.x + (e.clientX - panStart.x);
    panY = panOrigin.y + (e.clientY - panStart.y);
    applyTransform();
  });

  window.addEventListener("mouseup", function () {
    isPanning = false;
    canvasWrap.classList.remove("panning");
  });

  canvasWrap.addEventListener(
    "wheel",
    function (e) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      const newScale = Math.min(1.6, Math.max(0.5, scale + delta));

      const rect = canvasWrap.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const ratio = newScale / scale;
      panX = cx - (cx - panX) * ratio;
      panY = cy - (cy - panY) * ratio;

      scale = newScale;
      applyTransform();
    },
    { passive: false },
  );

  zoomIn.addEventListener("click", () => {
    scale = Math.min(1.6, scale + 0.15);
    applyTransform();
  });
  zoomOut.addEventListener("click", () => {
    scale = Math.max(0.5, scale - 0.15);
    applyTransform();
  });
  zoomReset.addEventListener("click", () => {
    scale = 1;
    panX = 60;
    panY = 50;
    applyTransform();
  });

  // ---------------- Audio Cues (Synthesized Web Audio) ----------------
  function playSuccessTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.07);
        gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.07 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.07);
        osc.stop(ctx.currentTime + idx * 0.07 + 0.25);
      });
    } catch (e) {}
  }

  function playDenyTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(90, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {}
  }

  // ---------------- Node & Edge Graph Rendering ----------------

  let activeNodeId = null;

  function nodePos(node) {
    return positions[node.id] || { x: node.x, y: node.y };
  }

  function renderNodes() {
    nodeLayer.innerHTML = "";

    scenario.nodes.forEach((node, idx) => {
      const pos = nodePos(node);
      const state = getNodeState(node.id);

      const el = document.createElement("div");
      let cls = "node";
      let stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("lock") + " " : "") + "LOCKED";

      if (state === "SYNCED") {
        cls += " completed synced";
        stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("check") + " " : "") + "SOLVED";
      } else if (state === "FAILED") {
        cls += " failed";
        stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("x") + " " : "") + "FAILED";
      } else if (state === "UNSYNC") {
        cls += " unsync failed";
        stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("alert-triangle") + " " : "") + "UNSYNC";
      } else if (state === "READY") {
        cls += " ready unlocked";
        stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("unlock") + " " : "") + "UNLOCKED";
      } else {
        cls += " locked";
        stateBadgeText = (window.ResyncIcons ? window.ResyncIcons.html("lock") + " " : "") + "LOCKED";
      }

      if (activeNodeId === node.id) cls += " active-node";
      el.className = cls;
      el.style.left = pos.x + "px";
      el.style.top = pos.y + "px";
      el.dataset.nodeId = node.id;

      const nodeIndex = typeof node.index === "number" ? node.index : idx;
      const nodeNum = String(nodeIndex + 1).padStart(2, "0");
      const filename = node.moduleFile || node.file || (node.id ? `${node.id}.py` : "");

      el.innerHTML = `
        <span class="node-port port-in"></span>
        <span class="node-port port-out"></span>
        <div class="node-bar">
          <span class="tdot"></span><span class="tdot"></span><span class="tdot"></span>
          <span class="node-state-badge">${stateBadgeText}</span>
        </div>
        <div class="node-body">
          <div class="node-meta-row">
            <span>NODE_${nodeNum}</span>
            <span>${node.dependencies && node.dependencies.length > 0 ? "DEPS: " + node.dependencies.length : "ROOT"}</span>
          </div>
          <div class="node-name">${node.name}</div>
          <div class="node-filename">${filename}</div>
        </div>
      `;

      nodeLayer.appendChild(el);
      makeDraggable(el, node);

      el.addEventListener("click", function () {
        if (el.dataset.dragged === "true") {
          el.dataset.dragged = "false";
          return;
        }
        if (state === "LOCKED") {
          el.classList.add("denied");
          playDenyTone();
          setTimeout(() => el.classList.remove("denied"), 450);

          const parentNames = (node.dependencies || [])
            .map((depId) => nodeMap[depId]?.name || depId)
            .join(", ");
          showToast(`ACCESS DENIED — Solve parent [${parentNames || "prerequisite nodes"}] first!`, "error", "lock");
          return;
        }
        if (state === "UNSYNC") {
          showToast("Node Unsynchronized — Upstream ancestor failure detected. Fix ancestors to restore branch.", "error");
        }
        openEditor(node);
      });
    });

    renderEdges();
    updateSyncMetrics();
  }

  function renderEdges() {
    const svgNS = "http://www.w3.org/2000/svg";
    edgeLayer.innerHTML = `
      <defs>
        <marker id="arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#555555" />
        </marker>
        <marker id="arrow-ready" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--yellow, #ff8c00)" />
        </marker>
        <marker id="arrow-completed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#00ff88" />
        </marker>
        <marker id="arrow-failed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ff2e6c" />
        </marker>
      </defs>
    `;

    scenario.nodes.forEach((a) => {
      if (!a.children || a.children.length === 0) return;

      a.children.forEach((childId) => {
        const b = nodeMap[childId];
        if (!b) return;

        const posA = nodePos(a);
        const posB = nodePos(b);

        const x1 = posA.x + 215;
        const y1 = posA.y + 44;
        const x2 = posB.x;
        const y2 = posB.y + 44;

        const forwardDx = x2 - x1;
        const dx = forwardDx > 0 ? Math.max(45, forwardDx * 0.55) : Math.max(60, Math.abs(forwardDx) * 0.5);

        const path = document.createElementNS(svgNS, "path");
        const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        path.setAttribute("d", d);

        const stateA = getNodeState(a.id);
        const stateB = getNodeState(b.id);

        let cls = "edge-line";
        let marker = "arrow-default";

        if (stateA === "SYNCED" && stateB === "SYNCED") {
          cls += " completed";
          marker = "arrow-completed";
        } else if (stateA === "SYNCED" && (stateB === "READY" || stateB === "LOCKED")) {
          cls += " ready";
          marker = "arrow-ready";
        } else if (stateA === "FAILED" || stateB === "FAILED" || stateB === "UNSYNC") {
          cls += " failed";
          marker = "arrow-failed";
        } else {
          cls += " locked";
          marker = "arrow-default";
        }

        path.setAttribute("class", cls);
        path.setAttribute("marker-end", `url(#${marker})`);

        edgeLayer.appendChild(path);
      });
    });
  }

  function makeDraggable(el, node) {
    el.addEventListener("mousedown", function (e) {
      e.stopPropagation();
      el.dataset.dragged = "false";
      el.classList.add("dragging");
      const startMouse = { x: e.clientX, y: e.clientY };
      const startPos = nodePos(node);
      let rafId = null;

      function onMove(ev) {
        const dx = (ev.clientX - startMouse.x) / scale;
        const dy = (ev.clientY - startMouse.y) / scale;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          el.dataset.dragged = "true";
        }
        const newX = Math.round(startPos.x + dx);
        const newY = Math.round(startPos.y + dy);
        positions[node.id] = { x: newX, y: newY };
        el.style.left = newX + "px";
        el.style.top = newY + "px";

        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            renderEdges();
            rafId = null;
          });
        }
      }

      function onUp() {
        el.classList.remove("dragging");
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        renderEdges();
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (el.dataset.dragged === "true") {
          savePositions(positions);
        }
      }

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  // ---------------- Syntax Highlighting ----------------

  const KEYWORDS = {
    c: ["int", "float", "double", "char", "void", "if", "else", "while", "for", "return", "struct", "const", "unsigned", "long", "short", "static", "break", "continue", "sizeof", "uint8_t", "uint16_t", "uint32_t", "uint64_t", "bool", "true", "false", "#define", "#include"],
    cpp: ["int", "float", "double", "char", "void", "if", "else", "while", "for", "return", "struct", "class", "const", "unsigned", "long", "short", "static", "break", "continue", "sizeof", "bool", "true", "false", "new", "delete", "namespace", "using", "std", "string", "vector", "template", "typename", "public", "private", "protected", "#define", "#include"],
    python: ["def", "return", "if", "else", "elif", "while", "for", "in", "import", "from", "pass", "class", "try", "except", "with", "as", "None", "True", "False", "and", "or", "not", "isinstance", "len", "sum", "sorted", "self", "lambda", "zip"],
    javascript: ["function", "const", "let", "var", "return", "if", "else", "while", "for", "in", "of", "import", "export", "class", "try", "catch", "finally", "null", "undefined", "true", "false", "new", "this", "async", "await", "typeof", "instanceof"],
    java: ["public", "private", "protected", "class", "static", "final", "void", "int", "boolean", "double", "float", "char", "byte", "short", "long", "if", "else", "while", "for", "return", "new", "try", "catch", "throw", "throws", "import", "package", "true", "false", "null", "this", "super"],
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function highlight(code, lang) {
    if (!code) return "";
    const lines = String(code).split("\n");

    return lines
      .map(function (line) {
        let out = "";
        let i = 0;
        while (i < line.length) {
          const rest = line.slice(i);

          const commentMatch =
            lang === "python" ? rest.match(/^#.*/) : rest.match(/^\/\/.*/);
          if (commentMatch) {
            out += '<span class="tok-com">' + escapeHtml(commentMatch[0]) + "</span>";
            i += commentMatch[0].length;
            continue;
          }

          const strMatch = rest.match(/^(["'])(?:\\.|(?!\1).)*\1/);
          if (strMatch) {
            out += '<span class="tok-str">' + escapeHtml(strMatch[0]) + "</span>";
            i += strMatch[0].length;
            continue;
          }

          // Properly anchored number literal matching: hex or decimal/float at start of rest
          const numMatch = rest.match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
          if (numMatch) {
            out += '<span class="tok-num">' + escapeHtml(numMatch[0]) + "</span>";
            i += numMatch[0].length;
            continue;
          }

          const wordMatch = rest.match(/^[A-Za-z_#]\w*/);
          if (wordMatch) {
            const word = wordMatch[0];
            const kws = KEYWORDS[lang] || [];
            const followedByParen = rest.slice(word.length).match(/^\s*\(/);
            if (kws.indexOf(word) !== -1) {
              out += '<span class="tok-kw">' + escapeHtml(word) + "</span>";
            } else if (followedByParen) {
              out += '<span class="tok-fn">' + escapeHtml(word) + "</span>";
            } else {
              out += escapeHtml(word);
            }
            i += word.length;
            continue;
          }

          out += escapeHtml(line[i]);
          i += 1;
        }
        return out || " ";
      })
      .join("\n");
  }

  function getCurrentLineNumber() {
    if (!codeInput) return 1;
    const pos = codeInput.selectionStart || 0;
    return codeInput.value.slice(0, pos).split("\n").length;
  }

  function updateGutter(code) {
    const lineCount = Math.max(1, code.split("\n").length);
    const activeLine = getCurrentLineNumber();
    let out = "";
    for (let i = 1; i <= lineCount; i++) {
      const cls = i === activeLine ? "line-num active" : "line-num";
      out += `<span class="${cls}" data-line="${i}">${i}</span>`;
    }
    gutter.innerHTML = out;
  }

  function highlightActiveGutterLine() {
    if (!gutter) return;
    const activeLine = getCurrentLineNumber();
    const currentActive = gutter.querySelector(".line-num.active");
    if (currentActive && currentActive.dataset.line === String(activeLine)) {
      return;
    }
    if (currentActive) {
      currentActive.classList.remove("active");
    }
    const nextActive = gutter.querySelector(`.line-num[data-line="${activeLine}"]`);
    if (nextActive) {
      nextActive.classList.add("active");
    }
  }

  // ---------------- Security Scanner & Exploit Rate Calculator (Real-Time HUD) ----------------

  function analyzeCodeSecurity(node, code) {
    let threats = [];
    let exploitRate = node.baseExploitRate || 50;

    if (node.securityChecks && Array.isArray(node.securityChecks)) {
      node.securityChecks.forEach((check) => {
        const matches = check.regex.test(code);
        const isTriggered = check.inverted ? !matches : matches;

        if (isTriggered) {
          threats.push({
            threat: check.threat,
            msg: check.msg,
          });
          if (check.threat === "CRITICAL") exploitRate += 20;
          else if (check.threat === "HIGH") exploitRate += 12;
          else exploitRate += 6;
        } else {
          exploitRate -= 8;
        }
      });
    }

    // Language-specific heuristics
    if (scenario.language === "c") {
      if (/strcpy\s*\(|strcat\s*\(|gets\s*\(|sprintf\s*\(/.test(code)) {
        threats.push({ threat: "CRITICAL", msg: "Unbounded buffer manipulation (CWE-120: Buffer Overflow)" });
        exploitRate += 25;
      }
    } else if (scenario.language === "python") {
      if (/eval\s*\(|exec\s*\(|os\.system\s*\(/.test(code)) {
        threats.push({ threat: "CRITICAL", msg: "Arbitrary dynamic code execution (CWE-95: Injection)" });
        exploitRate += 30;
      }
      if (/except\s*:\s*pass|except\s+Exception\s*:\s*pass/.test(code)) {
        threats.push({ threat: "MEDIUM", msg: "Silent exception suppression masking failures" });
        exploitRate += 10;
      }
    }

    exploitRate = Math.max(0, Math.min(100, Math.round(exploitRate)));
    return { threats, exploitRate };
  }

  function updateSecurityHUD(node, code) {
    const { threats, exploitRate } = analyzeCodeSecurity(node, code);

    // Update Exploit Meter Bar & Badge
    exploitBarFill.style.width = exploitRate + "%";

    let color = "var(--green)";
    let label = "LOW EXPOSURE";
    if (exploitRate > 70) {
      color = "var(--magenta)";
      label = "CRITICAL VULNERABILITY";
    } else if (exploitRate > 40) {
      color = "var(--orange)";
      label = "ELEVATED RISK";
    } else if (exploitRate > 15) {
      color = "var(--yellow)";
      label = "MODERATE RISK";
    }

    exploitBarFill.style.backgroundColor = color;
    exploitRateBadge.style.color = color;
    exploitRateBadge.textContent = `EXPLOIT RISK: ${exploitRate}% [${label}]`;

    const hudStripRiskLabel = document.getElementById("hudStripRiskLabel");
    if (hudStripRiskLabel) {
      hudStripRiskLabel.textContent = `SCANNER: ${exploitRate}% RISK`;
      hudStripRiskLabel.style.color = color;
    }

    // Render Threat Warnings
    if (threats.length === 0) {
      threatList.innerHTML = `<div class="threat-item secure">${window.ResyncIcons ? window.ResyncIcons.html("sparkles") + " " : ""}Hardened code verified. Zero active vulnerability patterns detected.</div>`;
    } else {
      threatList.innerHTML = threats
        .map(
          (t) =>
            `<div class="threat-item ${t.threat === "MEDIUM" ? "warning" : ""}">! [${t.threat}] ${escapeHtml(t.msg)}</div>`,
        )
        .join("");
    }
  }

  function syncEditor() {
    if (!currentNode) return;
    const code = codeInput.value;
    const trailing = code.endsWith("\n") ? "\n" : "";
    codeHighlight.innerHTML = highlight(code, scenario.language) + trailing;
    updateGutter(code);
    updateSecurityHUD(currentNode, code);

    // If AI analysis was already displayed, mark it stale when code is modified
    if (hasAiAnalysis && aiDiagBody && !aiDiagBody.querySelector(".ai-stale-banner")) {
      const banner = document.createElement("div");
      banner.className = "ai-stale-banner mono";
      banner.innerHTML = `<span>${window.ResyncIcons ? window.ResyncIcons.html("alert-triangle") : "!"}</span> [STALE: CODE MODIFIED SINCE LAST ANALYSIS]`;
      aiDiagBody.insertBefore(banner, aiDiagBody.firstChild);
    }
  }

  codeInput.addEventListener("input", syncEditor);
  codeInput.addEventListener("click", highlightActiveGutterLine);
  codeInput.addEventListener("keyup", function (e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(e.key)) {
      highlightActiveGutterLine();
    }
  });
  codeInput.addEventListener("select", highlightActiveGutterLine);

  // Synchronize scrolling between code scroll viewport and gutter
  function syncScroll() {
    gutter.scrollTop = codeScroll.scrollTop;
  }

  codeScroll.addEventListener("scroll", syncScroll);
  codeInput.addEventListener("scroll", function () {
    codeScroll.scrollTop = codeInput.scrollTop;
    codeScroll.scrollLeft = codeInput.scrollLeft;
    gutter.scrollTop = codeScroll.scrollTop;
  });

  // Gutter line click navigates caret to clicked line
  gutter.addEventListener("click", function (e) {
    const lineSpan = e.target.closest(".line-num");
    if (!lineSpan) return;
    const targetLine = parseInt(lineSpan.dataset.line, 10);
    if (!targetLine || isNaN(targetLine)) return;

    const lines = codeInput.value.split("\n");
    let charPos = 0;
    for (let i = 0; i < targetLine - 1 && i < lines.length; i++) {
      charPos += lines[i].length + 1;
    }
    codeInput.focus();
    codeInput.setSelectionRange(charPos, charPos);
    highlightActiveGutterLine();
  });

  // Preserve native undo/redo stack using document.execCommand when possible
  function insertTextAtCursor(text) {
    if (document.queryCommandSupported && document.queryCommandSupported("insertText")) {
      document.execCommand("insertText", false, text);
    } else if (typeof codeInput.setRangeText === "function") {
      const start = codeInput.selectionStart;
      const end = codeInput.selectionEnd;
      codeInput.setRangeText(text, start, end, "end");
      syncEditor();
    } else {
      const start = codeInput.selectionStart;
      const end = codeInput.selectionEnd;
      codeInput.value = codeInput.value.slice(0, start) + text + codeInput.value.slice(end);
      codeInput.selectionStart = codeInput.selectionEnd = start + text.length;
      syncEditor();
    }
  }

  codeInput.addEventListener("keydown", function (e) {
    // 1. Tab / Shift+Tab Indentation and Outdentation
    if (e.key === "Tab") {
      e.preventDefault();
      const val = codeInput.value;
      const start = codeInput.selectionStart;
      const end = codeInput.selectionEnd;

      if (!e.shiftKey) {
        // Tab (Indent)
        if (start === end) {
          // Single cursor: insert 4 spaces at cursor
          insertTextAtCursor("    ");
        } else {
          // Multiline selection: indent each selected line by 4 spaces
          const lineStart = val.lastIndexOf("\n", start - 1) + 1;
          const lineEnd = val.indexOf("\n", end);
          const effectiveEnd = lineEnd === -1 ? val.length : lineEnd;
          const slice = val.slice(lineStart, effectiveEnd);
          const lines = slice.split("\n");
          const indented = lines.map((l) => "    " + l).join("\n");

          codeInput.focus();
          codeInput.setSelectionRange(lineStart, effectiveEnd);
          if (document.queryCommandSupported && document.queryCommandSupported("insertText")) {
            document.execCommand("insertText", false, indented);
          } else if (typeof codeInput.setRangeText === "function") {
            codeInput.setRangeText(indented, lineStart, effectiveEnd, "select");
          }
          codeInput.setSelectionRange(start + 4, end + (lines.length * 4));
          syncEditor();
        }
      } else {
        // Shift + Tab (Outdent)
        const lineStart = val.lastIndexOf("\n", start - 1) + 1;
        const lineEnd = val.indexOf("\n", end);
        const effectiveEnd = lineEnd === -1 ? val.length : lineEnd;
        const slice = val.slice(lineStart, effectiveEnd);
        const lines = slice.split("\n");
        let removedFirstLine = 0;
        let totalRemoved = 0;

        const outdented = lines.map((l, idx) => {
          const match = l.match(/^( {1,4}|\t)/);
          if (match) {
            const count = match[0].length;
            if (idx === 0) removedFirstLine = count;
            totalRemoved += count;
            return l.slice(count);
          }
          return l;
        }).join("\n");

        codeInput.focus();
        codeInput.setSelectionRange(lineStart, effectiveEnd);
        if (document.queryCommandSupported && document.queryCommandSupported("insertText")) {
          document.execCommand("insertText", false, outdented);
        } else if (typeof codeInput.setRangeText === "function") {
          codeInput.setRangeText(outdented, lineStart, effectiveEnd, "select");
        }
        codeInput.setSelectionRange(Math.max(lineStart, start - removedFirstLine), Math.max(lineStart, end - totalRemoved));
        syncEditor();
      }
      return;
    }

    // 2. Enter Auto-Indentation
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      const val = codeInput.value;
      const pos = codeInput.selectionStart;
      const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
      const currentLine = val.slice(lineStart, pos);
      const indentMatch = currentLine.match(/^[ \t]+/);
      let indent = indentMatch ? indentMatch[0] : "";

      // Add extra 4 spaces if line opens a block with ':' or '{'
      const trimmed = currentLine.trim();
      if (trimmed.endsWith(":") || trimmed.endsWith("{")) {
        indent += "    ";
      }

      e.preventDefault();
      insertTextAtCursor("\n" + indent);
      return;
    }

    // 3. Ctrl+A (Select All)
    if ((e.ctrlKey || e.metaKey) && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      codeInput.select();
      return;
    }
  });

  // ---------------- Diagnostics Dock & Workspace HUD Controls ----------------

  function setDockView(view) {
    if (!dockSurface) return;
    const isAi = view === "ai";
    const isChat = view === "chat";
    const isTests = view === "tests" || (!isAi && !isChat);

    if (tabTests) tabTests.classList.toggle("active", isTests);
    if (tabAi) tabAi.classList.toggle("active", isAi);
    if (tabChat) tabChat.classList.toggle("active", isChat);

    dockSurface.classList.remove("view-tests", "view-ai", "view-chat");
    if (isChat) {
      dockSurface.classList.add("view-chat");
      if (tabChatDot) tabChatDot.classList.remove("active");
      if (chatInput) setTimeout(() => chatInput.focus(), 150);
    } else if (isAi) {
      dockSurface.classList.add("view-ai");
      if (tabAiDot) tabAiDot.classList.remove("active");
    } else {
      dockSurface.classList.add("view-tests");
    }

    if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
      diagnosticsDock.classList.remove("collapsed");
      if (dockCollapseBtn) {
        dockCollapseBtn.textContent = "▾";
        dockCollapseBtn.title = "Collapse Diagnostics Dock";
      }
    }
  }

  function resetDockContent() {
    hasAiAnalysis = false;
    if (valList) {
      valList.innerHTML = `
        <div class="empty-dock-state mono" id="valEmptyState">
          <span class="empty-icon"><i data-lucide="play"></i></span> Click <strong>RUN &amp; VALIDATE</strong> to execute behavioral assertions against this node.
        </div>
      `;
    }
    if (aiDiagBody) {
      aiDiagBody.innerHTML = `
        <div class="empty-ai-state mono" id="aiEmptyState">
          <span class="ai-empty-symbol"><i data-lucide="sparkles"></i></span>
          <p>No diagnostic requested yet. Run validation to identify failed invariants, then click <strong><i data-lucide="sparkles"></i> AI DIAGNOSTIC</strong> for Socratic guidance &amp; threat analysis.</p>
        </div>
      `;
    }
    if (valSummaryBadge) {
      valSummaryBadge.className = "val-summary-badge mono";
      valSummaryBadge.textContent = "NOT RUN";
    }
    if (tabTestCount) {
      tabTestCount.className = "tab-count mono";
      tabTestCount.textContent = "0";
    }
    if (tabAiDot) {
      tabAiDot.classList.remove("active");
    }
    if (dockStatusSummary) {
      dockStatusSummary.textContent = "STANDBY";
      dockStatusSummary.style.color = "";
    }
    if (aiStatusPill) {
      aiStatusPill.textContent = "ZERO-COST SOCRATIC";
    }
    setDockView("tests");
  }

  if (tabTests) tabTests.addEventListener("click", () => setDockView("tests"));
  if (tabAi) tabAi.addEventListener("click", () => setDockView("ai"));

  // ---------------- Architect Conversational AI Chatbot Controller ----------------
  let chatHistory = []; // [ { role: 'user'|'assistant', content: string, timestamp: string } ]
  let currentConversationId = null;
  let isArchitectEligible = false;

  function getNormalizedChallengeDifficulty() {
    if (scenario.difficultyTier) return String(scenario.difficultyTier).toLowerCase();
    if (typeof scenario.difficulty === "string") return scenario.difficulty.toLowerCase();
    const catalog = window.ResyncCatalog || [];
    const found = catalog.find((c) => c.challengeId === scenarioKey);
    if (found && found.difficulty) return found.difficulty.toLowerCase();
    const legacyMap = {
      c: "advanced",
      java: "advanced",
      cpp: "expert",
      python: "intermediate",
      javascript: "beginner",
    };
    if (legacyMap[scenarioKey]) return legacyMap[scenarioKey];
    if (scenario.difficulty === 3) return "advanced";
    if (scenario.difficulty === 4) return "expert";
    return "beginner";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatChatText(text) {
    if (!text) return "";
    const parts = text.split(/(```[\s\S]*?```)/g);
    return parts
      .map((part) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const firstLineBreak = part.indexOf("\n");
          let code = "";
          let lang = "";
          if (firstLineBreak !== -1) {
            lang = part.slice(3, firstLineBreak).trim();
            code = part.slice(firstLineBreak + 1, -3);
          } else {
            code = part.slice(3, -3);
          }
          return `<pre><code class="language-${escapeHtml(lang)}">${escapeHtml(code)}</code></pre>`;
        }
        let formatted = escapeHtml(part);
        formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        formatted = formatted.replace(/`([^`]+)`/g, "<code>$1</code>");
        formatted = formatted.replace(/\n/g, "<br>");
        return formatted;
      })
      .join("");
  }

  function renderChatMessages() {
    if (!chatMessagesContainer) return;
    if (chatHistory.length === 0) {
      if (chatEmptyBanner) chatEmptyBanner.style.display = "block";
      chatMessagesContainer.innerHTML = "";
      if (chatEmptyBanner) chatMessagesContainer.appendChild(chatEmptyBanner);
      if (chatTurnCounter) chatTurnCounter.textContent = "0 / 10 turns";
      return;
    }

    if (chatEmptyBanner) chatEmptyBanner.style.display = "none";
    chatMessagesContainer.innerHTML = "";

    chatHistory.forEach((msg) => {
      const bubble = document.createElement("div");
      bubble.className = `chat-bubble ${msg.role === "user" ? "user" : "assistant"}`;

      const meta = document.createElement("div");
      meta.className = "chat-bubble-meta mono";
      if (msg.role === "user") {
        meta.textContent = `OPERATOR · ${msg.timestamp || ""}`;
      } else {
        meta.innerHTML = `<span><i data-lucide="zap"></i></span> ARCHITECT AI · ${msg.timestamp || ""}`;
      }

      const body = document.createElement("div");
      body.className = "chat-bubble-body";
      body.innerHTML = formatChatText(msg.content);

      bubble.appendChild(meta);
      bubble.appendChild(body);
      chatMessagesContainer.appendChild(bubble);
    });

    const userTurns = chatHistory.filter((m) => m.role === "user").length;
    if (chatTurnCounter) {
      chatTurnCounter.textContent = `${userTurns} / 10 turns`;
    }
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
  }

  async function sendChatMessage() {
    if (!chatInput) return;
    const text = chatInput.value.trim();
    if (!text) return;
    if (text.length > 2000) {
      showToast("Message exceeds maximum length of 2000 characters.", "error");
      return;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    chatHistory.push({
      role: "user",
      content: text,
      timestamp: timeStr,
    });
    renderChatMessages();

    chatInput.value = "";
    if (chatSendBtn) {
      chatSendBtn.disabled = true;
      chatSendBtn.textContent = "ANALYZING...";
    }

    const loadingBubble = document.createElement("div");
    loadingBubble.className = "chat-bubble assistant mono";
    loadingBubble.id = "chatLoadingBubble";
    loadingBubble.innerHTML = `
      <div class="chat-bubble-meta mono" style="color: #b388ff;"><i data-lucide="zap"></i> ARCHITECT AI · EVALUATING CONTEXT</div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="display: inline-flex; align-items: center;"><i data-lucide="sparkles"></i></span>
        <span>Analyzing challenge architecture, invariants, and implementation context...</span>
      </div>
    `;
    chatMessagesContainer.appendChild(loadingBubble);
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;

    try {
      const session = window.ResyncAuth ? await window.ResyncAuth.getValidSession() : null;
      const headers = { "Content-Type": "application/json" };
      if (session && session.access_token) {
        headers["Authorization"] = "Bearer " + session.access_token;
      }

      const includeCode = chatIncludeCode && chatIncludeCode.checked;
      const currentCode = includeCode && codeInput ? codeInput.value : "";

      const apiUrl = window.ResyncApi
        ? await window.ResyncApi.getApiUrl("/api/client/ai-chat")
        : "/api/client/ai-chat";

      const res = await fetch(apiUrl, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({
          challengeId: scenarioKey,
          conversationId: currentConversationId,
          message: text,
          userCode: currentCode,
          history: chatHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json().catch(() => ({}));

      const loader = document.getElementById("chatLoadingBubble");
      if (loader) loader.remove();

      if (!res.ok) {
        const errorMsg = data.message || data.error || "Failed to reach Architect AI service.";
        const errorBubble = document.createElement("div");
        errorBubble.className = "chat-bubble error-bubble mono";
        errorBubble.innerHTML = `
          <div class="chat-bubble-meta">SYSTEM ALERT · SECURITY INVARIANT</div>
          <div>${escapeHtml(errorMsg)}</div>
        `;
        chatMessagesContainer.appendChild(errorBubble);
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
        return;
      }

      if (data.conversationId) {
        currentConversationId = data.conversationId;
      }

      const replyTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      chatHistory.push({
        role: "assistant",
        content: data.reply || "No response received.",
        timestamp: replyTime,
      });

      if (chatHistory.length > 20) {
        chatHistory = chatHistory.slice(-20);
      }

      renderChatMessages();
    } catch (err) {
      const loader = document.getElementById("chatLoadingBubble");
      if (loader) loader.remove();

      const errorBubble = document.createElement("div");
      errorBubble.className = "chat-bubble error-bubble mono";
      errorBubble.innerHTML = `
        <div class="chat-bubble-meta">SYSTEM ERROR · DISPATCH FAILURE</div>
        <div>Network failure or service timeout: ${escapeHtml(err.message)}</div>
      `;
      chatMessagesContainer.appendChild(errorBubble);
      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    } finally {
      if (chatSendBtn) {
        chatSendBtn.disabled = false;
        chatSendBtn.textContent = "SEND ↵";
      }
      if (chatInput) chatInput.focus();
    }
  }

  async function checkArchitectEligibility() {
    const diff = getNormalizedChallengeDifficulty();
    const isAdvOrExp = diff === "advanced" || diff === "expert";

    if (!isAdvOrExp) {
      isArchitectEligible = false;
      return false;
    }

    if (window.ResyncAuth && window.ResyncApi) {
      try {
        const session = await window.ResyncAuth.getValidSession();
        if (session && session.access_token) {
          const url = await window.ResyncApi.getApiUrl("/api/client/entitlement");
          const res = await fetch(url, {
            headers: { Authorization: "Bearer " + session.access_token },
            credentials: "omit",
          });
          if (res.ok) {
            const data = await res.json();
            if (data.is_architect || data.clearance === "ARCHITECT") {
              isArchitectEligible = true;
              localStorage.setItem("resync_user_clearance", "ARCHITECT");
              if (window.ThemeManager) {
                window.ThemeManager.applyTheme(window.ThemeManager.getActiveThemeId());
              }
              return true;
            }
          }
        }
      } catch (e) {
        console.warn("Chatbot entitlement check error:", e);
      }
    }

    isArchitectEligible = false;
    return false;
  }

  async function initArchitectChatbot() {
    const eligible = await checkArchitectEligibility();
    const diff = getNormalizedChallengeDifficulty();

    if (eligible) {
      if (tabChat) tabChat.style.display = "inline-flex";
      if (chatToggleBtn) chatToggleBtn.style.display = "inline-block";
      if (chatClearancePill) {
        chatClearancePill.textContent = `ARCHITECT CLEARANCE · ${diff.toUpperCase()}`;
      }
    } else {
      if (tabChat) tabChat.style.display = "none";
      if (chatToggleBtn) chatToggleBtn.style.display = "none";
    }

    if (tabChat) {
      tabChat.addEventListener("click", () => setDockView("chat"));
    }
    if (chatToggleBtn) {
      chatToggleBtn.addEventListener("click", () => {
        setDockView("chat");
        if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
          diagnosticsDock.classList.remove("collapsed");
          if (dockCollapseBtn) {
            dockCollapseBtn.textContent = "▾";
            dockCollapseBtn.title = "Collapse Diagnostics Dock";
          }
        }
      });
    }

    if (chatSendBtn) {
      chatSendBtn.addEventListener("click", sendChatMessage);
    }

    if (chatInput) {
      chatInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendChatMessage();
        }
      });
    }

    if (chatClearBtn) {
      chatClearBtn.addEventListener("click", function () {
        chatHistory = [];
        currentConversationId = null;
        renderChatMessages();
        showToast("Architect chat history cleared for this session.", "ok");
      });
    }

    if (chatHeightToggleBtn && diagnosticsDock) {
      chatHeightToggleBtn.addEventListener("click", function () {
        diagnosticsDock.classList.toggle("chat-tall");
        const isTall = diagnosticsDock.classList.contains("chat-tall");
        chatHeightToggleBtn.textContent = isTall ? "COMPACT ⇕" : "EXPAND ⇕";
      });
    }
  }

  initArchitectChatbot();

  // ---------------- Accordion & HUD Drawer Sync ----------------
  const briefingPillBtn = document.getElementById("briefingPillBtn");
  const scannerPillBtn = document.getElementById("scannerPillBtn");

  function syncPromptState(collapsed) {
    if (!promptBlock) return;
    promptBlock.classList.toggle("collapsed", collapsed);
    if (promptToggleBtn) {
      promptToggleBtn.textContent = collapsed ? "[+] EXPAND" : "[−] COLLAPSE";
    }
    if (briefingPillBtn) {
      briefingPillBtn.classList.toggle("active", !collapsed);
      const arrow = briefingPillBtn.querySelector(".hud-pill-arrow");
      if (arrow) arrow.textContent = collapsed ? "▾" : "▴";
    }
  }

  function syncScannerState(collapsed) {
    if (!securityHud) return;
    securityHud.classList.toggle("collapsed-hud", collapsed);
    if (threatList) {
      threatList.classList.toggle("collapsed", collapsed);
    }
    if (hudToggleBtn) {
      hudToggleBtn.textContent = collapsed ? "[▸] SHOW" : "[▾] HIDE";
    }
    if (scannerPillBtn) {
      scannerPillBtn.classList.toggle("active", !collapsed);
      const arrow = scannerPillBtn.querySelector(".hud-pill-arrow");
      if (arrow) arrow.textContent = collapsed ? "▾" : "▴";
    }
  }

  if (briefingPillBtn) {
    briefingPillBtn.addEventListener("click", function () {
      const isCollapsed = promptBlock ? promptBlock.classList.contains("collapsed") : false;
      syncPromptState(!isCollapsed);
    });
  }

  if (scannerPillBtn) {
    scannerPillBtn.addEventListener("click", function () {
      const isCollapsed = securityHud ? securityHud.classList.contains("collapsed-hud") : false;
      syncScannerState(!isCollapsed);
    });
  }

  if (promptToggleBtn && promptBlock) {
    promptToggleBtn.addEventListener("click", function () {
      const isCollapsed = promptBlock.classList.contains("collapsed");
      syncPromptState(!isCollapsed);
    });
  }

  if (hudToggleBtn) {
    hudToggleBtn.addEventListener("click", function () {
      const isCollapsed = securityHud ? securityHud.classList.contains("collapsed-hud") : (threatList && threatList.classList.contains("collapsed"));
      syncScannerState(!isCollapsed);
    });
  }

  if (dockCollapseBtn && diagnosticsDock) {
    dockCollapseBtn.addEventListener("click", function () {
      diagnosticsDock.classList.toggle("collapsed");
      const isCollapsed = diagnosticsDock.classList.contains("collapsed");
      dockCollapseBtn.textContent = isCollapsed ? "▴" : "▾";
      dockCollapseBtn.title = isCollapsed ? "Expand Diagnostics Dock" : "Collapse Diagnostics Dock";
    });
  }

  // ---------------- Workspace Resizer & Dynamic Layout Widths ----------------
  const workspaceResizer = document.getElementById("workspaceResizer");
  const layoutTogglePills = document.getElementById("layoutTogglePills");
  let isResizingWorkspace = false;

  function setEditorWidth(widthStr) {
    if (!editorPanel) return;
    editorPanel.style.setProperty("--editor-width", widthStr);
    editorPanel.style.width = "var(--editor-width)";
  }

  if (layoutTogglePills) {
    const layoutPills = layoutTogglePills.querySelectorAll(".layout-pill");
    layoutPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        layoutPills.forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        const targetWidth = pill.dataset.width || "65vw";
        setEditorWidth(targetWidth);
        try {
          localStorage.setItem("resync_preferred_editor_width", targetWidth);
        } catch (_) {}
      });
    });

    try {
      const savedWidth = localStorage.getItem("resync_preferred_editor_width");
      if (savedWidth) {
        const matchingPill = Array.from(layoutPills).find((p) => p.dataset.width === savedWidth);
        if (matchingPill) {
          layoutPills.forEach((p) => p.classList.remove("active"));
          matchingPill.classList.add("active");
          setEditorWidth(savedWidth);
        }
      }
    } catch (_) {}
  }

  if (workspaceResizer && editorPanel) {
    workspaceResizer.addEventListener("mousedown", (e) => {
      e.preventDefault();
      isResizingWorkspace = true;
      workspaceResizer.classList.add("active");
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMouseMove = (moveEvent) => {
        if (!isResizingWorkspace) return;
        const totalWidth = window.innerWidth;
        const newWidth = totalWidth - moveEvent.clientX;
        const minW = 380;
        const maxW = Math.floor(totalWidth * 0.90);
        const clampedW = Math.max(minW, Math.min(maxW, newWidth));
        setEditorWidth(`${clampedW}px`);
      };

      const onMouseUp = () => {
        if (!isResizingWorkspace) return;
        isResizingWorkspace = false;
        workspaceResizer.classList.remove("active");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      };

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    });
  }

  function setEdgesRunning(running) {
    const lines = document.querySelectorAll(".edge-line");
    lines.forEach((line) => {
      if (running) {
        line.classList.add("running");
      } else {
        line.classList.remove("running");
      }
    });
  }

  // ---------------- Editor Open / Close ----------------

  let currentNode = null;

  function renderNodeTabs() {
    if (!nodeTabBar) return;
    if (!scenario || !scenario.nodes || scenario.nodes.length <= 1) {
      nodeTabBar.style.display = "none";
      return;
    }

    nodeTabBar.style.display = "flex";
    nodeTabBar.innerHTML = scenario.nodes
      .map((n) => {
        const isActive = currentNode && currentNode.id === n.id;
        const state = getNodeState(n.id);
        const isLocked = state === "LOCKED" || state === "UNSYNC";
        const statusCls = isLocked ? "locked" : state === "SYNCED" ? "synced" : state === "FAILED" ? "failed" : "";
        const roleLabel = n.role === "entrypoint" ? "ENTRY" : "MODULE";
        const roleCls = n.role === "entrypoint" ? "entrypoint" : "";
        const displayFile = n.moduleFile || n.name;

        return `
          <div class="node-tab${isActive ? " active" : ""}${isLocked ? " locked" : ""}" data-node-id="${n.id}" title="${isLocked ? "Locked — solve prerequisite modules first" : escapeHtml(displayFile)}">
            <span class="node-tab-status ${statusCls}"></span>
            <span>${escapeHtml(displayFile)}${isLocked ? ' <i data-lucide="lock"></i>' : ""}</span>
            <span class="node-tab-role ${roleCls}">${roleLabel}</span>
          </div>
        `;
      })
      .join("");

    nodeTabBar.querySelectorAll(".node-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const targetId = tab.dataset.nodeId;
        if (!targetId || (currentNode && currentNode.id === targetId)) return;
        const targetNode = scenario.nodes.find((n) => n.id === targetId);
        if (!targetNode) return;

        const targetState = getNodeState(targetId);
        if (targetState === "LOCKED" || targetState === "UNSYNC") {
          tab.classList.add("denied");
          playDenyTone();
          setTimeout(() => tab.classList.remove("denied"), 450);
          const parentNames = (targetNode.dependencies || [])
            .map((depId) => nodeMap[depId]?.name || depId)
            .join(", ");
          showToast(`ACCESS DENIED — Module [${targetNode.name}] is locked! Solve [${parentNames || "prerequisite modules"}] first.`, "error", "lock");
          return;
        }

        // Save current working code to memory and progress
        if (currentNode) {
          progress[currentNode.id] = progress[currentNode.id] || {};
          progress[currentNode.id].code = codeInput.value;
          saveProgress(progress);
        }

        openEditor(targetNode);
      });
    });
  }

  function openEditor(node) {
    if (!node) return;
    const state = getNodeState(node.id);
    if (state === "LOCKED" || state === "UNSYNC") {
      playDenyTone();
      const parentNames = (node.dependencies || [])
        .map((depId) => nodeMap[depId]?.name || depId)
        .join(", ");
      showToast(`ACCESS DENIED — Module [${node.name}] is locked! Solve [${parentNames || "prerequisite modules"}] first.`, "error", "lock");
      return;
    }

    currentNode = node;
    activeNodeId = node.id;

    const nodeIndex = typeof node.index === "number" ? node.index : (scenario.nodes ? scenario.nodes.indexOf(node) : 0);
    const nodeNum = String((nodeIndex >= 0 ? nodeIndex : 0) + 1).padStart(2, "0");
    editorTag.textContent = `// NODE_${nodeNum} — ${scenario.name}`;
    editorDeps.textContent = node.dependencies && node.dependencies.length > 0 ? "DEPS: [" + node.dependencies.join(", ") + "]" : "ROOT MODULE";
    editorTitle.textContent = `${node.name} (${node.moduleFile || node.file || ""})`;
    editorPrompt.textContent = node.prompt;

    const saved = progress[node.id] && progress[node.id].code;
    const isOldStub = saved && /# TODO: Iterate through schema items[\s\S]*pass\s*$/.test(saved.trim());
    codeInput.value = (!isOldStub && saved) || node.starter;
    syncEditor();

    renderNodeTabs();

    resultTag.textContent = "";
    resultTag.className = "result-tag";
    if (consoleOut) {
      consoleOut.className = "console-out";
      consoleOut.innerHTML = "";
    }
    if (aiAssistBtn) aiAssistBtn.style.display = "none";

    const cachedEval = progress[node.id] && progress[node.id].lastEval;
    if (cachedEval && cachedEval.testResults) {
      renderTestResults(cachedEval.testResults, cachedEval.passedAll, cachedEval.evalData);
      if (cachedEval.passedAll) {
        resultTag.className = "result-tag ok";
        if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "check", "BEHAVIOR SYNCHRONIZED"); } else { resultTag.textContent = "BEHAVIOR SYNCHRONIZED"; }
        if (aiAssistBtn) aiAssistBtn.style.display = "none";
      } else {
        resultTag.className = "result-tag error";
        if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "x", "VERIFICATION FAILED"); } else { resultTag.textContent = "VERIFICATION FAILED"; }
        if (aiAssistBtn) aiAssistBtn.style.display = "inline-block";
      }
    } else {
      resetDockContent();
      if (diagnosticsDock) {
        diagnosticsDock.classList.add("collapsed");
        if (dockCollapseBtn) {
          dockCollapseBtn.textContent = "▴";
          dockCollapseBtn.title = "Expand Diagnostics Dock";
        }
      }
    }

    editorPanel.classList.add("open");
    if (workspaceResizer) workspaceResizer.classList.add("visible");
    renderNodes();

    setTimeout(() => codeInput.focus(), 200);
  }

  function closeEditor() {
    editorPanel.classList.remove("open");
    if (workspaceResizer) workspaceResizer.classList.remove("visible");
    activeNodeId = null;
    currentNode = null;
    hasAiAnalysis = false;
    if (aiAssistBtn) aiAssistBtn.style.display = "none";
    if (nodeTabBar) nodeTabBar.style.display = "none";
    renderNodes();
  }

  editorClose.addEventListener("click", closeEditor);

  resetBtn.addEventListener("click", function () {
    if (!currentNode) return;
    codeInput.value = currentNode.starter;
    syncEditor();
    renderNodeTabs();
    resultTag.textContent = "";
    resultTag.className = "result-tag";
    if (consoleOut) {
      consoleOut.className = "console-out";
      consoleOut.innerHTML = "";
    }
    if (aiAssistBtn) aiAssistBtn.style.display = "none";
    resetDockContent();
    showToast("Editor code reset to initial node state.", "ok");
  });

  // ---------------- Dynamic Behavioral Test Execution & Verification ----------------

  runBtn.addEventListener("click", async function () {
    if (!currentNode) return;
    const code = codeInput.value;
    runBtn.disabled = true;
    setEdgesRunning(true);

    setDockView("tests");

    const { exploitRate } = analyzeCodeSecurity(currentNode, code);

    // Save current working code & exploit rate
    progress[currentNode.id] = progress[currentNode.id] || {};
    progress[currentNode.id].code = code;
    progress[currentNode.id].exploitRate = exploitRate;

    if (valList) {
      valList.innerHTML = `<div class="mono" style="color: var(--cyan); padding: 12px 6px;"><span class="ai-pulse-radar"></span> Dispatching to execution engine for ${currentNode.id}...</div>`;
    }
    if (dockStatusSummary) {
      dockStatusSummary.textContent = "EXECUTING...";
      dockStatusSummary.style.color = "var(--cyan)";
    }

    if (consoleOut) {
      consoleOut.className = "console-out show";
      consoleOut.innerHTML = `<div class="mono" style="color: var(--cyan); padding: 4px 0;">$ dispatching to execution engine for ${currentNode.id}...</div>`;
    }

    let serverEvaluated = false;
    let evalData = null;
    let serverErrorMsg = "";

    if (window.ResyncApi) {
      try {
        const session = window.ResyncAuth ? await window.ResyncAuth.getValidSession() : null;
        const headers = { "Content-Type": "application/json" };
        if (session && session.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }
        const evaluateUrl = await window.ResyncApi.getApiUrl("/api/client/submissions/evaluate");

        // Multi-node workspace payload bundling: collect all node files across the project
        const filesPayload = {};
        let mainSourceCode = code;
        if (scenario.nodes && scenario.nodes.length > 0) {
          scenario.nodes.forEach((n) => {
            const fileName = n.moduleFile || n.file || `${n.rawNodeId || n.id}.py`;
            const fileCode = (currentNode && currentNode.id === n.id)
              ? code
              : ((progress[n.id] && progress[n.id].code) || n.starter || n.starterCode || "");
            filesPayload[fileName] = fileCode;
            if (n.file) filesPayload[n.file] = fileCode;
            if (n.rawNodeId) filesPayload[`${n.rawNodeId}.py`] = fileCode;
            if (n.id) filesPayload[n.id] = fileCode;
            if (n.role === "entrypoint" || n.id === scenario.key || n.rawNodeId === "main") {
              mainSourceCode = fileCode;
            }
          });
        }

        let effectiveChallengeId = currentNode.challengeId;
        if (!effectiveChallengeId) {
          if (currentNode.id && !["python", "c", "cpp", "java"].includes(currentNode.id)) {
            effectiveChallengeId = currentNode.id;
          } else {
            effectiveChallengeId = scenario.key || currentNode.id;
          }
        }

        const targetNodeId = currentNode.rawNodeId || currentNode.id;

        const resp = await fetch(evaluateUrl, {
          method: "POST",
          headers,
          credentials: "omit",
          body: JSON.stringify({
            challengeId: effectiveChallengeId,
            nodeId: targetNodeId,
            languageId: scenario.language,
            sourceCode: code,
            files: filesPayload,
          }),
        });
        if (resp.ok) {
          evalData = await resp.json();
          if (evalData && (evalData.visibleResults !== undefined || evalData.status)) {
            serverEvaluated = true;
          }
        } else {
          const errData = await resp.json().catch(() => ({}));
          console.error("[EVALUATE] Server returned non-OK:", resp.status, errData);
          serverErrorMsg = errData.error || errData.message || `Server returned HTTP ${resp.status}`;
        }
      } catch (netErr) {
        console.error("[EVALUATE] Network error:", netErr);
        serverEvaluated = false;
        serverErrorMsg = netErr.message;
      }
    }

    setTimeout(function () {
      let passedAll = false;
      let testResults = [];

      if (serverEvaluated && evalData) {
        passedAll = evalData.status === "SYNCED";
        testResults = evalData.visibleResults || [];
        if (evalData.exploitRate !== undefined) {
          progress[currentNode.id].exploitRate = evalData.exploitRate;
        }

        // Render diagnostics dock for compilation or execution errors
        if (
          evalData.status === "COMPILATION_ERROR" ||
          evalData.status === "RUNTIME_ERROR" ||
          evalData.status === "TIME_LIMIT_EXCEEDED" ||
          evalData.status === "EVALUATOR_ERROR" ||
          evalData.status === "INVALID_WORKSPACE"
        ) {
          renderCompileError({
            status: evalData.status,
            stderr: evalData.stderr || evalData.error,
            message: evalData.error,
          });
        }
      } else {
        renderServiceUnavailable(serverErrorMsg || "Local evaluation service is unreachable. Deterministic execution requires an active runner process. Offline regex validation has been de-authorized.");
        setEdgesRunning(false);
        runBtn.disabled = false;
        return;
      }

      progress[currentNode.id] = progress[currentNode.id] || {};
      progress[currentNode.id].lastEval = { evalData, passedAll, testResults };
      renderTestResults(testResults, passedAll, evalData);
      setEdgesRunning(false);
      runBtn.disabled = false;

      if (passedAll) {
        if (aiAssistBtn) aiAssistBtn.style.display = "none";
        progress[currentNode.id].status = "SYNCED";

        // Update companion nodes if nodeResults returned
        if (evalData.nodeResults && typeof evalData.nodeResults === "object") {
          scenario.nodes.forEach((n) => {
            const nKey = n.rawNodeId || n.id;
            const res = evalData.nodeResults[nKey] || evalData.nodeResults[n.id];
            if (res && res.status) {
              progress[n.id] = progress[n.id] || {};
              progress[n.id].status = res.status;
            }
          });
        }

        saveProgress(progress);
        renderNodeTabs();

        resultTag.className = "result-tag ok";
        if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "check", "BEHAVIOR SYNCHRONIZED"); } else { resultTag.textContent = "BEHAVIOR SYNCHRONIZED"; }

        playSuccessTone();

        // Trigger celebratory pulse burst on node
        renderNodes();
        const activeNodeEl = document.querySelector(`.node[data-node-id="${currentNode.id}"]`);
        if (activeNodeEl) {
          activeNodeEl.classList.add("just-solved");
          setTimeout(() => activeNodeEl.classList.remove("just-solved"), 1400);
        }

        // Check if entire scenario is complete
        const allCompleted = scenario.nodes.every((n) => getNodeState(n.id) === "SYNCED");

        setTimeout(function () {
          if (allCompleted) {
            showGameFinishScreen();
          } else {
            showToast(`NODE RESTORED: ${currentNode.name} solved! Downstream nodes unlocked.`, "ok", "zap");
          }
        }, 600);
      } else {
        // Node failed! Trigger Failure Propagation
        lastFailureContext = {
          language: scenario.language,
          scenarioKey: scenario.key,
          nodeName: currentNode.name,
          nodePrompt: currentNode.prompt,
          userCode: code,
          testResults: testResults,
          threats: analyzeCodeSecurity(currentNode, code).threats,
        };
        if (aiAssistBtn) aiAssistBtn.style.display = "inline-block";

        progress[currentNode.id].status = "FAILED";
        saveProgress(progress);
        renderNodeTabs();

        resultTag.className = "result-tag error";
        if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "x", "VERIFICATION FAILED"); } else { resultTag.textContent = "VERIFICATION FAILED"; }
        playDenyTone();

        // Propagate failure to all downstream descendants
        const descendants = getDescendantIds(currentNode.id);
        descendants.forEach((dId) => {
          if (progress[dId] && progress[dId].status === "SYNCED") {
            progress[dId].status = "UNSYNC";
          }
        });
        saveProgress(progress);

        renderNodes();
        const failMsg = descendants.length > 0
          ? `Verification Failed! ${descendants.length} dependent nodes remain unsynchronized.`
          : `Verification Failed! ${currentNode.name} did not pass validation criteria.`;
        showToast(failMsg, "error");
      }
    }, 350);
  });

  function renderServiceUnavailable(err) {
    const errorMsg = err || "Evaluation backend service is unavailable. Please verify the local runner is running.";
    if (valSummaryBadge) {
      valSummaryBadge.className = "val-summary-badge mono fail";
      valSummaryBadge.textContent = "SERVICE UNAVAILABLE";
    }
    if (tabTestCount) {
      tabTestCount.textContent = "!";
      tabTestCount.className = "tab-count mono";
    }
    if (dockStatusSummary) {
      dockStatusSummary.textContent = "OFFLINE";
      dockStatusSummary.style.color = "var(--magenta)";
    }

    if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
      diagnosticsDock.classList.remove("collapsed");
      if (dockCollapseBtn) {
        dockCollapseBtn.textContent = "▾";
        dockCollapseBtn.title = "Collapse Diagnostics Dock";
      }
    }

    if (valList) {
      valList.innerHTML = `
        <div class="test-case-row fail">
          <div class="test-case-header">
            <div class="test-case-header-left">
              <span class="test-status-pill fail">OFFLINE</span>
              <span class="test-name-text">EVALUATION SERVICE UNAVAILABLE</span>
            </div>
          </div>
          <div class="test-detail-drawer open">
            <div class="test-drawer-item error">
              <span class="test-drawer-label">ERROR:</span>
              <span>${escapeHtml(errorMsg)}</span>
            </div>
            <div class="test-drawer-item">
              <span class="test-drawer-label">DETAIL:</span>
              <span>Deterministic evaluation requires an active runner process. Offline regex validation is disabled to protect evaluation integrity.</span>
            </div>
          </div>
        </div>
      `;
    }

    if (consoleOut) {
      consoleOut.innerHTML = `
        <div class="test-case-row fail">
          <div class="test-detail-drawer open">
            <div class="test-drawer-item error">
              <span class="test-drawer-label">SERVICE_UNAVAILABLE:</span>
              <span>${escapeHtml(errorMsg)}</span>
            </div>
          </div>
        </div>
      `;
    }

    resultTag.className = "result-tag error";
    if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "alert-triangle", "EVALUATOR UNAVAILABLE"); } else { resultTag.textContent = "EVALUATOR UNAVAILABLE"; }
    showToast("Evaluation service unavailable. Submission was not evaluated.", "error");
  }

  function renderCompileError(err) {
    lastFailureContext = {
      language: scenario.language,
      scenarioKey: scenario.key,
      nodeName: currentNode ? currentNode.name : "Unknown",
      nodePrompt: currentNode ? currentNode.prompt : "",
      userCode: codeInput.value,
      testResults: [{ name: "Compilation / Runtime Syntax", passed: false, error: err }],
      threats: currentNode ? analyzeCodeSecurity(currentNode, codeInput.value).threats : [],
    };
    if (aiAssistBtn) aiAssistBtn.style.display = "inline-block";

    if (valSummaryBadge) {
      valSummaryBadge.className = "val-summary-badge mono fail";
      valSummaryBadge.textContent = "SYNTAX ERROR";
    }
    if (tabTestCount) {
      tabTestCount.textContent = "!";
      tabTestCount.className = "tab-count mono";
    }
    if (dockStatusSummary) {
      dockStatusSummary.textContent = "RUNTIME ERROR";
      dockStatusSummary.style.color = "var(--magenta)";
    }

    if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
      diagnosticsDock.classList.remove("collapsed");
      if (dockCollapseBtn) {
        dockCollapseBtn.textContent = "▾";
        dockCollapseBtn.title = "Collapse Diagnostics Dock";
      }
    }

    if (valList) {
      valList.innerHTML = `
        <div class="test-case-row fail">
          <div class="test-case-header">
            <div class="test-case-header-left">
              <span class="test-status-pill fail">ERR</span>
              <span class="test-name-text">EXECUTION RUNTIME / SYNTAX ERROR</span>
            </div>
          </div>
          <div class="test-detail-drawer open">
            <div class="test-drawer-item error">
              <span class="test-drawer-label">ERROR:</span>
              <span>${escapeHtml(err)}</span>
            </div>
          </div>
        </div>
      `;
    }

    if (consoleOut) {
      consoleOut.innerHTML = `
        <div class="test-case-row fail">
          <div class="test-case-header">
            <span class="fail-text"><i data-lucide="x"></i> EXECUTION RUNTIME ERROR</span>
          </div>
          <div class="test-case-detail" style="color: var(--magenta);">${escapeHtml(err)}</div>
        </div>
      `;
    }

    resultTag.className = "result-tag error";
    if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(resultTag, "x", "RUNTIME ERROR"); } else { resultTag.textContent = "RUNTIME ERROR"; }
  }

  function formatTestVal(val, isActual) {
    if (val === undefined) return "No inputs provided";
    if (val === null) return isActual ? "null (None / no return value)" : "null";
    try {
      if (typeof val === "object") {
        return JSON.stringify(val);
      }
      return String(val);
    } catch (e) {
      return String(val);
    }
  }

  function renderTestResults(results, passedAll, evalData) {
    const total = results.length;
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = total - passedCount;
    const numericScore = evalData && typeof evalData.score === "number" ? evalData.score : (passedAll ? 100 : Math.round((passedCount / Math.max(1, total)) * 100));

    // Update Dock Header & Badges
    if (valSummaryBadge) {
      valSummaryBadge.className = "val-summary-badge mono " + (passedAll ? "ok" : "fail");
      valSummaryBadge.textContent = `${passedCount} / ${total} PASSED · ${numericScore}/100`;
    }
    if (tabTestCount) {
      if (passedAll) {
        if (window.ResyncIcons) { tabTestCount.innerHTML = window.ResyncIcons.html("check"); window.ResyncIcons.render(tabTestCount); } else { tabTestCount.textContent = "OK"; }
        tabTestCount.className = "tab-count mono all-pass";
      } else {
        tabTestCount.textContent = String(failedCount);
        tabTestCount.className = "tab-count mono";
      }
    }
    if (dockStatusSummary) {
      dockStatusSummary.textContent = passedAll ? "ALL INVARIANTS VERIFIED" : "VERIFICATION FAILED";
      dockStatusSummary.style.color = passedAll ? "var(--green)" : "var(--magenta)";
    }

    if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
      diagnosticsDock.classList.remove("collapsed");
      if (dockCollapseBtn) {
        dockCollapseBtn.textContent = "▾";
        dockCollapseBtn.title = "Collapse Diagnostics Dock";
      }
    }

    if (valList) {
      let rowsHtml = "";
      if (evalData && evalData.rubric && evalData.rubric.breakdown) {
        const b = evalData.rubric.breakdown;
        const scoreCls = passedAll ? "pass" : (numericScore > 0 ? "partial" : "fail");
        const hiddenInfo = evalData.hiddenSummary ? ` · Hidden: ${evalData.hiddenSummary.passedHidden}/${evalData.hiddenSummary.totalHidden}` : "";
        const durInfo = typeof evalData.durationMs === "number" ? ` · ${evalData.durationMs}ms` : "";
        rowsHtml += `
          <div class="rubric-summary-card ${scoreCls}">
            <div class="rubric-header-row">
              <span>100-PT CALIBRATED RUBRIC${escapeHtml(hiddenInfo)}${escapeHtml(durInfo)}</span>
              <span class="rubric-score-pill ${scoreCls}">${numericScore} / 100 ${passedAll ? "SYNCED" : (numericScore > 0 ? "PARTIAL CREDIT" : "FAILED")}</span>
            </div>
            <div class="rubric-dim-grid">
              <div class="rubric-dim-item"><span class="rubric-dim-label">FUNCTIONAL</span><span class="rubric-dim-val">${b.functional ? b.functional.score : 0}/${b.functional ? b.functional.max : 60}</span></div>
              <div class="rubric-dim-item"><span class="rubric-dim-label">SECURITY</span><span class="rubric-dim-val">${b.security ? b.security.score : 0}/${b.security ? b.security.max : 15}</span></div>
              <div class="rubric-dim-item"><span class="rubric-dim-label">ROBUSTNESS</span><span class="rubric-dim-val">${b.robustness ? b.robustness.score : 0}/${b.robustness ? b.robustness.max : 10}</span></div>
              <div class="rubric-dim-item"><span class="rubric-dim-label">EFFICIENCY</span><span class="rubric-dim-val">${b.efficiency ? b.efficiency.score : 0}/${b.efficiency ? b.efficiency.max : 10}</span></div>
              <div class="rubric-dim-item"><span class="rubric-dim-label">QUALITY</span><span class="rubric-dim-val">${b.maintainability ? b.maintainability.score : 0}/${b.maintainability ? b.maintainability.max : 5}</span></div>
            </div>
          </div>
        `;
      }
      let firstFailFound = false;

      results.forEach((r) => {
        const isPass = r.passed;
        const durStr = typeof r.duration === "number" ? `${r.duration}ms` : "";
        const shouldOpen = !isPass && !firstFailFound;
        if (!isPass) firstFailFound = true;

        rowsHtml += `
          <div class="test-case-row ${isPass ? "pass" : "fail"}">
            <div class="test-case-header">
              <div class="test-case-header-left">
                <span class="test-status-pill ${isPass ? "pass" : "fail"}">${isPass ? "PASS" : "FAIL"}</span>
                <span class="test-name-text">TEST ${r.index || ""}: ${escapeHtml(r.name || "")}</span>
              </div>
              <div class="test-case-header-right">
                <span class="test-duration-text">${durStr}</span>
                <button type="button" class="test-detail-toggle mono">${shouldOpen ? "[COLLAPSE ▴]" : "[DETAILS ▾]"}</button>
              </div>
            </div>
            <div class="test-detail-drawer ${shouldOpen ? "open" : ""}">
              <div class="test-drawer-grid">
                <div class="test-drawer-item">
                  <span class="test-drawer-label">INPUT:</span>
                  <code>${escapeHtml(formatTestVal(r.inputs))}</code>
                </div>
                <div class="test-drawer-item expected">
                  <span class="test-drawer-label">EXPECTED:</span>
                  <code>${escapeHtml(formatTestVal(r.expected))}</code>
                </div>
                <div class="test-drawer-item actual">
                  <span class="test-drawer-label">ACTUAL:</span>
                  <code>${escapeHtml(formatTestVal(r.actual, true))}</code>
                </div>
                ${r.error ? `
                  <div class="test-drawer-item error">
                    <span class="test-drawer-label">ERROR:</span>
                    <span>${escapeHtml(String(r.error))}</span>
                  </div>
                ` : ""}
              </div>
            </div>
          </div>
        `;
      });

      valList.innerHTML = rowsHtml;

      // Attach click listeners to test-case-header and test-detail-toggle
      const rows = valList.querySelectorAll(".test-case-row");
      rows.forEach((row) => {
        const header = row.querySelector(".test-case-header");
        const drawer = row.querySelector(".test-detail-drawer");
        const toggleBtn = row.querySelector(".test-detail-toggle");

        header.addEventListener("click", () => {
          drawer.classList.toggle("open");
          const isOpen = drawer.classList.contains("open");
          toggleBtn.textContent = isOpen ? "[COLLAPSE ▴]" : "[DETAILS ▾]";
        });
      });
    }

    if (consoleOut) {
      let html = `
        <div class="mono" style="margin-bottom: 8px; color: ${passedAll ? "var(--green)" : "var(--magenta)"};">
          [SUITE RESULT] ${passedCount} / ${total} TESTS PASSED (${Math.round((passedCount / total) * 100)}%)
        </div>
      `;
      results.forEach((r) => {
        html += `
          <div class="test-case-row ${r.passed ? "pass" : "fail"}">
            <div class="test-case-header">
              <span>TEST ${r.index}: ${escapeHtml(r.name)}</span>
              <span class="${r.passed ? "pass-text" : "fail-text"}">${r.passed ? '<i data-lucide="check"></i> PASSED' : '<i data-lucide="x"></i> FAILED'} (${r.duration}ms)</span>
            </div>
            <div class="test-case-detail">
              Input: ${escapeHtml(formatTestVal(r.inputs))} | Expected: ${escapeHtml(formatTestVal(r.expected))} | Actual: ${escapeHtml(formatTestVal(r.actual, true))}
              ${r.error ? `<br><span style="color:var(--magenta);">Error: ${escapeHtml(r.error)}</span>` : ""}
            </div>
          </div>
        `;
      });
      consoleOut.innerHTML = html;
      consoleOut.scrollTop = consoleOut.scrollHeight;
    }
  }

  // ---------------- AI Diagnostic Assistant ----------------
  if (aiAssistBtn) {
    aiAssistBtn.addEventListener("click", async function () {
      if (!lastFailureContext || !currentNode) return;
      aiAssistBtn.disabled = true;
      if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(aiAssistBtn, "sparkles", "ANALYZING..."); } else { aiAssistBtn.textContent = "ANALYZING..."; }

      if (tabAiDot) tabAiDot.classList.add("active");
      setDockView("ai");

      if (aiDiagBody) {
        aiDiagBody.innerHTML = `
          <div class="ai-loading-box">
            <span class="ai-pulse-radar"></span>
            CONNECTING TO SOCRATIC ADVISORY UPLINK...
          </div>
        `;
      }

      try {
        const session = window.ResyncAuth ? await window.ResyncAuth.getValidSession() : null;
        if (!session || !session.access_token) {
          showToast("Operator sign-in required to consult AI Advisor.", "error");
          if (aiDiagBody) {
            aiDiagBody.innerHTML = `
              <div class="ai-diag-card ai-card-threat">
                <div class="ai-section-title">AUTHENTICATION REQUIRED</div>
                <p>Operator credentials missing. Please sign in via Mission Hub to consult the AI Security Advisor.</p>
              </div>
            `;
          }
          return;
        }

        const headers = {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + session.access_token,
        };

        if (!window.ResyncApi) throw new Error("API service bridge not available");
        const url = await window.ResyncApi.getApiUrl("/api/client/ai-diagnose");
        const res = await fetch(url, {
          method: "POST",
          headers,
          credentials: "omit",
          body: JSON.stringify(lastFailureContext),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "AI diagnosis could not be generated.");
        }

        const analysis = data.analysis;
        hasAiAnalysis = true;

        if (aiStatusPill) {
          aiStatusPill.textContent = "DIAGNOSIS ACTIVE";
        }

        let html = "";
        if (analysis.summary) {
          html += `
            <div class="ai-diag-card ai-card-summary">
              <div class="ai-section-title"><i data-lucide="sparkles"></i> SUMMARY</div>
              <p>${escapeHtml(analysis.summary)}</p>
            </div>
          `;
        }
        if (analysis.diagnosis) {
          html += `
            <div class="ai-diag-card ai-card-diagnosis">
              <div class="ai-section-title"><i data-lucide="settings"></i> ROOT CAUSE ANALYSIS</div>
              <p>${escapeHtml(analysis.diagnosis)}</p>
            </div>
          `;
        }
        if (analysis.threat_analysis) {
          html += `
            <div class="ai-diag-card ai-card-threat">
              <div class="ai-section-title"><i data-lucide="alert-triangle"></i> SECURITY THREAT EVALUATION</div>
              <p>${escapeHtml(analysis.threat_analysis)}</p>
            </div>
          `;
        }
        if (analysis.socratic_hints && analysis.socratic_hints.length > 0) {
          html += `
            <div class="ai-diag-card ai-card-hints">
              <div class="ai-section-title"><i data-lucide="lightbulb"></i> SOCRATIC GUIDANCE</div>
              <ul class="ai-hints-list">
                ${analysis.socratic_hints.map((h) => `<li><i data-lucide="lightbulb"></i> ${escapeHtml(h)}</li>`).join("")}
              </ul>
            </div>
          `;
        }

        if (aiDiagBody) {
          aiDiagBody.innerHTML = html;
          aiDiagBody.scrollTop = 0;
        }

        // Keep consoleOut synchronized for backward compatibility
        if (consoleOut) {
          const diagBox = document.createElement("div");
          diagBox.className = "ai-diag-box";
          diagBox.innerHTML = `
            <div class="ai-diag-title"><span><i data-lucide="sparkles"></i></span> AI SECURITY &amp; CODE ADVISOR</div>
            <div class="ai-diag-summary"><strong>SUMMARY:</strong> ${escapeHtml(analysis.summary || "")}</div>
            <div class="ai-diag-breakdown"><strong>ROOT CAUSE:</strong> ${escapeHtml(analysis.diagnosis || "")}</div>
            ${analysis.threat_analysis ? `<div class="ai-diag-threat"><strong>SECURITY RISK:</strong> ${escapeHtml(analysis.threat_analysis)}</div>` : ""}
            <div style="color: var(--cyan); font-weight: bold; margin-top: 6px;">SOCRATIC GUIDANCE:</div>
            <ul class="ai-hints-list">
              ${(analysis.socratic_hints || []).map((h) => `<li><i data-lucide="lightbulb"></i> ${escapeHtml(h)}</li>`).join("")}
            </ul>
          `;
          const oldBox = consoleOut.querySelector(".ai-diag-box");
          if (oldBox) oldBox.remove();
          consoleOut.appendChild(diagBox);
          consoleOut.scrollTop = consoleOut.scrollHeight;
        }

        if (typeof showToast === "function") {
          showToast("AI Diagnostic hints generated.", "ok");
        }
      } catch (err) {
        console.error("AI Assist failure:", err);
        if (aiDiagBody) {
          aiDiagBody.innerHTML = `
            <div class="ai-diag-card ai-card-threat">
              <div class="ai-section-title">UPLINK FAILED</div>
              <p>${escapeHtml(err.message || String(err))}</p>
            </div>
          `;
        }
        if (typeof showToast === "function") {
          showToast("AI Assist Error: " + err.message, "error");
        }
      } finally {
        aiAssistBtn.disabled = false;
        if (window.ResyncIcons) { window.ResyncIcons.setWithIcon(aiAssistBtn, "sparkles", "AI DIAGNOSTIC"); } else { aiAssistBtn.textContent = "AI DIAGNOSTIC"; }
      }
    });
  }

  // ---------------- Toast Notifications ----------------

  let toastTimer = null;
  function showToast(text, type, iconName) {
    if (iconName && window.ResyncIcons) {
      window.ResyncIcons.setWithIcon(toast, iconName, text);
    } else {
      toast.textContent = text;
    }
    toast.style.borderColor = type === "error" ? "var(--magenta)" : "var(--green)";
    toast.style.color = type === "error" ? "var(--magenta)" : "var(--green)";
    toast.className = "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.className = "toast";
    }, 2800);
  }

  // ---------------- Game Finish Screen ----------------

  function showGameFinishScreen() {
    const startTime = parseInt(sessionStorage.getItem(START_TIME_KEY) || String(Date.now()), 10);
    const elapsedSeconds = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
    const mins = Math.floor(elapsedSeconds / 60);
    const secs = elapsedSeconds % 60;
    const timeFormatted = (mins < 10 ? "0" : "") + mins + ":" + (secs < 10 ? "0" : "") + secs;

    // Calculate average exploit rate across all nodes
    let totalExploit = 0;
    scenario.nodes.forEach((n) => {
      const p = progress[n.id];
      totalExploit += (p && p.exploitRate) || 15;
    });
    const avgExploit = Math.round(totalExploit / scenario.nodes.length);
    const securityScore = Math.max(0, 100 - avgExploit);

    let grade = "S-TIER ARCHITECT [100% HARDENED]";
    if (securityScore < 80) grade = "A-TIER SENIOR OPERATOR [HARDENED]";
    if (securityScore < 60) grade = "B-TIER SPECIALIST [MODERATE RESISTANCE]";
    if (securityScore < 40) grade = "C-TIER OPERATOR [BASIC RESYNC]";

    statNodesSynced.textContent = `${scenario.nodes.length} / ${scenario.nodes.length}`;
    statSecurityScore.textContent = securityScore + "%";
    statTimeElapsed.textContent = timeFormatted;
    victoryGrade.textContent = grade;

    completeText.textContent = `All ${scenario.nodes.length} interconnected nodes in the ${scenario.name} codebase are fully synchronized and resilient against intrusion.`;

    completeOverlay.className = "complete-overlay show";

    // Save final completion status to DB
    if (window.ResyncAuth && window.ResyncAuth.saveUserData) {
      window.ResyncAuth.saveUserData("completed_" + scenario.key, {
        completed: true,
        securityScore: securityScore,
        timeFormatted: timeFormatted,
        completedAt: new Date().toISOString(),
      });
    }
  }

  backToMenuBtn.addEventListener("click", () => {
    window.location.href = "menu.html";
  });

  reviewNetworkBtn.addEventListener("click", () => {
    completeOverlay.className = "complete-overlay";
    closeEditor();
  });

  exitBtn.addEventListener("click", () => {
    window.location.href = "menu.html";
  });

  // ---------------- Initialize ----------------

  applyTransform();
  renderNodes();
})();