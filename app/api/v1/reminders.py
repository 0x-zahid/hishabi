"""Email reminder endpoints (low stock, to the owner only).

Owner: Zahid. Lab final, Q2 (email reminders).

The reminder already runs automatically (see
``app/services/reminder_scheduler.py``). These endpoints let the owner check
the set-up and send the reminder right now, for example during a demo.

Permissions:
- Owner only: staff and viewers get 403.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import require_owner
from app.core.config import settings
from app.core.database import get_db
from app.models.user import User
from app.schemas.reminder import LowStockReminderOut, ReminderStatusOut
from app.services import reminder_scheduler, reminder_service
from app.services.email_service import is_email_configured

router = APIRouter(prefix="/api/v1/reminders", tags=["reminders"])


# API: shows whether a mail server is set, which address gets the email, how often
# the automatic reminder runs, and what the last automatic run did.
@router.get(
    "/status",
    status_code=status.HTTP_200_OK,
    response_model=ReminderStatusOut,
    summary="Show the reminder set-up and the last automatic run",
)
def reminder_status(current_user: User = Depends(require_owner)):
    """Return the reminder configuration. The SMTP password is never returned."""
    return ReminderStatusOut(
        email_configured=is_email_configured(),
        owner_email=reminder_service.owner_email(),
        reminders_enabled=settings.REMINDERS_ENABLED,
        interval_minutes=settings.REMINDER_INTERVAL_MINUTES,
        alert_on_sale=settings.LOW_STOCK_ALERT_ON_SALE,
        last_run_at=reminder_scheduler.last_run["at"],
        last_run_result=reminder_scheduler.last_run["result"],
    )


# API: emails the low-stock list to the shop owner right now.
@router.post(
    "/low-stock",
    status_code=status.HTTP_200_OK,
    response_model=LowStockReminderOut,
    summary="Email the low-stock reminder to the owner now",
)
def send_low_stock_reminder(
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Send the low-stock reminder to the owner (``OWNER_EMAIL``)."""
    return reminder_service.send_low_stock_reminder(db)

