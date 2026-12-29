PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','staff')),
  active INTEGER NOT NULL DEFAULT 1, must_change_password INTEGER NOT NULL DEFAULT 1,
  session_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS patient_profiles (
  id TEXT PRIMARY KEY, patient_name TEXT NOT NULL, phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL, patient_location TEXT DEFAULT '', birthday TEXT,
  anniversary TEXT, marketing_consent INTEGER NOT NULL DEFAULT 0, consent_at TEXT,
  consent_source TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  archived_at TEXT, archived_by TEXT, archive_reason TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON patient_profiles(normalized_phone);
CREATE INDEX IF NOT EXISTS idx_profiles_archived_phone ON patient_profiles(archived_at,normalized_phone);
CREATE INDEX IF NOT EXISTS idx_profiles_birthday ON patient_profiles(birthday);
CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY, profile_id TEXT, patient_name TEXT NOT NULL, phone TEXT NOT NULL, visit_date TEXT NOT NULL,
  purpose TEXT NOT NULL, branch TEXT NOT NULL, patient_location TEXT DEFAULT '',
  appointment_date TEXT, follow_up_date TEXT, follow_up_status TEXT NOT NULL DEFAULT 'Not needed',
  short_note TEXT DEFAULT '', created_by TEXT NOT NULL, created_by_name TEXT NOT NULL, created_at TEXT NOT NULL,
  archived_at TEXT, archived_by TEXT, archive_reason TEXT DEFAULT '',
  FOREIGN KEY(created_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_patients_visit_date ON patients(visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_followup ON patients(follow_up_status);
CREATE INDEX IF NOT EXISTS idx_patients_profile_id ON patients(profile_id);
CREATE INDEX IF NOT EXISTS idx_patients_archived_visit ON patients(archived_at,visit_date DESC);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY, profile_id TEXT, patient_name TEXT NOT NULL, phone TEXT NOT NULL,
  appointment_date TEXT NOT NULL, appointment_time TEXT DEFAULT '', branch TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Scheduled', note TEXT DEFAULT '', created_by TEXT,
  created_by_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date,status);
CREATE INDEX IF NOT EXISTS idx_appointments_profile ON appointments(profile_id);
CREATE TABLE IF NOT EXISTS reception_tasks (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, details TEXT DEFAULT '', due_date TEXT,
  status TEXT NOT NULL DEFAULT 'Open', assigned_to TEXT, created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON reception_tasks(status,due_date);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL,
  media_asset_id TEXT, target_mode TEXT NOT NULL, recipient_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft', created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL, created_at TEXT NOT NULL, launched_at TEXT
);
CREATE TABLE IF NOT EXISTS campaign_recipients (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, profile_id TEXT, phone TEXT NOT NULL,
  patient_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Prepared', error TEXT DEFAULT '', created_at TEXT NOT NULL,
  FOREIGN KEY(campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_campaign ON campaign_recipients(campaign_id);
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY, file_name TEXT NOT NULL, object_key TEXT NOT NULL,
  mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, category TEXT NOT NULL DEFAULT 'General',
  uploaded_by TEXT NOT NULL, uploaded_by_name TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, user_id TEXT, user_name TEXT NOT NULL, action TEXT NOT NULL,
  entity_type TEXT NOT NULL, entity_id TEXT DEFAULT '', details TEXT DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);


CREATE TABLE IF NOT EXISTS public_appointment_requests (
  id TEXT PRIMARY KEY,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  treatment TEXT NOT NULL DEFAULT 'General enquiry',
  branch TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT DEFAULT '',
  note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_public_requests_status_created
ON public_appointment_requests(status, created_at DESC);
