"""
URBAIN — Managed Redis Rate Limiting, OTP State & Session Cache Layer
Supports:
  1. Upstash Serverless Redis REST API (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
  2. Standard / TLS Redis via redis-py (REDIS_URL)
  3. Development-only thread-safe in-memory store (disabled in production unless explicitly allowed)
"""
import json
import os
import threading
import time
import urllib.error
import urllib.request
from typing import Any, Optional, Tuple

try:
    import redis as redis_lib
except ImportError:
    redis_lib = None


class RedisUnavailableError(RuntimeError):
    """Raised when Redis is required in production or fails closed."""


class _UpstashRestClient:
    """Zero-connection-overhead Upstash Redis REST client over HTTPS."""

    def __init__(self, rest_url: str, rest_token: str, timeout: float = 2.5):
        self.base_url = rest_url.rstrip("/")
        self.token = rest_token
        self.timeout = timeout

    def _call(self, path: str, payload: Any) -> Any:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def command(self, *args: Any) -> Any:
        res = self._call("", list(args))
        if isinstance(res, dict) and res.get("error"):
            raise RedisUnavailableError(str(res["error"]))
        return res.get("result") if isinstance(res, dict) else res

    def pipeline(self, commands: list) -> list:
        res = self._call("/pipeline", commands)
        if not isinstance(res, list):
            raise RedisUnavailableError("Invalid Upstash pipeline response")
        out = []
        for item in res:
            if isinstance(item, dict) and item.get("error"):
                raise RedisUnavailableError(str(item["error"]))
            out.append(item.get("result") if isinstance(item, dict) else item)
        return out


# Atomic sliding/fixed window script: increments key and ensures TTL exists in one step
_LUA_RATE_LIMIT = """
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local pttl = redis.call("PTTL", KEYS[1])
if pttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return {current, pttl}
"""

_LUA_INCR_ATTEMPTS = """
local val = redis.call("GET", KEYS[1])
if not val then
  return nil
end
local data = cjson.decode(val)
data["attempts"] = (tonumber(data["attempts"]) or 0) + 1
local pttl = redis.call("PTTL", KEYS[1])
if pttl <= 0 then
  redis.call("DEL", KEYS[1])
  return nil
end
redis.call("SET", KEYS[1], cjson.encode(data), "PX", pttl)
return data["attempts"]
"""


