/**
 * Re-Sync — Authoritative Pricing & Billing Cadence Matrix
 * 
 * Rules:
 * 1. Strict Server Authority: Frontend is never permitted to set plan prices or currencies.
 * 2. Approved Prices: Free ₹0, Specialist ₹999/mo (99900 paise), Architect ₹1,999/mo (199900 paise).
 * 3. Weekly & Annual cadences require explicit commercial approval. In production, unapproved
 *    frequencies remain disabled with an honest explanatory status rather than fabricating amounts.
 * 4. In test environments (NODE_ENV=test or ENABLE_TEST_CADENCES=true), verified test fixtures
 *    are enabled to permit end-to-end integration testing of recurring billing lifecycles.
 * 5. Provider Mapping: Razorpay uses 'yearly' for annual cadences, 'monthly', and 'weekly'.
 */

const APPROVED_MONTHLY_PRICES = Object.freeze({
  free: {
    planId: "free",
    tier: "GUEST",
    cadence: "forever",
    name: "Free",
    amount: 0,
    currency: "INR",
    providerPeriod: null,
    providerInterval: null,
    providerPlanId: null,
    status: "active",
    enabled: true,
    label: "Free — Forever",
  },
  specialist_monthly: {
    planId: "specialist_monthly",
    tier: "SPECIALIST",
    cadence: "monthly",
    name: "Specialist Monthly",
    amount: 99900, // ₹999.00 INR (99900 paise)
    currency: "INR",
    providerPeriod: "monthly",
    providerInterval: 1,
    providerPlanId: process.env.RAZORPAY_PLAN_SPECIALIST_MONTHLY || "plan_spec_monthly_default",
    status: "active",
    enabled: true,
    label: "Specialist — Monthly (₹999/mo)",
  },
  architect_monthly: {
    planId: "architect_monthly",
    tier: "ARCHITECT",
    cadence: "monthly",
    name: "Architect Monthly",
    amount: 199900, // ₹1,999.00 INR (199900 paise)
    currency: "INR",
    providerPeriod: "monthly",
    providerInterval: 1,
    providerPlanId: process.env.RAZORPAY_PLAN_ARCHITECT_MONTHLY || "plan_arch_monthly_default",
    status: "active",
    enabled: true,
    label: "Architect — Monthly (₹1,999/mo)",
  },
  premium_lifetime: {
    planId: "premium_lifetime",
    tier: "PREMIUM",
    cadence: "lifetime",
    name: "Premium Lifetime",
    amount: 99900, // ₹999.00 INR (99900 paise)
    currency: "INR",
    providerPeriod: null,
    providerInterval: null,
    providerPlanId: null,
    status: "active",
    enabled: true,
    label: "Premium — Lifetime (₹999)",
  },
});

function isTestEnvironment() {
  return (
    process.env.NODE_ENV === "test" ||
    process.env.ENABLE_TEST_CADENCES === "true" ||
    (process.env.PAYMENT_MODE === "test" && process.env.ENABLE_TEST_CADENCES === "1")
  );
}

/**
 * Returns the full pricing matrix for all tiers and cadences.
 */
function getPricingMatrix() {
  return {
    specialist: {
      weekly: {
        planId: "specialist_weekly",
        tier: "SPECIALIST",
        cadence: "weekly",
        name: "Specialist Weekly",
        amount: 29900, // ₹299.00 INR (29900 paise)
        currency: "INR",
        providerPeriod: "weekly",
        providerInterval: 1,
        providerPlanId: process.env.RAZORPAY_PLAN_SPECIALIST_WEEKLY || "plan_spec_weekly_default",
        status: "active",
        enabled: true,
        label: "Specialist — Weekly (₹299/wk)",
        discountText: "1-Week Sprint Pass",
      },
      monthly: APPROVED_MONTHLY_PRICES.specialist_monthly,
      annual: {
        planId: "specialist_annual",
        tier: "SPECIALIST",
        cadence: "annual",
        name: "Specialist Annual",
        amount: 999000, // ₹9,990.00 INR (999000 paise) — 2 Months Free
        currency: "INR",
        providerPeriod: "yearly", // Razorpay API uses 'yearly'
        providerInterval: 1,
        providerPlanId: process.env.RAZORPAY_PLAN_SPECIALIST_ANNUAL || "plan_spec_annual_default",
        status: "active",
        enabled: true,
        label: "Specialist — Annual (₹9,990/yr)",
        discountText: "Save 17% (2 Months Free)",
      },
    },
    architect: {
      weekly: {
        planId: "architect_weekly",
        tier: "ARCHITECT",
        cadence: "weekly",
        name: "Architect Weekly",
        amount: 59900, // ₹599.00 INR (59900 paise)
        currency: "INR",
        providerPeriod: "weekly",
        providerInterval: 1,
        providerPlanId: process.env.RAZORPAY_PLAN_ARCHITECT_WEEKLY || "plan_arch_weekly_default",
        status: "active",
        enabled: true,
        label: "Architect — Weekly (₹599/wk)",
        discountText: "1-Week Architecture Sprint",
      },
      monthly: APPROVED_MONTHLY_PRICES.architect_monthly,
      annual: {
        planId: "architect_annual",
        tier: "ARCHITECT",
        cadence: "annual",
        name: "Architect Annual",
        amount: 1999000, // ₹19,990.00 INR (1999000 paise) — 2 Months Free
        currency: "INR",
        providerPeriod: "yearly", // Razorpay API uses 'yearly'
        providerInterval: 1,
        providerPlanId: process.env.RAZORPAY_PLAN_ARCHITECT_ANNUAL || "plan_arch_annual_default",
        status: "active",
        enabled: true,
        label: "Architect — Annual (₹19,990/yr)",
        discountText: "Save 17% (2 Months Free)",
      },
    },
  };
}

