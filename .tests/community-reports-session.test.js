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

function createRuntime(fetchImpl) {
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
    childElementCount: 0,
    replaceChildren() { this.childElementCount = 0; },
    append() { this.childElementCount += 1; }
  };
  const document = {
    getElementById(id) {
      if (id === 'community-report-dialog') return dialog;
      if (id === 'community-report-form') return form;
      return null;
    },
    addEventListener(type, handler) { if (type === 'click') clickHandler = handler; },
    querySelector() { return { querySelector: () => reportList }; },
    createElement() { return { className: '', textContent: '', childElementCount: 0 }; }
  };
  const window = {
    COMMUNITY_REPORTS_API_URL: 'https://reports.test/api/trail-reports',
    communityReportLogic: { formatReportTime: () => '', isGpsVerified: () => false },
    setTimeout(callback) { delayedCallbacks.push(callback); }
  };
  vm.runInNewContext(source, {
    document,
    window,
    navigator: {},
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
