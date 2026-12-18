const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) args.set(process.argv[index], process.argv[index + 1]);
const requestedRegion = args.get('--region') || 'ostbayern';
const regionList = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
const selected = regionList.find(region => region.id === requestedRegion);
if (!selected) throw new Error(`Unknown region: ${requestedRegion}. Choose: ${regionList.map(region => region.id).join(', ')}`);

const geo = JSON.parse(fs.readFileSync(path.join(root, selected.file), 'utf8'));
const entries = (geo.features || []).filter(feature => feature.properties?.featureType === 'resort').map(feature => {
  const record = data.loipen.find(item => item.id === feature.properties.id);
  return record ? { name: feature.properties.name, properties: feature.properties, record, coordinates: feature.geometry?.coordinates } : null;
}).filter(Boolean);
if (!entries.length) throw new Error(`No current status records found for ${selected.name}`);

const timestamp = new Date().toISOString();
const statusLines = entries.map(({ name, record }) => `- **${name}** — ${record.status}${record.details ? ` — ${record.details}` : ''}${record.updated ? ` (Meldung: ${record.updated})` : ''}`);
const mapEntries = entries.filter(entry => Array.isArray(entry.coordinates)).map(entry => ({ name: entry.name, coordinates: entry.coordinates }));
const longitudes = mapEntries.map(entry => entry.coordinates[0]);
const latitudes = mapEntries.map(entry => entry.coordinates[1]);
const minLon = Math.min(...longitudes), maxLon = Math.max(...longitudes);
const minLat = Math.min(...latitudes), maxLat = Math.max(...latitudes);
const x = lon => 36 + (maxLon === minLon ? 0.5 : (lon - minLon) / (maxLon - minLon)) * 528;
const y = lat => 36 + (maxLat === minLat ? 0.5 : 1 - (lat - minLat) / (maxLat - minLat)) * 288;
const circles = mapEntries.map(entry => `<circle cx="${x(entry.coordinates[0]).toFixed(1)}" cy="${y(entry.coordinates[1]).toFixed(1)}" r="5"/><title>${escapeXml(entry.name)}</title>`).join('\n    ');
const mapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 600 360"><rect width="600" height="360" rx="24" fill="#f2f7f3"/><path d="M20 318 Q140 270 230 292 T580 260" fill="none" stroke="#d7e5da" stroke-width="2"/><g fill="#15803d" stroke="#fff" stroke-width="2">${circles}</g><text x="36" y="338" font-family="Arial,sans-serif" font-size="14" fill="#334155">${escapeXml(selected.name)} · Langlauf-Radar</text></svg>`;

function escapeXml(value) { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]); }

const draft = `# Social-Media-Entwurf: ${selected.name}\n\n- Erstellt: ${timestamp}\n- Datenstand laut data.json: ${data.lastUpdated}\n- Datenquelle: commit snapshot data.json\n- Statusangaben unverändert aus den Daten übernommen; keine zusätzliche Statusableitung.\n- Freigabe erforderlich: vor jeder Veröffentlichung Text, Bild und Zielkonten prüfen.\n\n## Facebook / Instagram\n\n🎿 **Langlauf-Update: ${selected.name}**\n\nStand der Datenerfassung: **${data.lastUpdated}**\n\n${statusLines.join('\n')}\n\nAlle Gebiete und Quellen: https://langlauf-radar.de\n\n#Langlauf #LanglaufRadar #Loipenbericht\n\n## WhatsApp Channel (manuell kopieren)\n\n🎿 Langlauf-Update: ${selected.name}\nDatenstand: ${data.lastUpdated}\n\n${entries.map(({ name, record }) => `${name}: ${record.status}${record.details ? ` — ${record.details}` : ''}${record.updated ? ` (Meldung: ${record.updated})` : ''}`).join('\n')}\n\nMehr: https://langlauf-radar.de\n\n## Veröffentlichungs-Check\n\n- [ ] Datenstand und Status mit Website abgeglichen\n- [ ] Karte/Bild geprüft\n- [ ] Text und Zielkonten ausdrücklich freigegeben\n- [ ] Facebook Page und Instagram Business account geprüft\n- [ ] Nach Veröffentlichung Links/IDs im Freigabeprotokoll notiert\n`;

const outputDir = path.resolve(args.get('--out') || path.join(root, 'social-drafts', new Date().toISOString().slice(0, 10), selected.id));
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, 'draft.md'), draft, 'utf8');
fs.writeFileSync(path.join(outputDir, 'region-map.svg'), mapSvg, 'utf8');
console.log(`Draft created: ${outputDir}`);

