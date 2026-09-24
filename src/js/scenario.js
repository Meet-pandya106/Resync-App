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
  const toast = document.getElementById("toast");

  const completeOverlay = document.getElementById("completeOverlay");
  const completeText = document.getElementById("completeText");
  const victoryGrade = document.getElementById("victoryGrade");
  const statNodesSynced = document.getElementById("statNodesSynced");
  const statSecurityScore = document.getElementById("statSecurityScore");
  const statTimeElapsed = document.getElementById("statTimeElapsed");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const reviewNetworkBtn = document.getElementById("reviewNetworkBtn");

  scenarioTitle.innerHTML = `// <span>${scenario.name}</span> — ${scenario.tagline}`;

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
    python: ["def", "return", "if", "else", "elif", "while", "for", "in", "import", "from", "pass", "class", "try", "except", "with", "as", "None", "True", "False", "and", "or", "not", "isinstance", "len", "sum", "sorted", "self", "lambda", "zip"],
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
    consoleOut.className = "console-out";
    consoleOut.innerHTML = "";

    editorPanel.classList.add("open");
    renderNodes();

    setTimeout(() => codeInput.focus(), 200);
  }

  function closeEditor() {
    editorPanel.classList.remove("open");
    activeNodeId = null;
    currentNode = null;
    renderNodes();
  }

  editorClose.addEventListener("click", closeEditor);

  resetBtn.addEventListener("click", function () {
    if (!currentNode) return;
    codeInput.value = currentNode.starter;
    syncEditor();
    resultTag.textContent = "";
    resultTag.className = "result-tag";
    consoleOut.className = "console-out";
    consoleOut.innerHTML = "";
    showToast("Editor code reset to initial node state.", "ok");
  });

  // ---------------- Dynamic Behavioral Test Execution & Verification ----------------

  runBtn.addEventListener("click", function () {
    if (!currentNode) return;
    const code = codeInput.value;
    runBtn.disabled = true;

    const { exploitRate } = analyzeCodeSecurity(currentNode, code);

    // Save current working code & exploit rate
    progress[currentNode.id] = progress[currentNode.id] || {};
    progress[currentNode.id].code = code;
    progress[currentNode.id].exploitRate = exploitRate;

    consoleOut.className = "console-out show";
    consoleOut.innerHTML = `<div class="mono" style="color: var(--cyan); padding: 4px 0;">$ compiling &amp; executing behavioral test suite for ${currentNode.id}...</div>`;

    setTimeout(function () {
      let testFn = null;
      try {
        testFn = currentNode.executor(code);
      } catch (err) {
        renderCompileError(err.message || String(err));
        runBtn.disabled = false;
        return;
      }

      // Run each predefined test case dynamically
      let passedAll = true;
      const testResults = [];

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

      renderTestResults(testResults, passedAll);
      runBtn.disabled = false;

      if (passedAll) {
        // Node is verified!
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
    consoleOut.innerHTML = `
      <div class="test-case-row fail">
        <div class="test-case-header">
          <span class="fail-text">✗ EXECUTION RUNTIME ERROR</span>
        </div>
        <div class="test-case-detail" style="color: var(--magenta);">${escapeHtml(err)}</div>
      </div>
    `;
    resultTag.className = "result-tag error";
    resultTag.textContent = "✗ RUNTIME ERROR";
  }

  function renderTestResults(results, passedAll) {
    const total = results.length;
    const passedCount = results.filter((r) => r.passed).length;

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