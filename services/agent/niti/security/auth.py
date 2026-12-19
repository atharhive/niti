"""Two-layer local authentication for Niti approvals & sidecar IPC (ADR-0005).

Layer 1: Per-session CSPRNG IPC token (``X-Niti-Session-Token``) required on
         every API route except ``GET /health`` and ``POST /auth/bootstrap``.
         Prevents arbitrary local processes / SSRF scripts from driving Niti.
Layer 2: Partner PIN (salted PBKDF2-HMAC-SHA256, 600k iterations) issuing
         short-lived HMAC-SHA256 ``X-Niti-Approval-Token`` credentials bound
         to the active session and approval epoch. Required for approving,
         editing, rejecting actions, flushing the outbox, and driving Tally.

Pure Python stdlib — zero external dependencies (ADR-0002).
"""

from __future__ import annotations

import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

PIN_RE = re.compile(r"^[0-9]{4,8}$")
_PBKDF2_ITERATIONS = 600_000
_MAX_FAILURES = 5
_LOCKOUT_SECONDS = 60.0
_APPROVAL_TTL_SECONDS = 900  # 15 minutes


def canonical_payload_sha256(tool_name: str, arguments: dict[str, object]) -> str:
    """Stable SHA-256 hash over tool name + canonically serialized arguments."""
    canonical = json.dumps(
        {"tool_name": tool_name, "arguments": arguments},
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def _hash_pin(pin: str, salt: bytes) -> str:
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, _PBKDF2_ITERATIONS)
    return digest.hex()


class PartnerAuthStore:
    """Persists only salted PBKDF2-HMAC-SHA256 hash of the CA Partner PIN."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._failures = 0
        self._locked_until = 0.0

    def is_configured(self) -> bool:
        return self.path.is_file()

    def setup_pin(self, pin: str) -> None:
        if not PIN_RE.match(pin):
            raise ValueError("Partner PIN must be 4 to 8 digits")
        if self.is_configured():
            raise FileExistsError("Partner PIN is already configured")
        salt = os.urandom(16)
        record = {
            "algo": "pbkdf2_sha256",
            "iterations": _PBKDF2_ITERATIONS,
            "salt": salt.hex(),
            "hash": _hash_pin(pin, salt),
            "configured_at": datetime.now(UTC).isoformat(),
        }
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(record, indent=2), encoding="utf-8")
        with contextlib.suppress(OSError):
            os.chmod(self.path, 0o600)

    def verify_pin(self, pin: str, *, now: float | None = None) -> bool:
        current = time.monotonic() if now is None else now
        if current < self._locked_until:
            raise PermissionError("Too many failed PIN attempts; wait before retrying")
        if not self.is_configured():
            return False
        record = json.loads(self.path.read_text(encoding="utf-8"))
        salt = bytes.fromhex(str(record["salt"]))
        expected = str(record["hash"])
        iterations = int(record.get("iterations", _PBKDF2_ITERATIONS))
        candidate = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, iterations).hex()
        if hmac.compare_digest(candidate, expected):
            self._failures = 0
            self._locked_until = 0.0
            return True
        self._failures += 1
        if self._failures >= _MAX_FAILURES:
            self._locked_until = current + _LOCKOUT_SECONDS
            self._failures = 0
        return False


class SessionAuthManager:
    """Manages Layer 1 session IPC token and Layer 2 HMAC approval tokens."""

    def __init__(
        self,
        pin_store: PartnerAuthStore,
        *,
        session_token: str | None = None,
        allow_dev_bootstrap: bool = False,
        approval_ttl_seconds: int = _APPROVAL_TTL_SECONDS,
    ) -> None:
        self.pin_store = pin_store
        env_token = os.environ.get("NITI_SESSION_TOKEN", "").strip()
        self.session_token = session_token or env_token or secrets.token_hex(32)
        self.allow_dev_bootstrap = allow_dev_bootstrap or (not env_token and session_token is None)
        self.approval_ttl_seconds = approval_ttl_seconds
        self._approval_epoch = secrets.token_hex(8)
        self._last_expires_at: datetime | None = None

    @classmethod
    def from_default_path(cls, path: Path) -> SessionAuthManager:
        env_token = os.environ.get("NITI_SESSION_TOKEN", "").strip()
        return cls(
            PartnerAuthStore(path),
            session_token=env_token or None,
            allow_dev_bootstrap=not bool(env_token),
        )

    def verify_session(self, token: str | None) -> bool:
        if not token:
            return False
        return hmac.compare_digest(token.strip(), self.session_token)

    def _sign_approval(self, epoch: str, exp_unix: int) -> str:
        msg = f"{epoch}:{exp_unix}".encode()
        key = self.session_token.encode("utf-8")
        sig = hmac.new(key, msg, hashlib.sha256).hexdigest()
        return f"{epoch}.{exp_unix}.{sig}"

    def issue_approval_token(self) -> tuple[str, str]:
        expires_at = datetime.now(UTC) + timedelta(seconds=self.approval_ttl_seconds)
        exp_unix = int(expires_at.timestamp())
        self._last_expires_at = expires_at
        return self._sign_approval(self._approval_epoch, exp_unix), expires_at.isoformat()

    def verify_approval(self, token: str | None) -> bool:
        if not token:
            return False
        parts = token.strip().split(".")
        if len(parts) != 3:
            return False
        epoch, exp_raw, _sig = parts
        if not hmac.compare_digest(epoch, self._approval_epoch):
            return False
        try:
            exp_unix = int(exp_raw)
        except ValueError:
            return False
        if exp_unix < int(time.time()):
            return False
        expected = self._sign_approval(epoch, exp_unix)
        return hmac.compare_digest(token.strip(), expected)

    def lock(self) -> None:
        """Immediately revoke all issued approval tokens."""
        self._approval_epoch = secrets.token_hex(8)
        self._last_expires_at = None

    def status(self, approval_token: str | None = None) -> dict[str, object]:
        unlocked = self.verify_approval(approval_token)
        return {
            "pin_configured": self.pin_store.is_configured(),
            "unlocked": unlocked,
            "approval_expires_at": (
                self._last_expires_at.isoformat() if (unlocked and self._last_expires_at) else None
            ),
        }
