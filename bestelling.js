'use strict';

const order = new URLSearchParams(location.search).get('order');
const statusText = document.querySelector('#order-status');
const details = document.querySelector('#order-details');
const payment = document.querySelector('#order-payment');
const money = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long' });
let checks = 0;

function resolveCart(restore) {
  try {
    const pending = JSON.parse(sessionStorage.getItem('sranan-pending-order'));
    if (!pending || pending.id !== order) return;
    if (restore) {
      const key = 'sranan-sweets-demo-v1';
      const saved = JSON.parse(localStorage.getItem(key)) || {};
      saved.cart ??= [];
      for (const line of pending.lines) {
        const existing = saved.cart.find(item => cartKey(item) === cartKey(line));
        if (existing) existing.quantity = orderQuantity(existing.quantity + line.quantity);
        else saved.cart.push(line);
      }
      localStorage.setItem(key, JSON.stringify(saved));
    }
    sessionStorage.removeItem('sranan-pending-order');
  } catch {
    // De bestelstatus blijft zichtbaar als de browser lokale opslag blokkeert.
  }
}

async function checkOrder() {
  try {
    if (!order) throw Error();
    const response = await fetch('api/bestelling?order=' + encodeURIComponent(order), { cache: 'no-store' });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (result.status === 'canceled') {
      resolveCart(true);
      payment.replaceChildren();
      statusText.textContent = 'De aanbetaling is afgebroken of verlopen. Kies een nieuw afhaalmoment in je mandje.';
      return;
    }
    if (result.status !== 'confirmed') {
      statusText.textContent = 'We wachten op de bevestiging van je aanbetaling.';
      if (result.checkout && !payment.firstChild) {
        const link = document.createElement('a');
        link.className = 'button';
        link.href = result.checkout;
        link.textContent = 'Verder met aanbetalen';
        payment.append(link);
      }
      if (++checks < 8) setTimeout(checkOrder, 3000);
      else statusText.textContent += ' Vernieuw deze pagina voor de laatste status.';
      return;
    }
    resolveCart(false);
    payment.replaceChildren();
    statusText.textContent = (result.testMode ? 'Je testbestelling is bevestigd. ' : 'Je bestelling is bevestigd. ') + 'Je ontvangt het overzicht per e-mail.'
      + (result.invoiceRequested ? ' De bakkerij heeft je factuuraanvraag ontvangen.' : '');
    for (const { name, recipe, size } of result.kitchen || []) {
      const row = document.createElement('p');
      const link = document.createElement('a');
      link.textContent = 'Kijk mee in de keuken · ' + name;
      link.href = 'keukenfilm.html?' + new URLSearchParams({ ...recipe, size });
      row.append(link);
      payment.append(row);
    }
    const entries = [
      ['Bestelnummer', result.reference],
      ['Afhalen', date.format(new Date(result.day + 'T12:00:00')) + ' · ' + result.time],
      ['Totaal', money.format(result.total / 100)],
      ...(result.deposit ? [['Aanbetaald', money.format(result.deposit / 100)]] : []),
      ['Te betalen bij afhalen', money.format((result.total - result.deposit) / 100)]
    ];
    details.replaceChildren(...entries.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      return [term, definition];
    }));
    details.hidden = false;
  } catch {
    statusText.textContent = 'Je bestelstatus is tijdelijk niet beschikbaar. Vernieuw deze pagina over een moment.';
  }
}
void checkOrder();
