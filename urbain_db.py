"""
URBAIN — Managed PostgreSQL (ConnectionPool + RLS) & Dev SQLite Store
- Uses psycopg + psycopg_pool against Managed PostgreSQL (Supabase / Neon / Railway)
  when DATABASE_URL is configured (mandatory when URBAIN_ENV=production).
- Enforces Postgres Row-Level Security (RLS) session-local context per transaction.
- Hashes all session tokens (SHA-256) and OTP codes (HMAC-SHA256 with server pepper).
- Records immutable security & admin audit logs.
"""
import hashlib
import hmac
import json
import os
import secrets
import shutil
import sqlite3
import threading
import time
from contextlib import contextmanager
from typing import Any, Dict, List, Optional

try:
    import psycopg
    from psycopg.rows import dict_row
    from psycopg_pool import ConnectionPool
except ImportError:
    psycopg = None
    dict_row = None
    ConnectionPool = None


def hash_token(raw_token: str, session_secret: str = "") -> str:
    """Hash opaque session tokens before persisting or caching."""
    if session_secret:
        return hmac.new(session_secret.encode("utf-8"), raw_token.encode("utf-8"), hashlib.sha256).hexdigest()
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def hash_otp_code(pepper: str, purpose: str, email: str, code: str) -> str:
    msg = f"{purpose}:{email.lower()}:{code}".encode("utf-8")
    return hmac.new(pepper.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def hash_passcode_pbkdf2(passcode: str, salt: Optional[str] = None, iterations: int = 600_000) -> str:
    """Hash admin passcodes using OWASP-recommended PBKDF2-HMAC-SHA256 (works across LibreSSL & OpenSSL)."""
    s = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), s.encode("utf-8"), iterations)
    return f"pbkdf2_sha256${iterations}${s}${dk.hex()}"


