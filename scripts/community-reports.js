(() => {
  const dialog = document.getElementById('community-report-dialog');
  const form = document.getElementById('community-report-form');
  const feedback = dialog?.querySelector('.community-report-feedback');
  const closeButton = dialog?.querySelector('.community-report-close');
  const submitButton = dialog?.querySelector('.community-report-submit');
  if (!dialog || !form || !feedback || !closeButton || !submitButton) return;
  const apiUrl = String(window.COMMUNITY_REPORTS_API_URL || '').replace(/\/+$/, '');

  const conditionLabels = {
    freshly_groomed: 'Top / Frisch präpariert',
    good: 'Gut fahrbar',
    icy_poor: 'Nur Eingeschränkt',
    closed: 'Nicht fahrbar / Geschlossen'
  };
  const tagLabels = {
    classic: 'Klassisch gespurt',
    skating: 'Skating präpariert',
    icy: 'Hart / Eisig',
    soft: 'Weich / Sulzig',
    debris: 'Dreck / Tannennadeln',
    bare_patches: 'Schneefreie Stellen'
  };
  let activeAreaId = null;
  let dialogSession = 0;
  const loadedAreas = new Set();
  const activeLoadsByArea = new Map();

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-trail-report-area]');
    if (!trigger) return;
    activeAreaId = trigger.dataset.trailReportArea;
    dialogSession += 1;
    form.reset();
    feedback.textContent = '';
    submitButton.disabled = false;
    dialog.showModal();
  });
  closeButton.addEventListener('click', () => {
    dialogSession += 1;
    dialog.close();
  });
  dialog.addEventListener('cancel', () => { dialogSession += 1; });

  function closeDialogForSession(session) {
    if (session !== dialogSession) return;
    dialogSession += 1;
    dialog.close();
  }

  async function load(areaId, { refresh = false } = {}) {
    const section = document.querySelector(`[data-community-reports="${CSS.escape(areaId)}"]`);
    const list = section?.querySelector('.community-report-list');
    if (!list || (loadedAreas.has(areaId) && !refresh)) return;
    const loadToken = {};
    activeLoadsByArea.set(areaId, loadToken);
    list.replaceChildren();
    const loading = document.createElement('li');
    loading.className = 'community-report-empty';
    loading.textContent = 'Meldungen werden geladen …';
    list.append(loading);
    try {
      if (!apiUrl) throw new Error('Das Meldesystem ist noch nicht eingerichtet.');
      const response = await fetch(`${apiUrl}?area_id=${encodeURIComponent(areaId)}`, { headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error('Laden nicht möglich');
      const { reports } = await response.json();
      if (activeLoadsByArea.get(areaId) !== loadToken) return;
      list.replaceChildren();
      if (!Array.isArray(reports) || reports.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'community-report-empty';
        empty.textContent = 'Keine Meldungen in den letzten 7 Tagen.';
        list.append(empty);
      } else {
        reports.forEach(report => {
          const item = document.createElement('li');
          const time = window.communityReportLogic.formatReportTime(report.created_at);
          const heading = document.createElement('div');
          heading.className = 'community-report-heading';
          const timeLabel = document.createElement('span');
          timeLabel.className = 'community-report-time';
          timeLabel.textContent = time;
          const condition = document.createElement('strong');
          condition.className = 'community-report-condition';
          condition.textContent = conditionLabels[report.condition] || 'Zustand gemeldet';
          heading.append(timeLabel, condition);
          item.append(heading);

          if (report.comment) {
            const comment = document.createElement('span');
            comment.className = 'community-report-entry-comment';
            comment.textContent = `„${report.comment}“`;
            item.append(comment);
          }
          const badges = document.createElement('div');
          badges.className = 'community-report-badges';
          const nearbyLocationLabel = window.communityReportLogic.reportedNearbyLocationLabel(report);
          if (nearbyLocationLabel) {
            const trust = document.createElement('small');
            trust.className = 'community-report-trust community-report-location-nearby';
            trust.textContent = nearbyLocationLabel;
            badges.append(trust);
          }
          const tags = Array.isArray(report.tags) ? report.tags.filter(tag => tagLabels[tag]) : [];
          tags.forEach(tag => {
            const chip = document.createElement('span');
            chip.className = 'community-report-tag';
            chip.textContent = tagLabels[tag];
            badges.append(chip);
          });
          if (badges.childElementCount) item.append(badges);          list.append(item);
        });
      }
      loadedAreas.add(areaId);
    } catch (error) {
      if (activeLoadsByArea.get(areaId) !== loadToken) return;
      list.replaceChildren();
      const failed = document.createElement('li');
      failed.className = 'community-report-empty';
      failed.textContent = error.message === 'Das Meldesystem ist noch nicht eingerichtet.'
        ? error.message
        : 'Community-Meldungen sind gerade nicht verfügbar.';
      list.append(failed);
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submissionSession = dialogSession;
    const areaId = activeAreaId;
    const condition = form.elements.condition.value;
    const tags = Array.from(form.querySelectorAll('input[name="tags"]:checked'), input => input.value);
    const comment = form.elements.comment.value.trim();
    if (!areaId || !condition) return;
    if (!apiUrl) {
      feedback.textContent = 'Das Meldesystem ist noch nicht eingerichtet.';
      return;
    }

    submitButton.disabled = true;
    const wantsLocationCheck = form.elements.verify_location.checked;
    let position = null;
    let locationCheckFailed = false;
    if (wantsLocationCheck && navigator.geolocation) {
      feedback.textContent = 'Standort wird einmalig abgerufen …';
      try {
        position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 12000
        }));
      } catch {
        locationCheckFailed = true;
      }
    } else if (wantsLocationCheck) {
      locationCheckFailed = true;
    }

    if (submissionSession !== dialogSession) return;
    feedback.textContent = 'Meldung wird gesendet …';
    try {
      const reportBody = {
        area_id: areaId,
        condition,
        tags,
        comment
      };
      if (position) {
        reportBody.latitude = position.coords.latitude;
        reportBody.longitude = position.coords.longitude;
      }
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(reportBody)
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 429) throw new Error('Von dieser Verbindung wurden innerhalb der letzten sechs Stunden bereits zu viele Hinweise abgegeben. Versuch es später erneut.');
      if (!response.ok) throw new Error('Die Meldung konnte nicht gespeichert werden. Bitte versuche es später erneut.');
      await load(areaId, { refresh: true });
      if (submissionSession !== dialogSession) return;
      feedback.textContent = window.communityReportLogic.locationSubmissionMessage({
        reportedNearArea: result.report?.reported_near_area,
        hasPosition: Boolean(position),
        locationCheckFailed
      });
      window.setTimeout(() => closeDialogForSession(submissionSession), 1200);
    } catch (error) {
      if (submissionSession === dialogSession) {
        feedback.textContent = error.message || 'Die Meldung konnte nicht gesendet werden.';
      }
    } finally {
      if (submissionSession === dialogSession) submitButton.disabled = false;
    }
  });

  window.communityTrailReports = { load };
})();
