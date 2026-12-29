'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const { validateStatusData } = require('../scripts/validate-status-data');
const { communityPortalFor, isUnsafeStatusUrl, parseGermanReportDate } = require('../scripts/status-data-validation-helpers');

const root = path.resolve(__dirname, '..');

function makeStatusFixture({ sourceUrl = 'https://portal.example/report', sourceTier = 2, sourceName = 'Portal', sources = [], overrides = {} } = {}) {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-status-validator-'));
  fs.mkdirSync(path.join(temporaryDirectory, 'regions'), { recursive: true });
  fs.mkdirSync(path.join(temporaryDirectory, 'agent'), { recursive: true });
  fs.writeFileSync(path.join(temporaryDirectory, 'regions.json'), JSON.stringify([
    { id: 'test-region', file: 'regions/test.geojson' }
  ]));
  fs.writeFileSync(path.join(temporaryDirectory, 'regions/test.geojson'), JSON.stringify({
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {
      featureType: 'resort', id: 'test-resort', sortOrder: 1, sources
    }, geometry: null }]
  }));
  fs.writeFileSync(path.join(temporaryDirectory, 'agent/community-sources.json'), JSON.stringify({
    portals: [{ id: 'test-portal', origins: ['https://portal.example'], label: 'Portal', lookbackDays: 7 }]
  }));
  fs.writeFileSync(path.join(temporaryDirectory, 'data.json'), JSON.stringify({ loipen: [{
    id: 'test-resort', displayOrder: 1, availability: 'open', markerColor: '#16a34a', markerRadius: 9,
    ampel: sourceTier === 2 ? 'orange' : 'green', sourceTier, sourceName, sourceUrl,
    status: 'Offen', details: 'Aktueller Bericht', freshnessLabel: 'Aktuell',
    freshnessClass: sourceTier === 2 ? 'freshness-older' : 'freshness-current',
    updated: '11.12.2026', updatedDisplay: '11.12.2026', updatedCompact: '11.12.',
    ...overrides
  }] }));
  return temporaryDirectory;
}

function captureValidatorOutput() {
  const lines = [];
  return { lines, output: { log: message => lines.push(message), error: message => lines.push(message) } };
}

test('status data URL and German report date helpers cover safe, unsafe, and invalid inputs', () => {
  assert.equal(isUnsafeStatusUrl(new URL('https://example.test/status/today')), false);
  for (const pathname of ['/api/status', '/rest/status', '/graphql', '/query', '/wp-json/status', '/status.json', '/status.json/archive']) {
    assert.equal(isUnsafeStatusUrl(new URL(`https://example.test${pathname}`)), true, pathname);
  }
  assert.equal(isUnsafeStatusUrl(new URL('https://example.test/status?FoRmAt=JSON')), true);
  assert.equal(isUnsafeStatusUrl(new URL('https://example.test/status?output=html')), false);
  assert.equal(isUnsafeStatusUrl(new URL('https://example.test/status/%')), true);

  const portals = [{ origins: ['https://portal.example'], label: 'Portal' }];
  const candidate = sourceUrl => ({ sourceTier: 2, sourceUrl });
  assert.equal(communityPortalFor(portals, { sourceTier: 1, sourceUrl: 'https://portal.example/status' }), null);
  assert.equal(communityPortalFor(portals, { sourceTier: 2, sourceUrl: '' }), null);
  assert.equal(communityPortalFor(portals, candidate('not a URL')), null);
  assert.equal(communityPortalFor(portals, candidate('ftp://portal.example/status')), null);
  assert.equal(communityPortalFor(portals, candidate('https://user:pass@portal.example/status')), null);
  assert.equal(communityPortalFor(portals, candidate('https://portal.example/status.json')), null);
  assert.equal(communityPortalFor(portals, candidate('https://other.example/status')), null);
  assert.equal(communityPortalFor(portals, candidate('https://portal.example/status')), portals[0]);

  assert.equal(parseGermanReportDate('11.12.2026'), Date.UTC(2026, 11, 11));
  assert.equal(parseGermanReportDate('11.12.2026, 9:05 Uhr'), Date.UTC(2026, 11, 11));
  for (const value of ['', '11/12/2026', '31.02.2026', '01.11.2026, 24:00 Uhr', '01.11.2026, 12:60 Uhr', '31.10.2026']) {
    assert.equal(parseGermanReportDate(value), null, value);
  }
});

