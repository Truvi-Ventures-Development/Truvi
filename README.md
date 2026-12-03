# Truvi — Real Estate Operating System

Supabase (PostgreSQL) + Express + React + Node build of the Truvi MVP, with
real-time updates, file uploads, email notifications, and Razorpay payment
scaffolding on top of the original 6-module spec.

## Tech stack

**Backend:** Node.js · Express 5 · TypeScript · Supabase PostgreSQL (Drizzle
ORM) · JWT auth (access + refresh) · Socket.io · Multer · Nodemailer ·
Razorpay · Zod · Vitest

**Frontend:** React 19 · Vite · TypeScript · Tailwind CSS v4 · React Router ·
Zustand · Axios · Socket.io-client · React Hook Form · Zod · Recharts


- **Real-time everywhere** — Socket.io pushes unit lock/unlock, lead stage
  changes, new commissions, and notifications to every connected client
  instantly. No polling, no manual refresh. This is the single biggest
  functional upgrade: "Developers and CPs must see literally the same live
  data" (spec 6.3) is now push-based, not just server-rendered-on-load.
- **Real file uploads** — Multer-backed local storage (swappable for S3 later)
  for project brochures, price lists, and site-visit photos. The Next.js MVP
  only accepted URL strings.
- **Real payment scaffolding** — Razorpay order creation + signature
  verification is fully wired for the Lead Marketplace and CP Premium
  membership. Works in simulated mode out of the box; add your Razorpay
  test-mode keys to `.env` to light up real test-mode checkout.
- **Real email notifications** — Nodemailer sends approval and commission
  emails, with a console/dev transport fallback so nothing breaks without
  SMTP configured.
- **A backend that fully type-checks in this environment** — `tsc --noEmit`,
  a full `tsc` build, and the full Vitest suite all run with zero gaps.

## Requirement sharing and property-match notifications

The structured requirement form, privacy-safe noticeboard, background property matching, in-app notifications, email-delivery tracking and rollout prerequisites are documented in [docs/PROPERTY-REQUIREMENTS-NOTIFICATIONS.md](docs/PROPERTY-REQUIREMENTS-NOTIFICATIONS.md). The feature remains behind its review PR until its tests and deployment prerequisites are verified.

## Setup

### 1. Supabase (PostgreSQL) — the only database

