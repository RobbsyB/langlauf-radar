'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'scripts', 'community-reports.js'), 'utf8');

function deferred() {
  let resolve;
  const promise = new Promise(resolvePromise => { resolve = resolvePromise; });
  return { promise, resolve };
}

function createRuntime(fetchImpl, geolocation = null) {
  const feedback = { textContent: '' };
  const submitButton = { disabled: false };
  const delayedCallbacks = [];
  let clickHandler;
  let submitHandler;
  let closeHandler;
  let cancelHandler;
  const dialog = {
    isOpen: false,
    querySelector(selector) {
      if (selector === '.community-report-feedback') return feedback;
      if (selector === '.community-report-close') return { addEventListener(type, handler) { if (type === 'click') closeHandler = handler; } };
      if (selector === '.community-report-submit') return submitButton;
      return null;
    },
    addEventListener(type, handler) { if (type === 'cancel') cancelHandler = handler; },
    showModal() { this.isOpen = true; },
    close() { this.isOpen = false; }
  };
  const tags = [
    { value: 'classic', checked: false },
    { value: 'skating', checked: false }
  ];
  const form = {
    elements: {
      condition: { value: '' },
      verify_location: { checked: false },
      comment: { value: '' }
    },
    reset() {
      this.elements.condition.value = '';
      this.elements.verify_location.checked = false;
      this.elements.comment.value = '';
      tags.forEach(tag => { tag.checked = false; });
    },
    querySelectorAll() { return tags.filter(tag => tag.checked); },
    addEventListener(type, handler) { if (type === 'submit') submitHandler = handler; }
  };
  const reportList = {
    children: [],
    childElementCount: 0,
    replaceChildren(...children) { this.children = children; this.childElementCount = children.length; },
    append(...children) { this.children.push(...children); this.childElementCount = this.children.length; }
  };
  const document = {
    getElementById(id) {
      if (id === 'community-report-dialog') return dialog;
      if (id === 'community-report-form') return form;
      return null;
    },
    addEventListener(type, handler) { if (type === 'click') clickHandler = handler; },
    querySelector() { return { querySelector: () => reportList }; },
    createElement() {
      return {
        className: '', textContent: '', children: [], childElementCount: 0,
        append(...children) { this.children.push(...children); this.childElementCount = this.children.length; }
      };
    }
  };
  const window = {
    COMMUNITY_REPORTS_API_URL: 'https://reports.test/api/trail-reports',
    communityReportLogic: { formatReportTime: () => '', reportedNearbyLocationLabel: () => '', isGpsVerified: () => false },
    setTimeout(callback) { delayedCallbacks.push(callback); }
  };
  vm.runInNewContext(source, {
    document,
    window,
    navigator: geolocation ? { geolocation } : {},
    fetch: fetchImpl,
    CSS: { escape: value => value },
    console
  });

  return {
    dialog,
    form,
    feedback,
    submitButton,
    delayedCallbacks,
    reportList,
    reports: window.communityTrailReports,
    openArea(areaId) {
      clickHandler({ target: { closest: () => ({ dataset: { trailReportArea: areaId } }) } });
    },
    closeDialog() { closeHandler(); },
    cancelDialog() { cancelHandler?.({}); },
    submit(event = { preventDefault() {} }) { return submitHandler(event); },
    tags
  };
}

test('a late POST response refreshes only its submitted area and cannot close a reopened dialog', async () => {
  const postResponses = [deferred(), deferred()];
  let postCount = 0;
  const getAreas = [];
  const runtime = createRuntime((url, options = {}) => {
    if (options.method === 'POST') return postResponses[postCount++].promise;
    getAreas.push(new URL(url).searchParams.get('area_id'));
    return Promise.resolve({ ok: true, async json() { return { reports: [] }; } });
  });

  runtime.openArea('first-area');
  runtime.form.elements.condition.value = 'good';
  const submission = runtime.submit();
  await Promise.resolve();
  assert.equal(runtime.submitButton.disabled, true);

  runtime.closeDialog();
  runtime.openArea('second-area');
  assert.equal(runtime.dialog.isOpen, true);
  runtime.form.elements.condition.value = 'good';
  const newerSubmission = runtime.submit();
  await Promise.resolve();
  assert.equal(runtime.submitButton.disabled, true);
  const newerFeedback = runtime.feedback.textContent;
  const refreshStart = getAreas.length;
  postResponses[0].resolve({ ok: true, status: 201, async json() { return { report: {} }; } });
  await submission;

  assert.deepEqual(getAreas.slice(refreshStart), ['first-area']);
  assert.equal(runtime.feedback.textContent, newerFeedback);
  assert.equal(runtime.submitButton.disabled, true);
  runtime.delayedCallbacks.forEach(callback => callback());
  assert.equal(runtime.dialog.isOpen, true);
  assert.equal(postCount, 2);
  void newerSubmission;
});

test('closing the dialog while location is pending cancels the unsent report', async () => {
  let resolveLocation;
  let postCount = 0;
  const refreshedAreas = [];
  const runtime = createRuntime((url, options = {}) => {
    if (options.method === 'POST') postCount += 1;
    else refreshedAreas.push(new URL(url).searchParams.get('area_id'));
    return Promise.resolve({ ok: true, status: 201, async json() { return { report: {} }; } });
  }, {
    getCurrentPosition(resolve) { resolveLocation = resolve; }
  });

  runtime.openArea('first-area');
  runtime.form.elements.condition.value = 'good';
  runtime.form.elements.verify_location.checked = true;
  const submission = runtime.submit();
  await Promise.resolve();

  runtime.closeDialog();
  resolveLocation({ coords: { latitude: 46.5, longitude: 6.9 } });
  await submission;

  assert.equal(postCount, 0);
  assert.deepEqual(refreshedAreas, []);
});

test('rate-limit feedback describes a total report limit without claiming an area-specific repeat', async () => {
  const runtime = createRuntime(async (_url, options = {}) => {
    if (options.method === 'POST') return { ok: false, status: 429, async json() { return { error: 'rate_limited' }; } };
    return { ok: true, async json() { return { reports: [] }; } };
  });
  runtime.openArea('first-area');
  runtime.form.elements.condition.value = 'good';

  await runtime.submit();

  assert.match(runtime.feedback.textContent, /zu viele Hinweise/);
  assert.doesNotMatch(runtime.feedback.textContent, /für dieses Gebiet/);
});

test('a late older community report load cannot replace a newer refresh response', async () => {
  const responses = [deferred(), deferred()];
  let requestCount = 0;
  const runtime = createRuntime(() => responses[requestCount++].promise);
  assert.equal(typeof runtime.reports?.load, 'function');

  const initialLoad = runtime.reports.load('first-area');
  const refreshedLoad = runtime.reports.load('first-area', { refresh: true });

  responses[1].resolve({
    ok: true,
    async json() { return { reports: [{ condition: 'closed', created_at: '2026-12-24T12:00:00Z' }] }; }
  });
  await refreshedLoad;

  responses[0].resolve({
    ok: true,
    async json() { return { reports: [{ condition: 'good', created_at: '2026-12-24T11:00:00Z' }] }; }
  });
  await initialLoad;

  assert.equal(requestCount, 2);
  assert.equal(runtime.reportList.children[0].children[0].children[1].textContent, 'Nicht fahrbar / Geschlossen');
});
