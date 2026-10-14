/*
 * Re-Sync — Razorpay API Configuration
 * Enter your actual Razorpay Key ID (starting with rzp_test_ or rzp_live_)
 * Get your Key ID from: https://dashboard.razorpay.com/app/keys
 */
var RAZORPAY_CONFIG = {
  // Replace with your real or test Razorpay Key ID e.g., "rzp_test_1DP5mmOlF5G5ag"
  keyId: localStorage.getItem("resync_razorpay_key") || "YOUR_RAZORPAY_KEY_ID",
  amount: 900, // Amount in currency subunits ($9.00 = 900 cents)
  currency: "USD",
  name: "Re-Sync",
  description: "Specialist Clearance Plan Subscription",
  themeColor: "#0284c7"
};
