-- ============================================================================
-- URBAIN Atelier — Managed PostgreSQL Production Schema & Row-Level Security
-- Compatible with Supabase, Neon, Railway, and PostgreSQL 14+
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    contact_email TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL DEFAULT '',
    phone10 TEXT NOT NULL DEFAULT '',
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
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
    admin_role TEXT NOT NULL DEFAULT '',
    actor_name TEXT NOT NULL DEFAULT '',
    ip_addr TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at DOUBLE PRECISION NOT NULL,
    expires_at DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
    staff_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    passcode_hash TEXT NOT NULL,
    totp_secret TEXT NOT NULL DEFAULT '',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DOUBLE PRECISION NOT NULL,
    CONSTRAINT chk_admin_role CHECK (role IN ('SUPER_ADMIN', 'OPS_MANAGER', 'SUPPORT_AGENT', 'FINANCE'))
);

CREATE TABLE IF NOT EXISTS product_inventory (
    handle TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    price_num INTEGER NOT NULL,
    stock_qty INTEGER NOT NULL DEFAULT 25,
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at DOUBLE PRECISION NOT NULL,
    CONSTRAINT chk_inv_price CHECK (price_num >= 0),
    CONSTRAINT chk_inv_stock CHECK (stock_qty >= 0)
);

CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    discount_type TEXT NOT NULL,
    discount_value INTEGER NOT NULL,
    min_spend INTEGER NOT NULL DEFAULT 0,
    max_global_uses INTEGER NOT NULL DEFAULT 100,
    max_per_user INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    expires_at DOUBLE PRECISION NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DOUBLE PRECISION NOT NULL,
    CONSTRAINT chk_coupon_type CHECK (discount_type IN ('PERCENT', 'FIXED_BDT')),
    CONSTRAINT chk_coupon_val CHECK (discount_value > 0),
    CONSTRAINT chk_coupon_uses CHECK (used_count >= 0 AND max_global_uses > 0 AND max_per_user > 0)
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
    paid_at DOUBLE PRECISION NOT NULL DEFAULT 0,
    risk_score INTEGER NOT NULL DEFAULT 0,
    risk_flags TEXT NOT NULL DEFAULT '',
    CONSTRAINT chk_orders_channel CHECK (channel IN ('online', 'store')),
    CONSTRAINT chk_orders_stage CHECK (dispatch_stage BETWEEN 1 AND 4),
    CONSTRAINT chk_orders_money CHECK (shipping_fee >= 0 AND subtotal_num >= 0 AND discount_num >= 0 AND total_num = GREATEST(0, subtotal_num - discount_num) + shipping_fee)
);

-- Non-destructive column additions if upgrading an existing PostgreSQL instance
ALTER TABLE users ADD COLUMN IF NOT EXISTS contact_email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS admin_role TEXT NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS actor_name TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_num INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tran_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS val_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bank_tran_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS card_type TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS risk_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS risk_flags TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_orders_tran_id ON orders(tran_id);

CREATE TABLE IF NOT EXISTS blocked_entities (
    id BIGSERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_value TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    blocked_by TEXT NOT NULL DEFAULT '',
    created_at DOUBLE PRECISION NOT NULL,
    UNIQUE (entity_type, entity_value),
    CONSTRAINT chk_blocked_type CHECK (entity_type IN ('phone', 'email', 'ip'))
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

CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id BIGSERIAL PRIMARY KEY,
    coupon_code TEXT NOT NULL REFERENCES coupons(code) ON DELETE CASCADE,
    email TEXT NOT NULL,
    order_no TEXT NOT NULL REFERENCES orders(order_no) ON DELETE CASCADE,
    discount_num INTEGER NOT NULL,
    created_at DOUBLE PRECISION NOT NULL,
    UNIQUE (coupon_code, order_no)
);

