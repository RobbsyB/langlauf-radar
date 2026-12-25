const CONDITIONS = new Set(['freshly_groomed', 'good', 'icy_poor', 'closed']);
const TAGS = new Set(['classic', 'skating', 'icy', 'soft', 'debris', 'bare_patches']);
const MAX_DISTANCE_METERS = 3000;
const MAX_REPORT_REQUEST_BYTES = 8 * 1024;
const RATE_LIMIT_MS = 6 * 60 * 60 * 1000;
const GLOBAL_REPORTER_RATE_LIMIT_COUNT = 10;
const REPORT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const REPORT_LIMIT = 20;
const EARTH_RADIUS_METERS = 6371000;

export function createTrailReportHandlers(areas) {
  async function onRequestGet({ request, env }) {
    if (!env.DB) return json({ error: 'service_unavailable' }, 503);
    const areaId = new URL(request.url).searchParams.get('area_id');
    if (!areaId || !Object.hasOwn(areas, areaId)) return json({ error: 'unknown_area' }, 400);
    const cutoff = new Date(Date.now() - REPORT_WINDOW_MS).toISOString();
    const { results } = await env.DB.prepare(
      `SELECT id, condition, comment, tags_json, is_gps_verified AS reported_near_area, created_at
         FROM trail_reports
        WHERE area_id = ? AND created_at >= ?
        ORDER BY created_at DESC
        LIMIT ?`
    ).bind(areaId, cutoff, REPORT_LIMIT).all();
    return json({ reports: results.map(report => ({
      ...report,
      is_gps_verified: false,
      tags: parseTags(report.tags_json)
    })) });
  }

  async function onRequestPost({ request, env }) {
    if (!env.DB || !env.REPORT_HASH_SECRET) return json({ error: 'service_unavailable' }, 503);
    const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/json') return json({ error: 'unsupported_media_type' }, 415);
    let body;
    try { body = await readJsonRequestBody(request); } catch (error) {
      if (error instanceof RequestBodyTooLargeError) return json({ error: 'request_too_large' }, 413);
      return json({ error: 'invalid_json' }, 400);
    }
    const areaId = body?.area_id;
    if (typeof areaId !== 'string' || !Object.hasOwn(areas, areaId)) return json({ error: 'unknown_area' }, 400);
    const area = areas[areaId];
    if (!CONDITIONS.has(body?.condition)) return json({ error: 'invalid_condition' }, 400);
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    if (comment.length > 140) return json({ error: 'comment_too_long' }, 400);
    if (body.tags !== undefined && (!Array.isArray(body.tags) || body.tags.some(tag => !TAGS.has(tag)))) return json({ error: 'invalid_tags' }, 400);
    const tags = [...new Set(body.tags || [])];

    const hasLatitude = body.latitude !== undefined;
    const hasLongitude = body.longitude !== undefined;
    if (hasLatitude !== hasLongitude) return json({ error: 'invalid_location' }, 400);
    let reportedNearArea = false;
    if (hasLatitude && hasLongitude) {
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return json({ error: 'invalid_location' }, 400);
      reportedNearArea = haversineMeters(latitude, longitude, area.lat, area.lng) <= MAX_DISTANCE_METERS;
    }

    const ip = request.headers.get('CF-Connecting-IP');
    const userAgent = request.headers.get('User-Agent') || '';
    if (!ip) return json({ error: 'verification_unavailable' }, 503);
    const now = new Date();
    const todayHash = await reporterHash(env.REPORT_HASH_SECRET, ip, now);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const previousHash = await reporterHash(env.REPORT_HASH_SECRET, ip, yesterday);
    const legacyTodayHash = await legacyReporterHash(env.REPORT_HASH_SECRET, ip, userAgent, now);
    const legacyPreviousHash = await legacyReporterHash(env.REPORT_HASH_SECRET, ip, userAgent, yesterday);
    const cutoff = new Date(now.getTime() - RATE_LIMIT_MS).toISOString();

    // Keep the legacy D1 column for deployed databases; it now means only that
    // user-supplied coordinates fell inside the radius, not that presence was verified.
    const report = {
      id: crypto.randomUUID(),
      area_id: body.area_id,
      condition: body.condition,
      tags,
      comment: comment || null,
      is_gps_verified: reportedNearArea ? 1 : 0,
      reporter_hash: todayHash,
      created_at: now.toISOString()
    };
    const insertResult = await env.DB.prepare(
      `INSERT INTO trail_reports (id, area_id, condition, comment, tags_json, is_gps_verified, reporter_hash, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM trail_reports
           WHERE area_id = ? AND created_at > ? AND reporter_hash IN (?, ?, ?, ?)
        )
         AND (
           SELECT COUNT(*) FROM trail_reports
            WHERE created_at > ? AND reporter_hash IN (?, ?, ?, ?)
         ) < ?`
    ).bind(
      report.id, report.area_id, report.condition, report.comment, JSON.stringify(report.tags), report.is_gps_verified, report.reporter_hash, report.created_at,
      body.area_id, cutoff, todayHash, previousHash, legacyTodayHash, legacyPreviousHash,
      cutoff, todayHash, previousHash, legacyTodayHash, legacyPreviousHash, GLOBAL_REPORTER_RATE_LIMIT_COUNT
    ).run();
    if (insertResult.meta?.changes === 0) return json({ error: 'rate_limited', retry_after_seconds: 21600 }, 429);
    return json({ report: {
      id: report.id,
      condition: report.condition,
      tags: report.tags,
      comment: report.comment,
      is_gps_verified: false,
      reported_near_area: reportedNearArea,
      created_at: report.created_at
    } }, 201);
  }

  return { onRequestGet, onRequestPost };
}

class RequestBodyTooLargeError extends Error {}

async function readJsonRequestBody(request) {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REPORT_REQUEST_BYTES) {
    throw new RequestBodyTooLargeError();
  }

  if (!request.body) throw new SyntaxError('Request body is empty');
  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_REPORT_REQUEST_BYTES) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function parseTags(value) {
  try {
    const tags = JSON.parse(value || '[]');
    return Array.isArray(tags) ? tags.filter(tag => TAGS.has(tag)) : [];
  } catch {
    return [];
  }
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const radians = value => value * Math.PI / 180;
  const deltaLat = radians(lat2 - lat1);
  const deltaLon = radians(lon2 - lon1);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function reporterHash(secret, ip, date) {
  const day = date.toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}\n${ip}`));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function legacyReporterHash(secret, ip, userAgent, date) {
  const day = date.toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}\n${ip}\n${userAgent}`));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
