/**
 * Re-Sync — Transactional Email Service & Outbox Dispatcher
 * Provides idempotent, event-driven transactional messaging for payment receipts,
 * subscription activations, and failure alerts with an in-memory sink for testing.
 * 
 * Invariants:
 * 1. Secrets are strictly server-side; never exposed to renderer or logs.
 * 2. Idempotency prevents duplicate emails when webhooks or callbacks replay.
 * 3. Payment or entitlement confirmation is NEVER rolled back due to email dispatch failures.
 * 4. User inputs are HTML-escaped before interpolation to prevent template injection.
 */

const crypto = require("crypto");
const tls = require("tls");

function escapeHtml(str) {
  if (typeof str !== "string") return String(str ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function encodeMimeHeader(str) {
  const s = String(str ?? "");
  return /[^\x20-\x7E]/.test(s)
    ? `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`
    : s;
}

function toBase64MimeBody(str) {
  const b64 = Buffer.from(String(str ?? ""), "utf8").toString("base64");
  return b64.match(/.{1,76}/g)?.join("\r\n") || "";
}

/**
 * Pure Node.js TLS SMTP Sender (Zero external npm dependencies)
 * Supports Gmail App Password (smtp.gmail.com:465) and any standard TLS SMTP server.
 */
function sendNativeSmtp({ host, port = 465, user, pass, from, to, subject, html, text, timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    let resolved = false;
    const socket = tls.connect(Number(port), host, { minVersion: "TLSv1.2", servername: host }, () => {});

    socket.setTimeout(timeoutMs);
    socket.setEncoding("utf8");

    let step = 0;
    let buffer = "";

    const cleanFromMatch = from.match(/<([^>]+)>/);
    const cleanFrom = cleanFromMatch ? cleanFromMatch[1] : from;
    const cleanToMatch = to.match(/<([^>]+)>/);
    const cleanTo = cleanToMatch ? cleanToMatch[1] : to;

    const boundary = "==_ReSync_MIME_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex");
    const rawMessage = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${encodeMimeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${Date.now()}.${crypto.randomBytes(4).toString("hex")}@${host}>`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      toBase64MimeBody(text),
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      toBase64MimeBody(html),
      ``,
      `--${boundary}--`,
      `.`,
      ``,
    ].join("\r\n");

    socket.on("data", (data) => {
      buffer += data;
      if (!buffer.endsWith("\r\n")) return;
      const lines = buffer.split("\r\n").filter(Boolean);
      const lastLine = lines[lines.length - 1] || "";
      const code = parseInt(lastLine.substring(0, 3), 10);

      // Multi-line continuation: 250-...
      if (lastLine.charAt(3) === "-") return;

      if (code >= 400) {
        if (!resolved) {
          resolved = true;
          socket.destroy();
          return reject(new Error(`SMTP Error [${code}]: ${lastLine}`));
        }
      }

      switch (step) {
        case 0: // Greeting 220
          if (code === 220) {
            step++;
            buffer = "";
            socket.write(`EHLO ${host}\r\n`);
          }
          break;
        case 1: // 250 response to EHLO
          if (code === 250) {
            step++;
            buffer = "";
            socket.write("AUTH LOGIN\r\n");
          }
          break;
        case 2: // 334 Username challenge
          if (code === 334) {
            step++;
            buffer = "";
            socket.write(Buffer.from(user).toString("base64") + "\r\n");
          }
          break;
        case 3: // 334 Password challenge
          if (code === 334) {
            step++;
            buffer = "";
            // Strip any spaces from Google 16-character app passwords (e.g. "abcd efgh ijkl mnop")
            const cleanPass = pass.replace(/\s+/g, "");
            socket.write(Buffer.from(cleanPass).toString("base64") + "\r\n");
          }
          break;
        case 4: // 235 Authentication successful
          if (code === 235) {
            step++;
            buffer = "";
            socket.write(`MAIL FROM:<${cleanFrom}>\r\n`);
          }
          break;
        case 5: // 250 response to MAIL FROM
          if (code === 250) {
            step++;
            buffer = "";
            socket.write(`RCPT TO:<${cleanTo}>\r\n`);
          }
          break;
        case 6: // 250 response to RCPT TO
          if (code === 250) {
            step++;
            buffer = "";
            socket.write("DATA\r\n");
          }
          break;
        case 7: // 354 Start mail input
          if (code === 354) {
            step++;
            buffer = "";
            socket.write(rawMessage);
          }
          break;
        case 8: // 250 Message accepted
          if (code === 250) {
            step++;
            buffer = "";
            socket.write("QUIT\r\n");
            if (!resolved) {
              resolved = true;
              socket.end();
              resolve({
                success: true,
                provider: "smtp",
                messageId: `smtp_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
                reply: lastLine,
              });
            }
          }
          break;
      }
    });

    socket.on("timeout", () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        reject(new Error("SMTP connection timed out."));
      }
    });

    socket.on("error", (err) => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        reject(err);
      }
    });
  });
}

