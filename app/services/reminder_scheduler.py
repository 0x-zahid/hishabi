"""Automatic reminder scheduler.

Owner: Zahid. Lab final, Q2 (email reminders).

While the API server is running, a background task wakes up every
``REMINDER_INTERVAL_MINUTES`` (default 1440, once a day) and emails the shop
owner the low-stock list from ``app/services/reminder_service.py``.

The first run happens one interval after start-up, not at start-up, so
restarting the server during development does not send a burst of emails.

It needs no extra package: it is a plain ``asyncio`` loop started and stopped
by the FastAPI lifespan in ``app/main.py``. The database work and SMTP calls
are blocking, so each run happens in a worker thread and never freezes the API.
"""

import asyncio
import logging
from datetime import datetime
from typing import Any

from app.core.config import settings
from app.core.database import SessionLocal
from app.services import reminder_service

logger = logging.getLogger("hishabi.reminders")

# When the last automatic run happened and what it did, shown by
# GET /api/v1/reminders/status.
last_run: dict[str, Any] = {"at": None, "result": None}


# One automatic run: opens its own database session (there is no request here),
# sends the low-stock reminder and remembers the result. An error is logged and
# swallowed so one bad run never stops the next ones.
def run_once() -> dict[str, Any] | None:
    """Run the low-stock reminder with a fresh session and return the result."""
    db = SessionLocal()
    try:
        result = reminder_service.send_low_stock_reminder(db)
    except Exception:  # noqa: BLE001 - the loop must survive any failure
        logger.exception("Automatic reminder run failed.")
        return None
    finally:
        db.close()

    last_run["at"] = datetime.now().isoformat(timespec="seconds")
    last_run["result"] = result
    logger.info("Automatic low-stock reminder: %s", result)
    return result


# The endless loop: wait one interval, send the reminder, repeat. It stops when the
# server shuts down and cancels it.
async def reminder_loop() -> None:
    """Run the reminder every ``REMINDER_INTERVAL_MINUTES`` until cancelled."""
    interval_seconds = max(settings.REMINDER_INTERVAL_MINUTES, 1) * 60
    while True:
        await asyncio.sleep(interval_seconds)
        await asyncio.to_thread(run_once)


# Starts the loop when the server starts, unless REMINDERS_ENABLED is false.
def start() -> asyncio.Task | None:
    """Start the background loop and return its task."""
    if not settings.REMINDERS_ENABLED:
        logger.info("Automatic reminders are turned off (REMINDERS_ENABLED=false).")
        return None
    logger.info(
        "Automatic reminders every %s minute(s).", settings.REMINDER_INTERVAL_MINUTES
    )
    return asyncio.create_task(reminder_loop())


# Stops the loop cleanly when the server shuts down.
async def stop(task: asyncio.Task | None) -> None:
    """Cancel the background loop and wait for it to finish."""
    if task is None:
        return
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