class UrbainRedisStore:
    def __init__(self, env: str = "development"):
        self.env = env
        self._lock = threading.Lock()
        self._mem_rates: dict = {}
        self._mem_kv: dict = {}
        self._mode = "memory-dev"
        self._upstash: Optional[_UpstashRestClient] = None
        self._redis_cli = None
        self._rate_sha: Optional[str] = None

        rest_url = os.environ.get("UPSTASH_REDIS_REST_URL", "").strip()
        rest_tok = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "").strip()
        redis_url = os.environ.get("REDIS_URL", "").strip()

        if rest_url and rest_tok:
            if not rest_url.startswith("https://") and self.env == "production":
                raise RuntimeError("UPSTASH_REDIS_REST_URL must use https:// in production.")
            self._upstash = _UpstashRestClient(rest_url, rest_tok)
            self._mode = "upstash-rest"
        elif redis_url:
            if redis_lib is None:
                raise RuntimeError("REDIS_URL is configured but the 'redis' package is not installed.")
            if self.env == "production" and not (
                redis_url.startswith("rediss://") or "localhost" in redis_url or "127.0.0.1" in redis_url
            ):
                raise RuntimeError("Managed REDIS_URL must use TLS (rediss://) in production.")
            self._redis_cli = redis_lib.Redis.from_url(
                redis_url,
                decode_responses=True,
                socket_connect_timeout=2.5,
                socket_timeout=2.5,
                health_check_interval=30,
            )
            self._mode = "redis-tcp"
        elif self.env == "production" and os.environ.get("URBAIN_ALLOW_MEMORY_REDIS_IN_PROD") != "1":
            raise RuntimeError(
                "URBAIN_ENV=production requires UPSTASH_REDIS_REST_URL+UPSTASH_REDIS_REST_TOKEN or REDIS_URL."
            )

    @property
    def mode(self) -> str:
        return self._mode

    def ping(self) -> bool:
        try:
            if self._mode == "upstash-rest" and self._upstash:
                return str(self._upstash.command("PING")).upper() == "PONG"
            if self._mode == "redis-tcp" and self._redis_cli:
                return bool(self._redis_cli.ping())
            return True
        except Exception:
            return False

    # ---------------- Rate Limiting ----------------
    def check_rate_limit(
        self,
        actor: str,
        action: str,
        max_hits: int,
        window_sec: int,
        fail_closed: bool = True,
    ) -> Tuple[bool, int, int]:
        """Returns (allowed, remaining, retry_after_sec)."""
        key = f"urbain:rl:{action}:{actor}"
        window_ms = max(1000, int(window_sec * 1000))

        try:
            if self._mode == "upstash-rest" and self._upstash:
                res = self._upstash.command("EVAL", _LUA_RATE_LIMIT, 1, key, window_ms)
                count = int(res[0])
                pttl_ms = max(0, int(res[1]))
                allowed = count <= max_hits
                rem = max(0, max_hits - count)
                retry_sec = max(1, (pttl_ms + 999) // 1000) if not allowed else 0
                return allowed, rem, retry_sec

            if self._mode == "redis-tcp" and self._redis_cli:
                res = self._redis_cli.eval(_LUA_RATE_LIMIT, 1, key, window_ms)
                count = int(res[0])
                pttl_ms = max(0, int(res[1]))
                allowed = count <= max_hits
                rem = max(0, max_hits - count)
                retry_sec = max(1, (pttl_ms + 999) // 1000) if not allowed else 0
                return allowed, rem, retry_sec
        except Exception:
            if fail_closed and self.env == "production":
                return False, 0, max(5, min(60, window_sec))
            # In dev/non-critical lookup if Redis unreachable, fall back to memory limiter cleanly
            pass

        now = time.time()
        with self._lock:
            hits = [t for t in self._mem_rates.get(key, []) if now - t < window_sec]
            if len(hits) >= max_hits:
                self._mem_rates[key] = hits
                oldest = hits[0] if hits else now
                retry_sec = max(1, int(window_sec - (now - oldest)) + 1)
                return False, 0, retry_sec
            hits.append(now)
            self._mem_rates[key] = hits
            return True, max(0, max_hits - len(hits)), 0

    # ---------------- Ephemeral JSON KV Helpers ----------------
    def _set_json(self, key: str, value: dict, ttl_sec: int) -> None:
        raw = json.dumps(value)
        ttl = max(1, int(ttl_sec))
        if self._mode == "upstash-rest" and self._upstash:
            self._upstash.command("SET", key, raw, "EX", ttl)
            return
        if self._mode == "redis-tcp" and self._redis_cli:
            self._redis_cli.set(key, raw, ex=ttl)
            return
        with self._lock:
            self._mem_kv[key] = (raw, time.time() + ttl)

    def _get_json(self, key: str) -> Optional[dict]:
        raw = None
        if self._mode == "upstash-rest" and self._upstash:
            raw = self._upstash.command("GET", key)
        elif self._mode == "redis-tcp" and self._redis_cli:
            raw = self._redis_cli.get(key)
        else:
            with self._lock:
                entry = self._mem_kv.get(key)
                if entry:
                    val, exp = entry
                    if time.time() <= exp:
                        raw = val
                    else:
                        self._mem_kv.pop(key, None)
        if not raw:
            return None
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    def _delete(self, key: str) -> Optional[dict]:
        if self._mode == "upstash-rest" and self._upstash:
            res = self._upstash.pipeline([["GET", key], ["DEL", key]])
            raw = res[0]
            return json.loads(raw) if raw else None
        if self._mode == "redis-tcp" and self._redis_cli:
            pipe = self._redis_cli.pipeline()
            pipe.get(key)
            pipe.delete(key)
            res = pipe.execute()
            raw = res[0]
            return json.loads(raw) if raw else None
        with self._lock:
            entry = self._mem_kv.pop(key, None)
            if entry:
                raw, exp = entry
                if time.time() <= exp:
                    return json.loads(raw)
        return None

    # ---------------- OTP & Session Operations ----------------
    def store_otp(self, purpose: str, email: str, code_hash: str, ttl_sec: int) -> None:
        key = f"urbain:otp:{purpose}:{email}"
        self._set_json(
            key,
            {"code_hash": code_hash, "attempts": 0, "expires_at": time.time() + ttl_sec},
            ttl_sec,
        )

    def get_otp(self, purpose: str, email: str) -> Optional[dict]:
        return self._get_json(f"urbain:otp:{purpose}:{email}")

    def increment_otp_attempts(self, purpose: str, email: str) -> Optional[int]:
        key = f"urbain:otp:{purpose}:{email}"
        if self._mode == "upstash-rest" and self._upstash:
            res = self._upstash.command("EVAL", _LUA_INCR_ATTEMPTS, 1, key)
            return int(res) if res is not None else None
        if self._mode == "redis-tcp" and self._redis_cli:
            res = self._redis_cli.eval(_LUA_INCR_ATTEMPTS, 1, key)
            return int(res) if res is not None else None
        with self._lock:
            entry = self._mem_kv.get(key)
            if not entry:
                return None
            raw, exp = entry
            if time.time() > exp:
                self._mem_kv.pop(key, None)
                return None
            data = json.loads(raw)
            data["attempts"] = int(data.get("attempts", 0)) + 1
            self._mem_kv[key] = (json.dumps(data), exp)
            return data["attempts"]

    def consume_otp(self, purpose: str, email: str) -> Optional[dict]:
        return self._delete(f"urbain:otp:{purpose}:{email}")

    def cache_session(self, token_hash: str, payload: dict, ttl_sec: int) -> None:
        self._set_json(f"urbain:sess:{token_hash}", payload, min(ttl_sec, 3600))

    def get_cached_session(self, token_hash: str) -> Optional[dict]:
        return self._get_json(f"urbain:sess:{token_hash}")

    def revoke_session(self, token_hash: str) -> None:
        self._delete(f"urbain:sess:{token_hash}")

    def claim_once(self, namespace: str, key: str, ttl_sec: int, fail_closed: bool = True) -> bool:
        """Atomic single-use claim (SET NX EX); returns True on first claim, False on replay."""
        full_key = f"urbain:once:{namespace}:{key}"
        ttl = max(1, int(ttl_sec))
        try:
            if self._mode == "upstash-rest" and self._upstash:
                res = self._upstash.command("SET", full_key, "1", "EX", ttl, "NX")
                return str(res).upper() == "OK"
            if self._mode == "redis-tcp" and self._redis_cli:
                return bool(self._redis_cli.set(full_key, "1", ex=ttl, nx=True))
        except Exception:
            if fail_closed and self.env == "production":
                return False
        now = time.time()
        with self._lock:
            entry = self._mem_kv.get(full_key)
            if entry and now <= entry[1]:
                return False
            self._mem_kv[full_key] = ("1", now + ttl)
            return True

    def release_claim(self, namespace: str, key: str) -> None:
        """Release a single-use claim key (e.g. when user cancels gateway checkout and retries)."""
        if key:
            self._delete(f"urbain:once:{namespace}:{key}")

    def track_distinct_in_window(self, actor_key: str, member: str, max_unique: int, window_sec: int) -> bool:
        """Track distinct targets per actor within a sliding/rolling window to stop SMS spraying."""
        full_key = f"urbain:distinct:{actor_key}"
        cur = self._get_json(full_key) or {"items": [], "expires_at": time.time() + window_sec}
        now = time.time()
        if now > float(cur.get("expires_at", 0)):
            items = []
            exp = now + window_sec
        else:
            items = list(cur.get("items") or [])
            exp = float(cur.get("expires_at"))
        if member in items:
            return True
        if len(items) >= max_unique:
            return False
        items.append(member)
        rem_ttl = max(1, int(exp - now))
        self._set_json(full_key, {"items": items, "expires_at": exp}, rem_ttl)
        return True
