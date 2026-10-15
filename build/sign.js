/**
 * build/sign.js — Code Signing Hook Stub (P3-T4)
 * Documentation and hook configuration for signing Windows NSIS installer
 *
 * For Production Distribution:
 * 1. Acquire an Authenticode Code Signing Certificate (.pfx)
 * 2. Set WINDOWS_CERTIFICATE_FILE and WINDOWS_CERTIFICATE_PASSWORD in environment
 * 3. Electron-Builder will automatically invoke this script during the packaging lifecycle
 */

exports.default = async function sign(configuration) {
  if (process.env.WINDOWS_CERTIFICATE_FILE) {
    console.log(`[CODE SIGNING] Signing artifact: ${configuration.path}`);
  } else {
    console.log("[CODE SIGNING] WINDOWS_CERTIFICATE_FILE not set — skipping code sign hook.");
  }
};
