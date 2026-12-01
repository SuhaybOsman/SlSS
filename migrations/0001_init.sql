-- =============================================================================
-- SLSS — Somaliland Scam Shield
-- Migration 0001: core schema for the v1 web platform
--
-- Design notes
--  * Public data and confidential case data live in separate tables. The public
--    API only ever reads `alerts` (status = published) and the public_* columns
--    of `phone_numbers` / `mobile_money_accounts`.
--  * Personal data of reporters is stored encrypted by the application
--    (AES-256-GCM, *_enc columns). The database never sees the plaintext.
--  * Audit and custody tables are append-only and hash-chained.
--  * Two-person rule for public alerts and referrals is enforced with CHECKs.
--  * Builds on /slss/schema.sql (design reference). Covert mode, legal
--    authorisations, link analysis and the partner hub from that file are
--    Phase 2 and intentionally not in this migration.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------- enums
CREATE TYPE user_status        AS ENUM ('active','locked','disabled');
CREATE TYPE sensitivity_level  AS ENUM ('standard','restricted','sensitive');
CREATE TYPE report_status      AS ENUM ('received','triaged','linked','duplicate','rejected');
CREATE TYPE case_status        AS ENUM ('new','assigned','investigating','awaiting_info','referred','closed');
CREATE TYPE case_priority      AS ENUM ('low','medium','high','critical');
CREATE TYPE assignment_role    AS ENUM ('lead','support');
CREATE TYPE payment_method     AS ENUM ('zaad','edahab','evcplus','bank','cash','crypto','other','none');
CREATE TYPE scan_status        AS ENUM ('pending','clean','infected','error','not_configured');
CREATE TYPE custody_action     AS ENUM ('received','scanned','viewed','downloaded','linked','transferred','exported','deleted');
CREATE TYPE public_status      AS ENUM ('none','reported','under_review','verified_alert');
CREATE TYPE alert_status       AS ENUM ('draft','pending_approval','published','retracted');
CREATE TYPE alert_severity     AS ENUM ('info','warning','critical');
CREATE TYPE referral_status    AS ENUM ('draft','pending_approval','approved','sent','responded','closed','rejected');
CREATE TYPE duplicate_status   AS ENUM ('suggested','confirmed','rejected');
CREATE TYPE security_severity  AS ENUM ('low','medium','high','critical');

-- ---------------------------------------------------------------- identity
CREATE TABLE agencies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{2,20}$'),
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id             text NOT NULL UNIQUE CHECK (staff_id ~ '^[A-Z0-9-]{4,32}$'),
  full_name            text NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
  email                citext UNIQUE,
  agency_id            uuid REFERENCES agencies(id),
  password_hash        text NOT NULL,              -- argon2id PHC string
  status               user_status NOT NULL DEFAULT 'active',
  mfa_secret_enc       text,                       -- AES-GCM encrypted TOTP secret
  mfa_enabled          boolean NOT NULL DEFAULT false,
  mfa_last_step        bigint,                     -- TOTP replay protection
  mfa_enrol_until      timestamptz,                -- MFA can only be (re)enrolled before this time (set by an admin)
  failed_attempts      integer NOT NULL DEFAULT 0,
  locked_until         timestamptz,
  must_change_password boolean NOT NULL DEFAULT true,
  password_changed_at  timestamptz NOT NULL DEFAULT now(),
  last_login_at        timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  code        text PRIMARY KEY CHECK (code ~ '^[a-z_]{3,32}$'),
  name        text NOT NULL,
  description text NOT NULL,
  privileged  boolean NOT NULL DEFAULT true        -- privileged roles require MFA
);

CREATE TABLE permissions (
  code        text PRIMARY KEY CHECK (code ~ '^[a-z_.]{3,64}$'),
  description text NOT NULL
);

CREATE TABLE role_permissions (
  role_code       text NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE user_roles (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code  text NOT NULL REFERENCES roles(code),
  granted_by uuid REFERENCES users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_code)
);

