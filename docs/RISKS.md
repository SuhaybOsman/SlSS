# Known limitations, placeholders and outstanding risks

Status on 30 November 2026. Everything below is true of this build; nothing here has been hidden in
the UI copy or the other docs.

## Mocks, placeholders and simulated parts

| Item | What exists | What is missing |
|---|---|---|
| Telecom / mobile-money / bank integrations | **None.** No API to Telesom, Somtel, ZAAD, eDahab, any bank, police or ministry. Identifier statuses are set by hand by staff. | Any data sharing needs a written agreement and a legal basis first. |
| Referrals to institutions | Recorded and two-person approved inside SLSS only. | Nothing is sent anywhere. Delivery would be manual until an agreed channel exists. |
| Logos and institution names | Shown on the concept site with a "concept, not official" banner (`SITE_STATUS=concept`). | Written permission to use each logo and name. |
| Evidence storage | Local encrypted file driver (`LocalEncryptedStore`). | S3-compatible driver (private bucket, SSE-KMS) is a marked placeholder. |
| Antivirus | ClamAV adapter works when `CLAMAV_HOST` is set (docker-compose includes one). | Without it, files are stored as `not_configured`; in production such files cannot be downloaded. |
| WebAuthn / passkeys | Database table only. | Implementation; recommended for supervisors and admins before pilot. |
| SMS / email notifications | None. Citizens track with reference + PIN; staff see in-app notifications. | An SMS gateway would need a telecom agreement. |
| "AI" / intelligence | Rule-based only: keyword classifier, trigram duplicate matching, message red-flag rules, aggregate trends. Suggestions only; a person always decides. | No machine-learning model and no external AI service. Any future model needs a data-protection review. |
| Admin settings page | Values are stored and audited. | The running services still use the defaults in code (session times, upload limits, lookup limit, banner). |
| Charts | Trend data is shown as tables. | Visual charts. |
| Somali text | Written for this build. | Review by a native-speaking editor and by the CID for terminology. |
| Staff UI language | English only. | Somali staff UI if CID wants it. |
| Privacy notice and terms | Drafts. | Legal review against Somaliland law; named data controller; retention period confirmation. |
| Emergency contacts on the Help page | General advice only ("contact the nearest police station or the national emergency number"); no numbers are listed. | Official numbers and a contact channel, confirmed by the police, before publication. |

## Security risks still open

1. **No independent testing.** No penetration test, code audit, or ASVS verification has been done.
   The controls are self-assessed only.
2. **No row-level security in PostgreSQL.** Case access is enforced in the application layer. A bug in
   a service could expose data; RLS would add a second wall.
3. **TOTP, not phishing-resistant MFA.** A real-time phishing proxy could capture a code. Priority fix:
   WebAuthn for privileged roles.
4. **MFA enrolment window.** A new account can enrol MFA during its first 72 h using the temporary
   password. If that password is intercepted before the officer uses it, an attacker could enrol.
   Hand temporary passwords over in person or through a separate channel.
5. **Single encryption key in the environment.** Field and file encryption use one data key from the
   environment. A KMS / HSM with envelope encryption and a rotation procedure is needed. The key ID in
   each ciphertext allows rotation, but re-encryption tooling is not written yet.
6. **Ciphertext is bound to its purpose, not its row**, for reporter fields. Someone with direct write
   access to the database could swap encrypted values between reports. Mitigated by the runtime role
   and audit logs; fix by adding the row ID to the AAD.
7. **Retention and erasure.** Reports carry `retention_until`, but nothing deletes data yet, and the
   append-only triggers deliberately block deletion of audit and custody rows. A controlled,
   two-person, logged retention procedure (run as the owner role) must be designed with legal advice.
8. **Fixed-window rate limits** can be bypassed by a large botnet with many IPs. A CAPTCHA or
   proof-of-work challenge on report submission and a WAF in front of the site are recommended.
9. **PDF filter is coarse.** It rejects common active-content markers but is not a parser. PDFs should
   be opened by staff only in an isolated viewer.
10. **Audio files are not re-encoded** (images are). They are scanned (when ClamAV is configured) and
    downloaded as attachments only.
11. **No backups, monitoring or incident response yet.** These depend on hosting.
12. **First administrator bootstrap** has no script yet; it must be done by the database owner with a
    documented, witnessed procedure.
13. **Dependency risk.** `npm audit` reports 0 known vulnerabilities today; that changes over time.
    Automated dependency updates need a real repository.
14. **Dev convenience settings.** Development uses the Postgres superuser and allows downloading
    unscanned files. Production must use the `slss_app` runtime role (see README).
15. **Container files untested.** `Dockerfile`, `docker-compose.yml` and the CI workflow were written but not run (no Docker daemon or GitHub runner was available).
16. **React Compiler lint warning** on the report form (`watch` from React Hook Form). Functional, but
    the form is not memoised by the compiler.

## Privacy and legal risks

- A report is an allegation. The platform never publishes a person's identity because a number was
  reported, and the checker shows nothing until staff review. Staff still need written rules on when a
  number may be marked as a "verified alert".
- Sensitive categories (F7: sextortion, threats, harassment) hold highly sensitive data. Access is
  limited to cleared officers, but the vetting process for clearance is an organisational decision.
- Before any real citizen data is collected, a data-protection impact assessment and a legal basis for
  processing and for sharing with other institutions are needed.
