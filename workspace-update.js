(() => {
  const current = document.querySelector('meta[name="mandarinita-release"]')?.content;
  if (!/^[\da-f]{40}$/i.test(current || '')) return;
  const banner = document.createElement('aside');
  banner.className = 'workspace-update';
  banner.hidden = true;
  banner.setAttribute('aria-label', 'Actualización de Mandarinita');
  banner.innerHTML = '<div class="workspace-update-copy" role="status" aria-live="polite"><strong>Nueva versión disponible</strong><p>Recarga para ver los cambios.</p></div><div class="workspace-update-actions"><button type="button" data-refresh>Recargar</button><button type="button" data-dismiss>Ahora no</button></div>';
  document.body.append(banner);
  const refresh = banner.querySelector('[data-refresh]');
  const dismiss = banner.querySelector('[data-dismiss]');
  const detail = banner.querySelector('p');
  const normal = 'Recarga para ver los cambios.';
  let latest = '', ignored = '', checking = false, checkingSince = 0;
  dismiss.onclick = () => { ignored = latest; banner.hidden = true; };
  refresh.onclick = () => {
    const request = { block(message) { detail.textContent = message; } };
    detail.textContent = normal;
    if (!window.dispatchEvent(new CustomEvent('mandarinita:before-workspace-refresh', {cancelable:true,detail:request}))) return;
    location.reload();
  };
  async function check() {
    if (document.hidden || checking || Date.now() - checkingSince < 3500) return;
    checking = true; checkingSince = Date.now();
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch('/workspace-release.json', { cache:'no-store', credentials:'same-origin', redirect:'error', signal:controller.signal });
      if (!response.ok) return;
      const { version } = await response.json();
      if (!/^[\da-f]{40}$/i.test(version || '')) return;
      if (latest !== version) detail.textContent = normal;
      latest = version;
      banner.hidden = latest === current || latest === ignored;
    } catch { /* The editor keeps working offline; try on reconnect. */ }
    finally { clearTimeout(deadline); checking = false; }
  }
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  setInterval(check, 45000);
  void check();
})();