// Ensure .env is loaded if email-service is required outside server.js in non-test runtime
if (!process.env.EMAIL_PROVIDER && process.env.NODE_ENV !== "test") {
  try {
    const path = require("path");
    require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
  } catch (_) {}
}

class TransactionalEmailService {
  constructor(options = {}) {
    this.options = { ...options };
    this.sink = [];
  }

  get provider() {
    return this.options.provider || process.env.EMAIL_PROVIDER || "sink";
  }

  set provider(val) {
    this.options.provider = val;
  }

  get fromAddress() {
    return this.options.fromAddress || process.env.EMAIL_FROM || "Re-Sync Notifications <no-reply@resync.app>";
  }

  set fromAddress(val) {
    this.options.fromAddress = val;
  }

  /**
   * Clears the in-memory sink (useful in test before/after hooks)
   */
  clearSink() {
    this.sink = [];
  }

  /**
   * Retrieves all emails sent to the in-memory sink
   */
  getSentEmails() {
    return [...this.sink];
  }

  /**
   * Retrieves the most recent email sent to the in-memory sink
   */
  getLastEmail() {
    return this.sink.length > 0 ? this.sink[this.sink.length - 1] : null;
  }

  /**
   * Renders the HTML & Plain-text templates for supported email types
   */
  renderTemplate(emailType, data) {
    const brandName = "Re-Sync";
    const safeName = escapeHtml(data.recipientName || "Operator");
    const safePlan = escapeHtml(data.planName || "Specialist Plan");
    const safeOrderId = escapeHtml(data.orderId || "N/A");
    const safePaymentId = escapeHtml(data.paymentId || "N/A");
    const safeAmount = escapeHtml(data.formattedAmount || "₹999.00 INR");
    const safeDate = escapeHtml(data.date || new Date().toUTCString());
    const safeExpires = escapeHtml(data.expiresAt ? new Date(data.expiresAt).toUTCString() : "30 days from purchase");

    if (emailType === "purchase_receipt") {
      const subject = `[Re-Sync] Payment Confirmation & Receipt — ${data.planName || "Clearance Upgrade"}`;
      const text = `
Re-Sync // Payment Receipt & Order Confirmation

Hello ${data.recipientName || "Operator"},

Thank you for your purchase. Your payment has been verified and your subscription clearance is active.

--------------------------------------------------
Order Details:
--------------------------------------------------
Plan:            ${data.planName || "Specialist Plan"}
Amount Paid:     ${data.formattedAmount || "₹999.00 INR"}
Order ID:        ${data.orderId || "N/A"}
Payment Ref:     ${data.paymentId || "N/A"}
Payment Date:    ${data.date || new Date().toUTCString()}
Status:          Verified & Active
Validity:        ${data.expiresAt ? new Date(data.expiresAt).toUTCString() : "30 days"}

This document serves as your verified payment confirmation. Real-money charges were NOT processed if performed in test mode.
For billing or access support, contact support@resync.app.

— The Re-Sync Engineering Team
`.trim();

      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>[Re-Sync] Payment Confirmation &amp; Receipt</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0a0a; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; line-height: 1.6;">
  <!-- Preheader text for inbox preview -->
  <div style="display: none; font-size: 1px; color: #0a0a0a; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden; mso-hide: all;">
    Your payment of ${safeAmount} for ${safePlan} has been verified. Subscription clearance is active.
  </div>

  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0a0a0a; width: 100%;">
    <tr>
      <td align="center" style="padding: 36px 16px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #121212; border: 1px solid #27272a; border-radius: 6px; overflow: hidden; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.7);">
          
          <!-- BRAND HEADER -->
          <tr>
            <td style="background-color: #18181b; padding: 24px 28px; border-bottom: 2px solid #f4d900;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td>
                    <div style="font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace; font-size: 19px; font-weight: 700; color: #f4d900; letter-spacing: 2px;">
                      [ RE-SYNC ]
                    </div>
                    <div style="font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace; font-size: 11px; color: #a1a1aa; letter-spacing: 1px; margin-top: 4px; text-transform: uppercase;">
                      Billing Gateway // Clearance Transaction Receipt
                    </div>
                  </td>
                  <td align="right">
                    <span style="display: inline-block; padding: 5px 12px; background-color: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.4); color: #4ade80; font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; border-radius: 3px;">
                      VERIFIED &bull; ACTIVE
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MAIN CONTENT BODY -->
          <tr>
            <td style="padding: 32px 28px;">
              <h1 style="margin: 0 0 8px 0; font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace; font-size: 21px; font-weight: 700; color: #ffffff; letter-spacing: 0.5px;">
                CLEARANCE ACTIVATED: ${safePlan}
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #d4d4d8; line-height: 1.6;">
                Greetings Operator <strong>${safeName}</strong>. Your payment authorization has been cryptographically verified and recorded in the audit ledger. Your elevated access clearance is active immediately.
              </p>

              <!-- RECEIPT LEDGER BOX -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #17171a; border: 1px solid #27272a; border-radius: 4px; margin: 24px 0;">
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #27272a; font-family: ui-monospace, 'Cascadia Code', monospace; font-size: 11px; color: #f4d900; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase;">
                    // ORDER SPECIFICATION &amp; LEDGER DETAILS
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #71717a;">Order Reference:</td>
                        <td align="right" style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 13px; color: #e4e4e7; font-weight: 600;">${safeOrderId}</td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #71717a; border-top: 1px solid #222226;">Payment Ref:</td>
                        <td align="right" style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 13px; color: #e4e4e7; font-weight: 600; border-top: 1px solid #222226;">${safePaymentId}</td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #71717a; border-top: 1px solid #222226;">Timestamp:</td>
                        <td align="right" style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #e4e4e7; border-top: 1px solid #222226;">${safeDate}</td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #71717a; border-top: 1px solid #222226;">Clearance Validity:</td>
                        <td align="right" style="padding: 8px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #e4e4e7; border-top: 1px solid #222226;">${safeExpires}</td>
                      </tr>
                      <tr>
                        <td style="padding: 14px 0 6px 0; font-family: ui-monospace, monospace; font-size: 13px; color: #f4d900; font-weight: 700; border-top: 2px solid #27272a;">Total Amount Verified:</td>
                        <td align="right" style="padding: 14px 0 6px 0; font-family: ui-monospace, monospace; font-size: 17px; color: #28f0d8; font-weight: 800; border-top: 2px solid #27272a;">${safeAmount}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- NOTICE -->
              <p style="margin: 20px 0 0 0; font-size: 12px; color: #71717a; line-height: 1.5; font-family: ui-monospace, monospace;">
                &bull; Digital receipt generated automatically by Re-Sync Transactional Dispatcher.<br>
                &bull; If this checkout was executed in simulation/test mode, no real payment was billed.<br>
                &bull; For billing inquiries, invoice downloads, or adjustments: <a href="mailto:support@resync.app" style="color: #f4d900; text-decoration: none;">support@resync.app</a>
              </p>
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="background-color: #101012; padding: 20px 28px; border-top: 1px solid #27272a; text-align: center;">
              <p style="margin: 0; font-family: ui-monospace, 'Cascadia Code', monospace; font-size: 11px; color: #52525b; line-height: 1.5;">
                Re-Sync Cyber-Defense Platform &middot; Automated Transaction Dispatcher<br>
                End-to-End Audited &bull; Zero Raw Secret Retention
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`.trim();

      return { subject, text, html };
    }

    if (emailType === "payment_failed") {
      const subject = `[Re-Sync] Payment Attempt Not Completed`;
      const text = `
Re-Sync // Payment Notification

Hello ${data.recipientName || "Operator"},

We were unable to verify your recent checkout attempt for ${data.planName || "Clearance Upgrade"}.
No funds were deducted from your account.

Order Reference: ${data.orderId || "N/A"}
Reason: ${data.reason || "Payment declined or cancelled by operator."}

You can retry your upgrade anytime at your convenience in the Re-Sync console.

— The Re-Sync Engineering Team
`.trim();

      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>[Re-Sync] Payment Attempt Not Completed</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0a0a; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; line-height: 1.6;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0a0a0a; width: 100%;">
    <tr>
      <td align="center" style="padding: 36px 16px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #121212; border: 1px solid #27272a; border-radius: 6px; overflow: hidden; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.7);">
          
          <!-- BRAND HEADER -->
          <tr>
            <td style="background-color: #18181b; padding: 24px 28px; border-bottom: 2px solid #ef4444;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td>
                    <div style="font-family: ui-monospace, 'Cascadia Code', monospace; font-size: 19px; font-weight: 700; color: #ef4444; letter-spacing: 2px;">
                      [ RE-SYNC ]
                    </div>
                    <div style="font-family: ui-monospace, monospace; font-size: 11px; color: #a1a1aa; letter-spacing: 1px; margin-top: 4px; text-transform: uppercase;">
                      Payment Authorization Incomplete
                    </div>
                  </td>
                  <td align="right">
                    <span style="display: inline-block; padding: 5px 12px; background-color: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.4); color: #f87171; font-family: ui-monospace, monospace; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; border-radius: 3px;">
                      NO FUNDS DEDUCTED
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MAIN CONTENT BODY -->
          <tr>
            <td style="padding: 32px 28px;">
              <h1 style="margin: 0 0 12px 0; font-family: ui-monospace, monospace; font-size: 19px; font-weight: 700; color: #ffffff;">
                TRANSACTION NOT COMPLETED
              </h1>
              <p style="margin: 0 0 20px 0; font-size: 14px; color: #d4d4d8; line-height: 1.6;">
                Hello Operator <strong>${safeName}</strong>. A checkout attempt for <strong>${safePlan}</strong> (Order: <code style="color: #f4d900; background: #1c1c1f; padding: 2px 6px; border-radius: 3px;">${safeOrderId}</code>) could not be completed.
              </p>
              
              <div style="background-color: #17171a; border: 1px solid rgba(239, 68, 68, 0.25); border-left: 3px solid #ef4444; border-radius: 4px; padding: 14px 18px; margin: 20px 0;">
                <div style="font-family: ui-monospace, monospace; font-size: 11px; color: #f87171; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
                  REASON FOR DECLINE:
                </div>
                <div style="font-family: ui-monospace, monospace; font-size: 13px; color: #e4e4e7; margin-top: 4px;">
                  ${escapeHtml(data.reason || "Payment declined or cancelled by operator.")}
                </div>
              </div>

              <p style="margin: 20px 0 0 0; font-size: 13px; color: #a1a1aa; line-height: 1.6;">
                No money was deducted from your account. You can return to the Re-Sync upgrade terminal anytime to select an alternate payment method or retry.
              </p>
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="background-color: #101012; padding: 20px 28px; border-top: 1px solid #27272a; text-align: center;">
              <p style="margin: 0; font-family: ui-monospace, monospace; font-size: 11px; color: #52525b;">
                Re-Sync Cyber-Defense Platform &middot; For support contact <a href="mailto:support@resync.app" style="color: #f4d900; text-decoration: none;">support@resync.app</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`.trim();

      return { subject, text, html };
    }

    // Default fallback
    return {
      subject: `[Re-Sync] Notification: ${emailType}`,
      text: `Hello Operator, you have received a Re-Sync notification for event: ${emailType}`,
      html: `<p>Re-Sync notification for event: ${escapeHtml(emailType)}</p>`,
    };
  }

