ALTER TABLE trail_reports RENAME TO trail_reports_gps_required;

CREATE TABLE trail_reports (
  id TEXT PRIMARY KEY NOT NULL,
  area_id TEXT NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('freshly_groomed', 'good', 'icy_poor', 'closed')),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 140),
  is_gps_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_gps_verified IN (0, 1)),
  reporter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags_json))
);

INSERT INTO trail_reports (id, area_id, condition, comment, is_gps_verified, reporter_hash, created_at, tags_json)
SELECT id, area_id, condition, comment, is_gps_verified, reporter_hash, created_at, tags_json
  FROM trail_reports_gps_required;

DROP TABLE trail_reports_gps_required;

CREATE INDEX trail_reports_area_created
  ON trail_reports (area_id, created_at DESC);

CREATE INDEX trail_reports_rate_limit
  ON trail_reports (area_id, reporter_hash, created_at DESC);