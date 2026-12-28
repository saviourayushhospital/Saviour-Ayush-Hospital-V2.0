-- Legacy additive migration: add reversible visit archiving metadata.
-- Run once only when upgrading a database that does not already have these columns.
-- This is additive: it does not delete or rewrite patient visits or user accounts.
ALTER TABLE patients ADD COLUMN archived_at TEXT;
ALTER TABLE patients ADD COLUMN archived_by TEXT;
ALTER TABLE patients ADD COLUMN archive_reason TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_patients_archived_visit ON patients(archived_at,visit_date DESC);
