'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const {
  formatReportTime,
  hasReportedNearbyLocation,
  reportedNearbyLocationLabel,
  locationSubmissionMessage
} = require('../scripts/community-report-logic.js');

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

async function loadWorker() {
  const { onRequestGet, onRequestPost } = await loadHandlers();
  const source = fs.readFileSync(path.join(root, 'worker.js'), 'utf8')
    .replace(/^import \{ onRequestGet, onRequestPost \} from '\.\/functions\/api\/trail-reports\.js';\r?\n/m, '')
    .replace(/^export default /m, 'globalThis.worker = ');
  const context = { URL, Response, Headers, onRequestGet, onRequestPost };
  vm.runInNewContext(source, context, { filename: 'worker.js' });
  return context.worker;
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
          const areaBlocked = prior || insertedReports.some(report => report.areaId === values[8]
            && report.createdAt > values[9] && values.slice(10, 14).includes(report.reporterHash));
          const hasGlobalLimit = call.sql.includes('SELECT COUNT(*) FROM trail_reports');
          const globalBlocked = hasGlobalLimit && insertedReports.filter(report =>
            report.createdAt > values[14] && values.slice(15, 19).includes(report.reporterHash)
          ).length >= values[19];
          const blocked = areaBlocked || globalBlocked;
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

test('only an explicit nearby-location claim gets the proximity badge', () => {
  assert.equal(hasReportedNearbyLocation({ reported_near_area: true }), true);
  assert.equal(hasReportedNearbyLocation({ reported_near_area: 1 }), true);
  assert.equal(hasReportedNearbyLocation({ reported_near_area: false }), false);
  assert.equal(hasReportedNearbyLocation({ reported_near_area: 0 }), false);
  assert.equal(hasReportedNearbyLocation({ is_gps_verified: true }), false);
  assert.equal(hasReportedNearbyLocation({}), false);
  assert.equal(hasReportedNearbyLocation(null), false);
});

test('nearby-location badge text does not claim presence verification', () => {
  assert.equal(reportedNearbyLocationLabel({ reported_near_area: true }), 'Standortangabe in Loipennähe');
  assert.equal(reportedNearbyLocationLabel({ is_gps_verified: true }), '');
  assert.equal(reportedNearbyLocationLabel({ reported_near_area: false }), '');
});

test('location submission feedback distinguishes proximity claims from unverified preview results', () => {
  assert.equal(locationSubmissionMessage({ reportedNearArea: true }), 'Danke! Deine Standortangabe liegt in Loipennähe.');
  assert.equal(locationSubmissionMessage({ reportedNearArea: false, hasPosition: true }), 'Danke! Dein Hinweis wurde gespeichert, die Standortangabe liegt außerhalb des 3-km-Bereichs.');
  assert.equal(locationSubmissionMessage({ reportedNearArea: null, hasPosition: true }), 'Danke! Dein Hinweis wurde gespeichert; die Standortangabe konnte in dieser Vorschau nicht bewertet werden.');
  assert.equal(locationSubmissionMessage({ locationCheckFailed: true }), 'Danke! Dein Hinweis wurde ohne Standortangabe gespeichert.');
  assert.equal(locationSubmissionMessage({}), 'Danke! Dein Community-Hinweis wurde gespeichert.');
});

test('report timestamp uses minutes for reports less than one hour old', () => {
  const now = new Date(2026, 5, 10, 12, 0);
  assert.match(formatReportTime(new Date(2026, 5, 10, 11, 45), now), /Minute/);
});

test('GET returns each recent report with safe tags and proximity claim, capped at 20', async () => {
  const { onRequestGet } = await loadHandlers();
  const db = createDb({ results: [{
    id: 'one', condition: 'good', comment: null, tags_json: '["classic","unknown","classic"]',
    reported_near_area: 1, created_at: new Date().toISOString()
  }] });
  const response = await onRequestGet({
    request: new Request('https://reports.test/api/trail-reports?area_id=rotbuehl'),
    env: { DB: db }
  });
  const result = await json(response);
  assert.equal(response.status, 200);
  assert.deepEqual(result.reports[0].tags, ['classic', 'classic']);
  assert.equal(result.reports[0].reported_near_area, 1);
  assert.equal(result.reports[0].is_gps_verified, false);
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

test('POST saves a normal community hint without a nearby-location claim', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const response = await onRequestPost({ request: makePost(validBody()), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.reported_near_area, false);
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

test('POST describes coordinates inside the area radius as a nearby-location claim', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const body = { ...validBody(), latitude: areas.rotbuehl.lat, longitude: areas.rotbuehl.lng };
  const response = await onRequestPost({ request: makePost(body), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.reported_near_area, true);
  assert.equal(result.report.is_gps_verified, false);
  assert.equal(db.calls[0].values[5], 1);
  assert.equal(db.calls[0].values.some(value => value === body.latitude || value === body.longitude), false);
});

test('POST marks coordinates outside the area radius as no nearby-location claim', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const body = { ...validBody(), latitude: 0, longitude: 0 };
  const response = await onRequestPost({ request: makePost(body), env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });
  const result = await json(response);
  assert.equal(response.status, 201);
  assert.equal(result.report.reported_near_area, false);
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

test('privacy documentation describes the stored IP-only HMAC and legacy compatibility check', () => {
  const expectedDescription = 'Der gespeicherte Rate-Limit-HMAC besteht aus der IP-Adresse und dem UTC-Tages-Salt. Die rohe IP-Adresse wird von diesem Code nicht gespeichert. Zur Kompatibilität prüft der Server zusätzlich alte HMACs aus IP-Adresse, User-Agent und UTC-Tages-Salt, um vorhandene Einträge während des sechsstündigen Rate-Limit-Fensters zu erkennen.';
  const expectedRetentionDescription = 'Ein täglicher Bereinigungslauf löscht Meldungen einschließlich Kommentare, Zusatz-Tags und Rate-Limit-HMACs, sobald ihr Erstellungszeitpunkt mehr als 30 Tage zurückliegt.';
  const expectedRateLimitDescription = 'Pro Gebiet gilt für denselben Rate-Limit-HMAC höchstens eine Meldung je sechs Stunden; insgesamt sind höchstens 10 Meldungen je Rate-Limit-HMAC innerhalb von sechs Stunden möglich.';

  for (const relativePath of ['datenschutz.html', 'docs/trail-reports.md']) {
    const document = fs.readFileSync(path.join(root, relativePath), 'utf8');
    assert.ok(document.includes(expectedDescription), `${relativePath} must describe the current rate-limit identity`);
    assert.ok(document.includes(expectedRetentionDescription), `${relativePath} must describe the enforced report retention`);
    assert.ok(document.includes(expectedRateLimitDescription), `${relativePath} must describe both report limits`);
  }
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

test('POST caps total reports per reporter across areas within the six-hour window', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const env = { DB: db, REPORT_HASH_SECRET: 'test-secret' };
  const areaIds = Object.keys(areas).slice(0, 11);
  const responses = [];

  for (const areaId of areaIds) {
    responses.push(await onRequestPost({
      request: makePost({ ...validBody(), area_id: areaId }),
      env
    }));
  }

  assert.deepEqual(responses.map(response => response.status), [...Array(10).fill(201), 429]);
  assert.equal(db.insertedReports.length, 10);
  assert.equal((await json(responses.at(-1))).error, 'rate_limited');
  assert.match(db.calls[0].sql, /SELECT COUNT\(\*\) FROM trail_reports[\s\S]+reporter_hash IN \(\?, \?, \?, \?\)/);
  assert.deepEqual(db.calls[0].values.slice(10, 14), db.calls[0].values.slice(15, 19));
  assert.equal(db.calls[0].values[19], 10);

  const otherReporter = await onRequestPost({
    request: makePost({ ...validBody(), area_id: areaIds[10] }, { ip: '203.0.113.99' }),
    env
  });
  assert.equal(otherReporter.status, 201);
  assert.equal(db.insertedReports.length, 11);
});

test('POST atomically caps simultaneous reports from one reporter across areas', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const env = { DB: db, REPORT_HASH_SECRET: 'test-secret' };
  const areaIds = Object.keys(areas).slice(0, 12);
  const responses = await Promise.all(areaIds.map(areaId => onRequestPost({
    request: makePost({ ...validBody(), area_id: areaId }),
    env
  })));

  assert.equal(responses.filter(response => response.status === 201).length, 10);
  assert.equal(responses.filter(response => response.status === 429).length, 2);
  assert.equal(db.insertedReports.length, 10);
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

test('preview API does not claim presence verification for submitted coordinates', async t => {
  const portServer = net.createServer();
  await new Promise(resolve => portServer.listen(0, '127.0.0.1', resolve));
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));

  const child = spawn(process.execPath, [path.join(root, 'scripts/preview-server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  t.after(() => child.kill());

  const url = `http://127.0.0.1:${port}/api/trail-reports`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      await fetch(`${url}?area_id=rotbuehl`);
      ready = true;
      break;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  assert.equal(ready, true, 'preview server should start');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...validBody(), latitude: 49, longitude: 12 })
  });
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.equal(result.report.is_gps_verified, false);
  assert.equal(result.report.reported_near_area, null);
});

test('Worker rejects cross-origin simple POSTs before the report handler runs', async () => {
  const worker = await loadWorker();
  const db = createDb();
  const response = await worker.fetch(new Request('https://reports.test/api/trail-reports', {
    method: 'POST',
    headers: {
      origin: 'https://attacker.example',
      'content-type': 'text/plain',
      'CF-Connecting-IP': '203.0.113.15'
    },
    body: JSON.stringify(validBody())
  }), { DB: db, REPORT_HASH_SECRET: 'test-secret' });

  assert.equal(response.status, 403);
  assert.equal(db.calls.length, 0);
});

test('Worker accepts allowed-origin and no-Origin JSON POSTs', async () => {
  const worker = await loadWorker();
  for (const origin of ['https://langlauf-radar.de', 'https://www.langlauf-radar.de', null]) {
    const db = createDb();
    const headers = { 'content-type': 'application/json; charset=utf-8', 'CF-Connecting-IP': '203.0.113.15' };
    if (origin) headers.origin = origin;
    const response = await worker.fetch(new Request('https://reports.test/api/trail-reports', {
      method: 'POST', headers, body: JSON.stringify(validBody())
    }), { DB: db, REPORT_HASH_SECRET: 'test-secret' });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(db.insertedReports.length, 1);
  }
});

test('POST requires application/json even when the request body contains valid JSON', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const request = new Request('https://reports.test/api/trail-reports', {
    method: 'POST',
    headers: { 'content-type': 'text/plain', 'CF-Connecting-IP': '203.0.113.15' },
    body: JSON.stringify(validBody())
  });

  const response = await onRequestPost({ request, env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });

  assert.equal(response.status, 415);
  assert.equal(db.calls.length, 0);
});

test('POST rejects a declared oversized body before reading or parsing it', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  let readerCalls = 0;
  let jsonCalls = 0;
  const request = {
    headers: new Headers({
      'content-type': 'application/json',
      'content-length': String(8 * 1024 + 1),
      'CF-Connecting-IP': '203.0.113.15'
    }),
    body: {
      getReader() {
        readerCalls += 1;
        throw new Error('oversized declared body should not be read');
      }
    },
    async json() {
      jsonCalls += 1;
      return validBody();
    }
  };

  const response = await onRequestPost({ request, env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });

  assert.equal(response.status, 413);
  assert.equal(readerCalls, 0);
  assert.equal(jsonCalls, 0);
  assert.equal(db.calls.length, 0);
});

test('POST rejects an oversized streamed body without Content-Length before JSON parsing', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const rawBody = JSON.stringify({ ...validBody(), comment: 'x'.repeat(9000) });
  const encoder = new TextEncoder();
  const bytes = encoder.encode(rawBody);
  const body = new ReadableStream({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += 1024) {
        controller.enqueue(bytes.subarray(offset, Math.min(offset + 1024, bytes.length)));
      }
      controller.close();
    }
  });
  const request = new Request('https://reports.test/api/trail-reports', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.15' },
    body,
    duplex: 'half'
  });
  let jsonCalls = 0;
  const originalJson = request.json.bind(request);
  request.json = async () => {
    jsonCalls += 1;
    return originalJson();
  };

  assert.equal(request.headers.has('content-length'), false);
  const response = await onRequestPost({ request, env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });

  assert.equal(response.status, 413);
  assert.equal(jsonCalls, 0);
  assert.equal(db.calls.length, 0);
});

