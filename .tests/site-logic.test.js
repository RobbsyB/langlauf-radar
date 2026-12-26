'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { berlinDateKey, cachePromise, eventDateKey, formatFreshnessLabel, matchesResortFilters, getVisibleTrailLoadIds, parseFavoriteIds, parseSharedView, toggleFavorite, getChangeFeedState, normalizeCheckedAtDisplay } = require('../scripts/site-logic.js');

test('resort filters combine search, region, status and feature choices', () => {
  const item = {
    id: 'bretterschachten', name: 'Bretterschachten', regionName: 'Bayerischer Wald',
    regionId: 'bayerischer-wald', availability: 'open', freshnessClass: 'freshness-current', webcams: [{ id: 'cam' }]
  };
  const filters = {
    query: 'BAYERISCHER', regionId: 'bayerischer-wald', availability: new Set(['open']),
    freshness: new Set(['freshness-current']), favoritesOnly: true, trailsOnly: true, webcamsOnly: true
  };

  assert.equal(matchesResortFilters(item, filters, new Set([item.id]), new Set([item.id])), true);
  assert.equal(matchesResortFilters(item, { ...filters, regionId: 'erzgebirge' }, new Set([item.id]), new Set([item.id])), false);
  assert.equal(matchesResortFilters(item, filters, new Set(), new Set([item.id])), false);
  assert.equal(matchesResortFilters(item, filters, new Set([item.id]), new Set()), false);
  assert.equal(matchesResortFilters({ ...item, webcams: [] }, filters, new Set([item.id]), new Set([item.id])), false);
});

test('automatic trail loading requires zoom 11, an eligible resort, a visible marker and viewport inclusion', () => {
  const items = [
    { id: 'inside', lat: 48, lng: 11 },
    { id: 'outside', lat: 50, lng: 12 },
    { id: 'filtered', lat: 48, lng: 11 },
    { id: 'hidden', lat: 48, lng: 11 },
    { id: 'no-trails', lat: 48, lng: 11 }
  ];
  const visibleResortIds = new Set(['inside', 'outside', 'filtered', 'no-trails']);
  const availableTrailIds = new Set(['inside', 'outside', 'filtered', 'hidden']);
  const bounds = { contains: ([lat, lng]) => lat < 49 && lng < 12 };
  const options = { bounds, visibleResortIds, availableTrailIds, hasMarker: id => id !== 'filtered' };

  assert.deepEqual(getVisibleTrailLoadIds(items, { ...options, zoom: 10.99 }), []);
  assert.deepEqual(getVisibleTrailLoadIds(items, { ...options, zoom: 11 }), ['inside']);
});

test('resort filters allow empty criteria and reject each missing feature', () => {
  const item = { id: 'one', name: '', regionName: '', availability: 'unknown', freshnessClass: 'freshness-none' };
  const emptyFilters = {
    query: '', regionId: '', availability: new Set(), freshness: new Set(),
    favoritesOnly: false, trailsOnly: false, webcamsOnly: false
  };
  assert.equal(matchesResortFilters(item, emptyFilters, new Set(), new Set()), true);
  assert.equal(matchesResortFilters({ ...item, availability: 'open' }, { ...emptyFilters, availability: new Set(['closed']) }, new Set(), new Set()), false);
  assert.equal(matchesResortFilters({ ...item, freshnessClass: 'freshness-current' }, { ...emptyFilters, freshness: new Set(['freshness-none']) }, new Set(), new Set()), false);
  assert.equal(matchesResortFilters(item, { ...emptyFilters, query: 'nicht da' }, new Set(), new Set()), false);
  assert.equal(matchesResortFilters(item, { ...emptyFilters, webcamsOnly: true }, new Set(), new Set()), false);
});

