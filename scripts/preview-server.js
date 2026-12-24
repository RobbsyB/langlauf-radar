const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT) || 8000;
const conditionValues = new Set(['freshly_groomed', 'good', 'icy_poor', 'closed']);
const tagValues = new Set(['classic', 'skating', 'icy', 'soft', 'debris', 'bare_patches']);
const hoursAgo = hours => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
const demoReport = (id, condition, hours, { tags = [], comment = null, nearby = false } = {}) => ({
  id,
  condition,
  tags,
  is_gps_verified: false,
  reported_near_area: nearby,
  comment,
  created_at: hoursAgo(hours)
});
const reportsByArea = new Map([
  ['rotbuehl', [
    demoReport('preview-rotbuehl-1', 'freshly_groomed', 2, { tags: ['classic', 'skating'], comment: 'Südschleife frisch gespurt', nearby: true }),
    demoReport('preview-rotbuehl-2', 'good', 6, { tags: ['debris'], comment: 'Ein paar Tannennadeln am Waldrand' }),
    demoReport('preview-rotbuehl-3', 'icy_poor', 29, { tags: ['icy'], comment: 'Abfahrt heute früh hart' }),
    demoReport('preview-rotbuehl-4', 'good', 74, { tags: ['classic'], comment: 'Nordrunde gut fahrbar' })
  ]],
  ['englmar', [
    demoReport('preview-englmar-1', 'good', 1, { tags: ['soft'], comment: 'Sonnige Abschnitte sulzig' }),
    demoReport('preview-englmar-2', 'freshly_groomed', 18, { tags: ['classic', 'skating'], comment: 'Heute Morgen frisch präpariert', nearby: true }),
    demoReport('preview-englmar-3', 'closed', 52, { tags: ['bare_patches'], comment: 'Wenig Schnee an der unteren Runde' })
  ]],
  ['bretterschachten', [
    demoReport('preview-bretterschachten-1', 'freshly_groomed', 3, { tags: ['classic', 'skating'], comment: 'Hauptloipe frisch gespurt', nearby: true }),
    demoReport('preview-bretterschachten-2', 'good', 27, { tags: ['icy'], comment: 'Schattenstellen hart' }),
    demoReport('preview-bretterschachten-3', 'good', 51, { tags: ['debris'], comment: 'Tannennadeln am Rand' })
  ]],
  ['ochsenkopf', [
    demoReport('preview-ochsenkopf-1', 'icy_poor', 4, { tags: ['icy'], comment: 'Kantenhalt schwierig auf der Höhenloipe' }),
    demoReport('preview-ochsenkopf-2', 'good', 16, { tags: ['classic'], comment: 'Bischofsgrün-Runde gepflegt', nearby: true }),
    demoReport('preview-ochsenkopf-3', 'closed', 98, { tags: ['bare_patches'], comment: 'Freie Stellen an sonnigen Hängen' })
  ]],
  ['oberhof', [
    demoReport('preview-oberhof-1', 'freshly_groomed', 5, { tags: ['skating'], comment: 'Rennsteigspur in gutem Zustand', nearby: true }),
    demoReport('preview-oberhof-2', 'good', 33, { tags: ['soft'], comment: 'Nachmittagsschnee weich' })
  ]]
]);

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.gpx': 'application/gpx+xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

function sendJson(response, data, status = 200) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 4096) throw new Error('request_too_large');
  }
  return JSON.parse(raw);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || '127.0.0.1'}`);

  if (url.pathname === '/scripts/community-reports-config.js') {
    response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
    response.end("window.COMMUNITY_REPORTS_API_URL = '/api/trail-reports';\n");
    return;
  }

  if (url.pathname === '/api/trail-reports' && request.method === 'GET') {
    const areaId = url.searchParams.get('area_id');
    if (!areaId) return sendJson(response, { error: 'unknown_area' }, 400);
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const reports = (reportsByArea.get(areaId) || []).filter(report => new Date(report.created_at).getTime() >= cutoff).slice(0, 20);
    return sendJson(response, { reports });
  }

  if (url.pathname === '/api/trail-reports' && request.method === 'POST') {
    try {
      const body = await readJson(request);
      if (!body.area_id || !conditionValues.has(body.condition)) return sendJson(response, { error: 'invalid_report' }, 400);
      if (body.tags !== undefined && (!Array.isArray(body.tags) || body.tags.some(tag => !tagValues.has(tag)))) return sendJson(response, { error: 'invalid_tags' }, 400);
      const report = {
        id: `preview-${crypto.randomUUID()}`,
        condition: body.condition,
        tags: [...new Set(body.tags || [])],
        is_gps_verified: false,
        reported_near_area: null,
        comment: typeof body.comment === 'string' ? body.comment.trim().slice(0, 140) || null : null,
        created_at: new Date().toISOString()
      };
      const reports = reportsByArea.get(body.area_id) || [];
      reportsByArea.set(body.area_id, [report, ...reports].slice(0, 20));
      return sendJson(response, { report }, 201);
    } catch (error) {
      return sendJson(response, { error: error.message === 'request_too_large' ? 'request_too_large' : 'invalid_json' }, 400);
    }
  }

  let requestedPath;
  try {
    requestedPath = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  } catch {
    response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Bad Request');
    return;
  }
  const filePath = path.resolve(root, requestedPath);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  try {
    let file = await fs.readFile(filePath);
    if (requestedPath === 'index.html') {
      file = Buffer.from(file.toString('utf8').replace(
        'scripts/community-reports-config.js',
        'scripts/community-reports-config.js?preview=mock'
      ));
    }
    response.writeHead(200, {
      'content-type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    response.end(file);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Langlauf-Radar GUI preview: http://127.0.0.1:${port}`);
  console.log('The preview API uses in-memory demo reports and never contacts the production database.');
});
