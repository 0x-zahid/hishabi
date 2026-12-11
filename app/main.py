"""FastAPI application entry point for Hishabi.

Complies with PROJECT_RULES.md.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.ai import router as ai_router
from app.api.v1.auth import router as auth_router
from app.api.v1.audit import router as audit_router
from app.api.v1.categories import router as categories_router
from app.api.v1.customer_dues import router as customer_dues_router
from app.api.v1.customers import router as customers_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.payments import router as payments_router
from app.api.v1.products import router as products_router
from app.api.v1.purchases import router as purchases_router
from app.api.v1.reminders import router as reminders_router
from app.api.v1.reports import router as reports_router
from app.api.v1.sales import router as sales_router
from app.api.v1.stock import router as stock_router
from app.api.v1.suppliers import router as suppliers_router
from app.api.v1.users import router as users_router
from app.core.config import settings
from app.services import reminder_scheduler


# Starts the automatic low-stock email reminder to the owner when the server starts, and stops them when the server shuts down.
@asynccontextmanager
async def lifespan(app: FastAPI):
    task = reminder_scheduler.start()
    yield
    await reminder_scheduler.stop(task)


app = FastAPI(
    lifespan=lifespan,
    title="Hishabi API",
    version="1.0.0",
    description="Backend API for Hishabi inventory and business management.",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ---------------------------------------------------------------------------
# CORS Middleware
# ---------------------------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Global Exception Handlers (PROJECT_RULES.md Error Shape)
# ---------------------------------------------------------------------------


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Ensure HTTP exceptions adhere to {"error": {"code": ..., "message": ...}}."""
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Ensure validation errors adhere to standard error shape."""
    first_error = exc.errors()[0] if exc.errors() else {}
    msg = first_error.get("msg", "Validation error")
    loc = " -> ".join(str(l) for l in first_error.get("loc", []))
    detail_msg = f"{loc}: {msg}" if loc else msg
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"error": {"code": "VALIDATION_ERROR", "message": detail_msg}},
    )


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(categories_router)
app.include_router(products_router)
app.include_router(stock_router)
# Module 2 (Zahid): sales, sale items and customer payments.
app.include_router(sales_router)
app.include_router(payments_router)
# The due routes share the /api/v1/customers prefix, so they are registered
# before the customers router: Starlette matches in order and the customers
# router owns a catch-all GET /{customer_id} that would swallow GET /due.
app.include_router(customer_dues_router)
# Module 2 (Azaz): customers, suppliers and purchases.
app.include_router(customers_router)
app.include_router(suppliers_router)
app.include_router(purchases_router)
# Module 3 (Zahid): AI Bangla entry.
app.include_router(ai_router)
# Module 3 (Azaz): reports, audit log and dashboard.
app.include_router(reports_router)
app.include_router(audit_router)
app.include_router(dashboard_router)
# Lab final Q2 (Zahid): low-stock email reminder to the owner.
app.include_router(reminders_router)


# ---------------------------------------------------------------------------
# Health / Root Endpoints
# ---------------------------------------------------------------------------


@app.get("/", tags=["health"])
def root():
    return {
        "status": "online",
        "app": "Hishabi API",
        "docs": "/docs",
    }


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "healthy"}

