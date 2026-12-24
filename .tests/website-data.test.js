'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { eventDateKey } = require('../scripts/site-logic.js');

const root = path.resolve(__dirname, '..');
const readJson = relativePath => JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

function runFilterReset(mapPaneVisible) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const resetStart = html.indexOf('const resetFilters = () => {');
  const resetEnd = html.indexOf('\n      };', resetStart);
  assert.ok(resetStart >= 0 && resetEnd >= 0, 'filter reset handler must exist');
  const resetSource = `${html.slice(resetStart, resetEnd + '\n      };'.length)}\nresetFilters`;
  const filterState = {
    query: 'example', regionId: 'region', availability: new Set(['open']), freshness: new Set(['freshness-current']),
    favoritesOnly: true, trailsOnly: true, webcamsOnly: true
  };
  const mapView = { center: [47.1, 8.2], zoom: 9 };
  let pendingFilteredMapFit = false;
  let shareUrlUpdates = 0;
  const resetFilters = vm.runInNewContext(resetSource, {
    filterState,
    syncFilterControls() {},
    applyFilters({ fitMap = false, shareUrl = false } = {}) {
      if (fitMap) {
        if (mapPaneVisible) {
          mapView.center = [49.0, 11.0];
          mapView.zoom = 6;
        } else pendingFilteredMapFit = true;
      }
      if (shareUrl) shareUrlUpdates += 1;
    }
  });

  resetFilters();
  return { filterState, mapView, pendingFilteredMapFit, shareUrlUpdates };
}

test('region catalog entries point to valid GeoJSON and have unique resort IDs', () => {
  const regions = readJson('regions.json');
  const regionIds = new Set();
  const resortIds = new Set();

  assert.ok(regions.length > 0);
  for (const region of regions) {
    assert.ok(region.id && region.name && region.file);
    assert.equal(regionIds.has(region.id), false, `duplicate region id: ${region.id}`);
    regionIds.add(region.id);
    assert.ok(path.resolve(root, region.file).startsWith(root + path.sep), `region path escapes repository: ${region.file}`);

    const collection = readJson(region.file);
    assert.equal(collection.type, 'FeatureCollection', region.file);
    assert.ok(Array.isArray(collection.features), region.file);
    for (const feature of collection.features) {
      if (feature.properties?.featureType !== 'resort') continue;
      const { id } = feature.properties;
      assert.equal(typeof id, 'string', `${region.file} resort is missing an id`);
      assert.equal(resortIds.has(id), false, `duplicate resort id: ${id}`);
      resortIds.add(id);
      assert.equal(feature.geometry?.type, 'Point', `${id} must have point coordinates`);
      const [longitude, latitude] = feature.geometry.coordinates;
      assert.ok(Number.isFinite(longitude) && longitude >= -180 && longitude <= 180, `${id} longitude is invalid`);
      assert.ok(Number.isFinite(latitude) && latitude >= -90 && latitude <= 90, `${id} latitude is invalid`);
    }
  }

  const dataIds = readJson('data.json').loipen.map(item => item.id);
  assert.equal(new Set(dataIds).size, dataIds.length, 'status dataset contains duplicate resort IDs');
  assert.deepEqual(new Set(dataIds), resortIds, 'each resort must have exactly one published status record');
});

test('available trail IDs each resolve to a GeoJSON FeatureCollection', () => {
  const index = readJson('trails/trails-index.json');
  assert.ok(Array.isArray(index.availableTrails));
  assert.equal(new Set(index.availableTrails).size, index.availableTrails.length, 'trail index contains duplicate IDs');

  for (const id of index.availableTrails) {
    assert.match(id, /^[a-z0-9][a-z0-9_-]*$/i, `unsafe trail id: ${id}`);
    const collection = readJson(`trails/${id}.geojson`);
    assert.equal(collection.type, 'FeatureCollection', `${id} trail file must be a FeatureCollection`);
    assert.ok(Array.isArray(collection.features), `${id} trail features must be an array`);
  }
});

test('event catalog has unique IDs, valid locations, dates, time zones and source links', () => {
  const events = readJson('events.json').events;
  const ids = new Set();
  assert.ok(Array.isArray(events));

  for (const event of events) {
    assert.equal(typeof event.id, 'string');
    assert.equal(ids.has(event.id), false, `duplicate event id: ${event.id}`);
    ids.add(event.id);
    assert.ok(event.title && event.venue && (event.seriesId || event.seriesIds?.length), `event ${event.id} needs a title, venue and series`);
    assert.ok(Number.isFinite(event.lat) && event.lat >= -90 && event.lat <= 90, `${event.id} latitude is invalid`);
    assert.ok(Number.isFinite(event.lng) && event.lng >= -180 && event.lng <= 180, `${event.id} longitude is invalid`);
    assert.ok(eventDateKey(event, 'startDate'), `${event.id} startDate is invalid`);
    assert.ok(eventDateKey(event, 'endDate'), `${event.id} endDate is invalid`);
    assert.ok(eventDateKey(event, 'startDate') <= eventDateKey(event, 'endDate'), `${event.id} date range is reversed`);
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: event.timeZone }), `${event.id} time zone is invalid`);
    assert.match(event.sourceUrl, /^https:\/\//, `${event.id} source URL must use HTTPS`);
  }
});

