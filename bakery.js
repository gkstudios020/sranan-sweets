'use strict';

const $ = id => document.getElementById(id);
const money = cents => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(cents / 100);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const dateKey = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Intl.DateTimeFormat('sv-SE').format(date);
};
const dateLabel = day => new Date(day + 'T12:00:00').toLocaleDateString('nl-NL', {
  weekday: 'short', day: 'numeric', month: 'long'
});

const defaults = {
  products: [
    { id: 'keksi', name: 'Keksi', color: '#794531', price: 1800, active: true },
    { id: 'gele-cake', name: 'Gele Cake', color: '#8a551d', price: 1600, active: true },
    { id: 'viadu', name: 'Viadu', color: '#48543a', price: 2200, active: true },
    { id: 'bojo', name: 'Bojo', color: '#8a493b', price: 1900, active: true },
    { id: 'ananascake', name: 'Ananascake', color: '#946034', price: 1950, active: true },
    { id: 'allakondre', name: 'Allakondre-cake', color: '#955761', price: 2250, active: true },
    { id: 'pandanspekkoek', name: 'Pandanspekkoek', color: '#626748', price: 2300, active: true },
    { id: 'pruimencake', name: 'Pruimencake', color: '#714a43', price: 2150, active: true },
    { id: 'kokoscake', name: 'Kokoscake', color: '#927747', price: 1950, imageExtension: 'jpg', active: true },
    { id: 'gembercake', name: 'Gembercake', color: '#995b37', price: 2050, imageExtension: 'jpg', active: true },
    { id: 'karamelcake', name: 'Karamelcake', color: '#9b6039', price: 2200, imageExtension: 'jpg', active: true },
    { id: 'marmercake', name: 'Marmercake', color: '#5d6448', price: 2100, imageExtension: 'jpg', active: true }
  ],
  orders: [], inquiries: [], subscribers: [], cart: [], discounts: [],
  settings: { limit: 8, lead: 2, closed: [], paused: false }
};
const key = 'sranan-sweets-demo-v1';
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    const state = { ...structuredClone(defaults), ...saved };
    const known = new Set(state.products.map(product => product.id));
    state.products.push(...defaults.products.filter(product => !known.has(product.id)));
    return state;
  } catch {
    return structuredClone(defaults);
  }
}
function write(state) {
  localStorage.setItem(key, JSON.stringify(state));
}
const sizes = [{ name: 'Standaard', extra: 0 }, { name: 'Groot', extra: 800 }];
const statuses = ['Betaald · nieuw', 'In voorbereiding', 'Klaar voor afhalen', 'Afgerond', 'Geannuleerd'];
const times = ['11:00–12:00', '14:00–15:00'];
const units = rows => rows.reduce((total, row) => total + row.quantity, 0);
function orderSize(row) {
  if (!row.recipe || typeof row.size === 'number') return sizes[row.size];
  return customSize(row.size);
}
const format = row => orderSize(row).name;

function availability(state, quantity) {
  if (state.settings.paused || quantity < 1) return [];
  return Array.from({ length: 21 }, (_, index) => dateKey(state.settings.lead + index)).filter(day => {
    const reserved = state.orders
      .filter(order => order.day === day && order.status !== 'Geannuleerd')
      .reduce((total, order) => total + units(order.rows), 0);
    return !state.settings.closed.includes(day) && reserved + quantity <= state.settings.limit;
  });
}

function cartRows(state) {
  return state.cart.flatMap(line => {
    const recipe = line.id === customCake.id && line.recipe ? cakeRecipe(line.recipe) : null;
    const product = recipe
      ? { ...customCake, name: cakeOptions.style[recipe.style] + ' op maat', active: true }
      : state.products.find(entry => entry.id === line.id);
    return product?.active ? [{
      ...line, ...(recipe ? { recipe } : {}), name: product.name, price: product.price + orderSize(line).extra
    }] : [];
  });
}