  /**
   * Persists an email job into Supabase email_outbox with idempotency check
   * and immediately triggers processing.
   */
  async queueAndSend({ supabaseAdmin, userId, orderId, emailType, recipientEmail, recipientName, templateData = {} }) {
    if (!recipientEmail || !emailType) {
      console.warn("[EMAIL SERVICE] Missing recipientEmail or emailType. Skipping dispatch.");
      return { success: false, error: "Missing required email recipient or type" };
    }

    const idempotencyKey = `${orderId || userId || "generic"}:${emailType}`;
    const fullData = {
      ...templateData,
      recipientName: recipientName || templateData.recipientName || "Operator",
      orderId: orderId || templateData.orderId || "N/A",
    };

    const { subject, text, html } = this.renderTemplate(emailType, fullData);

    let outboxRecord = null;

    if (supabaseAdmin) {
      try {
        // Attempt to insert into email_outbox with idempotency_key
        const { data: inserted, error: insertError } = await supabaseAdmin
          .from("email_outbox")
          .insert({
            idempotency_key: idempotencyKey,
            user_id: userId || null,
            order_id: orderId || null,
            email_type: emailType,
            recipient_email: recipientEmail,
            subject,
            payload: { text, html, fullData },
            status: "queued",
            attempts: 0,
          })
          .select("id, status")
          .single();

        if (insertError) {
          // Check for idempotency violation (unique key collision)
          if (insertError.code === "23505" || (insertError.message && insertError.message.includes("unique"))) {
            console.log(`[EMAIL SERVICE] Replayed email trigger detected (idempotency key: ${idempotencyKey}). Skipping duplicate dispatch.`);
            return {
              success: true,
              deduplicated: true,
              message: "Email already processed and recorded.",
            };
          }
          console.warn("[EMAIL SERVICE] Outbox insert warning:", insertError.message);
        } else {
          outboxRecord = inserted;
        }
      } catch (dbErr) {
        console.warn("[EMAIL SERVICE] DB outbox handling error:", dbErr.message);
      }
    }

    // Dispatch via configured provider
    let dispatchResult;
    try {
      dispatchResult = await this.deliver({
        to: recipientEmail,
        subject,
        text,
        html,
        idempotencyKey,
        emailType,
        outboxId: outboxRecord?.id,
      });
    } catch (deliverErr) {
      console.error("[EMAIL SERVICE DISPATCH ERROR]:", deliverErr.message);
      dispatchResult = {
        success: false,
        provider: this.provider,
        error: deliverErr.message,
      };
    }

    // Update outbox record status if Supabase client is available
    if (supabaseAdmin && outboxRecord && outboxRecord.id) {
      try {
        const errorMsg = dispatchResult.error || (
          dispatchResult.sandboxForwarded
            ? `Sandbox forwarded to <${dispatchResult.forwardedTo}> (Originally <${dispatchResult.originalRecipient}>)`
            : null
        );

        await supabaseAdmin
          .from("email_outbox")
          .update({
            status: dispatchResult.success ? "sent" : "failed",
            attempts: 1,
            last_attempt_at: new Date().toISOString(),
            sent_at: dispatchResult.success ? new Date().toISOString() : null,
            error_message: errorMsg,
          })
          .eq("id", outboxRecord.id);
      } catch (upErr) {
        console.warn("[EMAIL SERVICE] Outbox update warning:", upErr.message);
      }
    }

    return {
      ...dispatchResult,
      idempotencyKey,
    };
  }

