#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const errors = [];

function fail(message) { errors.push(message); }
function readJson(file) { return JSON.parse(fs.readFileSync(path.resolve(root, file), 'utf8')); }
function parseGermanDate(value) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?:,\s*(\d{1,2}):(\d{2})\s*Uhr)?$/.exec(value || '');
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const date = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  if (date.getUTCFullYear() !== Number(yyyy) || date.getUTCMonth() !== Number(mm) - 1 || date.getUTCDate() !== Number(dd)) return null;
  return date;
}
function normalizedHost(raw) {
  try { return new URL(raw).hostname.toLowerCase().replace(/^www\./, ''); }
  catch { return ''; }
}
function sourceAllowed(feature, tier, url) {
  const host = normalizedHost(url);
  return Boolean(host && (feature.properties.sources || []).some(source =>
    source.tier === tier && normalizedHost(source.url) === host));
}
function loadResorts() {
  const regions = readJson('regions.json');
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
  return { regions, byId, byRegion };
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
  if (report.protocolVersion !== 1) fail('protocolVersion must be 1');
  if (!['ready', 'blocked'].includes(report.status)) fail('status must be ready or blocked');
  if (!Array.isArray(report.assignedResortIds) || report.assignedResortIds.length === 0) fail('assignedResortIds must not be empty');
  if ((report.assignedResortIds || []).length > 10) fail('one findings envelope may cover at most 10 resort IDs');
  if (!Array.isArray(report.results)) fail('results must be an array');
  const assigned = new Set(report.assignedResortIds || []);
  if (assigned.size !== (report.assignedResortIds || []).length) fail('assignedResortIds contains duplicates');
  for (const id of assigned) if (!regionResorts.has(id)) fail('Assigned resort is not in this region: ' + id);

  const access = report.worker?.webAccess;
  const preflight = report.worker?.preflight || {};
  if (report.status === 'blocked') {
    if (access !== 'none' || preflight.status !== 'blocked') fail('blocked envelope requires webAccess none and preflight status blocked');
    if ((report.results || []).length !== 0) fail('blocked envelope must not contain resort results');
  } else {
    if (!['headless-js', 'visual-browser', 'http-only'].includes(access)) fail('ready envelope requires usable independent web access');
    if (preflight.status !== 'passed' || preflight.opened !== true || preflight.relevantContentVisible !== true) fail('ready envelope requires a passed page-content preflight');
    if (!assigned.has(preflight.resortId)) fail('preflight resortId must be assigned to this worker');
    const preflightFeature = regionResorts.get(preflight.resortId);
    if (preflightFeature && !sourceAllowed(preflightFeature, null, preflight.sourceUrl)) {
      // Preflight can use any registered tier; the strict tier match is checked on findings.
      const host = normalizedHost(preflight.sourceUrl);
      if (!host || !(preflightFeature.properties.sources || []).some(source => normalizedHost(source.url) === host)) {
        fail('preflight sourceUrl must match a registered source for its resort');
      }
    }
    if (!Number.isFinite(Date.parse(preflight.checkedAt || ''))) fail('preflight.checkedAt must be an ISO timestamp');
    const results = report.results || [];
    const seen = new Set();
    for (const item of results) {
      if (!item || typeof item !== 'object') { fail('Each result must be an object'); continue; }
      if (!assigned.has(item.id)) fail('Result is outside assignedResortIds: ' + item.id);
      if (seen.has(item.id)) fail('Duplicate result id: ' + item.id);
      seen.add(item.id);
      if (!['reportable', 'omit'].includes(item.decision)) fail(item.id + ': decision must be reportable or omit');
      if (item.decision === 'omit') {
        if (!item.reason || !item.reason.trim()) fail(item.id + ': omit decision requires a reason');
        if (item.record !== null || item.availability !== null) fail(item.id + ': omitted result must have null record and availability');
        continue;
      }
      const feature = regionResorts.get(item.id);
      if (!feature) { fail(item.id + ': resort is not registered in this region'); continue; }
      if (!['open', 'partial', 'closed'].includes(item.availability)) fail(item.id + ': invalid availability');
      if (![1, 2].includes(item.sourceTier)) fail(item.id + ': sourceTier must be 1 or 2');
      if (!sourceAllowed(feature, item.sourceTier, item.sourceUrl)) fail(item.id + ': source URL host/tier is not registered in GeoJSON');
      if (!item.evidenceQuote || item.evidenceQuote.trim().length < 8) fail(item.id + ': evidenceQuote must include the relevant source statement');
      const evidenceDate = parseGermanDate(item.evidenceDate);
      if (!evidenceDate || evidenceDate < new Date(Date.UTC(2026, 10, 1))) fail(item.id + ': evidenceDate must be a valid date from 01.11.2026 onward');
      if (!item.record || typeof item.record !== 'object') { fail(item.id + ': reportable result needs a complete record'); continue; }
      const required = ['id','availability','markerColor','markerRadius','displayOrder','ampel','sourceTier','status','details','updated','updatedDisplay','updatedCompact','freshnessLabel','freshnessClass','lastSnowfall','sourceName','sourceUrl','webcamUrl'];
      for (const key of required) if (!Object.hasOwn(item.record, key)) fail(item.id + ': record missing ' + key);
      const record = item.record;
      if (record.id !== item.id) fail(item.id + ': record id mismatch');
      if (record.availability !== item.availability) fail(item.id + ': record availability mismatch');
      if (record.sourceTier !== item.sourceTier || record.sourceUrl !== item.sourceUrl) fail(item.id + ': record source differs from finding');
      if (!['open', 'partial', 'closed'].includes(record.availability)) fail(item.id + ': invalid record availability');
      if (record.availability === 'closed' && (record.sourceTier !== 1 || record.ampel !== 'red')) fail(item.id + ': closure requires Tier 1 and red ampel');
      if (record.sourceTier === 2 && (record.availability === 'closed' || record.ampel === 'red' || record.ampel === 'green')) fail(item.id + ': Tier 2 cannot establish closure or green/red ampel');
      if (!['green','orange','red'].includes(record.ampel)) fail(item.id + ': invalid ampel');
      const updatedDate = parseGermanDate(record.updated);
      if (!updatedDate || (evidenceDate && updatedDate.getTime() !== evidenceDate.getTime())) fail(item.id + ': record.updated must match evidenceDate and use DD.MM.YYYY with optional time');
      if (typeof record.sourceName !== 'string' || record.sourceName.length > 21) fail(item.id + ': sourceName must be concise (max 21 characters)');
      if (!Array.isArray(feature.properties.sources) || !feature.properties.sources.some(source => source.tier === item.sourceTier && normalizedHost(source.url) === normalizedHost(item.sourceUrl))) fail(item.id + ': registered source is missing');
      if (item.sourceName !== record.sourceName || item.updated !== record.updated) fail(item.id + ': finding metadata must match its proposed record');
    }
    for (const id of assigned) if (!seen.has(id)) fail('Missing result for assigned resort: ' + id);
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
  console.log('Status findings valid: ' + report.results.length + ' assigned resorts covered for ' + report.regionId + '.');
}
main();