-- Server-side sessions. The cookie holds a random token; only its SHA-256 is stored.
CREATE TABLE sessions (
  id            text PRIMARY KEY CHECK (length(id) = 64),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mfa_verified  boolean NOT NULL DEFAULT false,
  csrf_token    text NOT NULL,
  ip_hash       text,
  user_agent    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX sessions_user_idx ON sessions(user_id) WHERE revoked_at IS NULL;

-- Placeholder for passkeys (WebAuthn). Registration flow is Phase 1b.
CREATE TABLE webauthn_credentials (
  id             text PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key     bytea NOT NULL,
  sign_count     bigint NOT NULL DEFAULT 0,
  transports     text[] NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_used_at   timestamptz
);

-- ---------------------------------------------------------------- taxonomy
CREATE TABLE scam_families (
  code        char(2) PRIMARY KEY,
  name_so     text NOT NULL,
  name_en     text NOT NULL,
  sensitive   boolean NOT NULL DEFAULT false
);
CREATE TABLE scam_categories (
  code          char(3) PRIMARY KEY,
  family        char(2) NOT NULL REFERENCES scam_families,
  name_so       text NOT NULL,
  name_en       text NOT NULL,
  definition_so text NOT NULL,
  definition_en text NOT NULL,
  criteria_so   text NOT NULL,
  criteria_en   text NOT NULL,
  weight        numeric(3,1) NOT NULL DEFAULT 1,
  is_active     boolean NOT NULL DEFAULT true
);
CREATE TABLE scam_examples (
  id           serial PRIMARY KEY,
  code         char(3) NOT NULL REFERENCES scam_categories,
  text_so      text NOT NULL,
  text_en      text NOT NULL,
  is_real_case boolean NOT NULL DEFAULT false,
  source_url   text
);
CREATE TABLE scam_keywords (
  code     char(3) NOT NULL REFERENCES scam_categories,
  keyword  text NOT NULL CHECK (keyword = lower(keyword) AND length(keyword) BETWEEN 2 AND 60),
  PRIMARY KEY (code, keyword)
);

-- ---------------------------------------------------------------- identifiers
-- Normalised identifiers that appear in reports. The public_* columns are the
-- ONLY fields the public checker may read, and they are set by staff.
CREATE TABLE phone_numbers (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  e164               text NOT NULL UNIQUE CHECK (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  public_status      public_status NOT NULL DEFAULT 'none',
  public_note_so     text,
  public_note_en     text,
  public_updated_at  timestamptz,
  public_updated_by  uuid REFERENCES users(id),
  first_reported_at  timestamptz NOT NULL DEFAULT now(),
  last_reported_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mobile_money_accounts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider           payment_method NOT NULL CHECK (provider IN ('zaad','edahab','evcplus','bank','other')),
  account_number     text NOT NULL CHECK (account_number ~ '^[0-9A-Z+-]{4,34}$'),
  public_status      public_status NOT NULL DEFAULT 'none',
  public_note_so     text,
  public_note_en     text,
  public_updated_at  timestamptz,
  public_updated_by  uuid REFERENCES users(id),
  first_reported_at  timestamptz NOT NULL DEFAULT now(),
  last_reported_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, account_number)
);

-- ---------------------------------------------------------------- cases
CREATE SEQUENCE case_number_seq;
CREATE TABLE cases (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number    text NOT NULL UNIQUE,
  title          text NOT NULL CHECK (length(title) BETWEEN 3 AND 200),
  status         case_status NOT NULL DEFAULT 'new',
  priority       case_priority NOT NULL DEFAULT 'medium',
  sensitivity    sensitivity_level NOT NULL DEFAULT 'standard',
  category_code  char(3) REFERENCES scam_categories,
  secondary_codes char(3)[] NOT NULL DEFAULT '{}' CHECK (cardinality(secondary_codes) <= 2),
  closed_reason  text,
  created_by     uuid REFERENCES users(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'closed' OR closed_reason IS NOT NULL)
);
CREATE INDEX cases_status_idx ON cases(status, priority);

CREATE TABLE case_assignments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id       uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id),
  role          assignment_role NOT NULL DEFAULT 'support',
  assigned_by   uuid NOT NULL REFERENCES users(id),
  assigned_at   timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz
);
CREATE UNIQUE INDEX case_assignments_active_uq ON case_assignments(case_id, user_id) WHERE unassigned_at IS NULL;
CREATE INDEX case_assignments_user_idx ON case_assignments(user_id) WHERE unassigned_at IS NULL;

