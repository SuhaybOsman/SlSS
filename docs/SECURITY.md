# SLSS security architecture

This document describes the controls that exist **in this code base today**, and maps them to the
standards the project is aiming at. It is a design and self-assessment record, not a certificate.
**No penetration test, external audit, or accreditation has been performed.** Gaps are listed in
[RISKS.md](RISKS.md).

## 1. Threat model (summary)

| Who | Wants | Main controls |
|---|---|---|
| Scammers | Find out whether they have been reported; flood the system with false reports to brand an innocent number; use the site to phish citizens | Uniform checker answers for unknown and unreviewed identifiers; nothing is public until a staff member publishes it; per-IP limits and honeypot on reports; strict CSP; no external links in alerts |
| Curious or malicious insiders | Read reports or cases they do not work on; leak victim identities; tamper with records | Per-request RBAC + object-level case checks (404 on denial); sensitive (F7) vault; encrypted contact fields; every read of a full report audited; append-only, hash-chained audit and custody logs; two-person rules |
| External attackers | Take over a staff account; exfiltrate the database or evidence; run code through an upload | Argon2id, mandatory TOTP MFA, lockout, short sessions; staff zone on a separate host; least-privilege DB role; field + file encryption with keys outside the DB; magic-byte allow-list, image re-encoding, PDF active-content filter, antivirus hook |
| Automated abuse | Enumerate numbers through the checker; brute-force report PINs | Rate limits per IP and per reference; keyed hashes so lookup logs do not hold raw numbers |

## 2. Architecture

```
 Citizen browser ──HTTPS──► reverse proxy (TLS, WAF later) ──► Next.js app (public zone)
                                                                │
 Staff browser ──VPN / zero-trust──► staff host ───────────────►│ (staff zone, only on STAFF_HOST)
                                                                ▼
                                    PostgreSQL (runtime role slss_app)   Redis (rate limits)
                                    Encrypted evidence store              ClamAV (optional)
```

- **One code base, two zones.** `src/proxy.ts` serves `/staff`, `/admin` and their APIs only on
  `STAFF_HOST` when it is set, and returns 404 for them on the public host. Staff pages add
  `X-Robots-Tag: noindex` and `Cache-Control: no-store`.
- **Server-side authority.** Every authorization decision happens on the server in the route wrapper
  (`staffRoute`) and again in the service layer (`requirePermission`, `canAccessCase`). The UI hides
  buttons for convenience only.
- **Write-only public reporting.** The public API can create a report and read back a coarse status
  with reference + PIN. It has no endpoint that returns report content.

## 3. Controls by area

### Identity and sessions
- Passwords: Argon2id (19 MiB, t=2, p=1), length 12–128, blocklist and "contains staff ID / name"
  checks. Verification time is equalised for unknown users.
- MFA: TOTP (RFC 6238) is mandatory for every staff account. Codes are single-use per time step
  (`mfa_last_step`). Enrolment is only possible inside an administrator-opened window (72 h). WebAuthn
  (phishing-resistant) has a placeholder table only.
- Lockout after 3 failed logins (30 min), plus per-IP and per-account rate limits. Generic error text.
- Sessions: random 256-bit token, only its SHA-256 is stored. Pending-MFA sessions last 10 min and can
  only reach MFA. Session ID rotates after MFA. 15 min idle, 8 h absolute. Logout and password change
  revoke server-side. Cookie `__Host-slss_sid`, `HttpOnly`, `Secure`, `SameSite=Strict`.
- CSRF: `SameSite=Strict`, an `Origin` check on all writes, and a per-session token in `X-CSRF-Token`
  on staff writes (constant-time compare; mismatch recorded as a security event).

### Authorization (RBAC + object level)

| Role | Can | Cannot |
|---|---|---|
| Investigator | Queue, triage, create cases, work **assigned** cases, notes, evidence, duplicates, draft referrals, trends | See unassigned cases, sensitive cases (without vault), approve anything |
| Sensitive-case investigator | Adds `case.read.sensitive` on assigned cases | |
| Supervisor | All cases incl. sensitive, assign, approve referrals and alerts, publish identifier status | Approve their own referral or alert |
| Analyst | De-identified trends, draft alerts | Any case or report content |
| Administrator | Users, roles, categories, settings, audit, security events | Any case or report content; changing their own account |
| Auditor | Audit log, security events, trends (read-only) | Any change; case content |

Denied object access returns **404** so the existence of a case is not revealed. Permissions are
read from the database on every request, so revoking a role takes effect immediately.

### Data protection
- Reporter name and contact, evidence file names and staff TOTP secrets: AES-256-GCM field encryption
  with additional authenticated data that binds the ciphertext to its purpose (and, for TOTP secrets,
  to the user); format `v1.<keyId>.<iv>.<tag>.<ct>` for key rotation.
- Evidence files: encrypted at rest (AES-256-GCM, AAD bound to the storage key), stored under random
  names outside the web root, SHA-256 of original and stored bytes recorded.
- IP addresses and looked-up identifiers are stored only as HMAC-SHA-256 with a separate pepper.
- Keys come only from the environment / secret manager (`src/server/env.ts` validates them; error
  messages print variable names, never values).
- Analytics suppress any count below 3.
- Retention: each report carries `retention_until` (7 years, to be confirmed by law).

