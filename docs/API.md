# SLSS API reference

All endpoints live under `/api`. Every route file in `src/app/api/**/route.ts` starts with a comment
describing its contract; input is validated with the Zod schemas in `src/lib/validation.ts`.

## Conventions

- **Format.** JSON in and out (`Content-Type: application/json`, max 64 KB), except report submission,
  which is `multipart/form-data`.
- **Errors.** `{ "error": { "code", "message", "details"? } }`. Codes: `bad_request` 400,
  `validation_failed` 422, `unauthenticated` 401, `mfa_required` 401, `forbidden` 403, `not_found` 404,
  `conflict` 409, `payload_too_large` 413, `unsupported_media_type` 415, `locked` 423, `rate_limited` 429
  (with `Retry-After`), `internal` 500. A 500 never carries internal detail; it carries an `errorId`
  that matches a server log line.
- **Hidden denials.** When a staff member asks for an object they are not allowed to see (a case not
  assigned to them, a sensitive case without clearance), the answer is **404**, not 403, so object
  existence does not leak.
- **Writes and CSRF.** Every state-changing request must come from the site's own origin (`Origin`
  checked). Staff writes must also send `X-CSRF-Token` equal to the token issued with the session
  (exposed to the staff UI by the server-rendered layout). Session cookies are `HttpOnly`,
  `SameSite=Strict`, `Secure` and `__Host-` prefixed in production.
- **Rate limits** (fixed window, per hashed IP or per account; Redis-backed, fail closed in production):
  login 20/15 min per IP and 5/15 min per account; MFA 5/5 min per pending session; report submission
  5/hour per IP; lookups 30/hour per IP; tracking 10/15 min per IP plus a per-reference limit; staff API
  per user; evidence downloads per user.
- **Caching.** API responses are `Cache-Control: no-store`.

## Public endpoints (no authentication)

Public endpoints never return private report content, reporter identity, evidence, notes, case data
or the names of reported people.

| Method & path | Body / query | Returns |
|---|---|---|
| `GET /api/health` | | `{status:"ok"}` 200 or `{status:"degraded"}` 503. No versions or internals. |
| `POST /api/lang` | form `lang=so\|en`, `back=/path` | Sets the `lang` cookie, redirects to a same-site path only. |
| `GET /api/public/categories` | | Scam families and active categories (education data). |
| `GET /api/public/alerts` | | Published alerts (each approved by a second person). |
| `GET /api/public/alerts/:slug` | | One published alert; draft, pending and retracted alerts are 404. |
| `POST /api/public/lookup/phone` | `{ phone }` | `{ status, noteSo, noteEn, updatedAt }`. Status is the staff-set public status. A number that is unknown **or reported but not reviewed** gets the same `none` answer. |
| `POST /api/public/lookup/account` | `{ account: { provider, number } }` | Same shape as phone. |
| `POST /api/public/lookup/message` | `{ message }` | Rule-based red flags and advice. Guidance only; nothing is stored except a keyed hash for abuse control. |
| `POST /api/public/reports` | multipart: `payload` (JSON, see `reportInput`), `files` (≤5, ≤10 MB each; JPEG, PNG, WebP, PDF, MP3, OGG, M4A audio; type decided by magic bytes, not the file name) | `{ reference, pin }` once. Write-only: it never reads a case back. Contact details are encrypted at rest. Sensitive-category reports (F7) do not accept media files. |
| `POST /api/public/track` | `{ reference, pin }` | Coarse status only (received, under review, closed…). Wrong reference and wrong PIN give the same error. |
| `POST /api/public/track/message` | `{ reference, pin, message }` | Adds information to the citizen's own report. |

`reportInput` fields: `categoryCode?`, `description` (20–5000 chars), `incidentDate?`, `incidentTime?`,
`amountLost?`, `currency`, `paymentMethod`, `scammerPhones[]`, `scammerAccounts[{provider, number}]`,
`otherIdentifiers?`, `reporterName?`, `reporterContact?`, `consent: true`, `consentVersion`, plus a
honeypot field that must stay empty.

## Authentication

| Method & path | Body | Notes |
|---|---|---|
| `POST /api/auth/login` | `{ staffId, password }` | Argon2id check. On success sets a **pending** session (10 min) that can only reach MFA. Same generic error for unknown ID, wrong password, disabled account. Lockout after repeated failures. |
| `POST /api/auth/mfa/setup` | | `{ secret, qrSvg }`, only inside an administrator-opened enrolment window. |
| `POST /api/auth/mfa/verify` | `{ code }` | TOTP (RFC 6238), each time step usable once. Rotates to a new, fully authenticated session (15 min idle, 8 h absolute). |
| `POST /api/auth/password` | `{ currentPassword, newPassword }` | Policy: length ≥ 12, not containing the staff ID, not on the local weak list. Signs out all sessions. |
| `POST /api/auth/logout` | | Revokes the session server-side. |

