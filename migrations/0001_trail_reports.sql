CREATE TABLE IF NOT EXISTS trail_reports (
  id TEXT PRIMARY KEY NOT NULL,
  area_id TEXT NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('freshly_groomed', 'good', 'icy_poor', 'closed')),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 140),
  is_gps_verified INTEGER NOT NULL CHECK (is_gps_verified = 1),
  reporter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS trail_reports_area_created
  ON trail_reports (area_id, created_at DESC);

CREATE INDEX IF NOT EXISTS trail_reports_rate_limit
  ON trail_reports (area_id, reporter_hash, created_at DESC);
