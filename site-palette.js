'use strict';

(() => {
  const colorChoices = {
    kitchen: 'Warme keuken',
    rainforest: 'Regenwoud',
    sorrel: 'Roselle',
    indigo: 'Avondblauw'
  };
  const names = Object.keys(colorChoices);
  const preferenceKey = 'sranan-palette-preferences';
  const visitKey = 'sranan-palette-visit';
  const interval = 30 * 60 * 1000;
  let preferences = { automatic: false, palette: 'kitchen' };
  let visit;
  let timer;

  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey));
    if (saved && names.includes(saved.palette)) preferences = saved;
    visit = JSON.parse(sessionStorage.getItem(visitKey));
    const navigation = performance.getEntriesByType('navigation')[0];
    const sameSite = document.referrer.startsWith(location.origin + '/');
    if (navigation?.type === 'navigate' && !sameSite) visit = null;
  } catch {}

  function differentFrom(current) {
    const other = names.filter(name => name !== current);
    return other[Math.floor(Math.random() * other.length)];
  }

  function store() {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences));
      sessionStorage.setItem(visitKey, JSON.stringify(visit));
    } catch {}
  }

  function apply() {
    if (preferences.automatic && (!visit || visit.until <= Date.now() ||
        !names.includes(visit.palette) || !Number.isFinite(visit.until))) {
      visit = { palette: differentFrom(preferences.palette), until: Date.now() + interval };
      preferences.palette = visit.palette;
      store();
    }
    const palette = preferences.palette;
    document.documentElement.dataset.palette = palette;
    for (const swatch of swatches) {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.theme === palette));
    }
    automatic.checked = preferences.automatic;
    clearTimeout(timer);
    if (preferences.automatic) timer = setTimeout(() => apply(), Math.max(0, visit.until - Date.now()));
  }

  const footer = document.querySelector('footer');
  if (!footer) return;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'palette-control';
  trigger.textContent = 'Kleurthema';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'palette-dialog');
  footer.appendChild(trigger);
  const dialog = document.createElement('dialog');
  dialog.id = 'palette-dialog';
  dialog.setAttribute('aria-labelledby', 'palette-title');
  dialog.innerHTML = `<form method="dialog" class="dialog-head">
      <h3 id="palette-title">Kleurthema</h3>
      <button type="submit" class="close" aria-label="Sluiten">×</button>
    </form>
    <div class="palette-control-panel">
      <div class="palette-swatches" role="group" aria-label="Kleurenpalet">
        ${names.map(name => `<button type="button" class="palette-swatch" data-theme="${name}" aria-pressed="false">
          <span class="palette-disc" aria-hidden="true"></span><span>${colorChoices[name]}</span>
        </button>`).join('')}
      </div>
      <label class="check"><input type="checkbox"> Wissel bij een nieuw bezoek en elk halfuur</label>
    </div>`;
  document.body.appendChild(dialog);
  trigger.onclick = () => dialog.showModal();
  const swatches = dialog.querySelectorAll('.palette-swatch');
  const automatic = dialog.querySelector('input');
  for (const swatch of swatches) {
    swatch.addEventListener('click', () => {
      preferences = { automatic: false, palette: swatch.dataset.theme };
      visit = null;
      store();
      apply();
    });
  }
  automatic.onchange = () => {
    preferences.automatic = automatic.checked;
    visit = null;
    store();
    apply();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
  addEventListener('storage', event => {
    if (event.key !== preferenceKey || !event.newValue) return;
    try {
      const revised = JSON.parse(event.newValue);
      if (names.includes(revised.palette)) {
        // A rotating tab updates the last palette, without forcing a different tab to reroll.
        if (revised.automatic && preferences.automatic) return;
        preferences = revised;
        visit = revised.automatic ? { palette: revised.palette, until: Date.now() + interval } : null;
        apply();
      }
    } catch {}
  });
  apply();
})();
