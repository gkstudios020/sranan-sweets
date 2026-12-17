'use strict';

const { createServer } = require('node:http');
const { DatabaseSync } = require('node:sqlite');
const { createHash, timingSafeEqual } = require('node:crypto');
const { mkdirSync, createReadStream, statSync } = require('node:fs');
const { join, dirname, extname } = require('node:path');
const {
  shopProducts, cakeDescription, lineProduct, maxQuantity, orderSize, slicesPerPack, rushPercent, cartKey
} = require('./cake-options.js');

const env = process.env;
const csv = value => String(value || '').split(',').map(item => item.trim()).filter(Boolean);
const testMode = env.BAKERY_TEST_MODE === '1';
const testEmails = new Set(csv(env.BAKERY_TEST_EMAILS).map(email => email.toLowerCase()));
const mollieKey = env.MOLLIE_API_KEY;
if (testMode && (!testEmails.size || (mollieKey && !mollieKey.startsWith('test_')))) {
  throw Error('Stel in de testomgeving testadressen en eventueel een Mollie-testsleutel in.');
}
if (!testMode && mollieKey?.startsWith('test_')) {
  throw Error('Een Mollie-testsleutel hoort in de testomgeving.');
}
const publicUrl = (env.BAKERY_URL || env.RENDER_EXTERNAL_URL)?.replace(/\/$/, '');
const publicContact = env.BAKERY_CONTACT_EMAIL || (testMode ? '' : env.BAKERY_EMAIL);
const ready = Boolean(publicUrl?.startsWith('https://') && env.BREVO_API_KEY && env.BAKERY_EMAIL && env.BAKERY_SENDER && env.BAKERY_PICKUP);
const depositPercent = Number(env.BAKERY_DEPOSIT_PERCENT || 25);
const depositThreshold = Number(env.BAKERY_DEPOSIT_FROM_CENTS || 10000);
if (!Number.isInteger(depositPercent) || depositPercent < 1 || depositPercent > 100
  || !Number.isSafeInteger(depositThreshold) || depositThreshold < 1) throw Error('Ongeldige aanbetalingsinstellingen');

