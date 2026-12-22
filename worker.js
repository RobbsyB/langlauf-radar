import { onRequestGet, onRequestPost } from './functions/api/trail-reports.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    if (url.pathname !== '/api/trail-reports') response = new Response('Not found', { status: 404 });
    else if (request.method === 'OPTIONS') {
      response = new Response(null, {
        status: 204,
        headers: { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, accept', 'access-control-max-age': '86400' }
      });
    } else if (request.method === 'GET') response = await onRequestGet({ request, env });
    else if (request.method === 'POST') response = await onRequestPost({ request, env });
    else response = new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST, OPTIONS' } });

    const headers = new Headers(response.headers);
    headers.append('vary', 'Origin');
    const origin = request.headers.get('Origin');
    if (['https://langlauf-radar.de', 'https://www.langlauf-radar.de'].includes(origin)) {
      headers.set('access-control-allow-origin', origin);
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
};
