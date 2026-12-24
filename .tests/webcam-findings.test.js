'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
const reportRegion = regions.find(region => region.id === 'ostbayern');
const otherRegion = regions.find(region => region.id === 'alpen');
const reportFeatures = JSON.parse(fs.readFileSync(path.join(root, reportRegion.file), 'utf8')).features;
const otherFeatures = JSON.parse(fs.readFileSync(path.join(root, otherRegion.file), 'utf8')).features;
const reportFeature = reportFeatures.find(feature => feature.properties?.featureType === 'resort' && !feature.properties.webcams?.length);
const otherFeature = otherFeatures.find(feature => feature.properties?.featureType === 'resort');
const existingCameraEntry = regions.map(region => ({
  region,
  features: JSON.parse(fs.readFileSync(path.join(root, region.file), 'utf8')).features
})).flatMap(entry => entry.features
  .filter(feature => feature.properties?.featureType === 'resort' && feature.properties.webcams?.length)
  .map(feature => ({ region: entry.region, feature })))[0];
const reportResortId = reportFeature.properties.id;
const otherResortId = otherFeature.properties.id;

function runValidatorInput(content) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'langlauf-webcam-validator-'));
  const inputPath = path.join(directory, 'findings.json');
  fs.writeFileSync(inputPath, content);
  try {
    return spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-webcam-findings.js'), inputPath], {
      cwd: root,
      encoding: 'utf8'
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function runValidator(report) { return runValidatorInput(JSON.stringify(report)); }

function readyReport(preflightResortId) {
  const checkedAt = new Date().toISOString();
  const sourceUrl = 'https://camera.example/resort';
  return {
    protocolVersion: 1,
    regionId: reportRegion.id,
    status: 'ready',
    assignedResortIds: [reportResortId],
    worker: {
      webAccess: 'headless-js',
      preflight: {
        status: 'passed',
        cameraContentVisible: true,
        resortId: preflightResortId,
        sourceUrl,
        checkedAt
      }
    },
    results: [{
      id: reportResortId,
      checkedAt,
      decision: 'none',
      accessMode: 'headless-js',
      reason: 'No camera was listed for this resort.',
      webcams: [],
      inspectedUrls: [sourceUrl]
    }]
  };
}

test('ready webcam preflight must name a resort in the report region', () => {
  const sameRegion = runValidator(readyReport(reportResortId));
  assert.equal(sameRegion.status, 0, `${sameRegion.stdout}\n${sameRegion.stderr}`);

  const crossRegion = runValidator(readyReport(otherResortId));
  assert.equal(crossRegion.status, 1);
  assert.match(crossRegion.stderr, /preflight\.resortId must be in region ostbayern/);
});

function foundReport(region, feature, { updateExisting = false } = {}) {
  const checkedAt = new Date().toISOString();
  const [lng, lat] = feature.geometry.coordinates;
  const imageUrl = 'https://camera.example/resort-snapshot.jpg';
  const webcam = {
    id: updateExisting ? feature.properties.webcams[0].id : 'resort-camera',
    name: 'Resort camera',
    lat,
    lng,
    pageUrl: 'https://camera.example/resort',
    coordinateSourceUrl: 'https://camera.example/location',
    evidenceQuote: 'Camera is identified on the resort page.',
    coordinateEvidenceQuote: 'Coordinates match the resort camera pin.',
    altitudeM: 1200,
    imageUrl,
    imageClickThroughUrl: 'https://camera.example/live',
    imageCheck: {
      checkedAt,
      testedUrl: imageUrl,
      httpStatus: 200,
      contentType: 'image/jpeg',
      naturalWidth: 640,
      naturalHeight: 480,
      accessMode: 'headless-js'
    }
  };
  return {
    protocolVersion: 1,
    regionId: region.id,
    status: 'ready',
    assignedResortIds: [feature.properties.id],
    worker: {
      webAccess: 'headless-js',
      preflight: {
        status: 'passed',
        cameraContentVisible: true,
        resortId: feature.properties.id,
        sourceUrl: webcam.pageUrl,
        checkedAt
      }
    },
    results: [{
      id: feature.properties.id,
      checkedAt,
      decision: 'found',
      accessMode: 'headless-js',
      reason: 'One camera was verified on the resort page.',
      webcams: [webcam],
      ...(updateExisting ? { updateExisting: true } : {})
    }]
  };
}

test('ready findings accept verified new and refreshed webcams', () => {
  const freshCamera = runValidator(foundReport(reportRegion, reportFeature));
  assert.equal(freshCamera.status, 0, `${freshCamera.stdout}\n${freshCamera.stderr}`);

  const refreshedCamera = runValidator(foundReport(existingCameraEntry.region, existingCameraEntry.feature, { updateExisting: true }));
  assert.equal(refreshedCamera.status, 0, `${refreshedCamera.stdout}\n${refreshedCamera.stderr}`);
});

test('webcam validator reports help, malformed input, and non-object roots distinctly', () => {
  const help = spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-webcam-findings.js'), '--help'], {
    cwd: root,
    encoding: 'utf8'
  });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: node scripts\/validate-webcam-findings\.js/);

  const malformed = runValidatorInput('{');
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /Cannot load webcam findings/);

  const invalidRoot = runValidator([]);
  assert.equal(invalidRoot.status, 1);
  assert.match(invalidRoot.stderr, /root value must be an object/);
});

test('blocked webcam envelopes keep their existing cross-region preflight handling', () => {
  const checkedAt = new Date().toISOString();
  const result = runValidator({
    protocolVersion: 1,
    regionId: reportRegion.id,
    status: 'blocked',
    assignedResortIds: [reportResortId],
    worker: {
      webAccess: 'none',
      preflight: {
        status: 'blocked',
        cameraContentVisible: false,
        reason: 'Browser access unavailable.',
        resortId: otherResortId,
        sourceUrl: 'https://camera.example/resort',
        checkedAt
      }
    },
    results: []
  });

  assert.equal(result.status, 2, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /Browser preflight blocked/);
});
