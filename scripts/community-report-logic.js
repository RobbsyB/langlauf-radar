(function exposeCommunityReportLogic(root) {
  const dateFormatter = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const clockFormatter = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

  function formatReportTime(createdAt, now = new Date()) {
    const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
    if (Number.isNaN(date.getTime())) return '';
    const minutes = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60000));
    const hours = Math.round(minutes / 60);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const reportDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const daysAgo = Math.round((today - reportDay) / 86400000);
    const clock = clockFormatter.format(date);
    if (daysAgo === 1) return `Gestern, ${clock}`;
    if (daysAgo === 2) return `Vorgestern, ${clock}`;
    if (daysAgo > 2) return dateFormatter.format(date);
    return minutes < 60
      ? new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-minutes, 'minute')
      : new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-hours, 'hour');
  }

  function hasReportedNearbyLocation(report) {
    return report?.reported_near_area === true || Number(report?.reported_near_area) === 1;
  }

  function reportedNearbyLocationLabel(report) {
    return hasReportedNearbyLocation(report) ? 'Standortangabe in Loipennähe' : '';
  }

  function locationSubmissionMessage({ reportedNearArea, hasPosition = false, locationCheckFailed = false } = {}) {
    if (reportedNearArea === true) return 'Danke! Deine Standortangabe liegt in Loipennähe.';
    if (reportedNearArea === false && hasPosition) return 'Danke! Dein Hinweis wurde gespeichert, die Standortangabe liegt außerhalb des 3-km-Bereichs.';
    if (hasPosition) return 'Danke! Dein Hinweis wurde gespeichert; die Standortangabe konnte in dieser Vorschau nicht bewertet werden.';
    if (locationCheckFailed) return 'Danke! Dein Hinweis wurde ohne Standortangabe gespeichert.';
    return 'Danke! Dein Community-Hinweis wurde gespeichert.';
  }

  const logic = { formatReportTime, hasReportedNearbyLocation, reportedNearbyLocationLabel, locationSubmissionMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
  root.communityReportLogic = logic;
})(typeof window !== 'undefined' ? window : globalThis);