function dialogTitle(title) {
  return '<div class="dialog-head"><h3>' + escapeHtml(title) + '</h3><button class="close" type="button" aria-label="Sluiten">×</button></div>';
}
function show(dialog, html) {
  dialog.innerHTML = html;
  dialog.querySelector('.close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}

function productPhoto(product) {
  return 'product-' + product.id + '.' + (product.imageExtension || 'webp');
}

function renderProducts() {
  const state = read();
  let products = state.products.slice();
  if ($('filter').value === 'available') products = products.filter(product => product.active);
  if ($('filter').value === 'price') products.sort((a, b) => a.price - b.price);
  $('products').innerHTML = products.map(product => `
    <article class="card">
      <button class="tile product-photo" data-product="${product.id}" style="--tile:${product.color}" aria-label="Bekijk ${escapeHtml(product.name)}"><img src="${productPhoto(product)}" width="620" height="620" loading="lazy" decoding="async" alt=""></button>
      <h3>${escapeHtml(product.name)}</h3>
      <p class="note">${product.active ? 'Vanaf ' + money(product.price) : 'Tijdelijk niet beschikbaar'}</p>
      <a class="text-button" href="product-${product.id}.html">Over ${escapeHtml(product.name)} ↗</a>
    </article>`).join('') || '<p>Er zijn momenteel geen beschikbare producten.</p>';
  renderCount(state);
}

function renderCount(state = read()) {
  $('count').textContent = units(cartRows(state));
}

function showProduct(id) {
  const product = read().products.find(entry => entry.id === id);
  const style = productCakeStyles[id];
  show($('product'), dialogTitle(product.name) + `
    <img class="detail-art" src="${productPhoto(product)}" width="620" height="620" alt="Conceptbeeld van ${escapeHtml(product.name)}"><p class="note">Voorbeeldproduct. Ingrediënten, allergenen, bewaring, houdbaarheid en porties wachten op goedkeuring.</p>
    ${style ? `<p><a href="cake.html?soort=${style}">Pas deze cake aan in 3D ↗</a></p>` : ''}
    <form id="add"><div class="fields">
    <label>Formaat<select name="size">${sizes.map((size, index) => `<option value="${index}">${size.name} · ${money(product.price + size.extra)}</option>`).join('')}</select></label>
    <label>Aantal<input name="quantity" type="number" min="1" max="20" value="1" required></label>
    </div><button class="button" ${product.active ? '' : 'disabled'}>${product.active ? 'In mijn mandje' : 'Tijdelijk niet beschikbaar'}</button><p role="status"></p></form>`);
  $('add').onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const state = read();
    if (!state.products.find(entry => entry.id === id)?.active) return showProduct(id);
    const size = Number(data.get('size'));
    const quantity = Number(data.get('quantity'));
    if (!addCartLine(state, { id, size, quantity })) {
      event.currentTarget.querySelector('[role=status]').textContent = 'Kies maximaal 20 stuks per formaat.';
      return;
    }
    write(state);
    $('product').close();
    renderStore();
    $('feedback').textContent = product.name + ' toegevoegd aan je mandje.';
    setTimeout(() => { $('feedback').textContent = ''; }, 2500);
  };
}

const discountRates = [5, 10, 15];
const discountCode = value => String(value ?? '').trim().toUpperCase();
const discountCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' });

function discountDates() {
  const today = discountCalendar.format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  const nextMonthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lastDay = new Date(Date.UTC(year, month, Math.min(day, nextMonthEnd) - 1));
  return { today, max: lastDay.toISOString().slice(0, 10) };
}

function discountState(discount) {
  if (discount.orderId) return 'Gebruikt';
  if (discount.revoked) return 'Ingetrokken';
  if (discount.lastDay < discountDates().today) return 'Verlopen';
  return 'Actief';
}

function quoteDiscount(state, code, subtotal) {
  if (!code) return { amount: 0 };
  const entry = state.discounts.find(record => record.code === code);
  const status = entry ? discountState(entry) : '';
  if (status === 'Actief') {
    return { entry, amount: Math.round(subtotal * entry.percent / 100) };
  }
  const message = {
    'Gebruikt': 'Deze kortingscode is al gebruikt.',
    'Verlopen': 'Deze kortingscode is verlopen.',
    'Ingetrokken': 'Deze kortingscode is ingetrokken.'
  }[status] || 'Deze kortingscode is onbekend.';
  return { amount: 0, message };
}

function withOrderLock(action) {
  return navigator.locks ? navigator.locks.request(key, action) : action();
}

function showCart(previous = {}, coupon = {}, checkoutMessage = '') {
  const state = read();
  const rows = cartRows(state);
  const days = availability(state, units(rows));
  const subtotal = rows.reduce((sum, row) => sum + row.quantity * row.price, 0);
  let applied = coupon.applied ?? '';
  let quote = quoteDiscount(state, applied, subtotal);
  const notice = coupon.message || quote.message || '';
  if (quote.message) applied = '';
  show($('cart'), dialogTitle('Je mandje') + (rows.length ? `
    <div id="items">${rows.map((row, index) => `<div class="item"><div><strong>${escapeHtml(row.name)}</strong><br><span class="note">${format(row)} · ${money(row.price)}</span>
    ${row.recipe ? `<p class="note recipe-note">${escapeHtml(cakeDescription(row.recipe))}</p>` : ''}</div>
    <label>Aantal<input type="number" data-row="${index}" min="1" max="20" value="${row.quantity}" aria-label="Aantal ${escapeHtml(row.name)} ${format(row)}"></label>
    <button class="text-button" data-remove="${index}">Verwijder</button></div>`).join('')}</div>
    <form class="discount-box" id="discount-check">
      <label for="checkout-code">Ik heb een kortingscode</label>
      <div class="discount-entry"><input id="checkout-code" maxlength="24" autocomplete="off" spellcheck="false" value="${escapeHtml(coupon.typed ?? applied)}"><button class="button">Toepassen</button></div>
      <p class="note" id="discount-feedback" role="status">${escapeHtml(notice)}</p>
    </form>
    <dl id="cart-costs" class="cart-costs" aria-label="Bestelbedrag"></dl>
    ${days.length ? `<form id="checkout"><div class="fields">
    <label>Afhaaldatum<select name="day">${days.map(day => `<option value="${day}">${dateLabel(day)}</option>`).join('')}</select></label>
    <label>Tijdvak<select name="time">${times.map(time => `<option>${time}</option>`).join('')}</select></label></div>
    <label>Fictieve naam<input name="name" required maxlength="80"></label><label>Fictief e-mailadres<input name="email" type="email" required maxlength="120"></label>
    <label>Opmerking <textarea name="note" rows="2" maxlength="300"></textarea></label>
    <button class="button">Simuleer betaling en plaats testorder</button><p role="status">${escapeHtml(checkoutMessage)}</p></form>`
    : '<p>Er is geen afhaalmoment voor dit mandje. Probeer minder stuks of controleer de planning.</p>'}`
    : '<p>Je mandje is leeg.</p>'));
  if (!rows.length) return;
  const checkout = $('checkout');
  updateCosts();
  $('discount-check').onsubmit = event => {
    event.preventDefault();
    const code = discountCode($('checkout-code').value);
    $('checkout-code').value = code;
    quote = quoteDiscount(read(), code, subtotal);
    applied = quote.entry ? code : '';
    $('discount-feedback').textContent = quote.message || (quote.entry ? code + ' toegepast.' : 'Vul een kortingscode in.');
    if (checkout) checkout.querySelector('[role=status]').textContent = '';
    updateCosts();
  };

  function updateCosts() {
    $('cart-costs').innerHTML = `<dt>Subtotaal</dt><dd>${money(subtotal)}</dd>
      ${quote.entry ? `<dt>Korting (${quote.entry.percent}%)</dt><dd>− ${money(quote.amount)}</dd>` : ''}
      <dt class="cart-total">Te betalen</dt><dd class="cart-total">${money(subtotal - quote.amount)}</dd>`;
  }

  if (checkout) {
    for (const [field, value] of Object.entries(previous)) {
      const control = checkout.elements.namedItem(field);
      if (control && (control.tagName !== 'SELECT' || Array.from(control.options).some(option => option.value === value))) control.value = value;
    }
    checkout.onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form));
      const button = form.querySelector('button');
      const typed = $('checkout-code').value;
      const pendingCode = discountCode(typed);
      const feedback = form.querySelector('[role=status]');
      if (pendingCode && pendingCode !== applied) {
        feedback.textContent = 'Pas de ingevulde kortingscode toe of maak het veld leeg.';
        $('checkout-code').focus();
        return;
      }
      button.disabled = true;
      const place = () => {
        const latest = read();
        const current = cartRows(latest);
        if (JSON.stringify(current) !== JSON.stringify(rows) || !availability(latest, units(current)).includes(data.day)) {
          showCart(data, { applied, typed }, 'Het mandje of de planning is gewijzigd. Controleer je bestelling.');
          return;
        }
        const currentQuote = quoteDiscount(latest, pendingCode, subtotal);
        if (currentQuote.message) {
          showCart(data, { typed, message: currentQuote.message }, 'Controleer het bijgewerkte totaal voordat je afrekent.');
          return;
        }
        if (currentQuote.amount !== quote.amount) {
          showCart(data, { applied: pendingCode, typed }, 'Het totaal is gewijzigd. Controleer het voordat je afrekent.');
          return;
        }
        const order = {
          ...data, rows: current, price: subtotal - currentQuote.amount,
          id: 'SS-' + (1001 + latest.orders.length), status: statuses[0]
        };
        if (currentQuote.entry) {
          order.discount = { code: pendingCode, amount: currentQuote.amount };
          currentQuote.entry.orderId = order.id;
        }
        latest.orders.push(order);
        latest.cart = [];
        write(latest);
        const kitchenRows = current.map((row, index) => ({ row, index })).filter(item => item.row.recipe);
        const kitchenNote = kitchenRows.length ? `
          <section class="kitchen-ticket" aria-label="Bakbriefje voor de keuken">
            <h4>Bakbriefje voor de keuken</h4>
            <ul>${kitchenRows.map(({ row, index }) => `<li><strong>${row.quantity} × ${escapeHtml(row.name)} · ${format(row)}</strong>
              <br>${escapeHtml(cakeDescription(row.recipe))}
              <br><a href="keukenfilm.html?order=${encodeURIComponent(order.id)}&amp;cake=${index}">Bekijk hoe deze cake wordt gemaakt ↗</a></li>`).join('')}</ul>
          </section>
          <p>De samenstelling staat op de baklijst voor de gekozen datum. Dit is een testbestelling.</p>`
          : '<p>De order staat in je lokale dashboard. De betaling is gesimuleerd.</p>';
        show($('cart'), dialogTitle('Testorder geplaatst') + `<p><strong>${order.id} · ${money(order.price)}</strong></p><p>Afhalen op ${dateLabel(order.day)} · ${order.time}.</p>
          ${kitchenNote}
          <a class="button" href="dashboard.html?day=${order.day}">Bekijk in het dashboard ↗</a>`);
        renderCount();
      };
      try {
        await withOrderLock(place);
      } catch {
        feedback.textContent = 'Opslaan lukt niet. Open de demo via de lokale server en probeer opnieuw.';
        button.disabled = false;
      }
    };
  }
  $('checkout-code').addEventListener('input', () => {
    if (!applied || discountCode($('checkout-code').value) === applied) return;
    applied = '';
    quote = { amount: 0 };
    $('discount-feedback').textContent = 'Pas de nieuwe code toe om de korting te berekenen.';
    updateCosts();
  });
  $('items').addEventListener('change', event => {
    const index = event.target.dataset.row;
    if (index === undefined) return;
    if (!event.target.checkValidity()) return event.target.reportValidity();
    updateRow(index, Number(event.target.value));
  });
  $('items').addEventListener('click', event => {
    const index = event.target.dataset.remove;
    if (index !== undefined) updateRow(index, 0);
  });
  function updateRow(index, quantity) {
    const values = checkout ? Object.fromEntries(new FormData(checkout)) : {};
    const latest = read();
    const row = rows[index];
    const line = latest.cart.find(entry => cartKey(entry) === cartKey(row));
    if (line && quantity) line.quantity = quantity;
    if (line && !quantity) latest.cart = latest.cart.filter(entry => entry !== line);
    write(latest);
    renderCount();
    showCart(values, { applied, typed: $('checkout-code').value });
  }
}