test('favorite storage keeps only known string IDs and rejects malformed JSON', () => {
  const knownIds = new Set(['bretterschachten', 'bodenmais']);
  assert.deepEqual(parseFavoriteIds('["bretterschachten", "unknown", 3]', knownIds), new Set(['bretterschachten']));
  assert.deepEqual(parseFavoriteIds('null', knownIds), new Set());
  assert.throws(() => parseFavoriteIds('{bad json', knownIds), SyntaxError);
});

test('toggling a favorite adds it once and removes it on the next toggle', () => {
  const ids = new Set();
  assert.equal(toggleFavorite(ids, 'bretterschachten'), true);
  assert.equal(toggleFavorite(ids, 'bretterschachten'), false);
  assert.deepEqual(ids, new Set());
});

test('change feed defaults to favorite events and prompts when no favorites exist', () => {
  const events = [{ resortId: 'one' }, { resortId: 'two' }, { resortId: '' }, null];
  assert.deepEqual(getChangeFeedState(events, new Set(['two']), 'favorites'), {
    state: 'events', events: [{ resortId: 'two' }]
  });
  assert.deepEqual(getChangeFeedState(events, new Set(), 'favorites'), { state: 'no-favorites', events: [] });
});

test('change feed can show all events and reports an empty selection', () => {
  const events = [{ resortId: 'one' }, { resortId: 'two' }];
  assert.deepEqual(getChangeFeedState(events, new Set(), 'all'), { state: 'events', events });
  assert.deepEqual(getChangeFeedState([], new Set(['one']), 'favorites'), { state: 'empty', events: [] });
});

test('checked-at display removes repeated label prefixes and keeps the timestamp', () => {
  assert.equal(normalizeCheckedAtDisplay('Geprüft: Geprüft: 21.12.2026, 13:55 Uhr'), '21.12.2026, 13:55 Uhr');
  assert.equal(normalizeCheckedAtDisplay('Geprüft 21.12.2026, 13:55 Uhr'), '21.12.2026, 13:55 Uhr');
  assert.equal(normalizeCheckedAtDisplay('21.12.2026, 13:55 Uhr'), '21.12.2026, 13:55 Uhr');
  assert.equal(normalizeCheckedAtDisplay('  '), '');
});

test('shared map view accepts valid coordinates and rejects out-of-range values', () => {
  assert.deepEqual(parseSharedView('48.123,11.456,10'), { latitude: 48.123, longitude: 11.456, zoom: 10 });
  for (const invalid of ['', '91,11,10', '-91,11,10', '48,181,10', '48,-181,10', '48,11,21', '48,11,-1', '48,11,10,extra', '48,11', 'x,11,10']) {
    assert.equal(parseSharedView(invalid), null, invalid);
  }
});

test('event dates use explicit date fields and reject impossible dates', () => {
  assert.equal(eventDateKey({ startDate: '2027-01-03T10:00:00+01:00' }, 'startDate'), '2027-01-03');
  assert.equal(eventDateKey({ startsAt: '2027-01-04T10:00:00+01:00' }, 'endDate'), '2027-01-04');
  assert.equal(eventDateKey({ endDate: '2027-01-05', startsAt: '2027-01-04' }, 'endDate'), '2027-01-05');
  assert.equal(eventDateKey({}, 'startDate'), '');
  assert.equal(eventDateKey({ startDate: '2027-01-03', endsAt: '2027-01-04' }, 'other'), '2027-01-03');
  assert.equal(eventDateKey({ startDate: '2027-02-30' }, 'startDate'), '');
  assert.equal(eventDateKey({ startDate: 'unknown' }, 'startDate'), '');
});

test('event day keys use the Europe/Berlin calendar date across UTC midnight', () => {
  assert.equal(berlinDateKey('2026-03-29T22:30:00Z'), '2026-03-30');
  assert.equal(berlinDateKey('2026-10-25T22:30:00Z'), '2026-10-25');
});

