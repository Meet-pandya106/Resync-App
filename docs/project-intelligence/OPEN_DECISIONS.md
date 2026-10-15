# RE-SYNC — ARCHITECTURAL OPEN DECISIONS REGISTER

**Document ID:** `DOC-RESYNC-DEC-009`  
**Classification:** Strategic Architecture & Owner Decision Gate  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Pending Project Owner Review & Direction  

---

## 1. Purpose of this Document

This document records the critical architectural, financial, and deployment decisions that require explicit direction from the project owner before any implementation work begins. 

These decisions will define the scope, cost profile, and deployment topology of Re-Sync.

---

## 2. Decision Register

### Decision 1: Backend Deployment Topology (Cloud Service vs. Local Microservice)
- **Context:** Currently, `src/server.js` is spawned locally by Electron on `localhost`. This avoids cloud hosting fees, but it prevents cloud webhooks from functioning and creates a severe secret exposure risk if `SUPABASE_SERVICE_ROLE_KEY` is packaged into a distributed `.exe`.
- **Options:**
  - **Option 1A (Recommended for Commercial Launch): Cloud-Hosted Backend.** Deploy `server.js` as a lightweight Node.js service on Render, Railway, or Fly.io (Free or ~\$5/month). All secrets reside in the cloud. Desktop client communicates via HTTPS.
  - **Option 1B (Recommended for Supabase Ecosystem): Supabase Edge Functions.** Migrate the order, verify, and webhook routes into Deno Edge Functions hosted directly within your existing Supabase project. Zero additional cloud services needed.
  - **Option 1C (Recommended for University Demo / Offline Evaluation): Retain Local Child Process.** Keep `server.js` running locally on `localhost`. Retain test keys in a local `.env` file on the developer's machine for presentation purposes. Acknowledge that the packaged installer cannot be distributed publicly without secret exposure.
- **Trade-Off Analysis:**
  - Option 1A/1B requires configuring a cloud host or Supabase Edge Functions, but delivers production security.
  - Option 1C requires zero hosting setup and \$0 cost, perfect for an on-laptop university presentation, but is non-viable for real distribution.
- **Direction Needed from Owner:** *Do you intend to deploy a cloud backend for public distribution, or will Re-Sync be evaluated solely on your local machine for your University capstone presentation?*

---

### Decision 2: Commercial Payments (Live Mode KYC vs. Test Mode Demonstration)
- **Context:** The application is currently integrated with Razorpay in Test Mode (`rzp_test_*`). Switching to Live Mode (`rzp_live_*`) requires an active Indian business entity, GSTIN, PAN, bank account verification, and publicly hosted legal policy pages.
- **Options:**
  - **Option 2A: Full Commercial Activation.** Complete Razorpay merchant KYC, acquire live keys, host compliance documents on a public website, and enable real INR transactions.
  - **Option 2B (Recommended for University Project): Retain Razorpay Test Mode with Mock Cards.** Use Razorpay's official sandbox credentials and test payment cards/UPI handles during your academic demo. Demonstrates the complete cryptographic HMAC verification, order creation, and 30-day entitlement flow without charging real money or requiring a registered business.
- **Trade-Off Analysis:** Option 2A requires non-trivial legal and business overhead. Option 2B delivers identical technical and educational proof of concept with zero financial cost.
- **Direction Needed from Owner:** *Should we configure live Razorpay merchant credentials, or keep the application in verified Test Mode for the academic evaluation?*

---

### Decision 3: Database Migration Governance & Version Control
- **Context:** The repository currently has zero `.sql` files. All tables (`profiles`, `entitlements`) and Row Level Security policies exist only inside the live Supabase web dashboard. If the Supabase project were reset or deleted, the schema would have to be manually recreated from memory.
- **Options:**
  - **Option 3A (Recommended): Establish Tracked Supabase Migrations.** Create `supabase/migrations/` in the repository containing declarative SQL DDL scripts and RLS policies for `profiles` and `entitlements`.
  - **Option 3B: Continue Unversioned Web Console Management.** Maintain database tables directly through the Supabase web interface.
- **Trade-Off Analysis:** Option 3A guarantees reproducible infrastructure, code review for database changes, and disaster recovery. Option 3B saves 2–3 hours of setup.
- **Direction Needed from Owner:** *Would you like us to generate version-controlled SQL migration scripts for your Supabase schema?*

---

### Decision 4: Windows Authenticode Code Signing Certificate
- **Context:** `build/sign.js` is a placeholder. Without a digital Authenticode certificate, Windows Defender SmartScreen displays a blue banner ("Windows protected your PC — Unknown Publisher") when users run `Re-Sync Setup 1.0.0.exe`.
- **Options:**
  - **Option 4A: Purchase Commercial Certificate.** Buy an OV/EV Code Signing Certificate (\$250–\$450/year from Sectigo/DigiCert) and configure `CSC_LINK` in GitHub Actions.
  - **Option 4B (Recommended for University Project): Document SmartScreen Bypass.** Add installation instructions in `README.md` explaining that for academic evaluation, users click "More info -> Run anyway".
- **Trade-Off Analysis:** Option 4A is required for commercial trust but unnecessary and expensive for an academic submission. Option 4B is standard practice for student and open-source projects.
- **Direction Needed from Owner:** *Do you have or plan to purchase a commercial Authenticode code signing certificate, or should we document the standard SmartScreen bypass for evaluators?*

---

### Decision 5: Global Leaderboard Implementation
- **Context:** `src/leaderboard.html` currently uses a client-side hardcoded mock array (`mockData`). It displays realistic cyberpunk rankings and supports sorting and filtering, but does not persist player scores from scenario completions.
- **Options:**
  - **Option 5A: Real Database Leaderboard.** Create a `public.leaderboard` table in Supabase. On scenario completion, save the operator's completion time, exploit rate, and score, and render live rankings.
  - **Option 5B (Recommended for Immediate Capstone Scope): Retain Mock Display.** Keep the current simulated leaderboard as a UI demonstration of the planned competitive feature.
- **Trade-Off Analysis:** Option 5A provides live multiplayer feeling; Option 5B avoids adding extra database surface before core evaluation.
- **Direction Needed from Owner:** *Should the leaderboard be connected to a live Supabase table, or kept as a simulated visual demonstration?*

---

### Decision 6: Code Execution Sandbox vs. Heuristic Regex Simulation
- **Context:** The scenario engine currently simulates Python and C execution via JavaScript regular expressions and syntax heuristics. It does not invoke native `python` or `gcc` compilers.
- **Options:**
  - **Option 6A (Recommended): Retain Heuristic Regex Emulation.** Preserves the instant, zero-dependency, safe execution model. Eliminates local compiler prerequisites, runs on any machine without installing Python/GCC, and poses zero RCE security risk.
  - **Option 6B: WebAssembly In-Browser Runtimes (Future Enhancement).** Embed Pyodide (Python compiled to Wasm) for real Python execution in the renderer sandbox.
- **Direction Needed from Owner:** *Is the current instant heuristic regex simulation sufficient for your capstone presentation, or do you require real language compiler integration?*
