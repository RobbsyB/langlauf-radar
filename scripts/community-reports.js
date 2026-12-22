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
  const loadedAreas = new Set();

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-trail-report-area]');
    if (!trigger) return;
    activeAreaId = trigger.dataset.trailReportArea;
    form.reset();
    feedback.textContent = '';
    dialog.showModal();
  });
  closeButton.addEventListener('click', () => dialog.close());

  async function load(areaId, { refresh = false } = {}) {
    const section = document.querySelector(`[data-community-reports="${CSS.escape(areaId)}"]`);
    const list = section?.querySelector('.community-report-list');
    if (!list || (loadedAreas.has(areaId) && !refresh)) return;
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
      list.replaceChildren();
      if (!Array.isArray(reports) || reports.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'community-report-empty';
        empty.textContent = 'Keine Meldungen in den letzten 7 Tagen.';
        list.append(empty);
      } else {
        reports.forEach(report => {
          const item = document.createElement('li');
          const date = new Date(report.created_at);
          const now = new Date();
          const minutes = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60000));
          const hours = Math.round(minutes / 60);
          const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
          const reportDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
          const daysAgo = Math.round((today - reportDay) / 86400000);
          const clock = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(date);
          let time;
          if (daysAgo === 1) time = `Gestern, ${clock}`;
          else if (daysAgo === 2) time = `Vorgestern, ${clock}`;
          else if (daysAgo > 2) time = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
          else time = minutes < 60
            ? new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-minutes, 'minute')
            : new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-hours, 'hour');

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
          if (report.is_gps_verified === true || Number(report.is_gps_verified) === 1) {
            const trust = document.createElement('small');
            trust.className = 'community-report-trust community-report-trust-verified';
            trust.textContent = 'Vor Ort geprüft!';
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
    const condition = form.elements.condition.value;
    if (!activeAreaId || !condition) return;
    if (!apiUrl) {
      feedback.textContent = 'Das Meldesystem ist noch nicht eingerichtet.';
      return;
    }

    submitButton.disabled = true;
    const wantsLocationCheck = form.elements.verify_location.checked;
    let position = null;
    let locationCheckFailed = false;
    if (wantsLocationCheck && navigator.geolocation) {
      feedback.textContent = 'Standort wird einmalig geprüft …';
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

    feedback.textContent = 'Meldung wird gesendet …';
    try {
      const reportBody = {
        area_id: activeAreaId,
        condition,
        tags: Array.from(form.querySelectorAll('input[name="tags"]:checked'), input => input.value),
        comment: form.elements.comment.value.trim()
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
      if (response.status === 429) throw new Error('Von dieser Verbindung wurde für dieses Gebiet vor Kurzem bereits ein Hinweis abgegeben. Versuch es später erneut.');
      if (!response.ok) throw new Error('Die Meldung konnte nicht gespeichert werden. Bitte versuche es später erneut.');
      if (result.report?.is_gps_verified) {
        feedback.textContent = 'Danke! Deine Meldung ist „Vor Ort geprüft!“.';
      } else if (position) {
        feedback.textContent = 'Danke! Dein Hinweis wurde gespeichert, der Standort lag aber außerhalb des Prüfbereichs.';
      } else if (locationCheckFailed) {
        feedback.textContent = 'Danke! Dein Hinweis wurde ohne Vor-Ort-Prüfung gespeichert.';
      } else {
        feedback.textContent = 'Danke! Dein Community-Hinweis wurde gespeichert.';
      }
      await load(activeAreaId, { refresh: true });
      window.setTimeout(() => dialog.close(), 1200);
    } catch (error) {
      feedback.textContent = error.message || 'Die Meldung konnte nicht gesendet werden.';
    } finally {
      submitButton.disabled = false;
    }
  });

  window.communityTrailReports = { load };
})();