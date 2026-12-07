-- SANG Mobile 1.1.0: duty and patrol schedule
CREATE TABLE IF NOT EXISTS service_shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  shift_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES personnel_accounts(id)
);

CREATE TABLE IF NOT EXISTS service_shift_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shift_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'on_duty', 'completed')),
  checked_in_at TEXT,
  checked_out_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (shift_id, account_id),
  FOREIGN KEY (shift_id) REFERENCES service_shifts(id) ON DELETE CASCADE,
  FOREIGN KEY (account_id) REFERENCES personnel_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_service_shifts_date
  ON service_shifts(shift_date, start_time);

CREATE INDEX IF NOT EXISTS idx_service_assignments_account
  ON service_shift_assignments(account_id, status);
