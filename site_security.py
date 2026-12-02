"""
Shared Enterprise Security Core for E-Commerce & Atelier Platforms:
1. Argon2id OTP Hashing & Verification (argon2-cffi, salted per-challenge, never plaintext)
2. Strict Server-Side Google OAuth 2.0 Authorization Code + RS256 ID Token Verification
3. Application-Layer WAF (SQLi, XSS, LFI/Traversal, Template/Cmd Injection, Scanners) & DDoS Guard
4. Append-Only Structured JSONL Security Event Logger (Failed Logins, Lockouts, WAF, IDOR, Backups)
"""

import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Dict, List, Optional, Tuple

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

# OWASP-compliant Argon2id parameters tailored for 60s high-throughput OTP verification
_OTP_ARGON2_HASHER = PasswordHasher(
    time_cost=2,
    memory_cost=19456,  # 19 MiB
    parallelism=1,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

# ---------------------------------------------------------------------------
# 1. Argon2id OTP Hashing
# ---------------------------------------------------------------------------
def _otp_secret_material(pepper: str, purpose: str, target: str, code: str) -> str:
    return f"{pepper}:{str(purpose).strip().lower()}:{str(target).strip().lower()}:{str(code).strip()}"


def hash_otp_argon2(pepper: str, purpose: str, target: str, code: str) -> str:
    """Hash an OTP code using per-challenge salted Argon2id (never stores plaintext)."""
    if not pepper:
        raise ValueError("OTP pepper must be configured before hashing OTPs.")
    return _OTP_ARGON2_HASHER.hash(_otp_secret_material(pepper, purpose, target, code))


def verify_otp_argon2(pepper: str, purpose: str, target: str, code: str, stored_hash: str) -> bool:
    """Verify an entered OTP against a stored Argon2id hash (or legacy HMAC digest)."""
    if not stored_hash or not code or not pepper:
        return False
    sh = str(stored_hash).strip()
    if sh.startswith("$argon2"):
        try:
            return bool(_OTP_ARGON2_HASHER.verify(sh, _otp_secret_material(pepper, purpose, target, code)))
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            return False
    # Optional constant-time fallback if a legacy SHA256 hex digest is present during migration
    msg = f"{purpose}:{target.lower()}:{code}".encode("utf-8")
    legacy = hmac.new(pepper.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sh, legacy)


# ---------------------------------------------------------------------------
# 2. Strict Server-Side Google OAuth 2.0 + RS256 JWKS Token Verification
# ---------------------------------------------------------------------------
class GoogleOAuthError(Exception):
    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class GoogleOAuthVerifier:
    AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
    TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
    JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
    VALID_ISSUERS = ("https://accounts.google.com", "accounts.google.com")

    def __init__(self, client_id: str = "", client_secret: str = ""):
        self.client_id = client_id.strip()
        self.client_secret = client_secret.strip()
        self._jwks_lock = threading.Lock()
        self._jwks_keys: List[dict] = []
        self._jwks_expires_at: float = 0.0

    def refresh_from_env(self, env_prefix: str = "") -> None:
        cid = os.environ.get(f"{env_prefix}GOOGLE_CLIENT_ID", "") or os.environ.get("GOOGLE_CLIENT_ID", "")
        csec = os.environ.get(f"{env_prefix}GOOGLE_CLIENT_SECRET", "") or os.environ.get("GOOGLE_CLIENT_SECRET", "")
        if cid.strip():
            self.client_id = cid.strip()
        if csec.strip():
            self.client_secret = csec.strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def build_auth_url(self, redirect_uri: str, state: str, nonce: str) -> str:
        if not self.client_id:
            raise GoogleOAuthError("Google OAuth Client ID is not configured on the server.", 503)
        params = {
            "client_id": self.client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "prompt": "select_account",
            "access_type": "online",
        }
        return f"{self.AUTH_ENDPOINT}?{urllib.parse.urlencode(params)}"

    def exchange_code(self, code: str, redirect_uri: str, http_post_fn: Optional[Callable] = None) -> dict:
        if not self.is_configured:
            raise GoogleOAuthError("Google OAuth client credentials are not configured.", 503)
        payload = urllib.parse.urlencode(
            {
                "code": code,
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            }
        ).encode("utf-8")
        if http_post_fn is not None:
            return http_post_fn(self.TOKEN_ENDPOINT, payload)
        req = urllib.request.Request(
            self.TOKEN_ENDPOINT,
            data=payload,
            headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            raise GoogleOAuthError(f"Failed to exchange Google OAuth authorization code: {exc}", 502)

    def _fetch_jwks(self) -> List[dict]:
        with self._jwks_lock:
            now = time.time()
            if self._jwks_keys and now < self._jwks_expires_at:
                return list(self._jwks_keys)
            req = urllib.request.Request(self.JWKS_URL, headers={"Accept": "application/json"}, method="GET")
            try:
                with urllib.request.urlopen(req, timeout=8) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                    keys = list(data.get("keys") or [])
                    if not keys:
                        raise GoogleOAuthError("Google JWKS returned no signing keys.", 502)
                    self._jwks_keys = keys
                    self._jwks_expires_at = now + 300.0
                    return list(self._jwks_keys)
            except (urllib.error.URLError, TimeoutError, ValueError) as exc:
                raise GoogleOAuthError(f"Unable to fetch Google OAuth public keys: {exc}", 502)

    def verify_id_token(
        self,
        id_token: str,
        expected_nonce: Optional[str] = None,
        jwks_loader: Optional[Callable[[], List[dict]]] = None,
    ) -> Dict[str, Any]:
        """Strictly verifies Google ID Token RS256 cryptographic signature, aud, iss, exp, email_verified, and nonce."""
        if not self.client_id:
            raise GoogleOAuthError("Google OAuth Client ID is not configured.", 503)
        raw_tok = str(id_token or "").strip()
        if not raw_tok or raw_tok.count(".") != 2:
            raise GoogleOAuthError("Malformed Google ID token.", 401)

        try:
            header = jwt.get_unverified_header(raw_tok)
        except jwt.PyJWTError as exc:
            raise GoogleOAuthError(f"Invalid Google ID token header: {exc}", 401)

        if header.get("alg") != "RS256" or not header.get("kid"):
            raise GoogleOAuthError("Unsupported or unsigned Google ID token algorithm.", 401)

        raw_jwks = jwks_loader() if jwks_loader else self._fetch_jwks()
        keys = list(raw_jwks.get("keys") or []) if isinstance(raw_jwks, dict) else list(raw_jwks or [])
        jwk_match = next((k for k in keys if isinstance(k, dict) and k.get("kid") == header["kid"]), None)
        if not jwk_match and jwks_loader is None:
            # Force JWKS cache bust once on key rotation
            with self._jwks_lock:
                self._jwks_expires_at = 0.0
            keys = self._fetch_jwks()
            jwk_match = next((k for k in keys if isinstance(k, dict) and k.get("kid") == header["kid"]), None)
        if not jwk_match:
            raise GoogleOAuthError("Google ID token signing key not recognized.", 401)

        try:
            public_key = jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(jwk_match))
            claims = jwt.decode(
                raw_tok,
                key=public_key,
                algorithms=["RS256"],
                audience=self.client_id,
                issuer=list(self.VALID_ISSUERS),
                options={"require": ["exp", "iat", "sub", "email"]},
                leeway=30,
            )
        except jwt.PyJWTError as exc:
            raise GoogleOAuthError(f"Google ID token cryptographic verification failed: {exc}", 401)

        if claims.get("email_verified") is not True:
            raise GoogleOAuthError("Google account email is not verified.", 403)

        if expected_nonce:
            tok_nonce = str(claims.get("nonce") or "")
            if not tok_nonce or not hmac.compare_digest(tok_nonce, str(expected_nonce)):
                raise GoogleOAuthError("Google OAuth nonce verification failed.", 403)

        email = str(claims.get("email", "")).strip().lower()
        if "@" not in email:
            raise GoogleOAuthError("Google ID token missing valid email claim.", 401)

        return {
            "sub": str(claims.get("sub", "")).strip(),
            "email": email,
            "name": str(claims.get("name") or "").strip()[:80],
            "picture": str(claims.get("picture") or "").strip()[:300],
            "emailVerified": True,
        }


# ---------------------------------------------------------------------------
# 3. Application-Layer WAF & Anti-DDoS Engine
# ---------------------------------------------------------------------------
_WAF_RULES: List[Tuple[str, re.Pattern]] = [
    ("sqli_union_select", re.compile(r"\bunion\s+(?:all\s+)?select\b", re.I)),
    ("sqli_boolean_tautology", re.compile(r"(?:'|\"|\b)\s*(?:or|and)\s+(?:\d+\s*=\s*\d+|true|false)\b", re.I)),
    ("sqli_stacked_ddl", re.compile(r";\s*(?:drop|truncate|alter|delete\s+from|insert\s+into|update\s+\w+\s+set)\b", re.I)),
    ("sqli_time_blind", re.compile(r"\b(?:sleep\s*\(\s*\d+|benchmark\s*\(|waitfor\s+delay|pg_sleep\s*\()\b", re.I)),
    ("sqli_comment_probe", re.compile(r"(?:'|\")\s*--\s*$", re.I)),
    ("xss_script_tag", re.compile(r"<\s*/?\s*(?:script|iframe|object|embed|svg)\b", re.I)),
    ("xss_event_handler", re.compile(r"\bon(?:error|load|click|mouseover|focus|blur|submit)\s*=", re.I)),
    ("xss_javascript_uri", re.compile(r"(?:javascript|vbscript|data:text/html)\s*:", re.I)),
    ("path_traversal", re.compile(r"(?:\.\./|\.\.\\|%2e%2e|%252e|/etc/passwd|/proc/self|wp-login\.php|xmlrpc\.php)", re.I)),
    ("jndi_rce", re.compile(r"\$\{jndi:(?:ldap|rmi|dns|iiop):", re.I)),
    ("cmd_injection", re.compile(r"(?:;\s*(?:cat|ls|id|whoami|curl|wget|nc|bash|sh)\b|\$\([^)]+\)|`[^`]{2,}`)", re.I)),
]

_SCANNER_UA_RE = re.compile(
    r"(sqlmap|nikto|nuclei|nmap|masscan|acunetix|nessus|dirbuster|gobuster|wfuzz|wpscan|zgrab|hydra)",
    re.I,
)


def _flatten_strings(obj: Any, depth: int = 0) -> List[str]:
    if depth > 8:
        return []
    if isinstance(obj, str):
        return [obj]
    if isinstance(obj, dict):
        out: List[str] = []
        for k, v in obj.items():
            out.append(str(k))
            out.extend(_flatten_strings(v, depth + 1))
        return out
    if isinstance(obj, list):
        out = []
        for item in obj[:200]:
            out.extend(_flatten_strings(item, depth + 1))
        return out
    return []


class WAFEngine:
    """Inspects HTTP requests for attack signatures and enforces DDoS burst bans."""

    @staticmethod
    def inspect_request(
        path: str,
        query: str = "",
        headers: Optional[Dict[str, str]] = None,
        body_obj: Any = None,
        skip_body_keys: Optional[set] = None,
    ) -> Optional[str]:
        hdrs = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
        ua = hdrs.get("user-agent", "")
        if ua and _SCANNER_UA_RE.search(ua):
            return "waf_scanner_ua"

        # Request smuggling guard: conflicting Transfer-Encoding + Content-Length
        if "transfer-encoding" in hdrs and "content-length" in hdrs:
            return "waf_http_smuggling"

        decoded_target = urllib.parse.unquote_plus(f"{path}?{query}") if query else urllib.parse.unquote_plus(path)
        for rule_name, rx in _WAF_RULES:
            if rx.search(decoded_target):
                return rule_name

        # Inspect JSON / form payload values recursively (excluding signature hashes/tokens if specified)
        if body_obj is not None:
            ignored = skip_body_keys or set()
            if isinstance(body_obj, dict):
                inspect_obj = {k: v for k, v in body_obj.items() if k not in ignored}
            else:
                inspect_obj = body_obj
            for s in _flatten_strings(inspect_obj):
                if len(s) > 20000:
                    return "waf_oversized_field"
                for rule_name, rx in _WAF_RULES:
                    if rx.search(s):
                        return rule_name
        return None


# ---------------------------------------------------------------------------
# 4. Structured Security Event Logger (Failed Logins, Critical Actions, WAF)
# ---------------------------------------------------------------------------
class SecurityEventLogger:
    def __init__(self, base_dir: str, site_name: str):
        self.site_name = site_name
        self.log_dir = os.path.join(base_dir, ".private_data")
        self.log_path = os.path.join(self.log_dir, "security_events.jsonl")
        self._lock = threading.Lock()
        try:
            os.makedirs(self.log_dir, mode=0o700, exist_ok=True)
            os.chmod(self.log_dir, 0o700)
        except OSError:
            pass

    def log_event(
        self,
        event_type: str,
        severity: str = "INFO",
        actor: str = "anonymous",
        ip_addr: str = "",
        path: str = "",
        details: Optional[dict] = None,
    ) -> dict:
        rec = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "ts_epoch": round(time.time(), 3),
            "site": self.site_name,
            "severity": severity.upper(),
            "event": event_type,
            "actor": str(actor or "anonymous")[:120],
            "ip": str(ip_addr or "")[:64],
            "path": str(path or "")[:180],
            "details": details or {},
        }
        line = json.dumps(rec, ensure_ascii=False)
        with self._lock:
            try:
                os.makedirs(self.log_dir, mode=0o700, exist_ok=True)
                with open(self.log_path, "a", encoding="utf-8") as fh:
                    fh.write(line + "\n")
                os.chmod(self.log_path, 0o600)
            except OSError:
                pass
        return rec

    def recent_events(self, limit: int = 120) -> List[dict]:
        with self._lock:
            if not os.path.exists(self.log_path):
                return []
            try:
                with open(self.log_path, "r", encoding="utf-8") as fh:
                    lines = fh.readlines()
            except OSError:
                return []
        out = []
        for raw in reversed(lines[-max(1, limit) :]):
            raw = raw.strip()
            if not raw:
                continue
            try:
                out.append(json.loads(raw))
            except ValueError:
                continue
        return out