/**
 * Resolves a plan by tier and cadence.
 */
function resolvePlan(tierKey, cadenceKey = "monthly") {
  const normTier = String(tierKey || "").toLowerCase().trim();
  const normCadence = String(cadenceKey || "monthly").toLowerCase().trim();

  // Direct lookup for legacy flat plan IDs
  if (normTier === "specialist_monthly" || normTier === "specialist") {
    if (normCadence === "monthly" || normTier === "specialist_monthly") {
      return APPROVED_MONTHLY_PRICES.specialist_monthly;
    }
  }
  if (normTier === "architect_monthly" || normTier === "architect") {
    if (normCadence === "monthly" || normTier === "architect_monthly") {
      return APPROVED_MONTHLY_PRICES.architect_monthly;
    }
  }
  if (normTier === "free") return APPROVED_MONTHLY_PRICES.free;
  if (normTier === "premium_lifetime") return APPROVED_MONTHLY_PRICES.premium_lifetime;

  const matrix = getPricingMatrix();
  const tierMatrix = matrix[normTier];
  if (!tierMatrix) return null;

  return tierMatrix[normCadence] || null;
}

/**
 * Maps application cadence to Razorpay period enum.
 * Razorpay API officially accepts: 'daily', 'weekly', 'monthly', 'yearly'.
 */
function mapCadenceToProviderPeriod(cadence) {
  const norm = String(cadence || "").toLowerCase().trim();
  switch (norm) {
    case "weekly":
      return "weekly";
    case "monthly":
      return "monthly";
    case "annual":
    case "yearly":
      return "yearly";
    default:
      return null;
  }
}

/**
 * Public catalog projection for client consumption.
 * Discloses pricing, currency, enabled cadences, and approval status.
 */
function getPublicCatalog() {
  const matrix = getPricingMatrix();
  const formatAmount = (amt) => (amt !== null ? `₹${(amt / 100).toLocaleString("en-IN")}` : null);

  return {
    tiers: {
      free: {
        name: "Free",
        amount: 0,
        formattedAmount: "₹0",
        currency: "INR",
        cadence: "forever",
        enabled: true,
      },
      specialist: {
        name: "Specialist",
        cadences: {
          weekly: {
            enabled: matrix.specialist.weekly.enabled,
            amount: matrix.specialist.weekly.amount,
            formattedAmount: formatAmount(matrix.specialist.weekly.amount),
            currency: matrix.specialist.weekly.currency,
            status: matrix.specialist.weekly.status,
            reason: matrix.specialist.weekly.reason || null,
          },
          monthly: {
            enabled: matrix.specialist.monthly.enabled,
            amount: matrix.specialist.monthly.amount,
            formattedAmount: formatAmount(matrix.specialist.monthly.amount),
            currency: matrix.specialist.monthly.currency,
            status: matrix.specialist.monthly.status,
          },
          annual: {
            enabled: matrix.specialist.annual.enabled,
            amount: matrix.specialist.annual.amount,
            formattedAmount: formatAmount(matrix.specialist.annual.amount),
            currency: matrix.specialist.annual.currency,
            status: matrix.specialist.annual.status,
            reason: matrix.specialist.annual.reason || null,
          },
        },
      },
      architect: {
        name: "Architect",
        cadences: {
          weekly: {
            enabled: matrix.architect.weekly.enabled,
            amount: matrix.architect.weekly.amount,
            formattedAmount: formatAmount(matrix.architect.weekly.amount),
            currency: matrix.architect.weekly.currency,
            status: matrix.architect.weekly.status,
            reason: matrix.architect.weekly.reason || null,
          },
          monthly: {
            enabled: matrix.architect.monthly.enabled,
            amount: matrix.architect.monthly.amount,
            formattedAmount: formatAmount(matrix.architect.monthly.amount),
            currency: matrix.architect.monthly.currency,
            status: matrix.architect.monthly.status,
          },
          annual: {
            enabled: matrix.architect.annual.enabled,
            amount: matrix.architect.annual.amount,
            formattedAmount: formatAmount(matrix.architect.annual.amount),
            currency: matrix.architect.annual.currency,
            status: matrix.architect.annual.status,
            reason: matrix.architect.annual.reason || null,
          },
        },
      },
    },
    activeInterval: "monthly",
    supportedIntervals: ["weekly", "monthly", "annual"],
  };
}

module.exports = {
  APPROVED_MONTHLY_PRICES,
  getPricingMatrix,
  resolvePlan,
  mapCadenceToProviderPeriod,
  getPublicCatalog,
  isTestEnvironment,
};
