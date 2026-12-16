import { cleanSculpt } from './cake-sculpt.js';

const storageKey = 'sranan-cake-maker-v1';
const maxCreations = 20;
const profileHosts = new Set([
  'instagram.com', 'tiktok.com', 'x.com', 'youtube.com', 'threads.net'
]);

function cleanText(value, length) {
  return typeof value === 'string'
    ? Array.from(value.trim().replace(/[\x00-\x1f\x7f]/g, ' ')).slice(0, length).join('')
    : '';
}

export function profileLink(value) {
  if (typeof value !== 'string' || value.length > 200) return '';
  try {
    const url = new URL(value.trim());
    const host = url.hostname.replace(/^www\./, '');
    const profilePath = /^\/@?[A-Za-z0-9._-]{1,48}\/?$/;
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !profileHosts.has(host) || !profilePath.test(url.pathname)) return '';
    return url.origin + url.pathname;
  } catch {
    return '';
  }
}

export function cleanCreation(value, options) {
  if (!value || typeof value !== 'object') throw new Error('Geen cake gevonden.');
  const pick = (field, fallback) => Object.hasOwn(options[field], value.recipe?.[field]) ? value.recipe[field] : fallback;
  return {
    version: 1,
    title: cleanText(value.title, 44),
    signature: cleanText(value.signature, 26),
    profile: profileLink(value.profile),
    recipe: {
      base: 'classic',
      style: pick('style', 'rainbow'),
      flavour: 'plain',
      filling: pick('filling', 'none'),
      icing: pick('icing', 'none'),
      topping: pick('topping', 'sprinkles'),
      candles: pick('candles', 'none')
    },
    shape: cleanSculpt(value.shape)
  };
}

export function readSharedCake(hash, options) {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('cake');
  if (token === null) return null;
  if (token.length > 2400) throw new Error('Deze cakelink is te lang.');
  const bytes = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  const decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (decoded?.version !== 1) throw new Error('Deze cakelink gebruikt een onbekende versie.');
  return cleanCreation(decoded, options);
}

export function shareUrl(creation) {
  const bytes = new TextEncoder().encode(JSON.stringify(creation));
  const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL('cake-maker.html', location.href);
  url.hash = 'cake=' + payload;
  return url.href;
}

export function listCreations() {
  const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(value)) return [];
  return value.filter(entry => typeof entry?.id === 'string' && entry.creation?.version === 1);
}

export function saveCreation(creation, preview, selectedId) {
  const entries = listCreations();
  const id = selectedId || crypto.randomUUID();
  const existing = entries.find(entry => entry.id === id);
  if (!existing && entries.length >= maxCreations) {
    throw new Error('Je galerij is vol. Verwijder eerst een cake of deel je ontwerp met een link.');
  }
  const saved = { id, creation, preview: preview || existing?.preview || '', at: Date.now() };
  const untouched = entries.filter(entry => entry.id !== id);
  try {
    localStorage.setItem(storageKey, JSON.stringify([saved, ...untouched]));
  } catch {
    // When storage is tight, keep the current design without a new thumbnail.
    localStorage.setItem(storageKey, JSON.stringify([{ ...saved, preview: existing?.preview || '' }, ...untouched]));
  }
  return id;
}

export function removeCreation(id) {
  localStorage.setItem(storageKey, JSON.stringify(listCreations().filter(entry => entry.id !== id)));
}
