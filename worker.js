import { onRequestGet, onRequestPost } from './functions/api/trail-reports.js';

const allowedOrigins = ['https://langlauf-radar.de', 'https://www.langlauf-radar.de'];
const REPORT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    let response;
    if (url.pathname !== '/api/trail-reports') response = new Response('Not found', { status: 404 });
    else if (origin && !allowedOrigins.includes(origin)) {
      response = new Response(JSON.stringify({ error: 'origin_not_allowed' }), {
        status: 403,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    } else if (request.method === 'OPTIONS') {
      response = new Response(null, {
        status: 204,
        headers: { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, accept', 'access-control-max-age': '86400' }
      });
    } else if (request.method === 'GET') response = await onRequestGet({ request, env });
    else if (request.method === 'POST') response = await onRequestPost({ request, env });
    else response = new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST, OPTIONS' } });

    const headers = new Headers(response.headers);
    headers.append('vary', 'Origin');
    if (allowedOrigins.includes(origin)) {
      headers.set('access-control-allow-origin', origin);
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
  scheduled(controller, env, ctx) {
    const cutoff = new Date(controller.scheduledTime - REPORT_RETENTION_MS).toISOString();
    ctx.waitUntil(env.DB.prepare('DELETE FROM trail_reports WHERE created_at < ?').bind(cutoff).run());
  }
};
