"""
URBAIN — Strict Server-Side Request Validation & Anti-Tampering Layer
Enforces strict field allowlists, mass-assignment rejection, E.164/BD phone
normalization, disposable-email blocking, 64-district checks, authoritative
server-side pricing, and optional Cloudflare Turnstile verification.
"""
import hashlib
import hmac
import ipaddress
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Dict, List, Optional, Tuple


class ValidationError(Exception):
    """Raised when incoming client data fails strict server-side validation."""

    def __init__(self, message: str, status_code: int = 400, field: str = ""):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.field = field


# Privileged / mass-assignment fields NEVER accepted from public client payloads
FORBIDDEN_PRIVILEGED_KEYS = frozenset({
    "role", "roles", "is_admin", "isadmin", "admin", "superuser",
    "payment_status", "paymentstatus", "is_paid", "ispaid", "paid",
    "verified", "email_verified", "phone_verified", "user_id", "userid",
    "__proto__", "constructor", "prototype",
})

DISPOSABLE_EMAIL_DOMAINS = frozenset({
    "mailinator.com", "10minutemail.com", "guerrillamail.com", "guerrillamail.info",
    "guerrillamailblock.com", "tempmail.com", "temp-mail.org", "tempmail.plus",
    "tempail.com", "yopmail.com", "yopmail.fr", "yopmail.net", "trashmail.com",
    "trashmail.net", "sharklasers.com", "dispostable.com", "getnada.com",
    "fakeinbox.com", "throwawaymail.com", "maildrop.cc", "mintemail.com",
    "emailondeck.com", "moakt.com", "burnermail.io", "mailnesia.com",
    "mohmal.com", "inboxbear.com", "spambox.us",
})

ALLOWED_PAYMENT_METHODS = {
    "cash on delivery (cod)": "Cash on Delivery (COD)",
    "cash on delivery (dhaka / nationwide)": "Cash on Delivery (COD)",
    "cod": "Cash on Delivery (COD)",
    "studio pickup": "Studio Pickup",
    "banani flagship studio pickup": "Studio Pickup",
    "in-store pos": "In-Store POS",
    "sslcommerz": "SSLCommerz Online Payment",
    "sslcommerz online payment": "SSLCommerz Online Payment",
    "bkash": "bKash",
    "bkash / nagad (confirm on whatsapp)": "bKash / Nagad (WhatsApp)",
    "whatsapp direct order": "WhatsApp Direct Order",
    "card": "Card",
}

BD_DISTRICTS = (
    "Dhaka", "Chattogram", "Sylhet", "Rajshahi", "Khulna", "Barishal", "Rangpur",
    "Mymensingh", "Cumilla", "Gazipur", "Narayanganj", "Bogura", "Cox's Bazar",
    "Jashore", "Dinajpur", "Tangail", "Faridpur", "Brahmanbaria", "Noakhali",
    "Feni", "Pabna", "Kushtia", "Narsingdi", "Manikganj", "Munshiganj",
    "Kishoreganj", "Jamalpur", "Sherpur", "Netrokona", "Chandpur", "Lakshmipur",
    "Khagrachhari", "Rangamati", "Bandarban", "Moulvibazar", "Habiganj",
    "Sunamganj", "Sirajganj", "Natore", "Naogaon", "Chapainawabganj", "Joypurhat",
    "Satkhira", "Bagerhat", "Jhenaidah", "Magura", "Narail", "Chuadanga",
    "Meherpur", "Gopalganj", "Madaripur", "Rajbari", "Shariatpur", "Patuakhali",
    "Bhola", "Pirojpur", "Jhalokati", "Barguna", "Kurigram", "Gaibandha",
    "Nilphamari", "Lalmonirhat", "Panchagarh", "Thakurgaon",
)
BD_DISTRICTS_MAP = {d.lower(): d for d in BD_DISTRICTS}

ALLOWED_TICKET_CATEGORIES = frozenset({
    "Return Request",
    "Size / Color Exchange",
    "Delivery Inquiry",
    "Leather Care / Warranty",
    "Payment / Invoice",
})
ALLOWED_TICKET_STATUSES = frozenset({"Open", "In Review", "Resolved", "Closed"})
ALLOWED_PAYMENT_STATUSES = frozenset({"COD_PENDING", "POS_PAID", "PAID", "REFUNDED", "CANCELLED"})
ALLOWED_ADMIN_ROLES = frozenset({"SUPER_ADMIN", "OPS_MANAGER", "SUPPORT_AGENT", "FINANCE"})
ALLOWED_ADDRESS_LABELS = frozenset({"Home", "Office", "Custom"})

