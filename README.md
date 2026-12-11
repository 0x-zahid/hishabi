# Hishabi

**Inventory, sales and customer-due management for small shops in Bangladesh, with AI entry in Bangla.**

Hishabi (হিসাবি, "one who keeps the accounts") replaces the paper stock register and the
*baki khata* (due book) of a small shop. Staff record sales and stock at the counter, the
owner sees what is sold, what is left and who still owes money, and a sale can be typed as
one Bangla sentence:

> রহিম ভাই ৫ কেজি চাল আর ১ লিটার তেল নিলেন, ৮০০ টাকা দিয়েছেন

Hishabi turns that sentence into a draft sale. The staff member checks and corrects it, then
confirms it.

Built with **FastAPI**, **PostgreSQL** and **React**.

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [How it works](#how-it-works)
- [Getting started](#getting-started)
- [Demo accounts](#demo-accounts)
- [Running the tests](#running-the-tests)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [Roles and permissions](#roles-and-permissions)
- [Project structure](#project-structure)
- [Team and workflow](#team-and-workflow)

---

## Features

**Products and stock**
- Products with a unit (kg, litre, piece), sale price, purchase price and low-stock threshold.
- Every stock change is a row in a stock ledger (`stock_movements`) with the balance after it.
- A low-stock list of products at or below their threshold.
- Stock can never go below zero, even when two people record a movement at the same moment.

**Sales and customer dues**
- Cash and credit sales with several items, paid in full or in part.
- Stock goes down automatically when a sale is recorded.
- A customer's due is **calculated** from their credit sales and payments every time it is
  read. It is never stored, so it can never drift out of step with the ledger.
- Customers pay off their due in one or more payments; overpaying is refused.
- Sales and payments cannot be edited or deleted, the same as a real ledger.

**Customers, suppliers and purchases**
- Customer and supplier profiles with search, history and soft delete.
- Purchases from a supplier raise the stock of every product bought.

**AI Bangla entry**
- Type a sale as one Bangla sentence; the AI (Google Gemini) turns it into a draft.
- Customers and products are matched against the database, and close matches are suggested
  when the name is not exact.
- The total is always worked out again on the server; the AI's own total is never trusted.
- Nothing is saved until the user confirms, and confirming uses the same sale logic as a
  sale entered by hand.
- A daily limit per user, and a manual entry form that still works when no AI key is set.

**Reports, dashboard and audit**
- Daily, monthly, profit and customer-due reports, exported as **PDF** or **Excel**.
- An owner dashboard with today's sales, low-stock products and the total due.
- An audit log of every important action: who did what, when, and the old and new values.

---

## Tech stack

| Layer | Tools |
| --- | --- |
| Backend | Python, FastAPI, SQLAlchemy 2.0, Pydantic 2, Alembic |
| Database | PostgreSQL (through `psycopg` 3) |
| Auth | JWT access and refresh tokens (`python-jose`), bcrypt password hashing (`passlib`) |
| AI | Google Gemini (`google-generativeai`) |
| Reports | ReportLab (PDF), openpyxl (Excel), generated in memory |
| Frontend | React 18, React Router 6, Vite 5 |
| Tests | pytest, against a real PostgreSQL test database |

---

## How it works

```text
React (Vite, :5173)  ──HTTP/JSON──▶  FastAPI (:8000)  ──SQLAlchemy──▶  PostgreSQL
                                        │
                                        └──▶ Google Gemini (AI entry only, key stays on the server)
```

The backend is split into clear layers:

| Layer | Folder | Job |
| --- | --- | --- |
| Endpoints | `app/api/v1/` | Read the HTTP request, check the role, call a service, return JSON. No SQL here. |
| Services | `app/services/` | The business rules and the database queries. |
| Schemas | `app/schemas/` | Pydantic models for request and response bodies. |
| Models | `app/models/` | SQLAlchemy tables, one model per file. |
| Core | `app/core/` | Settings, database session, password hashing and tokens. |

A few rules hold everywhere:

- **Money and quantities use `Decimal`, never `float`.** In JSON they are strings (`"60.00"`),
  so no rounding is lost.
- **One transaction per action.** A sale saves its items, reduces stock, writes the stock
  ledger and the audit row together. If any step fails, all of it is rolled back.
- **Rows are locked before stock changes** (`SELECT ... FOR UPDATE`), so two sales at the same
  moment cannot oversell.
- **Every error has the same shape:**

  ```json
  { "error": { "code": "INSUFFICIENT_STOCK", "message": "Only 2 kg of চাল is in stock." } }
  ```

The full database design is in [docs/schema.md](docs/schema.md).

---

## Getting started

### Prerequisites

- Python 3.10 or newer
- PostgreSQL
- Node.js 18 or newer, with npm

### 1. Clone the repository

```bash
git clone https://github.com/0x-zahid/hishabi.git
cd hishabi
```

### 2. Create the databases

Create a database user and two databases: one for development and one for the tests.

```bash
sudo -u postgres psql
```

```sql
CREATE USER hishabi WITH PASSWORD 'password';
CREATE DATABASE hishabi OWNER hishabi;
CREATE DATABASE hishabi_test OWNER hishabi;
\q
```

Use a stronger password than `password`, and put the same one in `.env` in step 4.

### 3. Install the backend

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Configure the backend

```bash
cp .env.example .env
```

Then edit `.env`:

- Set `DATABASE_URL` and `TEST_DATABASE_URL` to match your database user and password.
- Set `JWT_SECRET_KEY` to a long random value. One way to make one:

  ```bash
  python -c "import secrets; print(secrets.token_urlsafe(32))"
  ```

- Optional: set `AI_API_KEY` to a Google Gemini API key to turn on AI Bangla entry. Without
  it, everything else works and the AI page falls back to the manual entry form.

See [Configuration](#configuration) for every setting.

### 5. Create the tables and seed the data

```bash
alembic upgrade head               # create every table
python -m app.db.seed_roles        # add the owner, admin and staff roles
python -m app.db.seed_demo_users   # add the demo owner, staff and viewer accounts
```

Both seed scripts are safe to run more than once: they only add what is missing.

### 6. Start the backend

```bash
./scripts/run.sh
```

This starts the API at <http://127.0.0.1:8000> with auto-reload. You can also run
`uvicorn app.main:app --reload` yourself.

- Interactive API docs (Swagger): <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- Health check: <http://127.0.0.1:8000/health>

### 7. Start the frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open <http://127.0.0.1:5173> and sign in with a [demo account](#demo-accounts).

To build the frontend for production, run `npm run build`; the output goes to
`frontend/dist/`.

---

## Demo accounts

`python -m app.db.seed_demo_users` creates one account for each role:

| Username | Password | Role |
| --- | --- | --- |
| `owner` | `Hishab@Owner2026` | Owner |
| `staff` | `Hishab@Staff2026` | Staff |
| `viewer` | `viewer_pass123` | Viewer |

The sign-in page also has one-click buttons for these accounts. To use other passwords, set
`DEMO_OWNER_PASSWORD`, `DEMO_STAFF_PASSWORD` and `DEMO_VIEWER_PASSWORD` in `.env` **before**
running the script.

> [!WARNING]
> These passwords are for local demos only. Change or remove these accounts before using
> Hishabi anywhere real.

---

## Running the tests

The tests run against the real PostgreSQL test database (`TEST_DATABASE_URL`), never the
development one. PostgreSQL is used instead of SQLite because the stock and sale logic
depends on row locks, which SQLite ignores.

```bash
source .venv/bin/activate
python -m pytest -q
```

The tests create the tables themselves and empty them before every test, so the
`hishabi_test` database only has to exist. The suite has about 250 tests in `tests/unit/`,
covering auth, roles, products, stock, sales, payments, dues, purchases, reports, the audit
log and the AI flow. The AI tests do not call Gemini and need no API key.

---

## Configuration

All settings are read from environment variables (or `.env`) in
[app/core/config.py](app/core/config.py). Secrets are never written in the code.

**Backend (`.env`)**

| Variable | Default in `.env.example` | What it does |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://hishabi:password@localhost:5432/hishabi` | Development database. |
| `TEST_DATABASE_URL` | `postgresql+psycopg://hishabi:password@localhost:5432/hishabi_test` | Database used by the tests. |
| `JWT_SECRET_KEY` | `your-secret-key-here` | Signs login tokens. **Change it.** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | How long an access token lasts. |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | How long a refresh token lasts. |
| `CORS_ORIGINS` | `["http://localhost:5173", "http://127.0.0.1:5173"]` | Websites allowed to call the API. A JSON list or a comma-separated list. |
| `AI_API_KEY` | *(empty)* | Google Gemini API key. Empty turns AI entry off. |
| `AI_MODEL` | `gemini-2.0-flash` | Gemini model name. |
| `AI_DAILY_LIMIT` | `20` | AI requests allowed per user per day. |
| `SHOP_NAME` | `Hishabi Shop` | Shop name used in reminder emails. |
| `SMTP_HOST` | *(empty)* | Mail server for reminder emails. Empty writes the emails to the server log instead of sending them. |
| `SMTP_PORT` | `587` | Mail server port. |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | *(empty)* | Mail server login. For Gmail, use an app password. |
| `SMTP_USE_TLS` | `true` | Use STARTTLS when talking to the mail server. |
| `EMAIL_FROM` | `Hishabi <no-reply@hishabi.local>` | Sender shown on reminder emails. |
| `OWNER_EMAIL` | *(empty)* | The only address low-stock emails go to: the shop owner. |
| `REMINDERS_ENABLED` | `true` | Turn the automatic low-stock reminder on or off. |
| `REMINDER_INTERVAL_MINUTES` | `1440` | How often the automatic low-stock reminder runs (1440 = once a day). |
| `LOW_STOCK_ALERT_ON_SALE` | `true` | Email the owner as soon as a sale takes a product down to its low-stock level. |
| `DEMO_OWNER_PASSWORD` | `Hishab@Owner2026` | Password for the demo `owner` account. |
| `DEMO_STAFF_PASSWORD` | `Hishab@Staff2026` | Password for the demo `staff` account. |
| `DEMO_VIEWER_PASSWORD` | `viewer_pass123` | Password for the demo `viewer` account. |

**Frontend (`frontend/.env`)**

| Variable | Default | What it does |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8000` | Address of the backend API. |

> [!NOTE]
> Every `VITE_` variable ends up in the browser, so never put a secret in one. The AI key
> stays on the server only.

---

## API overview

Every endpoint starts with `/api/v1/` and, apart from login, register and refresh, needs an
`Authorization: Bearer <access token>` header. The full, always up-to-date list with request
and response bodies is at **`/docs`** while the backend is running.

| Area | Endpoints | What they do |
| --- | --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Sign up, sign in, renew a token, sign out. |
| Users | `GET/PATCH /users/me`, `POST /users/me/change-password`, `GET /users`, `GET /users/{id}` | Your own profile and the user list. |
| Categories | `GET/POST /categories`, `GET/PUT/DELETE /categories/{id}` | Product categories. |
| Products | `GET/POST /products`, `GET/PUT/DELETE /products/{id}` | The product catalogue. |
| Stock | `GET/POST /stock-movements`, `GET /low-stock` | The stock ledger, and products running low. |
| Sales | `GET/POST /sales`, `GET /sales/{id}` | Record and list sales. |
| Payments | `GET/POST /payments` | Take a payment against a due, and see a customer's payments. |
| Dues | `GET /customers/due`, `GET /customers/{id}/due` | Who owes what, and how a due was reached. |
| Customers | `GET/POST /customers`, `GET/PATCH/DELETE /customers/{id}`, `GET /customers/{id}/history` | Customer profiles and history. |
| Suppliers | `GET/POST /suppliers`, `GET/PATCH/DELETE /suppliers/{id}`, `GET /suppliers/{id}/purchases` | Supplier profiles. |
| Purchases | `GET/POST /purchases`, `GET /purchases/{id}` | Buy stock from a supplier. |
| AI entry | `POST /ai/parse`, `GET /ai/requests/today`, `GET /ai/requests/{id}`, `POST /ai/requests/{id}/confirm`, `POST /ai/requests/{id}/reject` | Bangla sentence to draft sale, then confirm or reject. |
| Reports | `GET /reports/daily`, `/monthly`, `/dues`, `/profit`, `GET /reports/{type}/export?format=pdf\|xlsx` | Reports and their PDF or Excel export. |
| Audit | `GET /audit`, `GET /audit/{id}` | The audit log. |
| Dashboard | `GET /dashboard/summary` | The owner's summary figures. |
| Reminders | `GET /reminders/status`, `POST /reminders/low-stock` | Owner only: send the low-stock reminder email now. |

**Low-stock email reminder.** While the backend runs, it emails the list of low-stock
products to the owner, and only to the owner (`OWNER_EMAIL`), once every
`REMINDER_INTERVAL_MINUTES`. A sale that takes a product down to its
low-stock level also emails the owner straight away. The code is in
[app/services/reminder_service.py](app/services/reminder_service.py),
[app/services/reminder_scheduler.py](app/services/reminder_scheduler.py) and
[app/services/email_service.py](app/services/email_service.py).

A list response looks like `{"items": [...], "total": 42}`. A single item is returned as the
object itself.

---

## Roles and permissions

| Role | Can do |
| --- | --- |
| **Owner** | Everything: the dashboard, reports, the audit log, manual stock adjustments, deletes, and all staff work. |
| **Staff** | Counter work: products, stock movements, sales, payments, customers, suppliers, purchases and AI entry. |
| **Admin** | A seeded role that can create and edit products. |
| **Viewer** | A read-only demo account. It is refused for sales, payments, stock changes, purchases and every owner page. |

The API checks the role on every request; hiding a link in the frontend is only a
convenience, not the protection.

---

## Project structure

```text
hishabi/
├── app/
│   ├── api/
│   │   ├── deps.py          # login check, role guards, login rate limit
│   │   └── v1/              # one file per resource (sales.py, stock.py, ...)
│   ├── core/                # settings, database session, security
│   ├── db/                  # seed scripts for roles and demo users
│   ├── models/              # SQLAlchemy models, one per table
│   ├── schemas/             # Pydantic request and response models
│   ├── services/            # business logic and queries
│   └── main.py              # FastAPI app, error handlers, routers
├── alembic/                 # database migrations
├── docs/
│   └── schema.md            # database design: tables, keys, constraints
├── frontend/
│   └── src/
│       ├── api/             # API calls (client.js adds the token and handles errors)
│       ├── components/      # shared components such as the sidebar
│       └── pages/           # one page per screen
├── scripts/
│   └── run.sh               # starts the backend
├── tests/
│   └── unit/                # pytest tests
├── .env.example             # template for .env
├── PROJECT_RULES.md         # team rules: ownership, naming, git workflow
└── requirements.txt
```

---

## Team and workflow

Hishabi is a two-person capstone project by **Zahid Hasan** and **Azaz**. Each file has one
owner, and the work is split into three modules:

| Module | Zahid | Azaz |
| --- | --- | --- |
| Module 1 | Config, database, security, models, stock, audit helper | Auth, users, categories, products |
| Module 2 | Sales, payments, customer dues | Customers, suppliers, purchases |
| Module 3 | AI Bangla entry | Reports, export, audit log viewer, dashboard |

Naming rules, the error format, file ownership and the git workflow are in
[PROJECT_RULES.md](PROJECT_RULES.md). In short:

- Work on your own branch (`branch_zahid`, `branch_azaz`).
- Write a pytest test for every feature and run `python -m pytest -q` before a pull request.
- Use commit messages like `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`.
- Every database change needs an Alembic migration:
  `alembic revision --autogenerate -m "describe the change"`.
