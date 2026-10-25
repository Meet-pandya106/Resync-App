# Re-Sync Build, Packaging & Release Verification Guide

This guide details the desktop compilation, packaging pipeline, ASAR archive cleanliness checks, and release verification runbook for Re-Sync.

---

## 1. Build Prerequisites & Tooling

To compile and package Re-Sync into production desktop distribution artifacts, ensure the following tools are installed:
- **Node.js:** Node.js `v20.x` or later (tested on `v24.x`).
- **npm:** npm `v10.x` or later.
- **electron-builder:** `^26.15.3` (installed as a project devDependency).
- **@electron/asar:** Installed for ASAR inspection and verification scripts.
- **Operating System Build Tools:**
  - Windows: Visual Studio C++ Build Tools or Windows SDK (for native desktop modules).
  - macOS: Xcode Command Line Tools.
  - Linux: `build-essential`, `libx11-dev`, `libxkbfile-dev`.

---

## 2. Packaging Configuration (`package.json`)

The packaging pipeline is configured in `package.json` under the `"build"` block:

```json
{
  "build": {
    "appId": "com.resync.app",
    "productName": "Re-Sync",
    "directories": {
      "output": "release"
    },
    "files": [
      "main.js",
      "preload.js",
      "src/**/*",
      "package.json",
      "!src/server.js",
      "!src/admin/**/*",
      "!src/evaluator/**/*",
      "!src/runner/**/*",
      "!src/services/**/*",
      "!scripts/**/*",
      "!supabase/**/*",
      "!**/.env*",
      "!**/*.map",
      "!**/*.test.js",
      "!*.md"
    ],
    "win": {
      "target": [
        {
          "target": "nsis",
          "arch": ["x64"]
        }
      ]
    }
  }
}
```

### Key Exclusion Directives:
- `!src/server.js`, `!src/admin/**/*`, `!src/evaluator/**/*`, `!src/runner/**/*`, `!src/services/**/*`: Prevents server backend code from leaking into the desktop client ASAR archive.
- `!**/.env*`: Strictly excludes environment and secret files from distribution.
- `!**/*.test.js`, `!scripts/**/*`, `!supabase/**/*`: Excludes internal test suites, developer scripts, and database migration SQL.

---

## 3. Step-by-Step Packaging Pipeline

### Step 1: Pre-Build Test Verification
Before initiating a build, verify that the master test suite passes 100%:
```powershell
npm test
```

### Step 2: Clean Previous Artifacts
Remove any previous release directories to ensure a clean build:
```powershell
if (Test-Path release) { Remove-Item -Recurse -Force release }
```

### Step 3: Execute Electron Builder
Compile and package the desktop binary:
```powershell
npm run dist
```
This produces an unpacked Windows distribution in `release/win-unpacked/` containing the primary executable (`Re-Sync.exe`) and the packaged archive (`resources/app.asar`).

### Step 4: Execute ASAR Cleanliness Audit
Run the automated release verification script:
```powershell
npm run verify:release
```
or directly:
```powershell
node scripts/verify-release-artifact.js
```

---

## 4. Release Verification Assertions (`scripts/verify-release-artifact.js`)

The audit script inspects `release/win-unpacked/resources/app.asar` and executes 10 concrete checks:

```mermaid
flowchart TD
    Archive["app.asar Archive (10.10 MB)"]
    Check1["Check 1: Archive Exists & Fresh"]
    Check2["Check 2: Required Client Files Present\n(main.js, preload.js, index.html, scenario.html)"]
    Check3["Check 3: Server Code Excluded\n(Zero server.js, admin/, evaluator/, runner/)"]
    Check4["Check 4: Secret Files Excluded\n(Zero .env, .env.example, .env.local)"]
    Check5["Check 5: Script Token Scanner\n(Zero live API keys in client entry points)"]

    Archive --> Check1
    Check1 --> Check2
    Check2 --> Check3
    Check3 --> Check4
    Check4 --> Check5
```

---

## 5. Pre-Release Limitations & Commercial Blockers

Before Re-Sync can be transitioned from an academic capstone evaluation to commercial distribution:
1. **Containerized Sandboxing:** Replace host OS child-process execution with isolated container runners (Docker/gVisor).
2. **Electron Runtime Upgrade:** Upgrade from Electron v31.7.7 to an active stable line (Electron v45.x).
3. **Source Code Patches:** Formally commit source code patches for `SEC-001` (admin role metadata fallback) and `SEC-002` (null-owner order authorization).
4. **Live Cloud RLS Verification:** Perform dynamic security testing on live remote Supabase PostgreSQL instances.
