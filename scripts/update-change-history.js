'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { hasCurrentSeasonStatus } = require('./status-transition-logic');

const HISTORY_VERSION = 1;
const DEFAULT_WINDOW_HOURS = 72;
const ALLOWED_AVAILABILITY = new Set(['open', 'partial', 'closed', 'unknown']);
const AVAILABILITY_LABEL = {
  open: 'Geöffnet',
  partial: 'Teilweise geöffnet',
  closed: 'Geschlossen',
  unknown: 'Kein Saison-Update'
};

function normalizedText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function berlinTimestamp(date) {
  const parts = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const part = type => parts.find(entry => entry.type === type)?.value || '';
  return `${part('day')}.${part('month')}.${part('year')}, ${part('hour')}:${part('minute')} Uhr`;
}

function resortsById(snapshot, label) {
  if (!snapshot || !Array.isArray(snapshot.loipen)) {
    throw new Error(`${label} must contain a loipen array`);
  }

  const resorts = new Map();
  for (const resort of snapshot.loipen) {
    if (!resort || typeof resort.id !== 'string' || !resort.id.trim()) {
      throw new Error(`${label} contains a resort without an id`);
    }
    if (resorts.has(resort.id)) throw new Error(`${label} contains duplicate resort id: ${resort.id}`);
    if (!ALLOWED_AVAILABILITY.has(resort.availability)) {
      throw new Error(`${label} has invalid availability for ${resort.id}`);
    }
    if (typeof resort.status !== 'string' || !resort.status.trim()) {
      throw new Error(`${label} has no status for ${resort.id}`);
    }
    resorts.set(resort.id, resort);
  }
  return resorts;
}

function statusLabel(resort) {
  return normalizedText(resort.status) || AVAILABILITY_LABEL[resort.availability];
}

function statusSignature(resort) {
  return resort.availability;
}

function stableEventId(sourceRevision, resortId, previous, current) {
  const content = [
    sourceRevision,
    resortId,
    previous.availability,
    normalizedText(previous.status).toLocaleLowerCase('de-DE'),
    current.availability,
    normalizedText(current.status).toLocaleLowerCase('de-DE')
  ].join('\0');
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 24);
}

function createStatusEvent(resortId, previous, current, { sourceRevision, detectedAt }) {
  const oldStatus = statusLabel(previous);
  const newStatus = statusLabel(current);
  const onlyAvailabilityChanged =
    normalizedText(previous.status).toLocaleLowerCase('de-DE') === normalizedText(current.status).toLocaleLowerCase('de-DE');

  return {
    id: stableEventId(sourceRevision, resortId, previous, current),
    resortId,
    changeType: 'status-changed',
    detectedAt: detectedAt.toISOString(),
    detectedAtDisplay: berlinTimestamp(detectedAt),
    summary: onlyAvailabilityChanged
      ? `Verfügbarkeit geändert: ${AVAILABILITY_LABEL[previous.availability]} → ${AVAILABILITY_LABEL[current.availability]}.`
      : `Status geändert: ${oldStatus} → ${newStatus}.`,
    previous: { availability: previous.availability, status: previous.status },
    current: { availability: current.availability, status: current.status },
    sourceName: typeof current.sourceName === 'string' ? current.sourceName : '',
    sourceUrl: typeof current.sourceUrl === 'string' ? current.sourceUrl : '',
    sourceTier: current.sourceTier === 1 || current.sourceTier === 2 ? current.sourceTier : null
  };
}

function deriveStatusEvents(previousSnapshot, currentSnapshot, options) {
  const previous = resortsById(previousSnapshot, 'previous data');
  const current = resortsById(currentSnapshot, 'current data');
  const events = [];

  for (const [resortId, currentResort] of current) {
    const previousResort = previous.get(resortId);
    if (!previousResort || statusSignature(previousResort) === statusSignature(currentResort)) continue;
    if (currentResort.availability === 'unknown' && hasCurrentSeasonStatus(previousResort, options.detectedAt)) continue;
    events.push(createStatusEvent(resortId, previousResort, currentResort, options));
  }
  return events;
}

function emptyHistory() {
  return { version: HISTORY_VERSION, windowHours: DEFAULT_WINDOW_HOURS, events: [] };
}

function mergeHistory(existingHistory, newEvents, { now, windowHours = DEFAULT_WINDOW_HOURS }) {
  const history = existingHistory || emptyHistory();
  if (history.version !== HISTORY_VERSION || !Array.isArray(history.events)) {
    throw new Error(`changes.json must use version ${HISTORY_VERSION} and contain an events array`);
  }

  const cutoff = now.getTime() - windowHours * 60 * 60 * 1000;
  const futureLimit = now.getTime() + 5 * 60 * 1000;
  const eventsById = new Map();
  let retainedExistingCount = 0;

  for (const event of history.events) {
    if (!event || typeof event.id !== 'string' || typeof event.detectedAt !== 'string') {
      throw new Error('changes.json contains an event without id or detectedAt');
    }
    const timestamp = Date.parse(event.detectedAt);
    if (Number.isNaN(timestamp)) throw new Error(`changes.json has invalid detectedAt for ${event.id}`);
    if (timestamp < cutoff || timestamp > futureLimit) continue;
    if (!eventsById.has(event.id)) {
      eventsById.set(event.id, event);
      retainedExistingCount += 1;
    }
  }

  let addedCount = 0;
  for (const event of newEvents) {
    if (!eventsById.has(event.id)) {
      eventsById.set(event.id, event);
      addedCount += 1;
    }
  }

  const events = [...eventsById.values()].sort((left, right) => Date.parse(right.detectedAt) - Date.parse(left.detectedAt));
  return {
    document: { version: HISTORY_VERSION, windowHours, events },
    addedCount,
    prunedCount: history.events.length - retainedExistingCount
  };
}

