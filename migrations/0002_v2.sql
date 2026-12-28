-- Legacy additive migration: introduce patient profiles.
-- Run ONCE against the existing V1.1 database. It preserves all existing users,
-- settings, messages and patient visit rows. Historic visits are given separate
-- profiles; matching phone numbers are intentionally NOT merged automatically.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS patient_profiles (
  id TEXT PRIMARY KEY,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  patient_location TEXT DEFAULT '',
  birthday TEXT,
  anniversary TEXT,
  marketing_consent INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT,
  consent_source TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON patient_profiles(normalized_phone);
CREATE INDEX IF NOT EXISTS idx_profiles_birthday ON patient_profiles(birthday);

ALTER TABLE patients ADD COLUMN profile_id TEXT;

-- Create one distinct profile per old visit to avoid incorrectly merging family members.
INSERT OR IGNORE INTO patient_profiles
  (id,patient_name,phone,normalized_phone,patient_location,marketing_consent,created_at,updated_at)
WITH cleaned AS (
  SELECT id,patient_name,phone,COALESCE(patient_location,'') AS patient_location,created_at,
    replace(replace(replace(replace(replace(phone,'+',''),' ',''),'-',''),'(',''),')','') AS digits
  FROM patients
)
SELECT id,patient_name,phone,
  CASE WHEN length(digits)=10 THEN '91'||digits ELSE digits END,
  patient_location,0,created_at,created_at
FROM cleaned;
UPDATE patients SET profile_id=id WHERE profile_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_patients_profile_id ON patients(profile_id);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY, profile_id TEXT, patient_name TEXT NOT NULL, phone TEXT NOT NULL,
  appointment_date TEXT NOT NULL, appointment_time TEXT DEFAULT '', branch TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Scheduled', note TEXT DEFAULT '',
  created_by TEXT, created_by_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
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

-- Seed profile links for older installations that already had data.
INSERT OR IGNORE INTO settings(key,value,updated_at) VALUES('v2_migration','0002_v2',datetime('now'));