CREATE TABLE IF NOT EXISTS user_addresses (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT 'Home',
    recipient_name TEXT NOT NULL DEFAULT '',
    phone10 TEXT NOT NULL DEFAULT '',
    district TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT '',
    street_address TEXT NOT NULL,
    postal_code TEXT NOT NULL DEFAULT '',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DOUBLE PRECISION NOT NULL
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
    created_at DOUBLE PRECISION NOT NULL,
    updated_at DOUBLE PRECISION NOT NULL,
    CONSTRAINT chk_ticket_status CHECK (status IN ('Open', 'In Review', 'Resolved', 'Closed'))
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
CREATE INDEX IF NOT EXISTS idx_addresses_email ON user_addresses(email);
CREATE INDEX IF NOT EXISTS idx_tickets_email ON support_tickets(email);
CREATE INDEX IF NOT EXISTS idx_tickets_order ON support_tickets(order_no);
CREATE INDEX IF NOT EXISTS idx_redemptions_code_email ON coupon_redemptions(coupon_code, email);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(created_at DESC);

-- ============================================================================
-- Row-Level Security (RLS) — Database-Enforced Tenant Isolation
-- ============================================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges FORCE ROW LEVEL SECURITY;

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users FORCE ROW LEVEL SECURITY;

ALTER TABLE product_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_inventory FORCE ROW LEVEL SECURITY;

ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons FORCE ROW LEVEL SECURITY;

ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_redemptions FORCE ROW LEVEL SECURITY;

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;

ALTER TABLE user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_addresses FORCE ROW LEVEL SECURITY;

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

-- Users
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

-- Sessions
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

-- OTP Challenges
DROP POLICY IF EXISTS otp_system_policy ON otp_challenges;
CREATE POLICY otp_system_policy ON otp_challenges
    USING (current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.auth_system', true) = 'true');

-- Admin Users
DROP POLICY IF EXISTS admin_users_policy ON admin_users;
CREATE POLICY admin_users_policy ON admin_users
    USING (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true');

-- Product Inventory (Public read, admin/system write)
DROP POLICY IF EXISTS inventory_read_policy ON product_inventory;
CREATE POLICY inventory_read_policy ON product_inventory FOR SELECT USING (true);
DROP POLICY IF EXISTS inventory_write_policy ON product_inventory;
CREATE POLICY inventory_write_policy ON product_inventory
    FOR ALL
    USING (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true');

-- Coupons & Redemptions
DROP POLICY IF EXISTS coupons_policy ON coupons;
CREATE POLICY coupons_policy ON coupons
    USING (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true');

DROP POLICY IF EXISTS redemptions_policy ON coupon_redemptions;
CREATE POLICY redemptions_policy ON coupon_redemptions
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

-- Orders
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

-- Order Items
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

-- User Saved Addresses
DROP POLICY IF EXISTS addresses_isolation_policy ON user_addresses;
CREATE POLICY addresses_isolation_policy ON user_addresses
    USING (
        current_setting('app.is_admin', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    );

-- Support Tickets
DROP POLICY IF EXISTS tickets_isolation_policy ON support_tickets;
CREATE POLICY tickets_isolation_policy ON support_tickets
    USING (
        current_setting('app.is_admin', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    )
    WITH CHECK (
        current_setting('app.is_admin', true) = 'true'
        OR email = lower(coalesce(current_setting('app.current_user_email', true), ''))
    );

-- Audit Logs (Strictly append-only)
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

ALTER TABLE blocked_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_entities FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS blocked_entities_policy ON blocked_entities;
CREATE POLICY blocked_entities_policy ON blocked_entities
    USING (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true')
    WITH CHECK (current_setting('app.is_admin', true) = 'true' OR current_setting('app.auth_system', true) = 'true');

-- Optional hardened runtime role (non-superuser, no BYPASSRLS):
-- Run as DB owner once, then set URBAIN_SKIP_SCHEMA_INIT=1 and use urbain_app in DATABASE_URL:
--   CREATE ROLE urbain_app LOGIN PASSWORD '<strong-random-password>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
--   GRANT USAGE ON SCHEMA public TO urbain_app;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON users, otp_challenges, sessions, admin_users, product_inventory, coupons, coupon_redemptions, orders, order_items, user_addresses, support_tickets TO urbain_app;
--   GRANT SELECT, INSERT ON audit_logs TO urbain_app;
--   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO urbain_app;
