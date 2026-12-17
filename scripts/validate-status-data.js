const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const errors = [];

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

function report(condition, message) {
  if (!condition) errors.push(message);
}

function isUnsafeStatusUrl(url) {
  let pathname = url.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { return true; }
  return /(?:^|\/)(?:api|rest|graphql|query|wp-json)(?:\/|$)|\.json(?:$|\/)/i.test(pathname)
    || [...url.searchParams].some(([key, value]) => ['f', 'format', 'output'].includes(key.toLowerCase()) && value.toLowerCase() === 'json');
}

function communityPortalFor(portals, item) {
  if (item.sourceTier !== 2 || !item.sourceUrl) return null;
  try {
    const url = new URL(item.sourceUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || isUnsafeStatusUrl(url)) return null;
    return portals.find(portal => portal.origins.includes(url.origin)) || null;
  } catch {
    return null;
  }
}

function parseGermanReportDate(value) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?:,\s*(\d{1,2}):(\d{2})\s*Uhr)?$/.exec(value || '');
  if (!match) return null;
  const [, dayText, monthText, yearText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText || 0);
  const minute = Number(minuteText || 0);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) return null;
  const dayNumber = Date.UTC(year, month - 1, day);
  return dayNumber >= Date.UTC(2026, 10, 1) ? dayNumber : null;
}

let regions;
let data;
let communityPortals;
try {
  regions = readJson('regions.json');
  data = readJson('data.json');
  const communityRegistry = readJson('agent/community-sources.json');
  communityPortals = communityRegistry.portals || [];
} catch (error) {
  console.error(`Could not read regions.json, data.json, or community source registry: ${error.message}`);
  process.exit(1);
}

const resorts = new Map();
const regionOrder = new Map(regions.map((region, index) => [region.id, index]));
for (const region of regions) {
  let collection;
  try {
    collection = readJson(region.file);
  } catch (error) {
    errors.push(`${region.file}: ${error.message}`);
    continue;
  }

  for (const feature of collection.features || []) {
    const properties = feature.properties || {};
    if (properties.featureType !== 'resort') continue;
    const id = properties.id;
    report(!resorts.has(id), `Duplicate resort id in GeoJSON: ${id}`);
    if (!resorts.has(id)) resorts.set(id, { region, regionOrder: regionOrder.get(region.id), feature, properties });
  }
}

report(Array.isArray(data.loipen), 'data.json loipen must be an array');
if (!Array.isArray(data.loipen)) process.exit(1);

// Every active resort must have an explicit report record or a no-update placeholder.
const seen = new Set();
const availabilityRank = { open: 0, partial: 0, closed: 1, unknown: 2 };
const colorByAvailability = {
  open: '#16a34a',
  partial: '#16a34a',
  closed: '#dc2626',
  unknown: '#94a3b8'
};
const radiusByAvailability = { open: 9, partial: 9, closed: 6, unknown: 6 };
const allowedAmpel = new Set(['green', 'orange', 'red', 'unknown']);
const allowedFreshnessClass = new Set(['freshness-current', 'freshness-older', 'freshness-none']);