  /**
   * Helper to send purchase receipt email
   */
  async sendReceiptEmail({ supabaseAdmin, orderId, paymentId, amount, currency = "INR", planName, recipientEmail, recipientName, expiresAt }) {
    const formattedAmount = typeof amount === "number" ? `₹${(amount / 100).toLocaleString("en-IN")}.00 ${currency}` : String(amount);
    return this.queueAndSend({
      supabaseAdmin,
      orderId,
      emailType: "purchase_receipt",
      recipientEmail,
      recipientName,
      templateData: {
        planName,
        formattedAmount,
        orderId,
        paymentId,
        expiresAt,
      },
    });
  }

  /**
   * Helper to send payment failure notification
   */
  async sendPaymentFailedEmail({ supabaseAdmin, orderId, planName, recipientEmail, recipientName, reason }) {
    return this.queueAndSend({
      supabaseAdmin,
      orderId,
      emailType: "payment_failed",
      recipientEmail,
      recipientName,
      templateData: {
        planName,
        orderId,
        reason,
      },
    });
  }

  hasValidSmtpConfig() {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    return Boolean(user && pass && !user.includes("YOUR_") && !pass.includes("YOUR_") && !pass.includes("your_"));
  }

  hasValidApiConfig() {
    const apiUrl = process.env.EMAIL_API_URL;
    const apiKey = process.env.EMAIL_API_KEY;
    return Boolean(apiUrl && apiKey && !apiKey.includes("YOUR_"));
  }