function initGift() {
  const stage = $('gift-stage');
  const button = $('open-box');
  const picture = $('gift-interior');
  const caption = stage.querySelector('figcaption');
  stage.classList.add('interactive');
  button.hidden = false;
  picture.setAttribute('aria-hidden', 'true');
  button.addEventListener('click', () => {
    const open = stage.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
    picture.setAttribute('aria-hidden', String(!open));
    button.innerHTML = open ? 'Sluit het doosje' : 'Open het doosje <span aria-hidden="true">↗</span>';
    caption.textContent = open ? 'Geopend doosje · verpakkingsconcept' : 'Verpakkingsconcept';
  });
}

function renderDiscounts() {
  const records = read().discounts;
  $('discount-list').innerHTML = records.map(entry => {
    const status = discountState(entry);
    return `<li><div><strong>${escapeHtml(entry.code)} · ${entry.percent}%</strong>
      <p class="note">${entry.recipient ? escapeHtml(entry.recipient) + ' · ' : ''}Geldig t/m ${dateLabel(entry.lastDay)} · ${status}${entry.orderId ? ' · ' + escapeHtml(entry.orderId) : ''}</p>
      </div>${status === 'Actief' ? `<div class="code-actions">
        <button type="button" class="text-button" data-copy="${escapeHtml(entry.code)}">Kopieer code</button>
        <button type="button" class="text-button" data-revoke="${escapeHtml(entry.code)}">Intrekken</button>
      </div>` : ''}</li>`;
  }).join('') || '<li>Je hebt nog geen kortingscodes aangemaakt.</li>';
}