test('POST accepts a streamed body exactly at the 8 KiB limit', async () => {
  const { onRequestPost } = await loadHandlers();
  const db = createDb();
  const rawBody = JSON.stringify(validBody());
  const paddedBody = rawBody + ' '.repeat(8 * 1024 - Buffer.byteLength(rawBody));
  const request = makePost(null, { rawBody: paddedBody });

  assert.equal(Buffer.byteLength(paddedBody), 8 * 1024);
  assert.equal(request.headers.has('content-length'), false);
  const response = await onRequestPost({ request, env: { DB: db, REPORT_HASH_SECRET: 'test-secret' } });

  assert.equal(response.status, 201);
  assert.equal(db.insertedReports.length, 1);
});

test('scheduled report cleanup removes rows older than 30 days and keeps recent rate-limit records', async () => {
  const wranglerConfig = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');
  assert.match(wranglerConfig, /\[triggers\]\s*crons\s*=\s*\["15 3 \* \* \*"\]/);
  const worker = await loadWorker();
  const scheduledTime = Date.parse('2026-12-25T03:00:00.000Z');
  const rows = [
    { id: 'expired', created_at: '2026-11-25T02:59:59.999Z', comment: 'old report', reporter_hash: 'old-hash' },
    { id: 'retention-boundary', created_at: '2026-11-25T03:00:00.000Z', comment: 'boundary report', reporter_hash: 'boundary-hash' },
    { id: 'recent-rate-limit', created_at: '2026-12-25T02:00:00.000Z', comment: 'recent report', reporter_hash: 'recent-hash' }
  ];
  const calls = [];
  const db = {
    prepare(sql) {
      const call = { sql, cutoff: null };
      calls.push(call);
      return {
        bind(cutoff) { call.cutoff = cutoff; return this; },
        async run() {
          const retained = rows.filter(row => row.created_at >= call.cutoff);
          const deletedCount = rows.length - retained.length;
          rows.splice(0, rows.length, ...retained);
          return { success: true, meta: { changes: deletedCount } };
        }
      };
    }
  };
  const scheduledTasks = [];

  worker.scheduled({ scheduledTime }, { DB: db }, { waitUntil(task) { scheduledTasks.push(task); } });
  await Promise.all(scheduledTasks);

  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /^DELETE FROM trail_reports WHERE created_at < \?$/);
  assert.equal(calls[0].cutoff, '2026-11-25T03:00:00.000Z');
  assert.deepEqual(rows.map(row => row.id), ['retention-boundary', 'recent-rate-limit']);
  assert.deepEqual(rows[1], { id: 'recent-rate-limit', created_at: '2026-12-25T02:00:00.000Z', comment: 'recent report', reporter_hash: 'recent-hash' });
});
