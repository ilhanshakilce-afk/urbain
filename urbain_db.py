"""
URBAIN — Managed PostgreSQL (ConnectionPool + RLS) & Dev SQLite Store
- Uses psycopg + psycopg_pool against Managed PostgreSQL (Supabase / Neon / Railway)
  when DATABASE_URL is configured (mandatory when URBAIN_ENV=production).
- Enforces Postgres Row-Level Security (RLS) session-local context per transaction.
- Hashes all session tokens (SHA-256) and OTP codes (HMAC-SHA256 with server pepper).
- Records immutable security & admin audit logs.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import shutil
import sqlite3
import struct
import threading
import time
from contextlib import contextmanager
from typing import Any, Dict, List, Optional


class DomainError(Exception):
    """Raised on DB transaction integrity violations (stock, coupon, ownership)."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def verify_totp_code(secret_b32: str, code: str, window: int = 1) -> bool:
    """RFC 6238 pure-Python TOTP verifier using constant-time HMAC comparison."""
    clean_secret = re_sub_b32(secret_b32)
    clean_code = "".join(c for c in str(code or "") if c.isdigit())
    if not clean_secret or len(clean_code) != 6:
        return False
    try:
        pad = (-len(clean_secret)) % 8
        key = base64.b32decode(clean_secret + ("=" * pad), casefold=True)
    except Exception:
        return False
    counter = int(time.time() // 30)
    for offset in range(-window, window + 1):
        cnt_bytes = struct.pack(">Q", max(0, counter + offset))
        digest = hmac.new(key, cnt_bytes, hashlib.sha1).digest()
        pos = digest[-1] & 0x0F
        trunc = ((digest[pos] & 0x7F) << 24) | ((digest[pos + 1] & 0xFF) << 16) | ((digest[pos + 2] & 0xFF) << 8) | (digest[pos + 3] & 0xFF)
        cand = f"{trunc % 1_000_000:06d}"
        if hmac.compare_digest(cand, clean_code):
            return True
    return False


def re_sub_b32(val: str) -> str:
    return "".join(c for c in str(val or "").strip().upper() if c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")

from site_security import hash_otp_argon2, verify_otp_argon2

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
    """Hash OTPs strictly with Argon2id (salted per-challenge, never plaintext)."""
    return hash_otp_argon2(pepper, purpose, email, code)


def verify_otp_hash(pepper: str, purpose: str, email: str, code: str, stored_hash: str) -> bool:
    return verify_otp_argon2(pepper, purpose, email, code, stored_hash)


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
            min_sz = max(1, int(os.environ.get("URBAIN_PG_POOL_MIN", "1")))
            max_sz = max(min_sz, int(os.environ.get("URBAIN_PG_POOL_MAX", "5")))
            self._pg_pool = ConnectionPool(
                conninfo=pg_url,
                min_size=min_sz,
                max_size=max_sz,
                timeout=10.0,
                kwargs={
                    "row_factory": dict_row,
                    "prepare_threshold": None,
                    "connect_timeout": 5,
                    "keepalives": 1,
                    "keepalives_idle": 30,
                    "keepalives_interval": 10,
                    "keepalives_count": 5,
                },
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
            lock_ms = f"{max(500, int(os.environ.get('URBAIN_PG_LOCK_TIMEOUT_MS', '3000')))}ms"
            stmt_ms = f"{max(1000, int(os.environ.get('URBAIN_PG_STATEMENT_TIMEOUT_MS', '8000')))}ms"
            with self._pg_pool.connection() as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT "
                            "set_config('app.current_user_email', %s, true), "
                            "set_config('app.current_user_phone10', %s, true), "
                            "set_config('app.is_admin', %s, true), "
                            "set_config('app.auth_system', %s, true), "
                            "set_config('lock_timeout', %s, true), "
                            "set_config('statement_timeout', %s, true)",
                            (
                                user_email.lower(),
                                user_phone10,
                                "true" if is_admin else "false",
                                "true" if auth_system else "false",
                                lock_ms,
                                stmt_ms,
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
                        contact_email TEXT NOT NULL DEFAULT '',
                        full_name TEXT NOT NULL DEFAULT '',
                        phone10 TEXT NOT NULL DEFAULT '',
                        email_verified INTEGER NOT NULL DEFAULT 0,
                        phone_verified INTEGER NOT NULL DEFAULT 0,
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
                        admin_role TEXT NOT NULL DEFAULT '',
                        actor_name TEXT NOT NULL DEFAULT '',
                        ip_addr TEXT NOT NULL DEFAULT '',
                        user_agent TEXT NOT NULL DEFAULT '',
                        created_at REAL NOT NULL,
                        expires_at REAL NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS admin_users (
                        staff_id TEXT PRIMARY KEY,
                        display_name TEXT NOT NULL,
                        role TEXT NOT NULL,
                        passcode_hash TEXT NOT NULL,
                        totp_secret TEXT NOT NULL DEFAULT '',
                        active INTEGER NOT NULL DEFAULT 1,
                        created_at REAL NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS product_inventory (
                        handle TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        price_num INTEGER NOT NULL,
                        stock_qty INTEGER NOT NULL DEFAULT 25 CHECK (stock_qty >= 0),
                        low_stock_threshold INTEGER NOT NULL DEFAULT 5,
                        is_active INTEGER NOT NULL DEFAULT 1,
                        updated_at REAL NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS coupons (
                        code TEXT PRIMARY KEY,
                        discount_type TEXT NOT NULL,
                        discount_value INTEGER NOT NULL,
                        min_spend INTEGER NOT NULL DEFAULT 0,
                        max_global_uses INTEGER NOT NULL DEFAULT 100,
                        max_per_user INTEGER NOT NULL DEFAULT 1,
                        used_count INTEGER NOT NULL DEFAULT 0,
                        expires_at REAL NOT NULL DEFAULT 0,
                        active INTEGER NOT NULL DEFAULT 1,
                        created_at REAL NOT NULL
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
                        coupon_code TEXT NOT NULL DEFAULT '',
                        discount_num INTEGER NOT NULL DEFAULT 0,
                        total_num INTEGER NOT NULL DEFAULT 0,
                        eta_text TEXT NOT NULL DEFAULT '2 to 3 business days',
                        customer_name TEXT NOT NULL DEFAULT '',
                        phone10 TEXT NOT NULL DEFAULT '',
                        email TEXT NOT NULL DEFAULT '',
                        city TEXT NOT NULL DEFAULT '',
                        delivery_address TEXT NOT NULL DEFAULT '',
                        billing_address TEXT NOT NULL DEFAULT 'Same as shipping address',
                        payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery (COD)',
                        payment_status TEXT NOT NULL DEFAULT 'COD_PENDING',
                        tran_id TEXT NOT NULL DEFAULT '',
                        val_id TEXT NOT NULL DEFAULT '',
                        bank_tran_id TEXT NOT NULL DEFAULT '',
                        card_type TEXT NOT NULL DEFAULT '',
                        paid_at REAL NOT NULL DEFAULT 0,
                        risk_score INTEGER NOT NULL DEFAULT 0,
                        risk_flags TEXT NOT NULL DEFAULT ''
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

                    CREATE TABLE IF NOT EXISTS coupon_redemptions (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        coupon_code TEXT NOT NULL,
                        email TEXT NOT NULL,
                        order_no TEXT NOT NULL,
                        discount_num INTEGER NOT NULL,
                        created_at REAL NOT NULL,
                        UNIQUE (coupon_code, order_no),
                        FOREIGN KEY(coupon_code) REFERENCES coupons(code) ON DELETE CASCADE,
                        FOREIGN KEY(order_no) REFERENCES orders(order_no) ON DELETE CASCADE
                    );

                    CREATE TABLE IF NOT EXISTS user_addresses (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        email TEXT NOT NULL,
                        label TEXT NOT NULL DEFAULT 'Home',
                        recipient_name TEXT NOT NULL DEFAULT '',
                        phone10 TEXT NOT NULL DEFAULT '',
                        district TEXT NOT NULL,
                        area TEXT NOT NULL DEFAULT '',
                        street_address TEXT NOT NULL,
                        postal_code TEXT NOT NULL DEFAULT '',
                        is_default INTEGER NOT NULL DEFAULT 0,
                        created_at REAL NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS support_tickets (
                        ticket_no TEXT PRIMARY KEY,
                        order_no TEXT NOT NULL,
                        email TEXT NOT NULL,
                        category TEXT NOT NULL,
                        subject TEXT NOT NULL,
                        message TEXT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'Open',
                        admin_reply TEXT NOT NULL DEFAULT '',
                        created_at REAL NOT NULL,
                        updated_at REAL NOT NULL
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

                    CREATE TABLE IF NOT EXISTS blocked_entities (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        entity_type TEXT NOT NULL,
                        entity_value TEXT NOT NULL,
                        reason TEXT NOT NULL DEFAULT '',
                        blocked_by TEXT NOT NULL DEFAULT '',
                        created_at REAL NOT NULL,
                        UNIQUE (entity_type, entity_value)
                    );

                    CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
                    CREATE INDEX IF NOT EXISTS idx_orders_phone10 ON orders(phone10);
                    CREATE INDEX IF NOT EXISTS idx_orders_ts ON orders(timestamp DESC);
                    CREATE INDEX IF NOT EXISTS idx_order_items_no ON order_items(order_no);
                    CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(email);
                    CREATE INDEX IF NOT EXISTS idx_addresses_email ON user_addresses(email);
                    CREATE INDEX IF NOT EXISTS idx_tickets_email ON support_tickets(email);
                    CREATE INDEX IF NOT EXISTS idx_tickets_order ON support_tickets(order_no);
                    CREATE INDEX IF NOT EXISTS idx_redemptions_code_email ON coupon_redemptions(coupon_code, email);
                    CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(created_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_blocked_lookup ON blocked_entities(entity_type, entity_value);
                    """
                )
                # Graceful column migrations for pre-existing local SQLite databases
                cols_users = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
                if "contact_email" not in cols_users:
                    conn.execute("ALTER TABLE users ADD COLUMN contact_email TEXT NOT NULL DEFAULT ''")
                if "email_verified" not in cols_users:
                    conn.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0")
                if "phone_verified" not in cols_users:
                    conn.execute("ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0")
                cols_orders = {r["name"] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
                if "payment_status" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'COD_PENDING'")
                if "coupon_code" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT ''")
                if "discount_num" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN discount_num INTEGER NOT NULL DEFAULT 0")
                if "tran_id" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN tran_id TEXT NOT NULL DEFAULT ''")
                if "val_id" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN val_id TEXT NOT NULL DEFAULT ''")
                if "bank_tran_id" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN bank_tran_id TEXT NOT NULL DEFAULT ''")
                if "card_type" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN card_type TEXT NOT NULL DEFAULT ''")
                if "paid_at" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN paid_at REAL NOT NULL DEFAULT 0")
                if "risk_score" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN risk_score INTEGER NOT NULL DEFAULT 0")
                if "risk_flags" not in cols_orders:
                    conn.execute("ALTER TABLE orders ADD COLUMN risk_flags TEXT NOT NULL DEFAULT ''")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_tran_id ON orders(tran_id)")
                cols_sess = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()}
                if "token_hash" not in cols_sess and "token" in cols_sess:
                    conn.execute("DROP TABLE sessions")
                    conn.execute(
                        """
                        CREATE TABLE sessions (
                            token_hash TEXT PRIMARY KEY,
                            email TEXT NOT NULL,
                            is_admin INTEGER NOT NULL DEFAULT 0,
                            admin_role TEXT NOT NULL DEFAULT '',
                            actor_name TEXT NOT NULL DEFAULT '',
                            ip_addr TEXT NOT NULL DEFAULT '',
                            user_agent TEXT NOT NULL DEFAULT '',
                            created_at REAL NOT NULL,
                            expires_at REAL NOT NULL
                        )
                        """
                    )
                else:
                    if "admin_role" not in cols_sess:
                        conn.execute("ALTER TABLE sessions ADD COLUMN admin_role TEXT NOT NULL DEFAULT ''")
                    if "actor_name" not in cols_sess:
                        conn.execute("ALTER TABLE sessions ADD COLUMN actor_name TEXT NOT NULL DEFAULT ''")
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

    def verify_and_consume_otp(
        self,
        purpose: str,
        email: str,
        expected_hash: str = "",
        verify_fn=None,
        max_attempts: int = 3,
    ) -> dict:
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
                return {"ok": False, "expired": True, "error": "Verification code expired (1 minute limit). Click Resend."}
            cur_attempts = int(row["attempts"])
            if cur_attempts >= max_attempts:
                cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
                return {"ok": False, "expired": True, "error": f"Too many incorrect attempts (max {max_attempts}). Please click Resend."}
            stored = str(row["code_hash"])
            matched = bool(verify_fn(stored)) if callable(verify_fn) else hmac.compare_digest(stored, str(expected_hash or ""))
            if not matched:
                new_attempts = cur_attempts + 1
                if new_attempts >= max_attempts:
                    cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
                    return {"ok": False, "expired": True, "attempts": new_attempts, "error": f"Too many incorrect attempts (max {max_attempts}). Please click Resend."}
                cur.execute(
                    "UPDATE otp_challenges SET attempts = attempts + 1 WHERE purpose = %s AND email = %s",
                    (purpose, email),
                )
                rem = max_attempts - new_attempts
                return {"ok": False, "expired": False, "attempts": new_attempts, "attemptsLeft": rem, "error": f"Incorrect verification code ({rem} attempt{'s' if rem != 1 else ''} left)."}

            # Atomic single-use deletion inside transaction
            cur.execute("DELETE FROM otp_challenges WHERE purpose = %s AND email = %s", (purpose, email))
            return {"ok": True}

    def _bool(self, val: Any) -> Any:
        return bool(val) if self.is_postgres else (1 if val else 0)

    def seed_inventory(self, catalog: dict) -> None:
        if not catalog:
            return
        now_s = time.time()
        with self._conn(auth_system=True) as cur:
            for handle, obj in catalog.items():
                cur.execute(
                    """
                    INSERT INTO product_inventory (handle, title, price_num, stock_qty, low_stock_threshold, is_active, updated_at)
                    VALUES (%s, %s, %s, 25, 5, %s, %s)
                    ON CONFLICT (handle) DO NOTHING
                    """,
                    (handle, str(obj.get("title", handle)), int(obj.get("price_num", 0)), self._bool(True), now_s),
                )

    def get_catalog_availability(self) -> Dict[str, dict]:
        with self._conn() as cur:
            cur.execute("SELECT handle, stock_qty, low_stock_threshold, is_active FROM product_inventory ORDER BY handle ASC")
            rows = cur.fetchall()
        return {
            r["handle"]: {
                "stockQty": int(r["stock_qty"]),
                "lowStock": int(r["stock_qty"]) <= int(r["low_stock_threshold"]),
                "inStock": bool(r["is_active"]) and int(r["stock_qty"]) > 0,
            }
            for r in rows
        }

    def list_admin_inventory(self) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM product_inventory ORDER BY title ASC")
            rows = cur.fetchall()
        return [
            {
                "handle": r["handle"],
                "title": r["title"],
                "priceNum": int(r["price_num"]),
                "stockQty": int(r["stock_qty"]),
                "lowStockThreshold": int(r["low_stock_threshold"]),
                "isActive": bool(r["is_active"]),
                "updatedAt": float(r["updated_at"]),
            }
            for r in rows
        ]

    def admin_update_inventory(self, handle: str, stock_qty: int, is_active: Optional[bool] = None) -> Optional[dict]:
        now_s = time.time()
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM product_inventory WHERE handle = %s", (handle,))
            row = cur.fetchone()
            if not row:
                return None
            new_active = bool(row["is_active"]) if is_active is None else bool(is_active)
            cur.execute(
                "UPDATE product_inventory SET stock_qty = %s, is_active = %s, updated_at = %s WHERE handle = %s",
                (max(0, int(stock_qty)), self._bool(new_active), now_s, handle),
            )
            cur.execute("SELECT * FROM product_inventory WHERE handle = %s", (handle,))
            updated = cur.fetchone()
        return {
            "handle": updated["handle"],
            "title": updated["title"],
            "priceNum": int(updated["price_num"]),
            "stockQty": int(updated["stock_qty"]),
            "lowStockThreshold": int(updated["low_stock_threshold"]),
            "isActive": bool(updated["is_active"]),
            "updatedAt": float(updated["updated_at"]),
        }

    # ---------------- Coupons & Promos ----------------
    def _evaluate_coupon_row(self, cur, code: str, subtotal_num: int, email: str, lock: bool = False) -> dict:
        c_upper = code.strip().upper()
        lock_sql = " FOR UPDATE" if (lock and self.is_postgres) else ""
        cur.execute(f"SELECT * FROM coupons WHERE code = %s{lock_sql}", (c_upper,))
        c = cur.fetchone()
        if not c or not bool(c["active"]):
            raise DomainError("Promo code is invalid or inactive.", 400)
        exp = float(c["expires_at"] or 0)
        if exp > 0 and time.time() > exp:
            raise DomainError("Promo code has expired.", 400)
        min_spend = int(c["min_spend"] or 0)
        if subtotal_num < min_spend:
            raise DomainError(f"Minimum subtotal of Tk {min_spend:,} required for {c_upper}.", 400)
        if int(c["used_count"]) >= int(c["max_global_uses"]):
            raise DomainError("Promo code usage limit reached.", 400)
        if email:
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM coupon_redemptions WHERE coupon_code = %s AND email = %s",
                (c_upper, email.lower()),
            )
            used_by_user = int(cur.fetchone()["cnt"])
            if used_by_user >= int(c["max_per_user"]):
                raise DomainError("You have already reached the usage limit for this promo code.", 400)

        dtype = str(c["discount_type"]).upper()
        dval = int(c["discount_value"])
        if dtype == "PERCENT":
            disc = min(subtotal_num, max(0, (subtotal_num * min(100, dval)) // 100))
        else:
            disc = min(subtotal_num, max(0, dval))
        return {
            "code": c_upper,
            "discountType": dtype,
            "discountValue": dval,
            "discountNum": disc,
            "minSpend": min_spend,
        }

    def preview_coupon(self, code: str, subtotal_num: int, email: str) -> dict:
        with self._conn(user_email=email, auth_system=True) as cur:
            return self._evaluate_coupon_row(cur, code, subtotal_num, email, lock=False)

    def list_admin_coupons(self) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM coupons ORDER BY created_at DESC")
            rows = cur.fetchall()
        return [
            {
                "code": r["code"],
                "discountType": r["discount_type"],
                "discountValue": int(r["discount_value"]),
                "minSpend": int(r["min_spend"]),
                "maxGlobalUses": int(r["max_global_uses"]),
                "maxPerUser": int(r["max_per_user"]),
                "usedCount": int(r["used_count"]),
                "expiresAt": float(r["expires_at"] or 0),
                "active": bool(r["active"]),
                "createdAt": float(r["created_at"]),
            }
            for r in rows
        ]

    def admin_create_coupon(self, data: dict) -> dict:
        now_s = time.time()
        with self._conn(is_admin=True) as cur:
            cur.execute(
                """
                INSERT INTO coupons (code, discount_type, discount_value, min_spend, max_global_uses, max_per_user, used_count, expires_at, active, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, 0, %s, %s, %s)
                ON CONFLICT (code) DO UPDATE SET
                    discount_type = EXCLUDED.discount_type,
                    discount_value = EXCLUDED.discount_value,
                    min_spend = EXCLUDED.min_spend,
                    max_global_uses = EXCLUDED.max_global_uses,
                    max_per_user = EXCLUDED.max_per_user,
                    expires_at = EXCLUDED.expires_at,
                    active = EXCLUDED.active
                """,
                (
                    data["code"],
                    data["discountType"],
                    data["discountValue"],
                    data["minSpend"],
                    data["maxGlobalUses"],
                    data["maxPerUser"],
                    data["expiresAt"],
                    self._bool(data["active"]),
                    now_s,
                ),
            )
            cur.execute("SELECT * FROM coupons WHERE code = %s", (data["code"],))
            r = cur.fetchone()
        return {
            "code": r["code"],
            "discountType": r["discount_type"],
            "discountValue": int(r["discount_value"]),
            "minSpend": int(r["min_spend"]),
            "maxGlobalUses": int(r["max_global_uses"]),
            "maxPerUser": int(r["max_per_user"]),
            "usedCount": int(r["used_count"]),
            "expiresAt": float(r["expires_at"] or 0),
            "active": bool(r["active"]),
            "createdAt": float(r["created_at"]),
        }

    def admin_toggle_coupon(self, code: str, active: bool) -> Optional[dict]:
        c_upper = code.strip().upper()
        with self._conn(is_admin=True) as cur:
            cur.execute("UPDATE coupons SET active = %s WHERE code = %s", (self._bool(active), c_upper))
            if cur.rowcount == 0:
                return None
            cur.execute("SELECT * FROM coupons WHERE code = %s", (c_upper,))
            r = cur.fetchone()
        return {
            "code": r["code"],
            "discountType": r["discount_type"],
            "discountValue": int(r["discount_value"]),
            "minSpend": int(r["min_spend"]),
            "maxGlobalUses": int(r["max_global_uses"]),
            "maxPerUser": int(r["max_per_user"]),
            "usedCount": int(r["used_count"]),
            "expiresAt": float(r["expires_at"] or 0),
            "active": bool(r["active"]),
            "createdAt": float(r["created_at"]),
        }

    # ---------------- Admin Staff & RBAC ----------------
    def create_or_update_admin_user(self, staff_id: str, display_name: str, role: str, passcode_hash: str, totp_secret: str = "") -> dict:
        now_s = time.time()
        sid = staff_id.strip().lower()
        with self._conn(is_admin=True) as cur:
            cur.execute(
                """
                INSERT INTO admin_users (staff_id, display_name, role, passcode_hash, totp_secret, active, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (staff_id) DO UPDATE SET
                    display_name = EXCLUDED.display_name,
                    role = EXCLUDED.role,
                    passcode_hash = EXCLUDED.passcode_hash,
                    totp_secret = EXCLUDED.totp_secret,
                    active = EXCLUDED.active
                """,
                (sid, display_name, role, passcode_hash, totp_secret, self._bool(True), now_s),
            )
            cur.execute("SELECT staff_id, display_name, role, totp_secret, active, created_at FROM admin_users WHERE staff_id = %s", (sid,))
            r = cur.fetchone()
        return {
            "staffId": r["staff_id"],
            "displayName": r["display_name"],
            "role": r["role"],
            "totpEnabled": bool(r["totp_secret"]),
            "active": bool(r["active"]),
            "createdAt": float(r["created_at"]),
        }

    def get_admin_user(self, staff_id: str) -> Optional[dict]:
        sid = staff_id.strip().lower()
        with self._conn(auth_system=True) as cur:
            cur.execute("SELECT * FROM admin_users WHERE staff_id = %s", (sid,))
            r = cur.fetchone()
            return dict(r) if r else None

    def list_admin_users(self) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT staff_id, display_name, role, totp_secret, active, created_at FROM admin_users ORDER BY created_at ASC")
            rows = cur.fetchall()
        return [
            {
                "staffId": r["staff_id"],
                "displayName": r["display_name"],
                "role": r["role"],
                "totpEnabled": bool(r["totp_secret"]),
                "active": bool(r["active"]),
                "createdAt": float(r["created_at"]),
            }
            for r in rows
        ]

    # ---------------- Sessions & Users ----------------
    def create_user_and_session(
        self, email: str, token_hash: str, ttl_sec: int, ip_addr: str, user_agent: str
    ) -> dict:
        now_s = time.time()
        now_ms = int(now_s * 1000)
        is_phone = email.startswith("phone:")
        p10 = email.replace("phone:", "").replace("+880", "") if is_phone else ""
        contact_em = "" if is_phone else email
        with self._conn(user_email=email, user_phone10=p10, auth_system=True) as cur:
            cur.execute(
                """
                INSERT INTO users (email, contact_email, phone10, email_verified, phone_verified, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (email) DO NOTHING
                """,
                (email, contact_em, p10, self._bool(not is_phone), self._bool(is_phone), now_ms, now_ms),
            )
            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, admin_role, actor_name, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, '', %s, %s, %s, %s, %s)
                """,
                (token_hash, email, self._bool(False), email, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )
            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            u = dict(cur.fetchone())
        return self._format_user(u)

    def create_or_login_otp_session(
        self,
        channel: str,
        target_key: str,
        phone10: str,
        token_hash: str,
        ttl_sec: int,
        ip_addr: str,
        user_agent: str,
    ) -> dict:
        now_s = time.time()
        now_ms = int(now_s * 1000)
        with self._conn(user_email=target_key, user_phone10=phone10, auth_system=True) as cur:
            if channel == "phone":
                cur.execute(
                    "SELECT * FROM users WHERE phone10 = %s AND phone_verified = %s ORDER BY created_at ASC LIMIT 1",
                    (phone10, self._bool(True)),
                )
                existing = cur.fetchone()
                if existing:
                    account_key = existing["email"]
                else:
                    account_key = target_key
                    cur.execute(
                        """
                        INSERT INTO users (email, contact_email, phone10, email_verified, phone_verified, created_at, updated_at)
                        VALUES (%s, '', %s, %s, %s, %s, %s)
                        ON CONFLICT (email) DO UPDATE SET
                            phone10 = EXCLUDED.phone10,
                            phone_verified = EXCLUDED.phone_verified,
                            updated_at = EXCLUDED.updated_at
                        """,
                        (account_key, phone10, self._bool(False), self._bool(True), now_ms, now_ms),
                    )
            else:
                em = target_key.lower()
                cur.execute(
                    "SELECT * FROM users WHERE (email = %s OR (contact_email = %s AND email_verified = %s)) ORDER BY created_at ASC LIMIT 1",
                    (em, em, self._bool(True)),
                )
                existing = cur.fetchone()
                if existing:
                    account_key = existing["email"]
                    cur.execute(
                        "UPDATE users SET contact_email = %s, email_verified = %s, updated_at = %s WHERE email = %s",
                        (em, self._bool(True), now_ms, account_key),
                    )
                else:
                    account_key = em
                    cur.execute(
                        """
                        INSERT INTO users (email, contact_email, phone10, email_verified, phone_verified, created_at, updated_at)
                        VALUES (%s, %s, '', %s, %s, %s, %s)
                        ON CONFLICT (email) DO UPDATE SET
                            contact_email = EXCLUDED.contact_email,
                            email_verified = EXCLUDED.email_verified,
                            updated_at = EXCLUDED.updated_at
                        """,
                        (account_key, em, self._bool(True), self._bool(False), now_ms, now_ms),
                    )

            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, admin_role, actor_name, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, '', %s, %s, %s, %s, %s)
                """,
                (token_hash, account_key, self._bool(False), account_key, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )
            cur.execute("SELECT * FROM users WHERE email = %s", (account_key,))
            u = dict(cur.fetchone())
        return self._format_user(u)

    def create_or_login_google_session(
        self,
        email: str,
        full_name: str,
        token_hash: str,
        ttl_sec: int,
        ip_addr: str,
        user_agent: str,
    ) -> dict:
        now_s = time.time()
        now_ms = int(now_s * 1000)
        em = email.strip().lower()
        clean_name = str(full_name or "").strip()[:80]
        with self._conn(user_email=em, auth_system=True) as cur:
            cur.execute(
                "SELECT * FROM users WHERE (email = %s OR (contact_email = %s AND email_verified = %s)) ORDER BY created_at ASC LIMIT 1",
                (em, em, self._bool(True)),
            )
            existing = cur.fetchone()
            if existing:
                account_key = existing["email"]
                cur.execute(
                    """
                    UPDATE users SET
                        contact_email = CASE WHEN contact_email = '' THEN %s ELSE contact_email END,
                        full_name = CASE WHEN full_name = '' THEN %s ELSE full_name END,
                        email_verified = %s,
                        updated_at = %s
                    WHERE email = %s
                    """,
                    (em, clean_name, self._bool(True), now_ms, account_key),
                )
            else:
                account_key = em
                cur.execute(
                    """
                    INSERT INTO users (email, contact_email, full_name, phone10, email_verified, phone_verified, created_at, updated_at)
                    VALUES (%s, %s, %s, '', %s, %s, %s, %s)
                    ON CONFLICT (email) DO UPDATE SET
                        email_verified = EXCLUDED.email_verified,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (account_key, em, clean_name, self._bool(True), self._bool(False), now_ms, now_ms),
                )
            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, admin_role, actor_name, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, '', %s, %s, %s, %s, %s)
                """,
                (token_hash, account_key, self._bool(False), account_key, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )
            cur.execute("SELECT * FROM users WHERE email = %s", (account_key,))
            u = dict(cur.fetchone())
        return self._format_user(u)

    def link_verified_identifier(self, account_key: str, channel: str, value: str) -> dict:
        now_ms = int(time.time() * 1000)
        with self._conn(user_email=account_key, auth_system=True) as cur:
            if channel == "phone":
                cur.execute(
                    "SELECT email FROM users WHERE phone10 = %s AND phone_verified = %s AND email <> %s LIMIT 1",
                    (value, self._bool(True), account_key),
                )
                if cur.fetchone():
                    raise DomainError("This phone number is already verified on another URBAIN account.", 409)
                cur.execute(
                    "UPDATE users SET phone10 = %s, phone_verified = %s, updated_at = %s WHERE email = %s",
                    (value, self._bool(True), now_ms, account_key),
                )
            else:
                em = value.lower()
                cur.execute(
                    "SELECT email FROM users WHERE (email = %s OR (contact_email = %s AND email_verified = %s)) AND email <> %s LIMIT 1",
                    (em, em, self._bool(True), account_key),
                )
                if cur.fetchone():
                    raise DomainError("This email address is already verified on another URBAIN account.", 409)
                cur.execute(
                    "UPDATE users SET contact_email = %s, email_verified = %s, updated_at = %s WHERE email = %s",
                    (em, self._bool(True), now_ms, account_key),
                )
            cur.execute("SELECT * FROM users WHERE email = %s", (account_key,))
            row = cur.fetchone()
            if not row:
                raise DomainError("Account not found.", 404)
            return self._format_user(dict(row))

    def create_admin_session(
        self, token_hash: str, ttl_sec: int, ip_addr: str, user_agent: str, role: str = "SUPER_ADMIN", actor_name: str = "admin@urbain"
    ) -> None:
        now_s = time.time()
        with self._conn(is_admin=True, auth_system=True) as cur:
            cur.execute(
                """
                INSERT INTO sessions (token_hash, email, is_admin, admin_role, actor_name, ip_addr, user_agent, created_at, expires_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (token_hash, actor_name, self._bool(True), role, actor_name, ip_addr[:64], user_agent[:200], now_s, now_s + ttl_sec),
            )

    def get_session(self, token_hash: str, require_admin: bool = False) -> Optional[dict]:
        with self._conn(auth_system=True) as cur:
            cur.execute(
                "SELECT token_hash, email, is_admin, admin_role, actor_name, expires_at FROM sessions WHERE token_hash = %s",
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
                "admin_role": (row["admin_role"] or ("SUPER_ADMIN" if is_admin else "")),
                "actor_name": (row["actor_name"] or row["email"]),
                "expires_at": float(row["expires_at"]),
            }

    def list_user_sessions(self, email: str, current_token_hash: str) -> List[dict]:
        now_s = time.time()
        with self._conn(user_email=email) as cur:
            cur.execute(
                "SELECT token_hash, ip_addr, user_agent, created_at, expires_at FROM sessions WHERE email = %s AND is_admin = %s AND expires_at > %s ORDER BY created_at DESC",
                (email, self._bool(False), now_s),
            )
            rows = cur.fetchall()
        out = []
        for r in rows:
            th = str(r["token_hash"])
            out.append({
                "sessionId": th[:12],
                "isCurrent": hmac.compare_digest(th, current_token_hash),
                "ipMasked": self._mask_ip(str(r["ip_addr"] or "")),
                "deviceLabel": self._summarize_ua(str(r["user_agent"] or "")),
                "createdAt": float(r["created_at"]),
                "expiresAt": float(r["expires_at"]),
            })
        return out

    def revoke_other_sessions(self, email: str, current_token_hash: str) -> List[str]:
        with self._conn(user_email=email, auth_system=True) as cur:
            cur.execute(
                "SELECT token_hash FROM sessions WHERE email = %s AND is_admin = %s AND token_hash <> %s",
                (email, self._bool(False), current_token_hash),
            )
            to_revoke = [str(r["token_hash"]) for r in cur.fetchall()]
            if to_revoke:
                cur.execute(
                    "DELETE FROM sessions WHERE email = %s AND is_admin = %s AND token_hash <> %s",
                    (email, self._bool(False), current_token_hash),
                )
        return to_revoke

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
            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            existing = cur.fetchone()
            if not existing:
                return None
            cur_p10 = str(existing["phone10"] or "")
            cur_pv = bool(existing["phone_verified"])
            new_p10 = fields["phone10"]
            if email.startswith("phone:") and new_p10 != cur_p10:
                raise DomainError("Changing your primary verified mobile number requires OTP verification.", 400)
            keep_pv = cur_pv and (new_p10 == cur_p10) and bool(new_p10)
            cur.execute(
                """
                UPDATE users SET
                    full_name = %s, phone10 = %s, phone_verified = %s, district = %s, area = %s, address = %s, updated_at = %s
                WHERE email = %s
                """,
                (
                    fields["fullName"],
                    new_p10,
                    self._bool(keep_pv),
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
            cur.execute("DELETE FROM user_addresses WHERE email = %s", (email,))
            cur.execute("DELETE FROM support_tickets WHERE email = %s", (email,))
            cur.execute("DELETE FROM users WHERE email = %s", (email,))
            cur.execute("DELETE FROM sessions WHERE email = %s", (email,))

    # ---------------- Saved Addresses ----------------
    def list_user_addresses(self, email: str) -> List[dict]:
        with self._conn(user_email=email) as cur:
            cur.execute(
                "SELECT * FROM user_addresses WHERE email = %s ORDER BY is_default DESC, created_at DESC",
                (email,),
            )
            rows = cur.fetchall()
        return [self._format_address(dict(r)) for r in rows]

    def create_user_address(self, email: str, data: dict) -> dict:
        now_s = time.time()
        with self._conn(user_email=email) as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM user_addresses WHERE email = %s", (email,))
            cnt = int(cur.fetchone()["cnt"])
            if cnt >= 10:
                raise DomainError("Maximum 10 saved addresses allowed.", 400)
            make_def = bool(data.get("isDefault")) or cnt == 0
            if make_def:
                cur.execute("UPDATE user_addresses SET is_default = %s WHERE email = %s", (self._bool(False), email))
            ret_sql = " RETURNING id" if self.is_postgres else ""
            cur.execute(
                f"""
                INSERT INTO user_addresses (email, label, recipient_name, phone10, district, area, street_address, postal_code, is_default, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s){ret_sql}
                """,
                (
                    email,
                    data["label"],
                    data["recipientName"],
                    data["phone10"],
                    data["district"],
                    data["area"],
                    data["streetAddress"],
                    data["postalCode"],
                    self._bool(make_def),
                    now_s,
                ),
            )
            new_id = int(cur.fetchone()["id"]) if self.is_postgres else int(cur.lastrowid)
            if make_def:
                cur.execute(
                    "UPDATE users SET district = %s, area = %s, address = %s WHERE email = %s",
                    (data["district"], data["area"], data["streetAddress"], email),
                )
            cur.execute("SELECT * FROM user_addresses WHERE id = %s AND email = %s", (new_id, email))
            row = cur.fetchone()
        return self._format_address(dict(row))

    def set_default_address(self, email: str, addr_id: int) -> Optional[dict]:
        with self._conn(user_email=email) as cur:
            cur.execute("SELECT * FROM user_addresses WHERE id = %s AND email = %s", (addr_id, email))
            row = cur.fetchone()
            if not row:
                return None
            cur.execute("UPDATE user_addresses SET is_default = %s WHERE email = %s", (self._bool(False), email))
            cur.execute("UPDATE user_addresses SET is_default = %s WHERE id = %s AND email = %s", (self._bool(True), addr_id, email))
            cur.execute(
                "UPDATE users SET district = %s, area = %s, address = %s WHERE email = %s",
                (row["district"], row["area"], row["street_address"], email),
            )
            cur.execute("SELECT * FROM user_addresses WHERE id = %s AND email = %s", (addr_id, email))
            updated = cur.fetchone()
        return self._format_address(dict(updated))

    def delete_user_address(self, email: str, addr_id: int) -> bool:
        with self._conn(user_email=email) as cur:
            cur.execute("DELETE FROM user_addresses WHERE id = %s AND email = %s", (addr_id, email))
            deleted = cur.rowcount > 0
            if deleted:
                cur.execute("SELECT id FROM user_addresses WHERE email = %s ORDER BY is_default DESC, created_at DESC LIMIT 1", (email,))
                nxt = cur.fetchone()
                if nxt:
                    cur.execute("UPDATE user_addresses SET is_default = %s WHERE id = %s", (self._bool(True), nxt["id"]))
        return deleted

    def _user_order_scope(self, account_key: str) -> tuple:
        """Build zero-IDOR SQL predicate matching only session-verified identifiers."""
        user = self.get_user(account_key)
        verified_p10 = user["phone10"] if (user and user.get("phoneVerified") and user.get("phone10")) else ""
        verified_em = user["email"] if (user and user.get("emailVerified") and user.get("email")) else ""
        clauses = ["email = %s"]
        params: List[Any] = [account_key]
        if verified_em and verified_em != account_key:
            clauses.append("email = %s")
            params.append(verified_em)
        if verified_p10:
            clauses.append("phone10 = %s")
            params.append(verified_p10)
        return account_key, verified_p10, "(" + " OR ".join(clauses) + ")", tuple(params)

    # ---------------- Support & Return Tickets ----------------
    def create_user_ticket(self, email: str, data: dict) -> dict:
        now_s = time.time()
        account_key, verified_p10, scope_sql, scope_params = self._user_order_scope(email)
        order_no = data["orderNo"]
        with self._conn(user_email=account_key, user_phone10=verified_p10) as cur:
            cur.execute(f"SELECT order_no FROM orders WHERE UPPER(order_no) = %s AND {scope_sql}", (order_no.upper(),) + scope_params)
            if not cur.fetchone():
                raise DomainError("Order not found in your account.", 404)
            ticket_no = f"TKT-{100000 + secrets.randbelow(900000)}"
            cur.execute(
                """
                INSERT INTO support_tickets (ticket_no, order_no, email, category, subject, message, status, admin_reply, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, 'Open', '', %s, %s)
                """,
                (ticket_no, order_no, account_key, data["category"], data["subject"], data["message"], now_s, now_s),
            )
            cur.execute("SELECT * FROM support_tickets WHERE ticket_no = %s", (ticket_no,))
            row = cur.fetchone()
        return self._format_ticket(dict(row))

    def list_user_tickets(self, email: str) -> List[dict]:
        with self._conn(user_email=email) as cur:
            cur.execute("SELECT * FROM support_tickets WHERE email = %s ORDER BY created_at DESC", (email,))
            rows = cur.fetchall()
        return [self._format_ticket(dict(r)) for r in rows]

    def list_admin_tickets(self) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM support_tickets ORDER BY updated_at DESC LIMIT 200")
            rows = cur.fetchall()
        return [self._format_ticket(dict(r)) for r in rows]

    def admin_update_ticket(self, ticket_no: str, status: str, admin_reply: str) -> Optional[dict]:
        now_s = time.time()
        t_up = ticket_no.strip().upper()
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM support_tickets WHERE ticket_no = %s", (t_up,))
            if not cur.fetchone():
                return None
            cur.execute(
                "UPDATE support_tickets SET status = %s, admin_reply = %s, updated_at = %s WHERE ticket_no = %s",
                (status, admin_reply, now_s, t_up),
            )
            cur.execute("SELECT * FROM support_tickets WHERE ticket_no = %s", (t_up,))
            row = cur.fetchone()
        return self._format_ticket(dict(row))

    # ---------------- Security Blocklist (Phone / Email / IP) ----------------
    def is_blocked(self, email: str = "", phone10: str = "", ip_addr: str = "") -> Optional[dict]:
        pairs: List[tuple] = []
        em = str(email or "").strip().lower()
        if em and "@" in em:
            pairs.append(("email", em))
        p10 = str(phone10 or "").strip()
        if p10:
            pairs.append(("phone", p10))
        ip_s = str(ip_addr or "").strip()
        if ip_s:
            pairs.append(("ip", ip_s))
        if not pairs:
            return None
        conds = " OR ".join("(entity_type = %s AND entity_value = %s)" for _ in pairs)
        params: List[str] = []
        for et, ev in pairs:
            params.extend((et, ev))
        with self._conn(auth_system=True) as cur:
            cur.execute(f"SELECT id, entity_type, entity_value, reason FROM blocked_entities WHERE {conds} LIMIT 1", tuple(params))
            r = cur.fetchone()
            return dict(r) if r else None

    def list_blocked_entities(self) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT id, entity_type, entity_value, reason, blocked_by, created_at FROM blocked_entities ORDER BY created_at DESC LIMIT 200")
            rows = cur.fetchall()
        return [
            {
                "id": int(r["id"]),
                "entityType": r["entity_type"],
                "entityValue": r["entity_value"],
                "reason": r["reason"],
                "blockedBy": r["blocked_by"],
                "createdAt": float(r["created_at"]),
            }
            for r in rows
        ]

    def add_blocked_entity(self, entity_type: str, entity_value: str, reason: str, blocked_by: str) -> dict:
        now_s = time.time()
        with self._conn(is_admin=True) as cur:
            cur.execute(
                """
                INSERT INTO blocked_entities (entity_type, entity_value, reason, blocked_by, created_at)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (entity_type, entity_value) DO UPDATE SET
                    reason = EXCLUDED.reason,
                    blocked_by = EXCLUDED.blocked_by,
                    created_at = EXCLUDED.created_at
                """,
                (entity_type, entity_value, reason, blocked_by, now_s),
            )
            cur.execute(
                "SELECT id, entity_type, entity_value, reason, blocked_by, created_at FROM blocked_entities WHERE entity_type = %s AND entity_value = %s",
                (entity_type, entity_value),
            )
            r = cur.fetchone()
        return {
            "id": int(r["id"]),
            "entityType": r["entity_type"],
            "entityValue": r["entity_value"],
            "reason": r["reason"],
            "blockedBy": r["blocked_by"],
            "createdAt": float(r["created_at"]),
        }

    def remove_blocked_entity(self, entity_id: int) -> bool:
        with self._conn(is_admin=True) as cur:
            cur.execute("DELETE FROM blocked_entities WHERE id = %s", (entity_id,))
            return cur.rowcount > 0

    # ---------------- Orders ----------------
    def create_order(self, order_data: dict, is_pos: bool) -> dict:
        now_s = time.time()
        now_ms = int(now_s * 1000)
        date_text = time.strftime("%d %b %Y", time.localtime(now_s))
        email_val = order_data["email"]
        p10 = order_data["phone10"]
        account_key = str(order_data.get("account_key") or email_val or (f"phone:+880{p10}" if p10 else "")).strip().lower()
        redemption_actor = account_key or email_val or "pos@urbain"

        with self._conn(user_email=account_key or email_val, user_phone10=p10, is_admin=is_pos, auth_system=True) as cur:
            # 0. Anti-Fake COD Abuse Cap, RTO Blocklist & Deterministic Risk Scoring
            risk_score = 0
            risk_flags: List[str] = []
            if not is_pos and order_data["payment_method"] == "Cash on Delivery (COD)":
                if p10:
                    max_active_cod = max(1, int(os.environ.get("URBAIN_MAX_ACTIVE_COD", "5")))
                    cur.execute(
                        "SELECT COUNT(*) AS cnt FROM orders WHERE phone10 = %s AND payment_method = 'Cash on Delivery (COD)' AND dispatch_stage < 4 AND payment_status NOT IN ('CANCELLED', 'REFUNDED')",
                        (p10,),
                    )
                    active_cod_cnt = int(cur.fetchone()["cnt"])
                    if active_cod_cnt >= max_active_cod:
                        raise DomainError(
                            "Maximum active Cash-on-Delivery orders reached for this mobile number. Please complete existing deliveries or pay online.",
                            429,
                        )
                    day_ago_ms = now_ms - 86_400_000
                    cur.execute(
                        "SELECT COUNT(*) AS cnt FROM orders WHERE phone10 = %s AND payment_method = 'Cash on Delivery (COD)' AND timestamp >= %s AND dispatch_stage < 4",
                        (p10, day_ago_ms),
                    )
                    if int(cur.fetchone()["cnt"]) >= 1:
                        risk_score += 35
                        risk_flags.append("REPEAT_COD_24H")

                # Prior RTO / Cancelled History check across phone or email
                rto_clauses: List[str] = []
                rto_params: List[Any] = []
                if p10:
                    rto_clauses.append("phone10 = %s")
                    rto_params.append(p10)
                if email_val:
                    rto_clauses.append("email = %s")
                    rto_params.append(email_val)
                if rto_clauses:
                    cur.execute(
                        f"SELECT COUNT(*) AS cnt FROM orders WHERE ({' OR '.join(rto_clauses)}) AND payment_status IN ('CANCELLED', 'REFUNDED')",
                        tuple(rto_params),
                    )
                    prior_rto = int(cur.fetchone()["cnt"])
                    rto_block = max(1, int(os.environ.get("URBAIN_RTO_BLOCK_COUNT", "2")))
                    if prior_rto >= rto_block:
                        raise DomainError(
                            "Cash on Delivery is unavailable for this account due to prior cancelled/unfulfilled orders. Please pay online or choose Store Pickup.",
                            403,
                        )
                    if prior_rto >= 1:
                        risk_score += 45
                        risk_flags.append("PRIOR_RTO_HISTORY")

                est_total = int(order_data["subtotal_num"]) + int(order_data["shipping_fee"])
                if est_total >= 10000:
                    risk_score += 40
                    risk_flags.append("HIGH_VALUE_COD")
                if est_total >= 8000 and not account_key.startswith("phone:"):
                    cur.execute("SELECT phone_verified FROM users WHERE email = %s", (account_key,))
                    urow = cur.fetchone()
                    if not (urow and bool(urow["phone_verified"])):
                        risk_score += 20
                        risk_flags.append("UNVERIFIED_PHONE_COD")

                risk_score = min(100, risk_score)
                cod_block_score = max(50, int(os.environ.get("URBAIN_COD_BLOCK_SCORE", "90")))
                if risk_score >= cod_block_score:
                    raise DomainError(
                        "High-risk Cash on Delivery order rejected. Please verify your phone number or pay via SSLCommerz / Studio Pickup.",
                        403,
                    )

            # 1. Atomic stock check & decrement (sorted row locks eliminate AB-BA flash-sale deadlocks)
            lock_suffix = " FOR UPDATE" if self.is_postgres else ""
            for vit in sorted(order_data["items"], key=lambda it: str(it.get("handle") or "")):
                cur.execute(f"SELECT stock_qty, is_active FROM product_inventory WHERE handle = %s{lock_suffix}", (vit["handle"],))
                inv_row = cur.fetchone()
                if inv_row is not None:
                    if not bool(inv_row["is_active"]):
                        raise DomainError(f"{vit['title']} is currently unavailable.", 409)
                    cur.execute(
                        "UPDATE product_inventory SET stock_qty = stock_qty - %s, updated_at = %s WHERE handle = %s AND is_active = %s AND stock_qty >= %s",
                        (vit["qty"], now_s, vit["handle"], self._bool(True), vit["qty"]),
                    )
                    if cur.rowcount != 1:
                        raise DomainError(f"Insufficient stock for {vit['title']}.", 409)

            # 2. Atomic coupon evaluation & reservation
            coupon_code = ""
            discount_num = 0
            req_coupon = str(order_data.get("coupon_code") or "").strip().upper()
            if req_coupon:
                eval_res = self._evaluate_coupon_row(cur, req_coupon, int(order_data["subtotal_num"]), redemption_actor, lock=True)
                coupon_code = eval_res["code"]
                discount_num = int(eval_res["discountNum"])
                cur.execute(
                    "UPDATE coupons SET used_count = used_count + 1 WHERE code = %s AND used_count < max_global_uses",
                    (coupon_code,),
                )
                if cur.rowcount != 1:
                    raise DomainError("Promo code usage limit reached.", 409)

            subtotal_num = int(order_data["subtotal_num"])
            shipping_fee = int(order_data["shipping_fee"])
            total_num = max(0, subtotal_num - discount_num) + shipping_fee

            order_no = self._pick_unique_order_no(cur, order_data.get("order_no_candidate", ""))
            tran_id_val = str(order_data.get("tran_id") or "").strip()
            dispatched_val = self._bool(order_data["dispatched"])
            cur.execute(
                """
                INSERT INTO orders (
                    order_no, timestamp, date_text, channel, status, dispatch_stage, dispatched,
                    courier_note, shipping_zone, shipping_fee, subtotal_num, coupon_code, discount_num, total_num, eta_text,
                    customer_name, phone10, email, city, delivery_address, billing_address, payment_method, payment_status,
                    tran_id, risk_score, risk_flags
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, '', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    order_no, now_ms, date_text, order_data["channel"], order_data["status"],
                    order_data["dispatch_stage"], dispatched_val, order_data["shipping_zone"],
                    shipping_fee, subtotal_num, coupon_code, discount_num, total_num,
                    order_data["eta_text"], order_data["customer_name"], p10, email_val,
                    order_data["city"], order_data["delivery_address"], order_data["billing_address"],
                    order_data["payment_method"], order_data["payment_status"], tran_id_val, risk_score, ",".join(risk_flags),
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

            if coupon_code:
                cur.execute(
                    "INSERT INTO coupon_redemptions (coupon_code, email, order_no, discount_num, created_at) VALUES (%s, %s, %s, %s, %s)",
                    (coupon_code, redemption_actor, order_no, discount_num, now_s),
                )

            profile_key = account_key if (account_key and not is_pos) else (email_val if email_val and "@" in email_val else "")
            if profile_key:
                cur.execute(
                    "INSERT INTO users (email, contact_email, created_at, updated_at) VALUES (%s, %s, %s, %s) ON CONFLICT (email) DO NOTHING",
                    (profile_key, email_val if "@" in profile_key else "", now_ms, now_ms),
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
                        profile_key,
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

    def get_order_by_tran_id(self, tran_id: str) -> Optional[dict]:
        tid = str(tran_id or "").strip()
        if not tid:
            return None
        with self._conn(auth_system=True) as cur:
            cur.execute("SELECT * FROM orders WHERE tran_id = %s", (tid,))
            row = cur.fetchone()
            return self._serialize_order(cur, dict(row), mask_pii=False) if row else None

    def mark_sslcommerz_paid(self, tran_id: str, val_id: str, bank_tran_id: str, card_type: str) -> dict:
        """Atomically settle a PENDING_PAYMENT order as PAID (strictly idempotent on IPN retries)."""
        tid = str(tran_id or "").strip()
        if not tid:
            raise DomainError("Missing transaction ID.", 400)
        now_s = time.time()
        with self._conn(is_admin=True, auth_system=True) as cur:
            lock_sql = "SELECT * FROM orders WHERE tran_id = %s FOR UPDATE" if self.is_postgres else "SELECT * FROM orders WHERE tran_id = %s"
            cur.execute(lock_sql, (tid,))
            row = cur.fetchone()
            if not row:
                raise DomainError("Transaction order not found.", 404)
            cur_status = str(row["payment_status"] or "")
            if cur_status == "PAID":
                return {"ok": True, "alreadyPaid": True, "order": self._serialize_order(cur, dict(row), mask_pii=False)}
            if cur_status not in ("PENDING_PAYMENT", "SSLCOMMERZ_PENDING"):
                raise DomainError(f"Order cannot be settled from state {cur_status}.", 409)
            cur.execute(
                """
                UPDATE orders
                SET payment_status = 'PAID',
                    status = 'Order Confirmed (Online Paid)',
                    dispatch_stage = 2,
                    val_id = %s,
                    bank_tran_id = %s,
                    card_type = %s,
                    paid_at = %s
                WHERE tran_id = %s AND payment_status IN ('PENDING_PAYMENT', 'SSLCOMMERZ_PENDING')
                """,
                (str(val_id or "")[:80], str(bank_tran_id or "")[:80], str(card_type or "")[:80], now_s, tid),
            )
            if cur.rowcount != 1:
                cur.execute("SELECT * FROM orders WHERE tran_id = %s", (tid,))
                latest = cur.fetchone()
                if latest and str(latest["payment_status"] or "") == "PAID":
                    return {"ok": True, "alreadyPaid": True, "order": self._serialize_order(cur, dict(latest), mask_pii=False)}
                raise DomainError("Concurrent payment settlement conflict.", 409)
            cur.execute("SELECT * FROM orders WHERE tran_id = %s", (tid,))
            updated = dict(cur.fetchone())
            return {"ok": True, "alreadyPaid": False, "order": self._serialize_order(cur, updated, mask_pii=False)}

    def release_sslcommerz_pending_order(self, tran_id: str, final_status: str = "PAYMENT_CANCELLED") -> Optional[dict]:
        """Atomically mark unpaid SSLCommerz order cancelled/failed and restore stock + coupon hold."""
        tid = str(tran_id or "").strip()
        if not tid:
            return None
        safe_status = "PAYMENT_FAILED" if final_status == "PAYMENT_FAILED" else "PAYMENT_CANCELLED"
        human_status = "Payment Failed" if safe_status == "PAYMENT_FAILED" else "Payment Cancelled"
        with self._conn(is_admin=True, auth_system=True) as cur:
            lock_sql = "SELECT * FROM orders WHERE tran_id = %s FOR UPDATE" if self.is_postgres else "SELECT * FROM orders WHERE tran_id = %s"
            cur.execute(lock_sql, (tid,))
            row = cur.fetchone()
            if not row:
                return None
            if str(row["payment_status"] or "") not in ("PENDING_PAYMENT", "SSLCOMMERZ_PENDING"):
                return self._serialize_order(cur, dict(row), mask_pii=False)

            order_no = row["order_no"]
            cur.execute("SELECT handle, qty FROM order_items WHERE order_no = %s", (order_no,))
            for it in cur.fetchall():
                if it["handle"]:
                    cur.execute(
                        "UPDATE product_inventory SET stock_qty = stock_qty + %s WHERE handle = %s",
                        (int(it["qty"]), it["handle"]),
                    )
            ccode = str(row["coupon_code"] or "").strip().upper()
            if ccode:
                cur.execute(
                    "UPDATE coupons SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = %s",
                    (ccode,),
                )
                cur.execute("DELETE FROM coupon_redemptions WHERE order_no = %s AND coupon_code = %s", (order_no, ccode))

            cur.execute(
                "UPDATE orders SET payment_status = %s, status = %s, dispatch_stage = 1 WHERE tran_id = %s AND payment_status IN ('PENDING_PAYMENT', 'SSLCOMMERZ_PENDING')",
                (safe_status, human_status, tid),
            )
            cur.execute("SELECT * FROM orders WHERE tran_id = %s", (tid,))
            updated = cur.fetchone()
            return self._serialize_order(cur, dict(updated), mask_pii=False) if updated else None

    def get_user_order_by_no(self, email: str, order_no: str) -> Optional[dict]:
        account_key, verified_p10, scope_sql, scope_params = self._user_order_scope(email)
        with self._conn(user_email=account_key, user_phone10=verified_p10) as cur:
            cur.execute(
                f"SELECT * FROM orders WHERE UPPER(order_no) = %s AND {scope_sql}",
                (order_no.upper(),) + scope_params,
            )
            row = cur.fetchone()
            return self._serialize_order(cur, dict(row), mask_pii=False) if row else None

    def get_user_orders(self, email: str, cutoff_ms: int, channel: str = "all") -> List[dict]:
        account_key, verified_p10, scope_sql, scope_params = self._user_order_scope(email)
        with self._conn(user_email=account_key, user_phone10=verified_p10) as cur:
            cur.execute(
                f"SELECT * FROM orders WHERE timestamp >= %s AND {scope_sql} ORDER BY timestamp DESC",
                (cutoff_ms,) + scope_params,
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
            orders = [self._serialize_order(cur, dict(r), mask_pii=False) for r in rows]
        self._annotate_fraud_flags(orders)
        return orders

    def admin_update_order(
        self, order_no: str, stage: int, status_txt: str, courier_note: str, payment_status: Optional[str] = None
    ) -> Optional[dict]:
        dispatched_val = self._bool(stage >= 3)
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM orders WHERE order_no = %s", (order_no,))
            existing = cur.fetchone()
            if not existing:
                return None
            new_pay_status = payment_status if payment_status else existing["payment_status"]
            cur.execute(
                "UPDATE orders SET dispatch_stage = %s, dispatched = %s, status = %s, courier_note = %s, payment_status = %s WHERE order_no = %s",
                (stage, dispatched_val, status_txt, courier_note, new_pay_status, order_no),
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

    def list_audit_logs(self, limit: int = 200) -> List[dict]:
        with self._conn(is_admin=True) as cur:
            cur.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT %s", (limit,))
            rows = cur.fetchall()
        out = []
        for r in rows:
            det = r["details"]
            if isinstance(det, str):
                try:
                    det = json.loads(det)
                except Exception:
                    det = {}
            out.append({
                "id": int(r["id"]),
                "actor": r["actor"],
                "action": r["action"],
                "targetId": r["target_id"],
                "ipAddr": r["ip_addr"],
                "details": det if isinstance(det, dict) else {},
                "createdAt": float(r["created_at"]),
            })
        return out

    # ---------------- Internal Helpers ----------------
    @staticmethod
    def _annotate_fraud_flags(orders: List[dict]) -> None:
        now_ms = int(time.time() * 1000)
        day_ago = now_ms - 86_400_000
        cod_phone_counts: Dict[str, int] = {}
        cod_email_counts: Dict[str, int] = {}
        for o in orders:
            is_cod = "COD" in str(o.get("paymentStatus", "")) or "cash on delivery" in str(o.get("paymentMethod", "")).lower()
            if is_cod and int(o.get("timestamp", 0)) >= day_ago and int(o.get("dispatchStage", 2)) < 4:
                p = str(o.get("phone10") or "").strip()
                em = str(o.get("email") or "").strip().lower()
                if p:
                    cod_phone_counts[p] = cod_phone_counts.get(p, 0) + 1
                if em:
                    cod_email_counts[em] = cod_email_counts.get(em, 0) + 1
        for o in orders:
            flags: List[str] = list(o.get("riskFlags") or [])
            is_cod = "COD" in str(o.get("paymentStatus", "")) or "cash on delivery" in str(o.get("paymentMethod", "")).lower()
            if is_cod and int(o.get("totalNum", 0)) >= 10000 and "HIGH_VALUE_COD" not in flags:
                flags.append("HIGH_VALUE_COD")
            p = str(o.get("phone10") or "").strip()
            em = str(o.get("email") or "").strip().lower()
            if is_cod and ((p and cod_phone_counts.get(p, 0) >= 2) or (em and cod_email_counts.get(em, 0) >= 2)):
                if "REPEAT_COD_24H" not in flags:
                    flags.append("REPEAT_COD_24H")
            o["riskFlags"] = flags
            r_score = max(int(o.get("riskScore") or 0), len(flags) * 35)
            o["riskScore"] = min(100, r_score)
            o["riskLevel"] = "HIGH" if (len(flags) >= 2 or o["riskScore"] >= 70) else ("MEDIUM" if flags else "LOW")

    @staticmethod
    def _mask_ip(ip: str) -> str:
        if not ip:
            return "Unknown"
        if "." in ip:
            parts = ip.split(".")
            return f"{parts[0]}.{parts[1]}.*.*" if len(parts) == 4 else ip
        return ip[:12] + "..." if len(ip) > 12 else ip

    @staticmethod
    def _summarize_ua(ua: str) -> str:
        u = ua.lower()
        browser = "Chrome" if "chrome" in u and "edg" not in u else ("Safari" if "safari" in u and "chrome" not in u else ("Firefox" if "firefox" in u else ("Edge" if "edg" in u else "Browser")))
        os_name = "iPhone" if "iphone" in u else ("iPad" if "ipad" in u else ("Android" if "android" in u else ("macOS" if "mac os" in u or "macintosh" in u else ("Windows" if "windows" in u else "Device"))))
        return f"{browser} on {os_name}"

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
        raw_key = row["email"]
        is_phone_key = raw_key.startswith("phone:")
        real_email = row.get("contact_email") or ("" if is_phone_key else raw_key)
        p10 = row.get("phone10", "")
        ev = row.get("email_verified")
        pv = row.get("phone_verified")
        email_verified = bool(ev) if ev is not None else (bool(real_email) and not is_phone_key)
        if real_email and not is_phone_key:
            email_verified = True
        phone_verified = bool(pv) if pv is not None else is_phone_key
        if is_phone_key and p10:
            phone_verified = True
        return {
            "accountKey": raw_key,
            "email": real_email,
            "fullName": row.get("full_name", ""),
            "phone10": p10,
            "phoneE164": f"+880{p10}" if p10 else "",
            "emailVerified": email_verified,
            "phoneVerified": phone_verified,
            "district": row.get("district", ""),
            "area": row.get("area", ""),
            "address": row.get("address", ""),
        }

    @staticmethod
    def _format_address(row: dict) -> dict:
        return {
            "id": int(row["id"]),
            "label": row.get("label") or "Home",
            "recipientName": row.get("recipient_name") or "",
            "phone10": row.get("phone10") or "",
            "district": row.get("district") or "",
            "area": row.get("area") or "",
            "streetAddress": row.get("street_address") or "",
            "postalCode": row.get("postal_code") or "",
            "isDefault": bool(row.get("is_default")),
        }

    @staticmethod
    def _format_ticket(row: dict) -> dict:
        return {
            "ticketNo": row["ticket_no"],
            "orderNo": row["order_no"],
            "email": row["email"],
            "category": row["category"],
            "subject": row["subject"],
            "message": row["message"],
            "status": row["status"],
            "adminReply": row.get("admin_reply") or "",
            "createdAt": float(row["created_at"]),
            "updatedAt": float(row["updated_at"]),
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
            "couponCode": row.get("coupon_code") or "",
            "discountNum": int(row.get("discount_num") or 0),
            "totalNum": int(row["total_num"]),
            "totalFormatted": self._format_bdt(row["total_num"]),
            "etaText": row["eta_text"],
            "city": row["city"],
            "paymentMethod": row["payment_method"],
            "paymentStatus": row.get("payment_status") or "COD_PENDING",
            "cardType": row.get("card_type") or "",
            "paidAt": float(row.get("paid_at") or 0),
            "riskScore": int(row.get("risk_score") or 0),
            "riskFlags": [f for f in str(row.get("risk_flags") or "").split(",") if f],
            "items": items,
        }
        if not mask_pii:
            out["tranId"] = row.get("tran_id") or ""
            out["valId"] = row.get("val_id") or ""
            out["bankTranId"] = row.get("bank_tran_id") or ""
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

    @property
    def rowcount(self) -> int:
        return self._cur.rowcount

    @property
    def lastrowid(self) -> int:
        return self._cur.lastrowid

    def execute(self, sql: str, params: tuple = ()):
        q = sql.replace("%s", "?")
        return self._cur.execute(q, params)

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()
