import glob
import http.client
import json
import os
import re
import sqlite3
import sys
import threading
import urllib.parse

import pytest

URBAIN_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if URBAIN_DIR not in sys.path:
    sys.path.insert(0, URBAIN_DIR)

import urbain_db  # noqa: E402
import urbain_redis  # noqa: E402
import urbain_server  # noqa: E402
import urbain_validation  # noqa: E402


@pytest.fixture()
def live_server(tmp_path, monkeypatch):
    db_file = str(tmp_path / "test_urbain.db")
    monkeypatch.setenv("URBAIN_DB_PATH", db_file)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.setenv("URBAIN_OTP_COOLDOWN_SEC", "45")

    db, redis_store = urbain_server.create_app_runtime(URBAIN_DIR, env="development")
    urbain_server.configure_runtime(db, redis_store)

    server = urbain_server.UrbainThreadingServer(("127.0.0.1", 0), urbain_server.UrbainProductionHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield port, db, redis_store, db_file
    finally:
        server.shutdown()
        server.server_close()
        db.close()


def _http_req(port: int, method: str, path: str, body=None, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    hdrs = dict(headers or {})
    hdrs.setdefault("Host", f"127.0.0.1:{port}")
    raw = None
    if body is not None:
        raw = json.dumps(body).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    conn.request(method, path, body=raw, headers=hdrs)
    resp = conn.getresponse()
    data = resp.read()
    resp_headers = {k.lower(): v for k, v in resp.getheaders()}
    conn.close()
    return resp.status, resp_headers, data


# =============================================================================
# 1. MANAGED POSTGRESQL & FAIL-CLOSED SECURITY TESTS
# =============================================================================
def test_postgres_production_fail_closed(monkeypatch, tmp_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("URBAIN_ALLOW_SQLITE_IN_PROD", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        urbain_db.UrbainDB(str(tmp_path), env="production")

    monkeypatch.setenv("DATABASE_URL", "mysql://user:pass@host/db")
    with pytest.raises(RuntimeError, match="PostgreSQL"):
        urbain_db.UrbainDB(str(tmp_path), env="production")


def test_postgres_url_enforces_sslmode_and_rls_sql():
    norm = urbain_db._normalize_pg_url("postgresql://u:p@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres", "production")
    assert "sslmode=require" in norm

    schema_sql = open(os.path.join(URBAIN_DIR, "schema_postgres.sql"), "r", encoding="utf-8").read()
    assert "ENABLE ROW LEVEL SECURITY" in schema_sql
    assert "FORCE ROW LEVEL SECURITY" in schema_sql
    assert "CREATE POLICY orders_isolation_policy ON orders" in schema_sql
    assert "CREATE TABLE IF NOT EXISTS audit_logs" in schema_sql


def test_pbkdf2_admin_passcode_hashing():
    h = urbain_db.hash_passcode_pbkdf2("StrongAdmin#2026")
    assert h.startswith("pbkdf2_sha256$600000$")
    assert urbain_db.verify_passcode_hash("StrongAdmin#2026", h) is True
    assert urbain_db.verify_passcode_hash("wrong", h) is False


def test_postgres_pool_rls_context_invocation(monkeypatch, tmp_path):
    executed = []

    class FakeCursor:
        def __init__(self):
            self._last_sql = ""

        def execute(self, sql, params=()):
            self._last_sql = sql
            executed.append((sql.strip(), params))

        def fetchone(self):
            if "otp_challenges" in self._last_sql:
                return None
            return {"email": "alice@example.com", "full_name": "Alice", "phone10": "1712345678", "district": "Dhaka", "area": "Banani", "address": "Road 12"}

        def fetchall(self):
            return []

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class FakeConn:
        def transaction(self):
            return self

        def cursor(self):
            return FakeCursor()

        def execute(self, sql, params=()):
            executed.append((sql[:40].strip(), params))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class FakePool:
        def __init__(self, conninfo, **kwargs):
            self.conninfo = conninfo

        def connection(self):
            return FakeConn()

        def close(self):
            pass

    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres")
    monkeypatch.setattr(urbain_db, "ConnectionPool", FakePool)
    db = urbain_db.UrbainDB(str(tmp_path), env="production")
    assert db.engine == "postgresql-pool"
    assert "sslmode=require" in db._pg_pool.conninfo
    user = db.get_user("alice@example.com")
    assert user["email"] == "alice@example.com"
    assert any("set_config('app.current_user_email'" in sql and params[0] == "alice@example.com" for sql, params in executed)

    # Verify Postgres OTP challenge locking uses FOR UPDATE and URBAIN_SKIP_SCHEMA_INIT skips DDL
    executed.clear()
    db.verify_and_consume_otp("login", "alice@example.com", "deadbeef")
    assert any("FOR UPDATE" in sql for sql, _ in executed)

    monkeypatch.setenv("URBAIN_SKIP_SCHEMA_INIT", "1")
    before = len(executed)
    db.init_schema()
    assert len(executed) == before


# =============================================================================
# 2. MANAGED REDIS & UPSTASH REST TESTS
# =============================================================================
def test_redis_production_fail_closed(monkeypatch):
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.delenv("URBAIN_ALLOW_MEMORY_REDIS_IN_PROD", raising=False)
    with pytest.raises(RuntimeError, match="UPSTASH_REDIS_REST_URL"):
        urbain_redis.UrbainRedisStore(env="production")


def test_upstash_rest_mode_pipeline_and_rate_limit(monkeypatch):
    calls = []

    class FakeUpstash:
        def __init__(self, url, tok):
            self.url = url
            self.tok = tok

        def command(self, *args):
            calls.append(args)
            if args[0] == "PING":
                return "PONG"
            if args[0] == "EVAL":
                # Simulate 1st call under limit, 2nd over limit
                count = sum(1 for c in calls if c[0] == "EVAL")
                return [count, 9500]
            return "OK"

        def pipeline(self, cmds):
            calls.append(("PIPELINE", cmds))
            return [json.dumps({"code_hash": "abc", "attempts": 0, "expires_at": 9999999999.0}), 1]

    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "secret-token")
    monkeypatch.setattr(urbain_redis, "_UpstashRestClient", FakeUpstash)

    store = urbain_redis.UrbainRedisStore(env="production")
    assert store.mode == "upstash-rest"
    assert store.ping() is True

    ok1, rem1, _ = store.check_rate_limit("1.2.3.4", "send_otp_ip", 1, 10)
    ok2, rem2, retry2 = store.check_rate_limit("1.2.3.4", "send_otp_ip", 1, 10)
    assert ok1 is True and rem1 == 0
    assert ok2 is False and retry2 == 10

    consumed = store.consume_otp("login", "client@example.com")
    assert consumed["code_hash"] == "abc"


# =============================================================================
# 3. STRICT SERVER-SIDE VALIDATION & ANTI-TAMPERING TESTS
# =============================================================================
def test_validation_rejects_mass_assignment_disposable_email_and_bad_phone():
    with pytest.raises(urbain_validation.ValidationError, match="Forbidden field"):
        urbain_validation.validate_send_otp({"email": "user@example.com", "isAdmin": True}, "127.0.0.1")

    with pytest.raises(urbain_validation.ValidationError, match="Disposable"):
        urbain_validation.validate_send_otp({"email": "spammer@mailinator.com"}, "127.0.0.1")

    assert urbain_validation.normalize_bd_phone10("+8801712345678", required=True) == "1712345678"
    with pytest.raises(urbain_validation.ValidationError):
        urbain_validation.normalize_bd_phone10("12345", required=True)

    # Bad payment / cart & WhatsApp payment normalization
    out_cod = urbain_validation.validate_create_order(
        body={"items": [{"handle": "backpack", "qty": 1}], "phone": "01712345678", "city": "Dhaka", "deliveryAddress": "Banani", "paymentMethod": "Cash on Delivery (Dhaka / Nationwide)"},
        resolve_product_fn=urbain_server.resolve_catalog_product,
        is_pos=False, session_email="u@example.com", client_ip="127.0.0.1",
    )
    assert out_cod["payment_method"] == "Cash on Delivery (COD)" and out_cod["shipping_fee"] == 100

    out_pickup = urbain_validation.validate_create_order(
        body={"items": [{"handle": "backpack", "qty": 1}], "phone": "01712345678", "paymentMethod": "Banani Flagship Studio Pickup"},
        resolve_product_fn=urbain_server.resolve_catalog_product,
        is_pos=False, session_email="u@example.com", client_ip="127.0.0.1",
    )
    assert out_pickup["channel"] == "store" and out_pickup["shipping_fee"] == 0

    out_wa = urbain_validation.validate_create_order(
        body={"items": [{"handle": "backpack", "qty": 1}], "paymentMethod": "WhatsApp Direct Order"},
        resolve_product_fn=urbain_server.resolve_catalog_product,
        is_pos=False, session_email="u@example.com", client_ip="127.0.0.1",
    )
    assert out_wa["payment_method"] == "WhatsApp Direct Order" and out_wa["subtotal_num"] == urbain_server.AUTHORITATIVE_CATALOG["backpack"]["price_num"]


    # Non-existent route + Atlantis check preserved below
    with pytest.raises(urbain_validation.ValidationError):
        urbain_validation.validate_bd_district("Atlantis", required=True)


def test_full_auth_otp_lockout_single_use_and_server_priced_order(live_server):
    port, db, _, db_file = live_server

    # Health check reports configured backends
    status, _, raw = _http_req(port, "GET", "/api/health")
    assert status == 200
    health = json.loads(raw)
    assert health["ok"] is True
    assert health["dbHealthy"] is True
    assert health["redisHealthy"] is True
    assert health["cspMode"] == "nonce-strict"

    # Send OTP succeeds on loopback dev (returns previewCode)
    status, _, raw = _http_req(
        port, "POST", "/api/auth/send-otp",
        body={"email": "client@example.com"},
        headers={"Host": f"localhost:{port}"},
    )
    assert status == 200
    otp_resp = json.loads(raw)
    code = otp_resp["previewCode"]
    assert len(code) == 4

    # Resend immediately hits Redis 45s cooldown -> 429 + Retry-After
    status, hdrs, _ = _http_req(
        port, "POST", "/api/auth/send-otp",
        body={"email": "client@example.com"},
        headers={"Host": f"localhost:{port}"},
    )
    assert status == 429
    assert int(hdrs["retry-after"]) >= 1

    # Wrong OTP code fails; verify single-use + hashed session storage
    wrong_code = "0000" if code != "0000" else "9999"
    status, _, _ = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "client@example.com", "code": wrong_code})
    assert status == 400

    # Valid OTP logs user in with HttpOnly cookie & hashed token in DB (NOT raw token!)
    status, hdrs, raw = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "client@example.com", "code": code})
    assert status == 200
    assert "httponly" in hdrs["set-cookie"].lower()
    assert "samesite=strict" in hdrs["set-cookie"].lower()
    token = json.loads(raw)["token"]

    conn = sqlite3.connect(db_file)
    stored_hashes = [r[0] for r in conn.execute("SELECT token_hash FROM sessions").fetchall()]
    conn.close()
    assert token not in stored_hashes
    assert len(stored_hashes) == 1

    # Replay same OTP must fail (single-use atomic consume)
    status, _, _ = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "client@example.com", "code": code})
    assert status == 400

    # Unauthenticated order rejected (401)
    status, _, _ = _http_req(
        port, "POST", "/api/orders",
        body={"items": [{"handle": "backpack", "qty": 1}], "phone": "01712345678", "city": "Dhaka", "deliveryAddress": "Banani"},
    )
    assert status == 401

    # Mass assignment rejected (400)
    status, _, _ = _http_req(
        port, "POST", "/api/orders",
        headers={"Authorization": f"Bearer {token}"},
        body={"items": [{"handle": "backpack", "qty": 1}], "phone": "01712345678", "city": "Dhaka", "deliveryAddress": "Banani", "role": "admin"},
    )
    assert status == 400

    # Boolean qty tampering rejected (400)
    status, _, _ = _http_req(
        port, "POST", "/api/orders",
        headers={"Authorization": f"Bearer {token}"},
        body={"items": [{"handle": "backpack", "qty": True}], "phone": "01712345678", "city": "Dhaka", "deliveryAddress": "Banani"},
    )
    assert status == 400

    # Tampered client prices (totalNum: 1, subtotalNum: 1, shippingFee: 0) are IGNORED -> authoritative price enforced!
    expected_unit = urbain_server.AUTHORITATIVE_CATALOG["backpack"]["price_num"]
    status, _, raw = _http_req(
        port, "POST", "/api/orders",
        headers={"Authorization": f"Bearer {token}"},
        body={
            "items": [{"handle": "backpack", "qty": 2, "priceNum": 1}],
            "subtotalNum": 2,
            "shippingFee": 0,
            "totalNum": 2,
            "email": "victim@example.com",  # must be ignored in favor of authenticated session email
            "phone": "01712345678",
            "city": "Dhaka",
            "deliveryAddress": "House 142, Road 12, Banani",
        },
    )
    assert status == 201
    order = json.loads(raw)["order"]
    assert order["subtotalNum"] == expected_unit * 2
    assert order["shippingFee"] == 100
    assert order["totalNum"] == expected_unit * 2 + 100
    assert order["email"] == "client@example.com"

    # Public tracking endpoint masks PII
    status, _, raw = _http_req(port, "GET", f"/api/orders/track?order_no={urllib.parse.quote(order['orderNo'])}")
    assert status == 200
    tracked = json.loads(raw)["order"]
    assert "email" not in tracked
    assert "phone10" not in tracked
    assert "deliveryAddress" not in tracked


