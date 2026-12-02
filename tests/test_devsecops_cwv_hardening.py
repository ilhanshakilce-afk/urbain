import http.client
import json
import os
import pathlib
import re
import sys
import threading

import pytest

URBAIN_DIR = pathlib.Path(__file__).resolve().parent.parent
if str(URBAIN_DIR) not in sys.path:
    sys.path.insert(0, str(URBAIN_DIR))

import devsecops_audit
import site_security
import urbain_security_audit


def _http_req(port: int, method: str, path: str, body=None, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    hdrs = dict(headers or {})
    hdrs.setdefault("Host", f"127.0.0.1:{port}")
    raw = None
    if body is not None:
        raw = json.dumps(body).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
        hdrs["Content-Length"] = str(len(raw))
    conn.request(method, path, body=raw, headers=hdrs)
    resp = conn.getresponse()
    data = resp.read()
    resp_hdrs = {k.lower(): v for k, v in resp.getheaders()}
    conn.close()
    return resp.status, resp_hdrs, data


@pytest.fixture()
def isolated_urbain_server(tmp_path, monkeypatch):
    urbain_server = pytest.importorskip("urbain_server")
    monkeypatch.setenv("URBAIN_DB_PATH", str(tmp_path / "hardening.db"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    db, redis_store = urbain_server.create_app_runtime(str(URBAIN_DIR), env="development")
    urbain_server.configure_runtime(db, redis_store)
    srv = urbain_server.UrbainThreadingServer(("127.0.0.1", 0), urbain_server.UrbainProductionHandler)
    port = srv.server_address[1]
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    try:
        yield port, db, redis_store
    finally:
        srv.shutdown()
        srv.server_close()
        db.close()


def test_strict_csp_zero_inline_js_and_edge_headers():
    for cfg in ("vercel.json", "_headers"):
        txt = (URBAIN_DIR / cfg).read_text(encoding="utf-8")
        for m in re.finditer(r"script-src\s+([^;\"]+)", txt, re.I):
            assert "'unsafe-inline'" not in m.group(1), f"{cfg} still allows unsafe-inline in script-src"

    audit = devsecops_audit.audit_csp_xss_and_secrets()
    assert audit["inlineScriptHtmlFiles"] == []
    assert audit["unsafeInlineScriptSrcFiles"] == []
    assert audit["secretHits"] == []


def test_open_redirect_ssrf_and_fail_closed_500(isolated_urbain_server, monkeypatch):
    port, _, _ = isolated_urbain_server

    for bad in ("https://evil.example/login", "//evil.example", "javascript:alert(1)", "/\\evil.example", "https://urbain.com.bd@evil.example"):
        assert site_security.sanitize_return_path(bad, "/account.html") == "/account.html"
    assert site_security.sanitize_return_path("/product.html?handle=backpack", "/account.html") == "/product.html?handle=backpack"

    # Client-side return_url validator in account script
    acc_js = (URBAIN_DIR / "scripts" / "account_1.js").read_text(encoding="utf-8")
    assert "parsedRet.origin === window.location.origin" in acc_js

    for bad_ssrf in ("http://evil.com", "https://169.254.169.254/latest/meta-data/", "https://127.0.0.1/api", "https://10.0.0.1/"):
        with pytest.raises(ValueError):
            urbain_security_audit.validate_outbound_https_url(bad_ssrf, resolve_dns=False)

    monkeypatch.setenv("URBAIN_GOOGLE_CLIENT_ID", "test-urbain-client.apps.googleusercontent.com")
    monkeypatch.setenv("URBAIN_GOOGLE_CLIENT_SECRET", "test-urbain-secret")
    s, hdrs, _ = _http_req(port, "GET", "/api/auth/google?next=https://evil.example")
    assert s == 302
    assert hdrs.get("location", "").startswith("https://accounts.google.com/")
    assert "urbain_g_state=enc1:" in hdrs.get("set-cookie", "")
    assert "Python" not in hdrs.get("server", "")

    urbain_server = pytest.importorskip("urbain_server")
    def _boom(*_args, **_kwargs):
        raise RuntimeError("psycopg.OperationalError: postgresql://internal_secret_host/urbain_db")

    monkeypatch.setattr(urbain_server.UrbainProductionHandler, "_handle_api_get", _boom)
    s500, _, raw500 = _http_req(port, "GET", "/api/health")
    assert s500 == 500
    assert json.loads(raw500.decode("utf-8")) == {"ok": False, "error": "Internal server error."}
    assert b"postgresql://" not in raw500 and b"Traceback" not in raw500


def test_cwv_webp_debounce_lazy_videos_and_devsecops_workflow():
    search_js = (URBAIN_DIR / "urbain_search.js").read_text(encoding="utf-8")
    assert "clearTimeout(inputTimer)" in search_js
    assert "setTimeout(" in search_js

    pdp_js = (URBAIN_DIR / "urbain_product_page.js").read_text(encoding="utf-8")
    assert "fetchpriority" in pdp_js
    assert "-640w.webp" in pdp_js

    home_html = (URBAIN_DIR / "urbain.html").read_text(encoding="utf-8")
    assert 'preload="metadata"' not in home_html
    assert 'fetchpriority="high"' in home_html

    cwv = devsecops_audit.audit_cwv_hygiene()
    assert cwv["webpAssetsCount"] >= 100
    assert cwv["pagesWithFetchpriorityHigh"] >= 10
    assert cwv["htmlImgsWithSrcset"] >= 200

    wf = (URBAIN_DIR / ".github/workflows/security-daily-ops.yml").read_text(encoding="utf-8")
    assert "15 3,15 * * *" in wf
    assert "gitleaks" in wf
    assert "bandit" in wf
    assert "devsecops_audit.py" in wf
