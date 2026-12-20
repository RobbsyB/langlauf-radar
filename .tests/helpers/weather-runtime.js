'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const indexPath = path.resolve(__dirname, '..', '..', 'index.html');
const source = fs.readFileSync(indexPath, 'utf8');
const start = source.indexOf('  const WEATHER_CACHE_PREFIX =');
const end = source.indexOf('\n  function buildMobileInfoPanel', start);
if (start < 0 || end < 0) throw new Error('Could not locate the weather functions in index.html');
const weatherSource = source.slice(start, end);

function createWeatherRuntime(fetchImpl = async () => ({ ok: false, status: 500 })) {
  const values = new Map();
  const elements = new Map();
  const errors = [];
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const document = {
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, {
          textContent: '', innerHTML: '', title: '',
          removeAttribute(name) { if (name === 'title') this.title = ''; }
        });
      }
      return elements.get(id);
    }
  };
  const context = {
    localStorage,
    document,
    fetch: fetchImpl,
    URLSearchParams,
    console: { error: (...args) => errors.push(args.join(' ')) },
    formatTemperature: value => Number.isFinite(value) ? `${Math.round(value)}°` : '–',
    formatMillimeters: value => Number.isFinite(value) ? value.toFixed(1) : '–',
    dayLabel: (_date, index) => ['Heute', 'Morgen', 'Mi.', 'Do.'][index],
    weatherIcon: () => '☀️'
  };
  vm.runInNewContext(`${weatherSource}\nglobalThis.weather = { getCachedWeather, cacheWeather, getWeatherRetryUntil, setWeatherRetryUntil, renderLiveWeather, setWeatherUnavailable, loadLiveWeather, WEATHER_CACHE_PREFIX, WEATHER_RETRY_KEY };`, context);
  return { weather: context.weather, values, elements, errors };
}

function dailyWeather(base = 0) {
  return {
    daily: {
      time: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'],
      weather_code: [0, 1, 2, 3],
      temperature_2m_min: [base, base + 1, base + 2, base + 3],
      temperature_2m_max: [base + 4, base + 5, base + 6, base + 7],
      precipitation_sum: [0, 1, 2, 3]
    }
  };
}

module.exports = { createWeatherRuntime, dailyWeather };