Create a free project at [supabase.com](https://supabase.com), then grab the
connection string from **Project Settings → Database → Connection string**
(the transaction-pooler URI on port 6543 works; the direct connection on 5432
works too). That's your `DATABASE_URL`.

### 2. Backend

```bash
cd server
npm install
# create .env: set DATABASE_URL to your Supabase connection string, and
# generate JWT_ACCESS_SECRET / JWT_REFRESH_SECRET (openssl rand -base64 32)

npm run db:push    # creates/updates all tables in Supabase from src/db/schema.ts
npm test           # commission engine — tests must pass
NODE_ENV=development ALLOW_DESTRUCTIVE_SEED=true npm run seed  # LOCAL/TEST ONLY; deletes existing application data
npm run dev        # starts the API with Socket.io

**Security warning:** Never run the destructive seed against production. It refuses to run unless NODE_ENV is explicitly development or test and ALLOW_DESTRUCTIVE_SEED=true.
```

### 3. Frontend

```bash
cd client
npm install
cp .env.example .env   # VITE_API_URL defaults to http://localhost:5000
npm run dev             # starts on :5173


- Real-time inventory synchronization
- Live notifications
- Socket.io powered updates

## Enabling real integrations

**Required for signups in production** — every new account must confirm a
6-digit code sent to **both** their email and phone before they can log in, so
account creation is dead in the water unless these are configured:

- **SMTP (email OTP):** `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`.
  Without `SMTP_HOST` the server falls back to a dev transport that only logs
  the code to the console and sends no email.
- **Twilio (phone OTP):** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_FROM`. Without these the SMS code is only logged to the console.
  Note: Twilio trial accounts can only text numbers verified on the account —
  add billing to send to any number.

Optional

- Razorpay credentials (test-mode checkout)
- Google sign-in — create an OAuth 2.0 **Web application** client in Google
  Cloud Console. Add the frontend origins to its Authorized JavaScript origins
  (local: `http://localhost:5000` and `http://127.0.0.1:5000`; production: the
  exact website origin). Set the same
  client ID as `VITE_GOOGLE_CLIENT_ID` in the frontend build environment and
  `GOOGLE_CLIENT_ID` on the API service. Google sign-in authenticates existing
  Truvi accounts only; new accounts must complete the normal signup, consent,
  and email/phone verification steps first.

## Deploying to Render

This project deploys as **two separate services**: this Render Web Service
runs the API only (Root Directory: `server`); the React app is built and
hosted separately (Vercel, Netlify, a Render Static Site, etc.). Because of
that split, the two origins need to be told about each other explicitly —
this isn't optional wiring, CORS and the auth cookie both depend on it.

**Prerequisites:**
- Push this repo to GitHub/GitLab (Render deploys from a connected git repo).
  This project isn't a git repo yet — run `git init`, commit, and push before
  connecting it in Render.
- A Supabase project and its Postgres connection string (`DATABASE_URL`).

**Option A — Blueprint (recommended):** In the Render dashboard, "New +" →
"Blueprint", point it at this repo. It reads [render.yaml](render.yaml) and
creates the API service with Root Directory `server`, the right build/start
commands, health check, and a persistent Disk for `server/uploads` (see
"Known limitation" below) pre-wired. You'll be prompted for `DATABASE_URL` and
`CLIENT_URL` (required — see below) plus any optional secrets (`SMTP_*`,
`RAZORPAY_*`); `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` are auto-generated.

**Option B — Manual Web Service:**
| Setting | Value |
|---|---|
| Root Directory | `server` |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

Then add the env vars from `server/.env.example` in the Render dashboard
(`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`NODE_ENV=production` at minimum).

Before the first deployment against a fresh database, also set unique,
high-entropy `FOUNDER1_PASSWORD` and `FOUNDER2_PASSWORD` secrets in Render.
The API intentionally fails startup rather than create founder ADMIN accounts
with a built-in or blank password. For local development, configure these
values in `server/.env`; `FOUNDER_PASSWORD` is supported as a shared fallback.

**Required — wiring the two origins together:**
- `CLIENT_URL` on this Render service **must** be set to your deployed
  frontend's exact origin (e.g. `https://truvi.vercel.app`). It's used for
  the CORS allow-list and the Socket.io handshake; leaving it unset falls
  back to this API's own URL, which won't match your frontend's origin and
  CORS will silently reject requests from it.
- `VITE_API_URL` — set at build time wherever the frontend is hosted —
  **must** point at this API's Render URL, since there's no same-origin
  fallback to rely on once client and server are on different domains.
- The refresh-token cookie is `SameSite=None; Secure` in production to
  survive this cross-site setup, which requires HTTPS on both ends (Render
  and Vercel/Netlify give you this by default).

**Known limitation:** Render's filesystem is otherwise ephemeral, so
anything written to `server/uploads` (brochures, price lists, site-visit
photos) would normally be lost on every redeploy/restart. `render.yaml`
attaches a persistent Disk (`UPLOAD_DIR=/var/data/uploads`, paid plans only)
to avoid that; on the free plan, drop the `disk:` block and `UPLOAD_DIR` and
either accept the ephemeral storage or migrate `uploadService.ts` to S3.

## Security-sensitive deployment checklist

- Set `CLIENT_URL` to the exact HTTPS origin(s) serving the production frontend. The API refuses non-development startup when it is missing. `REPLIT_DOMAINS`, if present, is treated as a list of exact domains rather than a wildcard.
- Set `VITE_API_URL` in the frontend host's Build and Runtime environment scopes to the API's exact HTTPS origin. The Vercel page proxy uses it to allow only that API origin and its matching WSS origin in `connect-src`.
- Set `CSP_MEDIA_ORIGINS` only when project images/videos/audio are hosted away from the frontend or API origin. Supply a comma-separated list of exact HTTPS origins (scheme + hostname + optional port only; no paths, wildcards, or credentials). Build this list from approved asset hosts used by existing project records before deploying the strict CSP; unlisted external media will be blocked.
- On the API service, keep `PUBLIC_URL` (or `RENDER_EXTERNAL_URL`) set to the exact public HTTPS API origin. The Express CSP uses it for uploaded media and API/WebSocket requests.
- Browser access tokens are memory-only and are not persisted to `localStorage`. On app startup, the client restores the session through the HTTP-only refresh cookie, then fetches the current user from `/api/auth/me`; protected pages wait for this check before redirecting.
- Keep `PRIVATE_UPLOAD_DIR` outside the public `UPLOAD_DIR` and on persistent private storage. Do not place buyer ID, address, or income proofs under `/uploads`.
- Existing buyer documents may still reference public URLs from older deployments. First run `npm run db:private-docs` in the backend environment to review the dry-run report. Confirm `DATABASE_URL`, `UPLOAD_DIR`, and `PRIVATE_UPLOAD_DIR` point to the actual production resources, then run `npm run db:private-docs -- --apply`. Verify the migrated records and files before considering the migration complete.
- After applying the document migration, purge Cloudflare/CDN cache for old `/uploads/*` URLs. Purging is necessary because older files may have been cached publicly.
- Audit the production database for legacy demo accounts (including `admin@truvi.app`, `buyer1@truvi.app`, `dev1@truvi.app`, `cp1@truvi.app`, and `ambassador1@truvi.app`). Disable/delete any unintended accounts and reset any reused passwords. The local seed script is destructive and must never be run against production.
- Before merging security changes, run `npm run typecheck` and `npm test` from `server/`, then exercise founder-vs-admin permissions, cross-project document uploads, CORS from an untrusted origin, payment failure/replay cases, and legacy file URLs in a staging deployment.

## Private buyer CRM and Meta lead ads

The admin workspace at `/admin/buyer-crm` centralizes manually entered telecalling/WhatsApp enquiries, Meta Lead Ads submissions, and registered buyer interests. It is admin-only; the buyer directory and contact history are not public. Setup for the Meta Page webhook and its required production secrets is documented in [docs/BUYER-CRM-LEAD-ADS.md](docs/BUYER-CRM-LEAD-ADS.md). New Meta ad leads arrive automatically only after the Page webhook and API credentials have been configured.

The CRM adds two tables during normal API schema reconciliation. Before enabling this in production, follow the backup and staging restore requirements in [MAINTENANCE.md](MAINTENANCE.md#7-database-changes-and-backups).

## Project structure

```
server/
  src/
    db/            → Drizzle ORM schema (users, projects, units, leads, siteVisits, commissions, ...) + Postgres connection
    routes/         → Express routers, one per resource, all Zod-validated + role-guarded
    services/       → Pure commission calculator (tested), email, uploads, payments, inventory
    middleware/      → JWT auth + role guards, centralized error handling
    sockets/          → Socket.io setup + typed emit helpers
    seed/              → Seed script
client/
  src/
    pages/           → One file per route, organized by role (admin/developer/cp)
    components/       → Shared UI primitives + NotificationBell (real-time)
    lib/               → Axios client (with token-refresh interceptor), Socket.io client, utils
    store/               → Zustand auth store
    hooks/                → useAuth
```

## What's implemented (MVP scope, matching the Next.js version)

- Auth with role-based signup, admin approval gating, JWT access+refresh tokens
- Inventory Engine — atomic unit locking (Postgres compare-and-swap via a single conditional UPDATE, 30-min auto-expiry), reservation, price history
- Lead Management CRM — auto-assignment, duplicate detection, stage-flow enforcement, WhatsApp deep link
- Site Visit Management — booking, geo-verified attendance, **photo upload** (new), post-visit reports
- Commission Engine — full percent split, TDS, milestone releases, platform fee never deducted from CP commission (11 tests, all passing)
- Both dashboards — Developer and CP, now with real-time inventory/lead updates
- Revenue Model layer — Featured Listings, Lead-as-a-Service (real Razorpay order flow), CP Premium (real Razorpay order flow), Admin revenue dashboard
- Public marketing pages (Direction B) + logged-in dashboards (Direction A)

## Known gaps (see DECISIONS.md for full reasoning)

- True premium-priority queueing in the lead marketplace (currently FIFO) —
  needs a reservation/holding mechanism to do properly across concurrent buyers.
- Developer dashboard's CP performance leaderboard (present in the Next.js
  version) wasn't ported this session — the CP-facing leaderboard was
  prioritized instead. Straightforward follow-up using the new `/api/leaderboard` route.
- Password reset flow not built.
- Leaflet map preview for geo-verified site visits not rendered (data is captured correctly).
- Platform fee setting is in-memory, not a persisted Settings document — resets on server restart.
