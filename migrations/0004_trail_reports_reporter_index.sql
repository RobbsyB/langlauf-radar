CREATE INDEX IF NOT EXISTS trail_reports_reporter_created
  ON trail_reports (reporter_hash, created_at DESC);