def test_otp_five_wrong_attempts_lockout(live_server):
    port, _, _, _ = live_server
    status, _, raw = _http_req(
        port, "POST", "/api/auth/send-otp",
        body={"email": "lockout@example.com"},
        headers={"Host": f"localhost:{port}"},
    )
    assert status == 200
    real_code = json.loads(raw)["previewCode"]
    wrong = "1111" if real_code != "1111" else "2222"

    for _ in range(5):
        s, _, _ = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "lockout@example.com", "code": wrong})
        assert s == 400

    # Even entering the real code now fails because challenge was purged after 5 attempts
    s, _, raw = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "lockout@example.com", "code": real_code})
    assert s == 400
    assert json.loads(raw).get("expired") is True


def test_admin_login_lockout_audit_and_dotfile_block(live_server):
    port, _, _, db_file = live_server

    # Sensitive files & tests directory blocked with 403
    for forbidden_path in ("/.env", "/urbain_server.py", "/schema_postgres.sql", "/tests/test_security_pillars.py"):
        s, _, _ = _http_req(port, "GET", forbidden_path)
        assert s == 403, f"Expected 403 for {forbidden_path}, got {s}"

    # 5 failed admin logins lock out the 6th with 429
    for _ in range(5):
        s, _, _ = _http_req(port, "POST", "/api/admin/login", body={"passcode": "wrongpass"})
        assert s == 401
    s, _, _ = _http_req(port, "POST", "/api/admin/login", body={"passcode": "urbain2026"})
    assert s == 429

    conn = sqlite3.connect(db_file)
    fail_logs = conn.execute("SELECT COUNT(*) FROM audit_logs WHERE action = 'admin_login_fail'").fetchone()[0]
    conn.close()
    assert fail_logs == 5


