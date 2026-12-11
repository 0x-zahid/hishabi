"""Email reminder: low stock to the shop owner.

Owner: Zahid. Lab final, Q2 (email reminders).

When products run low, one email goes to the shop owner, and only to the
owner: the address in ``OWNER_EMAIL`` (set in ``.env``). Nobody else, not staff
and not customers, ever receives it.

The email lists every active product whose ``current_stock`` is at or below
its ``low_stock_threshold``, the same rule as ``GET /api/v1/stock/low-stock``.

The reminder runs three ways:

* automatically on a timer (``app/services/reminder_scheduler.py``),
* automatically right after a sale that takes a product down to its
  threshold (``low_stock_alert_for_sale``), and
* on demand by the owner (``app/api/v1/reminders.py``).

Nothing here writes to the database: the reminder only reads stock.
"""

from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.product import Product
from app.models.sale import Sale
from app.services.email_service import FAILED, LOGGED, SENT, Email, send_email


# Shows a quantity without useless zeros: 10.000 becomes "10", 2.500 becomes "2.5".
def _qty(value: Decimal) -> str:
    """Return ``value`` as plain text without trailing zeros."""
    text = format(Decimal(value).normalize(), "f")
    return text if text != "-0" else "0"


# Gives the owner's email address from OWNER_EMAIL, or None when it is not set.
def owner_email() -> str | None:
    """Return the one address low-stock emails go to."""
    address = settings.OWNER_EMAIL.strip()
    return address or None


# Sends a list of emails and counts how many were sent, logged or failed.
def send_emails(emails: list[Email]) -> dict[str, int]:
    """Deliver every email and return the count per outcome."""
    counts = {SENT: 0, LOGGED: 0, FAILED: 0}
    for email in emails:
        counts[send_email(email)] += 1
    return counts


# Finds every active product whose stock is at or below its low-stock warning level.
def find_low_stock_products(db: Session) -> list[Product]:
    """Return active products at or below their threshold, lowest stock first."""
    return (
        db.query(Product)
        .filter(
            Product.is_active.is_(True),
            Product.current_stock <= Product.low_stock_threshold,
        )
        .order_by(Product.current_stock.asc(), Product.name.asc())
        .all()
    )


# Writes the low-stock email for the owner: one line per product with its stock and
# its warning level, so the owner knows what to buy.
def build_low_stock_email(to: str, products: list[Product], after_sale: bool = False) -> Email:
    """Return the low-stock reminder email for ``to``."""
    count = len(products)
    subject = f"[{settings.SHOP_NAME}] Low stock: {count} product(s) need restocking"

    intro = (
        "A sale just took the following product(s) down to the low-stock level:"
        if after_sale
        else "The following product(s) are at or below their low-stock level:"
    )
    lines = [
        "Hello,",
        "",
        intro,
        "",
    ]
    for number, product in enumerate(products, start=1):
        lines.append(
            f"{number}. {product.name}: {_qty(product.current_stock)} {product.unit} left "
            f"(warning level {_qty(product.low_stock_threshold)} {product.unit})"
        )
    lines += [
        "",
        "Please restock them soon so the shop does not run out.",
        "",
        f"- {settings.SHOP_NAME} (automatic reminder from Hishabi)",
    ]
    return Email(to=to, subject=subject, body="\n".join(lines))


# Sends the low-stock reminder to the owner. If no product is low, or OWNER_EMAIL is
# not set, nothing is sent and the summary says why.
def send_low_stock_reminder(db: Session) -> dict[str, Any]:
    """Email the low-stock list to the owner and return a summary."""
    products = find_low_stock_products(db)
    to = owner_email()
    summary: dict[str, Any] = {
        "reminder": "low_stock",
        "low_stock_products": len(products),
        "recipients": [],
        SENT: 0,
        LOGGED: 0,
        FAILED: 0,
        "skipped_reason": None,
    }

    if not products:
        summary["skipped_reason"] = "No product is at or below its low-stock level."
        return summary
    if not to:
        summary["skipped_reason"] = "OWNER_EMAIL is not set in .env."
        return summary

    summary.update(send_emails([build_low_stock_email(to, products)]))
    summary["recipients"] = [to]
    return summary


# Right after a sale: finds the products that this sale pushed down to the warning
# level (they were above it before the sale and are at or below it now). A product
# that was already low is not reported again, so the owner is not spammed on every
# sale. Returns the email ready to send; the caller sends it after the response.
def low_stock_alert_for_sale(db: Session, sale: Sale) -> list[Email]:
    """Return the owner alert for products this sale took down to the threshold."""
    to = owner_email()
    if not settings.LOW_STOCK_ALERT_ON_SALE or not to:
        return []

    sold: dict[int, Decimal] = {}
    for item in sale.items:
        sold[item.product_id] = sold.get(item.product_id, Decimal("0")) + item.quantity
    if not sold:
        return []

    products = (
        db.query(Product)
        .filter(Product.id.in_(sold.keys()), Product.is_active.is_(True))
        .order_by(Product.name.asc())
        .all()
    )
    just_ran_low = [
        product
        for product in products
        if product.current_stock <= product.low_stock_threshold
        and product.current_stock + sold[product.id] > product.low_stock_threshold
    ]
    if not just_ran_low:
        return []

    return [build_low_stock_email(to, just_ran_low, after_sale=True)]