const database = env.BAKERY_DB || join(__dirname, '.private', testMode ? 'testbestellingen.sqlite' : 'bestellingen.sqlite');
if (database !== ':memory:') mkdirSync(dirname(database), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(database);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, day TEXT NOT NULL, request TEXT NOT NULL,
    details TEXT NOT NULL, total INTEGER NOT NULL, deposit INTEGER NOT NULL, status TEXT NOT NULL,
    code TEXT, payment TEXT UNIQUE, checkout TEXT, sent INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS shop_settings (
    id INTEGER PRIMARY KEY CHECK(id=1), paused INTEGER NOT NULL, unavailable TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS order_planning ON orders(day, status);
  CREATE UNIQUE INDEX IF NOT EXISTS order_discount ON orders(code)
    WHERE status IN ('creating','deposit','confirmed');
`);
const times = ['11:00–12:00', '14:00–15:00'];
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' });
const euros = cents => (cents / 100).toFixed(2);
const money = cents => '€ ' + euros(cents).replace('.', ',');
const closed = new Set(csv(env.BAKERY_CLOSED));
const discounts = JSON.parse(env.BAKERY_DISCOUNTS || '{}');
const rowsById = db.prepare('SELECT * FROM orders WHERE id = ?');
function settings() {
  const saved = db.prepare('SELECT paused, unavailable FROM shop_settings WHERE id=1').get();
  return saved ? { paused: Boolean(saved.paused), unavailable: JSON.parse(saved.unavailable) }
    : { paused: env.BAKERY_PAUSED === '1', unavailable: csv(env.BAKERY_UNAVAILABLE) };
}

class ShopError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function dayAt(day, offset = 0) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function weekOf(day) {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
  return dayAt(day, -((weekday + 6) % 7));
}

function slots() {
  if (settings().paused) return [];
  const today = calendar.format(new Date());
  const first = dayAt(today, 2);
  const last = dayAt(today, 57);
  const reservations = db.prepare(`
    SELECT day FROM orders WHERE day BETWEEN ? AND ?
    AND (status IN ('confirmed','deposit') OR (status = 'creating' AND created >= ?))
  `).all(weekOf(first), dayAt(weekOf(last), 6), Date.now() - 1800000);
  const counts = new Map();
  for (const { day } of reservations) {
    const week = weekOf(day);
    counts.set(week, (counts.get(week) || 0) + 1);
  }
  return Array.from({ length: 56 }, (_, i) => dayAt(first, i))
    .filter(day => !closed.has(day) && (counts.get(weekOf(day)) || 0) < 20);
}

function lastDiscountDay(start) {
  const [year, month, day] = start.split('-').map(Number);
  const endOfNextMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, endOfNextMonth) - 1)).toISOString().slice(0, 10);
}

function totalFor(lines, inputCode, id = '') {
  if (!Array.isArray(lines) || !lines.length || lines.length > 30) throw new ShopError(400, 'Controleer je mandje.');
  const unavailable = new Set(settings().unavailable);
  const products = shopProducts.map(product => ({ ...product, active: !unavailable.has(product.id) }));
  const known = new Set();
  const rows = lines.map(line => {
    if (!line || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > maxQuantity) {
      throw new ShopError(400, 'Kies tussen 1 en 20 per samenstelling.');
    }
    const product = lineProduct(line, products);
    if (!product || product.recipe?.base === 'glutenfree') throw new ShopError(409, 'Een keuze is niet online beschikbaar. Neem bij dieetwensen vooraf contact op.');
    const key = cartKey(product);
    if (known.has(key)) throw new ShopError(400, 'Combineer gelijke artikelen in je mandje.');
    known.add(key);
    return { ...product, quantity: line.quantity };
  });
  const subtotal = rows.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const code = String(inputCode || '').trim().toUpperCase();
  let discount = 0;
  if (code) {
    const offer = Object.hasOwn(discounts, code) ? discounts[code] : null;
    const today = calendar.format(new Date());
    const held = db.prepare("SELECT id FROM orders WHERE code = ? AND status IN ('creating','deposit','confirmed')").get(code);
    const validDates = offer && /^\d{4}-\d{2}-\d{2}$/.test(offer.from) && /^\d{4}-\d{2}-\d{2}$/.test(offer.until);
    if (!validDates || ![5, 10, 15].includes(offer.percent) || offer.from > today || offer.until < today
      || offer.until > lastDiscountDay(offer.from) || (held && held.id !== id)) {
      throw new ShopError(409, 'Deze kortingscode is ongeldig, verlopen of al in gebruik.');
    }
    discount = Math.round(subtotal * offer.percent / 100);
  }
  const total = subtotal - discount;
  const deposit = total >= depositThreshold ? Math.ceil(total * depositPercent / 100) : 0;
  return { rows, subtotal, discount, code, total, deposit };
}

function transaction(action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

async function remote(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('Betaal- of mailprovider antwoordde met ' + response.status);
  return response.json();
}

function mollie(method, path, body, id) {
  return remote('https://api.mollie.com/v2/payments' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + env.MOLLIE_API_KEY,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(id && { 'Idempotency-Key': id })
    },
    ...(body && { body: JSON.stringify(body) })
  });
}

function syncPayment(payment) {
  const id = payment.metadata?.order;
  if (typeof id !== 'string') return;
  const order = rowsById.get(id);
  if (!order?.deposit || (order.payment && order.payment !== payment.id)
    || payment.amount?.currency !== 'EUR' || payment.amount.value !== euros(order.deposit)) return;
  if (payment.status === 'paid' && ['creating', 'deposit'].includes(order.status)) {
    db.prepare("UPDATE orders SET status='confirmed', payment=? WHERE id=?").run(payment.id, id);
  } else if (['failed', 'canceled', 'expired'].includes(payment.status) && ['creating', 'deposit'].includes(order.status)) {
    db.prepare("UPDATE orders SET status='canceled', payment=? WHERE id=?").run(payment.id, id);
  }
}

function cleanOrder(data) {
  const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const name = text(data.name, 80);
  const email = text(data.email, 120);
  const phone = text(data.phone, 32);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !/^[+\d ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
    throw new ShopError(400, 'Vul je naam, e-mailadres en een bereikbaar telefoonnummer in.');
  }
  if (testMode && !testEmails.has(email.toLowerCase())) {
    throw new ShopError(403, 'Gebruik een e-mailadres dat voor de familietest is uitgenodigd.');
  }
  if (!times.includes(data.time)) throw new ShopError(400, 'Kies een afhaaltijdvak.');
  return { name, email, phone, note: text(data.note, 300), time: data.time, invoice: data.invoice === 'on' };
}

async function place(data) {
  if (!ready) throw new ShopError(503, 'Online bestellen is momenteel gesloten.');
  const contact = cleanOrder(data);
  const id = data.id;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new ShopError(400, 'Open je mandje opnieuw.');
  const fingerprint = createHash('sha256').update(JSON.stringify([contact, data.day, data.lines, data.code])).digest('hex');
  const order = transaction(() => {
    db.prepare("UPDATE orders SET status='canceled' WHERE status='creating' AND created < ?").run(Date.now() - 1800000);
    const previous = rowsById.get(id);
    if (previous) {
      if (previous.request !== fingerprint || previous.status === 'canceled') throw new ShopError(409, 'Controleer je mandje en kies opnieuw een afhaalmoment.');
      return previous;
    }
    if (!slots().includes(data.day)) throw new ShopError(409, 'Dit afhaalmoment is bijgewerkt. Kies een beschikbare datum.');
    const quote = totalFor(data.lines, data.code, id);
    if (quote.total !== data.total || quote.deposit !== data.deposit) throw new ShopError(409, 'De prijs is gewijzigd. Controleer het nieuwe totaal.');
    if (quote.deposit && !env.MOLLIE_API_KEY) throw new ShopError(503, 'Aanbetalen is momenteel niet beschikbaar. Mail de bakkerij voor deze bestelling.');
    db.prepare(`
      INSERT INTO orders (id, created, day, request, details, total, deposit, status, code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, Date.now(), data.day, fingerprint, JSON.stringify({ ...contact, rows: quote.rows, discount: quote.discount }),
      quote.total, quote.deposit, quote.deposit ? 'creating' : 'confirmed', quote.code || null);
    return rowsById.get(id);
  });

  if (order.status === 'confirmed') {
    void sendQueued();
    return result(order);
  }
  if (order.checkout) return result(order);
  const payment = await mollie('POST', '', {
    amount: { currency: 'EUR', value: euros(order.deposit) },
    description: 'Sranan Sweets · aanbetaling ' + ref(id),
    redirectUrl: publicUrl + '/bestelling.html?order=' + id,
    webhookUrl: publicUrl + '/api/betaalbericht',
    metadata: { order: id }
  }, id);
  const checkout = payment._links?.checkout?.href;
  if (!checkout || new URL(checkout).protocol !== 'https:') throw Error('Geen bruikbare betaallink ontvangen');
  db.prepare("UPDATE orders SET status='deposit', payment=?, checkout=? WHERE id=? AND status='creating'").run(payment.id, checkout, id);
  syncPayment(payment);
  return result(rowsById.get(id));
}

