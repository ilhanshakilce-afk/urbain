"""
URBAIN — Strict Server-Side Request Validation & Anti-Tampering Layer
Enforces strict field allowlists, mass-assignment rejection, E.164/BD phone
normalization, disposable-email blocking, 64-district checks, authoritative
server-side pricing, and optional Cloudflare Turnstile verification.
"""
import json
import os
import re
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
    "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com",
    "sharklasers.com", "dispostable.com", "getnada.com", "fakeinbox.com",
    "throwawaymail.com", "maildrop.cc", "mintemail.com",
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

EMAIL_RE = re.compile(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$")
OTP_4_RE = re.compile(r"^\d{4}$")
OTP_6_RE = re.compile(r"^\d{6}$")
ORDER_NO_RE = re.compile(r"^URB-[A-Z0-9]{4,16}$")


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


def verify_turnstile_if_configured(token: str, client_ip: str) -> None:
    secret = os.environ.get("TURNSTILE_SECRET_KEY", "").strip()
    if not secret:
        return
    clean_tok = clean_text(token, 2048)
    if not clean_tok:
        raise ValidationError("Bot verification challenge required.", status_code=403, field="cfTurnstileToken")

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


def validate_send_otp(body: dict, client_ip: str) -> dict:
    allowed = frozenset({"email", "purpose", "cfTurnstileToken", "website_hp"})
    reject_unexpected_keys(body, allowed)
    # Silent honeypot check
    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid request.", status_code=400)
    verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip)
    email = normalize_and_validate_email(body.get("email"), required=True)
    purpose = clean_text(body.get("purpose", "login"), 24).lower() or "login"
    if purpose not in ("login", "checkout"):
        raise ValidationError("Invalid OTP purpose.", field="purpose")
    return {"email": email, "purpose": purpose}


def validate_verify_otp(body: dict) -> dict:
    allowed = frozenset({"email", "code", "purpose"})
    reject_unexpected_keys(body, allowed)
    email = normalize_and_validate_email(body.get("email"), required=True)
    raw_code = str(body.get("code", "")).strip()
    digits = re.sub(r"\D", "", raw_code)
    if not (OTP_4_RE.match(digits) or OTP_6_RE.match(digits)):
        raise ValidationError("Please enter a valid verification code.", field="code")
    purpose = clean_text(body.get("purpose", "login"), 24).lower() or "login"
    if purpose not in ("login", "checkout"):
        raise ValidationError("Invalid OTP purpose.", field="purpose")
    return {"email": email, "code": digits, "purpose": purpose}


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
) -> dict:
    # Accept standard checkout keys while ignoring client-computed money/status fields
    allowed = frozenset({
        "orderNo", "timestamp", "channel", "status", "dispatchStage",
        "shippingZone", "shippingFee", "subtotalNum", "totalNum",
        "customerName", "phone", "phone10", "email", "city", "area",
        "streetAddress", "deliveryAddress", "billingAddress", "paymentMethod",
        "items", "cfTurnstileToken", "website_hp",
    })
    reject_unexpected_keys(body, allowed)

    if clean_text(body.get("website_hp", ""), 80):
        raise ValidationError("Invalid order submission.", status_code=400)

    if not is_pos:
        verify_turnstile_if_configured(body.get("cfTurnstileToken", ""), client_ip)

    items_in = body.get("items")
    if not isinstance(items_in, list) or not (1 <= len(items_in) <= 25):
        raise ValidationError("Invalid order items.", field="items")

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
                raise ValidationError("Quantity must be an integer between 1 and 20.", field="items")
        if not (1 <= raw_qty <= 20):
            raise ValidationError("Quantity must be between 1 and 20.", field="items")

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

    # Authoritative email binding
    if is_pos:
        email_val = normalize_and_validate_email(body.get("email", ""), required=False)
    else:
        email_val = normalize_and_validate_email(session_email, required=True)

    pay_raw = clean_text(body.get("paymentMethod", ""), 80) or ("In-Store POS" if is_pos else "Cash on Delivery (COD)")
    payment_method = ALLOWED_PAYMENT_METHODS.get(pay_raw.lower())
    if not payment_method:
        raise ValidationError("Unsupported payment method.", field="paymentMethod")

    is_whatsapp_direct = payment_method == "WhatsApp Direct Order"
    raw_phone = body.get("phone") if body.get("phone") not in (None, "") else body.get("phone10", "")
    phone10 = normalize_bd_phone10(raw_phone, required=(not is_pos and not is_whatsapp_direct))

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
    if channel == "online" and not is_pos and not is_whatsapp_direct and not (deliv_raw or street_addr):
        raise ValidationError("Delivery address is required.", field="deliveryAddress")
    delivery_address = deliv_raw or street_addr or (
        "Banani Flagship Studio" if channel == "store" else ("WhatsApp Concierge Inquiry" if is_whatsapp_direct else "")
    )
    billing_address = clean_text(body.get("billingAddress", ""), 240) or "Same as shipping address"

    req_no = clean_text(body.get("orderNo", ""), 20).upper()
    if not re.match(r"^URB-\d{6}$", req_no):
        req_no = ""

    return {
        "order_no_candidate": req_no,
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
        "city": city,
        "area": area,
        "street_address": street_addr,
        "delivery_address": delivery_address,
        "billing_address": billing_address,
        "payment_method": payment_method,
        "payment_status": "POS_PAID" if is_pos else ("SSLCOMMERZ_PENDING" if "SSLCommerz" in payment_method else "COD_PENDING"),
        "items": validated_items,
    }


def validate_admin_login(body: dict) -> str:
    allowed = frozenset({"passcode"})
    reject_unexpected_keys(body, allowed)
    pw = clean_text(body.get("passcode", ""), 128)
    if not pw:
        raise ValidationError("Admin passcode is required.", status_code=400, field="passcode")
    return pw


def validate_admin_patch_order(body: dict) -> dict:
    allowed = frozenset({"orderNo", "dispatchStage", "courierNote"})
    reject_unexpected_keys(body, allowed)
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
    return {
        "orderNo": order_no,
        "dispatchStage": raw_stage,
        "courierNote": courier_note,
    }


def validate_track_order_query(raw: str) -> str:
    order_no = clean_text(raw, 24).upper().lstrip("#")
    if re.match(r"^\d{6}$", order_no):
        order_no = "URB-" + order_no
    if not ORDER_NO_RE.match(order_no):
        raise ValidationError("Order not found.", status_code=404, field="order_no")
    return order_no
