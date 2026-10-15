# Security Policy // Re-Sync Project

## Supported Versions

| Version | Supported | Description |
| :--- | :---: | :--- |
| `1.0.x` | ✅ | Active development & academic release |
| `< 1.0.0`| ❌ | Legacy prototyping releases (Unsupported) |

---

## Defensive Engineering Overview

Re-Sync is engineered to meet rigorous application security standards:
- **No Client-Side Secrets**: All payment credentials, HMAC verification keys, and Supabase service role keys reside exclusively on the server microservice.
- **Constant-Time Verification**: Payment signature verification executes with `crypto.timingSafeEqual` and buffer length guards to mitigate timing side-channel attacks.
- **Strict Context Isolation**: The Electron desktop renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- **Content Security Policy**: Strict CSP meta tags enforce origin validation across all local views.

---

## Reporting a Vulnerability

If you discover an exploitable security vulnerability or authorization bypass within this project:
1. **Do not disclose the issue publicly** in GitHub issues, forums, or pull requests.
2. Please submit a detailed advisory report containing reproduction steps, affected endpoints, and impact assessment.
3. The maintainers will acknowledge receipt within 48 to 72 hours and provide remediation timelines.
