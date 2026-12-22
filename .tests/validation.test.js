'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

function runScript(relativePath) {
  return spawnSync(process.execPath, [path.join(root, relativePath)], {
    cwd: root,
    encoding: 'utf8'
  });
}

test('published status data passes its consistency validator', () => {
  const result = runScript('scripts/validate-status-data.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('community portal regression checks pass', () => {
  const result = runScript('scripts/test-community-portal-validation.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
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
