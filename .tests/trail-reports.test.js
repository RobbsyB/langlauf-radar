'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { formatReportTime, isGpsVerified } = require('../scripts/community-report-logic.js');

const root = path.resolve(__dirname, '..');
const areas = JSON.parse(fs.readFileSync(path.join(root, 'functions/_shared/areas.json'), 'utf8'));
let handlersPromise;

function loadHandlers() {
  if (!handlersPromise) {
    handlersPromise = import('../functions/_shared/trail-report-service.mjs')
      .then(({ createTrailReportHandlers }) => createTrailReportHandlers(areas));
  }
  return handlersPromise;
}

function createDb({ results = [], prior = null } = {}) {
  const calls = [];
  const insertedReports = [];
  return {
    calls,
    insertedReports,
    prepare(sql) {
      const call = { sql, values: null, ran: false };
      calls.push(call);
      const statement = {
        bind(...values) { call.values = values; return statement; },
        async all() { return { results }; },
        async first() { return prior; },
        async run() {
          call.ran = true;
          if (!call.sql.includes('WHERE NOT EXISTS')) return { success: true, meta: { changes: 1 } };
          const values = call.values;
          const blocked = prior || insertedReports.some(report => report.areaId === values[8]
            && report.createdAt > values[9] && values.slice(10).includes(report.reporterHash));
          if (blocked) return { success: true, meta: { changes: 0 } };
          insertedReports.push({ areaId: values[1], reporterHash: values[6], createdAt: values[7] });
          return { success: true, meta: { changes: 1 } };
        }
      };
      return statement;
    }
  };
}

function makePost(body, { ip = '203.0.113.15', userAgent = 'trail-reports-test', rawBody } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', 'user-agent': userAgent });
  if (ip) headers.set('CF-Connecting-IP', ip);
  return new Request('https://reports.test/api/trail-reports', {
    method: 'POST',
    headers,
    body: rawBody ?? JSON.stringify(body)
  });
}

async function json(response) {
  return response.json();
}

const validBody = () => ({ area_id: 'rotbuehl', condition: 'good', tags: ['classic'], comment: 'Spur gut' });

// The community panel formats recent, yesterday, vorgestern and dated entries distinctly.
test('report timestamps use relative time, yesterday, vorgestern, then a date', () => {
  const now = new Date(2026, 5, 10, 12, 0);
  assert.match(formatReportTime(new Date(2026, 5, 10, 11, 0), now), /Stunde/);
  assert.match(formatReportTime(new Date(2026, 5, 9, 10, 30), now), /^Gestern, 10:30$/);
  assert.match(formatReportTime(new Date(2026, 5, 8, 9, 15), now), /^Vorgestern, 09:15$/);
  assert.match(formatReportTime(new Date(2026, 5, 7, 8, 0), now), /07\.06\.2026/);
  assert.equal(formatReportTime('invalid', now), '');
});

test('only successful GPS verification gets the extra badge label', () => {
  assert.equal(isGpsVerified({ is_gps_verified: true }), true);
  assert.equal(isGpsVerified({ is_gps_verified: 1 }), true);
  assert.equal(isGpsVerified({ is_gps_verified: false }), false);
  assert.equal(isGpsVerified({ is_gps_verified: 0 }), false);
  assert.equal(isGpsVerified({}), false);
  assert.equal(isGpsVerified(null), false);
});

test('report timestamp uses minutes for reports less than one hour old', () => {
  const now = new Date(2026, 5, 10, 12, 0);
  assert.match(formatReportTime(new Date(2026, 5, 10, 11, 45), now), /Minute/);
});

test('GET returns each recent report with safe tags and verified state, capped at 20', async () => {
  const { onRequestGet } = await loadHandlers();
  const db = createDb({ results: [{
    id: 'one', condition: 'good', comment: null, tags_json: '["classic","unknown","classic"]',
    is_gps_verified: 1, created_at: new Date().toISOString()
  }] });
  const response = await onRequestGet({
    request: new Request('https://reports.test/api/trail-reports?area_id=rotbuehl'),
    env: { DB: db }
  });
  const result = await json(response);
  assert.equal(response.status, 200);
  assert.deepEqual(result.reports[0].tags, ['classic', 'classic']);
  assert.equal(result.reports[0].is_gps_verified, 1);
  assert.match(db.calls[0].sql, /created_at >= \?/);
  assert.match(db.calls[0].sql, /ORDER BY created_at DESC/);
  assert.equal(db.calls[0].values[0], 'rotbuehl');
  assert.equal(db.calls[0].values[2], 20);
  assert.ok(Date.parse(db.calls[0].values[1]) > Date.now() - 7 * 24 * 60 * 60 * 1000 - 1000);
});

