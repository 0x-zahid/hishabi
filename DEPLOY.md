# Deploying Hishabi for free

Three free services, in this order. Do not change the order: each step needs
a value from the step before it.

| Part | Service | What it costs |
|---|---|---|
| Database (PostgreSQL) | Neon | Free |
| Backend (FastAPI) | Render | Free |
| Frontend (React) | Vercel | Free |

Sign in to all three with the **GitHub** button, so there is no new password
to remember.

Files already prepared in this repository:

* `render.yaml` — the backend settings for Render
* `frontend/vercel.json` — so page refresh works on Vercel
* `frontend/.env.example` — the one variable the frontend needs

---

## Step 1 — Database on Neon

1. Go to **neon.tech**, sign in with GitHub, create a project named `hishabi`.
2. Copy the connection string. It looks like this:

   ```
   postgresql://neondb_owner:SOMEPASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

3. **Change the beginning** from `postgresql://` to `postgresql+psycopg://`.
   The app uses the psycopg driver, and it will not start without this:

   ```
   postgresql+psycopg://neondb_owner:SOMEPASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

4. Keep this edited string. It is `DATABASE_URL` in the next step.

Nothing else to do here. The tables are created automatically in Step 2.

---

## Step 2 — Backend on Render

1. Push this repository to GitHub, with `render.yaml` in the root folder.
2. Go to **render.com**, sign in with GitHub.
3. **New → Blueprint →** choose the repository. Render reads `render.yaml`
   and fills in the build and start commands by itself.
4. Render will ask for the values that are not in the file. Paste them:

   | Variable | What to paste |
   |---|---|
   | `DATABASE_URL` | the edited Neon string from Step 1 |
   | `JWT_SECRET_KEY` | a new secret (see the command below) |
   | `AI_API_KEY` | the key from Google AI Studio |
   | `CORS_ORIGINS` | leave it as `http://localhost:5173` for now; fixed in Step 4 |
   | `DEMO_OWNER_PASSWORD` | a password only you know |
   | `DEMO_STAFF_PASSWORD` | a password only you know |
   | `DEMO_VIEWER_PASSWORD` | a password only you know |

   Make the JWT secret on your own computer with:

   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   Do not reuse the secret from your laptop's `.env`, and never put any of
   these values in a file you push to GitHub.

   The three demo passwords matter: the defaults (`Hishab@Owner2026` and the
   others) are written in the public repository, so without your own values
   anyone who finds the site can log in as the owner.

5. Deploy. The first build takes a few minutes. The build command installs
   the packages, runs the Alembic migrations against Neon, and creates the
   roles and the three demo users.
6. When it is live, open `https://YOUR-BACKEND.onrender.com/health`.
   It must answer `{"status":"healthy"}`. The API docs are at `/docs`.
7. Copy the backend address. It is needed in Step 3.

---

## Step 3 — Frontend on Vercel

1. Go to **vercel.com**, sign in with GitHub, **Add New → Project**, choose
   the same repository.
2. Set **Root Directory** to `frontend`. Vercel then finds Vite by itself:
   build command `npm run build`, output folder `dist`.
3. Under **Environment Variables** add one:

   | Name | Value |
   |---|---|
   | `VITE_API_URL` | your Render address, for example `https://hishabi-backend.onrender.com` (no slash at the end) |

4. Deploy, then copy the Vercel address, for example
   `https://hishabi.vercel.app`.

---

## Step 4 — Connect the two (CORS)

The browser blocks the frontend from calling the backend until the backend
says that address is allowed.

1. In Render, open the service → **Environment**.
2. Set `CORS_ORIGINS` to your Vercel address, with no slash at the end:

   ```
   https://hishabi.vercel.app
   ```

3. Save. Render redeploys by itself.
4. Open the Vercel address and log in as `owner` with the password you chose
   in Step 2.

If login fails, open the browser console (F12). A CORS message means this
step is wrong, usually a slash at the end or `http` instead of `https`.

---

## Step 5 — Backups and checking

* **Backups:** Neon keeps automatic point-in-time restore on the free plan.
  Check **Settings → Restore** in the Neon dashboard so you know where it is
  before you need it. For a copy you hold yourself, run on your own computer:

  ```bash
  pg_dump "YOUR-NEON-STRING" > hishabi_backup.sql
  ```

* **Logs:** Render keeps the application logs under the **Logs** tab. The
  AI errors and the provider failures are written there, not to the browser.

* **Uptime:** `GET /health` is the endpoint to watch with any free uptime
  checker.

---

## Things that will surprise you

* **The free backend sleeps** after about 15 minutes with no traffic. The
  next request takes 30 to 50 seconds while it wakes up. Open the site a
  minute before a class demo.
* **The AI key belongs on Render only.** Anything put in the frontend can be
  read by any visitor.
* **Neon also sleeps,** so the very first query after a pause is slow too.
* **Every push to `main` redeploys** both services. Push to your own branch
  while you are working, and merge to `main` when it is ready.

---

## Quick check after deploying

1. `https://YOUR-BACKEND.onrender.com/health` answers healthy.
2. `https://YOUR-BACKEND.onrender.com/docs` opens the API docs.
3. Login works on the Vercel site.
4. Add a product, record a sale, and see the stock go down.
5. The AI entry page answers. If it says to use the manual form, the
   `AI_API_KEY` on Render is missing or wrong.
