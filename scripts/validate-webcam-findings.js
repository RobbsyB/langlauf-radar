#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const errors = [];

function fail(message) { errors.push(message); }
function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}
function httpUrl(value, label, options = {}) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('must use http(s) without credentials');
    if (options.page && /\.(?:jpe?g|png|gif|webp|avif|json)(?:$|\/)/i.test(url.pathname)) throw new Error('must be a human-readable page URL');
    if (options.page && /(?:^|\/)(?:api|rest|graphql|query|wp-json)(?:\/|$)/i.test(url.pathname)) throw new Error('must not point to an API endpoint');
    return url;
  } catch (error) {
    fail(label + ' ' + (error.message || 'must be an absolute http(s) URL'));
    return null;
  }
}
function haversineKm(aLat, aLng, bLat, bLng) {
  const toRad = value => value * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function loadCatalog() {
  const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
  const byRegion = new Map();
  for (const region of regions) {
    const file = path.resolve(root, region.file);
    if (!file.startsWith(root + path.sep)) throw new Error('Region path escapes repository: ' + region.file);
    const collection = JSON.parse(fs.readFileSync(file, 'utf8'));
    const resorts = new Map();
    for (const feature of collection.features || []) {
      const p = feature.properties || {};
      if (p.featureType !== 'resort') continue;
      if (!p.id || resorts.has(p.id)) fail('Duplicate or missing resort id in ' + region.file);
      resorts.set(p.id, { properties: p, coordinates: feature.geometry?.coordinates || [] });
    }
    byRegion.set(region.id, { region, resorts });
  }
  return byRegion;
}
function main() {
  const inputPath = process.argv[2];
  if (!inputPath || inputPath === '--help') {
    console.log('Usage: node scripts/validate-webcam-findings.js <findings.json>');
    process.exitCode = inputPath === '--help' ? 0 : 1;
    return;
  }
  let report;
  let catalog;
  try {
    report = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), inputPath), 'utf8'));
    catalog = loadCatalog();
  } catch (error) {
    console.error('Cannot load webcam findings or resort catalog: ' + error.message);
    process.exitCode = 1;
    return;
  }
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    console.error('Cannot load webcam findings: the root value must be an object.');
    process.exitCode = 1;
    return;
  }
  const region = catalog.get(report.regionId);
  if (report.protocolVersion !== 1) fail('protocolVersion must be 1');
  if (!region) fail('Unknown regionId: ' + report.regionId);
  const assignedIds = report.assignedResortIds;
  if (!Array.isArray(assignedIds) || assignedIds.length < 1 || assignedIds.length > 5) fail('assignedResortIds must contain 1 to 5 resort IDs');
  const safeAssignedIds = Array.isArray(assignedIds) ? assignedIds : [];
  const assigned = new Set(safeAssignedIds);
  if (assigned.size !== safeAssignedIds.length) fail('assignedResortIds contains duplicates');
  if (!Array.isArray(report.results)) fail('results must be an array');
  const results = Array.isArray(report.results) ? report.results : [];
  if (region) for (const id of assigned) if (!region.resorts.has(id)) fail('Assigned resort is not in region ' + report.regionId + ': ' + id);
  if (!['ready', 'blocked'].includes(report.status)) fail('status must be ready or blocked');

  const worker = report.worker || {};
  const preflight = worker.preflight || {};
  if (report.status === 'blocked') {
    if (worker.webAccess !== 'none' || preflight.status !== 'blocked' || preflight.cameraContentVisible !== false) fail('blocked envelope requires no web access, blocked preflight, and cameraContentVisible false');
    if (typeof preflight.reason !== 'string' || !preflight.reason.trim()) fail('blocked preflight requires a reason');
    if (results.length !== 0) fail('blocked envelope must have no resort results');
    httpUrl(preflight.sourceUrl, 'worker.preflight.sourceUrl', { page: true });
    if (!Number.isFinite(isoDate(preflight.checkedAt))) fail('worker.preflight.checkedAt must be timezone-qualified ISO 8601');
  } else {
    if (!['headless-js', 'visual-browser'].includes(worker.webAccess)) fail('ready envelope requires headless-js or visual-browser access');
    if (preflight.status !== 'passed' || preflight.cameraContentVisible !== true) fail('ready envelope requires a passed preflight with visible camera content');
    if (region && !region.resorts.has(preflight.resortId)) fail('preflight.resortId must be in region ' + report.regionId);
    httpUrl(preflight.sourceUrl, 'worker.preflight.sourceUrl', { page: true });
    const preflightTime = isoDate(preflight.checkedAt);
    if (!Number.isFinite(preflightTime)) fail('worker.preflight.checkedAt must be timezone-qualified ISO 8601');
    else if (Date.now() - preflightTime > 24 * 60 * 60 * 1000 || preflightTime > Date.now() + 5 * 60 * 1000) fail('worker preflight must be no more than 24 hours old and not in the future');
    const seen = new Set();
    for (const item of results) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) { fail('Each result must be an object'); continue; }
      const id = item?.id;
      if (!assigned.has(id)) fail('Result is outside assignedResortIds: ' + id);
      if (seen.has(id)) fail('Duplicate result id: ' + id);
      seen.add(id);
      const resort = region?.resorts.get(id);
      if (!resort) continue;
      const checkedAt = isoDate(item.checkedAt);
      if (!Number.isFinite(checkedAt)) fail(id + ': checkedAt must be timezone-qualified ISO 8601');
      else if (Date.now() - checkedAt > 24 * 60 * 60 * 1000 || checkedAt > Date.now() + 5 * 60 * 1000) fail(id + ': finding must be no more than 24 hours old and not in the future');
      if (!['found', 'none', 'blocked'].includes(item.decision)) fail(id + ': decision must be found, none, or blocked');
      if (!['headless-js', 'visual-browser', 'none'].includes(item.accessMode)) fail(id + ': invalid accessMode');
      if (typeof item.reason !== 'string' || !item.reason.trim()) fail(id + ': reason is required');
      if (!Array.isArray(item.webcams)) { fail(id + ': webcams must be an array'); continue; }
      if (item.decision === 'found' && item.webcams.length === 0) fail(id + ': found decision needs at least one webcam');
      if (item.decision !== 'found' && item.webcams.length !== 0) fail(id + ': none/blocked decision must have an empty webcams array');
      if (item.decision === 'blocked') {
        if (typeof item.blockedReason !== 'string' || !item.blockedReason.trim()) fail(id + ': blocked decision requires blockedReason');
      } else {
        if (item.accessMode === 'none') fail(id + ': found/none decision requires browser access');
        if (item.decision === 'none' && (!Array.isArray(item.inspectedUrls) || item.inspectedUrls.length === 0)) fail(id + ': none decision needs at least one inspected URL');
      }
      const existingWebcams = resort.properties.webcams || [];
      if (item.decision === 'found' && existingWebcams.length) {
        if (item.updateExisting === true) {
          for (const webcam of item.webcams) {
            if (!existingWebcams.some(existing => existing.id === webcam.id)) fail(id + '/' + webcam.id + ': updateExisting may only target an existing webcam ID');
            if (!webcam.imageUrl) fail(id + '/' + webcam.id + ': updateExisting requires a verified imageUrl');
          }
        } else {
          const existingIds = new Set(existingWebcams.map(existing => existing.id));
          for (const webcam of item.webcams) {
            if (existingIds.has(webcam.id)) fail(id + '/' + webcam.id + ': webcam ID already exists; use updateExisting only for an explicitly requested refresh');
          }
        }
      } else if (item.updateExisting === true) {
        fail(id + ': updateExisting requires an existing webcam record');
      }
      const webcamIds = new Set();
      for (const webcam of item.webcams) {
        if (!webcam || typeof webcam !== 'object') { fail(id + ': webcam entry must be an object'); continue; }
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(webcam.id || '')) fail(id + ': webcam id must be a lowercase slug');
        if (webcamIds.has(webcam.id)) fail(id + ': duplicate webcam id ' + webcam.id);
        webcamIds.add(webcam.id);
        if (typeof webcam.name !== 'string' || webcam.name.trim().length < 2) fail(id + ': webcam name is required');
        if (!Number.isFinite(webcam.lat) || webcam.lat < -90 || webcam.lat > 90) fail(id + ': webcam latitude is invalid');
        if (!Number.isFinite(webcam.lng) || webcam.lng < -180 || webcam.lng > 180) fail(id + ': webcam longitude is invalid');
        if (Number.isFinite(webcam.lat) && Number.isFinite(webcam.lng) && resort.coordinates.length >= 2) {
          const [resortLng, resortLat] = resort.coordinates;
          if (haversineKm(resortLat, resortLng, webcam.lat, webcam.lng) > 50) fail(id + '/' + webcam.id + ': camera is over 50 km from resort pin; verify resort match');
        }
        const pageUrl = httpUrl(webcam.pageUrl, id + '/' + webcam.id + '.pageUrl', { page: true });
        let imageUrl = null;
        httpUrl(webcam.coordinateSourceUrl, id + '/' + webcam.id + '.coordinateSourceUrl', { page: true });
        if (typeof webcam.evidenceQuote !== 'string' || webcam.evidenceQuote.trim().length < 8) fail(id + '/' + webcam.id + ': evidenceQuote must identify the camera/resort');
        if (typeof webcam.coordinateEvidenceQuote !== 'string' || webcam.coordinateEvidenceQuote.trim().length < 8) fail(id + '/' + webcam.id + ': coordinateEvidenceQuote must explain how camera coordinates were confirmed');
        if (webcam.imageClickThroughUrl !== undefined) {
          httpUrl(webcam.imageClickThroughUrl, id + '/' + webcam.id + '.imageClickThroughUrl', { page: true });
          if (!webcam.imageUrl) fail(id + '/' + webcam.id + ': imageClickThroughUrl requires imageUrl');
        }
        if (webcam.altitudeM !== undefined && (!Number.isFinite(webcam.altitudeM) || webcam.altitudeM < -500 || webcam.altitudeM > 9000)) fail(id + '/' + webcam.id + ': altitudeM is invalid');
        if (webcam.imageUrl !== undefined) {
          imageUrl = httpUrl(webcam.imageUrl, id + '/' + webcam.id + '.imageUrl');
          const check = webcam.imageCheck;
          if (!check) fail(id + '/' + webcam.id + ': imageUrl requires imageCheck');
          else {
            const imageCheckedAt = isoDate(check.checkedAt);
            if (!Number.isFinite(imageCheckedAt) || Date.now() - imageCheckedAt > 24 * 60 * 60 * 1000 || imageCheckedAt > Date.now() + 5 * 60 * 1000) fail(id + '/' + webcam.id + ': imageCheck must be a recent timezone-qualified timestamp');
            if (check.httpStatus !== 200) fail(id + '/' + webcam.id + ': imageCheck HTTP status must be 200');
            if (!/^image\/(?:jpeg|png|gif|webp|avif)(?:\s*;.*)?$/i.test(check.contentType || '')) fail(id + '/' + webcam.id + ': imageCheck must report a supported image MIME type');
            if (!Number.isInteger(check.naturalWidth) || check.naturalWidth < 1 || !Number.isInteger(check.naturalHeight) || check.naturalHeight < 1) fail(id + '/' + webcam.id + ': imageCheck must confirm positive natural dimensions');
            if (!['headless-js', 'visual-browser'].includes(check.accessMode)) fail(id + '/' + webcam.id + ': imageCheck requires browser verification');
            const testedUrl = httpUrl(check.testedUrl, id + '/' + webcam.id + '.imageCheck.testedUrl');
            if (imageUrl && testedUrl && imageUrl.href !== testedUrl.href) fail(id + '/' + webcam.id + ': imageCheck.testedUrl must exactly match imageUrl');
          }
        } else if (webcam.imageCheck !== undefined) {
          fail(id + '/' + webcam.id + ': imageCheck is only allowed when imageUrl is supplied');
        }
        if (webcam.cacheBustParam !== undefined) fail(id + '/' + webcam.id + ': cacheBustParam is not accepted; use only the directly verified stable image URL');
        if (pageUrl && imageUrl && pageUrl.href === imageUrl.href) fail(id + '/' + webcam.id + ': pageUrl and imageUrl must have different purposes');
      }
    }
    for (const id of assigned) if (!seen.has(id)) fail('Missing result for assigned resort: ' + id);
  }

  if (errors.length) {
    console.error('Webcam findings invalid (' + errors.length + ' issue' + (errors.length === 1 ? '' : 's') + '):');
    for (const error of errors) console.error('- ' + error);
    process.exitCode = 1;
    return;
  }
  if (report.status === 'blocked') {
    console.error('Browser preflight blocked; no resort results can be imported.');
    process.exitCode = 2;
    return;
  }
  const counts = report.results.reduce((total, item) => {
    total[item.decision] = (total[item.decision] || 0) + 1;
    return total;
  }, {});
  console.log('Webcam findings valid for ' + report.regionId + ': ' + (counts.found || 0) + ' found, ' + (counts.none || 0) + ' none, ' + (counts.blocked || 0) + ' blocked.');
}

main();
