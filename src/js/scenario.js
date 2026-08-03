/*
 * Re-Sync — Scenario workspace controller
 * Handles: node graph rendering, drag/pan/zoom (Obsidian-style),
 * custom code editor with syntax highlighting, validation, progress.
 */
(function () {
  "use strict";

  // ---------------- setup ----------------

  const params = new URLSearchParams(window.location.search);
  const scenarioKey = params.get("id") || "c";
  const scenario = window.ResyncScenarios[scenarioKey];

  if (!scenario) {
    document.body.innerHTML =
      '<p style="color:#ff2e6c;font-family:monospace;padding:40px;">Unknown scenario: ' +
      scenarioKey +
      '</p>';
    return;
  }

  const PROGRESS_KEY = "resync_progress_" + scenarioKey;

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }
  function saveProgress(progress) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }

  let progress = loadProgress(); // { [nodeId]: { completed: bool, code: string } }

  // node positions (draggable, persisted separately from completion state)
  const POSITIONS_KEY = "resync_positions_" + scenarioKey;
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

  // ---------------- DOM refs ----------------

  const scenarioTitle = document.getElementById("scenarioTitle");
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
  const editorTitle = document.getElementById("editorTitle");
  const editorPrompt = document.getElementById("editorPrompt");
  const editorClose = document.getElementById("editorClose");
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
  const backToMenuBtn = document.getElementById("backToMenuBtn");

  scenarioTitle.textContent = "// " + scenario.name + " — " + scenario.tagline;

  // ---------------- progress helpers ----------------

  function isCompleted(nodeId) {
    return !!(progress[nodeId] && progress[nodeId].completed);
  }

  function isUnlocked(node) {
    if (node.index === 0) return true;
    const prev = scenario.nodes[node.index - 1];
    return isCompleted(prev.id);
  }

  // ---------------- header progress pips ----------------

  function renderProgressTrack() {
    progressTrack.innerHTML = scenario.nodes
      .map(function (n) {
        let cls = "progress-pip";
        if (isCompleted(n.id)) cls += " done";
        else if (activeNodeId === n.id) cls += " current";
        return '<div class="' + cls + '"></div>';
      })
      .join("");
  }

  // ---------------- canvas pan/zoom state ----------------

  let scale = 1;
  let panX = 60;
  let panY = 40;
  let isPanning = false;
  let panStart = { x: 0, y: 0 };
  let panOrigin = { x: 0, y: 0 };

  function applyTransform() {
    canvasInner.style.transform =
      "translate(" + panX + "px, " + panY + "px) scale(" + scale + ")";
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

  zoomIn.addEventListener("click", function () {
    scale = Math.min(1.6, scale + 0.15);
    applyTransform();
  });
  zoomOut.addEventListener("click", function () {
    scale = Math.max(0.5, scale - 0.15);
    applyTransform();
  });
  zoomReset.addEventListener("click", function () {
    scale = 1;
    panX = 60;
    panY = 40;
    applyTransform();
  });

  // ---------------- node rendering ----------------

  let activeNodeId = null;

  function nodePos(node) {
    return positions[node.id] || { x: node.x, y: node.y };
  }

  function renderNodes() {
    nodeLayer.innerHTML = "";

    scenario.nodes.forEach(function (node) {
      const pos = nodePos(node);
      const unlocked = isUnlocked(node);
      const completed = isCompleted(node.id);

      const el = document.createElement("div");
      let cls = "node";
      if (!unlocked) cls += " locked";
      else cls += " unlocked";
      if (completed) cls += " completed";
      if (activeNodeId === node.id) cls += " active-node";
      el.className = cls;
      el.style.left = pos.x + "px";
      el.style.top = pos.y + "px";
      el.dataset.nodeId = node.id;

      const statusIcon = completed ? "✓" : unlocked ? "◉" : "🔒";

      el.innerHTML =
        '<div class="node-bar">' +
        '<span class="tdot"></span><span class="tdot"></span><span class="tdot"></span>' +
        '<span class="node-status-icon">' +
        statusIcon +
        "</span>" +
        "</div>" +
        '<div class="node-body">' +
        '<div class="node-id mono">NODE_0' +
        (node.index + 1) +
        "</div>" +
        '<div class="node-name">' +
        node.name +
        "</div>" +
        "</div>";

      nodeLayer.appendChild(el);
      makeDraggable(el, node);

      el.addEventListener("click", function () {
        if (el.dataset.dragged === "true") {
          el.dataset.dragged = "false";
          return;
        }
        if (!unlocked) {
          showToast("Node locked — complete the previous node first.", "error");
          return;
        }
        openEditor(node);
      });
    });

    renderEdges();
    renderProgressTrack();
  }

  function renderEdges() {
    const svgNS = "http://www.w3.org/2000/svg";
    edgeLayer.innerHTML = "";

    for (let i = 0; i < scenario.nodes.length - 1; i++) {
      const a = scenario.nodes[i];
      const b = scenario.nodes[i + 1];
      const posA = nodePos(a);
      const posB = nodePos(b);

      const x1 = posA.x + 200;
      const y1 = posA.y + 34;
      const x2 = posB.x;
      const y2 = posB.y + 34;

      const midX = (x1 + x2) / 2;

      const path = document.createElementNS(svgNS, "path");
      const d =
        "M " + x1 + " " + y1 + " C " + midX + " " + y1 + ", " + midX + " " + y2 + ", " + x2 + " " + y2;
      path.setAttribute("d", d);

      let cls = "edge-line";
      if (isCompleted(a.id)) cls += " completed";
      else if (isUnlocked(a)) cls += " unlocked";
      path.setAttribute("class", cls);

      edgeLayer.appendChild(path);
    }
  }

  // ---------------- node dragging ----------------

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
        const newX = startPos.x + dx;
        const newY = startPos.y + dy;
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

  // ---------------- syntax highlighting (lightweight) ----------------

  const KEYWORDS = {
    c: ["int", "float", "double", "char", "void", "if", "else", "while", "for", "return", "struct", "const", "unsigned", "long", "short", "static", "break", "continue", "sizeof"],
    python: ["def", "return", "if", "else", "elif", "while", "for", "in", "import", "from", "pass", "class", "try", "except", "with", "as", "None", "True", "False", "and", "or", "not", "print"],
  };

  function escapeHtml(str) {
    return str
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

          const numMatch = rest.match(/^\b\d+\b/);
          if (numMatch) {
            out += '<span class="tok-num">' + numMatch[0] + "</span>";
            i += numMatch[0].length;
            continue;
          }

          const wordMatch = rest.match(/^[A-Za-z_]\w*/);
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

  function syncEditor() {
    const code = codeInput.value;
    codeHighlight.innerHTML = highlight(code, scenario.language) + "\n";
    updateGutter(code);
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

  // ---------------- editor open/close ----------------

  let currentNode = null;

  function openEditor(node) {
    currentNode = node;
    activeNodeId = node.id;

    editorTag.textContent = "// NODE_0" + (node.index + 1) + " — " + scenario.name;
    editorTitle.textContent = node.name;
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

    setTimeout(function () {
      codeInput.focus();
    }, 200);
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
  });

  // ---------------- validation / run ----------------

  function logConsole(lines) {
    consoleOut.innerHTML = lines
      .map(function (l) {
        return '<div class="line ' + l.type + '">' + escapeHtml(l.text) + "</div>";
      })
      .join("");
    consoleOut.className = "console-out show";
    consoleOut.scrollTop = consoleOut.scrollHeight;
  }

  runBtn.addEventListener("click", function () {
    if (!currentNode) return;
    const code = codeInput.value;

    progress[currentNode.id] = progress[currentNode.id] || {};
    progress[currentNode.id].code = code;
    saveProgress(progress);

    logConsole([{ type: "info", text: "$ validating " + currentNode.id + "..." }]);

    const passed = currentNode.validator(code);

    setTimeout(function () {
      if (passed) {
        progress[currentNode.id].completed = true;
        saveProgress(progress);

        resultTag.className = "result-tag ok";
        resultTag.textContent = "✓ VALIDATION PASSED";
        logConsole([
          { type: "info", text: "$ validating " + currentNode.id + "..." },
          { type: "ok", text: "[OK] All checks passed — node synchronized." },
        ]);

        renderNodes();

        const isLast = currentNode.index === scenario.nodes.length - 1;

        setTimeout(function () {
          if (isLast) {
            showCompletion();
          } else {
            const nextNode = scenario.nodes[currentNode.index + 1];
            showToast("Node complete — " + nextNode.name + " unlocked.", "ok");
            closeEditor();
          }
        }, 900);
      } else {
        resultTag.className = "result-tag error";
        resultTag.textContent = "✗ VALIDATION FAILED";
        logConsole([
          { type: "info", text: "$ validating " + currentNode.id + "..." },
          { type: "error", text: "[ERROR] Required logic missing or incorrect." },
          { type: "error", text: "hint: " + currentNode.hint },
        ]);
      }
    }, 400);
  });

  // ---------------- toast ----------------

  let toastTimer = null;
  function showToast(text, type) {
    toast.textContent = text;
    toast.style.borderColor = type === "error" ? "var(--magenta)" : "#8bff9a";
    toast.style.color = type === "error" ? "var(--magenta)" : "#8bff9a";
    toast.className = "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.className = "toast";
    }, 2600);
  }

  // ---------------- completion ----------------

  function showCompletion() {
    completeText.textContent =
      "All " + scenario.nodes.length + " nodes repaired. The " + scenario.name +
      " codebase is fully re-synced.";
    completeOverlay.className = "complete-overlay show";
  }

  backToMenuBtn.addEventListener("click", function () {
    window.location.href = "menu.html";
  });

  exitBtn.addEventListener("click", function () {
    window.location.href = "menu.html";
  });

  // ---------------- init ----------------

  applyTransform();
  renderNodes();
})();