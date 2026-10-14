const express = require("express");
const crypto = require("crypto");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname)));

// ----------------------------------------------------
// RAZORPAY ENDPOINTS
// ----------------------------------------------------

app.post("/api/create-order", async (req, res) => {
  try {
    const { amount = 900, currency = "USD" } = req.body;
    if (amount < 100) {
      return res.status(400).json({ error: "Amount must be at least 100 subunits (1.00)" });
    }

    const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_Tg7MG8Ex6aAiEK";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "ejfQ0OO96oN9TzyB5sLhjCrg";

    const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Authorization": authHeader,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: Math.round(amount),
        currency: currency,
        receipt: "rcpt_" + Date.now()
      })
    });

    const data = await rzpRes.json();
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({ error: data.error?.description || "Razorpay API error" });
    }

    res.json({
      order_id: data.id,
      amount: data.amount,
      currency: data.currency,
      key_id: keyId
    });
  } catch (err) {
    console.error("Error creating Razorpay order:", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

app.post("/api/verify-payment", (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing required verification fields" });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET || "ejfQ0OO96oN9TzyB5sLhjCrg";
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");

    const isMatch = crypto.timingSafeEqual(
      Buffer.from(generatedSignature, "utf-8"),
      Buffer.from(razorpay_signature, "utf-8")
    );

    if (isMatch) {
      res.json({ success: true, message: "Payment verified successfully", payment_id: razorpay_payment_id });
    } else {
      res.status(400).json({ error: "Signature mismatch. Payment verification failed." });
    }
  } catch (err) {
    console.error("Error verifying payment signature:", err);
    res.status(500).json({ error: err.message || "Verification server error" });
  }
});

// Fallback route handler
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Re-Sync Backend Server running on http://localhost:${PORT}`);
});

module.exports = app;