function gitOutput(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error((result.stderr || `git ${args.join(' ')} failed`).trim());
  }
  return result.stdout.trim();
}

function readJsonText(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error.message}`);
  }
}

function gitJson(root, ref, relativePath) {
  return readJsonText(gitOutput(root, ['show', `${ref}:${relativePath}`]), `${ref}:${relativePath}`);
}

function statusSnapshotDigest(snapshot) {
  const rows = [...resortsById(snapshot, 'current data').values()]
    .map(resort => [resort.id, resort.availability, normalizedText(resort.status).toLocaleLowerCase('de-DE')])
    .sort((left, right) => left[0].localeCompare(right[0]));
  return crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

function backfillEvents(root, { now, windowHours }) {
  const cutoff = now.getTime() - windowHours * 60 * 60 * 1000;
  const commits = gitOutput(root, ['log', '--first-parent', '--format=%H%x09%ct', '--', 'data.json'])
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => {
      const [hash, timestamp] = line.split('\t');
      return { hash, timestamp: Number(timestamp) * 1000 };
    })
    .filter(commit => commit.hash && Number.isFinite(commit.timestamp));

  const recent = commits.filter(commit => commit.timestamp >= cutoff);
  if (recent.length === 0) return [];
  const baseline = commits.find(commit => commit.timestamp < cutoff);
  const selected = [...recent, ...(baseline ? [baseline] : [])].reverse();
  const snapshots = selected.map(commit => ({
    ...commit,
    data: gitJson(root, commit.hash, 'data.json')
  }));
  const events = [];

  for (let index = 1; index < snapshots.length; index += 1) {
    const previous = snapshots[index - 1];
    const current = snapshots[index];
    if (current.timestamp < cutoff) continue;
    events.push(...deriveStatusEvents(previous.data, current.data, {
      sourceRevision: current.hash,
      detectedAt: new Date(current.timestamp)
    }));
  }
  return events;
}

function readHistory(historyPath) {
  try {
    return readJsonText(fs.readFileSync(historyPath, 'utf8'), historyPath);
  } catch (error) {
    if (error.code === 'ENOENT') return emptyHistory();
    throw error;
  }
}

function writeJsonAtomically(filePath, value) {
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, filePath);
}

function runUpdateChangeHistory({
  root = path.resolve(__dirname, '..'),
  baseRef = 'HEAD',
  backfill = false,
  dryRun = false,
  now = new Date(),
  windowHours = DEFAULT_WINDOW_HOURS
} = {}) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new Error('now must be a valid Date');
  if (!Number.isFinite(windowHours) || windowHours <= 0) throw new Error('windowHours must be positive');

  const dataPath = path.join(root, 'data.json');
  const historyPath = path.join(root, 'changes.json');
  const currentSnapshot = readJsonText(fs.readFileSync(dataPath, 'utf8'), dataPath);
  let newEvents;

  if (backfill) {
    newEvents = backfillEvents(root, { now, windowHours });
  } else {
    const baseCommit = gitOutput(root, ['rev-parse', '--verify', `${baseRef}^{commit}`]);
    const previousSnapshot = gitJson(root, baseCommit, 'data.json');
    newEvents = deriveStatusEvents(previousSnapshot, currentSnapshot, {
      sourceRevision: `${baseCommit}:${statusSnapshotDigest(currentSnapshot)}`,
      detectedAt: now
    });
  }

  const merged = mergeHistory(readHistory(historyPath), newEvents, { now, windowHours });
  const result = {
    addedCount: merged.addedCount,
    prunedCount: merged.prunedCount,
    totalCount: merged.document.events.length,
    events: newEvents,
    dryRun
  };

  if (!dryRun) writeJsonAtomically(historyPath, merged.document);
  return result;
}

function parseArguments(args) {
  const options = { baseRef: 'HEAD', backfill: false, dryRun: false, windowHours: DEFAULT_WINDOW_HOURS };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--backfill') options.backfill = true;
    else if (argument === '--dry-run') options.dryRun = true;
    else if (argument === '--base-ref') options.baseRef = args[++index];
    else if (argument === '--window-hours') options.windowHours = Number(args[++index]);
    else if (argument === '--now') options.now = new Date(args[++index]);
    else throw new Error(`Unknown argument: ${argument}`);
    if ((argument === '--base-ref' || argument === '--window-hours' || argument === '--now') && !args[index]) {
      throw new Error(`Missing value after ${argument}`);
    }
  }
  return options;
}

if (require.main === module) {
  try {
    const result = runUpdateChangeHistory(parseArguments(process.argv.slice(2)));
    if (result.dryRun) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(`Change history updated: ${result.addedCount} added, ${result.prunedCount} expired, ${result.totalCount} retained.\n`);
    }
  } catch (error) {
    process.stderr.write(`Change history update failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  DEFAULT_WINDOW_HOURS,
  deriveStatusEvents,
  mergeHistory,
  runUpdateChangeHistory
};