def test_customer_isolation_profile_delete_and_admin_workflow(live_server):
    port, _, _, _ = live_server

    def login_customer(email: str) -> str:
        s, _, raw = _http_req(port, "POST", "/api/auth/send-otp", body={"email": email}, headers={"Host": f"localhost:{port}"})
        assert s == 200
        code = json.loads(raw)["previewCode"]
        s, _, raw = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": email, "code": code})
        assert s == 200
        return json.loads(raw)["token"]

    tok_a = login_customer("alice@example.com")
    tok_b = login_customer("bob@example.com")

    # Alice places an order
    s, _, raw = _http_req(
        port, "POST", "/api/orders",
        headers={"Authorization": f"Bearer {tok_a}"},
        body={"items": [{"handle": "belle", "qty": 1}], "phone": "01712345678", "city": "Chattogram", "deliveryAddress": "GEC Circle"},
    )
    assert s == 201
    alice_order = json.loads(raw)["order"]
    assert alice_order["shippingFee"] == 130  # Outside Dhaka computed server-side

    # Bob MUST NOT see Alice's order (zero IDOR)
    s, _, raw = _http_req(port, "GET", "/api/account/orders?years=3", headers={"Authorization": f"Bearer {tok_b}"})
    assert s == 200
    assert json.loads(raw)["orders"] == []

    # Alice updates her profile with valid BD district & phone
    s, _, raw = _http_req(
        port, "PUT", "/api/account/profile",
        headers={"Authorization": f"Bearer {tok_a}"},
        body={"fullName": "Alice Rahman", "phone": "01812345678", "district": "Dhaka", "area": "Banani", "address": "Road 12"},
    )
    assert s == 200
    assert json.loads(raw)["user"]["phone10"] == "1812345678"

    # Admin login -> list orders -> patch stage -> logout -> revoked session rejected
    s, _, raw = _http_req(port, "POST", "/api/admin/login", body={"passcode": "urbain2026"})
    assert s == 200
    adm_tok = json.loads(raw)["token"]

    s, _, raw = _http_req(port, "GET", "/api/admin/orders", headers={"Authorization": f"Bearer {adm_tok}"})
    assert s == 200
    assert json.loads(raw)["stats"]["totalOrders"] >= 1

    s, _, raw = _http_req(
        port, "PATCH", "/api/admin/orders",
        headers={"Authorization": f"Bearer {adm_tok}"},
        body={"orderNo": alice_order["orderNo"], "dispatchStage": 3, "courierNote": "Steadfast SF-9981"},
    )
    assert s == 200
    assert json.loads(raw)["order"]["dispatchStage"] == 3
    assert json.loads(raw)["order"]["dispatched"] is True

    s, _, _ = _http_req(port, "POST", "/api/admin/logout", headers={"Authorization": f"Bearer {adm_tok}"}, body={})
    assert s == 200
    s, _, _ = _http_req(port, "GET", "/api/admin/orders", headers={"Authorization": f"Bearer {adm_tok}"})
    assert s == 401

    # Alice deletes her account and session is immediately revoked
    s, _, _ = _http_req(port, "DELETE", "/api/account/me", headers={"Authorization": f"Bearer {tok_a}"}, body={})
    assert s == 200
    s, _, _ = _http_req(port, "GET", "/api/account/orders", headers={"Authorization": f"Bearer {tok_a}"})
    assert s == 401


