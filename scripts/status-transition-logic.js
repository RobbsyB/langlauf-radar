'use strict';

const SKI_SEASON_START_MONTH = 7;
const BERLIN_DATE = new Intl.DateTimeFormat('en', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: 'numeric'
});

function parseStatusTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const germanDate = value.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})(?:,\s*(\d{1,2}):(\d{2})\s*Uhr)?$/);
  if (germanDate) {
    const [, dayText, monthText, yearText, hourText = '00', minuteText = '00'] = germanDate;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText);
    const minute = Number(minuteText);
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
    const timestamp = Date.UTC(year, month - 1, day, hour, minute);
    const parsed = new Date(timestamp);
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return null;
    return timestamp;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function skiSeasonKey(timestamp) {
  const parts = Object.fromEntries(BERLIN_DATE.formatToParts(new Date(timestamp)).map(part => [part.type, part.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  return month >= SKI_SEASON_START_MONTH ? year : year - 1;
}

function hasCurrentSeasonStatus(record, now = new Date()) {
  if (!record || record.availability === 'unknown') return false;
  const reportedAt = typeof record.updated === 'string' && record.updated.trim()
    ? parseStatusTimestamp(record.updated)
    : parseStatusTimestamp(record.checkedAt);

  // Missing or malformed provenance cannot prove that the current-season status is obsolete.
  if (reportedAt === null) return true;
  return skiSeasonKey(reportedAt) === skiSeasonKey(now.getTime());
}

function validateStatusTransitions(previousSnapshot, currentSnapshot, now = new Date()) {
  if (!previousSnapshot || !Array.isArray(previousSnapshot.loipen)) throw new Error('previous data must contain a loipen array');
  if (!currentSnapshot || !Array.isArray(currentSnapshot.loipen)) throw new Error('current data must contain a loipen array');
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new Error('now must be a valid Date');

  const currentById = new Map(currentSnapshot.loipen.map(item => [item?.id, item]));
  const errors = [];
  for (const previous of previousSnapshot.loipen) {
    if (!previous || typeof previous.id !== 'string' || previous.availability === 'unknown') continue;
    const current = currentById.get(previous.id);
    if (current?.availability !== 'unknown' || !hasCurrentSeasonStatus(previous, now)) continue;
    errors.push(`${previous.id}: cannot replace current-season status "${previous.status}" with "Kein Saison-Update"`);
  }
  return errors;
}

module.exports = { hasCurrentSeasonStatus, parseStatusTimestamp, skiSeasonKey, validateStatusTransitions };