test('status data validator reports missing input files', () => {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-status-missing-'));
  const captured = captureValidatorOutput();
  try {
    const result = validateStatusData(temporaryDirectory, captured.output);
    assert.equal(result.status, 1);
    assert.match(captured.lines.join('\n'), /Could not read regions\.json/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('status data validator reports a missing region file and formats a single issue', () => {
  const temporaryDirectory = makeStatusFixture();
  fs.rmSync(path.join(temporaryDirectory, 'regions/test.geojson'));
  fs.writeFileSync(path.join(temporaryDirectory, 'data.json'), JSON.stringify({ loipen: [] }));
  const captured = captureValidatorOutput();
  try {
    const result = validateStatusData(temporaryDirectory, captured.output);
    assert.equal(result.status, 1);
    assert.match(captured.lines.join('\n'), /Status data validation failed \(1 issue\):/);
    assert.match(captured.lines.join('\n'), /regions\/test\.geojson/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('status data validator rejects a non-array loipen catalog', () => {
  const temporaryDirectory = makeStatusFixture();
  fs.writeFileSync(path.join(temporaryDirectory, 'data.json'), JSON.stringify({ loipen: {} }));
  const captured = captureValidatorOutput();
  try {
    const result = validateStatusData(temporaryDirectory, captured.output);
    assert.equal(result.status, 1);
    assert.match(captured.lines.join('\n'), /data\.json loipen must be an array/);
    assert.match(captured.lines.join('\n'), /Status data validation failed \(1 issue\):/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('status data validator reports malformed status and registered source URLs', () => {
  const invalidStatusUrlRoot = makeStatusFixture({ sourceUrl: 'not an absolute URL' });
  const invalidRegisteredUrlRoot = makeStatusFixture({
    sourceTier: 1,
    sourceUrl: 'https://source.example/status',
    sources: [
      { tier: 1, url: 'not an absolute URL' },
      { tier: 1, url: 'https://source.example/status' }
    ]
  });
  const invalidStatusOutput = captureValidatorOutput();
  const invalidRegisteredOutput = captureValidatorOutput();
  try {
    const invalidStatus = validateStatusData(invalidStatusUrlRoot, invalidStatusOutput.output);
    assert.equal(invalidStatus.status, 1);
    assert.match(invalidStatusOutput.lines.join('\n'), /sourceUrl is not an absolute URL/);
    assert.match(invalidStatusOutput.lines.join('\n'), /Status data validation failed \(\d+ issues\):/);

    const invalidRegistered = validateStatusData(invalidRegisteredUrlRoot, invalidRegisteredOutput.output);
    assert.equal(invalidRegistered.status, 0);
    assert.match(invalidRegisteredOutput.lines.join('\n'), /Status data valid/);
  } finally {
    fs.rmSync(invalidStatusUrlRoot, { recursive: true, force: true });
    fs.rmSync(invalidRegisteredUrlRoot, { recursive: true, force: true });
  }
});

test('status data validator rejects unregistered paths and required query values on a registered source host', () => {
  const registeredSources = [
    { tier: 1, url: 'https://source.example/status?region=6' },
    { tier: 1, url: 'https://www.source.example/loipen?region=2' }
  ];
  const cases = [
    { sourceUrl: 'https://source.example/unrelated?region=6', expectedStatus: 1 },
    { sourceUrl: 'https://source.example/api/status?region=6', expectedStatus: 1 },
    { sourceUrl: 'https://source.example/status.json?region=6', expectedStatus: 1 },
    { sourceUrl: 'https://source.example/status?region=7', expectedStatus: 1 },
    { sourceUrl: 'https://source.example/status?region=6', expectedStatus: 0 },
    { sourceUrl: 'https://source.example/status?region=6&lang=de', expectedStatus: 0 },
    { sourceUrl: 'https://source.example/status/current?region=6', expectedStatus: 0 },
    { sourceUrl: 'https://www.source.example/loipen?region=2', expectedStatus: 0 }
  ];

  for (const { sourceUrl, expectedStatus } of cases) {
    const temporaryDirectory = makeStatusFixture({ sourceTier: 1, sourceUrl, sources: registeredSources });
    const captured = captureValidatorOutput();
    try {
      const result = validateStatusData(temporaryDirectory, captured.output);
      assert.equal(result.status, expectedStatus, `${sourceUrl}: ${captured.lines.join('\n')}`);
    } finally {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  }
});

test('status data validator applies community source requirements and reports its errors', () => {
  const temporaryDirectory = makeStatusFixture({
    sourceName: 'incorrect',
    sourceUrl: 'https://portal.example/report',
    overrides: { availability: 'closed', ampel: 'green', freshnessClass: 'freshness-current', updated: 'kein Datum' }
  });
  const captured = captureValidatorOutput();
  try {
    const result = validateStatusData(temporaryDirectory, captured.output);
    assert.equal(result.status, 1);
    assert.match(captured.lines.join('\n'), /community sourceName must match/);
    assert.match(captured.lines.join('\n'), /community portal data must be open or partial/);
    assert.match(captured.lines.join('\n'), /community portal data must use orange ampel/);
    assert.match(captured.lines.join('\n'), /community portal data must use freshness-older/);
    assert.match(captured.lines.join('\n'), /community portal data needs a dated current-season report/);
    assert.match(captured.lines.join('\n'), /Status data validation failed \(\d+ issues\):/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

function runScript(relativePath) {
  return spawnSync(process.execPath, [path.join(root, relativePath)], {
    cwd: root,
    encoding: 'utf8'
  });
}

function runFindingsReport(report) {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'report.json');
  fs.writeFileSync(findingsPath, JSON.stringify(report));
  try {
    return spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function runWebcamFindingsReport(report) {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-webcam-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'report.json');
  fs.writeFileSync(findingsPath, JSON.stringify(report));
  try {
    return spawnSync(process.execPath, [path.join(root, 'scripts/validate-webcam-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, NODE_V8_COVERAGE: '' }
    });
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function makeWebcamFindingsShapeFixture(overrides = {}) {
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))[0];
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const feature = geo.features.find(item => item.properties?.featureType === 'resort');
  const webcam = feature.properties.webcams?.[0];
  return {
    protocolVersion: 1,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [feature.properties.id],
    results: [],
    worker: {
      webAccess: 'headless-js',
      preflight: { status: 'passed', cameraContentVisible: true, resortId: feature.properties.id, sourceUrl: webcam?.url || feature.properties.sources?.[0]?.url, checkedAt: new Date().toISOString() }
    },
    ...overrides
  };
}

function makeReadyBlockedFinding({ preflightOffsetMs = 0, findingOffsetMs = 0 } = {}) {
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))[0];
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const feature = geo.features.find(item => item.properties?.featureType === 'resort');
  const resortId = feature.properties.id;
  const source = feature.properties.sources.find(item => item.tier === 1);
  const now = Date.now();
  return {
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'headless-js',
      preflight: {
        status: 'passed',
        opened: true,
        relevantContentVisible: true,
        resortId,
        sourceUrl: source.url,
        checkedAt: new Date(now + preflightOffsetMs).toISOString()
      }
    },
    results: [{
      id: resortId,
      checkedAt: new Date(now + findingOffsetMs).toISOString(),
      reportTimestampKnown: false,
      decision: 'blocked',
      sourceTier: 1,
      sourceUrl: source.url,
      accessMode: 'headless-js',
      blockedReason: 'other',
      reason: 'Statusseite konnte nicht verlässlich geprüft werden.',
      availability: null,
      record: null,
      updated: '',
      evidenceDate: '',
      evidenceQuote: ''
    }]
  };
}

test('preflight checkedAt rejects timestamps more than five minutes in the future', () => {
  const withinClockSkew = runFindingsReport(makeReadyBlockedFinding({ preflightOffsetMs: 2 * 60 * 1000 }));
  assert.equal(withinClockSkew.status, 0, `${withinClockSkew.stdout}\n${withinClockSkew.stderr}`);

  const future = runFindingsReport(makeReadyBlockedFinding({ preflightOffsetMs: 10 * 60 * 1000 }));
  assert.equal(future.status, 1);
  assert.match(future.stderr, /preflight\.checkedAt must not be more than 5 minutes in the future/);
});

test('resort checkedAt rejects timestamps more than five minutes in the future', () => {
  const withinClockSkew = runFindingsReport(makeReadyBlockedFinding({ findingOffsetMs: 2 * 60 * 1000 }));
  assert.equal(withinClockSkew.status, 0, `${withinClockSkew.stdout}\n${withinClockSkew.stderr}`);

  const future = runFindingsReport(makeReadyBlockedFinding({ findingOffsetMs: 10 * 60 * 1000 }));
  assert.equal(future.status, 1);
  assert.match(future.stderr, /checkedAt must not be more than 5 minutes in the future/);
});

test('published status data passes its consistency validator', () => {
  const result = runScript('scripts/validate-status-data.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('community portal regression checks pass', () => {
  const result = runScript('scripts/test-community-portal-validation.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('status findings validator reports malformed assigned IDs and results without a stack trace', async t => {
  for (const [field, report, message] of [
    ['assignedResortIds', { ...makeReadyBlockedFinding(), assignedResortIds: {} }, /assignedResortIds must be a non-empty array/],
    ['results', { ...makeReadyBlockedFinding(), results: {} }, /results must be an array/]
  ]) {
    await t.test(field, () => {
      const result = runFindingsReport(report);
      assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
      assert.match(result.stderr, message);
      assert.doesNotMatch(result.stderr, /TypeError|\n\s+at /);
    });
  }
});

test('webcam findings validator reports malformed assigned IDs and results without a stack trace', async t => {
  for (const [field, report, message] of [
    ['assignedResortIds', makeWebcamFindingsShapeFixture({ assignedResortIds: {} }), /assignedResortIds must contain 1 to 5 resort IDs/],
    ['results', makeWebcamFindingsShapeFixture({ results: {} }), /results must be an array/]
  ]) {
    await t.test(field, () => {
      const result = runWebcamFindingsReport(report);
      assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
      assert.match(result.stderr, message);
      assert.doesNotMatch(result.stderr, /TypeError|\n\s+at /);
    });
  }
});

test('a valid blocked findings envelope asks for reassignment with exit code 2', () => {
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))[0];
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const resortId = geo.features.find(feature => feature.properties?.featureType === 'resort').properties.id;
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'blocked.json');
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'blocked',
    assignedResortIds: [resortId],
    results: [],
    worker: { webAccess: 'none', preflight: { status: 'blocked' } }
  }));

  try {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(result.status, 2, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /Browser preflight blocked: reassign this region/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('a ready envelope accepts a blocked resort result with a recognized reason', () => {
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))[0];
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const feature = geo.features.find(item => item.properties?.featureType === 'resort');
  const resortId = feature.properties.id;
  const source = feature.properties.sources.find(item => item.tier === 1);
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'ready-with-blocked-result.json');
  const checkedAt = '2026-12-21T08:00:00Z';
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'http-only',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId, sourceUrl: source.url, checkedAt
      }
    },
    results: [{
      id: resortId, checkedAt, reportTimestampKnown: false, decision: 'blocked',
      sourceTier: 1, sourceUrl: source.url, accessMode: 'http-only',
      blockedReason: 'other', reason: 'Statusseite konnte nicht geladen werden.',
      availability: null, record: null, updated: '', evidenceDate: '', evidenceQuote: ''
    }]
  }));

  try {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /0 valid results, 1 blocked\/pending out of 1 assigned resorts/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('a current Tier 1 reportable finding matching the catalog passes validation', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
  const record = data.loipen.find(item => item.sourceTier === 1 && item.freshnessClass === 'freshness-current');
  const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
  const region = regions.find(item => {
    const geo = JSON.parse(fs.readFileSync(path.join(root, item.file), 'utf8'));
    return geo.features.some(feature => feature.properties?.id === record.id);
  });
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const feature = geo.features.find(item => item.properties?.id === record.id);
  const source = feature.properties.sources.find(item => item.tier === record.sourceTier
    && new URL(item.url).hostname === new URL(record.sourceUrl).hostname);
  assert.ok(source, `No registered source matches ${record.id}`);
  const accessMode = source.requiresBrowser ? 'visual-browser' : 'http-only';

  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'valid-reportable.json');
  const finding = {
    id: record.id,
    checkedAt: record.checkedAt,
    reportTimestampKnown: true,
    decision: 'reportable',
    sourceTier: record.sourceTier,
    sourceUrl: record.sourceUrl,
    sourceName: record.sourceName,
    updated: record.updated,
    evidenceDate: record.updated,
    evidenceQuote: 'Teilweise geöffnet und gespurt, aktuelle Loipeninformation.',
    availability: record.availability,
    accessMode,
    record
  };
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [record.id],
    worker: {
      webAccess: accessMode,
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId: record.id, sourceUrl: source.url, checkedAt: record.checkedAt
      }
    },
    results: [finding]
  }));

  try {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /1 valid results, 0 blocked\/pending out of 1 assigned resorts/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('preflight rejects a registered source URL when its required query is missing', () => {
  const resortId = 'nordic-arena-toblach';
  const checkedAt = '2026-12-21T12:00:00Z';
  const validation = runFindingsReport({
    protocolVersion: 2,
    regionId: 'italien',
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'visual-browser',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId,
        sourceUrl: 'https://www.dolomitinordicski.com/de/loipen',
        checkedAt
      }
    },
    results: []
  });

  assert.equal(validation.status, 1);
  assert.match(validation.stderr, /preflight sourceUrl must match a registered status page for its resort/);
});

test('a Tier 1 open finding without a visible report date needs the explicit unknown-date fields', () => {
  const resortId = 'nordic-arena-toblach';
  const sourceUrl = 'https://www.dolomitinordicski.com/de/loipen?region=6';
  const checkedAt = '2026-12-21T12:00:00Z';
  const record = {
    id: resortId,
    availability: 'open',
    markerColor: '#16a34a',
    markerRadius: 9,
    displayOrder: 1,
    ampel: 'unknown',
    sourceTier: 1,
    status: 'Gespurt',
    details: 'Die Loipe ist gespurt und geöffnet.',
    updated: '',
    updatedDisplay: 'Update-Datum unbekannt',
    updatedCompact: '–',
    freshnessLabel: 'Update-Datum unbekannt',
    freshnessClass: 'freshness-none',
    lastSnowfall: null,
    sourceName: 'Dolomiti NordicSki',
    sourceUrl,
    webcamUrl: '',
    checkedAt,
    checkedAtDisplay: '21.12.2026, 13:00'
  };
  const report = {
    protocolVersion: 2,
    regionId: 'italien',
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'visual-browser',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId, sourceUrl, checkedAt
      }
    },
    results: [{
      id: resortId,
      checkedAt,
      reportTimestampKnown: false,
      decision: 'reportable',
      sourceTier: 1,
      sourceUrl,
      sourceName: record.sourceName,
      updated: '',
      evidenceDate: '',
      evidenceQuote: 'Die Loipe ist gespurt und geöffnet.',
      availability: 'open',
      accessMode: 'visual-browser',
      record
    }]
  };

  const valid = runFindingsReport(report);
  assert.equal(valid.status, 0, `${valid.stdout}\n${valid.stderr}`);

  const missingCheckedAtDisplay = structuredClone(report);
  missingCheckedAtDisplay.results[0].record.checkedAtDisplay = '';
  const invalid = runFindingsReport(missingCheckedAtDisplay);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /unknown-date record must preserve the separate checkedAt and checkedAtDisplay values/);
});

test('community-only findings require a preflight from the same registered portal', () => {
  const resortId = 'balderschwang';
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))
    .find(item => item.file === 'regions/alpen.geojson');
  const alpineGeo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const feature = alpineGeo.features.find(item => item.properties?.id === resortId);
  const source = feature.properties.sources.find(item => item.tier === 1);
  const portal = JSON.parse(fs.readFileSync(path.join(root, 'agent/community-sources.json'), 'utf8'))
    .portals.find(item => item.id === 'loipenberichte');
  const checkedAt = '2026-12-21T12:00:00Z';
  const validation = runFindingsReport({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'visual-browser',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId, sourceUrl: source.url, checkedAt
      }
    },
    results: [{
      id: resortId,
      checkedAt,
      reportTimestampKnown: false,
      decision: 'omit',
      sourceTier: 2,
      sourceUrl: portal.origins[0],
      sourceName: portal.label,
      accessMode: 'visual-browser',
      reason: 'No current-season report was visible.',
      availability: null,
      record: null,
      updated: '',
      evidenceDate: '',
      evidenceQuote: ''
    }]
  });

  assert.equal(validation.status, 1);
  assert.match(validation.stderr, /a community-only findings envelope requires a preflight from that registered portal/);
});