function initDiscounts() {
  const form = $('discount-admin');
  const message = $('discount-admin-status');
  const lastDay = form.elements.lastDay;

  function setDateLimits(reset = false) {
    const dates = discountDates();
    lastDay.min = dates.today;
    lastDay.max = dates.max;
    if (reset) lastDay.value = dates.max;
    return dates;
  }

  setDateLimits(true);
  form.onsubmit = async event => {
    event.preventDefault();
    const { recipient, code, percent, lastDay: endDate } = Object.fromEntries(new FormData(form));
    const dates = setDateLimits();
    const requested = discountCode(code);
    if (requested && !/^[A-Z0-9][A-Z0-9-]{2,23}$/.test(requested)) {
      message.textContent = 'Gebruik 3 tot 24 letters, cijfers of streepjes. Begin met een letter of cijfer.';
      return;
    }
    if (!discountRates.includes(Number(percent)) || endDate < dates.today || endDate > dates.max) {
      message.textContent = 'Kies 5%, 10% of 15% en een einddatum binnen één maand.';
      return;
    }
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      await withOrderLock(() => {
        const state = read();
        let unique = requested;
        if (!unique) {
          do {
            const random = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
            unique = 'THUIS-' + random.toUpperCase();
          } while (state.discounts.some(entry => entry.code === unique));
        }
        if (state.discounts.some(entry => entry.code === unique)) {
          message.textContent = 'Deze code bestaat al. Kies een andere code.';
          return;
        }
        state.discounts.unshift({ code: unique, recipient: recipient.trim(), percent: Number(percent), lastDay: endDate });
        write(state);
        form.reset();
        setDateLimits(true);
        renderDiscounts();
        message.textContent = unique + ' is klaar om te delen.';
      });
    } catch {
      message.textContent = 'De code kon niet worden opgeslagen. Probeer het opnieuw.';
    } finally {
      submit.disabled = false;
    }
  };

  $('discount-list').onclick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.copy) {
      const code = button.dataset.copy;
      try {
        await navigator.clipboard.writeText(code);
        message.textContent = code + ' gekopieerd.';
      } catch {
        message.textContent = 'Selecteer en kopieer de code handmatig: ' + code;
      }
      return;
    }
    if (!window.confirm('Wil je ' + button.dataset.revoke + ' intrekken?')) return;
    try {
      await withOrderLock(() => {
        const state = read();
        const entry = state.discounts.find(record => record.code === button.dataset.revoke);
        if (!entry || discountState(entry) !== 'Actief') {
          renderDiscounts();
          message.textContent = 'Deze code is niet meer actief.';
          return;
        }
        entry.revoked = true;
        write(state);
        renderDiscounts();
        message.textContent = entry.code + ' is ingetrokken.';
      });
    } catch {
      message.textContent = 'De code kon niet worden ingetrokken. Probeer het opnieuw.';
    }
  };

  renderDiscounts();
  addEventListener('focus', () => {
    setDateLimits();
    renderDiscounts();
  });
}

