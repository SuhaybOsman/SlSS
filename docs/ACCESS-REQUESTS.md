# Access and integrations needed next (prioritised)

**How to give access safely, for every item below:** do not paste passwords, keys or tokens into chat,
email, tickets or source code. Use one of these instead:

- Add the value as a secret in the hosting platform's secret manager (or the Claude environment's
  secret settings for build/test work) and tell us only the secret's **name**.
- Invite a named account with the least permission needed, with MFA on, that can be removed later.
- For anything a person must hand over (e.g. the first admin password), do it in person or by phone.

"Essential" means a pilot cannot start without it. "Optional" means it improves the service but
can wait.

## P0: needed before anything goes online

| # | What | Why | Feature that needs it | Essential? | How to provide it securely |
|---|---|---|---|---|---|
| 1 | **Decision on hosting** (government data centre, local provider, or a named cloud region) and an account there | Citizen and case data must live somewhere the government accepts legally | Everything | Essential | Create a project/account for SLSS; invite our deployment account with a limited role (not owner); MFA on |
| 2 | **Managed PostgreSQL 16** (with `pgcrypto`, `citext`, `pg_trgm`) and **Redis 7** | Database and abuse rate limits | Everything; production refuses to start without Redis | Essential | Create two DB login roles (owner for migrations, runtime member of `slss_app`); store both connection strings as secrets `DATABASE_MIGRATION_URL` and `DATABASE_URL`, plus `REDIS_URL` |
| 3 | **Secret manager / KMS** | Holds `DATA_ENCRYPTION_KEY` and `HASH_PEPPER`; later envelope encryption and key rotation | Field and evidence encryption, hashed lookups | Essential | Generate keys inside the secret manager (`openssl rand -base64 32` if it cannot generate); never export them; grant the app's runtime identity read access only |
| 4 | **Domain names and DNS** for the public site and a separate staff host (e.g. `slss.<gov domain>` and `staff.slss.<gov domain>`) | HTTPS, trust, phishing resistance; staff zone separation | Public site, `STAFF_HOST` | Essential | Add DNS records yourself, or delegate a sub-zone; TLS certificates issued automatically (ACME) at the proxy |
| 5 | **Written mandate / permission to use the logos and institution names** | Avoid impersonation; the site stays "concept" until then | Branding, `SITE_STATUS` | Essential | A signed letter from each institution; a copy kept by the project owner (no upload to chat needed) |
| 6 | **Legal review**: privacy notice, terms, retention period, legal basis for sharing with police/banks/telecoms | Collecting real reports without it is a legal and safety risk | Privacy, Terms, referrals, retention | Essential | Send the draft pages and RISKS.md to the Attorney General's office or ministry legal adviser |

## P1: needed for a safe pilot with real CID officers

| # | What | Why | Feature that needs it | Essential? | How to provide it securely |
|---|---|---|---|---|---|
| 7 | **List of pilot staff** (staff ID, role, unit) and named supervisors, with a vetted list for sensitive (F7) cases | Accounts, roles and the vault are per person | CID dashboard, RBAC, two-person rules | Essential | Supervisor enters them in the admin UI, or sends the list by an internal channel; no personal phone numbers needed |
| 8 | **Staff access path**: VPN or zero-trust access for the staff host | Keeps the staff zone off the public internet | Staff and admin zones | Essential | IT department sets up the VPN/zero-trust policy; we only need the allowed network ranges or the IdP group name |
| 9 | **Object storage** (S3-compatible: government MinIO or cloud bucket with SSE-KMS, private, versioning) | Evidence should not sit on the app server's disk | Evidence uploads and downloads | Essential for pilot | Create a private bucket and a scoped access key (put/get/delete on that bucket only); store as secrets |
| 10 | **Antivirus scanning** (ClamAV container or an approved scanner) | Uploaded files from the public are untrusted | Evidence uploads; production blocks download of unscanned files | Essential | Run the `clamav` service from `docker-compose.yml` inside the private network; set `CLAMAV_HOST` |
| 11 | **Independent penetration test** | Required evidence before any "secure" claim | Whole platform | Essential before public launch | Commission a qualified tester; share a staging URL and test accounts only through the tester's secure portal |
| 12 | **Somali language review** by a native editor and CID terminology check | Citizens must understand every word, especially consent | Public site | Essential | Share the text files `src/lib/i18n/so.ts` or a printout; no access needed |
| 13 | **Official emergency and police contact details** to show on the Help page | Victims in danger need the right number | Help & emergency page | Essential | Confirmed in writing by the police |

## P2: useful once the pilot runs

| # | What | Why | Feature that needs it | Essential? | How to provide it securely |
|---|---|---|---|---|---|
| 14 | **Source repository** (GitHub organisation or government Git) with protected main branch | Code review, CI, dependency alerts, signed releases | Delivery, SSDF | Optional now, needed for pilot | Create a private repo and invite our account; enable branch protection and required reviews |
| 15 | **Identity provider** (government SSO / Entra ID / Keycloak) | Central staff accounts, leaver removal, stronger MFA | Staff login | Optional | Create an OIDC client for the staff host; share client ID; client secret into the secret manager |
| 16 | **Security keys (FIDO2) for supervisors and admins** | Phishing-resistant MFA | WebAuthn (to be built) | Optional, strongly recommended | Buy keys; hand out in person |
| 17 | **Log/monitoring service** (SIEM or log store) and alert contacts | Detect attacks, keep audit copies off-box | Security events, audit export | Optional | Provide an ingest endpoint and a write-only token as a secret |
| 18 | **Backup target and disaster-recovery plan** | Restore after failure or ransomware | Database, evidence | Essential once real data exists | Separate account/region; write-only backup credentials as secrets; test restore |
| 19 | **SMS gateway** (only with a telecom agreement) | Send citizens their reference and status updates | Tracking | Optional | Agreement first; API key into the secret manager |
| 20 | **Data-sharing agreements** with telecoms, mobile-money providers and banks | Fast account freezes and number blocking | Referrals; any future integration | Optional for pilot | Negotiated by the ministry/police; no integration will be built until a signed agreement and API documentation exist |

Nothing above needs to be pasted into this chat.
