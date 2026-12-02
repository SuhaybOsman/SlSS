# SLSS: Somaliland Scam Shield (concept build)

**Live demo:** https://suhaybosman.github.io/SlSS/ (browser-only demo with made-up data; source on the `gh-pages` branch)

A national anti-scam reporting and investigation platform: a public site (Somali first, English second)
where citizens report scams and check numbers before paying, and a restricted staff zone for CID
investigators, supervisors, analysts, administrators and auditors.

> **Status: concept / pre-pilot.** This is not an official government service. It has not been
> penetration-tested, certified, or accredited. There is no agreement with, or integration to, any
> telecom, bank, mobile-money provider, police force or ministry. All seed data is fictional.
> The site shows a "concept preview" banner until `SITE_STATUS` is changed after a signed mandate.

## What is in this repository

| Area | Where |
|---|---|
| Public site: Home, Report a scam, Check, Track, Alerts, Guides, How it works, About, Help & emergency, Privacy, Terms | `src/app/(public)/` |
| CID dashboard: overview, report queue, triage, cases, assignment, status, notes, evidence, duplicates, referrals, alerts, identifiers, intelligence | `src/app/staff/` |
| Admin dashboard: health, users, roles & permissions, categories, security events, audit (with chain verification), settings | `src/app/admin/` |
| REST API (47 routes) | `src/app/api/` · documented in [docs/API.md](docs/API.md) |
| Services, auth, RBAC, crypto, uploads, rate limits | `src/server/` |
| Schema and migrations (PostgreSQL 16) | `migrations/` · runner `scripts/migrate.ts` |
| Fictional seed data | `scripts/seed.ts` |
| Tests: unit, integration (real Postgres), end-to-end (Playwright) | `tests/`, `e2e/` |
| Security architecture and standards mapping | [docs/SECURITY.md](docs/SECURITY.md) |
| Known limitations and outstanding risks | [docs/RISKS.md](docs/RISKS.md) |
| Access and integrations needed next | [docs/ACCESS-REQUESTS.md](docs/ACCESS-REQUESTS.md) |
| Latest test results | [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md) |

Stack: Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · PostgreSQL 16 with
Drizzle ORM · Redis (rate limiting) · Argon2id · AES-256-GCM · ClamAV (optional) · Vitest · Playwright.

## Local setup

Requirements: Node.js 22+, PostgreSQL 16 (with the `pgcrypto`, `citext` and `pg_trgm` extensions available), Redis 7.
Docker users can run `docker compose up -d postgres redis clamav` instead of installing them.

```bash
npm ci
cp .env.example .env.local
# Generate the two keys (never reuse these anywhere else):
#   openssl rand -base64 32   -> DATA_ENCRYPTION_KEY
#   openssl rand -base64 32   -> HASH_PEPPER
# For local work set DATABASE_URL and DATABASE_MIGRATION_URL to your local database.

npm run db:migrate          # applies migrations/*.sql, refuses if an applied file was changed
npm run db:seed             # FICTIONAL demo data; refuses to run when NODE_ENV=production
npm run dev                 # http://localhost:3000  (staff zone: /staff/login)
```

Or in one step on a local Postgres that trusts the `postgres` user: `bash scripts/reset-dev-db.sh slss_dev`
(drops and recreates that database; it refuses any database name containing "prod").

### Demo accounts (seed data, development only)

All seed accounts use the password `Demo#2026-slss!` and a shared development TOTP secret
`JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` (add it to any authenticator app). These exist only in the seed
script, which refuses to run in production. Real accounts are created by an administrator, get a
one-time temporary password, must change it, and enrol their own MFA within an enrolment window.

| Staff ID | Role |
|---|---|
| JSL-CY-0412 | Investigator + sensitive-case clearance |
| JSL-CY-0388 | Investigator |
| JSL-SP-0107, JSL-SP-0150 | Supervisors (two, so the two-person rules can be exercised) |
| ANL-0201 | Analyst |
| ADM-0001 | Administrator (no case content) |
| OVS-AU-0009 | Auditor (read-only audit) |

Fictional report references for the public tracker: `SLSS-2026-DEMX..` with PIN `123456`. Fictional
numbers use the unallocated `+252 00 555 xxxx` range. `+252 00 555 0101` shows as a reviewed alert in
the checker.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build (`output: "standalone"`) and server (`scripts/start-standalone.sh`) |
| `npm run lint` / `npm run typecheck` | ESLint (with `eslint-plugin-security`) / `tsc --noEmit` |
| `npm test` | Unit + integration tests (creates and seeds a throwaway `slss_test` database) |
| `npm run test:e2e` | Playwright against the production build on a fresh `slss_e2e` database (run `npm run build` first) |
| `npm run audit:deps` | `npm audit` |

## Deployment outline

1. Provision PostgreSQL, Redis and object storage in a government-controlled or approved environment
   (see [docs/ACCESS-REQUESTS.md](docs/ACCESS-REQUESTS.md)).
2. Create two database login roles: an owner used only by the pipeline for `npm run db:migrate`
   (`DATABASE_MIGRATION_URL`), and a runtime role that is a member of `slss_app` (`DATABASE_URL`).
   The runtime role cannot alter schema or rewrite audit tables.
3. Inject secrets from a secret manager as environment variables. Never commit them; never put them in
   chat or tickets.
4. Build the container (`Dockerfile`), run it behind a TLS-terminating reverse proxy that overwrites
   `X-Forwarded-For` (then set `TRUST_PROXY_HEADERS=true`), and set `STAFF_HOST` so the staff zone is only
   served on a separate host reachable through VPN / zero-trust access.
5. Create the first administrator account manually with the owner role (procedure to be agreed), then
   create staff accounts through the admin UI.

Read [docs/RISKS.md](docs/RISKS.md) before any pilot.
