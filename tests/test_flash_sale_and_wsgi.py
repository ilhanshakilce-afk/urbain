import io
import json
import os
import re
import sys
import threading
from wsgiref.validate import validator

import pytest

URBAIN_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if URBAIN_DIR not in sys.path:
    sys.path.insert(0, URBAIN_DIR)

import urbain_db  # noqa: E402
import urbain_server  # noqa: E402
import urbain_validation  # noqa: E402
import urbain_wsgi  # noqa: E402


@pytest.fixture()
def isolated_runtime(tmp_path, monkeypatch):
    db_file = str(tmp_path / "flash_sale.db")
    monkeypatch.setenv("URBAIN_DB_PATH", db_file)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    db, redis_store = urbain_server.create_app_runtime(URBAIN_DIR, env="development")
    urbain_server.configure_runtime(db, redis_store)
    try:
        yield db, redis_store
    finally:
        db.close()


def _wsgi_call(method: str, path: str, headers=None, body=None):
    validated_app = validator(urbain_wsgi.application)
    path_only, _, qs = path.partition("?")
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    environ = {
        "REQUEST_METHOD": method.upper(),
        "SCRIPT_NAME": "",
        "PATH_INFO": path_only,
        "QUERY_STRING": qs,
        "SERVER_NAME": "urbain.com.bd",
        "SERVER_PORT": "443",
        "SERVER_PROTOCOL": "HTTP/1.1",
        "wsgi.version": (1, 0),
        "wsgi.url_scheme": "https",
        "wsgi.input": io.BytesIO(raw),
        "wsgi.errors": io.StringIO(),
        "wsgi.multithread": True,
        "wsgi.multiprocess": False,
        "wsgi.run_once": False,
        "REMOTE_ADDR": "127.0.0.1",
    }
    if body is not None:
        environ["CONTENT_TYPE"] = "application/json"
        environ["CONTENT_LENGTH"] = str(len(raw))
    for k, v in (headers or {}).items():
        environ[f"HTTP_{k.upper().replace('-', '_')}"] = str(v)

    captured = {}

    def start_response(status, resp_headers, exc_info=None):
        captured["status"] = status
        captured["headers"] = {k.lower(): v for k, v in resp_headers}
        return lambda _chunk: None

    res_iter = validated_app(environ, start_response)
    try:
        chunks = b"".join(res_iter)
    finally:
        if hasattr(res_iter, "close"):
            res_iter.close()
    code = int(captured["status"].split(" ", 1)[0])
    return code, captured["headers"], chunks


def test_wsgi_pep3333_security_sitemap_archive_and_r2_cdn(isolated_runtime, monkeypatch):
    code, hdrs, body = _wsgi_call("GET", "/api/health")
    assert code == 200
    assert json.loads(body)["ok"] is True

    code, hdrs, html = _wsgi_call("GET", "/urbain.html")
    assert code == 200
    csp = hdrs.get("content-security-policy", "")
    assert "'nonce-" in csp
    script_src = next((p for p in csp.split(";") if "script-src" in p), "")
    assert "'unsafe-inline'" not in script_src
    assert len(html) > 1000

    code, _, head_body = _wsgi_call("HEAD", "/urbain.html")
    assert code == 200
    assert head_body == b""

    code, hdrs, sitemap = _wsgi_call("GET", "/sitemap.xml")
    assert code == 200
    assert "xml" in hdrs.get("content-type", "")
    assert b"https://urbain.com.bd/urbain.html" in sitemap

    code, _, robots = _wsgi_call("GET", "/robots.txt")
    assert code == 200
    assert b"Sitemap: https://urbain.com.bd/sitemap.xml" in robots
    assert b"shop.html" not in robots

    for archived in ("/_archive/", "/_archive/legacy.txt"):
        c, _, _ = _wsgi_call("GET", archived)
        assert c == 403, f"Expected 403 on {archived}, got {c}"

    monkeypatch.setenv("URBAIN_MEDIA_CDN_URL", "https://media.urbain.com.bd")
    code, hdrs, cdn_html = _wsgi_call("GET", "/urbain.html")
    assert code == 200
    assert b"https://media.urbain.com.bd/extracted_assets/video/" in cdn_html
    assert "https://media.urbain.com.bd" in hdrs.get("content-security-policy", "")


