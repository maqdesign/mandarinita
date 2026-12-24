(() => {
  const buttons = [...document.querySelectorAll('[data-workspace-install]')];
  if (!buttons.length) return;
  let installPrompt;
  let help;
  const standalone = matchMedia('(display-mode: standalone)');
  const hide = () => buttons.forEach(button => { button.hidden = true; });
  const update = () => buttons.forEach(button => { button.hidden = standalone.matches || navigator.standalone === true; });
  function showHelp() {
    if (!help) {
      help = document.createElement('dialog');
      help.className = 'workspace-install-help';
      help.setAttribute('aria-labelledby', 'workspace-install-title');
      help.innerHTML = '<h2 id="workspace-install-title">Instalar Mandarinita</h2><p>Una sola app para Administración y el Taller.</p><ul><li><strong>iPhone o iPad:</strong> en Safari, toca Compartir y luego Añadir a pantalla de inicio.</li><li><strong>Computadora o Android:</strong> busca Instalar app en el menú del navegador.</li></ul><form method="dialog"><button type="submit" autofocus>Listo</button></form>';
      document.body.append(help);
    }
    help.showModal();
  }
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const prompt = installPrompt;
      installPrompt = null;
      if (!prompt) return showHelp();
      try {
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === 'accepted') hide();
      } catch {
        showHelp();
      }
    });
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    update();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; hide(); });
  standalone.addEventListener?.('change', update);
  update();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/editor-service-worker.js', { scope: '/' }).catch(() => {});
  }
})();
