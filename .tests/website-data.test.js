'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { eventDateKey } = require('../scripts/site-logic.js');

const root = path.resolve(__dirname, '..');
const readJson = relativePath => JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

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

test('main page includes the unit-tested site logic module', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<script src="scripts\/site-logic\.js"><\/script>/);
});