test('findings CLI reports help, missing input, and malformed JSON distinctly', () => {
  const validator = path.join(root, 'scripts/validate-status-findings.js');
  const missing = spawnSync(process.execPath, [validator], { cwd: root, encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Usage: node scripts\/validate-status-findings\.js/);

  const help = spawnSync(process.execPath, [validator, '--help'], { cwd: root, encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stderr, /Usage: node scripts\/validate-status-findings\.js/);

  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'malformed.json');
  fs.writeFileSync(findingsPath, '{invalid json');
  try {
    const malformed = spawnSync(process.execPath, [validator, findingsPath], { cwd: root, encoding: 'utf8' });
    assert.equal(malformed.status, 1);
    assert.match(malformed.stderr, /Cannot load findings or resort catalog/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('community report validation rejects missing and malformed visible report dates', () => {
  const portals = JSON.parse(fs.readFileSync(path.join(root, 'agent/community-sources.json'), 'utf8')).portals;
  const portal = portals.find(item => item.id === 'loipenberichte');
  const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
  const region = regions.find(item => {
    const geo = JSON.parse(fs.readFileSync(path.join(root, item.file), 'utf8'));
    return geo.features.some(feature => feature.properties?.id === 'balderschwang');
  });
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const resortIds = geo.features.filter(feature => feature.properties?.featureType === 'resort')
    .slice(0, 2).map(feature => feature.properties.id);
  const sourceUrl = portal.origins[0];
  const checkedAt = '2026-12-21T12:00:00Z';
  const result = (id, reportTimestampKnown, evidenceDate, sourceName = portal.label) => ({
    id, checkedAt, reportTimestampKnown, decision: 'reportable', sourceTier: 2,
    sourceUrl, sourceName, updated: evidenceDate, evidenceDate,
    evidenceQuote: 'Teilweise geöffnet und gespurt.', availability: 'partial',
    accessMode: 'visual-browser', record: null
  });
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'invalid-community-dates.json');
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: resortIds,
    worker: {
      webAccess: 'visual-browser',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId: resortIds[0], sourceUrl, checkedAt
      }
    },
    results: [
      result(resortIds[0], false, '', 'Unregistriertes Portal'),
      result(resortIds[1], true, 'kein gültiges Datum')
    ]
  }));

  try {
    const validation = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(validation.status, 1);
    assert.match(validation.stderr, /community candidates require a visible source report date/);
    assert.match(validation.stderr, /community evidenceDate must be a valid German report date/);
    assert.match(validation.stderr, /community sourceName must match its registered portal label/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('browser-only community sources validate blocked access and evidence claims', () => {
  const portal = JSON.parse(fs.readFileSync(path.join(root, 'agent/community-sources.json'), 'utf8'))
    .portals.find(item => item.id === 'loipenberichte');
  const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
  const region = regions.find(item => {
    const geo = JSON.parse(fs.readFileSync(path.join(root, item.file), 'utf8'));
    return geo.features.some(feature => feature.properties?.id === 'balderschwang');
  });
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const resortIds = geo.features.filter(feature => feature.properties?.featureType === 'resort')
    .slice(0, 2).map(feature => feature.properties.id);
  const sourceUrl = portal.origins[0];
  const checkedAt = '2026-12-21T12:00:00Z';
  const blocked = (id, blockedReason, reportTimestampKnown, reason, availability, record, updated = '', evidenceDate = '', evidenceQuote = '') => ({
    id, checkedAt, reportTimestampKnown, decision: 'blocked', sourceTier: 2,
    sourceUrl, sourceName: portal.label, accessMode: 'http-only', blockedReason,
    reason, availability, record, updated, evidenceDate, evidenceQuote
  });
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'invalid-community-blocked-results.json');
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: resortIds,
    worker: {
      webAccess: 'visual-browser',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId: resortIds[0], sourceUrl, checkedAt
      }
    },
    results: [
      blocked(resortIds[0], 'browser-start-error', false, '', null, null),
      blocked(resortIds[1], 'other', true, '', 'partial', {}, '21.12.2026', '21.12.2026', 'Heute geöffnet')
    ]
  }));

  try {
    const validation = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(validation.status, 1);
    assert.match(validation.stderr, /browser-start-error requires accessMode none/);
    assert.match(validation.stderr, /browser\/DOM failure requires a browser access attempt/);
    assert.match(validation.stderr, /blocked decision requires a specific failure reason/);
    assert.match(validation.stderr, /blocked result must have null availability and record/);
    assert.match(validation.stderr, /blocked result must not claim status evidence or a report timestamp/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('findings CLI rejects an invalid preflight URL', () => {
  const region = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'))[0];
  const geo = JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8'));
  const resortId = geo.features.find(feature => feature.properties?.featureType === 'resort').properties.id;
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-findings-'));
  const findingsPath = path.join(temporaryDirectory, 'invalid-preflight-url.json');
  fs.writeFileSync(findingsPath, JSON.stringify({
    protocolVersion: 2,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [resortId],
    worker: {
      webAccess: 'http-only',
      preflight: {
        status: 'passed', opened: true, relevantContentVisible: true,
        resortId, sourceUrl: 'not a URL', checkedAt: '2026-12-21T12:00:00Z'
      }
    },
    results: []
  }));

  try {
    const validation = spawnSync(process.execPath, [path.join(root, 'scripts/validate-status-findings.js'), findingsPath], {
      cwd: root,
      encoding: 'utf8'
    });
    assert.equal(validation.status, 1);
    assert.match(validation.stderr, /preflight sourceUrl must match a registered status page/);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
