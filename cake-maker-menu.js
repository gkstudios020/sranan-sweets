'use strict';

(() => {
  const link = document.querySelector('[data-cake-maker-menu]');
  if (!link) return;

  const key = 'sranan-cake-maker-menu';
  try {
    if (sessionStorage.getItem(key) === 'shown') {
      link.hidden = false;
      return;
    }
  } catch {
    // The shortcut still works on this page if browser storage is unavailable.
  }

  window.addEventListener('keydown', function reveal(event) {
    if (event.key !== '1' || event.defaultPrevented || event.repeat || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const target = event.target;
    if (target instanceof Element &&
        (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], [role="spinbutton"], dialog[open]'))) return;

    link.hidden = false;
    try {
      sessionStorage.setItem(key, 'shown');
    } catch {
      // Visibility is already updated for this page.
    }

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      link.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    }
    window.removeEventListener('keydown', reveal);
  });
})();
