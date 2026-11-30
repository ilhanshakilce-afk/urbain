# URBAIN — DNS, Email & Anti-Phishing Shield Records (Cloudflare & Registrar)

Configure these authoritative DNS records on `urbain.com.bd` (and `urbain-bd.com`) to prevent brand impersonation, phishing emails, downgrade attacks, and unauthorized SSL issuance:

## 1. Email Authentication Lock (SPF, DKIM, DMARC)

| Record Type | Host / Name | Exact Value | Purpose |
| :--- | :--- | :--- | :--- |
| **TXT (SPF)** | `@` | `v=spf1 include:_spf.resend.com include:_spf.google.com -all` | Authorizes ONLY Resend + Google Workspace to send email as your domain (`-all` hard fail). |
| **TXT / CNAME (DKIM)** | `resend._domainkey` | *(Copy 2048-bit RSA DKIM key from Resend Dashboard)* | Cryptographically signs every OTP & receipt email. |
| **TXT (DMARC)** | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s; pct=100; rua=mailto:dmarc@urbain.com.bd; ruf=mailto:dmarc@urbain.com.bd;` | Tells Gmail/Outlook/Yahoo to **reject** any spoofed email pretending to be `@urbain.com.bd`. |

## 2. SMTP Transport Encryption Lock (MTA-STS & TLS-RPT)

| Record Type | Host / Name | Exact Value | Purpose |
| :--- | :--- | :--- | :--- |
| **TXT** | `_mta-sts` | `v=STSv1; id=20261130T01;` | Advertises strict TLS enforcement matching `https://mta-sts.urbain.com.bd/.well-known/mta-sts.txt`. |
| **TXT** | `_smtp._tls` | `v=TLSRPTv1; rua=mailto:tlsrpt@urbain.com.bd;` | Reports any SMTP TLS negotiation failure attempting interception. |

## 3. SSL/TLS & Certificate Authority Lock (CAA + DNSSEC + Registrar)

| Record Type | Host / Name | Exact Value | Purpose |
| :--- | :--- | :--- | :--- |
| **CAA** | `@` | `0 issue "letsencrypt.org"` | Allows Let's Encrypt issuance only. |
| **CAA** | `@` | `0 issue "pki.goog"` | Allows Google Trust Services (Cloudflare Universal SSL). |
| **CAA** | `@` | `0 issuewild ";"` | Blocks unauthorized wildcard certificates. |
| **DNSSEC** | Registrar + Cloudflare | Enable **DNSSEC** + copy `DS` record | Prevents DNS cache poisoning & BGP hijacking. |
| **Registrar Lock** | Domain Registrar | Enable **Transfer Lock** + **Hardware Passkey MFA** | Prevents unauthorized domain hijacking (no SMS 2FA). |

## 4. Cloudflare Edge WAF & SSL Rules
- **SSL/TLS Encryption Mode:** Set strictly to **Full (Strict)** (never *Flexible*).
- **Always Use HTTPS & Automatic HTTPS Rewrites:** Enabled + **TLS 1.2+ Minimum** (`1.3` preferred).
- **Zero-Trust Lookalike Defense:** Monitor/register typo variants (`urbain-shop.com`, `urbainbd.com`, `urbain-leather.com`).
- **Verify Live Domain:** Run `python3 urbain_security_audit.py --domain urbain.com.bd` to audit live HTTP & DNS posture.

## 5. BTCL (`.com.bd`) Portal + Isolated Singapore Hosting Setup
1. **BTCL Nameserver Delegation:** Log in at `https://bdia.btcl.com.bd` and point your BTCL `.com.bd` nameservers strictly to your Cloudflare zone's `*.ns.cloudflare.com` pair so Cloudflare enforces DDoS WAF, Turnstile, SPF/DKIM/DMARC (`p=reject`), and Strict SSL.
2. **Strict Project Isolation:** Host `URBAIN` completely separate from `RAW_CORPORATION` and `VERB AND CO` — its own origin container (e.g. **Railway Singapore** / **Render Singapore** / **Fly.io `sin`** for `urbain_server.py`), its own **Supabase PostgreSQL (Singapore)** database (`DATABASE_URL` with `sslmode=require`), its own **Upstash Redis (Singapore)** instance, and its own `SSLCOMMERZ_STORE_ID` + `URBAIN_OTP_PEPPER` / `URBAIN_SESSION_SECRET`.
3. **What NEVER to Deploy:** Exclude `.env`, `.private_data/`, `*.db`, `.venv/`, `__pycache__/`, `.pytest_cache/`, `_archive/`, and raw dump folders (enforced by `.gitignore`).
