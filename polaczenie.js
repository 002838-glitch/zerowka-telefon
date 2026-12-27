/* Adres komputera, paczka próbna i odpowiedź. Bez dostępu do ekranu, więc da się to sprawdzić w Node. */
(function (glob) {
  'use strict';

  /** Tylko sieć domowa: 10.x, 172.16–172.31, 192.168.x. Każdy inny adres jest odrzucany. */
  function czyPrywatny(ip) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
    if (!m) return false;
    var c = m.slice(1).map(Number);
    if (c.some(function (x, i) { return x > 255 || String(x) !== m[i + 1]; })) return false;
    return c[0] === 10 || (c[0] === 172 && c[1] >= 16 && c[1] <= 31) || (c[0] === 192 && c[1] === 168);
  }

  /** „ZEROWKA;192.168.1.10:47800;kod” z kodu QR → {adres, port, kod}; null – to nie jest kod z programu. */
  function rozbierzKod(tekst) {
    var m = /^ZEROWKA;([\d.]+):(\d{1,5});([a-z0-9]{12})$/.exec(String(tekst).trim());
    if (!m || !czyPrywatny(m[1]) || +m[2] < 1024 || +m[2] > 65535) return null;
    return { adres: m[1], port: +m[2], kod: m[3] };
  }

  /** Ręczne wpisanie: adres z portem albo bez, kod ze spacjami, dowolna wielkość liter. */
  function zWpisu(adres, kod) {
    var a = String(adres).trim().replace(/\s/g, '');
    if (a.indexOf(':') < 0) a += ':47800';
    return rozbierzKod('ZEROWKA;' + a + ';' + String(kod).toLowerCase().replace(/[^a-z0-9]/g, ''));
  }

  /** Adres wysyłki. Drugie sprawdzenie sieci, na wypadek zmienionych danych w pamięci telefonu. */
  function adresUrl(k, sciezka) {
    if (!k || !czyPrywatny(k.adres)) throw new Error('Adres spoza domowej sieci');
    return 'http://' + k.adres + ':' + k.port + sciezka;
  }

  function znacznik() {
    var b = new Uint8Array(8);
    glob.crypto.getRandomValues(b);
    return Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  /** Paczka próbna o dokładnej długości, z samych zmyślonych znaków. */
  function paczka(z, bajty) {
    var p = 'P1.' + z + '.';
    return p + 'Zerowka-proba_'.repeat(Math.ceil(bajty / 14)).slice(0, bajty - p.length);
  }

  /** Czy to odpowiedź na tę wysyłkę: ten sam znacznik i ta sama liczba bajtów. */
  function pasuje(odp, z, bajty) {
    return !!odp && odp.ok === true && odp.proba === z && odp.bajty === bajty;
  }

  /** „#odp=…” z powrotu → obiekt albo null. */
  function zPowrotu(hash) {
    var m = /^#odp=([A-Za-z0-9_-]{1,2000})$/.exec(hash);
    if (!m) return null;
    try { return JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; }
  }

  var P = { czyPrywatny: czyPrywatny, rozbierzKod: rozbierzKod, zWpisu: zWpisu, adresUrl: adresUrl, znacznik: znacznik, paczka: paczka, pasuje: pasuje, zPowrotu: zPowrotu };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else glob.Polaczenie = P;
})(globalThis);
