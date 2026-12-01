# Test results

Run on 30 November 2026 in a clean Linux container (Node.js 22, PostgreSQL 16, Redis 7, Chromium via
Playwright 1.63). All data used is the fictional seed set.

## Summary

| Check | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | Pass, 0 errors (TypeScript strict) |
| Lint incl. security rules | `npm run lint` | Pass, 0 errors, 1 warning (React Compiler cannot memoise React Hook Form `watch` on the report form; functional, see RISKS.md) |
| Formatting | `npm run format` | Pass |
| Dependency audit | `npm audit` (all and production only) | 0 known vulnerabilities |
| Secret scan | grep for private keys / cloud tokens, and for the local dev keys outside `.env.local` | No findings |
| Unit + integration | `npm test` | **100 of 100 pass** (9 files; integration tests use a real PostgreSQL database) |
| Production build | `npm run build` | Pass; builds with **no** secrets present |
| End-to-end | `npm run test:e2e` | **13 of 13 pass** (desktop Chrome + Pixel 7 mobile) against the production build |
| Docker image | `docker build .` | **Not run**: no Docker daemon in the build container. The Dockerfile and docker-compose.yml are untested. |

**Not performed:** penetration test, DAST scan, load test, accessibility audit with assistive
technology, review by native Somali speakers. These must not be reported as done.

## Bug found and fixed by the end-to-end run

The first request after a server start that hit a rate limit failed with "too many requests". The
Redis client had its offline queue disabled, so a command sent before the connection was ready failed,
and the limiter fails closed in production. Fixed in `src/server/security/rate-limit.ts` (queue while
connecting, with 2 s connect and 1.5 s command timeouts so a Redis outage still fails fast).

## End-to-end tests

- ✓ [desktop] › e2e/public.spec.ts:4:7 › public site › home page: security headers, concept notice, logos @mobile
- ✓ [desktop] › e2e/public.spec.ts:20:7 › public site › language switch to English and back
- ✓ [desktop] › e2e/public.spec.ts:30:7 › public site › citizen reports a scam, receives reference + PIN, then tracks it @mobile
- ✓ [desktop] › e2e/public.spec.ts:62:7 › public site › report form validates before moving on
- ✓ [desktop] › e2e/public.spec.ts:69:7 › public site › checker distinguishes verified, unknown and suspicious messages
- ✓ [desktop] › e2e/public.spec.ts:89:7 › public site › alerts list and detail render published alerts only
- ✓ [desktop] › e2e/staff.spec.ts:7:7 › staff zone › unauthenticated access is refused
- ✓ [desktop] › e2e/staff.spec.ts:16:7 › staff zone › wrong password shows a generic error
- ✓ [desktop] › e2e/staff.spec.ts:24:7 › staff zone › supervisor signs in with 2-step verification and triages a report
- ✓ [desktop] › e2e/staff.spec.ts:45:7 › staff zone › an investigator cannot open a case that is not assigned to them
- ✓ [desktop] › e2e/staff.spec.ts:56:7 › staff zone › admin sees system health but no case pages
- ✓ [mobile] › e2e/public.spec.ts:4:7 › public site › home page: security headers, concept notice, logos @mobile
- ✓ [mobile] › e2e/public.spec.ts:30:7 › public site › citizen reports a scam, receives reference + PIN, then tracks it @mobile

## Unit and integration tests

