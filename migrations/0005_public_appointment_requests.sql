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