CREATE TABLE case_status_history (
  id          bigserial PRIMARY KEY,
  case_id     uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  from_status case_status,
  to_status   case_status NOT NULL,
  reason      text,
  changed_by  uuid NOT NULL REFERENCES users(id),
  changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE internal_notes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id     uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  author_id   uuid NOT NULL REFERENCES users(id),
  body        text NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX internal_notes_case_idx ON internal_notes(case_id, created_at);

-- ---------------------------------------------------------------- reports
CREATE TABLE reports (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference            text NOT NULL UNIQUE CHECK (reference ~ '^SLSS-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$'),
  tracking_pin_hash    text NOT NULL,              -- argon2id hash of the citizen PIN
  category_code        char(3) REFERENCES scam_categories,   -- chosen by the reporter (optional)
  suggested_code       char(3) REFERENCES scam_categories,   -- keyword suggestion (decision support only)
  description          text NOT NULL CHECK (length(description) BETWEEN 20 AND 5000),
  incident_at          timestamptz,
  incident_precision   text NOT NULL DEFAULT 'day' CHECK (incident_precision IN ('exact','hour','day','approximate','unknown')),
  amount_lost          numeric(14,2) CHECK (amount_lost IS NULL OR (amount_lost >= 0 AND amount_lost < 100000000)),
  currency             char(3) CHECK (currency IN ('USD','SLS','SOS','ETB','KES','EUR','GBP','AED')),
  payment_method       payment_method NOT NULL DEFAULT 'none',
  reporter_name_enc    text,                       -- optional, encrypted
  reporter_contact_enc text,                       -- optional, encrypted
  consent_version      text NOT NULL,
  consent_at           timestamptz NOT NULL,
  sensitivity          sensitivity_level NOT NULL DEFAULT 'standard',
  status               report_status NOT NULL DEFAULT 'received',
  case_id              uuid REFERENCES cases(id),
  triaged_by           uuid REFERENCES users(id),
  triaged_at           timestamptz,
  ip_hash              text,                       -- keyed hash, for abuse control only
  retention_until      date NOT NULL DEFAULT (current_date + interval '7 years'),
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_status_idx ON reports(status, created_at DESC);
CREATE INDEX reports_case_idx ON reports(case_id);
CREATE INDEX reports_desc_trgm ON reports USING gin (description gin_trgm_ops);

CREATE TABLE report_phone_numbers (
  report_id       uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  phone_number_id uuid NOT NULL REFERENCES phone_numbers(id),
  PRIMARY KEY (report_id, phone_number_id)
);
CREATE INDEX report_phone_numbers_phone_idx ON report_phone_numbers(phone_number_id);

CREATE TABLE report_accounts (
  report_id  uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES mobile_money_accounts(id),
  PRIMARY KEY (report_id, account_id)
);
CREATE INDEX report_accounts_account_idx ON report_accounts(account_id);

-- Duplicate / related-report suggestions (decision support; humans confirm).
CREATE TABLE duplicate_links (
  report_id         uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  related_report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  score             numeric(4,3) NOT NULL CHECK (score BETWEEN 0 AND 1),
  reasons           jsonb NOT NULL DEFAULT '[]',
  status            duplicate_status NOT NULL DEFAULT 'suggested',
  reviewed_by       uuid REFERENCES users(id),
  reviewed_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, related_report_id),
  CHECK (report_id <> related_report_id)
);

-- Follow-up messages a citizen sends with tracking ID + PIN.
CREATE TABLE citizen_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id  uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (length(body) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- evidence
CREATE TABLE evidence (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id         uuid REFERENCES reports(id),
  case_id           uuid REFERENCES cases(id),
  storage_key       text NOT NULL UNIQUE,          -- random name; never the original
  original_name_enc text,                          -- encrypted original filename
  mime_type         text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/ogg','audio/mp4')),
  size_bytes        integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  sha256            char(64) NOT NULL,             -- hash of the bytes as received
  stored_sha256     char(64) NOT NULL,             -- hash of the bytes as stored (after re-encode)
  sanitized         boolean NOT NULL DEFAULT false,-- images re-encoded, metadata stripped
  scan_status       scan_status NOT NULL DEFAULT 'pending',
  scan_detail       text,
  sensitivity       sensitivity_level NOT NULL DEFAULT 'standard',
  uploaded_at       timestamptz NOT NULL DEFAULT now(),
  retention_until   date NOT NULL DEFAULT (current_date + interval '7 years'),
  deleted_at        timestamptz,
  CHECK (report_id IS NOT NULL OR case_id IS NOT NULL)
);
CREATE INDEX evidence_report_idx ON evidence(report_id);
CREATE INDEX evidence_case_idx ON evidence(case_id);

-- Chain of custody: append-only, hash-chained per evidence item.
CREATE TABLE evidence_custody (
  id           bigserial PRIMARY KEY,
  evidence_id  uuid NOT NULL REFERENCES evidence(id),
  action       custody_action NOT NULL,
  actor_id     uuid REFERENCES users(id),
  at           timestamptz NOT NULL DEFAULT clock_timestamp(),
  details      jsonb NOT NULL DEFAULT '{}',
  prev_hash    char(64),
  hash         char(64) NOT NULL
);
CREATE INDEX evidence_custody_ev_idx ON evidence_custody(evidence_id, id);

-- ---------------------------------------------------------------- alerts
CREATE TABLE alerts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,80}$'),
  title_so      text NOT NULL CHECK (length(title_so) BETWEEN 3 AND 160),
  title_en      text NOT NULL CHECK (length(title_en) BETWEEN 3 AND 160),
  summary_so    text NOT NULL CHECK (length(summary_so) <= 400),
  summary_en    text NOT NULL CHECK (length(summary_en) <= 400),
  body_so       text NOT NULL CHECK (length(body_so) <= 8000),
  body_en       text NOT NULL CHECK (length(body_en) <= 8000),
  advice_so     text NOT NULL DEFAULT '',
  advice_en     text NOT NULL DEFAULT '',
  category_code char(3) REFERENCES scam_categories,
  severity      alert_severity NOT NULL DEFAULT 'warning',
  status        alert_status NOT NULL DEFAULT 'draft',
  created_by    uuid NOT NULL REFERENCES users(id),
  approved_by   uuid REFERENCES users(id),
  published_at  timestamptz,
  retracted_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- two-person rule: the approver can never be the author
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  CHECK (status <> 'published' OR (approved_by IS NOT NULL AND published_at IS NOT NULL))
);
CREATE INDEX alerts_published_idx ON alerts(published_at DESC) WHERE status = 'published';