# =============================================================================
# 4. NONCE CSP TESTS ACROSS ALL HTML PAGES
# =============================================================================
def test_nonce_csp_across_all_html_pages(live_server):
    port, _, _, _ = live_server
    html_files = sorted(os.path.basename(p) for p in glob.glob(os.path.join(URBAIN_DIR, "*.html")))
    seen_nonces = set()

    for fname in html_files:
        if fname in urbain_server.BLOCKED_HTML_FILENAMES:
            continue
        status, hdrs, raw = _http_req(port, "GET", f"/{fname}")
        assert status == 200, f"{fname} returned {status}"
        csp = hdrs.get("content-security-policy", "")
        assert "script-src 'self' 'nonce-" in csp, f"{fname} missing nonce script-src: {csp}"

        # Extract script-src directive and confirm NO 'unsafe-inline' or 'unsafe-eval'
        m_script = re.search(r"script-src\s+([^;]+)", csp)
        assert m_script is not None
        script_dir = m_script.group(1)
        assert "'unsafe-inline'" not in script_dir, f"{fname} still allows unsafe-inline in script-src!"
        assert "'unsafe-eval'" not in script_dir

        m_nonce = re.search(r"'nonce-([^']+)'", script_dir)
        assert m_nonce is not None
        nonce = m_nonce.group(1)
        assert len(nonce) >= 16
        assert nonce not in seen_nonces, "CSP nonce was reused across requests!"
        seen_nonces.add(nonce)

        html = raw.decode("utf-8")
        # Static CSP meta tag stripped so it never conflicts with header nonce CSP
        assert 'http-equiv="Content-Security-Policy"' not in html

        # Every <script> tag in served HTML carries the exact per-request nonce
        script_tags = re.findall(r"<script\b[^>]*>", html, flags=re.I)
        for tag in script_tags:
            assert f'nonce="{nonce}"' in tag, f"{fname} script tag missing matching nonce: {tag}"

        # Zero inline HTML attribute handlers remain
        html_only = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.I | re.S)
        inline_handlers = re.findall(r'\s(on[a-z]+)\s*=\s*("[^"]*"|\x27[^\x27]*\x27)', html_only, flags=re.I)
        assert inline_handlers == [], f"{fname} still has inline event attributes: {inline_handlers}"

        # Sensitive pages deny framing and HTML is never cached across nonces
        assert "no-store" in hdrs.get("cache-control", "")
        if fname in urbain_server.SENSITIVE_DENY_FRAME_PAGES:
            assert hdrs.get("x-frame-options") == "DENY"
            assert "frame-ancestors 'none'" in csp
        else:
            assert "frame-ancestors 'self'" in csp


