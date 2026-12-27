/* Aplikacja otwiera się z pamięci telefonu, więc działa bez internetu i od razu. Nowa wersja pobiera się w całości w tle,
   a przełącza dopiero na ekranie startowym. Numer wersji wpisuje narzedzia/wydaj_telefon.js – nie zmieniaj go ręcznie. */
'use strict';
const PAMIEC = 'zerowka-c65ae6113943';
const PLIKI = ['./', 'styl.css', 'wersja.js', 'dane.js', 'oceny-logika.js', 'lista-logika.js', 'baza.js', 'polaczenie.js', 'synchronizacja.js', 'ekrany.js', 'manifest.webmanifest', 'ikona.svg', 'ikona-192.png', 'ikona-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI.map(p => new Request(p, { cache: 'reload' }))))));
self.addEventListener('message', e => { if (e.data === 'przejmij') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('zerowka-') && n !== PAMIEC).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(PAMIEC).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