test('GET rejects unknown areas without querying the database', async () => {
  const { onRequestGet } = await loadHandlers();
  const db = createDb();
  const response = await onRequestGet({
    request: new Request('https://reports.test/api/trail-reports?area_id=not-a-resort'),
    env: { DB: db }
  });
  assert.equal(response.status, 400);
  assert.equal((await json(response)).error, 'unknown_area');
  assert.equal(db.calls.length, 0);
});

test('GET rejects inherited property names as unknown areas', async () => {
  const { onRequestGet } = await loadHandlers();
  for (const areaId of ['constructor', 'toString', '__proto__']) {
    const db = createDb();
    const response = await onRequestGet({
      request: new Request(`https://reports.test/api/trail-reports?area_id=${encodeURIComponent(areaId)}`),
      env: { DB: db }
    });
    assert.equal(response.status, 400, areaId);
    assert.equal((await json(response)).error, 'unknown_area', areaId);
    assert.equal(db.calls.length, 0, areaId);
  }
});

test('GET hides malformed stored tag data instead of failing the report list', async () => {
  const { onRequestGet } = await loadHandlers();
  const db = createDb({ results: [{ id: 'one', tags_json: '{bad json' }] });
  const response = await onRequestGet({
    request: new Request('https://reports.test/api/trail-reports?area_id=rotbuehl'),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await json(response)).reports[0].tags, []);
});

test('POST saves a normal community hint without coordinates or GPS verification', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const response = await onRequestPost({ request: makePost(validBody()), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.is_gps_verified, false);
  assert.equal(db.calls[0].values[5], 0);
  assert.equal(db.calls[0].values[4], '["classic"]');
  assert.doesNotMatch(db.calls[0].sql, /latitude|longitude/i);
});

test('POST accepts omitted optional tags and comment', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const response = await onRequestPost({
    request: makePost({ area_id: 'rotbuehl', condition: 'good' }),
    env: { DB: db, REPORT_HASH_SECRET: 'test-secret' }
  });
  assert.equal(response.status, 201);
  assert.deepEqual(db.calls[0].values[4], '[]');
  assert.equal(db.calls[0].values[3], null);
});

test('POST verifies a voluntary location inside the area radius', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const body = { ...validBody(), latitude: areas.rotbuehl.lat, longitude: areas.rotbuehl.lng };
  const response = await onRequestPost({ request: makePost(body), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.is_gps_verified, true);
  assert.equal(db.calls[0].values[5], 1);
  assert.equal(db.calls[0].values.some(value => value === body.latitude || value === body.longitude), false);
});

test('POST still saves an out-of-area voluntary attempt as an unverified hint', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const body = { ...validBody(), latitude: 0, longitude: 0 };
  const response = await onRequestPost({ request: makePost(body), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.is_gps_verified, false);
  assert.equal(db.calls[0].values[5], 0);
});

test('POST rejects incomplete or invalid optional coordinates', async () => {
  const { onRequestPost } = await loadHandlers();
  for (const location of [{ latitude: 49 }, { latitude: 91, longitude: 12 }, { latitude: 49, longitude: -181 }]) {
    const db = createDb();
    const response = await onRequestPost({
      request: makePost({ ...validBody(), ...location }),
      env: { DB: db, REPORT_HASH_SECRET: 'test-secret' }
    });
    assert.equal(response.status, 400);
    assert.equal((await json(response)).error, 'invalid_location');
    assert.equal(db.calls.some(call => call.ran), false);
  }
});

test('POST validates area, condition, tag, and comment length', async () => {
  const { onRequestPost } = await loadHandlers();
  const cases = [
    [{ ...validBody(), area_id: 'missing' }, 'unknown_area'],
    [{ ...validBody(), condition: 'maybe' }, 'invalid_condition'],
    [{ ...validBody(), tags: ['made-up'] }, 'invalid_tags'],
    [{ ...validBody(), tags: 'classic' }, 'invalid_tags'],
    [{ ...validBody(), comment: 'x'.repeat(141) }, 'comment_too_long']
  ];
  for (const [body, expectedError] of cases) {
    const response = await onRequestPost({ request: makePost(body), env: { DB: createDb(), REPORT_HASH_SECRET: 'test-secret' } });
    assert.equal(response.status, 400);
    assert.equal((await json(response)).error, expectedError);
  }
});