- ✓ tests/integration/auth-audit.test.ts > sign-in > password then TOTP produces a fully authenticated, rotated session
- ✓ tests/integration/auth-audit.test.ts > sign-in > uses one generic message for unknown accounts and wrong passwords
- ✓ tests/integration/auth-audit.test.ts > sign-in > locks the account after 3 wrong passwords and raises a security event
- ✓ tests/integration/auth-audit.test.ts > sign-in > rate-limits repeated attempts per account
- ✓ tests/integration/auth-audit.test.ts > sign-in > idle sessions expire
- ✓ tests/integration/auth-audit.test.ts > rate limiter > blocks after the limit within the window
- ✓ tests/integration/auth-audit.test.ts > audit log integrity > is append-only
- ✓ tests/integration/auth-audit.test.ts > audit log integrity > hash chain verifies
- ✓ tests/integration/auth-audit.test.ts > audit log integrity > custody log is append-only too
- ✓ tests/integration/reports.test.ts > public report intake > stores the report with encrypted personal data, a reference and a hashed PIN
- ✓ tests/integration/reports.test.ts > public report intake > detects a duplicate that shares a phone number
- ✓ tests/integration/reports.test.ts > public report intake > stores evidence encrypted, sanitised and hashed, with a custody chain
- ✓ tests/integration/reports.test.ts > public report intake > rejects disguised and dangerous files
- ✓ tests/integration/reports.test.ts > public report intake > refuses media on the confidential (F7) channel and marks the report sensitive
- ✓ tests/integration/reports.test.ts > public report intake > tracks with the right PIN only, and accepts follow-up information
- ✓ tests/integration/reports.test.ts > public / private data separation > a reported but unreviewed number looks exactly like an unknown number
- ✓ tests/integration/reports.test.ts > public / private data separation > shows only staff-approved public fields after review
- ✓ tests/integration/reports.test.ts > public / private data separation > seeded verified account is visible to the checker
- ✓ tests/integration/reports.test.ts > public / private data separation > logs lookups as keyed hashes, never raw numbers
- ✓ tests/integration/reports.test.ts > public / private data separation > public alert listing exposes only published alerts and no author fields
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > an investigator cannot open a case they are not assigned to (404, not 403)
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > an investigator sees only assigned cases in lists
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > sensitive cases are hidden from investigators without vault clearance, even supervisors' lists need clearance
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > sensitive reports are excluded from the queue of uncleared staff
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > administrators, analysts and auditors cannot read case content
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > notes and updates require access to the case
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > only cleared officers can be assigned to sensitive cases
- ✓ tests/integration/authz.test.ts > case access (BOLA / IDOR) > enforces the case status workflow
- ✓ tests/integration/authz.test.ts > triage and evidence > creating a case from a report assigns the officer and links evidence
- ✓ tests/integration/authz.test.ts > triage and evidence > classifying a case into F7 moves it into the restricted vault
- ✓ tests/integration/authz.test.ts > triage and evidence > evidence downloads are recorded in the custody chain and require case access
- ✓ tests/integration/authz.test.ts > two-person rules > the author of an alert cannot approve it; another supervisor can
- ✓ tests/integration/authz.test.ts > two-person rules > the database itself rejects self-approval
- ✓ tests/integration/authz.test.ts > two-person rules > an analyst can draft but not approve alerts
- ✓ tests/integration/authz.test.ts > two-person rules > a requester cannot approve their own referral
- ✓ tests/integration/authz.test.ts > administration boundaries > only user managers list users; admins cannot grant themselves case permissions
- ✓ tests/integration/authz.test.ts > administration boundaries > analytics require intel.read
- ✓ tests/integration/api.test.ts > HTTP layer > staff API requires a session
- ✓ tests/integration/api.test.ts > HTTP layer > staff writes require the CSRF token and same origin
- ✓ tests/integration/api.test.ts > HTTP layer > rejects malformed ids and bodies with 422 and no internals
- ✓ tests/integration/api.test.ts > HTTP layer > permission checks return 403 for the wrong role
- ✓ tests/integration/api.test.ts > HTTP layer > public endpoints block cross-origin posts and wrong content types
- ✓ tests/integration/api.test.ts > HTTP layer > public lookup is rate limited per client
- ✓ tests/unit/security-primitives.test.ts > field encryption > round-trips and never contains plaintext
- ✓ tests/unit/security-primitives.test.ts > field encryption > uses a fresh IV each time
- ✓ tests/unit/security-primitives.test.ts > field encryption > fails on tampering or wrong context
- ✓ tests/unit/security-primitives.test.ts > field encryption > binary round-trip
- ✓ tests/unit/security-primitives.test.ts > identifiers and hashing > reference and PIN formats
- ✓ tests/unit/security-primitives.test.ts > identifiers and hashing > keyed hash is stable, purpose-bound and not the raw value
- ✓ tests/unit/security-primitives.test.ts > identifiers and hashing > constant-time compare
- ✓ tests/unit/security-primitives.test.ts > password policy > requires length and rejects common or personal passwords
- ✓ tests/unit/security-primitives.test.ts > message red flags > flags a typical wrong-transfer + PIN scam
- ✓ tests/unit/security-primitives.test.ts > message red flags > flags Somali phrasing
- ✓ tests/unit/security-primitives.test.ts > message red flags > returns low for ordinary text
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > investigator, assigned, standard
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > investigator, not assigned
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > investigator, assigned, sensitive
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > vault investigator, assigned, sensitive
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > vault investigator, not assigned, sensitive
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > supervisor, not assigned, sensitive
- ✓ tests/unit/security-primitives.test.ts > object-level authorisation matrix > admin never
- ✓ tests/unit/upload.test.ts > upload signature checks > detects allowed types by magic bytes
- ✓ tests/unit/upload.test.ts > upload signature checks > rejects executables, HTML and SVG even if renamed
- ✓ tests/unit/upload.test.ts > upload signature checks > rejects PDFs with active content
- ✓ tests/unit/upload.test.ts > upload signature checks > enforces size limits
- ✓ tests/unit/upload.test.ts > upload signature checks > re-encodes images and strips EXIF metadata
- ✓ tests/unit/validation.test.ts > report validation > accepts a minimal report and applies defaults
- ✓ tests/unit/validation.test.ts > report validation > requires consent
- ✓ tests/unit/validation.test.ts > report validation > enforces description length
- ✓ tests/unit/validation.test.ts > report validation > strips control characters
- ✓ tests/unit/validation.test.ts > report validation > normalises phone numbers and rejects invalid ones
- ✓ tests/unit/validation.test.ts > report validation > limits identifiers to 5
- ✓ tests/unit/validation.test.ts > report validation > rejects future dates
- ✓ tests/unit/validation.test.ts > report validation > requires a currency with an amount
- ✓ tests/unit/validation.test.ts > report validation > rejects unknown categories and payment methods
- ✓ tests/unit/validation.test.ts > report validation > flags a filled honeypot
- ✓ tests/unit/validation.test.ts > other inputs > tracking reference format
- ✓ tests/unit/validation.test.ts > other inputs > staff id is upper-cased and restricted
- ✓ tests/unit/validation.test.ts > other inputs > alert text is bounded
- ✓ tests/unit/totp.test.ts > TOTP > matches RFC 6238 test vectors
- ✓ tests/unit/totp.test.ts > TOTP > round-trips base32
- ✓ tests/unit/totp.test.ts > TOTP > accepts the current code and rejects replay of the same step
- ✓ tests/unit/totp.test.ts > TOTP > rejects malformed and wrong codes
- ✓ tests/unit/identifiers.test.ts > phone normalisation > 063 4123456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > 0634-123-456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > 634123456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > 252634123456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > 00252634123456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > +252 63 4123456 → +252634123456
- ✓ tests/unit/identifiers.test.ts > phone normalisation > +254712345678 → +254712345678
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects 
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects abc
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects +0123
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects 12
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects +25263412345678901
- ✓ tests/unit/identifiers.test.ts > phone normalisation > rejects 063<script>
- ✓ tests/unit/identifiers.test.ts > account normalisation > normalises wallet numbers as phones
- ✓ tests/unit/identifiers.test.ts > account normalisation > normalises bank accounts
- ✓ tests/unit/identifiers.test.ts > account normalisation > rejects junk
- ✓ tests/unit/identifiers.test.ts > account normalisation > masks for display