let previousRank = -1;
let previousRegionOrder = -Infinity;
let previousSortOrder = -Infinity;
for (let index = 0; index < data.loipen.length; index += 1) {
  const item = data.loipen[index];
  const label = `loipen[${index}] (${item.id || 'missing id'})`;
  const resort = resorts.get(item.id);
  let matchedRegisteredSource = null;

  report(Boolean(resort), `${label}: id is not a resort feature in regions.json`);
  report(!seen.has(item.id), `${label}: duplicate data id`);
  seen.add(item.id);
  report(item.displayOrder === index + 1, `${label}: displayOrder must equal its array position (${index + 1})`);

  report(Object.hasOwn(availabilityRank, item.availability), `${label}: invalid availability`);
  report(Object.hasOwn(colorByAvailability, item.availability), `${label}: no color rule for availability`);
  report(item.markerColor === colorByAvailability[item.availability], `${label}: markerColor does not match its declared availability`);
  report(item.markerRadius === radiusByAvailability[item.availability], `${label}: markerRadius does not match its declared availability`);
  report(allowedAmpel.has(item.ampel), `${label}: invalid ampel`);
  report(item.sourceTier === null || item.sourceTier === 1 || item.sourceTier === 2, `${label}: sourceTier must be 1, 2, or null`);
  report(typeof item.status === 'string' && item.status.length > 0, `${label}: status is required`);
  report(typeof item.details === 'string', `${label}: details must be a string`);
  report(typeof item.freshnessLabel === 'string' && item.freshnessLabel.length > 0, `${label}: freshnessLabel is required`);
  report(allowedFreshnessClass.has(item.freshnessClass), `${label}: invalid freshnessClass`);
  report(typeof item.updatedDisplay === 'string', `${label}: updatedDisplay is required`);
  report(typeof item.updatedCompact === 'string', `${label}: updatedCompact is required`);

  if (Object.hasOwn(availabilityRank, item.availability)) {
    const rank = availabilityRank[item.availability];
    const resortRegionOrder = resort?.regionOrder ?? Infinity;
    const resortSortOrder = resort?.properties.sortOrder ?? Infinity;
    report(rank >= previousRank, `${label}: groups must be ordered open/partial, closed, unknown`);
    if (rank === previousRank) {
      report(
        resortRegionOrder > previousRegionOrder ||
          (resortRegionOrder === previousRegionOrder && resortSortOrder >= previousSortOrder),
        `${label}: resort region/sortOrder is out of order within its group`
      );
    }
    if (rank !== previousRank) {
      previousRegionOrder = -Infinity;
      previousSortOrder = -Infinity;
    }
    previousRank = rank;
    previousRegionOrder = resortRegionOrder;
    previousSortOrder = resortSortOrder;
  }

  if (item.sourceTier === null) {
    report(item.availability === 'unknown', `${label}: missing source must have unknown availability`);
    report(item.ampel === 'unknown', `${label}: missing source must have unknown ampel`);
    report(!item.sourceName && !item.sourceUrl, `${label}: missing source must not name a source`);
    report(!item.updated, `${label}: missing source must not have an update time`);
    report(item.status === 'Kein Saison-Update', `${label}: unknown placeholder status must be "Kein Saison-Update"`);
    report(item.freshnessClass === 'freshness-none', `${label}: unknown placeholder must use freshness-none`);
    report(item.freshnessLabel === 'Ohne Datenstand', `${label}: unknown placeholder must use the "Ohne Datenstand" badge`);
    report(item.updatedDisplay === '–' && item.updatedCompact === '–', `${label}: unknown placeholder must not display an update timestamp`);
  } else {
    report(typeof item.sourceName === 'string' && item.sourceName.length > 0, `${label}: sourceName is required`);
    report(typeof item.sourceUrl === 'string' && item.sourceUrl.length > 0, `${label}: sourceUrl is required`);
    if (resort && item.sourceUrl) {
      let host = '';
      try {
        host = new URL(item.sourceUrl).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        errors.push(`${label}: sourceUrl is not an absolute URL`);
      }
      matchedRegisteredSource = (resort.properties.sources || []).find(source => {
        try {
          const sourceHost = new URL(source.url).hostname.toLowerCase().replace(/^www\./, '');
          return source.tier === item.sourceTier && sourceHost === host;
        } catch {
          return false;
        }
      });
      if (!matchedRegisteredSource) matchedRegisteredSource = communityPortalFor(communityPortals, item);
      report(Boolean(matchedRegisteredSource), `${label}: sourceTier/sourceUrl do not match a registered source`);
      if (matchedRegisteredSource?.lookbackDays) {
        report(item.sourceName === matchedRegisteredSource.label, `${label}: community sourceName must match its registered portal label`);
        report(['open', 'partial'].includes(item.availability), `${label}: community portal data must be open or partial`);
        report(item.ampel === 'orange', `${label}: community portal data must use orange ampel`);
        report(item.freshnessClass === 'freshness-older', `${label}: community portal data must use freshness-older`);
        report(parseGermanReportDate(item.updated) !== null, `${label}: community portal data needs a dated current-season report`);
      }
    }
  }

  const explicitUndatedMapClosure = item.freshnessClass === 'freshness-none'
    && item.sourceTier === 1
    && matchedRegisteredSource?.allowsUndatedClosure === true
    && item.sourceName === matchedRegisteredSource.label
    && (() => { try { const url = new URL(item.sourceUrl); return url.pathname === '/de/loipen' && url.searchParams.get('region') === '6'; } catch { return false; } })()
    && /momentan geschlossen/i.test(item.details);
  const explicitUndatedRenderedClosure = item.freshnessClass === 'freshness-none'
    && item.sourceTier === 1
    && matchedRegisteredSource?.requiresBrowser === true
    && matchedRegisteredSource?.allowsUndatedClosure === true
    && item.sourceName === matchedRegisteredSource.label
    && typeof item.checkedAt === 'string'
    && !Number.isNaN(Date.parse(item.checkedAt))
    && (/alle\s+(?:\d+|vier)\b[^.]*\bloipen\b[^.]*geschlossen/i.test(item.details)
      || /\b0\s+(?:aktive[nr]?|offene[nr]?|geöffnete[nr]?)\s+loipen\b/i.test(item.details));
  const explicitUndatedClosure = explicitUndatedMapClosure || explicitUndatedRenderedClosure;
  if (item.sourceTier !== null && item.freshnessClass === 'freshness-none') {
    report(item.sourceTier === 1, `${label}: unknown source timestamp is allowed only for Tier 1 live status`);
    report(item.availability === 'open' || item.availability === 'partial' || explicitUndatedClosure, `${label}: undated status requires open/partial availability or complete explicit closure evidence from an authorized source`);
    report(item.ampel === 'unknown', `${label}: an unknown source timestamp requires unknown ampel`);
    report(item.updated === '', `${label}: unknown source timestamp must leave updated empty`);
    report(item.updatedDisplay === 'Update-Datum unbekannt', `${label}: unknown source timestamp needs the explicit display label`);
    report(item.updatedCompact === '–', `${label}: unknown source timestamp needs an em dash in the compact label`);
    report(item.freshnessLabel === 'Update-Datum unbekannt', `${label}: unknown source timestamp needs the matching freshness label`);
    report(typeof item.checkedAt === 'string' && !Number.isNaN(Date.parse(item.checkedAt)), `${label}: undated live status needs an ISO checkedAt`);
    report(typeof item.checkedAtDisplay === 'string' && item.checkedAtDisplay.length > 0, `${label}: undated live status needs checkedAtDisplay`);
  }
  if (item.availability === 'closed') {
    report(item.sourceTier === 1, `${label}: only a Tier 1 source may set closed availability`);
    if (item.freshnessClass === 'freshness-none') {
      report(explicitUndatedClosure && item.ampel === 'unknown', `${label}: undated closure requires complete explicit closure evidence from an authorized source and unknown ampel`);
    } else {
      report(item.ampel === 'red', `${label}: dated Tier 1 closure must have red ampel`);
    }
  }
  if (item.ampel === 'red') {
    report(item.sourceTier === 1 && item.availability === 'closed', `${label}: red ampel requires a Tier 1 closure`);
  }
  if (item.sourceTier === 2) {
    report(item.ampel !== 'green' && item.ampel !== 'red', `${label}: Tier 2 cannot set green or red ampel`);
  }

  const evidenceText = `${item.status} ${item.details}`.toLocaleLowerCase('de-DE');
  if (item.availability === 'open') {
    const explicitClosure = /keine\s+(?:strecke|loipe|loipen)\s+gespurt|\b0\s*\/\s*\d+\s*(?:loipen|strecken)\b|geschlossen|nicht befahrbar/.test(evidenceText);
    const zeroGroomedDistance = /(?:^|[^\d,])0(?:[.,]0+)?\s*km\b/.test(evidenceText);
    // A resort may report a positive qualitative trail condition while its
    // separate grooming-distance field is zero. Keep both facts; the explicit
    // trail condition remains usable unless the report also says closed.
    const veryGoodTrailCondition = /loipenzustand[^;]{0,24}sehr\s+gut|sehr\s+guter\s+loipenzustand/.test(evidenceText);
    report(!explicitClosure && (!zeroGroomedDistance || veryGoodTrailCondition), `${label}: open conflicts with an explicit negative/zero/closure statement`);
  }

  if (resort) {
    report(item.id === resort.properties.id, `${label}: id mismatch`);
  }
}

for (const item of data.loipen) report(resorts.has(item.id), `Unexpected data id: ${item.id}`);
for (const id of resorts.keys()) report(seen.has(id), `Missing data record for resort: ${id}`);

if (errors.length) {
  console.error(`Status data validation failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Status data valid: ${data.loipen.length} resort records for ${resorts.size} known resort features, ordered for display.`);
