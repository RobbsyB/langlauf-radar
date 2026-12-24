'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'scripts', 'community-reports.js'), 'utf8');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createRuntime(fetchImpl, getCurrentPosition) {
  const feedback = { textContent: '' };
  const submitButton = { disabled: false };
  let clickHandler;
  let submitHandler;
  let closeHandler;
  const dialog = {
    isOpen: false,
    addEventListener() {},
    querySelector(selector) {
      if (selector === '.community-report-feedback') return feedback;
      if (selector === '.community-report-close') return { addEventListener(type, handler) { if (type === 'click') closeHandler = handler; } };
      if (selector === '.community-report-submit') return submitButton;
      return null;
    },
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
  const document = {
    getElementById(id) {
      if (id === 'community-report-dialog') return dialog;
      if (id === 'community-report-form') return form;
      return null;
    },
    addEventListener(type, handler) { if (type === 'click') clickHandler = handler; },
    querySelector() { return null; }
  };
  const window = {
    COMMUNITY_REPORTS_API_URL: 'https://reports.test/api/trail-reports',
    communityReportLogic: { locationSubmissionMessage: () => 'Danke!' },
    setTimeout() {}
  };
  vm.runInNewContext(source, {
    document,
    window,
    navigator: { geolocation: { getCurrentPosition } },
    fetch: fetchImpl,
    CSS: { escape: value => value },
    console
  });

  return {
    dialog,
    form,
    feedback,
    submitButton,
    openArea(areaId) {
      clickHandler({ target: { closest: () => ({ dataset: { trailReportArea: areaId } }) } });
    },
    closeDialog() { closeHandler(); },
    submit(event = { preventDefault() {} }) { return submitHandler(event); },
    tags
  };
}

test('submission keeps its original area and form values while geolocation is pending', async () => {
  const geolocationResult = deferred();
  const postResponse = deferred();
  const postRequests = [];
  const runtime = createRuntime((url, options) => {
    postRequests.push({ url, options });
    return postResponse.promise;
  }, resolve => { geolocationResult.promise.then(resolve); });

  runtime.openArea('first-area');
  runtime.form.elements.condition.value = 'good';
  runtime.form.elements.verify_location.checked = true;
  runtime.form.elements.comment.value = 'First area report';
  runtime.tags[0].checked = true;
  const submission = runtime.submit();

  await Promise.resolve();
  assert.equal(runtime.submitButton.disabled, true);

  runtime.closeDialog();
  runtime.openArea('second-area');
  runtime.form.elements.condition.value = 'closed';
  runtime.form.elements.comment.value = 'Second area report';
  runtime.tags[1].checked = true;
  geolocationResult.resolve({ coords: { latitude: 46.5, longitude: 7.1 } });

  while (postRequests.length === 0) await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(JSON.parse(postRequests[0].options.body), {
    area_id: 'first-area',
    condition: 'good',
    tags: ['classic'],
    comment: 'First area report',
    latitude: 46.5,
    longitude: 7.1
  });

  postResponse.resolve({ ok: true, status: 201, async json() { return { report: {} }; } });
  await submission;
});
