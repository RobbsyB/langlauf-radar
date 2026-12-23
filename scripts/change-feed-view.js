'use strict';

(function (root) {
  function makeEventRow(event, resortNames) {
    const item = document.createElement('li');
    item.className = 'change-feed-item';

    const availability = event.current?.availability;
    const dot = document.createElement('span');
    dot.className = `change-feed-dot change-feed-dot--${['open', 'partial', 'closed', 'unknown'].includes(availability) ? availability : 'unknown'}`;
    dot.setAttribute('aria-hidden', 'true');

    const content = document.createElement('div');
    content.className = 'change-feed-content';
    const name = document.createElement('h2');
    name.className = 'change-feed-name';
    name.textContent = resortNames.get(event.resortId) || event.resortId;
    const summary = document.createElement('p');
    summary.className = 'change-feed-summary';
    summary.textContent = typeof event.summary === 'string' ? event.summary : 'Status geändert.';
    const time = document.createElement('time');
    time.className = 'change-feed-time';
    if (typeof event.detectedAt === 'string') time.dateTime = event.detectedAt;
    time.textContent = event.detectedAtDisplay || event.detectedAt || '';

    content.append(name, summary, time);
    item.append(dot, content);
    return item;
  }

  function initialize(container, history, resortNames, favoriteIds) {
    if (!container || !root.LanglaufSiteLogic) return;
    const list = container.querySelector('#changes-list');
    const status = container.querySelector('#changes-status');
    const noFavorites = container.querySelector('#changes-no-favorites');
    const noUpdates = container.querySelector('#changes-no-updates');
    const scopeButtons = [...container.querySelectorAll('[data-change-scope]')];
    if (!list || !status || !noFavorites || !noUpdates || !scopeButtons.length) return;

    const events = Array.isArray(history?.events) ? history.events : [];
    let scope = 'favorites';

    function render() {
      const result = root.LanglaufSiteLogic.getChangeFeedState(events, favoriteIds, scope);
      scopeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.changeScope === scope)));
      list.replaceChildren();
      list.hidden = result.state !== 'events';
      noFavorites.hidden = result.state !== 'no-favorites';
      noUpdates.hidden = result.state !== 'empty';
      status.hidden = true;
      if (result.state === 'events') {
        const fragment = document.createDocumentFragment();
        result.events.forEach(event => fragment.append(makeEventRow(event, resortNames)));
        list.append(fragment);
      }
    }

    scopeButtons.forEach(button => button.addEventListener('click', () => {
      scope = button.dataset.changeScope === 'all' ? 'all' : 'favorites';
      render();
    }));
    render();
  }

  root.LanglaufChangeFeedView = Object.freeze({ initialize });
})(typeof window !== 'undefined' ? window : globalThis);