### Public disclosure rules
- The checker only returns a status that a staff member with `identifier.publish` has set, plus a
  staff-written note. It never names a person.
- Reported-but-unreviewed and unknown identifiers return the same answer.
- Public alerts need a second person to approve (database `CHECK approved_by <> created_by`).
- The site states everywhere that a report is an allegation, not proof.

### Uploads
Max 5 files × 10 MB; content type decided by magic bytes against an allow-list (JPEG, PNG, WebP, PDF,
MP3/OGG/M4A); images are re-encoded with sharp (strips EXIF/GPS and payloads); PDFs with active content
(`/JavaScript`, `/Launch`, `/OpenAction`, `/EmbeddedFile`, …) are rejected; ClamAV INSTREAM scan when
`CLAMAV_HOST` is set (infected files are rejected; in production a file that was not scanned clean
cannot be downloaded); downloads are `attachment` with `nosniff`; F7 sensitive reports do not accept media.

### Integrity and accountability
- `audit_logs` and `evidence_custody` are append-only (statement-level triggers block UPDATE, DELETE
  and TRUNCATE; the runtime role also has those privileges revoked) and hash-chained (each row stores
  the hash of the previous row). `verify_audit_chain()` recomputes the chain; admins and auditors can
  run it from the UI.
- Internal notes and case status history are append-only.
- Two-person rules for referrals to other institutions and for public alerts, enforced in the service
  layer and by database constraints.
- Audited events include sign-in, MFA, every full-report read, triage, case changes, assignments,
  notes, evidence downloads, referral and alert decisions, identifier publication, user/role/setting
  changes.

### Web and API hardening
- CSP with a per-request nonce for scripts, `frame-ancestors 'none'`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`; HSTS (2 years, preload); `nosniff`; `X-Frame-Options: DENY`;
  strict `Referrer-Policy`; restrictive `Permissions-Policy`; COOP/CORP same-origin; `no-store` on APIs.
- All input validated with Zod at the boundary; JSON bodies capped at 64 KB; parameterised SQL only
  (ESLint forbids `sql.raw` and `dangerouslySetInnerHTML`).
- Uniform error format; unknown errors return a generic message plus an error ID.
- Forwarded IP headers are ignored unless `TRUST_PROXY_HEADERS=true`.
- The `lang` redirect only accepts same-site relative paths (no open redirect).

### Secure development (SSDF)
- TypeScript strict, ESLint with `eslint-plugin-security`, `npm audit` (0 known vulnerabilities at
  the time of writing), unit + integration + end-to-end tests, migration checksums that refuse drifted
  files, seed script that refuses production, `.env.example` with placeholders only, CI workflow in
  `.github/workflows/ci.yml`.

## 4. Standards mapping (self-assessed)

| Standard | Covered in this build | Not yet |
|---|---|---|
| **OWASP Top 10 (2021)** | A01 RBAC + object checks + 404; A02 Argon2id, AES-GCM, HMAC, TLS-only cookies; A03 Zod + parameterised SQL + CSP; A04 two-person rules, write-only public API; A05 security headers, safe errors, env validation; A07 MFA, lockout, session controls; A08 migration checksums, hash-chained audit; A09 audit + security events; A10 no server-side fetch of user URLs | A06 automated dependency monitoring (Dependabot/Renovate) in a real repo; WAF |
| **OWASP API Top 10 (2023)** | API1 object-level checks; API2 MFA sessions; API3 explicit response shapes; API4 rate limits + size caps; API5 per-route permissions; API6 report flooding limits + honeypot; API8 headers/CORS same-origin; API9 documented inventory (API.md) | API7 n/a (no outbound fetch); API10 n/a (no third-party APIs yet) |
| **OWASP ASVS 4.0.3** | Target Level 2 for staff zone. V2 auth, V3 sessions, V4 access control, V5 validation, V6 crypto, V7 errors/logging, V8 data protection, V12 files, V13 API, V14 config largely addressed | Formal ASVS verification not done; V2 phishing-resistant MFA (WebAuthn) pending; V9 TLS config belongs to hosting |
| **NIST CSF 2.0** | Protect (PR.AA, PR.DS, PR.PS), Detect (DE.CM via security events), parts of Govern (roles, separation of duties) | Identify (asset inventory), Respond/Recover (incident plan, backups, DR) need the hosting and an operating organisation |
| **NIST SSDF (SP 800-218)** | PW.4–PW.8 (secure design, review via tests, safe defaults), PS.1 (integrity of code via checksums), RV.1 (dependency audit) | PO (organisational roles, training), signed builds, SBOM, protected branches |
| **Zero Trust (NIST SP 800-207)** | Every request authenticated and authorised; per-request permission load; short sessions; staff host separation; least-privilege DB role | Device posture, identity provider (SSO), network micro-segmentation, continuous monitoring |

## 5. Before a pilot

Required, in this order: hosting with TLS and backups; secret manager; separate staff host behind
VPN / zero-trust access; ClamAV or equivalent running; S3-compatible encrypted storage; WebAuthn for
privileged roles; independent penetration test and fixes; legal review of privacy notice, terms,
retention and the referral basis; a signed mandate before `SITE_STATUS` leaves `concept`.