function ref(id) { return 'SS-' + id.slice(0, 12).replace('-', '').toUpperCase(); }

function result(order) {
  const details = JSON.parse(order.details);
  return { testMode, status: order.status, reference: ref(order.id), day: order.day,
    time: details.time, total: order.total, deposit: order.deposit, invoiceRequested: details.invoice,
    ...(order.status === 'deposit' && { checkout: order.checkout }),
    ...(order.status === 'confirmed' && {
      kitchen: details.rows.filter(row => row.recipe).map(({ name, recipe, size }) => ({ name, recipe, size }))
    }) };
}

async function confirmation(order, audience) {
  const details = JSON.parse(order.details);
  const summary = details.rows.map(row => {
    const count = row.size === 'slices' ? row.quantity * slicesPerPack + ' plakken' : row.quantity + ' × ' + orderSize(row).name;
    return row.name + ' · ' + count + ' · ' + money(row.quantity * row.price)
      + (row.recipe ? '\n' + cakeDescription(row.recipe) : '');
  }).join('\n\n');
  const content = [
    testMode && 'Familietest. Deze bestelling gaat niet in productie.',
    'Bestelling ' + ref(order.id),
    'Afhalen: ' + order.day + ' · ' + details.time,
    env.BAKERY_PICKUP,
    summary,
    details.discount && 'Korting: ' + money(details.discount),
    'Totaal: ' + money(order.total),
    order.deposit && 'Ontvangen aanbetaling: ' + money(order.deposit),
    'Te betalen bij afhalen: ' + money(order.total - order.deposit),
    audience === 'owner' && [details.name, details.email, details.phone].join(' · '),
    details.invoice && 'Factuur aangevraagd. De bakkerij neemt hierover contact op.',
    details.note && 'Opmerking: ' + details.note
  ].filter(Boolean).join('\n\n');
  await remote('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { email: env.BAKERY_SENDER, name: 'Sranan Sweets' },
      replyTo: { email: env.BAKERY_EMAIL },
      to: [{ email: audience === 'owner' ? env.BAKERY_EMAIL : details.email }],
      subject: (testMode ? '[TEST] ' : '') + (audience === 'owner' ? 'Nieuwe bestelling ' : 'Bestelbevestiging ') + ref(order.id),
      textContent: content,
      headers: { idempotencyKey: order.id + '-' + audience }
    })
  });
}

