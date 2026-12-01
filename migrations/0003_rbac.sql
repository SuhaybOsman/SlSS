-- Migration 0003: roles, permissions and the runtime database role.
-- Reference data only (no people). Staff accounts are created by an administrator.

INSERT INTO permissions (code, description) VALUES
 ('report.read',            'Read the incoming report queue'),
 ('report.triage',          'Triage reports: classify, link to a case, mark duplicate or reject'),
 ('case.create',            'Create a case'),
 ('case.read.assigned',     'Read cases the user is assigned to'),
 ('case.read.all',          'Read all non-sensitive cases (supervision)'),
 ('case.read.sensitive',    'Read sensitive (F7) cases the user is assigned to or supervises'),
 ('case.assign',            'Assign and unassign investigators'),
 ('case.update',            'Change status, priority and classification of an accessible case'),
 ('case.note',              'Add internal notes to an accessible case'),
 ('evidence.view',          'View evidence metadata and previews in an accessible case'),
 ('evidence.download',      'Download evidence files (logged in chain of custody)'),
 ('duplicate.review',       'Confirm or reject duplicate suggestions'),
 ('referral.create',        'Draft an institutional referral'),
 ('referral.approve',       'Approve a referral (second person)'),
 ('alert.draft',            'Draft public alerts'),
 ('alert.approve',          'Approve and publish public alerts (second person)'),
 ('identifier.publish',     'Set the public status of a phone number or account'),
 ('intel.read',             'Read de-identified analytics and trends'),
 ('user.manage',            'Create, lock and unlock staff accounts'),
 ('role.manage',            'Change role assignments and role permissions'),
 ('category.manage',        'Manage scam categories and keywords'),
 ('settings.manage',        'Change system configuration'),
 ('audit.read',             'Read audit logs'),
 ('security.read',          'Read security events and system health');

INSERT INTO roles (code, name, description, privileged) VALUES
 ('investigator', 'Investigator',   'CID / cyber-crime investigator. Works assigned cases only.', true),
 ('supervisor',   'Supervisor',     'Assigns cases, approves referrals and alerts, oversees the queue.', true),
 ('analyst',      'Analyst',        'Trends, drafts public alerts, proposes taxonomy changes. No case content.', true),
 ('admin',        'Administrator',  'Users, roles, configuration. No access to case content (separation of duties).', true),
 ('auditor',      'Auditor',        'Read-only access to audit logs and statistics. No case content.', true),
 ('vault_investigator', 'Sensitive-case investigator', 'Cleared to work sensitive (F7) cases they are assigned to. Held together with investigator.', true);

INSERT INTO role_permissions (role_code, permission_code) VALUES
 ('investigator','report.read'), ('investigator','report.triage'), ('investigator','case.create'),
 ('investigator','case.read.assigned'), ('investigator','case.update'), ('investigator','case.note'),
 ('investigator','evidence.view'), ('investigator','evidence.download'), ('investigator','duplicate.review'),
 ('investigator','referral.create'), ('investigator','intel.read'),

 ('supervisor','report.read'), ('supervisor','report.triage'), ('supervisor','case.create'),
 ('supervisor','case.read.assigned'), ('supervisor','case.read.all'), ('supervisor','case.read.sensitive'),
 ('supervisor','case.assign'), ('supervisor','case.update'), ('supervisor','case.note'),
 ('supervisor','evidence.view'), ('supervisor','evidence.download'), ('supervisor','duplicate.review'),
 ('supervisor','referral.create'), ('supervisor','referral.approve'),
 ('supervisor','alert.draft'), ('supervisor','alert.approve'), ('supervisor','identifier.publish'),
 ('supervisor','intel.read'),

 ('analyst','intel.read'), ('analyst','alert.draft'),

 ('admin','user.manage'), ('admin','role.manage'), ('admin','category.manage'),
 ('admin','settings.manage'), ('admin','audit.read'), ('admin','security.read'),

 ('auditor','audit.read'), ('auditor','security.read'), ('auditor','intel.read'),

 ('vault_investigator','case.read.sensitive');

INSERT INTO system_settings (key, value) VALUES
 ('report.max_files',          '5'),
 ('report.max_file_mb',        '10'),
 ('session.idle_minutes',      '15'),
 ('session.absolute_hours',    '8'),
 ('lookup.hourly_limit',       '30'),
 ('maintenance.public_banner', '""');

-- Runtime role: the web app connects as a member of slss_app, never as the owner.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'slss_app') THEN
    CREATE ROLE slss_app NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO slss_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO slss_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO slss_app;
-- Append-only tables: insert + select only.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs, evidence_custody, internal_notes, case_status_history FROM slss_app;
-- Reference data the app must not rewrite at runtime except through admin services.
REVOKE DELETE ON roles, permissions FROM slss_app;
GRANT EXECUTE ON FUNCTION suggest_scam_category(text), verify_audit_chain() TO slss_app;
