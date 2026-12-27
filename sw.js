/* Aplikacja otwiera się bez internetu. Najpierw próbuje pobrać nową wersję, a gdy się nie da, bierze zapisaną. */
'use strict';
const PAMIEC = 'zerowka-0.1';
const PLIKI = ['./', 'styl.css', 'polaczenie.js', 'aplikacja.js', 'manifest.webmanifest', 'ikona.svg', 'ikona-192.png', 'ikona-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI.map(p => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('zerowka-') && n !== PAMIEC).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;   // wysyłki na komputer nie dotyka
  e.respondWith((async () => {
    const c = await caches.open(PAMIEC);
    try {
      const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (r.ok) await c.put(e.request, r.clone());
      return r;
    } catch (b) {
      const z = await c.match(e.request, { ignoreSearch: true });
      if (z) return z;
      throw b;
    }
  })());
});