def test_csrf_proxy_origins_empty_logout_and_palette_previews_csp(live_server, monkeypatch):
    port, _, redis_store, _ = live_server

    # Cross-origin and Origin: null must be blocked with 403
    for bad_origin in ("https://attacker.example", "null"):
        s, _, _ = _http_req(
            port, "POST", "/api/auth/send-otp",
            body={"email": "csrf@example.com"},
            headers={"Host": f"localhost:{port}", "Origin": bad_origin},
        )
        assert s == 403

    # Reverse-proxy X-Forwarded-Host match accepted when URBAIN_TRUST_PROXY=1
    monkeypatch.setenv("URBAIN_TRUST_PROXY", "1")
    s, _, raw = _http_req(
        port, "POST", "/api/auth/send-otp",
        body={"email": "proxyok@example.com"},
        headers={
            "Host": "127.0.0.1:8000",
            "X-Forwarded-Host": "urbain.com.bd",
            "Origin": "https://urbain.com.bd",
        },
    )
    # _is_loopback_dev checks Host header ("127.0.0.1" -> loopback dev), so returns 200 without SMTP
    assert s == 200
    code = json.loads(raw)["previewCode"]

    s, _, raw = _http_req(port, "POST", "/api/auth/verify-otp", body={"email": "proxyok@example.com", "code": code})
    assert s == 200
    tok = json.loads(raw)["token"]

    # Empty-body POST /api/auth/logout succeeds and revokes session
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    conn.request(
        "POST", "/api/auth/logout", body=b"",
        headers={"Host": f"127.0.0.1:{port}", "Content-Type": "application/json", "Content-Length": "0", "Authorization": f"Bearer {tok}"},
    )
    resp = conn.getresponse()
    resp.read()
    conn.close()
    assert resp.status == 200

    s, _, raw = _http_req(port, "GET", "/api/account/me", headers={"Authorization": f"Bearer {tok}"})
    assert s == 200 and json.loads(raw)["loggedIn"] is False

    # Palette previews also receive per-request nonce CSP and static CSP meta stripped
    s, hdrs, raw = _http_req(port, "GET", "/palette_previews/01_heritage_forest.html")
    assert s == 200
    assert "script-src 'self' 'nonce-" in hdrs.get("content-security-policy", "")
    assert 'http-equiv="Content-Security-Policy"' not in raw.decode("utf-8")

    # /api/health returns 503 if Redis ping fails
    monkeypatch.setattr(redis_store, "ping", lambda: False)
    s, _, raw = _http_req(port, "GET", "/api/health")
    assert s == 503 and json.loads(raw)["ok"] is False