-- ---------------------------------------------------------------- referrals
CREATE TABLE referrals (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id            uuid NOT NULL REFERENCES cases(id),
  target_institution text NOT NULL CHECK (length(target_institution) BETWEEN 2 AND 160),
  purpose            text NOT NULL CHECK (length(purpose) BETWEEN 10 AND 4000),
  legal_basis        text NOT NULL CHECK (length(legal_basis) BETWEEN 3 AND 1000),
  status             referral_status NOT NULL DEFAULT 'pending_approval',
  requested_by       uuid NOT NULL REFERENCES users(id),
  approved_by        uuid REFERENCES users(id),
  approved_at        timestamptz,
  sent_at            timestamptz,
  response_summary   text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_by IS NULL OR approved_by <> requested_by),
  CHECK (status NOT IN ('approved','sent','responded') OR approved_by IS NOT NULL)
);

-- ---------------------------------------------------------------- notifications
CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  title      text NOT NULL,
  link       text CHECK (link IS NULL OR link ~ '^/(staff|admin)/'),   -- internal links only
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications(user_id, created_at DESC);

-- ---------------------------------------------------------------- telemetry
CREATE TABLE lookup_queries (
  id          bigserial PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('phone','account','message')),
  value_hash  text NOT NULL,                       -- keyed hash, never the raw value
  ip_hash     text,
  result      public_status,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lookup_queries_at_idx ON lookup_queries(at);