## Staff endpoints (session + MFA + permission)

Every staff route resolves the session from the cookie, requires completed MFA, loads the user's
permissions from the database on each request, and then applies object-level checks in the service
layer (`canAccessCase`). The browser's view of roles is never trusted.

| Method & path | Permission | Notes |
|---|---|---|
| `GET /api/staff/dashboard` | any staff | Queue counters for the signed-in user. |
| `GET /api/staff/notifications` | any staff | The user's own notifications. |
| `GET /api/staff/reports?status=&q=` | `report.read` | Report queue; sensitive reports only for cleared staff. |
| `GET /api/staff/reports/:id` | `report.read` | Full report with decrypted contact details. Audited. |
| `POST /api/staff/reports/:id/triage` | `report.triage` | `{ action: create_case \| link_case \| mark_duplicate \| reject, … }` |
| `POST /api/staff/reports/:id/duplicates` | `duplicate.review` | `{ relatedReportId, decision: confirmed \| rejected }` |
| `GET /api/staff/cases?status=&priority=&q=&mine=1` | case read permission | Only cases the user may see. |
| `GET /api/staff/cases/:id` | case read permission | 404 when not accessible. |
| `PATCH /api/staff/cases/:id` | `case.update` | `{ status?, priority?, categoryCode?, secondaryCodes?, reason? }`; status follows an allowed-transition table; moving into an F7 category makes the case sensitive. |
| `POST /api/staff/cases/:id/assignments` | `case.assign` | `{ userId, role: lead \| support, remove? }`; only cleared officers on sensitive cases. |
| `POST /api/staff/cases/:id/notes` | `case.note` | Append-only internal note. |
| `POST /api/staff/cases/:id/referrals` | `referral.create` | `{ targetInstitution, purpose, legalBasis }`; created as pending. |
| `GET /api/staff/referrals` | `referral.approve` | Pending referrals. |
| `POST /api/staff/referrals/:id` | `referral.approve` | `{ decision }`; the requester cannot approve their own (also a DB constraint). |
| `GET /api/staff/evidence/:id/download` | `evidence.download` | Decrypts and streams as an attachment with `nosniff`; writes a chain-of-custody entry. |
| `GET /api/staff/evidence/:id/custody` | `evidence.view` | Hash-chained custody log. |
| `GET /api/staff/alerts` · `POST` | `alert.draft` | List / create draft public alert. |
| `GET /api/staff/alerts/:id` · `PUT` · `POST {action}` | `alert.draft` (+ `alert.approve` to approve) | `submit`, `approve` (by someone other than the author; DB constraint), `retract`. |
| `POST /api/staff/identifiers/status` | `identifier.publish` | `{ kind, id, status, noteSo?, noteEn? }`: what the public checker shows. Audited. |
| `GET /api/staff/intel/identifiers` | `identifier.publish` | Numbers/accounts seen in several reports (candidates for review). |
| `GET /api/staff/intel/trends?days=90` | `intel.read` | De-identified aggregates; counts below 3 suppressed. |
| `GET /api/staff/staff` | `case.assign` | Officers who can be assigned. |

## Admin endpoints (session + MFA + permission)

Administrators manage the system but hold **no** case-content permissions (separation of duties).

| Method & path | Permission | Notes |
|---|---|---|
| `GET /api/admin/health` | `security.read` | Internal health and security counters. |
| `GET /api/admin/users` · `POST` | `user.manage` | Create returns a one-time temporary password and opens a 72 h MFA enrolment window. |
| `PATCH /api/admin/users/:id` | `user.manage` | `{ action: lock \| unlock \| disable \| reset_mfa \| set_roles \| revoke_sessions, roles? }`; admins cannot change their own roles. |
| `GET /api/admin/roles` · `POST` | `role.manage` | Toggle a permission on a role. |
| `GET /api/admin/categories` · `PATCH /:code` | `category.manage` | Activate/deactivate categories, add/remove classifier keywords. |
| `GET /api/admin/settings` · `PUT` | `settings.manage` | Whitelisted keys only. |
| `GET /api/admin/security-events` | `security.read` | Failed logins, lockouts, CSRF mismatches, denied access. |
| `GET /api/admin/audit?action=&before=` | `audit.read` | 100 entries per page. |
| `POST /api/admin/audit/verify` | `audit.read` | Recomputes the audit hash chain in the database. |
