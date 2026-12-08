/* Isolated opt-in control for the public episode reader. */
(() => {
  const pages = new WeakMap();
  window.MandarinitaPrintReader = {
    update(dialog, work, language) {
      if (!dialog) return;
      let link = pages.get(dialog);
      const id = work?.episodeId;
      if (!/^ep-[a-zA-Z0-9_-]{1,96}$/.test(id || '') || !work.images?.length) {
        link?.remove();
        return;
      }
      if (!link) {
        link = document.createElement('a');
        link.className = 'reader-utility-button reader-print';
        link.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6zM6 12h.01"/></svg>';
        pages.set(dialog, link);
      }
      const lang = language === 'en' ? 'en' : 'es';
      const label = lang === 'en' ? 'Print this episode' : 'Imprimir episodio';
      link.setAttribute('aria-label', label);
      link.title = label;
      const params = new URLSearchParams({ episode:id, lang });
      const from = new URLSearchParams(location.search);
      if (from.get('view') === 'calendario') {
        params.set('view','calendario');
        const year=from.get('year');
        if (/^\d{4}$/.test(year || '')) params.set('year',year);
      }
      link.href = '/imprimir-episodio.html?' + params;
      if (!link.isConnected) {
        const share = dialog.querySelector('.reader-share');
        if (share) share.after(link);
        else dialog.querySelector('.reader-footer-meta')?.append(link);
      }
    }
  };
})();