CREATE TABLE security_events (
  id        bigserial PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  kind      text NOT NULL,
  severity  security_severity NOT NULL DEFAULT 'low',
  user_id   uuid REFERENCES users(id),
  ip_hash   text,
  details   jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX security_events_at_idx ON security_events(at DESC);

CREATE TABLE system_settings (
  key        text PRIMARY KEY CHECK (key ~ '^[a-z_.]{3,64}$'),
  value      jsonb NOT NULL,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- audit
CREATE TABLE audit_logs (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id    uuid REFERENCES users(id),
  actor_type  text NOT NULL CHECK (actor_type IN ('user','public','system')),
  action      text NOT NULL CHECK (action ~ '^[a-z_.]{3,64}$'),
  target_type text,
  target_id   text,
  ip_hash     text,
  details     jsonb NOT NULL DEFAULT '{}',
  prev_hash   char(64),
  hash        char(64) NOT NULL
);
CREATE INDEX audit_logs_target_idx ON audit_logs(target_type, target_id);
CREATE INDEX audit_logs_actor_idx ON audit_logs(actor_id, at DESC);

-- Hash chain for audit_logs (global chain, serialised with an advisory lock).
CREATE OR REPLACE FUNCTION trg_audit_chain() RETURNS trigger AS $$
DECLARE prev char(64);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('audit_logs_chain'));
  SELECT hash INTO prev FROM audit_logs ORDER BY id DESC LIMIT 1;
  NEW.prev_hash := prev;
  NEW.hash := encode(digest(
      coalesce(prev,'') || '|' || NEW.at::text || '|' || coalesce(NEW.actor_id::text,'') || '|' ||
      NEW.actor_type || '|' || NEW.action || '|' || coalesce(NEW.target_type,'') || '|' ||
      coalesce(NEW.target_id,'') || '|' || NEW.details::text, 'sha256'), 'hex');
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_chain BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION trg_audit_chain();

-- Hash chain for evidence custody (per evidence item).
CREATE OR REPLACE FUNCTION trg_custody_chain() RETURNS trigger AS $$
DECLARE prev char(64);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('custody:' || NEW.evidence_id::text));
  SELECT hash INTO prev FROM evidence_custody WHERE evidence_id = NEW.evidence_id ORDER BY id DESC LIMIT 1;
  NEW.prev_hash := prev;
  NEW.hash := encode(digest(
      coalesce(prev,'') || '|' || NEW.evidence_id::text || '|' || NEW.action::text || '|' ||
      coalesce(NEW.actor_id::text,'') || '|' || NEW.at::text || '|' || NEW.details::text, 'sha256'), 'hex');
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER custody_chain BEFORE INSERT ON evidence_custody FOR EACH ROW EXECUTE FUNCTION trg_custody_chain();

-- Append-only guard (blocks UPDATE/DELETE/TRUNCATE even for the table owner).
CREATE OR REPLACE FUNCTION trg_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$ LANGUAGE plpgsql;
-- Statement-level, so even a zero-row UPDATE/DELETE attempt is rejected (and logged by Postgres).
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION trg_append_only();
CREATE TRIGGER custody_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON evidence_custody FOR EACH STATEMENT EXECUTE FUNCTION trg_append_only();
CREATE TRIGGER notes_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON internal_notes FOR EACH STATEMENT EXECUTE FUNCTION trg_append_only();
CREATE TRIGGER status_hist_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON case_status_history FOR EACH STATEMENT EXECUTE FUNCTION trg_append_only();

-- Verify an audit chain segment; returns the first broken id, or NULL if intact.
CREATE OR REPLACE FUNCTION verify_audit_chain() RETURNS bigint AS $$
DECLARE r record; prev char(64) := NULL; calc char(64);
BEGIN
  FOR r IN SELECT * FROM audit_logs ORDER BY id LOOP
    calc := encode(digest(
      coalesce(prev,'') || '|' || r.at::text || '|' || coalesce(r.actor_id::text,'') || '|' ||
      r.actor_type || '|' || r.action || '|' || coalesce(r.target_type,'') || '|' ||
      coalesce(r.target_id,'') || '|' || r.details::text, 'sha256'), 'hex');
    IF r.prev_hash IS DISTINCT FROM prev OR r.hash <> calc THEN RETURN r.id; END IF;
    prev := r.hash;
  END LOOP;
  RETURN NULL;
END $$ LANGUAGE plpgsql STABLE;

-- Keyword-based category suggestion (decision support only; an officer confirms).
CREATE OR REPLACE FUNCTION suggest_scam_category(txt text)
RETURNS TABLE(code char(3), family char(2), score numeric)
LANGUAGE sql STABLE AS $$
  SELECT c.code, c.family,
         sum(c.weight) * CASE WHEN f.sensitive THEN 10 ELSE 1 END AS score
  FROM scam_keywords k
  JOIN scam_categories c ON c.code = k.code AND c.is_active
  JOIN scam_families f ON f.code = c.family
  WHERE position(k.keyword in lower(coalesce(txt,''))) > 0
  GROUP BY c.code, c.family, f.sensitive
  ORDER BY score DESC, c.code
  LIMIT 3
$$;

-- updated_at maintenance
CREATE OR REPLACE FUNCTION trg_touch() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$ LANGUAGE plpgsql;
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION trg_touch();
CREATE TRIGGER cases_touch BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION trg_touch();
CREATE TRIGGER alerts_touch BEFORE UPDATE ON alerts FOR EACH ROW EXECUTE FUNCTION trg_touch();
