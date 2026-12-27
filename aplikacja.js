/* Etap 0: próba dwóch dróg połączenia telefonu z komputerem. Wysyła wyłącznie zmyślone znaki. */
(function () {
  'use strict';
  var P = globalThis.Polaczenie, $ = function (i) { return document.getElementById(i); };
  var MALA = 2000, SREDNIA = 400 * 1024, DUZA = 1024 * 1024;
  var DROGI = { tlo: 'Połącz w tle', przeskok: 'Wyślij na komputer', duza: 'Duża paczka' };
  var zIkony = matchMedia('(display-mode: standalone)').matches;

  function czytaj(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function zapisz(k, v) { localStorage.setItem(k, JSON.stringify(v)); }

  // ---------- ekran ----------
  function komunikat(rodzaj, naglowek, tekst) {
    $('wynik').className = rodzaj; $('wh').textContent = naglowek; $('wt').textContent = tekst || ''; $('wynik').hidden = false;
  }
  function pokazKomputer() {
    var k = czytaj('komputer');
    if (k && !P.czyPrywatny(k.adres)) k = null;
    $('bez').hidden = !!k; $('po').hidden = !k;
    if (k) $('kadres').textContent = k.adres;
    return k;
  }
  function zapamietajWynik(droga, dziala) {
    var w = czytaj('wyniki') || {};
    w[droga + (zIkony ? '/ikona' : '/chrome')] = { ok: dziala, czas: new Date().toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) };
    zapisz('wyniki', w); pokazWyniki();
  }
  function pokazWyniki() {
    var w = czytaj('wyniki'), tb = $('tab');
    $('podsumowanie').hidden = !w; tb.textContent = '';
    if (!w) return;
    Object.keys(DROGI).forEach(function (d) {
      var tr = tb.insertRow(); tr.insertCell().textContent = DROGI[d];
      ['/chrome', '/ikona'].forEach(function (m) { 
        var x = w[d + m], c = tr.insertCell(), s = document.createElement('small');
        c.textContent = x ? (x.ok ? '✓ Działa' : '✗ Nie działa') : '–';
        if (x) { s.textContent = x.czas; c.append(s); }
      });
    });
  }

  // ---------- dane do rozpoznania kłopotu ----------
  /** Zgoda na sieć lokalną: 'granted' | 'denied' | 'prompt' | null (przeglądarka nie zna żadnej z nazw). */
  async function zgoda() {
    var nazwy = ['local-network', 'local-network-access'];
    for (var i = 0; i < nazwy.length; i++) { try { return (await navigator.permissions.query({ name: nazwy[i] })).state; } catch (e) { } }
    return null;
  }
  async function wersja() {
    var ua = navigator.userAgentData;
    if (!ua) return 'inna przeglądarka';
    try {
      var l = (await ua.getHighEntropyValues(['fullVersionList'])).fullVersionList || [];
      var g = l.find(function (x) { return x.brand === 'Google Chrome'; }) || l.find(function (x) { return x.brand === 'Chromium'; });
      if (g) return (g.brand === 'Google Chrome' ? 'Chrome ' : 'to nie jest Chrome, silnik ') + g.version;
    } catch (e) { }
    return 'nieznana';
  }
  async function pokazDane() {
    var z = await zgoda(), sieci = { wifi: 'Wi-Fi', cellular: 'dane komórkowe', none: 'brak' }, typ = (navigator.connection || {}).type;
    var d = [['Przeglądarka', await wersja()], ['Otwarta', zIkony ? 'z ikony' : 'w przeglądarce'],
      ['Zgoda na sieć', { granted: 'jest', denied: 'odmówiona', prompt: 'jeszcze nie pytano' }[z] || 'nieznana'], ['Połączenie', sieci[typ] || 'nieznane']];
    $('dane').textContent = '';
    d.forEach(function (x) { var a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = x[0]; b.textContent = x[1]; $('dane').append(a, b); });
  }

  // ---------- droga 1: w tle ----------
  async function wyslijWTle(k, bajty, limit) {
    var z = P.znacznik(), stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, limit);
    try {
      var r = await fetch(P.adresUrl(k, '/sync'), {
        method: 'POST', headers: { 'content-type': 'text/plain' }, body: P.paczka(z, bajty),
        targetAddressSpace: 'local', credentials: 'omit', cache: 'no-store', signal: stop.signal
      });
      if (!r.ok || !P.pasuje(await r.json(), z, bajty)) throw new Error('obca odpowiedź (' + r.status + ')');
    } finally { clearTimeout(t); }
  }
  async function polacz() {
    var k = pokazKomputer(); if (!k) return;
    $('tlo').disabled = true;
    komunikat('', 'Łączę…', 'Jeśli Chrome zapyta o dostęp do urządzeń w sieci lokalnej, wybierz „Zezwól”.');
    try {
      await wyslijWTle(k, MALA, 90000);   // długo, bo w tym czasie czeka też pytanie o zgodę
      komunikat('', 'Połączono', 'Sprawdzam jeszcze dużą paczkę…');
      await wyslijWTle(k, DUZA, 60000);
      komunikat('ok', 'Działa', 'Połączenie w tle przeniosło także dużą paczkę (1 MB).');
      zapamietajWynik('tlo', true);
    } catch (e) {
      var s = await zgoda(), rada;
      if (s === 'denied') rada = 'Chrome nie ma zgody na sieć lokalną. Dotknij ikony obok adresu strony, wybierz „Uprawnienia” i zezwól na sieć lokalną.';
      else if (s === 'prompt') rada = 'Chrome nie dostał zgody na sieć lokalną. Spróbuj jeszcze raz i wybierz „Zezwól”.';
      else rada = 'Telefon nie znalazł komputera. Sprawdź, czy program Zerówka działa i czy telefon jest w tym samym Wi-Fi co komputer, nie w sieci dla gości.';
      komunikat('zle', 'Nie działa', rada + ' [' + (e.name === 'AbortError' ? 'brak odpowiedzi' : e.message) + ', zgoda: ' + (s || 'nieznana') + ']');
      zapamietajWynik('tlo', false);
    }
    $('tlo').disabled = false; pokazDane();
  }

  // ---------- droga 2: przeskok ----------
  function skocz(droga, bajty) {
    var k = pokazKomputer(); if (!k) return;
    var z = P.znacznik();
    zapisz('przeskok', { droga: droga, z: z, bajty: bajty });
    location.href = P.adresUrl(k, '/t/' + k.kod + '/') + '#' + P.paczka(z, bajty);
  }
  function powrot() {
    var czeka = czytaj('przeskok'), jestHash = location.hash.indexOf('#odp=') === 0;
    var odp = P.zPowrotu(location.hash);
    if (jestHash) history.replaceState(null, '', location.pathname);
    if (!czeka) return;
    localStorage.removeItem('przeskok');
    if (jestHash && P.pasuje(odp, czeka.z, czeka.bajty)) {
      komunikat('ok', 'Działa', 'Komputer przyjął ' + (czeka.droga === 'duza' ? 'dużą paczkę (400 KB)' : 'paczkę') + ' i oddał telefon do aplikacji.');
      zapamietajWynik(czeka.droga, true);
    } else {
      komunikat('zle', 'Nie działa', jestHash ? 'Wróciła odpowiedź, która nie pasuje do wysłanej paczki. Spróbuj jeszcze raz.' : 'Aplikacja nie dostała potwierdzenia z komputera. Sprawdź, czy program Zerówka działa i czy telefon jest w tym samym Wi-Fi.');
      zapamietajWynik(czeka.droga, false);
    }
  }

  // ---------- kod QR ----------
  var strumien = null;
  function zamknijAparat() {
    if (strumien) strumien.getTracks().forEach(function (t) { t.stop(); });
    strumien = null; $('aparat').hidden = true;
  }
  async function skanuj() {
    $('wynik').hidden = true;
    if (!('BarcodeDetector' in window)) { recznie('Ten telefon nie odczyta kodu w aplikacji. Wpisz adres i kod z ekranu komputera.'); return; }
    var s, czytnik;
    try {
      czytnik = new BarcodeDetector({ formats: ['qr_code'] });
      s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch (e) { recznie('Aparat jest niedostępny (' + e.name + '). Zezwól na aparat albo wpisz adres i kod z ekranu komputera.'); return; }
    strumien = s; $('aparat').hidden = false; $('obraz').srcObject = s;
    try { await $('obraz').play(); } catch (e) { }
    while (strumien === s) {
      var kody = [];
      try { kody = await czytnik.detect($('obraz')); } catch (e) { }
      for (var i = 0; i < kody.length && strumien === s; i++) {
        var k = P.rozbierzKod(kody[i].rawValue);
        if (k) { zamknijAparat(); sparuj(k); return; }
      }
      await new Promise(function (r) { setTimeout(r, 150); });
    }
  }
  function recznie(t) { $('wpis').hidden = false; komunikat('zle', 'Nie można zeskanować', t); }
  function sparuj(k) {
    zapisz('komputer', k); pokazKomputer();
    komunikat('ok', 'Zapisano komputer', 'Teraz dotknij „Połącz w tle”.');
  }

  $('skanuj').onclick = skanuj;
  $('zamknij').onclick = zamknijAparat;
  $('pokazwpis').onclick = function () { $('wpis').hidden = false; $('wadres').focus(); };
  $('wpis').onsubmit = function (e) {
    e.preventDefault();
    var k = P.zWpisu($('wadres').value, $('wkod').value);
    if (k) sparuj(k); else komunikat('zle', 'Sprawdź adres i kod', 'Przepisz je dokładnie z ekranu komputera. Kod ma 12 znaków.');
  };
  $('zmien').onclick = function () { localStorage.removeItem('komputer'); $('wynik').hidden = true; pokazKomputer(); };
  $('tlo').onclick = polacz;
  $('przeskok').onclick = function () { skocz('przeskok', MALA); };
  $('duza').onclick = function () { skocz('duza', SREDNIA); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) zamknijAparat(); });
  // powrót przyciskiem „wstecz” może przywrócić stronę z pamięci, bez ponownego uruchomienia skryptu
  addEventListener('pageshow', function (e) { if (e.persisted) powrot(); });
  addEventListener('hashchange', powrot);

  pokazKomputer(); pokazWyniki(); powrot(); pokazDane();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