test('freshness badge uses the absolute source report date for an older report', () => {
  const item = {
    sourceTier: 1,
    updated: '18.12.2026, 10:59 Uhr',
    freshnessLabel: 'Tier 1 · heute 10:59 Uhr',
    freshnessClass: 'freshness-current'
  };

  assert.equal(formatFreshnessLabel(item, new Date('2026-12-23T09:00:00Z')), 'Tier 1 · 18.12.2026, 10:59 Uhr');
  assert.equal(item.freshnessClass, 'freshness-current');
});

test('freshness badge uses heute for a report from the current Berlin day', () => {
  const item = {
    sourceTier: 1,
    updated: '23.12.2026, 07:49 Uhr',
    freshnessLabel: 'Tier 1 · heute 07:49 Uhr',
    freshnessClass: 'freshness-current'
  };

  assert.equal(formatFreshnessLabel(item, new Date('2026-12-23T09:00:00Z')), 'Tier 1 · heute 07:49 Uhr');
});

test('freshness badge changes at Berlin midnight and preserves the report time', () => {
  const item = {
    sourceTier: 1,
    updated: '22.12.2026, 23:59 Uhr',
    freshnessLabel: 'Tier 1 · heute 23:59 Uhr',
    freshnessClass: 'freshness-current'
  };

  assert.equal(formatFreshnessLabel(item, new Date('2026-12-22T22:59:00Z')), 'Tier 1 · heute 23:59 Uhr');
  assert.equal(formatFreshnessLabel(item, new Date('2026-12-22T23:01:00Z')), 'Tier 1 · 22.12.2026, 23:59 Uhr');
});

test('freshness badge handles a single-digit report hour across Berlin midnight', () => {
  const item = { sourceTier: 1, updated: '26.12.2026, 9:05 Uhr', freshnessLabel: 'Tier 1 · heute 9:05 Uhr' };
  assert.equal(formatFreshnessLabel(item, new Date('2026-12-26T22:59:00Z')), 'Tier 1 · heute 9:05 Uhr');
  assert.equal(formatFreshnessLabel(item, new Date('2026-12-26T23:01:00Z')), 'Tier 1 · 26.12.2026, 9:05 Uhr');
});

test('freshness badge preserves the unknown-date label without using checkedAt', () => {
  const item = {
    sourceTier: 1,
    updated: '',
    updatedDisplay: 'Update-Datum unbekannt',
    freshnessLabel: 'Update-Datum unbekannt',
    checkedAt: '2026-12-23T09:00:00Z',
    freshnessClass: 'freshness-none'
  };

  assert.equal(formatFreshnessLabel(item, new Date('2026-12-23T09:00:00Z')), 'Update-Datum unbekannt');
});

test('freshness badge supports date-only reports and keeps their tier qualifier', () => {
  const item = {
    sourceTier: 2,
    updated: '09.12.2026',
    freshnessLabel: 'Tier 2 · älter / Aggregator',
    freshnessClass: 'freshness-older'
  };

  assert.equal(formatFreshnessLabel(item, new Date('2026-12-23T09:00:00Z')), 'Tier 2 · 09.12.2026 · älter / Aggregator');
});

test('failed cached trail loads can retry and successful loads remain cached', async () => {
  assert.equal(typeof cachePromise, 'function', 'trail cache must evict rejected promises');
  const cache = new Map();
  let attempts = 0;
  const load = () => {
    const cached = cache.get('resort-one');
    if (cached) return cached.promise;
    const entry = { promise: null };
    const promise = Promise.resolve().then(() => {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary fetch failure');
      return { type: 'FeatureCollection', features: [] };
    });
    return cachePromise(cache, 'resort-one', entry, promise, () => null);
  };

  assert.equal(await load(), null);
  assert.equal(cache.has('resort-one'), false);
  const loaded = await load();
  const successfulEntry = cache.get('resort-one');
  assert.deepEqual(loaded, { type: 'FeatureCollection', features: [] });
  assert.equal(await load(), loaded);
  assert.equal(cache.get('resort-one'), successfulEntry);
  assert.equal(attempts, 2);
});

