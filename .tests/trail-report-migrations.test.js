'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');

const migrationsDir = path.resolve(__dirname, '../migrations');
const migration = name => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

test('D1 report migrations preserve existing rows and accept current unverified reports with tags', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(migration('0001_trail_reports.sql'));
    db.prepare(
      `INSERT INTO trail_reports (id, area_id, condition, comment, is_gps_verified, reporter_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run('existing-report', 'rotbuehl', 'good', 'Vorhandene Meldung', 1, 'existing-hash', '2026-12-20T12:00:00.000Z');

    db.exec(migration('0002_trail_report_tags.sql'));
    const beforeRelaxingGps = db.prepare(
      `INSERT INTO trail_reports (id, area_id, condition, is_gps_verified, reporter_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    assert.throws(
      () => beforeRelaxingGps.run('unverified-before', 'rotbuehl', 'good', 0, 'before-hash', '2026-12-20T12:01:00.000Z'),
      /CHECK constraint failed/
    );

    db.exec(migration('0003_allow_unverified_reports.sql'));

    const preserved = { ...db.prepare('SELECT id, tags_json, is_gps_verified FROM trail_reports WHERE id = ?').get('existing-report') };
    assert.deepEqual(preserved, { id: 'existing-report', tags_json: '[]', is_gps_verified: 1 });

    db.prepare(
      `INSERT INTO trail_reports (id, area_id, condition, comment, tags_json, is_gps_verified, reporter_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('new-report', 'rotbuehl', 'good', 'Ohne GPS', '["classic"]', 0, 'new-hash', '2026-12-20T12:02:00.000Z');

    const inserted = { ...db.prepare('SELECT id, comment, tags_json, is_gps_verified FROM trail_reports WHERE id = ?').get('new-report') };
    assert.deepEqual(inserted, { id: 'new-report', comment: 'Ohne GPS', tags_json: '["classic"]', is_gps_verified: 0 });
    const indexNames = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'trail_reports'").all().map(row => row.name);
    assert.ok(indexNames.includes('trail_reports_area_created'));
    assert.ok(indexNames.includes('trail_reports_rate_limit'));
  } finally {
    db.close();
  }
});

test('global reporter limit uses a reporter-first index for current and legacy hashes', () => {
  const db = new DatabaseSync(':memory:');
  try {
    for (const name of fs.readdirSync(migrationsDir).filter(name => name.endsWith('.sql')).sort()) db.exec(migration(name));
    const insert = db.prepare(`INSERT INTO trail_reports (id, area_id, condition, reporter_hash, created_at) VALUES (?, ?, 'good', ?, ?)`);
    for (let i = 0; i < 500; i++) insert.run(`other-${i}`, `area-${i % 10}`, `other-${i}`, '2026-12-26T12:00:00Z');
    ['current', 'previous', 'legacy-current', 'legacy-previous'].forEach((hash, i) => insert.run(`match-${i}`, `area-${i}`, hash, '2026-12-26T12:00:00Z'));
    insert.run('old', 'area-1', 'current', '2026-12-20T12:00:00Z');
    const sql = 'SELECT COUNT(*) AS count FROM trail_reports WHERE created_at > ? AND reporter_hash IN (?, ?, ?, ?)';
    const params = ['2026-12-25T00:00:00Z', 'current', 'previous', 'legacy-current', 'legacy-previous'];
    assert.equal(db.prepare(sql).get(...params).count, 4);
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map(row => row.detail).join(' ');
    assert.match(plan, /SEARCH trail_reports USING COVERING INDEX trail_reports_reporter_created/);
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'trail_reports_rate_limit'").get());
  } finally {
    db.close();
  }
});
