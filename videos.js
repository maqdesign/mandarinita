(() => {
  const button = document.querySelector('#video-instagram-load');
  const stage = document.querySelector('#video-instagram-stage');
  if (!button || !stage) return;
  button.hidden = false;
  button.addEventListener('click', () => {
    if (stage.querySelector('iframe')) return;
    const iframe = document.createElement('iframe');
    iframe.title = 'Mandarinita · Instagram Reel';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'fullscreen; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.src = 'https://www.instagram.com/reel/DeSiUd1TB-v/embed/';
    stage.querySelector('img').hidden = true;
    button.hidden = true;
    stage.classList.add('has-reel');
    stage.append(iframe);
    iframe.focus({ preventScroll: true });
  });
})();
