'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createWeatherRuntime, dailyWeather } = require('./helpers/weather-runtime.js');

test('weather runtime fixes clock inputs and renders missing measurements safely', async () => {
  const firstTime = Date.parse('2026-12-21T12:00:00Z');
  const runtime = createWeatherRuntime(async () => ({
    ok: true,
    json: async () => ({ daily: {
      time: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'],
      weather_code: [null, null, null, null],
      temperature_2m_min: [null, null, null, null],
      temperature_2m_max: [null, null, null, null],
      precipitation_sum: [null, null, null, null]
    } })
  }), new Date(firstTime));

  runtime.setNow(new Date(firstTime + 1000));
  assert.equal(runtime.TestDate.now(), firstTime + 1000);
  assert.equal(new runtime.TestDate().getTime(), firstTime + 1000);
  assert.equal(new runtime.TestDate(0).getTime(), 0);
  runtime.setNow(firstTime);

  const item = { id: 'missing-measurements', lat: 48, lng: 11 };
  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.match(item.liveWeatherHtml, /– \/ –/);
  assert.match(item.liveWeatherHtml, /– mm/);
});

test('weather API request includes all required daily fields and renders every view', async () => {
  let requestUrl;
  const runtime = createWeatherRuntime(async url => {
    requestUrl = new URL(url);
    return { ok: true, json: async () => dailyWeather(2) };
  });
  const item = { id: 'one', lat: 48.1, lng: 11.5 };
  let refreshes = 0;

  await runtime.weather.loadLiveWeather([item], {}, { refresh() { refreshes += 1; } });

  assert.equal(requestUrl.origin, 'https://api.open-meteo.com');
  assert.equal(requestUrl.pathname, '/v1/forecast');
  assert.equal(requestUrl.searchParams.get('latitude'), '48.1');
  assert.equal(requestUrl.searchParams.get('longitude'), '11.5');
  assert.equal(requestUrl.searchParams.get('daily'), 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_sum');
  assert.equal(requestUrl.searchParams.get('timezone'), 'Europe/Berlin');
  assert.equal(requestUrl.searchParams.get('forecast_days'), '4');
  assert.match(runtime.elements.get('weather-today-one').innerHTML, /2°\/6°/);
  assert.match(runtime.elements.get('weather-full-one').innerHTML, /weather-days/);
  assert.match(item.liveWeatherHtml, /weather-days/);
  assert.equal(refreshes, 1);
  assert.ok(runtime.values.has(`${runtime.weather.WEATHER_CACHE_PREFIX}one`));
});

test('Berlin midnight aligns desktop summary and mobile day labels by forecast date', async () => {
  const runtime = createWeatherRuntime(async () => ({
    ok: true,
    json: async () => dailyWeather(1, ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'])
  }), Date.parse('2026-12-20T23:05:00Z'));
  const item = { id: 'berlin-midnight', lat: 52.5, lng: 13.4 };

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.match(runtime.elements.get('weather-today-berlin-midnight').innerHTML, /2°\/6°/);
  assert.match(item.liveWeatherHtml, /desktop-day-label[^>]*>Heute<\/span>/);
  assert.match(item.liveWeatherHtml, /mobile-day-label[^>]*>Heute<\/span>/);
  assert.equal((item.liveWeatherHtml.match(/<div class="weather-day">/g) || []).length, 3);
  assert.doesNotMatch(item.liveWeatherHtml, /1° \/ 5°/);
});

test('default weather runtime reports an unavailable forecast when the API responds with an error', async () => {
  const runtime = createWeatherRuntime();
  const item = { id: 'default-fetch', lat: 48, lng: 11 };

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.match(item.liveWeatherHtml, /nicht verfügbar/);
  assert.equal(runtime.errors.length, 1);
  assert.match(runtime.errors[0], /Open-Meteo HTTP 500/);
});

test('single-location and multi-location API responses both render', async () => {
  const items = [{ id: 'one', lat: 48, lng: 11 }, { id: 'two', lat: 49, lng: 12 }];
  const runtime = createWeatherRuntime(async () => ({
    ok: true,
    json: async () => [dailyWeather(1), dailyWeather(10)]
  }));

  await runtime.weather.loadLiveWeather(items, {}, { refresh() {} });

  assert.match(runtime.elements.get('weather-today-one').innerHTML, /1°\/5°/);
  assert.match(runtime.elements.get('weather-today-two').innerHTML, /10°\/14°/);
});

test('HTTP 429 records a retry window and marks uncached weather unavailable', async () => {
  let calls = 0;
  const runtime = createWeatherRuntime(async () => { calls += 1; return { ok: false, status: 429 }; });
  const item = { id: 'one', lat: 48, lng: 11 };

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });
  const retryUntil = runtime.weather.getWeatherRetryUntil();
  assert.ok(retryUntil > Date.now());
  assert.match(item.liveWeatherHtml, /nicht verfügbar/);
  assert.equal(calls, 1);

  await runtime.weather.loadLiveWeather([{ id: 'two', lat: 49, lng: 12 }], {}, { refresh() {} });
  assert.equal(calls, 1, 'a stored 429 cooldown should suppress another request');
});

