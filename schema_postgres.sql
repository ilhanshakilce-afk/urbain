-- ============================================================================
-- URBAIN Atelier — Managed PostgreSQL Production Schema & Row-Level Security
-- Compatible with Supabase, Neon, Railway, and PostgreSQL 14+
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    full_name TEXT NOT NULL DEFAULT '',
    phone10 TEXT NOT NULL DEFAULT '',
    district TEXT NOT NULL DEFAULT '',
    area TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    CONSTRAINT chk_users_email_len CHECK (char_length(email) BETWEEN 5 AND 120),
    CONSTRAINT chk_users_phone10 CHECK (phone10 = '' OR phone10 ~ '^1[3-9][0-9]{8}$')
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    purpose TEXT NOT NULL DEFAULT 'login',
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at DOUBLE PRECISION NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (purpose, email),
    CONSTRAINT chk_otp_attempts CHECK (attempts >= 0 AND attempts <= 10)
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    ip_addr TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at DOUBLE PRECISION NOT NULL,
    expires_at DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    order_no TEXT PRIMARY KEY,
    timestamp BIGINT NOT NULL,
    date_text TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'online',
    status TEXT NOT NULL DEFAULT 'Order Confirmed',
    dispatch_stage INTEGER NOT NULL DEFAULT 2,
    dispatched BOOLEAN NOT NULL DEFAULT FALSE,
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
    payment_status TEXT NOT NULL DEFAULT 'COD_PENDING',
    CONSTRAINT chk_orders_channel CHECK (channel IN ('online', 'store')),
    CONSTRAINT chk_orders_stage CHECK (dispatch_stage BETWEEN 1 AND 4),
    CONSTRAINT chk_orders_money CHECK (shipping_fee >= 0 AND subtotal_num >= 0 AND total_num = subtotal_num + shipping_fee)
);

CREATE TABLE IF NOT EXISTS order_items (
    id BIGSERIAL PRIMARY KEY,
    order_no TEXT NOT NULL REFERENCES orders(order_no) ON DELETE CASCADE,
    handle TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'Signature',
    price_num INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    image TEXT NOT NULL DEFAULT '',
    CONSTRAINT chk_order_items_price CHECK (price_num >= 0),
    CONSTRAINT chk_order_items_qty CHECK (qty BETWEEN 1 AND 20)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT NOT NULL DEFAULT '',
    ip_addr TEXT NOT NULL DEFAULT '',
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at DOUBLE PRECISION NOT NULL
);

-- Indexes aligned with frequent read/filter patterns
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
CREATE INDEX IF NOT EXISTS idx_orders_phone10 ON orders(phone10);
CREATE INDEX IF NOT EXISTS idx_orders_ts ON orders(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_no ON order_items(order_no);
CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(email);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_otp_expires ON otp_challenges(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(created_at DESC);

-- ============================================================================
-- Row-Level Security (RLS) — Database-Enforced Tenant Isolation
-- Application sets session-local settings via set_config('app.current_user_email', ..., true)
-- and set_config('app.is_admin', 'true'/'false', true) inside each transaction.
-- ============================================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges FORCE ROW LEVEL SECURITY;

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

-- Users table policy: owner or admin/system auth context
DROP POLICY IF EXISTS users_isolation_policy ON users;
CREATE POLICY users_isolation_policy ON users
    USING (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    );

-- Sessions & OTP challenges: accessible only in auth system or admin context
DROP POLICY IF EXISTS sessions_system_policy ON sessions;
CREATE POLICY sessions_system_policy ON sessions
    USING (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    );

DROP POLICY IF EXISTS otp_system_policy ON otp_challenges;
CREATE POLICY otp_system_policy ON otp_challenges
    USING (current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.auth_system', true) = 'true');

-- Orders table policy: customer sees own email/linked phone orders, public track uses narrow helper, admin sees all
DROP POLICY IF EXISTS orders_isolation_policy ON orders;
CREATE POLICY orders_isolation_policy ON orders
    USING (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
        OR (
            coalesce(current_setting('app.current_user_phone10', true), '') <> ''
            AND phone10 = current_setting('app.current_user_phone10', true)
        )
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    );

DROP POLICY IF EXISTS order_items_isolation_policy ON order_items;
CREATE POLICY order_items_isolation_policy ON order_items
    USING (
        EXISTS (
            SELECT 1 FROM orders o WHERE o.order_no = order_items.order_no
        )
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM orders o
            WHERE o.order_no = order_items.order_no
              AND o.email = lower(coalesce(current_setting('app.current_user_email', true), ''))
        )
    );

DROP POLICY IF EXISTS audit_logs_admin_policy ON audit_logs;
CREATE POLICY audit_logs_admin_policy ON audit_logs
    FOR SELECT
    USING (current_setting('app.is_admin', true) = 'true');

DROP POLICY IF EXISTS audit_logs_insert_policy ON audit_logs;
CREATE POLICY audit_logs_insert_policy ON audit_logs
    FOR INSERT
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR current_setting('app.auth_system', true) = 'true'
    );

-- Optional hardened runtime role (non-superuser, no BYPASSRLS):
-- Run as DB owner once, then set URBAIN_SKIP_SCHEMA_INIT=1 and use urbain_app in DATABASE_URL:
--   CREATE ROLE urbain_app LOGIN PASSWORD '<strong-random-password>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
--   GRANT USAGE ON SCHEMA public TO urbain_app;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON users, otp_challenges, sessions, orders, order_items TO urbain_app;
--   GRANT SELECT, INSERT ON audit_logs TO urbain_app;
--   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO urbain_app;
