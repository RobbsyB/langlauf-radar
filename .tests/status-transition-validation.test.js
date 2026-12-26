'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { runValidation } = require('../scripts/validate-status-transitions');
const { hasCurrentSeasonStatus, parseStatusTimestamp, skiSeasonKey, validateStatusTransitions } = require('../scripts/status-transition-logic');

function item(id, availability, extra = {}) {
  return { id, availability, status: availability === 'unknown' ? 'Kein Saison-Update' : 'Geschlossen', ...extra };
}

function snapshot(...loipen) { return { loipen }; }

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function makeGitFixture(data) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'status-transition-'));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.name', 'Transition Test']);
  git(root, ['config', 'user.email', 'transition-test@example.test']);
  fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(data, null, 2)}\n`);
  git(root, ['add', 'data.json']);
  git(root, ['commit', '-m', 'Initial data']);
  return root;
}

test('parses German report dates and ISO check timestamps for winter season checks', () => {
  assert.equal(parseStatusTimestamp('22.12.2026, 18:52 Uhr'), Date.parse('2026-12-22T18:52:00Z'));
  assert.equal(parseStatusTimestamp('15.02.2026'), Date.parse('2026-02-15T00:00:00Z'));
  assert.equal(parseStatusTimestamp('2026-12-22T17:52:53Z'), Date.parse('2026-12-22T17:52:53Z'));
  assert.equal(parseStatusTimestamp('31.02.2026'), null);
  assert.equal(skiSeasonKey(Date.parse('2026-06-30T21:30:00Z')), 2025);
  assert.equal(skiSeasonKey(Date.parse('2026-07-01T01:00:00Z')), 2026);
});

test('recognizes dated and undated current-season statuses conservatively', () => {
  const now = new Date('2026-12-23T10:27:35Z');
  assert.equal(hasCurrentSeasonStatus(item('dated', 'closed', { updated: '22.12.2026, 18:52 Uhr' }), now), true);
  assert.equal(hasCurrentSeasonStatus(item('live', 'closed', { updated: '', checkedAt: '2026-12-22T17:52:53Z' }), now), true);
  assert.equal(hasCurrentSeasonStatus(item('old-season', 'closed', { updated: '15.02.2026, 12:00 Uhr' }), now), false);
  assert.equal(hasCurrentSeasonStatus(item('no-provenance', 'closed'), now), true);
});

test('blocks a current-season known status from becoming Kein Saison-Update', () => {
  const previous = snapshot(item('rusel', 'closed', {
    status: 'Geschlossen', sourceTier: 1, updated: '', checkedAt: '2026-12-22T17:52:53Z'
  }));
  const current = snapshot(item('rusel', 'unknown'));

  assert.deepEqual(validateStatusTransitions(previous, current, new Date('2026-12-23T10:27:35Z')), [
    'rusel: cannot replace current-season status "Geschlossen" with "Kein Saison-Update"'
  ]);
});

test('allows an old-season status to be cleared and allows normal status changes', () => {
  const now = new Date('2026-12-23T10:27:35Z');
  assert.deepEqual(validateStatusTransitions(
    snapshot(item('old', 'closed', { updated: '15.02.2026, 12:00 Uhr' })),
    snapshot(item('old', 'unknown')),
    now
  ), []);
  assert.deepEqual(validateStatusTransitions(
    snapshot(item('same', 'closed', { updated: '22.12.2026, 18:52 Uhr' })),
    snapshot(item('same', 'open', { updated: '23.12.2026, 10:00 Uhr' })),
    now
  ), []);
});

test('allows an old-season single-digit-hour report to be cleared', () => {
  const previous = snapshot(item('old', 'closed', { updated: '26.12.2026, 9:05 Uhr' }));
  assert.deepEqual(validateStatusTransitions(previous, snapshot(item('old', 'unknown')), new Date('2027-08-01T10:00:00Z')), []);
});

test('fails closed when a known status has no trustworthy date', () => {
  const previous = snapshot(item('missing-evidence', 'closed'));
  const current = snapshot(item('missing-evidence', 'unknown'));
  assert.equal(validateStatusTransitions(previous, current, new Date('2026-12-23T10:27:35Z')).length, 1);
});

test('CLI validator compares a worktree snapshot with its requested base revision', () => {
  const root = makeGitFixture(snapshot(item('rusel', 'closed', {
    status: 'Geschlossen', sourceTier: 1, updated: '', checkedAt: '2026-12-22T17:52:53Z'
  })));
  try {
    fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(snapshot(item('rusel', 'unknown')), null, 2)}\n`);
    assert.deepEqual(runValidation({ root, baseRef: 'HEAD', now: new Date('2026-12-23T10:27:35Z') }), [
      'rusel: cannot replace current-season status "Geschlossen" with "Kein Saison-Update"'
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
