#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const errors = [];
const MAX_FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;

function fail(message) { errors.push(message); }
function readJson(file) { return JSON.parse(fs.readFileSync(path.resolve(root, file), 'utf8')); }
function berlinOffsetMinutes(instant) {
  const label = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Berlin',
    timeZoneName: 'longOffset'
  }).formatToParts(instant).find(part => part.type === 'timeZoneName')?.value || 'GMT+01:00';
  const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(label);
  if (!match) return label === 'GMT' ? 0 : 60;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}
function parseGermanDate(value) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?:,\s*(\d{1,2}):(\d{2})\s*Uhr)?$/.exec(value || '');
  if (!match) return null;
  const [, dd, mm, yyyy, hourText, minuteText] = match;
  const year = Number(yyyy);
  const month = Number(mm);
  const day = Number(dd);
  const hour = Number(hourText || 0);
  const minute = Number(minuteText || 0);
  const dayNumber = Date.UTC(year, month - 1, day);
  const date = new Date(dayNumber);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) return null;
  const wallClockUtc = Date.UTC(year, month - 1, day, hour, minute);
  const timestamp = wallClockUtc - berlinOffsetMinutes(new Date(wallClockUtc)) * 60000;
  return { dayNumber, timestamp };
}
function validateCommunityReportDate(item, source, checkedAt) {
  if (item.reportTimestampKnown !== true) {
    fail(item.id + ': community candidates require a visible source report date');
    return null;
  }
  const date = parseGermanDate(item.evidenceDate);
  if (!date) {
    fail(item.id + ': community evidenceDate must be a valid German report date');
    return null;
  }
  if (date.dayNumber < Date.UTC(2026, 10, 1)) fail(item.id + ': evidenceDate must be from 01.11.2026 onward');
  if (Number.isFinite(checkedAt) && date.timestamp > checkedAt) fail(item.id + ': evidenceDate cannot be in the future relative to checkedAt');
  if (item.updated !== item.evidenceDate) fail(item.id + ': community updated must exactly match evidenceDate, including time precision');
  const dateIncludesTime = /,\s*\d{1,2}:\d{2}\s*Uhr$/.test(item.evidenceDate);
  const isOutsideLookback = Number.isFinite(checkedAt) && (dateIncludesTime
    ? checkedAt - date.timestamp >= source.lookbackDays * 24 * 60 * 60 * 1000
    : Math.floor((berlinCalendarDayNumber(checkedAt) - date.dayNumber) / (24 * 60 * 60 * 1000)) >= source.lookbackDays);
  if (isOutsideLookback) fail(item.id + ': community report is outside its registered seven-day lookback window');
  return date;
}
function berlinCalendarDayNumber(timestamp) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day));
}
function parseIsoDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value || '');
  if (!match) return NaN;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, sign, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day
      || hour > 23 || minute > 59 || second > 59) return NaN;
  if (zone !== 'Z') {
    const offsetHour = Number(offsetHourText);
    const offsetMinute = Number(offsetMinuteText);
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return NaN;
  }
  return Date.parse(value);
}
function normalizedUrl(raw) {
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}
function isUnsafeStatusUrl(url) {
  let pathname = url.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { return true; }
  return /(?:^|\/)(?:api|rest|graphql|query|wp-json)(?:\/|$)|\.json(?:$|\/)/i.test(pathname)
    || [...url.searchParams].some(([key, value]) => ['f', 'format', 'output'].includes(key.toLowerCase()) && value.toLowerCase() === 'json');
}
function sourcePathMatches(registered, candidate) {
  const basePath = registered.pathname.replace(/\/+$/, '') || '/';
  const candidatePath = candidate.pathname.replace(/\/+$/, '') || '/';
  if (basePath === '/') {
    if (candidatePath === '/') return true;
    return /(?:^|\/)(?:langlauf(?:en)?|loipen?|winter(?:sport)?|schneebericht|snowreport|trailstatus|loipenbericht|status)(?:\/|$)/i.test(candidatePath);
  }
  return candidatePath === basePath || candidatePath.startsWith(basePath + '/');
}
function matchingSource(feature, tier, rawUrl, communityPortals) {
  const candidate = normalizedUrl(rawUrl);
  if (!candidate || isUnsafeStatusUrl(candidate)) return null;
  const resortSource = (feature.properties.sources || []).find(source => {
    if (tier !== null && source.tier !== tier) return false;
    if (source.resortIds !== undefined
        && (!Array.isArray(source.resortIds) || !source.resortIds.includes(feature.properties.id))) return false;
    const registered = normalizedUrl(source.url);
    if (!registered || registered.origin !== candidate.origin || isUnsafeStatusUrl(registered)) return false;
    for (const [key, value] of registered.searchParams) {
      if (candidate.searchParams.get(key) !== value) return false;
    }
    return sourcePathMatches(registered, candidate);
  });
  if (resortSource) return resortSource;
  return (communityPortals || []).find(portal =>
    (tier === null || portal.tier === tier) && portal.origins.includes(candidate.origin)
  ) || null;
}
function isBrowserAccess(mode) {
  return mode === 'headless-js' || mode === 'visual-browser';
}
function loadResorts() {
  const regions = readJson('regions.json');
  const communityPortalRegistry = readJson('agent/community-sources.json');
  if (communityPortalRegistry.version !== 1 || !Array.isArray(communityPortalRegistry.portals)) {
    throw new Error('agent/community-sources.json must contain portal registry version 1');
  }
  const communityPortals = communityPortalRegistry.portals;
  for (const portal of communityPortals) {
    if (portal.tier !== 2 || !portal.id || !portal.label || !Array.isArray(portal.origins) || portal.origins.length === 0
        || !Number.isInteger(portal.lookbackDays) || portal.lookbackDays < 1 || typeof portal.requiresBrowser !== 'boolean') {
      throw new Error('Invalid community portal registry entry: ' + (portal.id || '<unknown>'));
    }
    for (const origin of portal.origins) {
      const parsed = normalizedUrl(origin);
      if (!parsed || parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.pathname !== '/' || parsed.search || parsed.hash) {
        throw new Error('Community portal origins must be bare HTTPS origins: ' + origin);
      }
    }
  }
  const byId = new Map();
  const byRegion = new Map();
  for (const region of regions) {
    const geo = readJson(region.file);
    const entries = (geo.features || []).filter(f => f.properties?.featureType === 'resort');
    const map = new Map(entries.map(f => [f.properties.id, f]));
    byRegion.set(region.id, map);
    for (const feature of entries) {
      if (byId.has(feature.properties.id)) fail('Duplicate resort id in GeoJSON: ' + feature.properties.id);
      byId.set(feature.properties.id, feature);
    }
  }
  return { regions, byId, byRegion, communityPortals };
}
function main() {
  const file = process.argv[2];
  if (!file || file === '--help') {
    console.error('Usage: node scripts/validate-status-findings.js <findings.json>');
    process.exitCode = file === '--help' ? 0 : 1;
    return;
  }
  let report;
  let catalog;
  try {
    report = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8'));
    catalog = loadResorts();
  } catch (error) {
    console.error('Cannot load findings or resort catalog: ' + error.message);
    process.exitCode = 1;
    return;
  }
  const region = catalog.regions.find(item => item.id === report.regionId);
  if (!region) fail('Unknown regionId: ' + report.regionId);
  const regionResorts = catalog.byRegion.get(report.regionId) || new Map();
  if (report.protocolVersion !== 2) fail('protocolVersion must be 2');
  if (!['ready', 'blocked'].includes(report.status)) fail('status must be ready or blocked');
  const assignedIds = Array.isArray(report.assignedResortIds) ? report.assignedResortIds : [];
  if (!Array.isArray(report.assignedResortIds) || assignedIds.length === 0) fail('assignedResortIds must be a non-empty array');
  if (assignedIds.length > 10) fail('one findings envelope may cover at most 10 resort IDs');
  if (!Array.isArray(report.results)) fail('results must be an array');
  const results = Array.isArray(report.results) ? report.results : [];
  const assigned = new Set(assignedIds);
  if (assigned.size !== assignedIds.length) fail('assignedResortIds contains duplicates');
  for (const id of assigned) if (!regionResorts.has(id)) fail('Assigned resort is not in this region: ' + id);

  const access = report.worker?.webAccess;
  const preflight = report.worker?.preflight || {};
  if (report.status === 'blocked') {
    if (access !== 'none' || preflight.status !== 'blocked') fail('blocked envelope requires webAccess none and preflight status blocked');
    if (results.length !== 0) fail('blocked envelope must not contain resort results');
  } else {
    if (!['headless-js', 'visual-browser', 'http-only'].includes(access)) fail('ready envelope requires usable independent web access');
    if (preflight.status !== 'passed' || preflight.opened !== true || preflight.relevantContentVisible !== true) fail('ready envelope requires a passed page-content preflight');
    if (!assigned.has(preflight.resortId)) fail('preflight resortId must be assigned to this worker');
    const preflightFeature = regionResorts.get(preflight.resortId);
    const preflightSource = preflightFeature ? matchingSource(preflightFeature, null, preflight.sourceUrl, catalog.communityPortals) : null;
    if (!preflightSource) {
      fail('preflight sourceUrl must match a registered status page for its resort');
    } else if (preflightSource.requiresBrowser && !isBrowserAccess(access)) {
      fail('preflight for a requiresBrowser source must use headless-js or visual-browser access');
    }
    const preflightCheckedAt = parseIsoDateTime(preflight.checkedAt);
    if (!Number.isFinite(preflightCheckedAt)) fail('preflight.checkedAt must be an ISO date-time with an explicit timezone');
    else if (preflightCheckedAt > Date.now() + MAX_FUTURE_CLOCK_SKEW_MS) fail('preflight.checkedAt must not be more than 5 minutes in the future');
    const seen = new Set();
    const communityResultPortalIds = new Set();
    let communityResultCount = 0;
    for (const item of results) {
      if (!item || typeof item !== 'object') { fail('Each result must be an object'); continue; }
      if (!assigned.has(item.id)) fail('Result is outside assignedResortIds: ' + item.id);
      if (seen.has(item.id)) fail('Duplicate result id: ' + item.id);
      seen.add(item.id);
      const checkedAt = parseIsoDateTime(item.checkedAt);
      if (!Number.isFinite(checkedAt)) fail(item.id + ': checkedAt must be an ISO date-time with an explicit timezone for this resort check');
      else if (checkedAt > Date.now() + MAX_FUTURE_CLOCK_SKEW_MS) fail(item.id + ': checkedAt must not be more than 5 minutes in the future');
      if (typeof item.reportTimestampKnown !== 'boolean') fail(item.id + ': reportTimestampKnown must be a boolean');
      if (!['reportable', 'omit', 'blocked'].includes(item.decision)) fail(item.id + ': decision must be reportable, omit, or blocked');
      const feature = regionResorts.get(item.id);
      if (!feature) { fail(item.id + ': resort is not registered in this region'); continue; }
      if (![1, 2].includes(item.sourceTier)) fail(item.id + ': sourceTier must be 1 or 2');
      const registeredSource = matchingSource(feature, item.sourceTier, item.sourceUrl, catalog.communityPortals);
      if (!registeredSource) fail(item.id + ': source URL/tier is not registered for this resort');
      if (registeredSource?.lookbackDays && item.sourceName !== registeredSource.label) {
        fail(item.id + ': community sourceName must match its registered portal label');
      }
      if (registeredSource?.lookbackDays) {
        communityResultCount += 1;
        communityResultPortalIds.add(registeredSource.id);
      }
      const allowedModes = ['headless-js', 'visual-browser', 'http-only', 'none'];
      if (!allowedModes.includes(item.accessMode)) fail(item.id + ': accessMode must identify the method used for this resort');
      if (item.decision !== 'blocked' && item.accessMode === 'none') fail(item.id + ': reportable/omit decisions require usable web access');
      if (registeredSource?.requiresBrowser && item.decision !== 'blocked' && !isBrowserAccess(item.accessMode)) {
        fail(item.id + ': requiresBrowser source needs JavaScript-capable browser access for reportable/omit findings');
      }
      if (item.decision !== 'blocked' && Object.hasOwn(item, 'blockedReason')) fail(item.id + ': blockedReason is only allowed for a blocked decision');
      if (item.decision === 'blocked') {
        const blockedReasons = ['browser-start-error', 'page-load-error', 'dom-timeout', 'status-container-missing', 'resort-mapping-ambiguous', 'other'];
        if (!blockedReasons.includes(item.blockedReason)) fail(item.id + ': blocked decision requires a recognized blockedReason');
        if (registeredSource?.requiresBrowser && item.blockedReason === 'browser-start-error' && item.accessMode !== 'none') {
          fail(item.id + ': browser-start-error requires accessMode none');
        }
        if (registeredSource?.requiresBrowser && item.blockedReason !== 'browser-start-error' && !isBrowserAccess(item.accessMode)) {
          fail(item.id + ': browser/DOM failure requires a browser access attempt');
        }
        if (!item.reason || !item.reason.trim()) fail(item.id + ': blocked decision requires a specific failure reason');
        if (item.availability !== null || item.record !== null) fail(item.id + ': blocked result must have null availability and record');
        if (item.reportTimestampKnown !== false || item.updated !== '' || item.evidenceDate !== '' || item.evidenceQuote !== '') {
          fail(item.id + ': blocked result must not claim status evidence or a report timestamp');
        }
        continue;
      }
      let evidenceDate = null;
      if (registeredSource?.lookbackDays && item.decision === 'reportable') {
        evidenceDate = validateCommunityReportDate(item, registeredSource, checkedAt);
      }
      if (item.decision === 'omit') {
        if (!item.reason || !item.reason.trim()) fail(item.id + ': omit decision requires a reason');
        if (item.record !== null || item.availability !== null) fail(item.id + ': omitted result must have null record and availability');
        continue;
      }
      if (!['open', 'partial', 'closed'].includes(item.availability)) fail(item.id + ': invalid availability');
      if (!item.evidenceQuote || item.evidenceQuote.trim().length < 8) fail(item.id + ': evidenceQuote must include the relevant source statement');
      if (item.reportTimestampKnown) {
        evidenceDate = evidenceDate || parseGermanDate(item.evidenceDate);
        if (!evidenceDate || evidenceDate.dayNumber < Date.UTC(2026, 10, 1)) fail(item.id + ': evidenceDate must be a valid date from 01.11.2026 onward');
        if (evidenceDate && Number.isFinite(checkedAt) && evidenceDate.timestamp > checkedAt) fail(item.id + ': evidenceDate cannot be in the future relative to checkedAt');
      } else {
        if (item.sourceTier !== 1) fail(item.id + ': an unknown source timestamp is allowed only for a Tier 1 live report');
        if (item.evidenceDate !== '' || item.updated !== '') fail(item.id + ': unknown source timestamp requires empty evidenceDate and updated');
      }
      if (!item.record || typeof item.record !== 'object') { fail(item.id + ': reportable result needs a complete record'); continue; }
      const required = ['id','availability','markerColor','markerRadius','displayOrder','ampel','sourceTier','status','details','updated','updatedDisplay','updatedCompact','freshnessLabel','freshnessClass','lastSnowfall','sourceName','sourceUrl','webcamUrl'];
      for (const key of required) if (!Object.hasOwn(item.record, key)) fail(item.id + ': record missing ' + key);
      const record = item.record;
      if (record.id !== item.id) fail(item.id + ': record id mismatch');
      if (record.availability !== item.availability) fail(item.id + ': record availability mismatch');
      if (record.sourceTier !== item.sourceTier || record.sourceUrl !== item.sourceUrl) fail(item.id + ': record source differs from finding');
      if (registeredSource?.lookbackDays && item.evidenceDate !== record.updated) {
        fail(item.id + ': community record.updated must exactly match evidenceDate, including time precision');
      }
      if (!['open', 'partial', 'closed'].includes(record.availability)) fail(item.id + ': invalid record availability');
      const explicitUndatedMapClosure = item.reportTimestampKnown === false
        && item.sourceTier === 1
        && registeredSource?.allowsUndatedClosure === true
        && item.sourceName === registeredSource.label
        && isBrowserAccess(item.accessMode)
        && /momentan geschlossen/i.test(item.evidenceQuote || '');
      const explicitUndatedRenderedClosure = item.reportTimestampKnown === false
        && item.sourceTier === 1
        && registeredSource?.requiresBrowser === true
        && registeredSource?.allowsUndatedClosure === true
        && item.sourceName === registeredSource.label
        && isBrowserAccess(item.accessMode)
        && (/alle\s+(?:\d+|vier)\b[^.]*\bloipen\b[^.]*geschlossen/i.test(record.details || '')
          || /\b0\s+(?:active|aktive[nr]?|open|offene[nr]?|geöffnete[nr]?)\s+loipen\b/i.test(item.evidenceQuote || '')
          || (/jeweils als geschlossen/i.test(item.evidenceQuote || '')
            && /keine geöffnete lokale loipe/i.test(item.evidenceQuote || '')));
      const explicitUndatedClosure = explicitUndatedMapClosure || explicitUndatedRenderedClosure;
      if (record.availability === 'closed' && record.sourceTier !== 1) fail(item.id + ': closure requires Tier 1 evidence');
      if (record.availability === 'closed' && item.reportTimestampKnown && record.ampel !== 'red') fail(item.id + ': dated Tier 1 closure requires red ampel');
      if (record.availability === 'closed' && !item.reportTimestampKnown && !explicitUndatedClosure) fail(item.id + ': undated closure requires complete explicit closure evidence from an authorized source');
      if (record.sourceTier === 2 && (record.availability === 'closed' || record.ampel === 'red' || record.ampel === 'green')) fail(item.id + ': Tier 2 cannot establish closure or green/red ampel');
      const allowedAmpel = item.reportTimestampKnown ? ['green','orange','red'] : ['unknown'];
      if (!allowedAmpel.includes(record.ampel)) fail(item.id + ': invalid ampel for the source timestamp state');
      const updatedDate = item.reportTimestampKnown ? parseGermanDate(record.updated) : null;
      if (item.reportTimestampKnown && (!updatedDate || (evidenceDate && updatedDate.dayNumber !== evidenceDate.dayNumber))) fail(item.id + ': record.updated must match evidenceDate and use DD.MM.YYYY with optional time');
      if (!item.reportTimestampKnown) {
        if (!['open', 'partial'].includes(record.availability) && !explicitUndatedClosure) fail(item.id + ': an undated Tier 1 closure requires complete explicit closure evidence from an authorized source');
        if (record.updated !== '' || record.updatedDisplay !== 'Update-Datum unbekannt' || record.updatedCompact !== '–') fail(item.id + ': unknown source timestamp requires the exact unknown-date display values');
        if (record.ampel !== 'unknown' || record.freshnessClass !== 'freshness-none' || record.freshnessLabel !== 'Update-Datum unbekannt') fail(item.id + ': unknown source timestamp requires unknown freshness classification');
        if (record.checkedAt !== item.checkedAt || !Number.isFinite(parseIsoDateTime(record.checkedAt)) || typeof record.checkedAtDisplay !== 'string' || !record.checkedAtDisplay.trim()) fail(item.id + ': unknown-date record must preserve the separate checkedAt and checkedAtDisplay values');
      }
      if (typeof record.sourceName !== 'string' || record.sourceName.length > 21) fail(item.id + ': sourceName must be concise (max 21 characters)');
      if (item.sourceName !== record.sourceName || item.updated !== record.updated) fail(item.id + ': finding metadata must match its proposed record');
      if (item.reportTimestampKnown && updatedDate && Number.isFinite(checkedAt)) {
        const ageMs = checkedAt - updatedDate.timestamp;
        const isRecent = ageMs >= 0 && ageMs < 48 * 60 * 60 * 1000;
        if (item.sourceTier === 1 && record.availability !== 'closed') {
          const expectedAmpel = isRecent ? 'green' : 'orange';
          const expectedFreshness = isRecent ? 'freshness-current' : 'freshness-older';
          if (record.ampel !== expectedAmpel) fail(item.id + ': Tier 1 ampel must reflect the 48-hour source age (' + expectedAmpel + ')');
          if (record.freshnessClass !== expectedFreshness) fail(item.id + ': freshnessClass must reflect the 48-hour source age (' + expectedFreshness + ')');
        } else if (item.sourceTier === 1) {
          const expectedFreshness = isRecent ? 'freshness-current' : 'freshness-older';
          if (record.freshnessClass !== expectedFreshness) fail(item.id + ': freshnessClass must reflect the 48-hour source age (' + expectedFreshness + ')');
        } else if (record.ampel !== 'orange' || record.freshnessClass !== 'freshness-older') {
          fail(item.id + ': Tier 2 fallback must be orange and freshness-older');
        }
      }
    }
    for (const id of assigned) if (!seen.has(id)) fail('Missing result for assigned resort: ' + id);
    if (preflightSource?.lookbackDays && communityResultCount !== results.length) {
      fail('a community envelope must contain only results from its preflight portal');
    }
    if (communityResultCount > 0 && preflightSource?.lookbackDays
        && (communityResultPortalIds.size !== 1 || !communityResultPortalIds.has(preflightSource.id))) {
      fail('community results must use the same portal as their preflight');
    }
    if (communityResultCount === results.length && communityResultCount > 0 && !preflightSource?.lookbackDays) {
      fail('a community-only findings envelope requires a preflight from that registered portal');
    }
  }

  if (errors.length) {
    console.error('Status findings invalid (' + errors.length + ' issue' + (errors.length === 1 ? '' : 's') + '):');
    for (const message of errors) console.error('- ' + message);
    process.exitCode = 1;
    return;
  }
  if (report.status === 'blocked') {
    console.error('Browser preflight blocked: reassign this region; no resort results were accepted.');
    process.exitCode = 2;
    return;
  }
  const blockedCount = report.results.filter(item => item.decision === 'blocked').length;
  const validCount = report.results.length - blockedCount;
  console.log('Status findings valid for ' + report.regionId + ': ' + validCount + ' valid results, ' + blockedCount + ' blocked/pending out of ' + report.results.length + ' assigned resorts.');
}
main();
