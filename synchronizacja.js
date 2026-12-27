/* Wysyłanie ocen na komputer: droga 1 w tle (fetch) i droga 2 przez stronę komputera (przeskok). Test: node testy/polaczenie.test.js
   Wpis jest dostarczony dopiero, gdy komputer potwierdzi go poprawnie zaszyfrowaną odpowiedzią na tę samą paczkę.
   app: { baza(), ust(), ustaw(klucz, wartosc), proba(), dzieci(), poZmianie({dane, zamiany}), stan() } */
(function (glob) {
  'use strict';
  const P = glob.Polaczenie, CO_ILE = 3 * 60000;
  class Klopot extends Error { constructor(co, tresc) { super(tresc || co); this.co = co; } }

  glob.Synchronizacja = function (app) {
    const s = { trwa: false, blad: '', dostarczone: new Set() };
    const sync = () => app.ust().sync || { baza: '', do: 0 };

    /** Zgoda na sieć lokalną: 'granted' | 'denied' | 'prompt' | null (przeglądarka nie zna żadnej z nazw). */
    async function zgoda() {
      for (const name of ['local-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch (e) { }
      return null;
    }
    async function wczytaj() { s.dostarczone = new Set((await app.baza().wszystko('dostarczone')).map(x => x.id)); }

    /** wszystko: do pliku, także to, co komputer już ma. */
    async function paczka(wszystko) {
      const u = app.ust(), wpisy = (await app.baza().wszystko('wpisy')).filter(w => wszystko || !s.dostarczone.has(w.id)), y = sync();
      return { format: 'zerowka', wersja: 1, proba: app.proba(), urzadzenie: u.urzadzenie, utworzono: new Date().toISOString(), dzieci: app.dzieci(), wlasne: u.wlasne || [], ukryte: u.ukryte || [], pelna: !!u.pelna, wpisy,
        paczka: crypto.randomUUID(), baza: y.baza, od: y.do };
    }

    /** Zapisuje odpowiedź komputera jednym ruchem: albo wszystko, albo nic. Zwraca true, gdy trzeba wysłać całość jeszcze raz (inny komputer albo odtworzony plik). */
    async function przyjmij(odp, ids) {
      if (odp.blad) throw new Klopot('odmowa', odp.blad);
      if (!Array.isArray(odp.dzieci) || !Array.isArray(odp.wpisy) || !odp.baza) throw new Klopot('odpowiedz');
      const u = app.ust(), y = sync(), innaBaza = !!y.baza && y.baza !== odp.baza, zam = odp.zamiany || {}, stare = app.dzieci();
      const noweZamiany = stare.some(d => zam[d.id]), zle = new Set(odp.odrzucone || []), dobre = ids.filter(i => !zle.has(i)).concat(odp.wpisy.map(w => w.id));
      const wlasne = (u.wlasne || []).concat((odp.wlasne || []).filter(x => !(u.wlasne || []).some(z => z.id === x.id)));
      const ustawienia = { sync: { baza: odp.baza, do: odp.do, czas: new Date().toISOString() }, zamiany: zam, wlasne, przeskok: null };
      if (noweZamiany && u.nieobecni) ustawienia.nieobecni = { ...u.nieobecni, kto: u.nieobecni.kto.map(k => zam[k] || k) };
      await app.baza().razem(['dzieci', 'wpisy', 'ustawienia', 'dostarczone'], t => {
        t.dzieci.clear(); odp.dzieci.forEach(d => t.dzieci.put(d));
        odp.wpisy.forEach(w => t.wpisy.put(w));
        if (Object.keys(zam).length) { const q = t.wpisy.getAll(); q.onsuccess = () => q.result.forEach(w => { if (zam[w.dzieckoId]) t.wpisy.put({ ...w, dzieckoId: zam[w.dzieckoId] }); }); }
        if (innaBaza) t.dostarczone.clear();
        dobre.forEach(id => t.dostarczone.put({ id }));
        Object.entries(ustawienia).forEach(([klucz, wartosc]) => t.ustawienia.put({ klucz, wartosc }));
      });
      if (innaBaza) s.dostarczone.clear(); dobre.forEach(i => s.dostarczone.add(i)); Object.assign(u, ustawienia); s.blad = '';
      const lista = l => JSON.stringify(l.map(d => [d.id, d.numer, d.imie, d.inicjal, d.aktywne]).sort());
      await app.poZmianie({ dane: odp.wpisy.length > 0 || lista(stare) !== lista(odp.dzieci) || wlasne.length !== (u.wlasne || []).length, zamiany: noweZamiany });
      return innaBaza;
    }

    async function raz(limit) {
      const k = app.ust().komputer, p = await paczka(), tresc = await P.zamknij(k.klucz, 'telefon', p), stop = new AbortController(), t = setTimeout(() => stop.abort(), limit);
      let odp;
      try {
        const r = await fetch(P.adresUrl(k, '/sync'), { method: 'POST', headers: { 'content-type': 'text/plain' }, body: tresc, targetAddressSpace: 'local', credentials: 'omit', cache: 'no-store', signal: stop.signal });
        if (r.status === 403) throw new Klopot('klucz');
        if (!r.ok) throw new Klopot('komputer');
        odp = await r.text();
      } finally { clearTimeout(t); }
      try { odp = await P.otworz(k.klucz, 'komputer', odp.trim()); } catch (e) { throw new Klopot('odpowiedz'); }
      if (odp.paczka !== p.paczka) throw new Klopot('odpowiedz');
      return przyjmij(odp, p.wpisy.map(w => w.id));
    }

    /** Droga 1. reczne: z przycisku, więc wolno zapytać o zgodę i długo czekać na odpowiedź. Zwraca true, gdy się udało. */
    async function wTle(reczne) {
      if (s.trwa || !app.ust().komputer) return false;
      s.trwa = true;
      try {
        const z = await zgoda();
        if (!reczne && ((z !== 'granted' && z !== null) || document.hidden || (navigator.connection || {}).type === 'cellular')) return false;
        app.stan();
        if (await raz(reczne ? 90000 : 10000)) await raz(60000);
        return true;
      } catch (e) {
        const z = await zgoda();
        s.blad = e.co === 'klucz' ? 'Komputer nie zna tego telefonu. Zeskanuj kod z ekranu komputera jeszcze raz.'
          : e.co === 'odmowa' ? e.message
          : e.co === 'komputer' ? 'Komputer nie mógł zapisać ocen. Zostały w telefonie.'
          : e.co === 'odpowiedz' ? 'Odpowiedziało inne urządzenie, nie Twój komputer. Oceny zostały w telefonie.'
          : z === 'denied' ? 'Chrome nie ma zgody na łączenie z komputerem. Dotknij „Wyślij na komputer” albo w ustawieniach Chrome zezwól tej stronie na sieć lokalną.'
          : z === 'prompt' ? 'Chrome nie dostał zgody. Dotknij jeszcze raz i wybierz „Zezwól”.'
          : 'Telefon nie widzi komputera. Sprawdź, czy komputer jest włączony, a telefon jest w domowym Wi-Fi.';
        return false;
      } finally { s.trwa = false; app.stan(); }
    }

    /** Droga 2: komputer otwiera swoją stronę, bierze paczkę zza znaku „#” i wraca do aplikacji z odpowiedzią. */
    async function przeskok() {
      const k = app.ust().komputer, p = await paczka(), tresc = await P.zamknij(k.klucz, 'telefon', p), kod = await P.kodAdresu(k.klucz);
      await app.ustaw('przeskok', { paczka: p.paczka, ids: p.wpisy.map(w => w.id) });
      location.href = P.adresUrl(k, '/t/' + kod + '/') + '#' + tresc;
    }
    /** Po powrocie z drogi 2. null – to nie był powrót, true/false – czy się udało. */
    async function powrot(hash) {
      const m = /^#odp=(Z1\.[A-Za-z0-9_-]+)$/.exec(hash), czeka = app.ust().przeskok, k = app.ust().komputer; if (!m || !czeka || !k) return null;
      try {
        const odp = await P.otworz(k.klucz, 'komputer', m[1]);
        if (odp.paczka !== czeka.paczka) throw new Klopot('odpowiedz');
        await przyjmij(odp, czeka.ids); return true;   // gdy komputer jest inny niż poprzednio, reszta zostaje „do wysłania”
      } catch (e) { s.blad = e.co === 'odmowa' ? e.message : 'Odpowiedź komputera nie pasuje do wysłanych ocen. Spróbuj jeszcze raz.'; return false; }
    }

    const sam = () => { if (app.baza()) wTle(false); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sam(); });
    addEventListener('online', sam); setInterval(sam, CO_ILE);
    return Object.assign(s, { wczytaj, paczka, wTle, przeskok, powrot, sam });
  };
})(globalThis);
