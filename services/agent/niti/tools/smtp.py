"""SMTP adapter behind the SmtpSender protocol (stdlib smtplib, threaded).

Credentials come from the environment on the laptop; nothing is sent without
the outbox having recorded an approval first.
"""

from __future__ import annotations

import asyncio
import os
import smtplib
import ssl
from email.message import EmailMessage

from niti.tools.outbox import OutboxMessage


class SmtpSenderImpl:
    """Sends an approved outbox message via the configured SMTP relay."""

    def __init__(
        self,
        host: str | None = None,
        port: int = 587,
        user: str | None = None,
        password: str | None = None,
    ) -> None:
        self.host = host or os.environ.get("NITI_SMTP_HOST", "")
        self.port = port
        self.user = user or os.environ.get("NITI_SMTP_USER", "")
        self.password = password or os.environ.get("NITI_SMTP_PASSWORD", "")

    async def send(self, message: OutboxMessage) -> None:
        await asyncio.to_thread(self._send_sync, message)

    def _send_sync(self, message: OutboxMessage) -> None:
        if not self.host:
            raise RuntimeError(
                "NITI_SMTP_HOST is not configured; configure the relay on the laptop"
            )
        email = EmailMessage()
        email["From"] = self.user or "niti@localhost"
        email["To"] = message.to_addr
        email["Subject"] = message.subject
        email["Message-ID"] = f"<{message.message_id}@niti.local>"
        email.set_content(message.body)

        with smtplib.SMTP(self.host, self.port, timeout=15) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            if self.user:
                smtp.login(self.user, self.password)
            smtp.send_message(email)