EMAIL_RE = re.compile(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$")
OTP_4_RE = re.compile(r"^\d{4}$")
OTP_6_RE = re.compile(r"^\d{6}$")
ORDER_NO_RE = re.compile(r"^URB-[A-Z0-9]{4,16}$")
TICKET_NO_RE = re.compile(r"^TKT-[A-Z0-9]{4,16}$")
COUPON_RE = re.compile(r"^[A-Z0-9_-]{3,24}$")
STAFF_ID_RE = re.compile(r"^[a-z0-9._@-]{3,60}$")


def csv_safe_cell(val: Any) -> str:
    """Prevent CSV / Excel formula injection by quoting dangerous leading characters."""
    s = clean_text(val, 500)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        s = "'" + s
    if any(ch in s for ch in (",", '"', "\n")):
        s = '"' + s.replace('"', '""') + '"'
    return s


def clean_text(val: Any, max_len: int = 200) -> str:
    if val is None:
        return ""
    if isinstance(val, (dict, list)):
        raise ValidationError("Invalid text field type.")
    s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", str(val)).strip()
    return s[:max_len]


def reject_unexpected_keys(
    payload: dict,
    allowed_keys: frozenset,
    check_privileged: bool = True,
) -> None:
    if not isinstance(payload, dict):
        raise ValidationError("Request payload must be a JSON object.")
    for k in payload.keys():
        kl = str(k).lower()
        if kl in ("__proto__", "constructor", "prototype"):
            raise ValidationError(f"Forbidden field rejected: {k}", status_code=400, field=str(k))
        if check_privileged and kl in FORBIDDEN_PRIVILEGED_KEYS:
            raise ValidationError(f"Forbidden field rejected: {k}", status_code=400, field=str(k))
        if k not in allowed_keys:
            raise ValidationError(f"Unsupported field: {k}", status_code=400, field=str(k))


def normalize_and_validate_email(raw: Any, required: bool = True) -> str:
    em = clean_text(raw, 120).lower()
    if not em:
        if required:
            raise ValidationError("Please enter a valid email address.", field="email")
        return ""
    if len(em) > 120 or not EMAIL_RE.match(em):
        raise ValidationError("Please enter a valid email address.", field="email")
    domain = em.rsplit("@", 1)[1]
    if domain in DISPOSABLE_EMAIL_DOMAINS:
        raise ValidationError("Disposable email addresses are not permitted.", field="email")
    return em


def normalize_bd_phone10(raw: Any, required: bool = False) -> str:
    txt = clean_text(raw, 32)
    if not txt:
        if required:
            raise ValidationError("Please enter a valid Bangladesh mobile number.", field="phone")
        return ""
    digits = re.sub(r"\D", "", txt)
    if digits.startswith("880") and len(digits) == 13:
        digits = digits[3:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if len(digits) == 10 and re.match(r"^1[3-9]\d{8}$", digits):
        if len(set(digits[2:])) <= 1:
            raise ValidationError(
                "Please enter a real Bangladesh mobile number (repeating dummy numbers are not allowed).",
                field="phone",
            )
        return digits
    raise ValidationError(
        "Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).",
        field="phone",
    )


def validate_bd_district(raw: Any, required: bool = False) -> str:
    city = clean_text(raw, 60)
    if not city:
        if required:
            raise ValidationError("Please select a valid Bangladesh district.", field="city")
        return ""
    canonical = BD_DISTRICTS_MAP.get(city.lower())
    if canonical:
        return canonical
    # Accept common alternate spelling "Chittagong" -> "Chattogram", "Comilla" -> "Cumilla", "Jessore" -> "Jashore", "Bogra" -> "Bogura", "Barisal" -> "Barishal"
    legacy_map = {
        "chittagong": "Chattogram",
        "comilla": "Cumilla",
        "jessore": "Jashore",
        "bogra": "Bogura",
        "barisal": "Barishal",
        "coxs bazar": "Cox's Bazar",
    }
    if city.lower() in legacy_map:
        return legacy_map[city.lower()]
    raise ValidationError(f"Unrecognized delivery district: {city}", field="city")


_REPEAT_CHAR_RE = re.compile(r"(.)\1{4,}", re.I)
_CONSONANT_SMASH_RE = re.compile(r"[bcdfghjklmnpqrstvwxyz]{15,}", re.I)
_KB_SMASH_RE = re.compile(r"(asdf|qwerty|zxcvbn|qazwsx)", re.I)
_DUMMY_PHRASES = frozenset({
    "asdf", "asdfg", "asdfgh", "asdfghjkl", "qwerty", "qwert", "zxcv", "zxcvbn",
    "test", "test order", "testing", "fake", "fake order", "dummy", "none", "n/a",
    "na", "nothing", "xyz", "abcde", "abcdef", "12345", "123456",
})


def reject_gibberish_text(val: str, field_name: str, label: str = "Input", min_tokens: int = 1) -> None:
    """Block spam/bot gibberish: repeated characters, keyboard smashes, or dummy phrases."""
    txt = str(val or "").strip()
    low = re.sub(r"\s+", " ", txt.lower())
    if low in _DUMMY_PHRASES or _REPEAT_CHAR_RE.search(txt) or _KB_SMASH_RE.search(low):
        raise ValidationError(f"Please enter a valid {label} instead of placeholder or repeated text.", field=field_name)
    if _CONSONANT_SMASH_RE.search(txt):
        raise ValidationError(f"Please enter a real readable {label}.", field=field_name)
    if min_tokens > 1:
        tokens = [t for t in re.split(r"[\s,./#-]+", txt) if len(t) >= 2]
        if len(tokens) < min_tokens:
            raise ValidationError(f"Please provide a complete {label} (e.g. House & Road/Area).", field=field_name)


def _resolve_form_timing_policy() -> Tuple[int, bool]:
    req = os.environ.get("URBAIN_REQUIRE_FORM_TOKEN") == "1" or os.environ.get("URBAIN_ENV", "development").strip().lower() == "production"
    raw_ms = os.environ.get("URBAIN_MIN_FORM_MS", "").strip()
    if raw_ms != "":
        return max(0, int(raw_ms)), req
    return (800 if req else 0), req


def issue_form_timing_token(secret: str, issued_ms: Optional[int] = None) -> str:
    """Create signed millisecond timestamp token for bot speed-trap validation."""
    if not secret:
        return ""
    ts = int(issued_ms if issued_ms is not None else time.time() * 1000)
    msg = str(ts).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()[:32]
    return f"{ts}.{sig}"


def verify_form_timing_token(
    secret: str,
    token: str,
    min_wait_ms: int = 800,
    max_age_sec: int = 3600,
    required: bool = False,
) -> None:
    tok = clean_text(token, 128)
    if not tok:
        if required:
            raise ValidationError("Security timing token required. Please refresh and try again.", status_code=400)
        return
    if not secret or "." not in tok:
        raise ValidationError("Invalid form security token. Please refresh.", status_code=400)
    ts_str, sig = tok.split(".", 1)
    if not ts_str.isdigit() or not sig:
        raise ValidationError("Invalid form security token.", status_code=400)
    expected_sig = hmac.new(secret.encode("utf-8"), ts_str.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(sig, expected_sig):
        raise ValidationError("Invalid form security token signature.", status_code=400)
    elapsed_ms = int(time.time() * 1000) - int(ts_str)
    if elapsed_ms < 0 or elapsed_ms > max_age_sec * 1000:
        raise ValidationError("Form session expired. Please refresh and submit again.", status_code=400)
    if min_wait_ms > 0 and elapsed_ms < min_wait_ms:
        raise ValidationError("Submission was unusually fast. Please wait a second and try again.", status_code=400)


def verify_turnstile_if_configured(
    token: str,
    client_ip: str,
    replay_check_fn: Optional[Callable[[str], bool]] = None,
) -> None:
    secret = os.environ.get("TURNSTILE_SECRET_KEY", "").strip()
    if not secret:
        return
    clean_tok = clean_text(token, 2048)
    if not clean_tok:
        raise ValidationError("Bot verification challenge required.", status_code=403, field="cfTurnstileToken")
    if replay_check_fn is not None:
        tok_hash = hashlib.sha256(clean_tok.encode("utf-8")).hexdigest()
        if not replay_check_fn(tok_hash):
            raise ValidationError("Bot verification token already used. Please retry.", status_code=403, field="cfTurnstileToken")

    form = urllib.parse.urlencode({
        "secret": secret,
        "response": clean_tok,
        "remoteip": client_ip,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        data=form,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise ValidationError("Bot verification service unavailable. Please retry.", status_code=503)

    if not data.get("success"):
        raise ValidationError("Bot verification failed. Please refresh and try again.", status_code=403)

    expected_host = os.environ.get("TURNSTILE_EXPECTED_HOSTNAME", "").strip().lower()
    if expected_host and str(data.get("hostname", "")).lower() != expected_host:
        raise ValidationError("Invalid verification origin.", status_code=403)


def _resolve_otp_target(body: dict) -> dict:
    raw_chan = clean_text(body.get("channel", ""), 16).lower()
    raw_ident = body.get("identifier", "")
    raw_email = body.get("email", "")
    raw_phone = body.get("phone", "")

    if raw_chan and raw_chan not in ("email", "phone"):
        raise ValidationError("Verification channel must be email or phone.", field="channel")

    if raw_chan == "phone" or (not raw_chan and raw_phone not in (None, "") and not raw_email):
        src_phone = raw_phone if raw_phone not in (None, "") else raw_ident
        p10 = normalize_bd_phone10(src_phone, required=True)
        return {
            "channel": "phone",
            "target": f"phone:+880{p10}",
            "displayTarget": f"+880{p10}",
            "phone10": p10,
            "email": "",
        }

    src_email = raw_email if raw_email not in (None, "") else raw_ident
    em = normalize_and_validate_email(src_email, required=True)
    return {
        "channel": "email",
        "target": em,
        "displayTarget": em,
        "phone10": "",
        "email": em,
    }


def validate_send_otp(
    body: dict,
    client_ip: str,
    form_secret: str = "",
    replay_check_fn: Optional[Callable[[str], bool]] = None,
) -> dict:
    allowed = frozenset({"channel", "identifier", "email", "phone", "purpose", "cfTurnstileToken", "website_hp", "formToken"})
    reject_unexpected_keys(body, allowed)
    # Silent honeypot check
    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid request.", status_code=400)
    verify_form_timing_token(
        form_secret,
        body.get("formToken", ""),
        min_wait_ms=_resolve_form_timing_policy()[0],
        required=_resolve_form_timing_policy()[1],
    )
    verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip, replay_check_fn=replay_check_fn)
    info = _resolve_otp_target(body)
    purpose = clean_text(body.get("purpose", "login"), 24).lower() or "login"
    if purpose not in ("login", "checkout", "link_phone", "link_email"):
        raise ValidationError("Invalid OTP purpose.", field="purpose")
    if purpose == "link_phone" and info["channel"] != "phone":
        raise ValidationError("Please enter a valid mobile number to verify.", field="phone")
    if purpose == "link_email" and info["channel"] != "email":
        raise ValidationError("Please enter a valid email address to verify.", field="email")
    info["purpose"] = purpose
    return info


def validate_verify_otp(body: dict) -> dict:
    allowed = frozenset({"channel", "identifier", "email", "phone", "code", "purpose"})
    reject_unexpected_keys(body, allowed)
    info = _resolve_otp_target(body)
    raw_code = str(body.get("code", "")).strip()
    digits = re.sub(r"\D", "", raw_code)
    if not (OTP_4_RE.match(digits) or OTP_6_RE.match(digits)):
        raise ValidationError("Please enter a valid verification code.", field="code")
    purpose = clean_text(body.get("purpose", "login"), 24).lower() or "login"
    if purpose not in ("login", "checkout", "link_phone", "link_email"):
        raise ValidationError("Invalid OTP purpose.", field="purpose")
    if purpose == "link_phone" and info["channel"] != "phone":
        raise ValidationError("Phone verification channel mismatch.", field="phone")
    if purpose == "link_email" and info["channel"] != "email":
        raise ValidationError("Email verification channel mismatch.", field="email")
    info["code"] = digits
    info["purpose"] = purpose
    return info


def validate_profile_update(body: dict) -> dict:
    allowed = frozenset({"fullName", "phone10", "phone", "email", "district", "area", "address"})
    reject_unexpected_keys(body, allowed)
    full_name = clean_text(body.get("fullName", ""), 80)
    raw_phone = body.get("phone10") if body.get("phone10") not in (None, "") else body.get("phone", "")
    phone10 = normalize_bd_phone10(raw_phone, required=False)
    district = validate_bd_district(body.get("district", ""), required=False)
    area = clean_text(body.get("area", ""), 80)
    address = clean_text(body.get("address", ""), 220)
    return {
        "fullName": full_name,
        "phone10": phone10,
        "district": district,
        "area": area,
        "address": address,
    }


def validate_create_order(
    body: dict,
    resolve_product_fn: Callable[[str, str], Optional[dict]],
    is_pos: bool,
    session_email: str,
    client_ip: str,
    session_phone10: str = "",
    form_secret: str = "",
    replay_check_fn: Optional[Callable[[str], bool]] = None,
) -> dict:
    # Accept standard checkout keys while ignoring client-computed money/status fields
    allowed = frozenset({
        "orderNo", "timestamp", "channel", "status", "dispatchStage",
        "shippingZone", "shippingFee", "subtotalNum", "totalNum",
        "customerName", "phone", "phone10", "email", "city", "area",
        "streetAddress", "deliveryAddress", "billingAddress", "paymentMethod",
        "couponCode", "discountNum", "items", "cfTurnstileToken", "website_hp",
        "formToken", "clientRequestId",
    })
    reject_unexpected_keys(body, allowed)

    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid order submission.", status_code=400)

    if not is_pos:
        verify_form_timing_token(
            form_secret,
            body.get("formToken", ""),
            min_wait_ms=_resolve_form_timing_policy()[0],
            required=_resolve_form_timing_policy()[1],
        )
        verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip, replay_check_fn=replay_check_fn)

    max_line_items = 25 if is_pos else 10
    max_qty = 20 if is_pos else max(1, int(os.environ.get("URBAIN_MAX_QTY_PER_ITEM", "5")))
    items_in = body.get("items")
    if not isinstance(items_in, list) or not (1 <= len(items_in) <= max_line_items):
        raise ValidationError(f"Order must include between 1 and {max_line_items} line items.", field="items")

    validated_items: List[dict] = []
    subtotal_num = 0
    for idx, it in enumerate(items_in):
        if not isinstance(it, dict):
            raise ValidationError(f"Invalid item entry at position {idx}.", field="items")
        prod = resolve_product_fn(str(it.get("handle", "")), str(it.get("title", "")))
        if not prod:
            raise ValidationError("Unrecognized product in order.", field="items")
        raw_qty = it.get("qty", 1)
        if isinstance(raw_qty, bool) or not isinstance(raw_qty, int):
            if isinstance(raw_qty, str) and raw_qty.isdigit():
                raw_qty = int(raw_qty)
            else:
                raise ValidationError(f"Quantity must be an integer between 1 and {max_qty}.", field="items")
        if not (1 <= raw_qty <= max_qty):
            raise ValidationError(f"Maximum {max_qty} units per item allowed per order.", field="items")

        unit_price = int(prod["price_num"])
        if unit_price <= 0:
            raise ValidationError("Product price unavailable.", status_code=500)
        subtotal_num += unit_price * raw_qty
        raw_img = clean_text(it.get("image", ""), 180)
        safe_img = raw_img if raw_img in prod["images"] else (prod["images"][0] if prod["images"] else "")
        validated_items.append({
            "handle": prod["handle"],
            "title": prod["title"],
            "color": clean_text(it.get("color", "Signature"), 80) or "Signature",
            "price_num": unit_price,
            "qty": raw_qty,
            "image": safe_img,
        })

    if not validated_items:
        raise ValidationError("No valid items in order.", field="items")

    # Authoritative session binding (Email-verified or Phone-verified customer)
    account_key = ""
    verified_p10 = ""
    if is_pos:
        email_val = normalize_and_validate_email(body.get("email", ""), required=False)
    elif str(session_email or "").lower().startswith("phone:"):
        account_key = str(session_email).lower()
        verified_p10 = normalize_bd_phone10(session_phone10 or account_key.replace("phone:", ""), required=True)
        email_val = normalize_and_validate_email(body.get("email", ""), required=False)
    else:
        email_val = normalize_and_validate_email(session_email, required=True)
        account_key = email_val

    pay_raw = clean_text(body.get("paymentMethod", ""), 80) or ("In-Store POS" if is_pos else "Cash on Delivery (COD)")
    payment_method = ALLOWED_PAYMENT_METHODS.get(pay_raw.lower())
    if not payment_method:
        raise ValidationError("Unsupported payment method.", field="paymentMethod")

    is_whatsapp_direct = payment_method == "WhatsApp Direct Order"
    raw_phone = body.get("phone") if body.get("phone") not in (None, "") else body.get("phone10", "")
    phone10 = verified_p10 or normalize_bd_phone10(raw_phone, required=(not is_pos and not is_whatsapp_direct))

    channel = "store" if (is_pos or payment_method == "Studio Pickup") else "online"
    city_raw = clean_text(body.get("city", ""), 60)
    city = validate_bd_district(city_raw, required=(channel == "online" and bool(city_raw))) if city_raw else ""

    if channel == "store":
        shipping_zone = "Banani Flagship Studio"
        shipping_fee = 0
        eta_text = "Completed in Studio" if is_pos else "Ready for Studio Pickup"
    else:
        req_zone = clean_text(body.get("shippingZone", ""), 40)
        is_outside = (req_zone == "Outside Dhaka") or (bool(city) and city.lower() != "dhaka")
        shipping_zone = "Outside Dhaka" if is_outside else "Inside Dhaka"
        shipping_fee = 130 if is_outside else 100
        eta_text = "3 to 4 business days" if is_outside else "2 to 3 business days"

    total_num = subtotal_num + shipping_fee
    cust_name = clean_text(body.get("customerName", ""), 80) or "URBAIN Client"
    area = clean_text(body.get("area", ""), 80)
    street_addr = clean_text(body.get("streetAddress", ""), 200)
    deliv_raw = clean_text(body.get("deliveryAddress", ""), 240)
    if channel == "online" and not is_pos and not is_whatsapp_direct:
        if not (deliv_raw or street_addr) or len(deliv_raw or street_addr) < 4:
            raise ValidationError("Delivery address is required.", field="deliveryAddress")
        reject_gibberish_text(cust_name, "customerName", label="recipient name")
        reject_gibberish_text(deliv_raw or street_addr, "deliveryAddress", label="delivery address")
    delivery_address = deliv_raw or street_addr or (
        "Banani Flagship Studio" if channel == "store" else ("WhatsApp Concierge Inquiry" if is_whatsapp_direct else "")
    )
    billing_address = clean_text(body.get("billingAddress", ""), 240) or "Same as shipping address"

    req_no = clean_text(body.get("orderNo", ""), 20).upper()
    if not re.match(r"^URB-\d{6}$", req_no):
        req_no = ""

    raw_coupon = clean_text(body.get("couponCode", ""), 24).upper()
    if raw_coupon and not COUPON_RE.match(raw_coupon):
        raise ValidationError("Invalid promo code format.", field="couponCode")

    client_req_id = re.sub(r"[^A-Za-z0-9_-]", "", clean_text(body.get("clientRequestId", ""), 64))

    return {
        "order_no_candidate": req_no,
        "client_request_id": client_req_id,
        "coupon_code": raw_coupon,
        "channel": channel,
        "status": "Completed" if is_pos else "Order Confirmed",
        "dispatch_stage": 4 if is_pos else 2,
        "dispatched": bool(is_pos),
        "shipping_zone": shipping_zone,
        "shipping_fee": shipping_fee,
        "subtotal_num": subtotal_num,
        "total_num": total_num,
        "eta_text": eta_text,
        "customer_name": cust_name,
        "phone10": phone10,
        "email": email_val,
        "account_key": account_key,
        "city": city,
        "area": area,
        "street_address": street_addr,
        "delivery_address": delivery_address,
        "billing_address": billing_address,
        "payment_method": payment_method,
        "payment_status": "POS_PAID" if is_pos else ("SSLCOMMERZ_PENDING" if "SSLCommerz" in payment_method else "COD_PENDING"),
        "items": validated_items,
    }


def validate_admin_login(body: dict) -> dict:
    allowed = frozenset({"passcode", "staffId", "totpCode"})
    reject_unexpected_keys(body, allowed)
    pw = clean_text(body.get("passcode", ""), 128)
    if not pw:
        raise ValidationError("Admin passcode is required.", status_code=400, field="passcode")
    staff_id = clean_text(body.get("staffId", ""), 60).lower()
    if staff_id and not STAFF_ID_RE.match(staff_id):
        raise ValidationError("Invalid staff identifier.", status_code=400, field="staffId")
    totp_raw = re.sub(r"\D", "", clean_text(body.get("totpCode", ""), 12))
    if totp_raw and not OTP_6_RE.match(totp_raw):
        raise ValidationError("2FA authenticator code must be 6 digits.", status_code=400, field="totpCode")
    return {"passcode": pw, "staffId": staff_id, "totpCode": totp_raw}


def validate_admin_patch_order(body: dict) -> dict:
    allowed = frozenset({"orderNo", "dispatchStage", "courierNote", "paymentStatus"})
    reject_unexpected_keys(body, allowed, check_privileged=False)
    order_no = clean_text(body.get("orderNo", ""), 24).upper()
    if not ORDER_NO_RE.match(order_no):
        raise ValidationError("Invalid order number.", field="orderNo")
    raw_stage = body.get("dispatchStage", 2)
    if isinstance(raw_stage, bool) or not isinstance(raw_stage, int):
        if isinstance(raw_stage, str) and raw_stage.isdigit():
            raw_stage = int(raw_stage)
        else:
            raise ValidationError("Dispatch stage must be an integer 1..4.", field="dispatchStage")
    if not (1 <= raw_stage <= 4):
        raise ValidationError("Dispatch stage must be between 1 and 4.", field="dispatchStage")
    courier_note = clean_text(body.get("courierNote", ""), 140)
    pay_status = clean_text(body.get("paymentStatus", ""), 32).upper()
    if pay_status and pay_status not in ALLOWED_PAYMENT_STATUSES:
        raise ValidationError("Invalid payment status.", field="paymentStatus")
    return {
        "orderNo": order_no,
        "dispatchStage": raw_stage,
        "courierNote": courier_note,
        "paymentStatus": pay_status,
    }


def validate_track_order_query(raw: str) -> str:
    order_no = clean_text(raw, 24).upper().lstrip("#")
    if re.match(r"^\d{6}$", order_no):
        order_no = "URB-" + order_no
    if not ORDER_NO_RE.match(order_no):
        raise ValidationError("Order not found.", status_code=404, field="order_no")
    return order_no


def validate_address_payload(body: dict) -> dict:
    allowed = frozenset({"label", "recipientName", "phone", "phone10", "district", "area", "streetAddress", "postalCode", "isDefault"})
    reject_unexpected_keys(body, allowed)
    label = clean_text(body.get("label", "Home"), 24) or "Home"
    if label not in ALLOWED_ADDRESS_LABELS:
        raise ValidationError("Address label must be Home, Office, or Custom.", field="label")
    recipient = clean_text(body.get("recipientName", ""), 80)
    if len(recipient) < 2:
        raise ValidationError("Recipient name is required.", field="recipientName")
    raw_phone = body.get("phone") if body.get("phone") not in (None, "") else body.get("phone10", "")
    phone10 = normalize_bd_phone10(raw_phone, required=True)
    district = validate_bd_district(body.get("district", ""), required=True)
    area = clean_text(body.get("area", ""), 80)
    street = clean_text(body.get("streetAddress", ""), 220)
    if len(street) < 4:
        raise ValidationError("Street delivery address is required.", field="streetAddress")
    postal = re.sub(r"[^0-9A-Za-z -]", "", clean_text(body.get("postalCode", ""), 16))
    return {
        "label": label,
        "recipientName": recipient,
        "phone10": phone10,
        "district": district,
        "area": area,
        "streetAddress": street,
        "postalCode": postal,
        "isDefault": bool(body.get("isDefault", False)),
    }


def validate_create_ticket(
    body: dict,
    client_ip: str = "",
    form_secret: str = "",
    replay_check_fn: Optional[Callable[[str], bool]] = None,
) -> dict:
    allowed = frozenset({"orderNo", "category", "subject", "message", "website_hp", "cfTurnstileToken", "formToken"})
    reject_unexpected_keys(body, allowed)
    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid ticket submission.", status_code=400)
    if client_ip:
        verify_form_timing_token(
            form_secret,
            body.get("formToken", ""),
            min_wait_ms=_resolve_form_timing_policy()[0],
            required=_resolve_form_timing_policy()[1],
        )
        verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip, replay_check_fn=replay_check_fn)
    order_no = clean_text(body.get("orderNo", ""), 24).upper()
    if not ORDER_NO_RE.match(order_no):
        raise ValidationError("Please select a valid order number.", field="orderNo")
    category = clean_text(body.get("category", ""), 48)
    if category not in ALLOWED_TICKET_CATEGORIES:
        raise ValidationError("Invalid support category.", field="category")
    subject = clean_text(body.get("subject", ""), 120)
    if len(subject) < 3:
        raise ValidationError("Please provide a short subject.", field="subject")
    reject_gibberish_text(subject, "subject", label="ticket subject")
    message = clean_text(body.get("message", ""), 800)
    if len(message) < 8:
        raise ValidationError("Please describe your request (at least 8 characters).", field="message")
    reject_gibberish_text(message, "message", label="support description")
    return {"orderNo": order_no, "category": category, "subject": subject, "message": message}


def validate_admin_reply_ticket(body: dict) -> dict:
    allowed = frozenset({"ticketNo", "status", "adminReply"})
    reject_unexpected_keys(body, allowed)
    tno = clean_text(body.get("ticketNo", ""), 24).upper()
    if not TICKET_NO_RE.match(tno):
        raise ValidationError("Invalid ticket number.", field="ticketNo")
    status = clean_text(body.get("status", "In Review"), 24)
    if status not in ALLOWED_TICKET_STATUSES:
        raise ValidationError("Invalid ticket status.", field="status")
    reply = clean_text(body.get("adminReply", ""), 600)
    return {"ticketNo": tno, "status": status, "adminReply": reply}


def validate_admin_inventory_patch(body: dict) -> dict:
    allowed = frozenset({"handle", "stockQty", "isActive"})
    reject_unexpected_keys(body, allowed)
    handle = re.sub(r"[^a-z0-9_-]", "", clean_text(body.get("handle", ""), 48).lower())
    if not handle:
        raise ValidationError("Invalid product handle.", field="handle")
    raw_qty = body.get("stockQty")
    if isinstance(raw_qty, bool) or not isinstance(raw_qty, int):
        if isinstance(raw_qty, str) and raw_qty.isdigit():
            raw_qty = int(raw_qty)
        else:
            raise ValidationError("Stock quantity must be an integer 0..10000.", field="stockQty")
    if not (0 <= raw_qty <= 10_000):
        raise ValidationError("Stock quantity must be between 0 and 10,000.", field="stockQty")
    is_active = body.get("isActive")
    if is_active is not None and not isinstance(is_active, bool):
        raise ValidationError("isActive must be boolean.", field="isActive")
    return {"handle": handle, "stockQty": raw_qty, "isActive": is_active}


def validate_admin_coupon_create(body: dict) -> dict:
    allowed = frozenset({"code", "discountType", "discountValue", "minSpend", "maxGlobalUses", "maxPerUser", "expiresDays", "active"})
    reject_unexpected_keys(body, allowed)
    code = clean_text(body.get("code", ""), 24).upper()
    if not COUPON_RE.match(code):
        raise ValidationError("Coupon code must be 3-24 uppercase letters, numbers, '-' or '_'.", field="code")
    dtype = clean_text(body.get("discountType", "PERCENT"), 16).upper()
    if dtype not in ("PERCENT", "FIXED_BDT"):
        raise ValidationError("Discount type must be PERCENT or FIXED_BDT.", field="discountType")

    def parse_int(name: str, lo: int, hi: int, default_val: Optional[int] = None) -> int:
        v = body.get(name, default_val)
        if isinstance(v, bool) or not isinstance(v, int):
            if isinstance(v, str) and v.isdigit():
                v = int(v)
            else:
                raise ValidationError(f"{name} must be an integer.", field=name)
        if not (lo <= v <= hi):
            raise ValidationError(f"{name} must be between {lo} and {hi}.", field=name)
        return v

    dval = parse_int("discountValue", 1, 90 if dtype == "PERCENT" else 100_000)
    min_spend = parse_int("minSpend", 0, 500_000, 0)
    max_global = parse_int("maxGlobalUses", 1, 1_000_000, 100)
    max_per_user = parse_int("maxPerUser", 1, 100, 1)
    exp_days = parse_int("expiresDays", 0, 3650, 30)
    import time as _t
    expires_at = (_t.time() + exp_days * 86400.0) if exp_days > 0 else 0.0
    return {
        "code": code,
        "discountType": dtype,
        "discountValue": dval,
        "minSpend": min_spend,
        "maxGlobalUses": max_global,
        "maxPerUser": max_per_user,
        "expiresAt": expires_at,
        "active": bool(body.get("active", True)),
    }


def validate_admin_coupon_toggle(body: dict) -> dict:
    allowed = frozenset({"code", "active"})
    reject_unexpected_keys(body, allowed)
    code = clean_text(body.get("code", ""), 24).upper()
    if not COUPON_RE.match(code):
        raise ValidationError("Invalid coupon code.", field="code")
    if not isinstance(body.get("active"), bool):
        raise ValidationError("active must be boolean.", field="active")
    return {"code": code, "active": body["active"]}


def validate_coupon_preview(
    body: dict,
    resolve_product_fn: Callable[[str, str], Optional[dict]],
    client_ip: str = "",
    replay_check_fn: Optional[Callable[[str], bool]] = None,
    form_secret: str = "",
) -> dict:
    allowed = frozenset({"code", "items", "website_hp", "cfTurnstileToken", "formToken"})
    reject_unexpected_keys(body, allowed)
    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid promo request.", status_code=400)
    if form_secret and clean_text(body.get("formToken", ""), 128):
        min_ms, req_tok = _resolve_form_timing_policy()
        verify_form_timing_token(form_secret, body.get("formToken", ""), min_wait_ms=min_ms, required=req_tok)
    if client_ip:
        verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip, replay_check_fn=replay_check_fn)
    code = clean_text(body.get("code", ""), 24).upper()
    if not COUPON_RE.match(code):
        raise ValidationError("Invalid promo code format.", field="code")
    items = body.get("items")
    if not isinstance(items, list) or not (1 <= len(items) <= 25):
        raise ValidationError("Cart items required to validate promo code.", field="items")
    subtotal = 0
    for it in items:
        if not isinstance(it, dict):
            raise ValidationError("Invalid item entry.", field="items")
        prod = resolve_product_fn(str(it.get("handle", "")), str(it.get("title", "")))
        if not prod:
            raise ValidationError("Unrecognized product in cart.", field="items")
        q = it.get("qty", 1)
        if isinstance(q, bool) or not isinstance(q, int) or not (1 <= q <= 20):
            if isinstance(q, str) and q.isdigit() and 1 <= int(q) <= 20:
                q = int(q)
            else:
                raise ValidationError("Invalid quantity.", field="items")
        subtotal += int(prod["price_num"]) * q
    return {"code": code, "subtotalNum": subtotal}


def validate_admin_staff_create(body: dict) -> dict:
    allowed = frozenset({"staffId", "displayName", "role", "passcode", "totpSecret"})
    reject_unexpected_keys(body, allowed, check_privileged=False)
    sid = clean_text(body.get("staffId", ""), 60).lower()
    if not STAFF_ID_RE.match(sid) or sid in ("founder", "admin@urbain"):
        raise ValidationError("Staff ID must be 3-60 lowercase characters (e.g. ops@urbain).", field="staffId")
    dname = clean_text(body.get("displayName", ""), 80)
    if len(dname) < 2:
        raise ValidationError("Display name required.", field="displayName")
    role = clean_text(body.get("role", ""), 24).upper()
    if role not in ALLOWED_ADMIN_ROLES:
        raise ValidationError("Invalid staff role.", field="role")
    pw = clean_text(body.get("passcode", ""), 128)
    if len(pw) < 10:
        raise ValidationError("Staff passcode must be at least 10 characters.", field="passcode")
    totp = re.sub(r"[^A-Za-z2-7]", "", clean_text(body.get("totpSecret", ""), 64)).upper()
    if totp and len(totp) < 16:
        raise ValidationError("Optional TOTP Base32 secret must be at least 16 chars.", field="totpSecret")
    return {"staffId": sid, "displayName": dname, "role": role, "passcode": pw, "totpSecret": totp}


def validate_blocklist_entry(body: dict) -> dict:
    allowed = frozenset({"entityType", "entityValue", "reason"})
    reject_unexpected_keys(body, allowed)
    etype = clean_text(body.get("entityType", ""), 16).lower()
    if etype not in ("phone", "email", "ip"):
        raise ValidationError("Block type must be phone, email, or ip.", field="entityType")
    raw_val = clean_text(body.get("entityValue", ""), 120)
    if etype == "phone":
        digits = re.sub(r"\D", "", raw_val)
        if digits.startswith("880") and len(digits) == 13:
            digits = digits[3:]
        elif digits.startswith("0") and len(digits) == 11:
            digits = digits[1:]
        if not (len(digits) == 10 and re.match(r"^1[3-9]\d{8}$", digits)):
            raise ValidationError("Please enter a valid 11-digit BD mobile number to block.", field="entityValue")
        norm_val = digits
    elif etype == "email":
        norm_val = normalize_and_validate_email(raw_val, required=True)
    else:
        try:
            norm_val = str(ipaddress.ip_address(raw_val))
        except ValueError:
            raise ValidationError("Please enter a valid IPv4 or IPv6 address.", field="entityValue")
    reason = clean_text(body.get("reason", ""), 200) or "Fraud / Fake Order Abuse"
    return {"entityType": etype, "entityValue": norm_val, "reason": reason}


def validate_chat_message(
    body: dict,
    client_ip: str = "",
    form_secret: str = "",
    replay_check_fn: Optional[Callable[[str], bool]] = None,
) -> dict:
    """Strict input validation & bot guard for public/authenticated /api/chat requests."""
    allowed = frozenset({"message", "conversationHistory", "website_hp", "cfTurnstileToken", "formToken"})
    reject_unexpected_keys(body, allowed)

    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid chat request.", status_code=400)

    if client_ip:
        min_ms, req_tok = _resolve_form_timing_policy()
        verify_form_timing_token(form_secret, body.get("formToken", ""), min_wait_ms=min_ms, required=req_tok)
        verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip, replay_check_fn=replay_check_fn)

    raw_msg = body.get("message")
    if not isinstance(raw_msg, str):
        raise ValidationError("Please enter a valid message.", field="message")
    if len(raw_msg.strip()) > 500:
        raise ValidationError("Message must be 500 characters or fewer.", field="message")
    message = clean_text(raw_msg, 500)
    if len(message) < 2:
        raise ValidationError("Please enter your question (at least 2 characters).", field="message")
    if _REPEAT_CHAR_RE.search(message):
        raise ValidationError("Please enter a valid question.", field="message")

    clean_hist: List[dict] = []
    raw_hist = body.get("conversationHistory", [])
    if raw_hist is not None:
        if not isinstance(raw_hist, list) or len(raw_hist) > 6:
            raise ValidationError("Conversation history limited to 6 messages.", field="conversationHistory")
        for turn in raw_hist:
            if not isinstance(turn, dict):
                raise ValidationError("Invalid history item.", field="conversationHistory")
            if not set(turn.keys()).issubset({"role", "content"}):
                raise ValidationError("Unexpected field in conversationHistory.", field="conversationHistory")
            role = clean_text(turn.get("role", ""), 16).lower()
            if role not in ("user", "assistant"):
                raise ValidationError("Chat history role must strictly be user or assistant.", field="conversationHistory")
            content = clean_text(turn.get("content", ""), 400)
            if content:
                clean_hist.append({"role": role, "content": content})

    return {
        "message": message,
        "history": clean_hist,
    }