function handlePublicForms() {
  $('inquiry').onsubmit = event => {
    event.preventDefault();
    const state = read();
    state.inquiries.push(Object.fromEntries(new FormData(event.target)));
    write(state);
    event.target.reset();
    event.target.querySelector('[role=status]').textContent = 'Testaanvraag bewaard in het lokale dashboard.';
  };

}

function renderBaking() {
  const state = read();
  const day = $('bake-day').value;
  const orders = state.orders.filter(order => order.day === day).sort((a, b) => a.time.localeCompare(b.time));
  const totals = new Map();
  for (const order of orders.filter(order => [statuses[0], statuses[1]].includes(order.status))) {
    for (const row of order.rows) {
      const label = row.name + ' · ' + format(row) + (row.recipe ? ' · ' + cakeDescription(row.recipe) : '');
      totals.set(label, (totals.get(label) || 0) + row.quantity);
    }
  }
  $('totals').innerHTML = '<p>' + (day ? dateLabel(day) : 'Kies een datum') + '</p>' + (totals.size
    ? '<ul>' + Array.from(totals, ([name, quantity]) => `<li><strong>${quantity} ×</strong> ${escapeHtml(name)}</li>`).join('') + '</ul>'
    : '<p>Geen open bakwerk voor deze dag.</p>');
  $('orders').innerHTML = orders.map(order => `<details><summary>${order.id} · ${order.time} · ${escapeHtml(order.name)}</summary>
    <p>${escapeHtml(order.email)} · ${money(order.price)} · testbetaling</p>
    ${order.discount ? `<p>Kortingscode ${escapeHtml(order.discount.code)} · − ${money(order.discount.amount)}</p>` : ''}
    <ul>${order.rows.map(row => `<li>${row.quantity} × ${escapeHtml(row.name)} · ${format(row)}${row.recipe ? `<br><span class="note">${escapeHtml(cakeDescription(row.recipe))}</span>` : ''}</li>`).join('')}</ul>
    ${order.note ? '<p>' + escapeHtml(order.note) + '</p>' : ''}
    <label>Status<select data-order="${order.id}">${statuses.map(status => `<option ${order.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></label></details>`).join('') || '<p>Geen bestellingen.</p>';
}

function renderOffice() {
  const state = read();
  const settings = $('settings');
  settings.elements.limit.value = state.settings.limit;
  settings.elements.lead.value = state.settings.lead;
  settings.elements.closed.value = state.settings.closed.join(', ');
  settings.elements.paused.checked = state.settings.paused;
  $('catalog').innerHTML = state.products.map(product => `<details><summary>${escapeHtml(product.name)} · ${product.active ? 'Beschikbaar' : 'Uitgeschakeld'}</summary>
    <form data-edit="${product.id}"><label>Naam<input name="name" value="${escapeHtml(product.name)}" required maxlength="80"></label>
    <label>Basisprijs in euro<input name="price" type="number" step=".01" min=".01" max="999" value="${product.price / 100}" required></label>
    <label class="check"><input type="checkbox" name="active" ${product.active ? 'checked' : ''}> Beschikbaar</label><button class="button">Bewaar</button></form></details>`).join('');
  $('requests').innerHTML = state.inquiries.map(item => `<details><summary>${escapeHtml(item.name)}</summary><p>${escapeHtml(item.email)}</p><p>${escapeHtml(item.message)}</p></details>`).join('') || '<p>Geen aanvragen.</p>';
  const customers = new Set(state.orders.map(order => order.email.toLowerCase()));
  $('customers').textContent = `${customers.size} unieke besteladressen · ${state.subscribers.length} testinschrijvingen · Echte inschrijvingen staan in Brevo.`;
}

function initOffice() {
  const wanted = new URLSearchParams(location.search).get('day');
  $('bake-day').value = /^\d{4}-\d{2}-\d{2}$/.test(wanted ?? '') ? wanted : dateKey();
  $('bake-day').onchange = renderBaking;
  $('print').onclick = () => window.print();
  $('orders').onchange = event => {
    const state = read();
    const order = state.orders.find(entry => entry.id === event.target.dataset.order);
    if (!order) return;
    if (order.status === 'Geannuleerd' && event.target.value !== 'Geannuleerd') {
      renderBaking();
      return;
    }
    order.status = event.target.value;
    write(state);
    renderBaking();
    $('orders').querySelector('[data-order="' + order.id + '"]').closest('details').open = true;
  };
  $('settings').onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const closed = data.get('closed').split(',').map(day => day.trim()).filter(Boolean);
    const status = event.target.querySelector('[role=status]');
    if (closed.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)) {
      status.textContent = 'Gebruik geldige datums in de vorm jjjj-mm-dd.';
      return;
    }
    const state = read();
    state.settings = { limit: Number(data.get('limit')), lead: Number(data.get('lead')), closed, paused: data.has('paused') };
    write(state);
    status.textContent = 'Planning bewaard.';
  };
  $('catalog').onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const state = read();
    const product = state.products.find(entry => entry.id === event.target.dataset.edit);
    if (!product || !data.get('name').trim()) return;
    Object.assign(product, { name: data.get('name').trim(), price: Math.round(Number(data.get('price')) * 100), active: data.has('active') });
    write(state);
    renderOffice();
  };
  renderBaking();
  renderOffice();
  initDiscounts();
  addEventListener('storage', event => {
    if (event.key !== key) return;
    renderBaking();
    renderDiscounts();
  });
}

function renderStore() {
  if ($('products')) renderProducts();
  else {
    const state = read();
    const button = $('detail-buy');
    const product = state.products.find(entry => entry.id === button.dataset.product);
    button.disabled = !product?.active;
    button.textContent = product?.active ? 'Kies formaat en aantal' : 'Tijdelijk niet beschikbaar';
    $('detail-price').textContent = product?.active ? 'Demo vanaf ' + money(product.price) : '';
    renderCount(state);
  }
}

if ($('detail-buy')) {
  $('detail-buy').onclick = event => showProduct(event.currentTarget.dataset.product);
  renderStore();
  addEventListener('storage', event => { if (event.key === key) renderStore(); });
}

if ($('products')) {
  $('filter').onchange = renderProducts;
  $('products').onclick = event => {
    const button = event.target.closest('[data-product]');
    if (button) showProduct(button.dataset.product);
  };
  renderProducts();
  handlePublicForms();
  initGift();
  addEventListener('storage', event => {
    if (event.key === key) renderProducts();
  });
}
if ($('bake-day')) initOffice();

function initCakeForm() {
  const form = $('cake-builder');
  const message = $('cake-message');
  const updatePrice = () => {
    const size = customSize(form.elements.size.value);
    const quantity = Number(form.elements.quantity.value);
    $('cake-price').textContent = money((customCake.price + size.extra) * (quantity >= 1 ? quantity : 1));
  };
  form.addEventListener('input', updatePrice);
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const recipe = cakeRecipe(values);
    if (!recipe) {
      message.textContent = 'Kies het beslag en de soort cake.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await withOrderLock(() => {
        const state = read();
        const line = { id: customCake.id, size: values.size, quantity: Number(values.quantity), recipe };
        if (!addCartLine(state, line)) {
          message.textContent = 'Kies maximaal 20 stuks van deze samenstelling.';
          return;
        }
        write(state);
        renderCount(state);
        message.textContent = 'Je samengestelde cake zit in je mandje.';
        showCart();
      });
    } catch {
      message.textContent = 'Opslaan lukt niet. Probeer het opnieuw.';
    } finally {
      button.disabled = false;
    }
  };
  renderCount();
  updatePrice();
  addEventListener('storage', event => {
    if (event.key === key) renderCount();
  });
}

if ($('cake-builder')) initCakeForm();

if ($('bag') && $('cart')) {
  $('bag').onclick = () => showCart();
  renderCount();
  addEventListener('storage', event => { if (event.key === key) renderCount(); });
}

if (!document.body.classList.contains('admin')) {
  document.addEventListener('click', event => {
    const button = event.target.closest('.button');
    if (!button || button.matches(':disabled') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    button.animate([
      { transform: 'scale(.96, .91)' },
      { transform: 'scale(1.025, 1.055)', offset: .62 },
      { transform: 'scale(1)' }
    ], { duration: 300, easing: 'ease-out' });
  });
}
