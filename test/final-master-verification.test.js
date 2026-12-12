const fs = require("fs");
const path = require("path");
const vm = require("vm");

describe("FINAL MASTER DIRECTIVE VERIFICATION SUITE", () => {
  const rootDir = path.join(__dirname, "..");
  const srcDir = path.join(rootDir, "src");

  // =========================================================================
  // 10.1: ACCESS TERMINAL RECONSTRUCTION & PRICING REMOVAL
  // =========================================================================
  describe("10.1: Access Terminal Reconstruction", () => {
    let indexHtml;

    beforeAll(() => {
      indexHtml = fs.readFileSync(path.join(srcDir, "index.html"), "utf8");
    });

    test("Access terminal has no duplicate pricing or dollar amounts ($0/mo, $14/mo)", () => {
      expect(indexHtml).not.toContain("$0");
      expect(indexHtml).not.toContain("$14");
      expect(indexHtml).not.toContain("Choose your clearance");
    });

    test("Reconstructed layout integrates responsive network topology visual asset", () => {
      expect(indexHtml).toContain("assets/images/preview-network-map.svg");
      expect(indexHtml).toContain("hero-hud-frame");
      expect(indexHtml).toContain("hero-grid");
    });

    test("Access terminal contains functional Upgrade navigation linking to upgrade.html", () => {
      expect(indexHtml).toContain('href="upgrade.html"');
      expect(indexHtml).toContain("btn-upgrade-hero");
    });

    test("Access terminal includes Structured Operator Clearances overview", () => {
      expect(indexHtml).toContain("Structured Operator Clearances");
      expect(indexHtml).toContain("Free Operator");
      expect(indexHtml).toContain("Verified Specialist");
      expect(indexHtml).toContain("Architect Master");
      expect(indexHtml).toContain("VIEW COMPLETE TIER MATRIX &amp; UPGRADE");
      expect(indexHtml).toContain('data-lucide="star"');
    });
  });

  // =========================================================================
  // 10.2: TIER PRESENTATION & FINANCIAL FIDELITY
  // =========================================================================
  describe("10.2: Tier Presentation & Price Removal for Weekly and Monthly", () => {
    let upgradeHtml;
    let pricingMatrix;

    beforeAll(() => {
      upgradeHtml = fs.readFileSync(path.join(srcDir, "upgrade.html"), "utf8");
      pricingMatrix = require(path.join(srcDir, "config", "pricing-matrix.js"));
    });

    test("Clean Rupee pricing display is preserved without paisa subunit leakage", () => {
      // Clean rupee display strings are present
      expect(upgradeHtml).toContain("₹999");
      expect(upgradeHtml).toContain("₹1,999");
      expect(upgradeHtml).toContain("₹999/mo");
      expect(upgradeHtml).toContain("₹1,999/mo");
      // Zero raw paise or decimal paise in visible pricing tags
      expect(upgradeHtml).not.toContain("99900 paise");
      expect(upgradeHtml).not.toContain("199900 paise");
    });

    test("Authoritative backend billing amounts and currencies remain intact", () => {
      const specMonthly = pricingMatrix.resolvePlan("specialist", "monthly");
      expect(specMonthly).not.toBeNull();
      expect(specMonthly.amount).toBe(99900);
      expect(specMonthly.currency).toBe("INR");

      const archMonthly = pricingMatrix.resolvePlan("architect", "monthly");
      expect(archMonthly).not.toBeNull();
      expect(archMonthly.amount).toBe(199900);
      expect(archMonthly.currency).toBe("INR");

      const specWeekly = pricingMatrix.resolvePlan("specialist", "weekly");
      expect(specWeekly).not.toBeNull();
      expect(specWeekly.amount).toBe(29900);

      const archWeekly = pricingMatrix.resolvePlan("architect", "weekly");
      expect(archWeekly).not.toBeNull();
      expect(archWeekly.amount).toBe(59900);
    });

    test("Checkout page retains full transparency before payment confirmation", () => {
      const paymentHtml = fs.readFileSync(path.join(srcDir, "payment.html"), "utf8");
      expect(paymentHtml).toContain('id="orderTotalPrice"');
      expect(paymentHtml).toContain("₹999");
      expect(paymentHtml).toContain("TEST MODE ACTIVE");
      expect(paymentHtml).toContain("LAUNCH RAZORPAY CHECKOUT");
    });
  });

  // =========================================================================
  // 10.3: UPGRADE AND PAYMENT USER JOURNEY
  // =========================================================================
  describe("10.3: Upgrade Navigation Journey Consistency", () => {
    test("Navigation headers across all pages link Upgrade ★ to upgrade.html", () => {
      const pages = [
        "index.html",
        "about.html",
        "community.html",
        "docs.html",
        "leaderboard.html",
        "menu.html",
        "profile.html",
      ];

      pages.forEach((page) => {
        const content = fs.readFileSync(path.join(srcDir, page), "utf8");
        expect(content).toMatch(/href="upgrade\.html"[^>]*>[\s\S]*?Upgrade/i);
      });
    });

    test("Scenario workspace redirects required upgrades to upgrade.html", () => {
      const scenarioJs = fs.readFileSync(path.join(srcDir, "js", "scenario.js"), "utf8");
      expect(scenarioJs).toContain('window.location.replace("upgrade.html?reason=upgrade_required")');
      expect(scenarioJs).not.toContain('window.location.replace("payment.html?reason=upgrade_required")');
    });

    test("Upgrade page links tier buttons to payment gateway with appropriate plan parameters", () => {
      const upgradeHtml = fs.readFileSync(path.join(srcDir, "upgrade.html"), "utf8");
      expect(upgradeHtml).toContain("payment.html?plan=specialist_monthly");
      expect(upgradeHtml).toContain("payment.html?plan=architect_monthly");
    });
  });

  // =========================================================================
  // 10.4: SCENARIO SELECT COMPLETENESS & STABILITY
  // =========================================================================
  describe("10.4: Scenario Select & Catalog Briefing", () => {
    let menuHtml;

    beforeAll(() => {
      menuHtml = fs.readFileSync(path.join(srcDir, "menu.html"), "utf8");
    });

    test("Scenario Select defines unlocked and reqTier inside renderInfo without ReferenceError", () => {
      expect(menuHtml).toContain("const unlocked = isScenarioUnlocked(s);");
      expect(menuHtml).toContain("const reqTier = getRequiredClearance(s);");
    });

    test("menu.html JavaScript parses with valid syntax and no duplicate declarations", () => {
      const scriptMatches = menuHtml.match(/<script[\s\S]*?>([\s\S]*?)<\/script>/gi) || [];
      const inlineScripts = scriptMatches
        .map((tag) => tag.replace(/<script[\s\S]*?>/i, "").replace(/<\/script>/i, "").trim())
        .filter((code) => code.length > 0);

      expect(inlineScripts.length).toBeGreaterThan(0);
      inlineScripts.forEach((code) => {
        expect(() => new vm.Script(code)).not.toThrow();
      });
    });

    test("Scenario Select displays multi-node architecture and learning objectives", () => {
      expect(menuHtml).toContain("Multi-Node Architecture &amp; Dependencies");
      expect(menuHtml).toContain("Learning Objectives");
      expect(menuHtml).toContain("Skills &amp; Concepts Practiced");
      expect(menuHtml).toContain("Public Acceptance Vectors");
    });

    test("Scenario Select links locked challenges to upgrade.html", () => {
      expect(menuHtml).toContain('href="upgrade.html"');
      expect(menuHtml).toContain("UPGRADE TO ${reqTier} CLEARANCE TO ACCESS");
    });
  });

  // =========================================================================
  // 10.5: INFORMATIONAL AND LEGAL DOCUMENTATION INTEGRITY
  // =========================================================================
  describe("10.5: Informational and Legal Documentation", () => {
    test("About Us contains comprehensive product specification across all 8 core sections", () => {
      const aboutHtml = fs.readFileSync(path.join(srcDir, "about.html"), "utf8");
      expect(aboutHtml).toContain("01</span> Introduction");
      expect(aboutHtml).toContain("02</span> Mission &amp; Learning Philosophy");
      expect(aboutHtml).toContain("03</span> How Re-Sync Works");
      expect(aboutHtml).toContain("04</span> Implemented Platform Capabilities");
      expect(aboutHtml).toContain("05</span> Challenge Progression &amp; Levels");
      expect(aboutHtml).toContain("06</span> Subscription &amp; Clearance Options");
      expect(aboutHtml).toContain("07</span> Security &amp; Responsible Use");
      expect(aboutHtml).toContain("08</span> Supporting Resources &amp; Legal");
      // Must not force redirect unauthenticated visitors
      expect(aboutHtml).not.toContain("location.href = 'login.html?redirect=' + encodeURIComponent('about.html')");
    });

    test("Documentation page contains complete operational topics", () => {
      const docsHtml = fs.readFileSync(path.join(srcDir, "docs.html"), "utf8");
      expect(docsHtml).toContain("01. Quickstart Protocol");
      expect(docsHtml).toContain("02. CodeSpace Topology");
      expect(docsHtml).toContain("03. Supported Language Runtimes");
      expect(docsHtml).toContain("04. 100-Point Deterministic Evaluation Rubric");
      expect(docsHtml).toContain("05. Architect AI Advisor");
      expect(docsHtml).toContain("06. Clearance Tiers");
      expect(docsHtml).toContain("07. Keyboard Shortcuts");
    });

    test("Privacy policy accurately details Supabase, Razorpay test mode, and ephemeral AI inference", () => {
      const privacyHtml = fs.readFileSync(path.join(srcDir, "privacy.html"), "utf8");
      expect(privacyHtml).toContain("Supabase");
      expect(privacyHtml).toContain("Razorpay (operating in Test Mode)");
      expect(privacyHtml).toContain("Architect AI Advisor &amp; Socratic Prompt Processing");
      expect(privacyHtml).toContain("Zero Training Retention");
    });

    test("Terms of Service accurately details 3 clearance tiers and Test Mode notice", () => {
      const termsHtml = fs.readFileSync(path.join(srcDir, "terms.html"), "utf8");
      expect(termsHtml).toContain("Standard Operator (Free Tier)");
      expect(termsHtml).toContain("Specialist Clearance");
      expect(termsHtml).toContain("Architect Master Clearance");
      expect(termsHtml).toContain("Razorpay Test Mode credentials");
      expect(termsHtml).toContain("Cryptographic Signature Verification");
    });

    test("Refund policy details cancellation, Test Mode, and support procedures", () => {
      const refundHtml = fs.readFileSync(path.join(srcDir, "refund.html"), "utf8");
      expect(refundHtml).toContain("Subscription Cancellation Procedures");
      expect(refundHtml).toContain("Refund Eligibility Guidelines");
      expect(refundHtml).toContain("Test Mode Notice");
    });
  });
});
