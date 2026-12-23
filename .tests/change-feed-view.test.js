'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const siteLogic = require('../scripts/site-logic.js');

const viewSource = fs.readFileSync(path.join(__dirname, '../scripts/change-feed-view.js'), 'utf8');

class Element {
  constructor(tagName = 'div') {
    this.tagName = tagName;
    this.attributes = new Map();
    this.children = [];
    this.dataset = {};
    this.listeners = new Map();
    this.hidden = false;
    this.className = '';
    this._text = '';
  }

  set textContent(value) {
    this.children = [];
    this._text = String(value);
  }

  get textContent() {
    return this._text + this.children.map(child => child.textContent).join('');
  }

  set dateTime(value) { this.setAttribute('datetime', value); }

  append(...nodes) {
    for (const node of nodes) {
      if (node.isFragment) this.children.push(...node.children);
      else this.children.push(node);
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }

  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  click() { this.listeners.get('click')?.(); }
}

function makeContainer() {
  const favorites = new Element('button');
  favorites.dataset.changeScope = 'favorites';
  const all = new Element('button');
  all.dataset.changeScope = 'all';
  const elements = {
    '#changes-list': new Element('ul'),
    '#changes-status': new Element('p'),
    '#changes-no-favorites': new Element('section'),
    '#changes-no-updates': new Element('section')
  };
  const container = {
    querySelector: selector => elements[selector] || null,
    querySelectorAll: selector => selector === '[data-change-scope]' ? [favorites, all] : []
  };
  return { container, elements, favorites, all };
}

function initialize(container, history, resortNames, favoriteIds) {
  const context = {
    document: {
      createElement: tagName => new Element(tagName),
      createDocumentFragment: () => Object.assign(new Element('#fragment'), { isFragment: true })
    },
    LanglaufSiteLogic: siteLogic
  };
  vm.runInNewContext(viewSource, context, { filename: 'change-feed-view.js' });
  context.LanglaufChangeFeedView.initialize(container, history, resortNames, favoriteIds);
}

function rowNames(list) {
  return list.children.map(row => row.children[1].children[0].textContent);
}

test('change feed starts with favorite events and lets the user switch to all areas', () => {
  const { container, elements, favorites, all } = makeContainer();
  initialize(container, { events: [
    { resortId: 'one', current: { availability: 'open' }, summary: 'Gespurt', detectedAt: '2026-12-22T12:00:00Z' },
    { resortId: 'two', current: { availability: 'closed' }, summary: 'Geschlossen', detectedAt: '2026-12-22T11:00:00Z' }
  ] }, new Map([['one', 'Gebiet Eins'], ['two', 'Gebiet Zwei']]), new Set(['two']));

  assert.deepEqual(rowNames(elements['#changes-list']), ['Gebiet Zwei']);
  assert.equal(elements['#changes-list'].hidden, false);
  assert.equal(elements['#changes-no-favorites'].hidden, true);
  assert.equal(elements['#changes-no-updates'].hidden, true);
  assert.equal(favorites.getAttribute('aria-pressed'), 'true');
  assert.equal(all.getAttribute('aria-pressed'), 'false');

  all.click();
  assert.deepEqual(rowNames(elements['#changes-list']), ['Gebiet Eins', 'Gebiet Zwei']);
  assert.equal(favorites.getAttribute('aria-pressed'), 'false');
  assert.equal(all.getAttribute('aria-pressed'), 'true');
});

test('change feed distinguishes no favorites from no matching updates', () => {
  const noFavoritesView = makeContainer();
  initialize(noFavoritesView.container, { events: [{ resortId: 'one' }] }, new Map(), new Set());
  assert.equal(noFavoritesView.elements['#changes-list'].hidden, true);
  assert.equal(noFavoritesView.elements['#changes-no-favorites'].hidden, false);
  assert.equal(noFavoritesView.elements['#changes-no-updates'].hidden, true);

  const emptyView = makeContainer();
  initialize(emptyView.container, { events: [{ resortId: 'one' }] }, new Map(), new Set(['two']));
  assert.equal(emptyView.elements['#changes-no-favorites'].hidden, true);
  assert.equal(emptyView.elements['#changes-no-updates'].hidden, false);
  emptyView.all.click();
  assert.deepEqual(rowNames(emptyView.elements['#changes-list']), ['one']);
  assert.equal(emptyView.elements['#changes-no-updates'].hidden, true);
});

test('change feed renders event content as text and falls back for unknown availability', () => {
  const { container, elements } = makeContainer();
  initialize(container, { events: [{
    resortId: 'unknown-area',
    current: { availability: '<img src=x onerror=alert(1)>' },
    summary: '<script>bad()</script>',
    detectedAt: '2026-12-22T12:00:00Z',
    detectedAtDisplay: '22.12.2026, 13:00 Uhr'
  }] }, new Map(), new Set(['unknown-area']));

  const [row] = elements['#changes-list'].children;
  assert.equal(row.children[0].className, 'change-feed-dot change-feed-dot--unknown');
  assert.equal(rowNames(elements['#changes-list'])[0], 'unknown-area');
  assert.equal(row.children[1].children[1].textContent, '<script>bad()</script>');
  assert.equal(row.children[1].children[2].getAttribute('datetime'), '2026-12-22T12:00:00Z');
  assert.equal(row.children[1].children[2].textContent, '22.12.2026, 13:00 Uhr');
});

test('change feed treats malformed event collections as empty and ignores incomplete markup', () => {
  const { container, elements } = makeContainer();
  initialize(container, { events: 'invalid' }, new Map(), new Set(['one']));
  assert.equal(elements['#changes-no-updates'].hidden, false);

  assert.doesNotThrow(() => initialize({ querySelector: () => null, querySelectorAll: () => [] }, {}, new Map(), new Set()));
  assert.doesNotThrow(() => initialize(null, {}, new Map(), new Set()));
});
