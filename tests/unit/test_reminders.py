"""Unit tests for the low-stock email reminder (lab final, Q2).

Owner: Zahid.

Tests cover:
- The low-stock reminder goes only to OWNER_EMAIL, never to the owner, staff
  or customer accounts in the database, and lists only the products at or
  below their threshold.
- Nothing is sent when no product is low or OWNER_EMAIL is not set.
- A sale that takes a product down to its threshold emails the owner at once;
  a sale of a product that was already low does not email again.
- The reminder endpoints are owner only, and the due reminder is gone.
- email_service logs the email when SMTP is not set, sends it when it is, and
  reports a failure instead of raising.
- The scheduler's single run uses its own session and remembers the result.

No real email is ever sent: ``send_email`` is replaced with a fake that
records the emails.
"""

from decimal import Decimal

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.v1.auth import router as auth_router
from app.api.v1.reminders import router as reminders_router
from app.api.v1.sales import router as sales_router
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.models.product import Product
from app.models.role import Role
from app.models.user import User
from app.services import email_service, reminder_scheduler, reminder_service
from app.services.email_service import Email

OWNER = "shop.owner@example.com"

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def outbox(monkeypatch) -> list[Email]:
    """Replace the real sender with one that only records the emails."""
    sent: list[Email] = []

    def _fake_send(email: Email) -> str:
        sent.append(email)
        return email_service.SENT

    monkeypatch.setattr(reminder_service, "send_email", _fake_send)
    monkeypatch.setattr(settings, "OWNER_EMAIL", OWNER)
    return sent


@pytest.fixture
def client(test_db_session: Session):
    """TestClient with the auth, sales and reminder routers mounted."""
    app = FastAPI()
    app.include_router(auth_router)
    app.include_router(sales_router)
    app.include_router(reminders_router)

    @app.exception_handler(HTTPException)
    def http_exception_handler(request, exc):
        if isinstance(exc.detail, dict) and "code" in exc.detail:
            return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}},
        )

    def _override_get_db():
        yield test_db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client


def _role(db: Session, name: str) -> Role:
    role = db.query(Role).filter(Role.name == name).first()
    if not role:
        role = Role(name=name, description=f"{name} role")
        db.add(role)
        db.commit()
        db.refresh(role)
    return role


