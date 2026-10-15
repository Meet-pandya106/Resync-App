# RE-SYNC: SCENARIO WORKSPACE VISUAL REDESIGN SPECIFICATION
## Diagnostics Dock, AI Security Advisor, and Adaptive Workspace Layout

**Document ID:** SPEC-UI-001  
**Target:** `src/scenario.html`, `src/js/scenario.js`  
**Status:** Approved for Implementation  
**Theme:** Cyberpunk Terminal (Preserving Orbitron, Rajdhani, Share Tech Mono, `--yellow`, `--cyan`, `--magenta`, `--green`)

---

## 1. Problem Analysis & Screenshot Defect Diagnosis

Based on visual inspection of the baseline implementation:
- **Screenshot A (Initial State):** The code editor occupies the center-lower portion, with the task briefing and vulnerability scanner above it. Action footer sits at the bottom.
- **Screenshot B (Validation & AI State):**
  - **Vertical Stacking & Collision:** Test results (`TEST 2`, `TEST 3`) and AI diagnostic advice are rendered sequentially inside a single vertically constrained container (`#consoleOut`).
  - **Squeezed Code Editor:** The editor is shrunk down to ~10 visible lines.
  - **Clipped AI Advisor:** The `✦ AI SECURITY & CODE ADVISOR` panel header appears at the very bottom, clipped and almost entirely concealed beneath the action footer.
  - **No Side-by-Side Comparison:** The operator cannot inspect the failing test case alongside the AI's Socratic advice and threat analysis simultaneously.
  - **Bulky Unformatted Test Rows:** Test inputs, expected values, and actual values are rendered as long unformatted strings, taking up vertical space.

---

## 2. Target Workspace Information Hierarchy

```text
┌────────────────────────────────────────────────────────────────────────┐
│ HEADER: Module Title · Node Identifier · Dependencies · Close Button    │
├────────────────────────────────────────────────────────────────────────┤
│ TASK BRIEFING & BEHAVIOR OBJECTIVE                 [−] COLLAPSE TOGGLE │
│ Concise 1-2 line summary (collapsible to maximize editor height)       │
├────────────────────────────────────────────────────────────────────────┤
│ VULNERABILITY SCANNER                              [▾] FINDINGS TOGGLE │
│ Exploit Risk % · Risk Meter Bar · Detected Findings Chips              │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│                      CODE EDITOR SURFACE                               │
│            Line numbers gutter · Syntax highlighted code               │
│                    (Flexible, min-height: 180px)                       │
│                                                                        │
├────────────────────────────────────────────────────────────────────────┤
│ DIAGNOSTICS DOCK (Tabs: [◫ SPLIT VIEW] [✓ TESTS] [✦ AI ADVISOR])       │
│ ┌──────────────────────────────┬─────────────────────────────────────┐ │
│ │ VALIDATION RESULTS (~42%)    │ AI SECURITY & CODE ADVISOR (~58%)   │ │
│ │ Header: Status & Pass Count  │ Header: Socratic Zero-Cost Uplink   │ │
│ │ Independent Vertical Scroll  │ Independent Vertical Scroll         │ │
│ │ Compact Test Result Cards    │ Structured Content Sections:        │ │
│ │ Expandable [DETAILS ▾] Drawer│  1. SUMMARY (Concise conclusion)    │ │
│ │ - Input key/values           │  2. ROOT CAUSE (Invariant break)    │ │
│ │ - Expected contract          │  3. SECURITY RISK (CWE / Threat)    │ │
│ │ - Actual runtime output      │  4. SOCRATIC GUIDANCE (Hints 💡)    │ │
│ └──────────────────────────────┴─────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────────────────┤
│ FIXED ACTION FOOTER (Guaranteed reserved row, never overlaps dock)     │
│ [ RUN & VALIDATE ]   [ ✦ AI DIAGNOSTIC ]   [ RESET ]   [ STATUS TAG ]  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed DOM & CSS Component Specifications

### 3.1 Collapsible Task Briefing
- **DOM Container:** `.prompt-block`
- **Toggle Control:** `<button id="promptToggleBtn" class="dock-mini-btn mono">[−] COLLAPSE</button>`
- **Behavior:**
  - Expanded: Full instructions, scrollable if text exceeds max-height (120px).
  - Collapsed: Height reduces to 36px, displaying a single-line truncated preview with `[+] EXPAND`.

### 3.2 Compact Vulnerability Scanner
- **DOM Container:** `.security-hud`
- **Controls:** Exploit risk bar, risk badge (`EXPLOIT RISK: X%`), and findings chips.
- **Toggle Control:** `<button id="hudToggleBtn" class="dock-mini-btn mono">[▾] HIDE</button>`
- **Behavior:**
  - Findings list can be toggled to save 45px of vertical space while keeping the risk bar visible.

### 3.3 The Diagnostics Dock (`#diagnosticsDock`)
- **Container Structure:**
  - Toolbar with view mode switcher:
    - `[◫ SPLIT VIEW]`: Displays both panels side-by-side (default when width >= 900px).
    - `[✓ TEST RESULTS (N)]`: Maximizes the validation test results panel.
    - `[✦ AI ADVISOR]`: Maximizes the AI diagnostic panel.
  - Collapse / Expand button (`#dockCollapseBtn`): Toggles dock height between standard (280px) and minimized (36px).
