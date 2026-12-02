"""Server-authoritative SSLCommerz v4 payment client & tamper-proof IPN validator for URBAIN."""

import hashlib
import hmac
import json
import os
import ssl
import urllib.parse
import urllib.request
from typing import Dict


SANDBOX_BASE_URL = "https://sandbox.sslcommerz.com"
LIVE_BASE_URL = "https://securepay.sslcommerz.com"
ALLOWED_GATEWAY_HOSTS = frozenset({"sandbox.sslcommerz.com", "securepay.sslcommerz.com"})


def get_credentials() -> Dict[str, str]:
    store_id = os.environ.get("SSLCOMMERZ_STORE_ID", "").strip()
    store_passwd = os.environ.get("SSLCOMMERZ_STORE_PASSWD", "").strip()
    is_live = os.environ.get("SSLCOMMERZ_IS_LIVE", "").strip().lower() in ("1", "true", "yes")
    return {
        "store_id": store_id,
        "store_passwd": store_passwd,
        "is_live": is_live,
        "base_url": LIVE_BASE_URL if is_live else SANDBOX_BASE_URL,
    }


def is_sslcommerz_configured() -> bool:
    creds = get_credentials()
    return bool(creds["store_id"] and creds["store_passwd"])


def validate_gateway_redirect_url(raw_url: str) -> str:
    """Ensure SSLCommerz redirect URL strictly belongs to verified SSLCommerz HTTPS hosts."""
    u = str(raw_url or "").strip()
    parsed = urllib.parse.urlparse(u)
    host = (parsed.hostname or "").lower()
    if parsed.scheme.lower() != "https" or host not in ALLOWED_GATEWAY_HOSTS:
        raise ValueError("Untrusted SSLCommerz gateway redirect URL rejected.")
    return u


def init_sslcommerz_session(order: dict, public_origin: str, tran_id: str) -> dict:
    """Create server-side SSLCommerz Checkout Session v4 using authoritative BDT totals."""
    creds = get_credentials()
    if not (creds["store_id"] and creds["store_passwd"]):
        raise RuntimeError("SSLCommerz credentials missing on server.")

    origin = public_origin.rstrip("/")
    items = order.get("items") or []
    item_summary = ", ".join(f"{it.get('title', 'URBAIN Piece')} x{int(it.get('qty', 1))}" for it in items[:5])[:220] or "URBAIN Leather Craft"
    total_qty = sum(max(1, int(it.get("qty", 1))) for it in items) or 1
    cus_email = str(order.get("email") or "").strip() or "concierge@urbain.com.bd"
    cus_phone = ("0" + str(order.get("phone10") or "").strip()) if order.get("phone10") else "01774041984"

    form_fields = {
        "store_id": creds["store_id"],
        "store_passwd": creds["store_passwd"],
        "total_amount": f"{int(order['totalNum']):.2f}",
        "currency": "BDT",
        "tran_id": tran_id,
        "success_url": f"{origin}/api/payments/sslcommerz/success",
        "fail_url": f"{origin}/api/payments/sslcommerz/fail",
        "cancel_url": f"{origin}/api/payments/sslcommerz/cancel",
        "ipn_url": f"{origin}/api/payments/sslcommerz/ipn",
        "emi_option": "0",
        "cus_name": str(order.get("customerName") or "URBAIN Client")[:50],
        "cus_email": cus_email[:50],
        "cus_add1": str(order.get("deliveryAddress") or "Dhaka")[:50],
        "cus_city": str(order.get("city") or "Dhaka")[:50],
        "cus_country": "Bangladesh",
        "cus_phone": cus_phone[:20],
        "shipping_method": "Courier" if order.get("channel") == "online" else "NO",
        "num_of_item": str(total_qty),
        "ship_name": str(order.get("customerName") or "URBAIN Client")[:50],
        "ship_add1": str(order.get("deliveryAddress") or "Dhaka")[:50],
        "ship_city": str(order.get("city") or "Dhaka")[:50],
        "ship_country": "Bangladesh",
        "product_name": item_summary,
        "product_category": "Leather Goods",
        "product_profile": "physical-goods",
        "value_a": str(order["orderNo"]),
    }
    body = urllib.parse.urlencode(form_fields).encode("utf-8")
    url = f"{creds['base_url']}/gwprocess/v4/api.php"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, context=ctx, timeout=12.0) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))

    if str(data.get("status", "")).upper() != "SUCCESS" or not data.get("GatewayPageURL"):
        reason = str(data.get("failedreason") or "Unable to initiate SSLCommerz session.")
        raise ValueError(reason)

    gateway_url = validate_gateway_redirect_url(str(data["GatewayPageURL"]))
    return {
        "gatewayUrl": gateway_url,
        "sessionkey": str(data.get("sessionkey") or ""),
    }


