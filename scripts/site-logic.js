'use strict';

(function (root) {
  function berlinDateKey(value) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date(value));
    const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${fields.year}-${fields.month}-${fields.day}`;
  }

  function eventDateKey(event, endpoint) {
    const field = endpoint === 'endDate' ? 'endDate' : 'startDate';
    const fallback = endpoint === 'endDate' ? (event.endsAt || event.startsAt) : event.startsAt;
    const value = event[field] || fallback || '';
    const key = String(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
    const parsed = new Date(`${key}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== key ? '' : key;
  }

  function matchesResortFilters(item, filters, favoriteIds, availableTrailIds) {
    const query = filters.query.toLocaleLowerCase('de-DE');
    const searchableName = `${item.name || ''} ${item.regionName || ''}`.toLocaleLowerCase('de-DE');
    if (query && !searchableName.includes(query)) return false;
    if (filters.regionId && item.regionId !== filters.regionId) return false;
    if (filters.availability.size && !filters.availability.has(item.availability)) return false;
    if (filters.freshness.size && !filters.freshness.has(item.freshnessClass)) return false;
    if (filters.favoritesOnly && !favoriteIds.has(item.id)) return false;
    if (filters.trailsOnly && !availableTrailIds.has(item.id)) return false;
    if (filters.webcamsOnly && !item.webcams?.length) return false;
    return true;
  }

  function parseSharedView(value) {
    if (!value) return null;
    const [latitude, longitude, zoom, ...extra] = value.split(',').map(Number);
    if (extra.length || ![latitude, longitude, zoom].every(Number.isFinite) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || zoom < 0 || zoom > 20) return null;
    return { latitude, longitude, zoom };
  }

  function parseFavoriteIds(raw, knownIds) {
    const stored = JSON.parse(raw || '[]');
    return new Set(Array.isArray(stored)
      ? stored.filter(id => typeof id === 'string' && knownIds.has(id))
      : []);
  }

  function toggleFavorite(ids, id) {
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    return ids.has(id);
  }

  function getChangeFeedState(events, favoriteIds, scope) {
    const validEvents = Array.isArray(events)
      ? events.filter(event => event && typeof event.resortId === 'string')
      : [];
    if (scope === 'favorites' && favoriteIds.size === 0) return { state: 'no-favorites', events: [] };
    const visibleEvents = scope === 'favorites'
      ? validEvents.filter(event => favoriteIds.has(event.resortId))
      : validEvents;
    return visibleEvents.length
      ? { state: 'events', events: visibleEvents }
      : { state: 'empty', events: [] };
  }

  function normalizeCheckedAtDisplay(value) {
    return String(value ?? '').replace(/^(?:\s*Geprüft\s*:?\s*)+/i, '').trim();
  }

  const api = Object.freeze({ berlinDateKey, eventDateKey, matchesResortFilters, parseSharedView, parseFavoriteIds, toggleFavorite, getChangeFeedState, normalizeCheckedAtDisplay });
  root.LanglaufSiteLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

