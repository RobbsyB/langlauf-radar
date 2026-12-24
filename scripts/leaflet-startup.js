(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LanglaufLeafletStartup = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function load({ document, scriptUrl, panel, message, retryButton, onLoad }) {
    let activeScript = null;
    let attempt = 0;
    let loaded = false;

    function startAttempt() {
      if (loaded) return;
      const currentAttempt = ++attempt;
      if (attempt > 1) {
        panel.hidden = false;
        panel.setAttribute('role', 'status');
        panel.setAttribute('aria-busy', 'true');
        message.textContent = 'Karte und Loipenliste werden erneut geladen …';
      }
      retryButton.hidden = true;
      retryButton.disabled = true;

      const script = document.createElement('script');
      script.src = scriptUrl;
      script.onload = () => {
        if (currentAttempt !== attempt || loaded) return;
        loaded = true;
        panel.hidden = true;
        panel.removeAttribute('aria-busy');
        retryButton.hidden = true;
        retryButton.disabled = false;
        onLoad();
      };
      script.onerror = () => {
        if (currentAttempt !== attempt || loaded) return;
        panel.hidden = false;
        panel.setAttribute('role', 'alert');
        panel.removeAttribute('aria-busy');
        message.textContent = 'Die Loipenliste und Karte konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.';
        retryButton.hidden = false;
        retryButton.disabled = false;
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