  async deliverViaSmtp({ to, subject, text, html }) {
    try {
      const host = process.env.SMTP_HOST || "smtp.gmail.com";
      const port = Number(process.env.SMTP_PORT || 465);
      const user = process.env.SMTP_USER;
      const pass = process.env.SMTP_PASS;

      if (this.hasValidSmtpConfig()) {
        const res = await sendNativeSmtp({
          host,
          port,
          user,
          pass,
          from: this.fromAddress,
          to,
          subject,
          html,
          text,
        });
        console.log(`[EMAIL SMTP] Successfully dispatched '${subject}' to <${to}> via SMTP (${host})`);
        return res;
      }

      console.warn("[EMAIL SMTP] SMTP credentials not configured (SMTP_USER / SMTP_PASS).");
      return {
        success: false,
        provider: "smtp",
        error: "SMTP credentials (SMTP_USER / SMTP_PASS) are not configured.",
      };
    } catch (err) {
      console.error("[EMAIL SMTP DISPATCH ERROR]:", err.message);
      return {
        success: false,
        provider: "smtp",
        error: err.message,
      };
    }
  }

  async deliverViaApi({ to, subject, text, html }) {
    try {
      const apiUrl = process.env.EMAIL_API_URL;
      const apiKey = process.env.EMAIL_API_KEY;

      if (!this.hasValidApiConfig()) {
        console.warn("[EMAIL SERVICE] External provider configured but credentials are unset or placeholder.");
        return {
          success: false,
          provider: "api",
          error: "Email provider credentials are not configured.",
        };
      }

      const postEmail = (fromAddr, targetTo, msgSubject, msgText, msgHtml) =>
        fetch(apiUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromAddr,
            to: [targetTo],
            subject: msgSubject,
            text: msgText,
            html: msgHtml,
          }),
        });

      let activeFrom = this.fromAddress;
      let res = await postEmail(activeFrom, to, subject, text, html);
      let errText = res.ok ? "" : await res.text();

      // If EMAIL_FROM uses an unverified personal domain (e.g. gmail.com / resync.app) on Resend,
      // automatically retry using Resend's onboarding sender address.
      if (
        !res.ok &&
        apiUrl.includes("resend.com") &&
        (res.status === 403 || res.status === 422) &&
        /domain is not verified|not authorized/i.test(errText) &&
        !activeFrom.includes("onboarding@resend.dev")
      ) {
        activeFrom = "Re-Sync Notifications <onboarding@resend.dev>";
        console.warn(`[EMAIL SERVICE] Configured EMAIL_FROM domain is not verified on Resend. Retrying with <onboarding@resend.dev>.`);
        res = await postEmail(activeFrom, to, subject, text, html);
        errText = res.ok ? "" : await res.text();
      }

      if (!res.ok) {
        // Detect Resend free-tier testing limitation on onboarding@resend.dev domain
        const isResendSandboxRestriction =
          res.status === 403 &&
          (errText.includes("testing emails to your own email address") ||
            errText.includes("resend.com/domains"));

        if (isResendSandboxRestriction) {
          const match = errText.match(/\(([^)]+@[^)]+)\)/);
          const fallbackRecipient = match
            ? match[1]
            : process.env.RESYNC_DEV_TEST_EMAIL || "meet.pandya106@gmail.com";

          console.warn(
            `[EMAIL SERVICE] Resend sandbox restriction: destination <${to}> not allowed on free onboarding domain. Rerouting test dispatch to verified account owner <${fallbackRecipient}>.`
          );

          const sandboxNoticeHtml = `
<div style="background-color: #1e1b4b; border: 1px solid #6366f1; border-radius: 6px; padding: 14px 18px; margin: 0 0 20px 0; font-family: ui-monospace, monospace; font-size: 12px; color: #c7d2fe; line-height: 1.5;">
  <strong style="color: #a5b4fc; text-transform: uppercase;">[RESEND TEST SANDBOX NOTICE]</strong><br>
  Under Resend's free evaluation domain (<code>onboarding@resend.dev</code>), external delivery is restricted to the verified account owner (<code>${escapeHtml(fallbackRecipient)}</code>).<br>
  Original intended recipient: <strong style="color: #ffffff;">${escapeHtml(to)}</strong>
</div>`;

          const sandboxNoticeText = `[RESEND TEST SANDBOX NOTICE: Delivered to verified developer ${fallbackRecipient} because destination ${to} is restricted on free tier domain onboarding@resend.dev]\n\n`;

          const fallbackRes = await postEmail(
            activeFrom,
            fallbackRecipient,
            `[TEST FOR ${to}] ${subject}`,
            sandboxNoticeText + text,
            sandboxNoticeHtml + html
          );

          if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json();
            console.log(
              `[EMAIL SERVICE] Successfully delivered sandbox test email to <${fallbackRecipient}> (Resend ID: ${fallbackData.id})`
            );
            return {
              success: true,
              provider: "api",
              messageId: fallbackData.id || "resend_sandbox_delivered",
              sandboxForwarded: true,
              forwardedTo: fallbackRecipient,
              originalRecipient: to,
            };
          } else {
            const fallbackErr = await fallbackRes.text();
            throw new Error(`Email API fallback returned HTTP ${fallbackRes.status}: ${fallbackErr.slice(0, 100)}`);
          }
        }

        throw new Error(`Email API returned HTTP ${res.status}: ${errText.slice(0, 140)}`);
      }

      const resData = await res.json();
      console.log(`[EMAIL SERVICE] Successfully dispatched '${subject}' to <${to}> via API (Message ID: ${resData.id})`);
      return { success: true, provider: "api", messageId: resData.id || "api_sent" };
    } catch (err) {
      console.error("[EMAIL SERVICE DISPATCH ERROR]:", err.message);
      return {
        success: false,
        provider: "api",
        error: err.message,
      };
    }
  }

  /**
   * Internal delivery handler according to provider configuration
   */
  async deliver({ to, subject, text, html, idempotencyKey, emailType, outboxId }) {
    const timestamp = new Date().toISOString();

    // SINK MODE: In-memory capture (100% reliable for automated tests & local development)
    if (this.provider === "sink" || process.env.NODE_ENV === "test") {
      // In-memory idempotency guard for test sink
      if (idempotencyKey && this.sink.some((e) => e.idempotencyKey === idempotencyKey)) {
        return {
          success: true,
          provider: "sink",
          deduplicated: true,
          messageId: `sink_dedup_${idempotencyKey}`,
        };
      }

      const emailObj = {
        to,
        recipient: to,
        type: emailType || "notification",
        from: this.fromAddress,
        subject,
        text,
        html,
        idempotencyKey,
        outboxId,
        timestamp,
      };
      this.sink.push(emailObj);
      console.log(`[EMAIL SINK] Captured '${subject}' to <${to}> (Sink count: ${this.sink.length})`);
      return {
        success: true,
        provider: "sink",
        messageId: `sink_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      };
    }

    // SMTP DELIVERY with automatic failover to configured HTTP Email API (e.g. Resend)
    if (this.provider === "smtp") {
      const smtpRes = await this.deliverViaSmtp({ to, subject, text, html });
      if (smtpRes.success) return smtpRes;

      if (this.hasValidApiConfig()) {
        console.warn(`[EMAIL SERVICE] SMTP delivery failed (${smtpRes.error}); failing over to HTTP Email API.`);
        const apiRes = await this.deliverViaApi({ to, subject, text, html });
        if (apiRes.success) {
          return { ...apiRes, fallbackFrom: "smtp" };
        }
        return {
          success: false,
          provider: "smtp+api",
          error: `SMTP (${smtpRes.error}) & API fallback (${apiRes.error})`,
        };
      }

      return smtpRes;
    }

    // HTTP API delivery (e.g. Resend, SendGrid) with optional SMTP failover
    if (this.provider === "api") {
      const apiRes = await this.deliverViaApi({ to, subject, text, html });
      if (apiRes.success) return apiRes;

      if (this.hasValidSmtpConfig()) {
        console.warn(`[EMAIL SERVICE] HTTP API delivery failed (${apiRes.error}); failing over to SMTP.`);
        const smtpRes = await this.deliverViaSmtp({ to, subject, text, html });
        if (smtpRes.success) {
          return { ...smtpRes, fallbackFrom: "api" };
        }
      }

      return apiRes;
    }

    return {
      success: true,
      provider: "sink",
      messageId: `default_sink_${Date.now()}`,
    };
  }
}

const emailService = new TransactionalEmailService();

module.exports = {
  TransactionalEmailService,
  emailService,
  escapeHtml,
};
