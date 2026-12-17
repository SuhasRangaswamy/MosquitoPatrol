// Fullscreen button (and the F key). Hidden where the Fullscreen API is not available.
export function initFullscreen(button) {
  if (!button) return;
  const root = document.documentElement;
  const supported = !!(root.requestFullscreen && document.exitFullscreen);
  if (!supported) { button.remove(); return; }

  const isFull = () => !!document.fullscreenElement;

  function sync() {
    const full = isFull();
    button.setAttribute('aria-pressed', String(full));
    button.setAttribute('aria-label', full ? 'Exit fullscreen' : 'Enter fullscreen');
    button.title = full ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    button.classList.toggle('is-full', full);
  }

  async function toggle() {
    try {
      if (isFull()) {
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen({ navigationUI: 'hide' });
        // On phones, also ask for landscape. Not supported everywhere, so failures are ignored.
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // The browser refused (for example inside a restricted frame): leave the button as it is.
    }
  }

  button.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
  });
  document.addEventListener('fullscreenchange', sync);
  sync();
}