test('fresh cache is used without contacting Open-Meteo', async () => {
  let calls = 0;
  const runtime = createWeatherRuntime(async () => { calls += 1; throw new Error('network should not be used'); });
  const item = { id: 'cached', lat: 48, lng: 11 };
  runtime.weather.cacheWeather(item, dailyWeather(4));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.equal(calls, 0);
  assert.match(item.liveWeatherHtml, /weather-days/);
});

test('same-day cache is reused across UTC midnight while Berlin remains on the same day', async () => {
  let calls = 0;
  const runtime = createWeatherRuntime(async () => { calls += 1; throw new Error('network should not be used'); }, Date.parse('2026-12-20T23:05:00Z'));
  const item = { id: 'same-berlin-day', lat: 48, lng: 11 };
  runtime.weather.cacheWeather(item, dailyWeather(4, ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.equal(calls, 0);
  assert.match(runtime.elements.get('weather-today-same-berlin-day').innerHTML, /4°\/8°/);
});

test('a fresh cache starting yesterday is refreshed even when it contains today', async () => {
  let calls = 0;
  const now = Date.parse('2026-12-20T23:05:00Z');
  const runtime = createWeatherRuntime(async () => {
    calls += 1;
    return { ok: true, json: async () => dailyWeather(20, ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']) };
  }, now);
  const item = { id: 'pre-midnight-cache', lat: 48, lng: 11 };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}${item.id}`, JSON.stringify({
    latitude: item.lat, longitude: item.lng, savedAt: now - 5 * 60 * 1000,
    data: dailyWeather(3, ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'])
  }));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.equal(calls, 1);
  assert.match(runtime.elements.get('weather-today-pre-midnight-cache').innerHTML, /20°\/24°/);
});

test('stale cache remains visible when refresh fails', async () => {
  const runtime = createWeatherRuntime(async () => { throw new Error('offline'); });
  const item = { id: 'stale', lat: 48, lng: 11 };
  const staleRecord = {
    latitude: item.lat,
    longitude: item.lng,
    savedAt: Date.now() - 2 * 60 * 60 * 1000,
    data: dailyWeather(3)
  };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}stale`, JSON.stringify(staleRecord));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.match(item.liveWeatherHtml, /weather-cache-note/);
  assert.match(runtime.elements.get('weather-today-stale').title, /Zwischengespeicherte Wetterdaten/);
});

test('cached forecasts with old coordinates or age are ignored', () => {
  const runtime = createWeatherRuntime();
  const item = { id: 'moved', lat: 48, lng: 11 };
  const staleRecord = { latitude: 47, longitude: 11, savedAt: Date.now() - 25 * 60 * 60 * 1000, data: dailyWeather() };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}moved`, JSON.stringify(staleRecord));

  assert.equal(runtime.weather.getCachedWeather(item), null);
});

test('malformed forecasts become unavailable instead of rendering partial cards', async () => {
  const runtime = createWeatherRuntime(async () => ({ ok: true, json: async () => ({ daily: { time: ['2026-12-20'] } }) }));
  const item = { id: 'short', lat: 48, lng: 11 };
  let refreshes = 0;

  await runtime.weather.loadLiveWeather([item], {}, { refresh() { refreshes += 1; } });

  assert.match(item.liveWeatherHtml, /nicht verfügbar/);
  assert.equal(runtime.elements.get('weather-today-short').textContent, '–');
  assert.equal(runtime.elements.get('weather-full-short').textContent, 'Live-Wetter nicht verfügbar');
  assert.equal(refreshes, 1);
});

test('429 cooldown keeps stale forecast visible for cached resorts', async () => {
  const runtime = createWeatherRuntime(async () => ({ ok: false, status: 429 }));
  const item = { id: 'cached-429', lat: 48, lng: 11 };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}cached-429`, JSON.stringify({
    latitude: item.lat,
    longitude: item.lng,
    savedAt: Date.now() - 2 * 60 * 60 * 1000,
    data: dailyWeather(6)
  }));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.match(item.liveWeatherHtml, /weather-cache-note/);
  assert.match(runtime.elements.get('weather-today-cached-429').innerHTML, /6°\/10°/);
});

