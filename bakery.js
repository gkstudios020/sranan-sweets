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
  products: shopProducts,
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
const sizes = shopSizes;
const statuses = ['Betaald · nieuw', 'In voorbereiding', 'Klaar voor afhalen', 'Afgerond', 'Geannuleerd'];
const units = rows => rows.reduce((total, row) => total + row.quantity * (row.size === 'slices' ? slicesPerPack : 1), 0);
const format = row => orderSize(row).name;
let planning = null;

function cartRows(state) {
  const products = state.products.map(item => planning?.unavailable.includes(item.id) ? { ...item, active: false } : item);
  return state.cart.flatMap(line => {
    const product = lineProduct(line, products);
    return product ? [{ ...product, quantity: orderQuantity(line.quantity) }] : [];
  });
}

async function shopApi(path, body) {
  const response = await fetch('api/' + path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.message || 'Online bestellen is momenteel gesloten.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function rushLink(email, day, rows) {
  const summary = rows.map(row => row.quantity + ' × ' + row.name + ' · ' + format(row)).join('\n');
  const message = 'Hallo Sranan Sweets,\n\nIs mijn bestelling mogelijk op ' + (day || 'de volgende datum: ') +
    '?\n\n' + summary + '\n\nMijn telefoonnummer: ';
  return 'mailto:' + encodeURIComponent(email).replace(/%40/g, '@') + '?subject=' +
    encodeURIComponent('Spoedaanvraag Sranan Sweets') + '&body=' + encodeURIComponent(message);
}

function contactInfo(info) {
  const contact = $('bakery-contact');
  if (contact && info.email) {
    const link = document.createElement('a');
    link.className = 'button';
    link.href = 'mailto:' + encodeURIComponent(info.email).replace(/%40/g, '@');
    link.textContent = 'Mail de bakkerij';
    contact.replaceChildren(link);
  }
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
  return 'assets/product-' + product.id + '.' + (product.imageExtension || 'webp');
}

const dietLabels = { vegan: 'Vegan', vegetarian: 'Vegetarisch', glutenFree: 'Glutenvrij' };
const catalogNameOrder = new Intl.Collator('nl-NL', { sensitivity: 'base' });
const firstLetter = name => name.trim().charAt(0).toLocaleUpperCase('nl-NL');

function dietaryInfo(id) {
  const product = shopProducts.find(item => item.id === id);
  const info = product?.dietary;
  return info?.verified === true ? info : null;
}

function dietNames(info) {
  return info ? Object.entries(dietLabels).filter(([key]) => info[key] === true).map(([, label]) => label) : [];
}

function renderProductDiet(id) {
  const info = dietaryInfo(id);
  const details = document.querySelector('[data-product-diet]');
  if (!info || !details) return;
  const labels = dietNames(info);
  const facts = [
    labels.length ? ['Dieetinformatie', labels.join(', ')] : null,
    info.ingredients?.length ? ['Ingrediënten', info.ingredients.join(', ')] : null,
    info.allergens?.length ? ['Bevat', info.allergens.join(', ')] : null,
    info.crossContact ? ['Kruisbesmetting', info.crossContact] : null
  ].filter(Boolean);
  if (!facts.length) return;
  details.innerHTML = facts.map(([key, value]) => `<p><strong>${key}</strong> · ${escapeHtml(value)}</p>`).join('');
  details.hidden = false;
}

function initCatalogFilters() {
  const letter = $('initial-filter');
  const sort = $('sort-products');
  const diet = $('diet-filter');
  const available = $('available-filter');
  const fields = [['letter', letter], ['sortering', sort], ['dieet', diet], ['beschikbaar', available]];
  if (letter) {
    const letters = [...new Set(read().products.map(product => firstLetter(product.name)).filter(Boolean))].sort(catalogNameOrder.compare);
    for (const name of letters) letter.add(new Option(name, name));
  }
  function restoreFilters() {
    const params = new URLSearchParams(location.search);
    for (const [key, field] of fields) {
      if (!field) continue;
      if (field.type === 'checkbox') field.checked = params.get(key) === '1';
      else field.value = [...field.options].some(option => option.value === params.get(key)) ? params.get(key) : '';
    }
    renderProducts();
  }
  for (const [, control] of fields) {
    control?.addEventListener('change', () => {
      const url = new URL(location.href);
      for (const [key, field] of fields) {
        if (!field) continue;
        const value = field.type === 'checkbox' ? (field.checked ? '1' : '') : field.value;
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null, '', url);
      renderProducts();
    });
  }
  restoreFilters();
  addEventListener('popstate', restoreFilters);
}

function renderProducts() {
  const state = read();
  const grid = $('products');
  const sliced = grid.hasAttribute('data-slices');
  const unitPrice = product => sliced ? packPrice(product.price) : product.price;
  const letter = $('initial-filter')?.value;
  const diet = $('diet-filter')?.value;
  const sort = $('sort-products')?.value;
  let products = state.products.map(product => planning?.unavailable.includes(product.id)
    ? { ...product, active: false } : product);
  if ($('available-filter')?.checked) products = products.filter(product => product.active);
  if (letter) products = products.filter(product => firstLetter(product.name) === letter);
  if (diet) products = products.filter(product => dietaryInfo(product.id)?.[diet] === true);
  if (sort === 'price') products.sort((a, b) => unitPrice(a) - unitPrice(b));
  if (sort === 'az') products.sort((a, b) => catalogNameOrder.compare(a.name, b.name));
  if (sort === 'za') products.sort((a, b) => catalogNameOrder.compare(b.name, a.name));
  if ($('catalog-count')) $('catalog-count').textContent = products.length + (products.length === 1 ? ' product' : ' producten');
  grid.innerHTML = products.map(product => {
    const labels = dietNames(dietaryInfo(product.id));
    return `
    <article class="card">
      <button class="tile product-photo" data-product="${product.id}" style="--tile:${product.color}" aria-label="Bekijk ${escapeHtml(product.name)}"><img src="${productPhoto(product)}" width="620" height="620" loading="lazy" decoding="async" alt=""></button>
      <h3>${escapeHtml(product.name)}</h3>
      <p class="note">${product.active ? (sliced ? 'Per 3 plakken · ' : 'Vanaf ') + money(unitPrice(product)) : 'Tijdelijk niet beschikbaar'}</p>
      ${labels.length ? `<p class="diet-note">${escapeHtml(labels.join(' · '))}</p>` : ''}
      <a class="diet-note" href="product-${product.id}.html#allergenen" aria-label="Ingrediënten en allergenen van ${escapeHtml(product.name)}">Ingrediënten en allergenen</a>
      ${sliced
        ? `<button class="button" type="button" data-product="${product.id}" ${product.active ? '' : 'disabled'}>Kies je plakken</button>`
        : `<a class="text-button" href="product-${product.id}.html">Over ${escapeHtml(product.name)} ↗</a>`}
    </article>`;
  }).join('') || `<p class="no-products">${diet
    ? 'Voor deze keuze zijn geen producten met bevestigde dieetinformatie gevonden. <a href="index.html#contact">Vraag het de bakkerij</a>.'
    : 'Geen producten met deze filters.'}</p>`;
  renderCount(state);
}

function renderCount(state = read()) {
  $('count').textContent = units(cartRows(state));
}

function showProduct(id) {
  const product = read().products.find(entry => entry.id === id);
  const style = productCakeStyles[id];
  const sliced = $('products')?.hasAttribute('data-slices');
  const available = product.active && !planning?.unavailable.includes(id);
  show($('product'), dialogTitle(product.name) + `
    <img class="detail-art" src="${productPhoto(product)}" width="620" height="620" alt="${escapeHtml(product.name)}"><p class="note">Serveersuggestie. <a href="product-${id}.html#allergenen">Ingrediënten en allergenen</a> · <a href="afhalen.html">Afhaalinformatie</a></p>
    ${style ? `<p><a href="cake.html?soort=${style}${sliced ? '&amp;formaat=plakken' : ''}">Pas deze cake aan in 3D ↗</a></p>` : ''}
    <form id="add"><div class="fields">
    <label>Formaat<select name="size">${sliced ? '' : sizes.map((size, index) => `<option value="${index}">${size.name} · ${money(product.price + size.extra)}</option>`).join('')}
    <option value="slices">Per 3 plakken · ${money(packPrice(product.price))}</option></select></label>
    <label><span id="product-quantity-label">Aantal</span><input name="quantity" type="number" min="1" max="20" step="1" value="1" required></label>
    </div><button class="button" ${available ? '' : 'disabled'}>${available ? 'In mijn mandje' : 'Tijdelijk niet beschikbaar'}</button><p role="status"></p></form>`);
  const add = $('add');
  function labelQuantity() {
    $('product-quantity-label').textContent = add.elements.size.value === 'slices' ? 'Aantal doosjes (3 plakken)' : 'Aantal cakes';
  }
  add.elements.size.onchange = labelQuantity;
  add.elements.quantity.oninput = () => {
    if (add.elements.quantity.value !== '') add.elements.quantity.value = orderQuantity(add.elements.quantity.value);
  };
  labelQuantity();
  add.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const state = read();
    if (!state.products.find(entry => entry.id === id)?.active || planning?.unavailable.includes(id)) return showProduct(id);
    const size = data.get('size') === 'slices' ? 'slices' : Number(data.get('size'));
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

function withOrderLock(action) {
  return navigator.locks ? navigator.locks.request(key, action) : action();
}

function showCart(previous = {}, coupon = {}, checkoutMessage = '') {
  const state = read();
  const rows = cartRows(state);
  const localTotal = rows.reduce((sum, row) => sum + row.quantity * row.price, 0);
  const lines = rows.map(({ id, size, quantity, recipe }) => ({ id, size, quantity, ...(recipe && { recipe }) }));
  const orderId = globalThis.crypto?.randomUUID?.();
  let activeCode = coupon.applied || '';
  let quote = null;
  let busy = false;

  show($('cart'), dialogTitle('Je mandje') + (rows.length ? `
    <div id="items">${rows.map((row, index) => `<div class="item"><div><strong>${escapeHtml(row.name)}</strong><br>
    <span class="note">${row.size === 'slices' ? row.quantity * slicesPerPack + ' plakken · ' : ''}${format(row)} · ${money(row.price)}</span>
    ${row.recipe ? `<p class="note recipe-note">${escapeHtml(cakeDescription(row.recipe))}</p>` : ''}</div>
    <label>${row.size === 'slices' ? 'Doosjes' : 'Aantal'}<input type="number" data-row="${index}" min="1" max="20" step="1" value="${row.quantity}" aria-label="Aantal ${escapeHtml(row.name)} ${format(row)}"></label>
    <button class="text-button" data-remove="${index}">Verwijder</button></div>`).join('')}</div>
    <form class="discount-box" id="discount-check" hidden>
      <label for="checkout-code">Ik heb een kortingscode</label>
      <div class="discount-entry"><input id="checkout-code" maxlength="24" autocomplete="off" spellcheck="false" value="${escapeHtml(coupon.typed ?? activeCode)}"><button class="button">Toepassen</button></div>
      <p class="note" id="discount-feedback" role="status"></p>
    </form>
    <dl id="cart-costs" class="cart-costs" aria-label="Bestelbedrag"></dl>
    <p class="note">Alleen afhalen op afspraak. <a href="afhalen.html">Bekijk de afhaalinformatie</a>.</p>
    <div id="availability-message" role="status">Afhaalmomenten laden…</div>
    <form id="checkout" hidden><div class="fields">
    <label>Gewenste afhaaldatum<input type="date" name="wanted" required></label>
    <label>Tijdvak<select name="time" required></select></label></div>
    <p id="date-feedback" class="note" role="status"></p>
    <div class="fields"><label>Naam<input name="name" autocomplete="name" required maxlength="80"></label>
    <label>Telefoonnummer<input name="phone" type="tel" autocomplete="tel" minlength="7" required maxlength="32"></label></div>
    <label>E-mailadres<input name="email" type="email" autocomplete="email" required maxlength="120"></label>
    <label>Opmerking <textarea name="note" rows="2" maxlength="300"></textarea></label>
    <label class="check"><input type="checkbox" name="invoice"> Ik wil een factuur aanvragen</label>
    <p class="note">We gebruiken je gegevens om je bestelling te bevestigen en zo nodig contact op te nemen.</p>
    <button class="button" disabled>Bestelling plaatsen</button><p class="checkout-feedback" role="status">${escapeHtml(checkoutMessage)}</p></form>
    <p id="rush-note" class="note" hidden></p>` : '<p>Je mandje is leeg.</p>'));
  if (!rows.length) return;
  const dialog = $('cart');
  const checkout = $('checkout');
  const feedback = checkout.querySelector('.checkout-feedback');
  const submit = checkout.querySelector('button');
  const wanted = checkout.elements.wanted;
  const discountForm = $('discount-check');
  const codeField = $('checkout-code');
  const isCurrent = () => checkout.isConnected && dialog.open;
  let days = [];

  function updateCosts() {
    const subtotal = quote?.subtotal ?? localTotal;
    const total = quote?.total ?? localTotal;
    const deposit = quote?.deposit ?? 0;
    $('cart-costs').innerHTML = `<dt>Subtotaal</dt><dd>${money(subtotal)}</dd>
      ${quote?.discount ? `<dt>Korting</dt><dd>− ${money(quote.discount)}</dd>` : ''}
      <dt class="cart-total">Totaal</dt><dd class="cart-total">${money(total)}</dd>
      ${deposit ? `<dt>Aanbetaling</dt><dd>${money(deposit)}</dd><dt>Resterend bij afhalen</dt><dd>${money(total - deposit)}</dd>` : ''}`;
    submit.textContent = deposit ? 'Naar aanbetaling' : 'Bestelling plaatsen';
    submit.disabled = busy || !quote || !days.includes(wanted.value);
  }
  function showRush() {
    const note = $('rush-note');
    note.hidden = !planning?.email;
    if (note.hidden) return;
    const link = document.createElement('a');
    link.href = rushLink(planning.email, wanted.value, rows);
    link.textContent = 'Mail voor spoed';
    note.replaceChildren(link, ' · ' + planning.rushPercent + '% toeslag als de bakkerij je aanvraag aanneemt.');
  }
  function updateDate() {
    const message = $('date-feedback');
    message.replaceChildren();
    if (wanted.value && !days.includes(wanted.value)) {
      const next = days.find(day => day > wanted.value);
      message.append('Op ' + dateLabel(wanted.value) + ' kan deze bestelling niet worden afgehaald.');
      if (next) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'text-button';
        button.textContent = 'Kies ' + dateLabel(next);
        button.onclick = () => { wanted.value = next; updateDate(); };
        message.append(' ', button);
      }
    }
    showRush();
    updateCosts();
  }
  async function refreshQuote(code) {
    const next = await shopApi('offerte', { lines, code });
    if (!isCurrent()) return;
    quote = next;
    activeCode = code;
    updateCosts();
  }
  updateCosts();
  void (async () => {
    try {
      const info = await shopApi('planning');
      if (!isCurrent()) return;
      planning = info;
      contactInfo(info);
      days = info.days;
      showRush();
      const message = $('availability-message');
      if (!info.open || !days.length) {
        message.textContent = info.open ? 'De afhaalagenda is vol.' : 'Online bestellen is momenteel gesloten.';
        return;
      }
      message.textContent = info.testMode ? 'Familietest · gebruik je uitgenodigde e-mailadres. Er wordt niets afgeschreven.' : '';
      wanted.value = previous.wanted || days[0];
      checkout.elements.time.replaceChildren(...info.times.map(time => new Option(time, time)));
      for (const field of ['name', 'email', 'phone', 'time', 'note']) {
        if (previous[field]) checkout.elements[field].value = previous[field];
      }
      checkout.elements.invoice.checked = previous.invoice === 'on';
      checkout.hidden = false;
      discountForm.hidden = !info.discounts;
      try { await refreshQuote(activeCode); }
      catch (error) {
        if (!isCurrent()) return;
        if (!activeCode) throw error;
        $('discount-feedback').textContent = error.message;
        await refreshQuote('');
      }
      if (isCurrent()) updateDate();
    } catch (error) {
      if (isCurrent()) $('availability-message').textContent = error.message;
    }
  })();
  wanted.addEventListener('change', updateDate);
  discountForm.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const code = discountCode(codeField.value);
    const notice = $('discount-feedback');
    busy = true;
    updateCosts();
    try {
      await refreshQuote(code);
      if (isCurrent()) notice.textContent = code ? code + ' toegepast.' : 'Korting verwijderd.';
    } catch (error) {
      if (isCurrent()) notice.textContent = error.message;
    } finally { busy = false; if (isCurrent()) updateCosts(); }
  };
  checkout.onsubmit = async event => {
    event.preventDefault();
    if (busy || !quote || !days.includes(wanted.value) || !orderId) return;
    if (discountCode(codeField.value) !== activeCode && !discountForm.hidden) {
      feedback.textContent = 'Pas de ingevulde kortingscode toe of maak het veld leeg.';
      codeField.focus();
      return;
    }
    const data = Object.fromEntries(new FormData(checkout));
    busy = true;
    updateCosts();
    try {
      const order = await shopApi('bestellingen', { ...data, id: orderId, lines, code: activeCode,
        day: data.wanted, total: quote.total, deposit: quote.deposit });
      if (order.checkout || order.status === 'confirmed') {
        try {
          const latest = read();
          const submitted = new Map(rows.map(row => [cartKey(row), row.quantity]));
          latest.cart = latest.cart.flatMap(line => {
            if (!submitted.has(cartKey(line))) return [line];
            const quantity = line.quantity - submitted.get(cartKey(line));
            return quantity > 0 ? [{ ...line, quantity }] : [];
          });
          if (order.checkout) sessionStorage.setItem('sranan-pending-order', JSON.stringify({ id: orderId, lines }));
          write(latest);
        } catch {
          // De server heeft de bestelling al verwerkt.
        }
        location.assign(order.checkout || 'bestelling.html?order=' + encodeURIComponent(orderId));
      } else {
        feedback.textContent = 'De bestelling kon niet worden afgerond. Controleer het afhaalmoment.';
      }
    } catch (error) {
      if (!isCurrent()) return;
      if (error.status === 409) {
        showCart(data, { applied: activeCode, typed: codeField.value }, error.message);
      } else {
        feedback.textContent = error.message;
      }
    } finally { busy = false; if (isCurrent()) updateCosts(); }
  };
  $('items').addEventListener('input', event => {
    if (event.target.dataset.row !== undefined && Number(event.target.value) > maxQuantity) event.target.value = maxQuantity;
  });
  $('items').addEventListener('change', event => {
    if (event.target.dataset.row !== undefined && !busy) {
      if (event.target.value === '') {
        event.target.value = rows[event.target.dataset.row].quantity;
        return;
      }
      updateRow(Number(event.target.dataset.row), orderQuantity(event.target.value));
    }
  });
  $('items').addEventListener('click', event => {
    if (event.target.dataset.remove !== undefined && !busy) updateRow(Number(event.target.dataset.remove), 0);
  });
  function updateRow(index, quantity) {
    const values = Object.fromEntries(new FormData(checkout));
    const latest = read();
    const line = latest.cart.find(entry => cartKey(entry) === cartKey(rows[index]));
    if (line && quantity) line.quantity = quantity;
    if (line && !quantity) latest.cart = latest.cart.filter(entry => entry !== line);
    write(latest);
    renderCount();
    showCart(values, { applied: activeCode, typed: codeField.value });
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
    caption.textContent = open ? 'Geopend doosje' : 'Cadeaudoosje';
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
    const available = product?.active && !planning?.unavailable.includes(product.id);
    button.disabled = !available;
    button.textContent = available ? 'Kies formaat en aantal' : 'Tijdelijk niet beschikbaar';
    $('detail-price').textContent = available ? 'Vanaf ' + money(product.price) : '';
    renderCount(state);
  }
}

