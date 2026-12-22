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
const dayLabelStart = source.indexOf('  function dayLabel(', end);
const dayLabelEnd = source.indexOf('\n  function weatherIcon', dayLabelStart);
if (dayLabelStart < 0 || dayLabelEnd < 0) throw new Error('Could not locate the weather day label function in index.html');
const dayLabelSource = source.slice(dayLabelStart, dayLabelEnd);

function createWeatherRuntime(fetchImpl = async () => ({ ok: false, status: 500 }), now = Date.now()) {
  let currentTime = now instanceof Date ? now.getTime() : Number(now);
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [currentTime])); }
    static now() { return currentTime; }
  }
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
    Date: FakeDate,
    URLSearchParams,
    console: { error: (...args) => errors.push(args.join(' ')) },
    formatTemperature: value => Number.isFinite(value) ? `${Math.round(value)}°` : '–',
    formatMillimeters: value => Number.isFinite(value) ? value.toFixed(1) : '–',
    weatherIcon: () => '☀️'
  };
  vm.runInNewContext(`${weatherSource}\n${dayLabelSource}\nglobalThis.weather = { getCachedWeather, cacheWeather, getWeatherRetryUntil, setWeatherRetryUntil, renderLiveWeather, setWeatherUnavailable, loadLiveWeather, WEATHER_CACHE_PREFIX, WEATHER_RETRY_KEY };`, context);
  return {
    weather: context.weather, values, elements, errors,
    TestDate: FakeDate,
    setNow(value) { currentTime = value instanceof Date ? value.getTime() : Number(value); }
  };
}

function dailyWeather(base = 0, dates = null) {
  if (!dates) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
    const start = Date.parse(`${fields.year}-${fields.month}-${fields.day}T00:00:00Z`);
    dates = Array.from({ length: 4 }, (_, index) => new Date(start + index * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  }
  return {
    daily: {
      time: dates,
      weather_code: [0, 1, 2, 3],
      temperature_2m_min: [base, base + 1, base + 2, base + 3],
      temperature_2m_max: [base + 4, base + 5, base + 6, base + 7],
      precipitation_sum: [0, 1, 2, 3]
    }
  };
}

module.exports = { createWeatherRuntime, dailyWeather };