let flushing = false;
async function sendQueued() {
  if (flushing || !ready) return;
  flushing = true;
  try {
    const pending = db.prepare("SELECT * FROM orders WHERE status='confirmed' AND sent<3 ORDER BY created LIMIT 20").all();
    for (const order of pending) {
      for (const [bit, audience] of [[1, 'customer'], [2, 'owner']]) {
        if (order.sent & bit) continue;
        try {
          await confirmation(order, audience);
          db.prepare('UPDATE orders SET sent = sent | ? WHERE id = ?').run(bit, order.id);
        } catch { console.warn('Bestelmail wordt opnieuw geprobeerd voor ' + ref(order.id)); }
      }
    }
  } finally { flushing = false; }
}

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
  '.json': 'application/json', '.xml': 'application/xml', '.wasm': 'application/wasm', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary' };

function serveFile(path, response, head) {
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!/^(?:[\w-]+\.(?:html|css|js|xml)|(?:assets|vendor)\/[\w./-]+)$/.test(file)
    || file.split('/').some(part => part.startsWith('.'))) throw new ShopError(404, 'Pagina niet gevonden.');
  const location = join(__dirname, file);
  const stat = statSync(location, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new ShopError(404, 'Pagina niet gevonden.');
  response.writeHead(200, {
    'Content-Type': mime[extname(file)] || 'application/octet-stream',
    'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff'
  });
  if (head) response.end();
  else createReadStream(location).pipe(response);
}