test('POST rejects inherited property names without writing a report', async () => {
  const { onRequestPost } = await loadHandlers();
  for (const areaId of ['constructor', 'toString', '__proto__']) {
    const db = createDb();
    const response = await onRequestPost({
      request: makePost({ ...validBody(), area_id: areaId }),
      env: { DB: db, REPORT_HASH_SECRET: 'test-secret' }
    });
    assert.equal(response.status, 400, areaId);
    assert.equal((await json(response)).error, 'unknown_area', areaId);
    assert.equal(db.calls.length, 0, areaId);
  }
});

test('POST rejects malformed JSON and unavailable service configuration', async () => {
  const { onRequestPost } = await loadHandlers();
  const malformed = await onRequestPost({ request: makePost(null, { rawBody: '{' }), env: { DB: createDb(), REPORT_HASH_SECRET: 'secret' } });
  assert.equal(malformed.status, 400);
  assert.equal((await json(malformed)).error, 'invalid_json');
  const unavailable = await onRequestPost({ request: makePost(validBody()), env: {} });
  assert.equal(unavailable.status, 503);
});

test('GET returns a service-unavailable response when the database binding is missing', async () => {
  const { onRequestGet, onRequestPost } = await loadHandlers();
  const request = new Request('https://reports.test/api/trail-reports?area_id=rotbuehl');
  const getResponse = await onRequestGet({ request, env: {} });
  const postResponse = await onRequestPost({ request: makePost(validBody()), env: {} });

  assert.equal(getResponse.status, postResponse.status);
  assert.deepEqual(await json(getResponse), await json(postResponse));
});

test('POST rate limits repeated reports for the same area and reporter hash', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb({ prior: { one: 1 } });
  const response = await onRequestPost({ request: makePost(validBody()), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  assert.equal(response.status, 429);
  assert.equal((await json(response)).error, 'rate_limited');
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].ran, true);
  assert.deepEqual(db.insertedReports, []);
});

test('POST rate-limit identity does not change when User-Agent changes', async () => {
  const { onRequestPost } = await loadHandlers();
  const firstDb = createDb();
  const secondDb = createDb();
  const env = { REPORT_HASH_SECRET: 'test-secret' };
  await onRequestPost({ request: makePost(validBody(), { userAgent: 'browser-one' }), env: { ...env, DB: firstDb } });
  await onRequestPost({ request: makePost(validBody(), { userAgent: 'browser-two' }), env: { ...env, DB: secondDb } });
  const firstInsert = firstDb.calls.find(call => call.sql.startsWith('INSERT'));
  const secondInsert = secondDb.calls.find(call => call.sql.startsWith('INSERT'));
  assert.equal(firstInsert.values[6], secondInsert.values[6]);
});

test('POST blocks a repeat report after User-Agent rotation', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const env = { DB: db, REPORT_HASH_SECRET: 'test-secret' };
  const first = await onRequestPost({ request: makePost(validBody(), { userAgent: 'browser-one' }), env });
  const second = await onRequestPost({ request: makePost(validBody(), { userAgent: 'browser-two' }), env });
  assert.equal(first.status, 201);
  assert.equal(second.status, 429);
});

test('POST atomically rate limits concurrent reports from the same reporter', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const env = { DB: db, REPORT_HASH_SECRET: 'test-secret' };
  const responses = await Promise.all([
    onRequestPost({ request: makePost(validBody()), env }),
    onRequestPost({ request: makePost(validBody()), env })
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 429]);
  assert.equal(db.insertedReports.length, 1);
});

test('POST without a platform client IP reports that verification is unavailable', async () => {
  const { onRequestPost } = await loadHandlers();
  const response = await onRequestPost({ request: makePost(validBody(), { ip: null }), env: { DB: createDb(), REPORT_HASH_SECRET: 'test-secret' } });
  assert.equal(response.status, 503);
  assert.equal((await json(response)).error, 'verification_unavailable');
});