def verify_ipn_md5_sign(params: Dict[str, str], store_passwd: str = "") -> bool:
    """Verify SSLCommerz IPN MD5 signature (`verify_sign` / `verify_key`) with constant-time compare."""
    pwd = store_passwd or get_credentials()["store_passwd"]
    verify_sign = str(params.get("verify_sign") or "").strip().lower()
    verify_key = str(params.get("verify_key") or "").strip()
    if not verify_sign or not verify_key or not pwd:
        return False

    keys = [k.strip() for k in verify_key.split(",") if k.strip() and k.strip() not in ("verify_sign", "verify_key")]
    hashed_pwd = hashlib.md5(pwd.encode("utf-8"), usedforsecurity=False).hexdigest()

    # Standard SSLCommerz v4 specification uses md5(store_passwd) + sorted fields
    pairs_hashed = {k: str(params.get(k, "")) for k in keys if k in params}
    pairs_hashed["store_passwd"] = hashed_pwd
    raw_v4 = "".join(f"{k}={pairs_hashed[k]}&" for k in sorted(pairs_hashed.keys()))
    sig_v4 = hashlib.md5(raw_v4.encode("utf-8"), usedforsecurity=False).hexdigest().lower()

    # Variant without trailing '&'
    sig_v4_no_amp = hashlib.md5(raw_v4.rstrip("&").encode("utf-8"), usedforsecurity=False).hexdigest().lower()
    return hmac.compare_digest(sig_v4, verify_sign) or hmac.compare_digest(sig_v4_no_amp, verify_sign)


def validate_sslcommerz_transaction(
    val_id: str,
    expected_tran_id: str,
    expected_amount_bdt: int,
) -> dict:
    """Mandatory Server-to-Server SSLCommerz Order Validation API verification.

    Strictly checks status in ('VALID','VALIDATED'), tran_id match, currency_type == 'BDT',
    and exact BDT amount match to block 1-BDT payment tampering.
    """
    vid = str(val_id or "").strip()
    if not vid:
        raise ValueError("Missing SSLCommerz val_id.")
    creds = get_credentials()
    if not (creds["store_id"] and creds["store_passwd"]):
        raise RuntimeError("SSLCommerz credentials missing on server.")

    qs = urllib.parse.urlencode({
        "val_id": vid,
        "store_id": creds["store_id"],
        "store_passwd": creds["store_passwd"],
        "format": "json",
    })
    url = f"{creds['base_url']}/validator/api/validationserverAPI.php?{qs}"
    req = urllib.request.Request(url, headers={"Accept": "application/json"}, method="GET")
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, context=ctx, timeout=12.0) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))

    status = str(data.get("status") or "").upper()
    if status not in ("VALID", "VALIDATED"):
        raise ValueError(f"SSLCommerz transaction status not valid ({status or 'UNKNOWN'}).")

    resp_tran = str(data.get("tran_id") or "").strip()
    if resp_tran != expected_tran_id:
        raise ValueError("Transaction ID mismatch against order record.")

    currency_type = str(data.get("currency_type") or data.get("currency") or "").upper()
    if currency_type != "BDT":
        raise ValueError(f"Invalid currency ({currency_type}); BDT strictly required.")

    try:
        paid_amount = float(data.get("amount") or 0)
    except (TypeError, ValueError):
        raise ValueError("Invalid payment amount returned by SSLCommerz.")

    if abs(paid_amount - float(expected_amount_bdt)) > 0.01:
        raise ValueError("Tampered payment amount detected: amount mismatch.")

    return {
        "valid": True,
        "status": status,
        "valId": str(data.get("val_id") or vid)[:80],
        "tranId": resp_tran,
        "amount": paid_amount,
        "currency": "BDT",
        "bankTranId": str(data.get("bank_tran_id") or "")[:80],
        "cardType": str(data.get("card_type") or "")[:80],
        "cardIssuer": str(data.get("card_issuer") or "")[:80],
    }
