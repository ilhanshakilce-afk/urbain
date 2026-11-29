# URBAIN Enterprise Security & Dashboard Engineering Rules

All work in `URBAIN/` MUST comply with the global `b2c-enterprise-blueprint` plugin and [CODEBASE_INTEGRITY_AND_SECURITY_RULES.md](./CODEBASE_INTEGRITY_AND_SECURITY_RULES.md):

1. **Managed Persistence & Isolation:** Use PostgreSQL + Row-Level Security (`urbain_db.py`, `schema_postgres.sql`) in production and Upstash/TLS Redis (`urbain_redis.py`) for rate limits, OTP state, and session caching.
2. **Strict Server Authority:** Reject unexpected/privileged keys in `urbain_validation.py`. Prices, shipping fees, coupon discounts, and atomic stock decrements are computed strictly server-side inside transactions.
3. **Nonce CSP:** Never add `onclick=`, `onchange=`, `oninput=`, `onerror=`, `innerHTML`, or `'unsafe-inline'` in `script-src`. Use `urbain_csp_events.js` event delegation (`data-u-*`) or DOM `createElement`/`textContent` inside nonced scripts.
4. **Customer (`account.html`) & Admin (`admin.html`) Dashboards:** Maintain all blueprint modules (Order Timeline, Printable Invoice, Multi-Address Book, Active Session Revocation, Support Tickets, Fraud Triage, Atomic Inventory, Coupons, Staff RBAC + TOTP 2FA, Immutable Audit Logs, Safe CSV Export).
5. **Secrets & Git:** Never commit `.env`, `*.db`, `.private_data/`, `urbain_server.py`, or `admin.html` to public branches.
6. **Mandatory Gate:** Re-run `.venv/bin/pytest -v tests/test_security_pillars.py tests/test_e2e_browser.py` before finishing any change.