async function bodyOf(request) {
  let total = 0;
  const chunks = [];
  for await (const chunk of request) {
    total += chunk.length;
    if (total > 24000) throw new ShopError(413, 'De aanvraag is te groot.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function json(response, value, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(value));
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function ownerAuthorized(request) {
  const secret = env.BAKERY_ADMIN_PASSWORD;
  if (!secret) return false;
  const authorization = request.headers.authorization || '';
  if (!authorization.startsWith('Basic ')) return false;
  const received = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
  const hash = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(received), hash('bakkerij:' + secret));
}

async function office(request, response, url) {
  if (!ownerAuthorized(request)) {
    response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Sranan Sweets beheer", charset="UTF-8"', 'Cache-Control': 'no-store' });
    return response.end('Toegang voor de eigenaar.');
  }
  if (request.method === 'POST') {
    if (!ready || request.headers.origin !== new URL(publicUrl).origin) throw new ShopError(403, 'Open het beheer op het adres van de winkel.');
    const form = new URLSearchParams(await bodyOf(request));
    const unavailable = [...new Set(form.getAll('unavailable'))].filter(id => shopProducts.some(item => item.id === id));
    db.prepare(`
      INSERT INTO shop_settings (id, paused, unavailable) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET paused=excluded.paused, unavailable=excluded.unavailable
    `).run(form.has('paused') ? 1 : 0, JSON.stringify(unavailable));
    response.writeHead(303, { Location: 'dashboard.html?bewaard=1', 'Cache-Control': 'no-store' });
    return response.end();
  }
  if (!['GET', 'HEAD'].includes(request.method)) throw new ShopError(405, 'Methode niet toegestaan.');
  const current = settings();
  const upcoming = db.prepare("SELECT * FROM orders WHERE status IN ('confirmed','deposit') AND day >= ? ORDER BY day, created LIMIT 200").all(calendar.format(new Date()));
  const list = upcoming.map(order => {
    const details = JSON.parse(order.details);
    return `<details class="panel"><summary>${escapeHtml(order.day)} · ${ref(order.id)} · ${escapeHtml(details.name)} · ${order.status === 'deposit' ? 'Wacht op aanbetaling' : 'Bevestigd'}</summary>
    <p>${escapeHtml(details.time)} · ${escapeHtml(details.phone)} · ${escapeHtml(details.email)} · ${money(order.total)}</p>
    <ul>${details.rows.map(row => `<li>${row.quantity} × ${escapeHtml(row.name)} · ${escapeHtml(orderSize(row).name)}
      ${row.recipe ? `<br><span class="note">${escapeHtml(cakeDescription(row.recipe))}</span>` : ''}</li>`).join('')}</ul>
    ${details.note ? `<p>${escapeHtml(details.note)}</p>` : ''}
    ${details.invoice ? '<p>Factuur aangevraagd</p>' : ''}
    </details>`;
  }).join('') || '<p>Geen aankomende bestellingen.</p>';
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer'
  });
  if (request.method === 'HEAD') return response.end();
  response.end(`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Beheer · Sranan Sweets</title><link rel="stylesheet" href="style.css?v=bestellen"><body class="admin">
  <main class="wrap"><h1>Bakkerijbeheer</h1>
  ${testMode ? '<p>Familietest · bestellingen in deze omgeving gaan niet in productie.</p>' : ''}
  <section class="panel"><h2>Beschikbaarheid</h2>
  ${url.searchParams.has('bewaard') ? '<p role="status">Beschikbaarheid bijgewerkt.</p>' : ''}
  <form method="post" action="dashboard.html">
  <label class="check"><input type="checkbox" name="paused" ${current.paused ? 'checked' : ''}> Nieuwe bestellingen pauzeren</label>
  <fieldset><legend>Tijdelijk niet beschikbaar</legend>
  ${shopProducts.map(item => `<label class="check"><input name="unavailable" value="${item.id}" type="checkbox" ${current.unavailable.includes(item.id) ? 'checked' : ''}> ${escapeHtml(item.name)}</label>`).join('')}
  </fieldset><button class="button">Opslaan</button></form></section>
  <section><h2>Aankomende bestellingen</h2>${list}</section>
  <p><a href="index.html">Naar de winkel</a></p></main></body></html>`);
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    if (path === '/dashboard.html' && env.BAKERY_ADMIN_PASSWORD) return await office(request, response, url);
    if (request.method === 'GET' && path === '/api/planning') {
      const current = settings();
      return json(response, { testMode, open: ready && !current.paused, days: ready ? slots() : [], times, rushPercent,
        ...(publicContact && { email: publicContact }), unavailable: current.unavailable, discounts: Object.keys(discounts).length > 0 });
    }
    if (request.method === 'POST' && ['/api/offerte', '/api/bestellingen'].includes(path)) {
      let data;
      try { data = JSON.parse(await bodyOf(request)); }
      catch (error) { if (error instanceof ShopError) throw error; throw new ShopError(400, 'Ongeldige aanvraag.'); }
      if (!data || typeof data !== 'object') throw new ShopError(400, 'Ongeldige aanvraag.');
      if (path === '/api/bestellingen') return json(response, await place(data));
      const { subtotal, discount, total, deposit } = totalFor(data.lines, data.code);
      return json(response, { subtotal, discount, total, deposit });
    }
    if (request.method === 'POST' && path === '/api/betaalbericht') {
      const paymentId = new URLSearchParams(await bodyOf(request)).get('id');
      if (!env.MOLLIE_API_KEY || !/^tr_[a-zA-Z0-9]{5,40}$/.test(paymentId ?? '')) throw new ShopError(400, 'Ongeldig betaalbericht.');
      syncPayment(await mollie('GET', '/' + paymentId));
      void sendQueued();
      return json(response, { ok: true });
    }
    if (request.method === 'GET' && path === '/api/bestelling') {
      const order = rowsById.get(url.searchParams.get('order'));
      if (!order) throw new ShopError(404, 'Bestelling niet gevonden.');
      if (order.status === 'deposit' && env.MOLLIE_API_KEY) syncPayment(await mollie('GET', '/' + order.payment));
      void sendQueued();
      return json(response, result(rowsById.get(order.id)));
    }
    if (['GET', 'HEAD'].includes(request.method)) return serveFile(path, response, request.method === 'HEAD');
    throw new ShopError(404, 'Pagina niet gevonden.');
  } catch (error) {
    if (!response.headersSent) json(response, { message: error.status ? error.message : 'Er ging iets mis. Probeer het opnieuw.' }, error.status || 502);
    if (!error.status) console.warn(error.message);
  }
});

server.requestTimeout = 15000;
if (require.main === module) {
  server.listen(Number(env.PORT || 8765), env.BIND || '127.0.0.1');
  setInterval(sendQueued, 60000).unref();
}
module.exports = { server, db, weekOf, slots };