def _user(db: Session, username: str, role_name: str, email: str | None) -> User:
    user = User(
        full_name=f"User {username}",
        username=username,
        email=email,
        password_hash=hash_password("Password123"),
        is_active=True,
        role_id=_role(db, role_name).id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _token(client: TestClient, username: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login", json={"username": username, "password": "Password123"}
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _product(db: Session, name: str, stock: str, threshold: str) -> Product:
    product = Product(
        category_id=None,
        name=name,
        unit="kg",
        purchase_price=Decimal("50.00"),
        sale_price=Decimal("60.00"),
        current_stock=Decimal(stock),
        low_stock_threshold=Decimal(threshold),
        is_active=True,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


# ---------------------------------------------------------------------------
# Low-stock reminder to the owner
# ---------------------------------------------------------------------------


def test_low_stock_reminder_goes_only_to_owner_email(test_db_session: Session, outbox):
    _user(test_db_session, "owner_a", "owner", "owner_a@example.com")
    _user(test_db_session, "staff_a", "staff", "staff_a@example.com")
    _product(test_db_session, "Rice", "3.000", "10.000")
    _product(test_db_session, "Oil", "50.000", "10.000")

    summary = reminder_service.send_low_stock_reminder(test_db_session)

    assert summary["low_stock_products"] == 1
    assert summary["sent"] == 1
    assert summary["recipients"] == [OWNER]
    assert [email.to for email in outbox] == [OWNER]
    assert "Rice: 3 kg left" in outbox[0].body
    assert "Oil" not in outbox[0].body
    assert "Low stock" in outbox[0].subject


def test_low_stock_reminder_skips_when_nothing_is_low(test_db_session: Session, outbox):
    _product(test_db_session, "Rice", "50.000", "10.000")

    summary = reminder_service.send_low_stock_reminder(test_db_session)

    assert outbox == []
    assert summary["skipped_reason"]


def test_low_stock_reminder_skips_without_owner_email(
    test_db_session: Session, outbox, monkeypatch
):
    monkeypatch.setattr(settings, "OWNER_EMAIL", "  ")
    _product(test_db_session, "Rice", "1.000", "10.000")

    summary = reminder_service.send_low_stock_reminder(test_db_session)

    assert outbox == []
    assert summary["skipped_reason"] == "OWNER_EMAIL is not set in .env."


# ---------------------------------------------------------------------------
# Automatic alert right after a sale
# ---------------------------------------------------------------------------


def _sell(client: TestClient, headers, product: Product, quantity: str, paid: str):
    return client.post(
        "/api/v1/sales",
        headers=headers,
        json={
            "customer_id": None,
            "payment_type": "cash",
            "items": [{"product_id": product.id, "quantity": quantity}],
            "paid_amount": paid,
        },
    )


def test_sale_that_reaches_threshold_emails_the_owner(
    client: TestClient, test_db_session: Session, outbox
):
    _user(test_db_session, "owner_e", "owner", "owner_e@example.com")
    _user(test_db_session, "staff_e", "staff", None)
    rice = _product(test_db_session, "Rice", "12.000", "10.000")

    response = _sell(client, _token(client, "staff_e"), rice, "3.000", "180.00")

    assert response.status_code == 201, response.text
    assert [email.to for email in outbox] == [OWNER]
    assert "A sale just took" in outbox[0].body
    assert "Rice: 9 kg left" in outbox[0].body


def test_sale_of_an_already_low_product_does_not_email_again(
    client: TestClient, test_db_session: Session, outbox
):
    _user(test_db_session, "owner_f", "owner", "owner_f@example.com")
    rice = _product(test_db_session, "Rice", "8.000", "10.000")

    response = _sell(client, _token(client, "owner_f"), rice, "1.000", "60.00")

    assert response.status_code == 201, response.text
    assert outbox == []


def test_sale_above_threshold_does_not_email(
    client: TestClient, test_db_session: Session, outbox
):
    _user(test_db_session, "owner_g", "owner", "owner_g@example.com")
    rice = _product(test_db_session, "Rice", "50.000", "10.000")

    response = _sell(client, _token(client, "owner_g"), rice, "1.000", "60.00")

    assert response.status_code == 201, response.text
    assert outbox == []


def test_alert_on_sale_can_be_turned_off(
    client: TestClient, test_db_session: Session, outbox, monkeypatch
):
    monkeypatch.setattr(settings, "LOW_STOCK_ALERT_ON_SALE", False)
    _user(test_db_session, "owner_h", "owner", "owner_h@example.com")
    rice = _product(test_db_session, "Rice", "11.000", "10.000")

    response = _sell(client, _token(client, "owner_h"), rice, "2.000", "120.00")

    assert response.status_code == 201, response.text
    assert outbox == []


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


def test_owner_can_send_the_reminder_through_the_api(
    client: TestClient, test_db_session: Session, outbox
):
    _user(test_db_session, "owner_i", "owner", "owner_i@example.com")
    _product(test_db_session, "Rice", "2.000", "10.000")
    headers = _token(client, "owner_i")

    low = client.post("/api/v1/reminders/low-stock", headers=headers)
    status_res = client.get("/api/v1/reminders/status", headers=headers)

    assert low.status_code == 200, low.text
    assert low.json()["sent"] == 1
    assert low.json()["recipients"] == [OWNER]
    assert status_res.status_code == 200
    assert status_res.json()["owner_email"] == OWNER
    assert "SMTP_PASSWORD" not in status_res.text
    assert [email.to for email in outbox] == [OWNER]


def test_due_reminder_endpoint_is_gone(client: TestClient, test_db_session: Session):
    _user(test_db_session, "owner_x", "owner", "owner_x@example.com")

    response = client.post("/api/v1/reminders/dues", headers=_token(client, "owner_x"))

    assert response.status_code in (404, 405)


def test_staff_cannot_send_the_reminder(client: TestClient, test_db_session: Session):
    _user(test_db_session, "staff_j", "staff", "staff_j@example.com")

    response = client.post("/api/v1/reminders/low-stock", headers=_token(client, "staff_j"))

    assert response.status_code == 403


def test_reminders_require_login(client: TestClient):
    assert client.post("/api/v1/reminders/low-stock").status_code == 401


# ---------------------------------------------------------------------------
# Email delivery
# ---------------------------------------------------------------------------


def test_email_is_only_logged_without_smtp(monkeypatch):
    monkeypatch.setattr(settings, "SMTP_HOST", "")

    result = email_service.send_email(Email("a@example.com", "Hi", "Body"))

    assert result == email_service.LOGGED


class _FakeSMTP:
    """Stands in for ``smtplib.SMTP`` and remembers what it was asked to do."""

    calls: list[str] = []
    fail = False

    def __init__(self, host, port, timeout):
        _FakeSMTP.calls.append(f"connect {host}:{port}")

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def starttls(self):
        _FakeSMTP.calls.append("starttls")

    def login(self, username, password):
        _FakeSMTP.calls.append(f"login {username}")

    def send_message(self, message):
        if _FakeSMTP.fail:
            raise email_service.smtplib.SMTPException("boom")
        _FakeSMTP.calls.append(f"send {message['To']}")


def test_email_is_sent_through_smtp(monkeypatch):
    _FakeSMTP.calls, _FakeSMTP.fail = [], False
    monkeypatch.setattr(email_service.smtplib, "SMTP", _FakeSMTP)
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.com")
    monkeypatch.setattr(settings, "SMTP_USERNAME", "shop")

    result = email_service.send_email(Email("a@example.com", "Hi", "চাল কম"))

    assert result == email_service.SENT
    assert _FakeSMTP.calls == [
        f"connect smtp.example.com:{settings.SMTP_PORT}",
        "starttls",
        "login shop",
        "send a@example.com",
    ]


def test_smtp_failure_is_reported_not_raised(monkeypatch):
    _FakeSMTP.calls, _FakeSMTP.fail = [], True
    monkeypatch.setattr(email_service.smtplib, "SMTP", _FakeSMTP)
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.com")

    result = email_service.send_email(Email("a@example.com", "Hi", "Body"))

    assert result == email_service.FAILED


# ---------------------------------------------------------------------------
# Scheduler
# ---------------------------------------------------------------------------


def test_scheduler_run_once_sends_the_reminder(
    test_db_session: Session, outbox, monkeypatch
):
    monkeypatch.setattr(reminder_scheduler, "SessionLocal", lambda: test_db_session)
    _product(test_db_session, "Rice", "1.000", "10.000")

    result = reminder_scheduler.run_once()

    assert result["sent"] == 1
    assert reminder_scheduler.last_run["at"] is not None
    assert [email.to for email in outbox] == [OWNER]
