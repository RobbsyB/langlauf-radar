#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const validator = path.join(__dirname, 'validate-status-findings.js');

function runValidator(report) {
  const file = path.join(os.tmpdir(), `community-findings-${process.pid}-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify(report));
  try {
    return spawnSync(process.execPath, [validator, file], { cwd: root, encoding: 'utf8' });
  } finally {
    fs.rmSync(file, { force: true });
  }
}

function readExample(filename) {
  return JSON.parse(fs.readFileSync(path.join(root, 'agent', 'examples', filename), 'utf8'));
}

function assertValid(filename, name) {
  const result = runValidator(readExample(filename));
  assert.equal(result.status, 0, `${name} should validate:\n${result.stdout}\n${result.stderr}`);
}

function assertUrlsRejected(exampleName, sourceUrl, name) {
  const report = readExample(exampleName);
  report.worker.preflight.sourceUrl = sourceUrl;
  for (const result of report.results) {
    result.sourceUrl = sourceUrl;
    if (result.record) result.record.sourceUrl = sourceUrl;
  }
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, `${name} should be rejected`);
  assert.match(`${validation.stdout}\n${validation.stderr}`, /not match a registered|not registered/i, name);
}

function assertOldCommunityReportRejected() {
  const report = readExample('loipenberichte-reportable.json');
  const result = report.results[0];
  result.updated = '04.12.2026';
  result.evidenceDate = '04.12.2026';
  result.record.updated = '04.12.2026';
  result.record.updatedDisplay = '04.12.2026';
  result.record.updatedCompact = '04.12.';
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'community report outside the seven-day window should be rejected');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /seven-day|lookback window/i);
}

function assertCommunityClosureRejected() {
  const report = readExample('loipenberichte-reportable.json');
  const result = report.results[0];
  result.availability = 'closed';
  result.record.availability = 'closed';
  result.record.markerColor = '#dc2626';
  result.record.markerRadius = 6;
  result.record.ampel = 'red';
  result.record.status = 'Geschlossen';
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'Tier 2 community closure should be rejected');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /closure requires Tier 1|Tier 2 cannot establish closure/i);
}

function assertPortalPreflightMatchesResult() {
  const report = readExample('loipenberichte-reportable.json');
  const result = report.results[0];
  result.sourceName = 'xc-ski.de';
  result.sourceUrl = 'https://xc-ski.de/loipen/loipenbericht/ochsenkopf-2026-12-11';
  result.record.sourceName = result.sourceName;
  result.record.sourceUrl = result.sourceUrl;
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'portal result must not use a different portal than its preflight');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /preflight.*portal|portal.*preflight/i);
}

function assertCommunityEnvelopeIsPortalScoped() {
  const report = readExample('loipenberichte-reportable.json');
  report.assignedResortIds.push('klingenthal');
  report.results.push({
    id: 'klingenthal',
    decision: 'omit',
    availability: null,
    sourceTier: 1,
    sourceName: 'Kammloipe',
    sourceUrl: 'https://kammloipe.com/die-kammloipe/loipenbericht',
    reportTimestampKnown: false,
    updated: '',
    checkedAt: '2026-12-12T10:00:00+01:00',
    evidenceQuote: '',
    evidenceDate: '',
    reason: 'No current-season Tier 1 report was found.',
    record: null,
    accessMode: 'visual-browser'
  });
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'community envelope must not mix a portal preflight with nonportal resort findings');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /community.*same portal|community.*only/i);
}

function assertPortalRequiresBrowser() {
  const report = readExample('loipenberichte-reportable.json');
  report.worker.webAccess = 'http-only';
  for (const result of report.results) result.accessMode = 'http-only';
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'community portals require JavaScript-capable browser access');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /requiresBrowser/i);
}

function assertPortalTimestampPrecisionMatches() {
  const report = readExample('loipenberichte-reportable.json');
  report.results[0].evidenceDate = '11.12.2026, 15:30 Uhr';
  const validation = runValidator(report);
  assert.notEqual(validation.status, 0, 'portal record timestamp must match the evidence timestamp and precision');
  assert.match(`${validation.stdout}\n${validation.stderr}`, /updated.*evidenceDate|timestamp.*match/i);
}

function assertCommunityOmitNotCounted() {
  const omit = readExample('community-negative-omit.json');
  omit.results[0].reportTimestampKnown = false;
  omit.results[0].updated = '';
  omit.results[0].evidenceDate = '';
  omit.results[0].evidenceQuote = '';
  const validation = runValidator(omit);
  assert.equal(validation.status, 0, `negative community finding should still be valid:\n${validation.stdout}\n${validation.stderr}`);
  assert.match(validation.stdout, /1 valid result/);
  assert.doesNotMatch(validation.stdout, /processable/);
}

function runCommunityDataValidation(sourceUrl, overrides = {}, { malformedRegisteredSource = false } = {}) {
  const tempRoot = fs.mkdtempSync(path.join(root, '.community-data-validation-'));
  try {
    fs.mkdirSync(path.join(tempRoot, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(tempRoot, 'agent'), { recursive: true });
    fs.mkdirSync(path.join(tempRoot, 'regions'), { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'validate-status-data.js'), path.join(tempRoot, 'scripts', 'validate-status-data.js'));
    fs.copyFileSync(path.join(__dirname, 'status-data-validation-helpers.js'), path.join(tempRoot, 'scripts', 'status-data-validation-helpers.js'));
    fs.copyFileSync(path.join(root, 'regions.json'), path.join(tempRoot, 'regions.json'));
    fs.copyFileSync(path.join(root, 'agent', 'community-sources.json'), path.join(tempRoot, 'agent', 'community-sources.json'));
    fs.cpSync(path.join(root, 'regions'), path.join(tempRoot, 'regions'), { recursive: true });

    if (malformedRegisteredSource) {
      const regionList = JSON.parse(fs.readFileSync(path.join(tempRoot, 'regions.json'), 'utf8'));
      for (const region of regionList) {
        const geoPath = path.join(tempRoot, region.file);
        const geo = JSON.parse(fs.readFileSync(geoPath, 'utf8'));
        const feature = geo.features.find(item => item.properties?.id === 'ochsenkopf');
        if (!feature) continue;
        feature.properties.sources.push({ tier: 2, url: 'not an absolute URL' });
        fs.writeFileSync(geoPath, JSON.stringify(geo));
        break;
      }
    }

    const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
    const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
    const resortMeta = new Map();
    regions.forEach((region, regionIndex) => {
      const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
      for (const feature of geo.features || []) {
        if (feature.properties?.featureType === 'resort') {
          resortMeta.set(feature.properties.id, { regionIndex, sortOrder: feature.properties.sortOrder });
        }
      }
    });
    const record = data.loipen.find(item => item.id === 'ochsenkopf');
    record.availability = 'open';
    record.markerColor = '#16a34a';
    record.markerRadius = 9;
    record.ampel = 'orange';
    record.sourceTier = 2;
    record.status = 'Gespurt / offen';
    record.details = 'Loipe am Ochsenkopf gespurt und geöffnet';
    record.updated = '11.12.2026';
    record.updatedDisplay = '11.12.2026';
    record.updatedCompact = '11.12.';
    record.freshnessLabel = 'Tier 2 · Community';
    record.freshnessClass = 'freshness-older';
    record.sourceName = 'loipenberichte.de';
    record.sourceUrl = sourceUrl;
    Object.assign(record, overrides);
    data.loipen.sort((left, right) => {
      const rank = { open: 0, partial: 0, closed: 1, unknown: 2 };
      const order = resortMeta.get(left.id);
      const other = resortMeta.get(right.id);
      return rank[left.availability] - rank[right.availability]
        || order.regionIndex - other.regionIndex
        || order.sortOrder - other.sortOrder;
    });
    data.loipen.forEach((item, index) => { item.displayOrder = index + 1; });
    fs.writeFileSync(path.join(tempRoot, 'data.json'), JSON.stringify(data));

    const validation = spawnSync(process.execPath, [path.join(tempRoot, 'scripts', 'validate-status-data.js')], { cwd: tempRoot, encoding: 'utf8' });
    return validation;
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

assertValid('loipenberichte-reportable.json', 'www loipenberichte.de /berichte path');
assertValid('xc-ski-reportable.json', 'xc-ski.de /loipen/loipenbericht path');
assertValid('community-negative-omit.json', 'negative community report remains an omit');

const loipenberichteWwwAlias = readExample('loipenberichte-reportable.json');
loipenberichteWwwAlias.worker.preflight.sourceUrl = loipenberichteWwwAlias.worker.preflight.sourceUrl.replace('https://www.loipenberichte.de', 'https://loipenberichte.de');
for (const result of loipenberichteWwwAlias.results) {
  result.sourceUrl = result.sourceUrl.replace('https://www.loipenberichte.de', 'https://loipenberichte.de');
  result.record.sourceUrl = result.record.sourceUrl.replace('https://www.loipenberichte.de', 'https://loipenberichte.de');
}
assert.equal(runValidator(loipenberichteWwwAlias).status, 0, 'non-www loipenberichte.de origin should validate');

const xcSkiWwwAlias = readExample('xc-ski-reportable.json');
xcSkiWwwAlias.worker.preflight.sourceUrl = xcSkiWwwAlias.worker.preflight.sourceUrl.replace('https://xc-ski.de', 'https://www.xc-ski.de');
for (const result of xcSkiWwwAlias.results) {
  result.sourceUrl = result.sourceUrl.replace('https://xc-ski.de', 'https://www.xc-ski.de');
  result.record.sourceUrl = result.record.sourceUrl.replace('https://xc-ski.de', 'https://www.xc-ski.de');
}
assert.equal(runValidator(xcSkiWwwAlias).status, 0, 'www.xc-ski.de origin should validate');

assertUrlsRejected('loipenberichte-reportable.json', 'https://www.loipenberichte.de/api/reports/status', 'API paths');
assertUrlsRejected('loipenberichte-reportable.json', 'https://loipenberichte.de/berichte/status.json', 'JSON file paths');
assertUrlsRejected('loipenberichte-reportable.json', 'https://www.loipenberichte.de/berichte/status?format=json', 'JSON format queries');
assertUrlsRejected('loipenberichte-reportable.json', 'https://other.example/berichte/ochsenkopf', 'unregistered origins');
assertUrlsRejected('loipenberichte-reportable.json', 'http://www.loipenberichte.de/berichte/ochsenkopf', 'unencrypted portal origins');
assertOldCommunityReportRejected();
assertCommunityClosureRejected();
assertPortalPreflightMatchesResult();
assertCommunityEnvelopeIsPortalScoped();
assertPortalRequiresBrowser();
assertPortalTimestampPrecisionMatches();
assertCommunityOmitNotCounted();
const validCommunityRecord = runCommunityDataValidation('https://loipenberichte.de/berichte/ochsenkopf-2026-12-11');
assert.equal(validCommunityRecord.status, 0, `registered community data record should validate:\n${validCommunityRecord.stdout}\n${validCommunityRecord.stderr}`);
const unsafeCommunityRecord = runCommunityDataValidation('https://loipenberichte.de/berichte/ochsenkopf.json');
assert.notEqual(unsafeCommunityRecord.status, 0, 'community data record with a JSON path should be rejected');
assert.match(`${unsafeCommunityRecord.stdout}\n${unsafeCommunityRecord.stderr}`, /do not match a registered source/i);
const malformedCommunityUrl = runCommunityDataValidation('not a URL');
assert.notEqual(malformedCommunityUrl.status, 0, 'community data record with a malformed URL should be rejected');
const malformedEncodedCommunityUrl = runCommunityDataValidation('https://loipenberichte.de/berichte/%');
assert.notEqual(malformedEncodedCommunityUrl.status, 0, 'community data record with malformed encoded path should be rejected');
const malformedRegisteredSource = runCommunityDataValidation(
  'https://loipenberichte.de/berichte/ochsenkopf-2026-12-11',
  {},
  { malformedRegisteredSource: true }
);
assert.equal(malformedRegisteredSource.status, 0, `malformed unrelated catalog source should be ignored safely:\n${malformedRegisteredSource.stdout}\n${malformedRegisteredSource.stderr}`);
for (const [overrides, reason] of [
  [{ availability: 'closed', markerColor: '#dc2626', markerRadius: 6, status: 'Geschlossen' }, 'Tier 2 community closure'],
  [{ ampel: 'unknown' }, 'unknown community ampel'],
  [{ freshnessClass: 'freshness-current' }, 'current community freshness'],
  [{ updated: '' }, 'missing community report date'],
  [{ updated: '12.10.2026' }, 'pre-season community report date']
]) {
  const invalidRecord = runCommunityDataValidation('https://loipenberichte.de/berichte/ochsenkopf-2026-12-11', overrides);
  assert.notEqual(invalidRecord.status, 0, `${reason} should be rejected`);
}

console.log('Community portal validation passed: nested paths, registered origins, and report dates accepted; stale, API, JSON, and unregistered-origin findings rejected.');
