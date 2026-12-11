"""Email sending.

Owner: Zahid. Lab final, Q2 (email reminders).

This is the only place in the project that talks to a mail server. The
reminder service builds the message; this module only delivers it.

The SMTP settings come from the environment (``SMTP_HOST``, ``SMTP_PORT``,
``SMTP_USERNAME``, ``SMTP_PASSWORD``, ``SMTP_USE_TLS``, ``EMAIL_FROM``). The
password is never written into the source and never logged.

When ``SMTP_HOST`` is empty the email is not sent: it is written to the server
log instead. That keeps development and the test suite free of a real mail
account, and lets the reminders be demonstrated on any machine.
"""

import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("hishabi.email")

# The three things that can happen to one email.
SENT = "sent"
LOGGED = "logged"
FAILED = "failed"

# How long to wait for the mail server before giving up.
SMTP_TIMEOUT_SECONDS = 20


# One email that is ready to be delivered.
@dataclass
class Email:
    """A plain-text email to a single recipient."""

    to: str
    subject: str
    body: str


# Says True when an SMTP server is configured, so emails really go out.
def is_email_configured() -> bool:
    """Return True when ``SMTP_HOST`` is set."""
    return bool(settings.SMTP_HOST.strip())


# Turns our Email into the standard Python email message with UTF-8 text, so
# Bangla product and customer names arrive correctly.
def _build_message(email: Email) -> EmailMessage:
    """Return the ``EmailMessage`` for ``email``."""
    message = EmailMessage()
    message["From"] = settings.EMAIL_FROM
    message["To"] = email.to
    message["Subject"] = email.subject
    message.set_content(email.body, charset="utf-8")
    return message


# Sends one email through the SMTP server. Without an SMTP server it only writes the
# email to the log. It never raises: a broken mail server must not break a sale or
# the scheduler, so the result is returned as "sent", "logged" or "failed".
def send_email(email: Email) -> str:
    """Deliver ``email`` and return ``SENT``, ``LOGGED`` or ``FAILED``."""
    if not is_email_configured():
        logger.info(
            "Email not sent (SMTP_HOST is not set).\nTo: %s\nSubject: %s\n\n%s",
            email.to,
            email.subject,
            email.body,
        )
        return LOGGED

    try:
        with smtplib.SMTP(
            settings.SMTP_HOST, settings.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS
        ) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USERNAME:
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(_build_message(email))
    except (smtplib.SMTPException, OSError) as err:
        # Only the error type is logged: the raw text could echo the credentials.
        logger.error("Could not send email to %s: %s", email.to, type(err).__name__)
        return FAILED

    logger.info("Email sent to %s: %s", email.to, email.subject)
    return SENT
