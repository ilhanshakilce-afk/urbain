import json
import os
import re
import sys
import threading

import pytest

URBAIN_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if URBAIN_DIR not in sys.path:
    sys.path.insert(0, URBAIN_DIR)

import urbain_server  # noqa: E402

CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


@pytest.fixture()
def e2e_server(tmp_path, monkeypatch):
    db_file = str(tmp_path / "e2e_urbain.db")
    monkeypatch.setenv("URBAIN_DB_PATH", db_file)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.setenv("URBAIN_OTP_COOLDOWN_SEC", "1")

    db, redis_store = urbain_server.create_app_runtime(URBAIN_DIR, env="development")
    urbain_server.configure_runtime(db, redis_store)

    server = urbain_server.UrbainThreadingServer(("127.0.0.1", 0), urbain_server.UrbainProductionHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        yield f"http://localhost:{port}", db, redis_store
    finally:
        server.shutdown()
        server.server_close()
        db.close()


@pytest.fixture()
def chrome_page():
    if sync_playwright is None or not os.path.exists(CHROME_BIN):
        pytest.skip("Playwright or Google Chrome binary not available")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME_BIN, headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(5000)
        page.set_default_navigation_timeout(8000)
        page_errors = []
        csp_violations = []
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.expose_function(
            "_urbainRecordCspViolation",
            lambda info: csp_violations.append(info),
        )
        page.add_init_script(
            """
            document.addEventListener('securitypolicyviolation', function (e) {
              if (typeof window._urbainRecordCspViolation === 'function') {
                window._urbainRecordCspViolation({
                  violatedDirective: e.violatedDirective,
                  blockedURI: e.blockedURI
                });
              }
            });
            """
        )
        yield context, page, page_errors, csp_violations
        context.close()
        browser.close()


def test_e2e_storefront_nonce_csp_search_and_collection_filters(e2e_server, chrome_page):
    base_url, _, _ = e2e_server
    _, page, page_errors, csp_violations = chrome_page

    page.goto(f"{base_url}/urbain.html", wait_until="domcontentloaded")
    page.wait_for_load_state("load")

    # Every <script> element on page carries non-empty server nonce
    missing_nonces = page.evaluate(
        """() => Array.from(document.querySelectorAll('script'))
            .filter(s => !s.nonce || s.nonce.length < 16)
            .map(s => s.src || '[inline]')"""
    )
    assert missing_nonces == []
    assert csp_violations == []
    assert page_errors == []

    # Open search drawer via CSP-delegated header icon click
    page.click('.header-utility-icons a[title="Search"]')
    page.wait_for_selector("#urbain-search-drawer.open, #urbain-search-input")
    page.fill("#urbain-search-input", "Backpack")
    page.wait_for_selector(".us-card")
    assert page.locator(".us-card").count() >= 1

    # Collection page: grid toggle & range slider sync via urbain_csp_events.js
    page.goto(f"{base_url}/bags.html", wait_until="domcontentloaded")
    page.wait_for_load_state("load")
    page.click("#grid-btn-7")
    assert "active" in (page.get_attribute("#grid-btn-7", "class") or "")

    page.click("#price-filter-btn")
    page.wait_for_selector("#price-slider", state="visible")
    page.fill("#price-slider", "2500")
    page.dispatch_event("#price-slider", "input")
    assert page.input_value("#price-max-input") == "2500"

    # Inject un-nonced script dynamically and confirm Chrome CSP blocks it
    page.evaluate(
        """() => {
            window.__cspBypassCheck = 'blocked';
            const sc = document.createElement('script');
            sc.textContent = "window.__cspBypassCheck = 'pwned';";
            document.head.appendChild(sc);
        }"""
    )
    page.wait_for_timeout(100)
    assert page.evaluate("window.__cspBypassCheck") == "blocked"
    assert len(csp_violations) >= 1
    assert page_errors == []


def test_e2e_pdp_checkout_otp_tamper_resistance_and_track(e2e_server, chrome_page):
    base_url, _, _ = e2e_server
    context, page, page_errors, csp_violations = chrome_page

    # 1. Open backpack PDP and add to bag
    page.goto(f"{base_url}/product.html?handle=backpack", wait_until="domcontentloaded")
    page.wait_for_load_state("load")
    page.wait_for_selector("#pdp-add-to-cart-btn")
    page.click("#pdp-add-to-cart-btn")
    page.wait_for_timeout(150)
    assert int(page.locator(".cart-count").first.text_content() or "0") >= 1

    # 2. Proceed to checkout & verify Email OTP inline
    page.goto(f"{base_url}/checkout.html", wait_until="domcontentloaded")
    page.wait_for_load_state("load")
    page.fill("#co-contact-email-input", "amina.e2e@example.com")
    page.click("#co-send-otp-btn")

    # Wait for OTP boxes + dev preview toast, read 4-digit OTP, type into .co-otp-box inputs
    page.wait_for_selector(".co-otp-box", timeout=5000)
    page.wait_for_selector(".ua-mail-toast-digits", timeout=5000)
    otp_code = page.locator(".ua-mail-toast-digits").text_content().strip()
    assert len(otp_code) == 4 and otp_code.isdigit()
    otp_boxes = page.locator(".co-otp-box")
    for idx, ch in enumerate(otp_code):
        otp_boxes.nth(idx).fill(ch)

    page.wait_for_selector(".co-verified-tag", timeout=8000)
    assert "Contact Verified" in page.locator(".co-verified-tag").text_content()

    # Confirm HttpOnly session cookie exists in real Chromium cookie jar
    cookies = {c["name"]: c for c in context.cookies()}
    assert "urbain_session" in cookies and cookies["urbain_session"]["httpOnly"] is True

    # 3. Fill shipping details & tamper bag price in localStorage before clicking Complete Order
    page.fill("#co-fname", "Amina")
    page.fill("#co-lname", "Rahman")
    page.fill("#co-address", "House 142, Road 12, Banani")
    page.select_option("#co-city", "Dhaka")
    page.fill("#co-phone", "01712345678")

    page.evaluate(
        """() => {
            const bag = JSON.parse(localStorage.getItem('urbain_shopping_bag_v1') || '[]');
            if (bag.length) bag[0].priceNum = 1;
            localStorage.setItem('urbain_shopping_bag_v1', JSON.stringify(bag));
        }"""
    )

    page.click('#co-order-form button[type="submit"]')
    page.wait_for_selector("#co-success-wrap", state="visible", timeout=8000)

    order_no = page.locator("#co-confirmed-order-no").text_content().strip()
    summary = page.locator("#co-confirmed-summary").text_content().strip()
    assert re.match(r"^URB-\d{6}$", order_no)

    # Backpack canonical price is 2,490 + Inside Dhaka shipping 100 = 2,590 (tampered 1 overridden!)
    expected_total = urbain_server.AUTHORITATIVE_CATALOG["backpack"]["price_num"] + 100
    assert f"{expected_total:,}" in summary
    assert page.evaluate("localStorage.getItem('urbain_shopping_bag_v1')") == "[]"

    # 4. Track order inline & confirm public tracker renders without exposing email
    page.click("#co-track-now-btn")
    page.wait_for_selector(".ut-result-card", timeout=5000)
    card_txt = page.locator(".ut-result-card").text_content()
    assert order_no in card_txt
    assert "amina.e2e@example.com" not in card_txt

    # 5. Navigate to account.html, open History tab, verify order, update profile, then logout (keepalive)
    page.goto(f"{base_url}/account.html", wait_until="domcontentloaded")
    page.wait_for_load_state("load")
    page.wait_for_selector('.acc-nav-btn[data-acc-tab="history"]', state="visible")
    page.click('.acc-nav-btn[data-acc-tab="history"]')
    page.wait_for_selector("#acc-orders-tbody tr", state="visible", timeout=5000)
    assert order_no in page.locator("#acc-orders-tbody").text_content()

    page.click('.acc-nav-btn[data-acc-tab="settings"]')
    page.fill("#acc-in-name", "Amina Rahman")
    page.fill("#acc-in-phone", "1712345678")
    page.select_option("#acc-in-district", "Dhaka")
    page.select_option("#acc-in-area", "Banani")
    page.fill("#acc-in-address", "House 142, Road 12, Banani")
    page.click('#acc-profile-form button[type="submit"]')
    page.wait_for_timeout(200)
    assert "Profile updated successfully" in page.locator("#acc-profile-feedback").text_content()

    page.click("#acc-logout-btn")
    page.wait_for_url(f"{base_url}/urbain.html", timeout=5000)
    page.wait_for_load_state("domcontentloaded")
    me_after = page.evaluate("() => fetch('/api/account/me').then(r => r.json())")
    assert me_after["loggedIn"] is False

    assert csp_violations == []
    assert page_errors == []


def test_e2e_admin_dashboard_pos_and_mobile_viewport(e2e_server, chrome_page):
    base_url, db, _ = e2e_server
    context, page, page_errors, csp_violations = chrome_page

    # Seed one verified customer order directly via DB
    db.create_order(
        {
            "order_no_candidate": "URB-881122",
            "channel": "online",
            "status": "Order Confirmed",
            "dispatch_stage": 2,
            "dispatched": False,
            "shipping_zone": "Inside Dhaka",
            "shipping_fee": 100,
            "subtotal_num": 2490,
            "total_num": 2590,
            "eta_text": "2 to 3 business days",
            "customer_name": "Tariq Islam",
            "phone10": "1711223344",
            "email": "tariq@example.com",
            "city": "Dhaka",
            "area": "Banani",
            "street_address": "Road 12",
            "delivery_address": "Road 12, Dhaka",
            "billing_address": "Same as shipping address",
            "payment_method": "Cash on Delivery (COD)",
            "payment_status": "COD_PENDING",
            "items": [
                {
                    "handle": "backpack",
                    "title": "Urban Leather Bagpack",
                    "color": "Onyx Black",
                    "price_num": 2490,
                    "qty": 1,
                    "image": "extracted_assets/urbain_store/images/backpack/img_01.jpg",
                }
            ],
        },
        is_pos=False,
    )

    page.goto(f"{base_url}/admin.html", wait_until="domcontentloaded")
    page.wait_for_load_state("load")
    page.fill("#ad-passcode-input", "badpass")
    page.click('#ad-login-form button[type="submit"]')
    page.wait_for_timeout(200)
    assert "Invalid Admin Passcode" in page.locator("#ad-login-err").text_content()

    page.fill("#ad-passcode-input", "urbain2026")
    page.click('#ad-login-form button[type="submit"]')
    page.wait_for_selector("#ad-main-panel", state="visible", timeout=5000)
    assert "URB-881122" in page.locator("#ad-orders-list").text_content()

    # Record Store POS order in admin modal
    page.click("#ad-open-pos-btn")
    page.wait_for_selector("#ad-pos-modal.open")
    page.fill("#pos-name", "Walk-in Client")
    page.fill("#pos-phone", "01811223344")
    page.click('#ad-pos-form button[type="submit"]')
    page.wait_for_timeout(300)
    assert int(page.locator("#kpi-total-orders").text_content() or "0") >= 2

    # Mobile viewport responsive check (390x844)
    mob = context.new_page()
    mob_errors = []
    mob.on("pageerror", lambda e: mob_errors.append(str(e)))
    mob.set_viewport_size({"width": 390, "height": 844})
    for pth in ("urbain.html", "checkout.html", "bags.html"):
        mob.goto(f"{base_url}/{pth}", wait_until="domcontentloaded")
        mob.wait_for_load_state("load")
        overflow = mob.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        assert overflow <= 1, f"Horizontal overflow on mobile {pth}: {overflow}px"
    mob.close()

    assert mob_errors == []
    assert csp_violations == []
    assert page_errors == []
