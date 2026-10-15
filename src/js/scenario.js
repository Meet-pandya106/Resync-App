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
  const tabSplit = document.getElementById("tabSplit");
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

  let lastFailureContext = null;
  let hasAiAnalysis = false;

  const completeOverlay = document.getElementById("completeOverlay");
  const completeText = document.getElementById("completeText");
  const victoryGrade = document.getElementById("victoryGrade");
  const statNodesSynced = document.getElementById("statNodesSynced");
  const statSecurityScore = document.getElementById("statSecurityScore");
  const statTimeElapsed = document.getElementById("statTimeElapsed");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const reviewNetworkBtn = document.getElementById("reviewNetworkBtn");

  scenarioTitle.innerHTML = `// <span>${scenario.name}</span> — ${scenario.tagline}`;

  // ---------------- Entitlement Gate for Specialist Scenarios ----------------
  async function verifyScenarioAccess() {
    if (scenarioKey !== "c" && scenarioKey !== "cpp" && scenarioKey !== "java") return;

    if (
      localStorage.getItem("__resync_dev_operator_enabled") === "true" ||
      localStorage.getItem("resync_dev_operator") === "true" ||
      localStorage.getItem("resync_test_clearance") === "SPECIALIST"
    ) {
      return;
    }

    try {
      if (!window.ResyncAuth) return;
      const session = await window.ResyncAuth.getValidSession();
      if (!session || !session.access_token) {
        window.location.replace("payment.html?reason=upgrade_required");
        return;
      }

      if (window.ResyncApi) {
        const url = await window.ResyncApi.getApiUrl("/api/client/entitlement");
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.clearance === "SPECIALIST") {
            return;
          }
        }
      }
      window.location.replace("payment.html?reason=upgrade_required");
    } catch (e) {
      console.warn("Entitlement verification error:", e);
      window.location.replace("payment.html?reason=upgrade_required");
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

    scenario.nodes.forEach((node) => {
      const pos = nodePos(node);
      const state = getNodeState(node.id);

      const el = document.createElement("div");
      let cls = "node";
      let stateBadgeText = "🔒 LOCKED";

      if (state === "SYNCED") {
        cls += " completed synced";
        stateBadgeText = "✓ SOLVED";
      } else if (state === "FAILED") {
        cls += " failed";
        stateBadgeText = "✗ FAILED";
      } else if (state === "UNSYNC") {
        cls += " unsync failed";
        stateBadgeText = "⚠ UNSYNC";
      } else if (state === "READY") {
        cls += " ready unlocked";
        stateBadgeText = "🔓 UNLOCKED";
      } else {
        cls += " locked";
        stateBadgeText = "🔒 LOCKED";
      }

      if (activeNodeId === node.id) cls += " active-node";
      el.className = cls;
      el.style.left = pos.x + "px";
      el.style.top = pos.y + "px";
      el.dataset.nodeId = node.id;

      el.innerHTML = `
        <span class="node-port port-in"></span>
        <span class="node-port port-out"></span>
        <div class="node-bar">
          <span class="tdot"></span><span class="tdot"></span><span class="tdot"></span>
          <span class="node-state-badge">${stateBadgeText}</span>
        </div>
        <div class="node-body">
          <div class="node-meta-row">
            <span>NODE_0${node.index + 1}</span>
            <span>${node.dependencies.length > 0 ? "DEPS: " + node.dependencies.length : "ROOT"}</span>
          </div>
          <div class="node-name">${node.name}</div>
          <div class="node-filename">${node.moduleFile || ""}</div>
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
          showToast(`🔒 ACCESS DENIED — Solve parent [${parentNames || "prerequisite nodes"}] first!`, "error");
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
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ff8c00" />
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

        const dx = Math.max(50, Math.abs(x2 - x1) * 0.45);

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
      const startMouse = { x: e.clientX, y: e.clientY };
      const startPos = nodePos(node);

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
        renderEdges();
      }

      function onUp() {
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
    const escaped = escapeHtml(code);
    const lines = escaped.split("\n");

    return lines
      .map(function (line) {
        let out = "";
        let i = 0;
        while (i < line.length) {
          const rest = line.slice(i);

          const commentMatch =
            lang === "python" ? rest.match(/^#.*/) : rest.match(/^\/\/.*/);
          if (commentMatch) {
            out += '<span class="tok-com">' + commentMatch[0] + "</span>";
            i += commentMatch[0].length;
            continue;
          }

          const strMatch = rest.match(/^(["'])(?:\\.|(?!\1).)*\1/);
          if (strMatch) {
            out += '<span class="tok-str">' + strMatch[0] + "</span>";
            i += strMatch[0].length;
            continue;
          }

          const numMatch = rest.match(/^0x[0-9a-fA-F]+|\b\d+(\.\d+)?\b/);
          if (numMatch) {
            out += '<span class="tok-num">' + numMatch[0] + "</span>";
            i += numMatch[0].length;
            continue;
          }

          const wordMatch = rest.match(/^[A-Za-z_#]\w*/);
          if (wordMatch) {
            const word = wordMatch[0];
            const kws = KEYWORDS[lang] || [];
            const followedByParen = rest.slice(word.length).match(/^\s*\(/);
            if (kws.indexOf(word) !== -1) {
              out += '<span class="tok-kw">' + word + "</span>";
            } else if (followedByParen) {
              out += '<span class="tok-fn">' + word + "</span>";
            } else {
              out += word;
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

  function updateGutter(code) {
    const lineCount = code.split("\n").length;
    let out = "";
    for (let i = 1; i <= lineCount; i++) out += i + "\n";
    gutter.textContent = out;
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

    // Render Threat Warnings
    if (threats.length === 0) {
      threatList.innerHTML = `<div class="threat-item secure">✦ Hardened code verified. Zero active vulnerability patterns detected.</div>`;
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
    codeHighlight.innerHTML = highlight(code, scenario.language) + "\n";
    updateGutter(code);
    updateSecurityHUD(currentNode, code);

    // If AI analysis was already displayed, mark it stale when code is modified
    if (hasAiAnalysis && aiDiagBody && !aiDiagBody.querySelector(".ai-stale-banner")) {
      const banner = document.createElement("div");
      banner.className = "ai-stale-banner mono";
      banner.innerHTML = `<span>⚠</span> [STALE: CODE MODIFIED SINCE LAST ANALYSIS]`;
      aiDiagBody.insertBefore(banner, aiDiagBody.firstChild);
    }
  }

  codeInput.addEventListener("input", syncEditor);
  codeInput.addEventListener("scroll", function () {
    codeHighlight.scrollTop = codeInput.scrollTop;
    codeHighlight.scrollLeft = codeInput.scrollLeft;
    gutter.scrollTop = codeInput.scrollTop;
  });

  codeInput.addEventListener("keydown", function (e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const start = codeInput.selectionStart;
      const end = codeInput.selectionEnd;
      codeInput.value =
        codeInput.value.slice(0, start) + "    " + codeInput.value.slice(end);
      codeInput.selectionStart = codeInput.selectionEnd = start + 4;
      syncEditor();
    }
  });

  // ---------------- Diagnostics Dock & Workspace HUD Controls ----------------

  function setDockView(view) {
    if (!dockSurface) return;
    if (tabSplit) tabSplit.classList.toggle("active", view === "split");
    if (tabTests) tabTests.classList.toggle("active", view === "tests");
    if (tabAi) tabAi.classList.toggle("active", view === "ai");

    dockSurface.classList.remove("view-tests", "view-ai");
    if (view === "tests") {
      dockSurface.classList.add("view-tests");
    } else if (view === "ai") {
      dockSurface.classList.add("view-ai");
      if (tabAiDot) tabAiDot.classList.remove("active");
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
          <span class="empty-icon">▶</span> Click <strong>RUN &amp; VALIDATE</strong> to execute behavioral assertions against this node.
        </div>
      `;
    }
    if (aiDiagBody) {
      aiDiagBody.innerHTML = `
        <div class="empty-ai-state mono" id="aiEmptyState">
          <span class="ai-empty-symbol">✦</span>
          <p>No diagnostic requested yet. Run validation to identify failed invariants, then click <strong>✦ AI DIAGNOSTIC</strong> for Socratic guidance &amp; threat analysis.</p>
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
    setDockView("split");
  }

  if (tabSplit) tabSplit.addEventListener("click", () => setDockView("split"));
  if (tabTests) tabTests.addEventListener("click", () => setDockView("tests"));
  if (tabAi) tabAi.addEventListener("click", () => setDockView("ai"));

  if (promptToggleBtn && promptBlock) {
    promptToggleBtn.addEventListener("click", function () {
      promptBlock.classList.toggle("collapsed");
      const isCollapsed = promptBlock.classList.contains("collapsed");
      promptToggleBtn.textContent = isCollapsed ? "[+] EXPAND" : "[−] COLLAPSE";
    });
  }

  if (hudToggleBtn && threatList) {
    hudToggleBtn.addEventListener("click", function () {
      threatList.classList.toggle("collapsed");
      const isCollapsed = threatList.classList.contains("collapsed");
      hudToggleBtn.textContent = isCollapsed ? "[▸] SHOW" : "[▾] HIDE";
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

  // ---------------- Editor Open / Close ----------------

  let currentNode = null;

  function openEditor(node) {
    currentNode = node;
    activeNodeId = node.id;

    editorTag.textContent = `// NODE_0${node.index + 1} — ${scenario.name}`;
    editorDeps.textContent = node.dependencies.length > 0 ? "DEPS: [" + node.dependencies.join(", ") + "]" : "ROOT MODULE";
    editorTitle.textContent = `${node.name} (${node.moduleFile || ""})`;
    editorPrompt.textContent = node.prompt;

    const saved = progress[node.id] && progress[node.id].code;
    codeInput.value = saved || node.starter;
    syncEditor();

    resultTag.textContent = "";
    resultTag.className = "result-tag";
    if (consoleOut) {
      consoleOut.className = "console-out";
      consoleOut.innerHTML = "";
    }
    if (aiAssistBtn) aiAssistBtn.style.display = "none";

    resetDockContent();

    editorPanel.classList.add("open");
    renderNodes();

    setTimeout(() => codeInput.focus(), 200);
  }

  function closeEditor() {
    editorPanel.classList.remove("open");
    activeNodeId = null;
    currentNode = null;
    hasAiAnalysis = false;
    if (aiAssistBtn) aiAssistBtn.style.display = "none";
    renderNodes();
  }

  editorClose.addEventListener("click", closeEditor);

  resetBtn.addEventListener("click", function () {
    if (!currentNode) return;
    codeInput.value = currentNode.starter;
    syncEditor();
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

    if (window.ResyncApi) {
      try {
        const session = window.ResyncAuth ? await window.ResyncAuth.getValidSession() : null;
        const headers = { "Content-Type": "application/json" };
        if (session && session.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }
        const evaluateUrl = await window.ResyncApi.getApiUrl("/api/client/submissions/evaluate");
        const resp = await fetch(evaluateUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            challengeId: currentNode.id,
            languageId: scenario.language,
            sourceCode: code,
          }),
        });
        if (resp.ok) {
          evalData = await resp.json();
          if (evalData && evalData.visibleResults) {
            serverEvaluated = true;
          }
        }
      } catch (netErr) {
        serverEvaluated = false;
      }
    }

    setTimeout(function () {
      let passedAll = false;
      let testResults = [];

      if (serverEvaluated && evalData) {
        passedAll = evalData.status === "SYNCED";
        testResults = evalData.visibleResults;
        progress[currentNode.id].exploitRate = evalData.exploitRate;
      } else {
        // Safe offline local fallback
        let testFn = null;
        try {
          testFn = currentNode.executor(code);
        } catch (err) {
          renderCompileError(err.message || String(err));
          runBtn.disabled = false;
          return;
        }

        passedAll = true;
        currentNode.tests.forEach((t, idx) => {
          const res = window.ResyncEvaluator.runTest(testFn, t.inputs, t.expected, t.validator);
          if (!res.passed) passedAll = false;
          testResults.push({
            index: idx + 1,
            name: t.name,
            inputs: t.inputs,
            expected: t.expected,
            actual: res.actual,
            passed: res.passed,
            duration: res.duration,
            error: res.error,
          });
        });
      }

      renderTestResults(testResults, passedAll);
      runBtn.disabled = false;

      if (passedAll) {
        if (aiAssistBtn) aiAssistBtn.style.display = "none";
        progress[currentNode.id].status = "SYNCED";
        saveProgress(progress);

        resultTag.className = "result-tag ok";
        resultTag.textContent = "✓ BEHAVIOR SYNCHRONIZED";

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
            showToast(`⚡ NODE RESTORED: ${currentNode.name} solved! Downstream nodes unlocked.`, "ok");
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

        resultTag.className = "result-tag error";
        resultTag.textContent = "✗ VERIFICATION FAILED";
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
        showToast(`Verification Failed! ${descendants.length} dependent nodes remain unsynchronized.`, "error");
      }
    }, 350);
  });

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
            <span class="fail-text">✗ EXECUTION RUNTIME ERROR</span>
          </div>
          <div class="test-case-detail" style="color: var(--magenta);">${escapeHtml(err)}</div>
        </div>
      `;
    }

    resultTag.className = "result-tag error";
    resultTag.textContent = "✗ RUNTIME ERROR";
  }

  function renderTestResults(results, passedAll) {
    const total = results.length;
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = total - passedCount;

    // Update Dock Header & Badges
    if (valSummaryBadge) {
      valSummaryBadge.className = "val-summary-badge mono " + (passedAll ? "ok" : "fail");
      valSummaryBadge.textContent = `${passedCount} / ${total} PASSED`;
    }
    if (tabTestCount) {
      if (passedAll) {
        tabTestCount.textContent = "✓";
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
                  <code>${escapeHtml(JSON.stringify(r.inputs))}</code>
                </div>
                <div class="test-drawer-item expected">
                  <span class="test-drawer-label">EXPECTED:</span>
                  <code>${escapeHtml(JSON.stringify(r.expected))}</code>
                </div>
                <div class="test-drawer-item actual">
                  <span class="test-drawer-label">ACTUAL:</span>
                  <code>${escapeHtml(JSON.stringify(r.actual))}</code>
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
              <span class="${r.passed ? "pass-text" : "fail-text"}">${r.passed ? "✓ PASSED" : "✗ FAILED"} (${r.duration}ms)</span>
            </div>
            <div class="test-case-detail">
              Input: ${escapeHtml(JSON.stringify(r.inputs))} | Expected: ${escapeHtml(JSON.stringify(r.expected))} | Actual: ${escapeHtml(JSON.stringify(r.actual))}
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
      aiAssistBtn.textContent = "✦ ANALYZING...";

      if (tabAiDot) tabAiDot.classList.add("active");
      if (window.innerWidth < 960) {
        setDockView("ai");
      }

      if (diagnosticsDock && diagnosticsDock.classList.contains("collapsed")) {
        diagnosticsDock.classList.remove("collapsed");
        if (dockCollapseBtn) {
          dockCollapseBtn.textContent = "▾";
          dockCollapseBtn.title = "Collapse Diagnostics Dock";
        }
      }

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
              <div class="ai-section-title">✦ SUMMARY</div>
              <p>${escapeHtml(analysis.summary)}</p>
            </div>
          `;
        }
        if (analysis.diagnosis) {
          html += `
            <div class="ai-diag-card ai-card-diagnosis">
              <div class="ai-section-title">⚙ ROOT CAUSE ANALYSIS</div>
              <p>${escapeHtml(analysis.diagnosis)}</p>
            </div>
          `;
        }
        if (analysis.threat_analysis) {
          html += `
            <div class="ai-diag-card ai-card-threat">
              <div class="ai-section-title">⚠ SECURITY THREAT EVALUATION</div>
              <p>${escapeHtml(analysis.threat_analysis)}</p>
            </div>
          `;
        }
        if (analysis.socratic_hints && analysis.socratic_hints.length > 0) {
          html += `
            <div class="ai-diag-card ai-card-hints">
              <div class="ai-section-title">💡 SOCRATIC GUIDANCE</div>
              <ul class="ai-hints-list">
                ${analysis.socratic_hints.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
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
            <div class="ai-diag-title"><span>✦</span> AI SECURITY &amp; CODE ADVISOR</div>
            <div class="ai-diag-summary"><strong>SUMMARY:</strong> ${escapeHtml(analysis.summary || "")}</div>
            <div class="ai-diag-breakdown"><strong>ROOT CAUSE:</strong> ${escapeHtml(analysis.diagnosis || "")}</div>
            ${analysis.threat_analysis ? `<div class="ai-diag-threat"><strong>SECURITY RISK:</strong> ${escapeHtml(analysis.threat_analysis)}</div>` : ""}
            <div style="color: var(--cyan); font-weight: bold; margin-top: 6px;">SOCRATIC GUIDANCE:</div>
            <ul class="ai-hints-list">
              ${(analysis.socratic_hints || []).map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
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
        aiAssistBtn.textContent = "✦ AI DIAGNOSTIC";
      }
    });
  }

  // ---------------- Toast Notifications ----------------

  let toastTimer = null;
  function showToast(text, type) {
    toast.textContent = text;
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