def test_flash_sale_10_thread_atomic_stock_and_deadlock_prevention(isolated_runtime):
    db, _ = isolated_runtime
    handles = list(urbain_server.AUTHORITATIVE_CATALOG.keys())
    assert len(handles) >= 2
    h1, h2 = handles[0], handles[1]

    db.admin_update_inventory(h1, stock_qty=3, is_active=True)
    db.admin_update_inventory(h2, stock_qty=5, is_active=True)

    barrier = threading.Barrier(10)
    successes = []
    conflicts = []
    unexpected = []
    lock = threading.Lock()

    def _buyer(idx: int):
        try:
            order_data = urbain_validation.validate_create_order(
                body={
                    "customerName": f"Flash Buyer {idx}",
                    "phone": f"017100000{idx:02d}",
                    "city": "Dhaka",
                    "deliveryAddress": f"House {idx + 1}, Road 11, Banani",
                    "paymentMethod": "Cash on Delivery (COD)",
                    "items": [{"handle": h1, "qty": 1}],
                },
                resolve_product_fn=urbain_server.resolve_catalog_product,
                is_pos=False,
                session_email=f"flash{idx}@example.com",
                client_ip=f"198.51.100.{idx + 1}",
            )
            barrier.wait(timeout=5)
            created = db.create_order(order_data, is_pos=False)
            with lock:
                successes.append(created["orderNo"])
        except urbain_db.DomainError as exc:
            with lock:
                conflicts.append(exc.status_code)
        except Exception as exc:  # pragma: no cover
            with lock:
                unexpected.append(repr(exc))

    threads = [threading.Thread(target=_buyer, args=(i,)) for i in range(10)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=15)

    assert not unexpected
    assert len(successes) == 3
    assert len(conflicts) == 7
    assert all(c == 409 for c in conflicts)
    assert db.get_catalog_availability()[h1]["stockQty"] == 0

    # Deadlock-free concurrent reverse-order carts: [h1, h2] vs [h2, h1]
    db.admin_update_inventory(h1, stock_qty=5, is_active=True)
    db.admin_update_inventory(h2, stock_qty=5, is_active=True)
    b2 = threading.Barrier(2)
    pair_ok = []
    pair_err = []

    def _pair_buyer(idx: int, order_handles):
        try:
            order_data = urbain_validation.validate_create_order(
                body={
                    "customerName": f"Pair Buyer {idx}",
                    "phone": f"018200000{idx:02d}",
                    "city": "Dhaka",
                    "deliveryAddress": "House 20, Gulshan 2",
                    "paymentMethod": "Cash on Delivery (COD)",
                    "items": [{"handle": h, "qty": 1} for h in order_handles],
                },
                resolve_product_fn=urbain_server.resolve_catalog_product,
                is_pos=False,
                session_email=f"pair{idx}@example.com",
                client_ip=f"198.51.100.{50 + idx}",
            )
            b2.wait(timeout=5)
            created = db.create_order(order_data, is_pos=False)
            with lock:
                pair_ok.append(created["orderNo"])
        except Exception as exc:  # pragma: no cover
            with lock:
                pair_err.append(repr(exc))

    t1 = threading.Thread(target=_pair_buyer, args=(1, [h1, h2]))
    t2 = threading.Thread(target=_pair_buyer, args=(2, [h2, h1]))
    t1.start()
    t2.start()
    t1.join(timeout=10)
    t2.join(timeout=10)

    assert not pair_err
    assert len(pair_ok) == 2
    avail = db.get_catalog_availability()
    assert avail[h1]["stockQty"] == 3
    assert avail[h2]["stockQty"] == 3