test('429 cooldown keeps only date-aligned cached days and preserves its cache note', async () => {
  let calls = 0;
  const now = Date.parse('2026-12-20T23:05:00Z');
  const runtime = createWeatherRuntime(async () => { calls += 1; return { ok: false, status: 429 }; }, now);
  const item = { id: 'midnight-429', lat: 48, lng: 11 };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}${item.id}`, JSON.stringify({
    latitude: item.lat, longitude: item.lng, savedAt: now - 5 * 60 * 1000,
    data: dailyWeather(6, ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'])
  }));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.equal(calls, 1);
  assert.ok(runtime.weather.getWeatherRetryUntil() > now);
  assert.match(runtime.elements.get('weather-today-midnight-429').innerHTML, /7°\/11°/);
  assert.match(item.liveWeatherHtml, /weather-cache-note/);
  assert.match(item.liveWeatherHtml, /desktop-day-label[^>]*>Heute<\/span>/);
  assert.equal((item.liveWeatherHtml.match(/<div class="weather-day">/g) || []).length, 3);
  assert.doesNotMatch(item.liveWeatherHtml, /6° \/ 10°/);

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });
  assert.equal(calls, 1, 'the stored 429 cooldown should suppress another request');
});

test('cached forecast without today never labels yesterday as Heute', async () => {
  const now = Date.parse('2026-12-20T23:05:00Z');
  const runtime = createWeatherRuntime(async () => ({ ok: false, status: 429 }), now);
  const item = { id: 'missing-today', lat: 48, lng: 11 };
  runtime.values.set(`${runtime.weather.WEATHER_CACHE_PREFIX}${item.id}`, JSON.stringify({
    latitude: item.lat, longitude: item.lng, savedAt: now - 5 * 60 * 1000,
    data: dailyWeather(6, ['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24'])
  }));

  await runtime.weather.loadLiveWeather([item], {}, { refresh() {} });

  assert.equal(runtime.elements.get('weather-today-missing-today').textContent, '–');
  assert.match(item.liveWeatherHtml, /weather-cache-note/);
  assert.doesNotMatch(item.liveWeatherHtml, /desktop-day-label[^>]*>Heute<\/span>/);
  assert.doesNotMatch(item.liveWeatherHtml, /mobile-day-label[^>]*>Heute<\/span>/);
  assert.match(item.liveWeatherHtml, /desktop-day-label[^>]*>Morgen<\/span>/);
  assert.doesNotMatch(item.liveWeatherHtml, /6° \/ 10°/);
});

test('more than 100 resorts are requested in sequential batches', async () => {
  const sizes = [];
  let active = 0;
  let maximumActive = 0;
  const runtime = createWeatherRuntime(async url => {
    const requestUrl = new URL(url);
    const count = requestUrl.searchParams.get('latitude').split(',').length;
    sizes.push(count);
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await Promise.resolve();
    active -= 1;
    return { ok: true, json: async () => Array.from({ length: count }, () => dailyWeather()) };
  });
  const items = Array.from({ length: 205 }, (_, index) => ({ id: `r${index}`, lat: 45 + index / 1000, lng: 10 + index / 1000 }));

  await runtime.weather.loadLiveWeather(items, {}, { refresh() {} });

  assert.deepEqual(sizes, [100, 100, 5]);
  assert.equal(maximumActive, 1);
});
