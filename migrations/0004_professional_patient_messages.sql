-- Legacy additive migration: add patient profile archiving and message refinements.
-- Run once only when the listed columns and indexes are not already present.
-- All changes are additive; existing profiles, visits, messages and staff are preserved.
ALTER TABLE patient_profiles ADD COLUMN archived_at TEXT;
ALTER TABLE patient_profiles ADD COLUMN archived_by TEXT;
ALTER TABLE patient_profiles ADD COLUMN archive_reason TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_profiles_archived_phone ON patient_profiles(archived_at, normalized_phone);

-- Upgrade the existing feedback template so it can use the branch-specific review link.
UPDATE messages
SET body = body || char(10) || char(10) || 'We would appreciate your honest feedback: {reviewLink}'
WHERE lower(title) LIKE '%feedback%'
  AND instr(body, '{reviewLink}') = 0;

-- Ensure the new review-request template is present without duplicating it.
INSERT INTO messages(id,title,body,active,created_at)
SELECT 'default-google-review-request-v2-1', 'Google review request',
       'Dear {name}, thank you for visiting Saviour Ayush Hospital. We value your feedback. Please share your honest experience here: {reviewLink}. Thank you. 🙏',
       1, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM messages WHERE lower(title) = 'google review request');
