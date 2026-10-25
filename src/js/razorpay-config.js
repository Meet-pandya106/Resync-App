/*
 * Re-Sync — Razorpay Public Configuration
 * Canonical INR Subscription Pricing Catalog (P1-T3 & SEC-VULN-003)
 * Note: Authoritative checkout parameters and public Key IDs are supplied
 * dynamically by the server via /api/client/create-order.
 */
var RAZORPAY_CONFIG = Object.freeze({
  currency: "INR",
  name: "Re-Sync Cyber-Defense Simulator",
  specialistAmount: 99900, // ₹999.00 INR (99,900 paise)
  architectAmount: 199900, // ₹1,999.00 INR (199,900 paise)
  themeColor: "#0284c7",
  themeColorArchitect: "#b388ff",
});

if (typeof module !== "undefined" && module.exports) {
  module.exports = RAZORPAY_CONFIG;
}
