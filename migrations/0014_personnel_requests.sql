PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS personnel_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES personnel_accounts(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('leave','transfer','promotion','dismissal','other')),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 3 AND 120),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 10 AND 3000),
  desired_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note TEXT,
  reviewed_by INTEGER REFERENCES personnel_accounts(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_personnel_requests_account
  ON personnel_requests(account_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_personnel_requests_status
  ON personnel_requests(status, created_at DESC, id DESC);