if ($('detail-buy')) {
  $('detail-buy').onclick = event => showProduct(event.currentTarget.dataset.product);
  renderProductDiet($('detail-buy').dataset.product);
  renderStore();
  addEventListener('storage', event => { if (event.key === key) renderStore(); });
}

if ($('products')) {
  initCatalogFilters();
  $('products').onclick = event => {
    const button = event.target.closest('[data-product]');
    if (button) showProduct(button.dataset.product);
  };
  addEventListener('storage', event => {
    if (event.key === key) renderProducts();
  });
}
if ($('gift-stage')) initGift();
if ($('bake-day')) initOffice();

function initCakeForm() {
  const form = $('cake-builder');
  const message = $('cake-message');
  const updatePrice = () => {
    const size = form.elements.size.value;
    const unitPrice = size === 'slices' ? packPrice(customCake.price) : customCake.price + customSize(size).extra;
    $('cake-price').textContent = money(unitPrice * orderQuantity(form.elements.quantity.value));
  };
  form.addEventListener('input', updatePrice);
  form.addEventListener('change', updatePrice);
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const recipe = cakeRecipe(values);
    if (!recipe) {
      message.textContent = 'Kies het beslag en de soort cake.';
      const missing = !values.base ? 'base' : 'style';
      const firstChoice = form.querySelector(`[data-choices="${missing}"] button[data-choice]:not([data-clear])`);
      firstChoice?.focus();
      return;
    }
    if (recipe.base === 'glutenfree') {
      message.textContent = 'Glutenvrij is op aanvraag. Neem vooraf contact op over de bereiding.';
      return;
    }
    const button = $('cake-submit');
    button.disabled = true;
    try {
      await withOrderLock(() => {
        const state = read();
        const line = { id: customCake.id, size: values.size, quantity: Number(values.quantity), recipe };
        if (!lineProduct(line, state.products.map(item => planning?.unavailable.includes(item.id) ? { ...item, active: false } : item))) {
          message.textContent = 'Deze cake is momenteel niet beschikbaar.';
          return;
        }
        if (!addCartLine(state, line)) {
          message.textContent = 'Kies maximaal 20 stuks van deze samenstelling.';
          return;
        }
        write(state);
        renderCount(state);
        message.textContent = 'Je keuze zit in je mandje.';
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
  void shopApi('planning').then(info => {
    planning = info;
    contactInfo(info);
    if ($('products') || $('detail-buy')) renderStore();
    else renderCount();
  }).catch(() => {});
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
