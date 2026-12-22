'use strict';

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

module.exports = { communityPortalFor, isUnsafeStatusUrl, parseGermanReportDate };
