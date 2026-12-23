'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  deriveStatusEvents,
  mergeHistory,
  runUpdateChangeHistory
} = require('../scripts/update-change-history');

function resort(id, availability, status, extra = {}) {
  return {
    id,
    availability,
    status,
    details: 'Details are deliberately not part of status change detection.',
    updated: '22.12.2026, 12:00 Uhr',
    checkedAt: '2026-12-22T12:05:00Z',
    sourceName: 'Loipenbericht',
    sourceUrl: 'https://example.test/loipen',
    sourceTier: 1,
    ...extra
  };
}

function snapshot(...loipen) {
  return { loipen };
}

function git(root, args, extra = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...extra }
  }).trim();
}

function makeGitFixture(initialSnapshot) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-history-'));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.name', 'History Test']);
  git(root, ['config', 'user.email', 'history-test@example.test']);
  fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(initialSnapshot, null, 2)}\n`);
  git(root, ['add', 'data.json']);
  git(root, ['commit', '-m', 'Initial status'], {
    GIT_AUTHOR_DATE: '2026-12-19T22:00:00Z',
    GIT_COMMITTER_DATE: '2026-12-19T22:00:00Z'
  });
  return root;
}

test('records only a real availability or status transition', () => {
  const previous = snapshot(resort('example', 'partial', 'Teilweise geöffnet'));
  const current = snapshot(resort('example', 'open', 'Gespurt', {
    details: 'Updated detailed trail wording.',
    checkedAt: '2026-12-22T13:05:00Z'
  }));

  const events = deriveStatusEvents(previous, current, {
    sourceRevision: 'revision-1',
    detectedAt: new Date('2026-12-22T13:10:00Z')
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].resortId, 'example');
  assert.equal(events[0].changeType, 'status-changed');
  assert.equal(events[0].summary, 'Status geändert: Teilweise geöffnet → Gespurt.');
  assert.equal(events[0].detectedAtDisplay, '22.12.2026, 14:10 Uhr');
  assert.equal(events[0].sourceName, 'Loipenbericht');
});

test('ignores check times, source dates, and details-only wording changes', () => {
  const previous = snapshot(resort('example', 'partial', 'Teilweise geöffnet'));
  const current = snapshot(resort('example', 'partial', 'Teilweise geöffnet', {
    details: 'The report text was rewritten without changing the displayed status.',
    checkedAt: '2026-12-22T13:05:00Z',
    updated: '22.12.2026, 13:00 Uhr'
  }));

  assert.deepEqual(deriveStatusEvents(previous, current, {
    sourceRevision: 'revision-2',
    detectedAt: new Date('2026-12-22T13:10:00Z')
  }), []);
});

test('ignores status wording changes when the availability group stays the same', () => {
  const previous = snapshot(resort('example', 'partial', 'Teilweise geöffnet'));
  const current = snapshot(resort('example', 'partial', 'Teilweise geöffnet / gespurt'));

  assert.deepEqual(deriveStatusEvents(previous, current, {
    sourceRevision: 'revision-wording',
    detectedAt: new Date('2026-12-22T13:10:00Z')
  }), []);
});

test('ignores newly added resorts until they have an earlier status to compare', () => {
  const previous = snapshot(resort('existing', 'open', 'Gespurt'));
  const current = snapshot(resort('existing', 'open', 'Gespurt'), resort('new', 'open', 'Gespurt'));

  assert.deepEqual(deriveStatusEvents(previous, current, {
    sourceRevision: 'revision-3',
    detectedAt: new Date('2026-12-22T13:10:00Z')
  }), []);
});

test('does not record a current-season report being reset to Kein Saison-Update', () => {
  const previous = snapshot(resort('rusel', 'closed', 'Geschlossen', {
    updated: '',
    checkedAt: '2026-12-22T17:52:53Z'
  }));
  const current = snapshot(resort('rusel', 'unknown', 'Kein Saison-Update', {
    sourceTier: null,
    checkedAt: undefined
  }));

  assert.deepEqual(deriveStatusEvents(previous, current, {
    sourceRevision: 'same-season-regression',
    detectedAt: new Date('2026-12-23T10:27:35Z')
  }), []);
});

test('allows an unknown placeholder after the prior winter season has ended', () => {
  const previous = snapshot(resort('rusel', 'closed', 'Geschlossen', {
    updated: '15.02.2026, 12:00 Uhr',
    checkedAt: '2026-02-15T11:00:00Z'
  }));
  const current = snapshot(resort('rusel', 'unknown', 'Kein Saison-Update', { sourceTier: null }));

  assert.equal(deriveStatusEvents(previous, current, {
    sourceRevision: 'new-season-placeholder',
    detectedAt: new Date('2026-12-23T10:27:35Z')
  }).length, 1);
});

test('retains the 72-hour window, sorts newest first, and deduplicates event IDs', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const oldEvent = { id: 'expired', detectedAt: '2026-12-19T11:59:59Z' };
  const retainedEvent = { id: 'retained', detectedAt: '2026-12-22T10:00:00Z' };
  const duplicate = { id: 'retained', detectedAt: '2026-12-22T10:00:00Z' };
  const newEvent = { id: 'new', detectedAt: '2026-12-22T11:30:00Z' };

  const result = mergeHistory({ version: 1, events: [oldEvent, retainedEvent] }, [duplicate, newEvent], { now });

  assert.equal(result.addedCount, 1);
  assert.equal(result.prunedCount, 1);
  assert.deepEqual(result.document.events.map(event => event.id), ['new', 'retained']);
});

test('dry-run does not write history and repeated runs do not duplicate events', () => {
  const root = makeGitFixture(snapshot(resort('example', 'partial', 'Teilweise geöffnet')));
  try {
    fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(snapshot(resort('example', 'closed', 'Geschlossen')), null, 2)}\n`);
    const now = new Date('2026-12-22T13:10:00Z');

    const preview = runUpdateChangeHistory({ root, now, dryRun: true });
    assert.equal(preview.addedCount, 1);
    assert.equal(fs.existsSync(path.join(root, 'changes.json')), false);

    const firstRun = runUpdateChangeHistory({ root, now });
    const secondRun = runUpdateChangeHistory({ root, now: new Date(now.getTime() + 60_000) });
    const savedHistory = JSON.parse(fs.readFileSync(path.join(root, 'changes.json'), 'utf8'));
    assert.equal(firstRun.addedCount, 1);
    assert.equal(secondRun.addedCount, 0);
    assert.equal(savedHistory.events.length, 1);
    assert.equal(savedHistory.events[0].summary, 'Status geändert: Teilweise geöffnet → Geschlossen.');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('backfill derives status events from recent committed data revisions', () => {
  const root = makeGitFixture(snapshot(resort('example', 'open', 'Gespurt')));
  try {
    fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(snapshot(resort('example', 'closed', 'Geschlossen')), null, 2)}\n`);
    git(root, ['add', 'data.json']);
    git(root, ['commit', '-m', 'Close status'], {
      GIT_AUTHOR_DATE: '2026-12-21T12:00:00Z',
      GIT_COMMITTER_DATE: '2026-12-21T12:00:00Z'
    });

    fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(snapshot(resort('example', 'partial', 'Teilweise geöffnet')), null, 2)}\n`);
    git(root, ['add', 'data.json']);
    git(root, ['commit', '-m', 'Partial status'], {
      GIT_AUTHOR_DATE: '2026-12-22T11:00:00Z',
      GIT_COMMITTER_DATE: '2026-12-22T11:00:00Z'
    });

    const result = runUpdateChangeHistory({
      root,
      now: new Date('2026-12-23T01:00:00Z'),
      backfill: true,
      dryRun: true
    });

    assert.equal(result.addedCount, 2);
    assert.deepEqual(result.events.map(event => event.summary), [
      'Status geändert: Gespurt → Geschlossen.',
      'Status geändert: Geschlossen → Teilweise geöffnet.'
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects malformed resort snapshots instead of recording partial events', () => {
  const valid = snapshot(resort('example', 'open', 'Gespurt'));
  const options = { sourceRevision: 'invalid-input', detectedAt: new Date('2026-12-22T13:10:00Z') };

  assert.throws(() => deriveStatusEvents(null, valid, options), /previous data must contain a loipen array/);
  assert.throws(() => deriveStatusEvents(snapshot({ id: '' }), valid, options), /previous data contains a resort without an id/);
  assert.throws(() => deriveStatusEvents(snapshot(resort('example', 'open', 'Gespurt'), resort('example', 'open', 'Gespurt')), valid, options), /duplicate resort id: example/);
  assert.throws(() => deriveStatusEvents(snapshot(resort('example', 'paused', 'Gespurt')), valid, options), /invalid availability for example/);
  assert.throws(() => deriveStatusEvents(snapshot(resort('example', 'open', '  ')), valid, options), /has no status for example/);
});

test('rejects unsupported history formats and malformed saved event timestamps', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  assert.throws(() => mergeHistory({ version: 2, events: [] }, [], { now }), /must use version 1/);
  assert.throws(() => mergeHistory({ version: 1, events: {} }, [], { now }), /must use version 1/);
  assert.throws(() => mergeHistory({ version: 1, events: [null] }, [], { now }), /without id or detectedAt/);
  assert.throws(() => mergeHistory({ version: 1, events: [{ id: 'bad-date', detectedAt: 'yesterday' }] }, [], { now }), /invalid detectedAt for bad-date/);
});

