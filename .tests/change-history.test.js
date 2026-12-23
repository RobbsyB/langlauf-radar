'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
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

