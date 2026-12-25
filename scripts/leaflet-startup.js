(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LanglaufLeafletStartup = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function load({ document, scriptUrl, panel, message, retryButton, onLoad }) {
    let activeScript = null;
    let attempt = 0;
    let scriptLoaded = false;
    let initialized = false;

    function showFailure(errorMessage) {
      panel.hidden = false;
      panel.setAttribute('role', 'alert');
      panel.removeAttribute('aria-busy');
      message.textContent = errorMessage;
      retryButton.hidden = false;
      retryButton.disabled = false;
    }

    async function initialize(currentAttempt) {
      try {
        await onLoad();
        if (currentAttempt !== attempt || initialized) return;
        initialized = true;
        panel.hidden = true;
        panel.removeAttribute('aria-busy');
        retryButton.hidden = true;
        retryButton.disabled = false;
      } catch (error) {
        if (currentAttempt !== attempt || initialized) return;
        console.error('Dashboard-Daten konnten nicht geladen werden:', error);
        showFailure('Daten konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.');
      }
    }

    function startAttempt() {
      if (initialized) return;
      const currentAttempt = ++attempt;
      if (attempt > 1) {
        panel.hidden = false;
        panel.setAttribute('role', 'status');
        panel.setAttribute('aria-busy', 'true');
        message.textContent = scriptLoaded
          ? 'Daten werden erneut geladen …'
          : 'Karte und Loipenliste werden erneut geladen …';
      }
      retryButton.hidden = true;
      retryButton.disabled = true;

      if (scriptLoaded) return initialize(currentAttempt);

      const script = document.createElement('script');
      script.src = scriptUrl;
      script.onload = () => {
        if (currentAttempt !== attempt || scriptLoaded) return;
        scriptLoaded = true;
        return initialize(currentAttempt);
      };
      script.onerror = () => {
        if (currentAttempt !== attempt || scriptLoaded) return;
        showFailure('Die Loipenliste und Karte konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.');
      };

      activeScript?.remove();
      activeScript = script;
      document.body.appendChild(script);
    }

    retryButton.addEventListener('click', startAttempt);
    startAttempt();
  }

  return { load };
});
