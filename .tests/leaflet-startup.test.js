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
  click() { if (!this.disabled) this.listeners.get('click')?.(); }
}

test('Leaflet load failure shows an accessible retry and a later success initializes once', () => {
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
  let initCount = 0;

  load({ document, scriptUrl: 'https://cdn.example/leaflet.js', panel, message, retryButton, onLoad() { initCount += 1; } });
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://cdn.example/leaflet.js');
  assert.equal(panel.hidden, true);
  assert.equal(retryButton.hidden, true);

  scripts[0].onerror();
  assert.equal(panel.hidden, false);
  assert.equal(panel.getAttribute('role'), 'alert');
  assert.match(message.textContent, /Loipenliste und Karte konnten nicht geladen werden/);
  assert.equal(retryButton.hidden, false);
  assert.equal(retryButton.disabled, false);

  retryButton.click();
  assert.equal(scripts.length, 2);
  assert.equal(scripts[0].removed, true);
  assert.equal(panel.getAttribute('role'), 'status');
  assert.equal(panel.getAttribute('aria-busy'), 'true');
  assert.match(message.textContent, /werden erneut geladen/);
  assert.equal(retryButton.hidden, true);
  assert.equal(retryButton.disabled, true);
  scripts[1].onerror();
  assert.equal(retryButton.hidden, false);

  retryButton.click();
  assert.equal(scripts.length, 3);
  scripts[2].onload();
  scripts[0].onload();
  assert.equal(panel.hidden, true);
  assert.equal(initCount, 1);
});
