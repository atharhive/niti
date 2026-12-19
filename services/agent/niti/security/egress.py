"""Zero-egress offline boundary checks (ADR-0007).

Niti never opens third-party internet probes (e.g. ``1.1.1.1:53``) on startup
or ``GET /status``. Outbound traffic is permitted only when the CA explicitly
sets ``NITI_ALLOW_OUTBOUND=1`` and configures ``NITI_SMTP_HOST``.
"""

from __future__ import annotations

import os
from urllib.parse import urlparse

LOOPBACK_HOSTS: frozenset[str] = frozenset({"127.0.0.1", "::1", "localhost"})


def is_loopback_host(host: str | None) -> bool:
    if not host:
        return False
    return host.strip().lower().strip("[]") in LOOPBACK_HOSTS


def validate_loopback_url(url: str) -> str:
    """Reject any URL whose host is not loopback."""
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not is_loopback_host(parsed.hostname):
        raise ValueError(f"Non-loopback URL blocked by zero-egress policy: {url!r}")
    return url


def outbound_permitted() -> bool:
    """Passive check: zero sockets opened."""
    return os.environ.get("NITI_ALLOW_OUTBOUND", "").strip() == "1" and bool(
        os.environ.get("NITI_SMTP_HOST", "").strip()
    )


async def passive_connectivity() -> bool:
    """Drop-in Connectivity predicate that never touches the network."""
    return outbound_permitted()