def verify_passcode_hash(passcode: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 4:
            return False
        _, iter_s, salt, _ = parts
        try:
            iters = int(iter_s)
        except ValueError:
            return False
        if iters < 100_000:
            return False
        candidate = hash_passcode_pbkdf2(passcode, salt=salt, iterations=iters)
        return hmac.compare_digest(candidate, stored_hash)
    if stored_hash.startswith("scrypt$") and hasattr(hashlib, "scrypt"):
        parts = stored_hash.split("$")
        if len(parts) != 3:
            return False
        _, salt, _ = parts
        dk = hashlib.scrypt(passcode.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
        return hmac.compare_digest(f"scrypt${salt}${dk.hex()}", stored_hash)
    return False


def _normalize_pg_url(url: str, env: str) -> str:
    if env == "production" and "sslmode=" not in url and "localhost" not in url and "127.0.0.1" not in url:
        sep = "&" if "?" in url else "?"
        return f"{url}{sep}sslmode=require"
    return url


class UrbainDB:
    def __init__(self, base_dir: str, env: str = "development"):
        self.base_dir = base_dir
        self.env = env
        self.database_url = os.environ.get("DATABASE_URL", "").strip()
        self._sqlite_lock = threading.RLock()
        self._pg_pool: Optional[Any] = None
        self.engine = "sqlite-wal-dev"

        if self.database_url:
            if not (self.database_url.startswith("postgres://") or self.database_url.startswith("postgresql://")):
                raise RuntimeError("DATABASE_URL must be a PostgreSQL connection string (postgresql://...).")
            if psycopg is None or ConnectionPool is None:
                raise RuntimeError("DATABASE_URL is configured but psycopg / psycopg-pool are not installed.")
            pg_url = _normalize_pg_url(self.database_url, self.env)
            min_sz = max(1, int(os.environ.get("URBAIN_PG_POOL_MIN", "2")))
            max_sz = max(min_sz, int(os.environ.get("URBAIN_PG_POOL_MAX", "10")))
            self._pg_pool = ConnectionPool(
                conninfo=pg_url,
                min_size=min_sz,
                max_size=max_sz,
                timeout=10.0,
                kwargs={"row_factory": dict_row, "prepare_threshold": None},
            )
            self.engine = "postgresql-pool"
        else:
            if self.env == "production" and os.environ.get("URBAIN_ALLOW_SQLITE_IN_PROD") != "1":
                raise RuntimeError("URBAIN_ENV=production requires Managed PostgreSQL (DATABASE_URL).")
            private_dir = os.path.join(base_dir, ".private_data")
            os.makedirs(private_dir, mode=0o700, exist_ok=True)
            try:
                os.chmod(private_dir, 0o700)
            except OSError:
                pass
            legacy_db = os.path.join(base_dir, "urbain_atelier.db")
            default_db = os.path.join(private_dir, "urbain_atelier.db")
            if os.path.exists(legacy_db) and not os.path.exists(default_db):
                for suffix in ("", "-wal", "-shm"):
                    if os.path.exists(legacy_db + suffix):
                        shutil.move(legacy_db + suffix, default_db + suffix)
            self.sqlite_path = os.environ.get("URBAIN_DB_PATH", default_db)

    @property
    def is_postgres(self) -> bool:
        return self._pg_pool is not None

    def close(self) -> None:
        if self._pg_pool is not None:
            self._pg_pool.close()

    def ping(self) -> bool:
        try:
            with self._conn(auth_system=True) as cur:
                cur.execute("SELECT 1")
                cur.fetchone()
            return True
        except Exception:
            return False

    @contextmanager
    def _conn(self, user_email: str = "", user_phone10: str = "", is_admin: bool = False, auth_system: bool = False):
        if self._pg_pool is not None:
            with self._pg_pool.connection() as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT "
                            "set_config('app.current_user_email', %s, true), "
                            "set_config('app.current_user_phone10', %s, true), "
                            "set_config('app.is_admin', %s, true), "
                            "set_config('app.auth_system', %s, true)",
                            (
                                user_email.lower(),
                                user_phone10,
                                "true" if is_admin else "false",
                                "true" if auth_system else "false",
                            ),
                        )
                        yield cur
        else:
            with self._sqlite_lock:
                conn = sqlite3.connect(self.sqlite_path, timeout=15, check_same_thread=False)
                conn.row_factory = sqlite3.Row
                conn.execute("PRAGMA journal_mode=WAL;")
                conn.execute("PRAGMA synchronous=NORMAL;")
                conn.execute("PRAGMA foreign_keys=ON;")
                try:
                    yield _SqliteCursorAdapter(conn)
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
                finally:
                    conn.close()

    def init_schema(self) -> None:
        if os.environ.get("URBAIN_SKIP_SCHEMA_INIT") == "1":
            return
        if self._pg_pool is not None:
            schema_file = os.path.join(self.base_dir, "schema_postgres.sql")
            ddl = open(schema_file, "r", encoding="utf-8").read()
            with self._pg_pool.connection() as conn:
                with conn.transaction():
                    conn.execute(ddl)
                    now_s = time.time()
                    conn.execute("DELETE FROM otp_challenges WHERE expires_at < %s", (now_s,))
                    conn.execute("DELETE FROM sessions WHERE expires_at < %s", (now_s,))
            return

        with self._sqlite_lock:
            conn = sqlite3.connect(self.sqlite_path, timeout=15, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA synchronous=NORMAL;")
            conn.execute("PRAGMA foreign_keys=ON;")
            try:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        email TEXT PRIMARY KEY,
                        full_name TEXT NOT NULL DEFAULT '',
                        phone10 TEXT NOT NULL DEFAULT '',
                        district TEXT NOT NULL DEFAULT '',
                        area TEXT NOT NULL DEFAULT '',
                        address TEXT NOT NULL DEFAULT '',
                        created_at INTEGER NOT NULL,
                        updated_at INTEGER NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS otp_challenges (
                        purpose TEXT NOT NULL DEFAULT 'login',
                        email TEXT NOT NULL,
                        code_hash TEXT NOT NULL,
                        expires_at REAL NOT NULL,
                        attempts INTEGER NOT NULL DEFAULT 0,
                        created_at REAL NOT NULL DEFAULT 0,
                        PRIMARY KEY (purpose, email)
                    );

                    CREATE TABLE IF NOT EXISTS sessions (
                        token_hash TEXT PRIMARY KEY,
                        email TEXT NOT NULL,
                        is_admin INTEGER NOT NULL DEFAULT 0,
                        ip_addr TEXT NOT NULL DEFAULT '',
                        user_agent TEXT NOT NULL DEFAULT '',
                        created_at REAL NOT NULL,
                        expires_at REAL NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS orders (
                        order_no TEXT PRIMARY KEY,
                        timestamp INTEGER NOT NULL,
                        date_text TEXT NOT NULL,
                        channel TEXT NOT NULL DEFAULT 'online',
                        status TEXT NOT NULL DEFAULT 'Order Confirmed',
                        dispatch_stage INTEGER NOT NULL DEFAULT 2,
                        dispatched INTEGER NOT NULL DEFAULT 0,
                        courier_note TEXT NOT NULL DEFAULT '',
                        shipping_zone TEXT NOT NULL DEFAULT 'Inside Dhaka',
                        shipping_fee INTEGER NOT NULL DEFAULT 100,
                        subtotal_num INTEGER NOT NULL DEFAULT 0,
                        total_num INTEGER NOT NULL DEFAULT 0,
                        eta_text TEXT NOT NULL DEFAULT '2 to 3 business days',
                        customer_name TEXT NOT NULL DEFAULT '',
                        phone10 TEXT NOT NULL DEFAULT '',
                        email TEXT NOT NULL DEFAULT '',
                        city TEXT NOT NULL DEFAULT '',
                        delivery_address TEXT NOT NULL DEFAULT '',
                        billing_address TEXT NOT NULL DEFAULT 'Same as shipping address',
                        payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery (COD)',
                        payment_status TEXT NOT NULL DEFAULT 'COD_PENDING'
                    );

                    CREATE TABLE IF NOT EXISTS order_items (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        order_no TEXT NOT NULL,
                        handle TEXT NOT NULL DEFAULT '',
                        title TEXT NOT NULL,
                        color TEXT NOT NULL DEFAULT 'Signature',
                        price_num INTEGER NOT NULL DEFAULT 0,
                        qty INTEGER NOT NULL DEFAULT 1,
                        image TEXT NOT NULL DEFAULT '',
                        FOREIGN KEY(order_no) REFERENCES orders(order_no) ON DELETE CASCADE
                    );

                    CREATE TABLE IF NOT EXISTS audit_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        actor TEXT NOT NULL,
                        action TEXT NOT NULL,
                        target_id TEXT NOT NULL DEFAULT '',
                        ip_addr TEXT NOT NULL DEFAULT '',
                        details TEXT NOT NULL DEFAULT '{}',
                        created_at REAL NOT NULL
                    );

                    CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
                    CREATE INDEX IF NOT EXISTS idx_orders_phone10 ON orders(phone10);
                    CREATE INDEX IF NOT EXISTS idx_orders_ts ON orders(timestamp DESC);
                    CREATE INDEX IF NOT EXISTS idx_order_items_no ON order_items(order_no);
                    CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(email);
                    CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(created_at DESC);
                    """
                )
                # Graceful column migrations for pre-existing local SQLite databases
                cols_orders = {r["name"] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
                if "payment_status" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'COD_PENDING'")
                cols_sess = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()}
                if "token_hash" not in cols_sess and "token" in cols_sess:
                    conn.execute("DROP TABLE sessions")
                    conn.execute(
                        """
                        CREATE TABLE sessions (
                            token_hash TEXT PRIMARY KEY,
                            email TEXT NOT NULL,
                            is_admin INTEGER NOT NULL DEFAULT 0,
                            ip_addr TEXT NOT NULL DEFAULT '',
                            user_agent TEXT NOT NULL DEFAULT '',
                            created_at REAL NOT NULL,
                            expires_at REAL NOT NULL
                        )
                        """
                    )
                now_s = time.time()
                conn.execute("DELETE FROM otp_challenges WHERE expires_at < ?", (now_s,))
                conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now_s,))
                conn.commit()
            finally:
                conn.close()
        try:
            if os.path.exists(self.sqlite_path):
                os.chmod(self.sqlite_path, 0o600)
        except OSError:
            pass

    # ---------------- OTP Challenges ----------------
    def upsert_otp(self, purpose: str, email: str, code_hash: str, expires_at: float) -> None:
        now_s = time.time()
        with self._conn(auth_system=True) as cur:
            cur.execute(
                """
                INSERT INTO otp_challenges (purpose, email, code_hash, expires_at, attempts, created_at)
                VALUES (%s, %s, %s, %s, 0, %s)
                ON CONFLICT (purpose, email) DO UPDATE SET
                    code_hash = EXCLUDED.code_hash,
                    expires_at = EXCLUDED.expires_at,
                    attempts = 0,
                    created_at = EXCLUDED.created_at
                """,
                (purpose, email, code_hash, expires_at, now_s),
            )

    def delete_otp(self, purpose: str, email: str) -> None:
        with self._conn(auth_system=True) as cur:
            cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))

    def verify_and_consume_otp(self, purpose: str, email: str, expected_hash: str) -> dict:
        now_s = time.time()
        lock_suffix = " FOR UPDATE" if self.is_postgres else ""
        with self._conn(auth_system=True) as cur:
            cur.execute(
                f"SELECT code_hash, expires_at, attempts FROM otp_challenges WHERE purpose = %s AND email = %s{lock_suffix}",
                (purpose, email),
            )
            row = cur.fetchone()
            if not row:
                return {"ok": False, "expired": True, "error": "Please request a verification code first."}
            if now_s > float(row["expires_at"]):
                cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
                return {"ok": False, "expired": True, "error": "Verification code expired (1-minute limit). Click Resend."}
            if int(row["attempts"]) >= 5:
                cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
                return {"ok": False, "expired": True, "error": "Too many incorrect attempts. Please click Resend."}
            if not hmac.compare_digest(str(row["code_hash"]), expected_hash):
                cur.execute(
                    "UPDATE otp_challenges SET attempts = attempts + 1 WHERE purpose = %s AND email = %s",
                    (purpose, email),
                )
                return {"ok": False, "expired": False, "error": "Incorrect verification code."}

            # Atomic single-use deletion inside transaction
            cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
            return {"ok": True}

    # ---------------- Sessions & Users ----------------
    def create_user_and_session(
        self, email: str, token_hash: str, ttl_sec: int, ip_addr: str, user_agent: str
    ) -> dict:
        now_s = time.time()
        now_ms = int(now_s * 1000)
        with self._conn(user_email=email, auth_system=True) as cur:
            cur.execute(
                """
                INSERT INTO users (email, created_at, updated_at)
                VALUES (%s, %s, %s)
                ON CONFLICT (email) DO NOTHING
                """,
                (email, now_ms, now_ms),
            )
            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (token_hash, email, False if self.is_postgres else 0, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )
            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            u = dict(cur.fetchone())
        return self._format_user(u)

    def create_admin_session(self, token_hash: str, ttl_sec: int, ip_addr: str, user_agent: str) -> None:
        now_s = time.time()
        with self._conn(is_admin=True, auth_system=True) as cur:
            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (token_hash, "admin@urbain", True if self.is_postgres else 1, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )

    def get_session(self, token_hash: str, require_admin: bool = False) -> Optional[dict]:
        with self._conn(auth_system=True) as cur:
            cur.execute(
                "SELECT token_hash, email, is_admin, expires_at FROM sessions WHERE token_hash = %s",
                (token_hash,),
            )
            row = cur.fetchone()
            if not row:
                return None
            if time.time() > float(row["expires_at"]):
                cur.execute("DELETE FROM sessions WHERE token_hash = %s", (token_hash,))
                return None
            is_admin = bool(row["is_admin"])
            if require_admin and not is_admin:
                return None
            return {
                "token_hash": row["token_hash"],
                "email": row["email"],
                "is_admin": is_admin,
                "expires_at": float(row["expires_at"]),
            }

    def delete_session(self, token_hash: str) -> None:
        with self._conn(auth_system=True) as cur:
            cur.execute("DELETE FROM sessions WHERE token_hash = %s", (token_hash,))

    def get_user(self, email: str) -> Optional[dict]:
        with self._conn(user_email=email) as cur:
            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            row = cur.fetchone()
            return self._format_user(dict(row)) if row else None

    def update_user_profile(self, email: str, fields: dict) -> Optional[dict]:
        now_ms = int(time.time() * 1000)
        with self._conn(user_email=email) as cur:
            cur.execute(
                """
                UPDATE users SET
                    full_name = %s, phone10 = %s, district = %s, area = %s, address = %s, updated_at = %s
                WHERE email = %s
                """,
                (
                    fields["fullName"],
                    fields["phone10"],
                    fields["district"],
                    fields["area"],
                    fields["address"],
                    now_ms,
                    email,
                ),
            )
            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            row = cur.fetchone()
            return self._format_user(dict(row)) if row else None

    def delete_user_and_sessions(self, email: str) -> None:
        with self._conn(user_email=email, auth_system=True) as cur:
            cur.execute("DELETE FROM users WHERE email = %s", (email,))
            cur.execute("DELETE FROM sessions WHERE email = %s", (email,))

    # ---------------- Orders ----------------
    def create_order(self, order_data: dict, is_pos: bool) -> dict:
        now_ms = int(time.time() * 1000)
        date_text = time.strftime("%d %b %Y", time.localtime(now_ms / 1000.0))
        email_val = order_data["email"]
        p10 = order_data["phone10"]

        with self._conn(user_email=email_val, is_admin=is_pos, auth_system=True) as cur:
            order_no = self._pick_unique_order_no(cur, order_data.get("order_no_candidate", ""))
            dispatched_val = bool(order_data["dispatched"]) if self.is_postgres else (1 if order_data["dispatched"] else 0)
            cur.execute(
                """
                INSERT INTO orders (
                    order_no, timestamp, date_text, channel, status, dispatch_stage, dispatched,
                    courier_note, shipping_zone, shipping_fee, subtotal_num, total_num, eta_text,
                    customer_name, phone10, email, city, delivery_address, billing_address, payment_method, payment_status
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, '', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    order_no, now_ms, date_text, order_data["channel"], order_data["status"],
                    order_data["dispatch_stage"], dispatched_val, order_data["shipping_zone"],
                    order_data["shipping_fee"], order_data["subtotal_num"], order_data["total_num"],
                    order_data["eta_text"], order_data["customer_name"], p10, email_val,
                    order_data["city"], order_data["delivery_address"], order_data["billing_address"],
                    order_data["payment_method"], order_data["payment_status"],
                ),
            )
            for vit in order_data["items"]:
                cur.execute(
                    """
                    INSERT INTO order_items (order_no, handle, title, color, price_num, qty, image)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (order_no, vit["handle"], vit["title"], vit["color"], vit["price_num"], vit["qty"], vit["image"]),
                )

            if email_val and "@" in email_val:
                cur.execute(
                    "INSERT INTO users (email, created_at, updated_at) VALUES (%s, %s, %s) ON CONFLICT (email) DO NOTHING",
                    (email_val, now_ms, now_ms),
                )
                cur.execute(
                    """
                    UPDATE users SET
                        full_name = CASE WHEN full_name = '' THEN %s ELSE full_name END,
                        phone10 = CASE WHEN phone10 = '' THEN %s ELSE phone10 END,
                        district = CASE WHEN district = '' THEN %s ELSE district END,
                        area = CASE WHEN area = '' THEN %s ELSE area END,
                        address = CASE WHEN address = '' THEN %s ELSE address END,
                        updated_at = %s
                    WHERE email = %s
                    """,
                    (
                        order_data["customer_name"] if order_data["customer_name"] != "URBAIN Client" else "",
                        p10,
                        order_data["city"],
                        order_data["area"],
                        order_data["street_address"] or order_data["delivery_address"],
                        now_ms,
                        email_val,
                    ),
                )

            cur.execute("SELECT * FROM orders WHERE order_no = %s", (order_no,))
            row = dict(cur.fetchone())
            return self._serialize_order(cur, row, mask_pii=False)

    def get_public_track_order(self, order_no: str) -> Optional[dict]:
        with self._conn(auth_system=True) as cur:
            cur.execute("SELECT * FROM orders WHERE UPPER(order_no) = %s", (order_no.upper(),))
            row = cur.fetchone()
            if not row:
                return None
            return self._serialize_order(cur, dict(row), mask_pii=True)

    def get_user_orders(self, email: str, cutoff_ms: int, channel: str = "all") -> List[dict]:
        user = self.get_user(email)
        p10 = user["phone10"] if user else ""
        with self._conn(user_email=email, user_phone10=p10) as cur:
            if p10:
                cur.execute(
                    "SELECT * FROM orders WHERE timestamp >= %s AND (email = %s OR phone10 = %s) ORDER BY timestamp DESC",
                    (cutoff_ms, email, p10),
                )
            else:
                cur.execute(
                    "SELECT * FROM orders WHERE timestamp >= %s AND email = %s ORDER BY timestamp DESC",
                    (cutoff_ms, email),
                )
            rows = cur.fetchall()
            out = []
            for r in rows:
                rd = dict(r)
                if channel != "all" and rd["channel"] != channel:
                    continue
                out.append(self._serialize_order(cur, rd, mask_pii=False))
            return out

    def list_admin_orders(self, limit: int = 500) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM orders ORDER BY timestamp DESC LIMIT %s", (limit,))
            rows = cur.fetchall()
            return [self._serialize_order(cur, dict(r), mask_pii=False) for r in rows]

    def admin_update_order(self, order_no: str, stage: int, status_txt: str, courier_note: str) -> Optional[dict]:
        dispatched_val = (stage >= 3) if self.is_postgres else (1 if stage >= 3 else 0)
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM orders WHERE order_no = %s", (order_no,))
            if not cur.fetchone():
                return None
            cur.execute(
                "UPDATE orders SET dispatch_stage = %s, dispatched = %s, status = %s, courier_note = %s WHERE order_no = %s",
                (stage, dispatched_val, status_txt, courier_note, order_no),
            )
            cur.execute("SELECT * FROM orders WHERE order_no = %s", (order_no,))
            row = dict(cur.fetchone())
            return self._serialize_order(cur, row, mask_pii=False)

    # ---------------- Audit Logging ----------------
    def write_audit_log(
        self, actor: str, action: str, target_id: str = "", ip_addr: str = "", details: Optional[dict] = None
    ) -> None:
        now_s = time.time()
        payload = json.dumps(details or {})
        try:
            with self._conn(is_admin=True, auth_system=True) as cur:
                if self.is_postgres:
                    cur.execute(
                        "INSERT INTO audit_logs (actor, action, target_id, ip_addr, details, created_at) VALUES (%s, %s, %s, %s, %s::jsonb, %s)",
                        (actor[:120], action[:80], target_id[:80], ip_addr[:64], payload, now_s),
                    )
                else:
                    cur.execute(
                        "INSERT INTO audit_logs (actor, action, target_id, ip_addr, details, created_at) VALUES (%s, %s, %s, %s, %s, %s)",
                        (actor[:120], action[:80], target_id[:80], ip_addr[:64], payload, now_s),
                    )
        except Exception:
            pass

    # ---------------- Internal Helpers ----------------
    def _pick_unique_order_no(self, cur, candidate: str = "") -> str:
        if candidate:
            cur.execute("SELECT 1 FROM orders WHERE order_no = %s", (candidate,))
            if not cur.fetchone():
                return candidate
        for _ in range(30):
            cand = f"URB-{100000 + secrets.randbelow(900000)}"
            cur.execute("SELECT 1 FROM orders WHERE order_no = %s", (cand,))
            if not cur.fetchone():
                return cand
        return f"URB-{int(time.time()) % 1000000:06d}"

    @staticmethod
    def _format_user(row: dict) -> dict:
        return {
            "email": row["email"],
            "fullName": row.get("full_name", ""),
            "phone10": row.get("phone10", ""),
            "district": row.get("district", ""),
            "area": row.get("area", ""),
            "address": row.get("address", ""),
        }

    @staticmethod
    def _format_bdt(amount: int) -> str:
        n = max(0, int(round(float(amount or 0))))
        return f"Tk {n:,}.00 BDT"

    def _serialize_order(self, cur, row: dict, mask_pii: bool = False) -> dict:
        cur.execute(
            "SELECT handle, title, color, price_num, qty, image FROM order_items WHERE order_no = %s ORDER BY id ASC",
            (row["order_no"],),
        )
        items = [
            {
                "handle": ir["handle"],
                "title": ir["title"],
                "color": ir["color"],
                "priceNum": int(ir["price_num"]),
                "qty": int(ir["qty"]),
                "image": ir["image"],
            }
            for ir in cur.fetchall()
        ]
        stage = int(row.get("dispatch_stage") or 2)
        dispatched = bool(row.get("dispatched") or stage >= 3)
        out = {
            "orderNo": row["order_no"],
            "timestamp": int(row["timestamp"]),
            "dateText": row["date_text"],
            "channel": row["channel"],
            "status": row["status"],
            "dispatchStage": stage,
            "dispatched": dispatched,
            "courierNote": row.get("courier_note") or "",
            "shippingZone": row["shipping_zone"],
            "shippingFee": int(row["shipping_fee"]),
            "subtotalNum": int(row["subtotal_num"]),
            "totalNum": int(row["total_num"]),
            "totalFormatted": self._format_bdt(row["total_num"]),
            "etaText": row["eta_text"],
            "city": row["city"],
            "paymentMethod": row["payment_method"],
            "paymentStatus": row.get("payment_status") or "COD_PENDING",
            "items": items,
        }
        if not mask_pii:
            out["customerName"] = row["customer_name"]
            out["phone10"] = row["phone10"]
            out["email"] = row["email"]
            out["deliveryAddress"] = row["delivery_address"]
            out["billingAddress"] = row["billing_address"]
        else:
            nm = row.get("customer_name") or "URBAIN Client"
            out["customerName"] = nm.split()[0] + "***" if nm else "Client"
        return out


class _SqliteCursorAdapter:
    """Translates PostgreSQL %s placeholders cleanly to SQLite ? placeholders."""

    def __init__(self, conn: sqlite3.Connection):
        self._cur = conn.cursor()

    def execute(self, sql: str, params: tuple = ()):
        q = sql.replace("%s", "?")
        return self._cur.execute(q, params)

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()
