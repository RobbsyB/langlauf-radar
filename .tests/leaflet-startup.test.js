'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { load } = require('../scripts/leaflet-startup.js');

class FakeElement {
  constructor() {
    this.attributes = new Map();
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
  }

  addEventListener(type, listener) { this.listeners.set(type, listener); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  click() { if (!this.disabled) return this.listeners.get('click')?.(); }
}

function makeStartupHarness(onLoad) {
  const scripts = [];
  const document = {
    createElement(tagName) {
      assert.equal(tagName, 'script');
      return { remove() { this.removed = true; } };
    },
    body: { appendChild(script) { scripts.push(script); } }
  };
  const panel = new FakeElement();
  panel.hidden = true;
  panel.setAttribute('role', 'alert');
  const message = new FakeElement();
  const retryButton = new FakeElement();
  retryButton.hidden = true;

  load({ document, scriptUrl: 'https://cdn.example/leaflet.js', panel, message, retryButton, onLoad });
  return { scripts, panel, message, retryButton };
}

test('Leaflet load failure shows an accessible retry and a later success initializes once', async () => {
  let initCount = 0;
  const harness = makeStartupHarness(() => { initCount += 1; });
  assert.equal(harness.scripts.length, 1);
  assert.equal(harness.scripts[0].src, 'https://cdn.example/leaflet.js');
  assert.equal(harness.panel.hidden, true);
  assert.equal(harness.retryButton.hidden, true);

  harness.scripts[0].onerror();
  assert.equal(harness.panel.hidden, false);
  assert.equal(harness.panel.getAttribute('role'), 'alert');
  assert.match(harness.message.textContent, /Loipenliste und Karte konnten nicht geladen werden/);
  assert.equal(harness.retryButton.hidden, false);
  assert.equal(harness.retryButton.disabled, false);

  harness.retryButton.click();
  assert.equal(harness.scripts.length, 2);
  assert.equal(harness.scripts[0].removed, true);
  assert.equal(harness.panel.getAttribute('role'), 'status');
  assert.equal(harness.panel.getAttribute('aria-busy'), 'true');
  assert.match(harness.message.textContent, /werden erneut geladen/);
  assert.equal(harness.retryButton.hidden, true);
  assert.equal(harness.retryButton.disabled, true);
  harness.scripts[1].onerror();
  assert.equal(harness.retryButton.hidden, false);

  harness.retryButton.click();
  assert.equal(harness.scripts.length, 3);
  await harness.scripts[2].onload();
  harness.scripts[0].onload();
  assert.equal(harness.panel.hidden, true);
  assert.equal(initCount, 1);
});

test('required region data failure is announced and retry initializes the dashboard', async () => {
  let regionFetchAttempts = 0;
  let dashboardInitializations = 0;
  const harness = makeStartupHarness(async () => {
    regionFetchAttempts += 1;
    if (regionFetchAttempts === 1) throw new Error('regions/ostbayern.geojson unavailable');
    dashboardInitializations += 1;
    return { features: [] };
  });

  const loggedErrors = [];
  const originalConsoleError = console.error;
  console.error = (...values) => loggedErrors.push(values);
  try {
    await harness.scripts[0].onload();
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(harness.panel.hidden, false);
  assert.equal(harness.panel.getAttribute('role'), 'alert');
  assert.equal(harness.panel.getAttribute('aria-busy'), null);
  assert.match(harness.message.textContent, /Daten konnten nicht geladen werden/);
  assert.equal(harness.retryButton.hidden, false);
  assert.equal(dashboardInitializations, 0);
  assert.equal(loggedErrors.length, 1);

  await harness.retryButton.click();

  assert.equal(harness.scripts.length, 1);
  assert.equal(regionFetchAttempts, 2);
  assert.equal(dashboardInitializations, 1);
  assert.equal(harness.panel.hidden, true);
  assert.equal(harness.retryButton.hidden, true);
});
