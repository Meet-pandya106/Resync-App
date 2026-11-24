# Re-Sync Product Showcase Video Plan (115 Seconds)

## 1. Planning Rubric

1. **Product Name:** Re-Sync (Interactive Real-Time Desktop Systems Simulation Platform)
2. **One-Line Thesis:** A high-performance desktop systems simulator providing multi-file distributed cluster simulation, ephemeral local sandboxing, and real-time 100-pt rubric grading across 5 programming languages with zero cloud latency.
3. **Target Audience:** Systems engineers, backend developers, computer science students, and distributed algorithms researchers.
4. **Tone & Style:** Polished / Cinematic Systems Engineering. Deep cybernetic aesthetics, precision HUD telemetry, neon cyan (`#00f0ff`) and emerald (`#10b981`) accents.
5. **Key Constraint Enforcement:** 
   - Strict omission of RK University.
   - Developer Credits at outro: **Pandya Meet**, **Radadiya Kushal**, **Manan Thaker**.
   - Precision neural voiceover across all scenes using Kokoro (`am_michael`).
6. **Duration:** 115.0s (3,450 frames @ 30fps).

---

## 2. Scene Breakdown & Timings

### Scene 1: The Systems Dilemma (0.0s – 15.5s)
- **Visuals:** Dark cybernetic HUD. Floating code snippet of single-function `solution()` failing under distributed load. Warning flags and latency meters highlight the limitations of traditional judges.
- **VO Track:** `assets/vo/vo-scene1.wav` (14.8s)
- **VO Script:** *"Distributed systems cannot be tested in isolation. For years, computer science education evaluated code in black boxes: single functions, abstract algorithms, zero real-world infrastructure."*
- **Key Visual Elements:** `#scene1`, glitch effect, warning banner, comparison cards.

### Scene 2: The Platform Reveal (15.5s – 31.0s)
- **Visuals:** Zoom into the desktop cockpit. Electron architecture banner, dynamic port scanner (`PORT: 3000`), local daemon activation, and challenge selector.
- **VO Track:** `assets/vo/vo-scene2.wav` (14.9s)
- **VO Script:** *"Introducing Re-Sync. A high-performance desktop simulation platform built for modern engineers to design, debug, and benchmark distributed systems directly on their workstations with zero cloud latency."*
- **Key Visual Elements:** `#scene2`, desktop cockpit frame, port binding badge, high-tech HUD cards.

### Scene 3: Polyglot Multi-Node DAG Simulation (31.0s – 49.0s)
- **Visuals:** Interactive Directed Acyclic Graph (DAG) network topology visualizer. Nodes (Broker, Worker, Storage) pulse with live packet streams. 5 language badges light up: Python 3.10+, Node.js, OpenJDK 17+, GCC C17, G++ C++17.
- **VO Track:** `assets/vo/vo-scene3.wav` (17.7s)
- **VO Script:** *"Simulate multi-file distributed clusters across five programming languages: Python, JavaScript, Java, C, and C++. Inspect live network topologies, coordinate broker nodes, and resolve real-time concurrency bottlenecks."*
- **Key Visual Elements:** `#scene3`, SVG DAG node graph, animated packet flows, language matrix grid.

### Scene 4: Ephemeral Sandbox & Hard Safety Limits (49.0s – 64.0s)
- **Visuals:** Ephemeral workspace lifecycle animation (`run-timestamp-rand`). Environment scrubbing visualization (parent secrets purged), path traversal shielding (`..` blocked), and 5000ms process-tree kill timer.
- **VO Track:** `assets/vo/vo-scene4.wav` (14.2s)
- **VO Script:** *"Every execution runs in an isolated, ephemeral sandbox. Parent environment secrets are stripped, path traversal is blocked, and runaway processes are terminated with a strict five-second hard limit."*
- **Key Visual Elements:** `#scene4`, sandbox security ring, 5000ms countdown gauge, 64KB buffer cap badge.

### Scene 5: The Calibrated 100-Point Rubric (64.0s – 80.0s)
- **Visuals:** Quantitative 5-dimensional rubric calculation in real-time:
  - Functional Correctness (60/60)
  - Security & Boundary Integrity (15/15)
  - Robustness & Fault Tolerance (10/10)
  - Execution Efficiency & Timing (10/10)
  - Maintainability & Code Quality (5/5)
  - Total: `RUBRIC SCORE: 100/100 // FULLY SYNCHRONIZED`
- **VO Track:** `assets/vo/vo-scene5.wav` (15.3s)
- **VO Script:** *"Grading is rigorous and multi-dimensional. Submissions are evaluated against a calibrated one-hundred-point rubric: Functional correctness, Security boundaries, Fault tolerance, Execution efficiency, and Code quality."*
- **Key Visual Elements:** `#scene5`, animated score progress bars, 100/100 score badge, status pill.

### Scene 6: Architect AI Mentor & Enterprise Security (80.0s – 97.5s)
- **Visuals:** Socratic AI chat sidebar showing anti-leak pre-provider interception (Level 1–4 progressive hints, zero code solution leak). Administrative portal with Authenticator Assurance Level 2 (AAL2 TOTP) verification and ring-buffer telemetry.
- **VO Track:** `assets/vo/vo-scene6.wav` (16.9s)
- **VO Script:** *"Need debugging guidance? The Architect AI acts as a dedicated Socratic mentor. It guides your reasoning while deterministically blocking direct solutions. All protected by Authenticator Assurance Level 2 multi-factor authorization."*
- **Key Visual Elements:** `#scene6`, AI chat bubbles with Socratic diagnostic questions, AAL2 security badge, telemetry charts.

### Scene 7: Climax, Outro & Developer Credits (97.5s – 115.0s)
- **Visuals:** Master test verification badge (`28 TEST SUITES // 545 TESTS PASSING (100%)`). Glowing Re-Sync central emblem. Developer credits emerge in clean glassmorphism cards:
  - **Pandya Meet**
  - **Radadiya Kushal**
  - **Manan Thaker**
  - Final CTA: `INITIALIZE YOUR RUN // github.com/Meet-pandya106/Resync-App`
- **VO Track:** `assets/vo/vo-scene7.wav` (16.6s)
- **VO Script:** *"Backed by twenty-eight automated test suites and five-hundred forty-five passing assertions. Stop memorizing syntax. Start engineering systems. Re-Sync. Engineered and developed by Pandya Meet, Radadiya Kushal, and Manan Thaker."*
- **Key Visual Elements:** `#scene7`, test verification matrix, developer cards, glowing logo, GitHub link.

---

## 3. Audio & Music Design
- **Background Music:** `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (117.36s duration, perfectly spans 115.0s with a 2-second outro fade).
- **Music Ducking:** Set to `data-volume="0.14"` during narration, rising to `0.35` during scene transitions and final outro.
- **Sound Effects (SFX):**
  - Scene switches: `switch_001.ogg`, `switch_002.ogg`
  - Tech glitches / alerts: `glitch_002.ogg`
  - Rubric / test pass: `impactBell_heavy_000.ogg`