test('keeps events exactly at the 72-hour cutoff and five-minute future limit', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const result = mergeHistory({ version: 1, events: [
    { id: 'cutoff', detectedAt: '2026-12-19T12:00:00.000Z' },
    { id: 'future-limit', detectedAt: '2026-12-22T12:05:00.000Z' },
    { id: 'too-old', detectedAt: '2026-12-19T11:59:59.999Z' },
    { id: 'too-far-ahead', detectedAt: '2026-12-22T12:05:00.001Z' }
  ] }, [], { now });

  assert.deepEqual(result.document.events.map(event => event.id), ['future-limit', 'cutoff']);
  assert.equal(result.prunedCount, 2);
});

test('rejects invalid update options, missing data, and unknown base revisions', () => {
  assert.throws(() => runUpdateChangeHistory({ now: new Date('invalid') }), /now must be a valid Date/);
  assert.throws(() => runUpdateChangeHistory({ windowHours: 0 }), /windowHours must be positive/);

  const root = makeGitFixture(snapshot(resort('example', 'open', 'Gespurt')));
  try {
    assert.throws(() => runUpdateChangeHistory({ root, baseRef: 'missing-revision' }), /Needed a single revision/);
    fs.rmSync(path.join(root, 'data.json'));
    assert.throws(() => runUpdateChangeHistory({ root }), /data.json/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reports malformed data and history JSON without writing a partial history', () => {
  const root = makeGitFixture(snapshot(resort('example', 'open', 'Gespurt')));
  const historyPath = path.join(root, 'changes.json');
  try {
    fs.writeFileSync(path.join(root, 'data.json'), '{broken');
    assert.throws(() => runUpdateChangeHistory({ root }), /data.json is not valid JSON/);

    fs.writeFileSync(path.join(root, 'data.json'), `${JSON.stringify(snapshot(resort('example', 'open', 'Gespurt')))}\n`);
    fs.writeFileSync(historyPath, '{broken');
    assert.throws(() => runUpdateChangeHistory({ root }), /changes.json is not valid JSON/);
    assert.equal(fs.readFileSync(historyPath, 'utf8'), '{broken');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CLI reports invalid options clearly and exits unsuccessfully', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts/update-change-history.js'), '--unknown'], {
    encoding: 'utf8'
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Change history update failed: Unknown argument: --unknown/);
});