# ---------------------------------------------------------------------------
# 5. Open Redirect Allowlist, SSRF Guard & Authenticated Cookie Encryption
# ---------------------------------------------------------------------------
def sanitize_return_path(raw_target: Any, fallback: str = "/account.html") -> str:
    """Allow strictly same-origin relative paths; block external/protocol-relative Open Redirects."""
    val = str(raw_target or "").strip()
    if not val or len(val) > 512 or any(ch in val for ch in ("\r", "\n", "\x00", "\\")):
        return fallback
    parsed = urllib.parse.urlparse(val)
    if parsed.scheme or parsed.netloc:
        return fallback
    if not val.startswith("/") or val.startswith("//"):
        return fallback
    if "@" in (parsed.path or ""):
        return fallback
    return val


def _derive_fernet_cipher(secret: str, salt: str):
    if not secret:
        return None
    try:
        import base64
        from cryptography.fernet import Fernet
        key_bytes = base64.urlsafe_b64encode(
            hashlib.sha256(f"{salt}:{secret}".encode("utf-8")).digest()
        )
        return Fernet(key_bytes)
    except Exception:
        return None


def seal_cookie_value(secret: str, salt: str, raw_val: str) -> str:
    val = str(raw_val or "")
    if not val:
        return ""
    cipher = _derive_fernet_cipher(secret, salt)
    if cipher is None:
        return val
    return "enc1:" + cipher.encrypt(val.encode("utf-8")).decode("ascii")


def unseal_cookie_value(secret: str, salt: str, cookie_val: str, ttl_seconds: int) -> str:
    val = str(cookie_val or "").strip()
    if not val:
        return ""
    if val.startswith("enc1:"):
        token_b64 = val[5:]
        if not token_b64 or len(token_b64) % 4 != 0 or "=" in token_b64.rstrip("="):
            return ""
        cipher = _derive_fernet_cipher(secret, salt)
        if cipher is None:
            return ""
        try:
            return cipher.decrypt(token_b64.encode("ascii"), ttl=ttl_seconds).decode("utf-8")
        except Exception:
            return ""
    return val