test('published change history has valid, unique events for known resorts in newest-first order', () => {
  const history = readJson('changes.json');
  const resortIds = new Set(readJson('data.json').loipen.map(item => item.id));
  const eventIds = new Set();
  let previousTimestamp = Infinity;
  const availabilityValues = new Set(['open', 'partial', 'closed', 'unknown']);

  assert.equal(history.version, 1);
  assert.equal(history.windowHours, 72);
  assert.ok(Array.isArray(history.events));
  for (const event of history.events) {
    assert.match(event.id, /^[a-f0-9]{24}$/i, 'event id must be a stable 24-character hash');
    assert.equal(eventIds.has(event.id), false, `duplicate event id: ${event.id}`);
    eventIds.add(event.id);
    assert.ok(resortIds.has(event.resortId), `unknown resort in history: ${event.resortId}`);
    assert.equal(event.changeType, 'status-changed');
    assert.ok(event.summary && event.detectedAtDisplay);
    assert.ok(availabilityValues.has(event.previous?.availability), `invalid previous availability: ${event.id}`);
    assert.ok(availabilityValues.has(event.current?.availability), `invalid current availability: ${event.id}`);
    assert.notEqual(event.previous.availability, event.current.availability, `event must describe a real availability transition: ${event.id}`);
    assert.ok(event.sourceTier === null || event.sourceTier === 1 || event.sourceTier === 2, `invalid source tier: ${event.id}`);
    if (event.sourceUrl) assert.match(event.sourceUrl, /^https?:\/\//, `invalid source URL: ${event.id}`);
    const timestamp = Date.parse(event.detectedAt);
    assert.ok(Number.isFinite(timestamp), `invalid event timestamp: ${event.id}`);
    assert.ok(timestamp <= previousTimestamp, 'change history must be sorted newest first');
    previousTimestamp = timestamp;
  }
});

test('main page includes the unit-tested site logic module', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<script src="scripts\/site-logic\.js"><\/script>/);
});

test('desktop and mobile freshness badges use the source-date formatter', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal((html.match(/LanglaufSiteLogic\.formatFreshnessLabel\(item\)/g) || []).length, 2);
  assert.equal((html.match(/class="freshness-badge \$\{escapeHtml\(item\.freshnessClass\)\}">\$\{escapeHtml\(freshnessLabel\)\}/g) || []).length, 2);
});

test('main page uses the retryable cache for resort trail loads', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /LanglaufSiteLogic\.cachePromise\(trailDataCache, resortId, cacheEntry, loadPromise/);
});

test('main page exposes an accessible recovery action if Leaflet fails to load', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="leaflet-startup-error"[^>]*role="alert"[^>]*hidden/);
  assert.match(html, /id="leaflet-startup-message"[^>]*>[^<]*Loipenliste und Karte konnten nicht geladen werden/);
  assert.match(html, /id="leaflet-startup-retry"[^>]*>Erneut versuchen</);
  assert.match(html, /<script src="scripts\/leaflet-startup\.js"><\/script>/);
  assert.match(html, /LanglaufLeafletStartup\.load\(/);
});

test('resetting filters preserves the desktop map view and shares cleared filters', () => {
  const result = runFilterReset(true);
  assert.deepEqual(result.filterState, {
    query: '', regionId: '', availability: new Set(), freshness: new Set(),
    favoritesOnly: false, trailsOnly: false, webcamsOnly: false
  });
  assert.deepEqual(result.mapView, { center: [47.1, 8.2], zoom: 9 });
  assert.equal(result.shareUrlUpdates, 1);
});

test('resetting filters does not defer a map fit when the mobile map is hidden', () => {
  const result = runFilterReset(false);
  assert.deepEqual(result.filterState, {
    query: '', regionId: '', availability: new Set(), freshness: new Set(),
    favoritesOnly: false, trailsOnly: false, webcamsOnly: false
  });
  assert.deepEqual(result.mapView, { center: [47.1, 8.2], zoom: 9 });
  assert.equal(result.pendingFilteredMapFit, false);
  assert.equal(result.shareUrlUpdates, 1);
});

test('standalone and modal changes pages load and initialize the shared change feed', () => {
  const mainHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const changesHtml = fs.readFileSync(path.join(root, 'aenderungen.html'), 'utf8');

  assert.match(mainHtml, /<script src="scripts\/change-feed-view\.js"><\/script>/);
  assert.match(mainHtml, /LanglaufChangeFeedView\.initialize\(siteInfoDialogContent\.querySelector\('\.page-content'\)/);
  assert.match(changesHtml, /<script src="scripts\/site-logic\.js"><\/script>\s*<script src="scripts\/change-feed-view\.js"><\/script>/);
  assert.match(changesHtml, /LanglaufChangeFeedView\.initialize\(document\.querySelector\('\.page-content'\)/);
  assert.match(changesHtml, /role="group" aria-label="Gebiete für Änderungen"/);
  assert.match(changesHtml, /id="changes-status"[^>]*role="status" aria-live="polite"/);
});
