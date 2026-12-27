/* Kod QR, adres komputera i szyfrowanie paczek. Bez dostępu do ekranu i pamięci. Test: node testy/polaczenie.test.js
   Paczka: „Z1.” + base64url(iv 16 B + AES-256-CBC(deflate(JSON)) + HMAC-SHA256 32 B). To samo robi komputer/Szyfr.cs. */
(function (glob) {
  'use strict';
  const bajty = t => new TextEncoder().encode(t), Z1 = bajty('Z1');

  /** Tylko sieć domowa: 10.x, 172.16–172.31, 192.168.x. Każdy inny adres jest odrzucany. */
  function czyPrywatny(ip) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip); if (!m) return false;
    const c = m.slice(1).map(Number);
    if (c.some((x, i) => x > 255 || String(x) !== m[i + 1])) return false;
    return c[0] === 10 || (c[0] === 172 && c[1] >= 16 && c[1] <= 31) || (c[0] === 192 && c[1] === 168);
  }
  /** „ZEROWKA2;192.168.1.10:47800;klucz” z kodu QR, z „;P” na końcu, gdy komputer pracuje na zmyślonej grupie. null – to nie jest kod z programu. */
  function rozbierzKod(tekst) {
    const m = /^ZEROWKA2;([\d.]+):(\d{1,5});([A-Za-z0-9_-]{43})(;P)?$/.exec(String(tekst).trim());
    if (!m || !czyPrywatny(m[1]) || +m[2] < 1024 || +m[2] > 65535) return null;
    return { adres: m[1], port: +m[2], klucz: m[3], proba: !!m[4] };
  }
  /** Adres wysyłki. Drugie sprawdzenie sieci, na wypadek zmienionych danych w pamięci telefonu. */
  function adresUrl(k, sciezka) {
    if (!k || !czyPrywatny(k.adres)) throw new Error('Adres spoza domowej sieci');
    return 'http://' + k.adres + ':' + k.port + sciezka;
  }

  // ---------- szyfrowanie ----------
  function naB64(b) { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  const zB64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), z => z.charCodeAt(0));
  const zlacz = (...c) => { const w = new Uint8Array(c.reduce((s, x) => s + x.length, 0)); let i = 0; c.forEach(x => { w.set(x, i); i += x.length; }); return w; };
  const hmac = (surowy, do_) => crypto.subtle.importKey('raw', surowy, { name: 'HMAC', hash: 'SHA-256' }, false, [do_]);
  /** Osobny klucz do każdego celu i kierunku. kierunek: 'telefon' | 'komputer' – kto wysyła. */
  async function wyprowadz(klucz, cel) { return new Uint8Array(await crypto.subtle.sign('HMAC', await hmac(zB64(klucz), 'sign'), bajty('zerowka/' + cel))); }
  const przez = async (b, strumien) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(strumien)).arrayBuffer());

  async function zamknij(klucz, kierunek, obiekt) {
    const iv = crypto.getRandomValues(new Uint8Array(16)), k = await crypto.subtle.importKey('raw', await wyprowadz(klucz, kierunek + '/szyfr'), 'AES-CBC', false, ['encrypt']);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, k, await przez(bajty(JSON.stringify(obiekt)), new CompressionStream('deflate-raw'))));
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmac(await wyprowadz(klucz, kierunek + '/podpis'), 'sign'), zlacz(Z1, iv, c)));
    return 'Z1.' + naB64(zlacz(iv, c, mac));
  }
  /** Rzuca błąd, gdy paczka jest obca, uszkodzona albo zmieniona po drodze. */
  async function otworz(klucz, kierunek, paczka) {
    if (!/^Z1\.[A-Za-z0-9_-]+$/.test(paczka)) throw new Error('to nie jest paczka Zerówki');
    const b = zB64(paczka.slice(3)); if (b.length < 64) throw new Error('paczka jest ucięta');
    const iv = b.slice(0, 16), c = b.slice(16, -32), mac = b.slice(-32);
    if (!await crypto.subtle.verify('HMAC', await hmac(await wyprowadz(klucz, kierunek + '/podpis'), 'verify'), mac, zlacz(Z1, iv, c))) throw new Error('paczka z innym kluczem albo zmieniona');
    const k = await crypto.subtle.importKey('raw', await wyprowadz(klucz, kierunek + '/szyfr'), 'AES-CBC', false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await przez(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, k, c)), new DecompressionStream('deflate-raw'))));
  }
  /** Kod w adresie drogi 2, wyliczony z klucza. Sam nie wystarcza do odczytania ani podrobienia paczki. */
  async function kodAdresu(klucz) { return naB64((await wyprowadz(klucz, 'adres')).subarray(0, 12)); }

  const P = { czyPrywatny, rozbierzKod, adresUrl, zamknij, otworz, kodAdresu };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else glob.Polaczenie = P;
})(globalThis);
