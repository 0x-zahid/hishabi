"""Response schemas for the email reminder endpoints.

Owner: Zahid. Lab final, Q2 (email reminders).
"""

from pydantic import BaseModel


# What happened when the low-stock reminder was sent.
class LowStockReminderOut(BaseModel):
    """Summary of one low-stock reminder run."""

    reminder: str
    low_stock_products: int
    recipients: list[str]
    sent: int
    logged: int
    failed: int
    skipped_reason: str | None = None


# How the reminder system is set up right now, and what the last automatic run did.
class ReminderStatusOut(BaseModel):
    """Current reminder configuration and the last automatic run."""

    email_configured: bool
    owner_email: str | None = None
    reminders_enabled: bool
    interval_minutes: int
    alert_on_sale: bool
    last_run_at: str | None = None
    last_run_result: dict | None = None