- **Desktop Dimensions:**
  - Dock height: `280px` (min 200px, max 340px).
  - Grid template: `43% 57%` with `min-width: 0;` on both columns to prevent text overflow blowouts.
- **Independent Scrolling:**
  - Validation scroll container: `#valList` (`overflow-y: auto; scrollbar-width: thin;`).
  - AI scroll container: `#aiDiagBody` (`overflow-y: auto; scrollbar-width: thin;`).

### 3.4 Validation Results Surface (`#valPanel`)
- **Suite Header:**
  - Status chip: `X / Y PASSED (Z%)` with color coding (Green for 100%, Magenta for failures).
  - Test run duration: `(XXms)`.
- **Test Row Layout:**
  - Single-line compact row:
    - Left: Badge `[PASS]` / `[FAIL]` + Test Index & Name.
    - Right: Duration + `[DETAILS ▾]` button.
  - Expandable Drawer (`.test-detail-drawer`):
    - Sub-grid with 3 labeled cards: `INPUT`, `EXPECTED`, `ACTUAL`.
    - Wrapped preformatted text with internal scrolling for long strings.

### 3.5 AI Security & Code Advisor Surface (`#aiDiagPanel`)
- **Header:**
  - Cyan title with glowing pulse icon: `✦ AI SECURITY & CODE ADVISOR`.
  - Uplink status pill: `ZERO-COST SOCRATIC MODEL (ACTIVE)`.
- **States:**
  1. **Idle State (`#aiEmptyState`):** Displayed prior to request with helpful action prompt.
  2. **Loading State (`.ai-loading-state`):** Animated cyan pulsing radar indicator: `[ CONNECTING TO SOCRATIC ADVISORY UPLINK... ]`.
  3. **Success State (`.ai-analysis-container`):**
     - **Summary Card (`.ai-card-summary`):** High-level root-cause summary.
     - **Root Cause Card (`.ai-card-diagnosis`):** Technical breakdown of violated invariant.
     - **Security Risk Card (`.ai-card-threat`):** Magenta highlighted security threat warning (if applicable).
     - **Socratic Guidance Card (`.ai-card-hints`):** Bulleted actionable hints with 💡 icons.
  4. **Stale State (`.ai-stale-badge`):** Appears when user edits code after receiving AI diagnosis.
  5. **Error State (`.ai-card-error`):** Clear error messaging with retry trigger.

### 3.6 Non-Overlapping Action Footer (`.editor-footer`)
- **Layout:** Flex row with `flex-shrink: 0; height: 56px; position: relative; z-index: 10;`.
- **Controls:**
  - `RUN & VALIDATE` (`#runBtn`, primary yellow action).
  - `✦ AI DIAGNOSTIC` (`#aiAssistBtn`, secondary cyan action, displayed on failure).
  - `RESET` (`#resetBtn`).
  - Overall status tag (`#resultTag`).

---

## 4. Adaptive & Responsive Layout Breakpoints

| Workspace Width | Layout Mode | Diagnostic Behavior |
|---|---|---|
| **Wide (≥ 960px)** | Side-by-Side Dual Column | 43% Validation / 57% AI Advisor. Both visible simultaneously. |
| **Medium (700px - 959px)** | Tabbed Full-Width | Single active panel displayed at 100% width with tabs on toolbar. |
| **Compact (< 700px)** | Tabbed & Compact | Toolbar switches to compact icon tabs, briefing collapses by default. |

---

## 5. Visual Token Preservation

All styles strictly reuse existing Re-Sync tokens:
- `--black`: `#0a0a0a`
- `--black-2`: `#121210`
- `--black-3`: `#18191c`
- `--yellow`: `#f4d900`
- `--yellow-soft`: `#ffe873`
- `--yellow-dim`: `#8a7d10`
- `--cyan`: `#28f0d8`
- `--magenta`: `#ff2e6c`
- `--green`: `#8bff9a`
- `--orange`: `#ff8c00`
- `--line`: `rgba(244, 217, 0, 0.18)`
- Fonts: `Orbitron`, `Rajdhani`, `Share Tech Mono`.
