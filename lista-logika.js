/* Odczyt listy dzieci wklejonej z dziennika, z Excela albo wpisanej ręcznie. W telefonie zostaje numer, imię i pierwsza litera nazwiska.
   Test: node testy/lista.test.js */
(function (glob) {
  'use strict';
  const IMIONA = new Set(('ada adam adelina adrian agata agnieszka ala alan albert aleks aleksander aleksandra alicja alina amelia anastazja andrzej aniela anna antek anton antoni antonina ania artur aurelia ' +
    'barbara bartek bartłomiej bartosz basia beata blanka błażej bogdan borys bruno celina cezary czarek dagmara damian daniel daria dariusz dawid diana dominik dominika dorota ' +
    'edyta eliza emil emilia emma ernest ewa ewelina fabian felicja felix feliks filip franek franciszek franciszka gabriel gabriela gaja grażyna grzegorz hania hanna helena henryk hubert hugo ' +
    'ida iga ignacy igor ilona inga irena iwona iza izabela jacek jagoda jakub jan janek janina jarosław jaś jerzy jeremi joanna jola jowita julek julia julian julita julka justyna jędrzej ' +
    'kacper kaja kajetan kalina kamil kamila karina karol karolina kasia kasper katarzyna kazimierz kinga klara klaudia konrad konstanty kornel kornelia krystian krystyna krzysztof krzyś ksawery kuba ' +
    'laura lena leo leon leonard lidia lila lilia lilianna liliana liwia lucjan luiza łucja łukasz maciej maciek magda magdalena maja maks maksymilian malwina małgorzata marcel marcelina marcin marek maria marianna marika mariusz marta martyna maryla marysia mateusz matylda max michalina michał mieszko mikołaj milan milena milosz miłosz monika ' +
    'nadia natalia natan nataniel nela nikodem nikola nina norbert ola olaf olek oliver oliwer oliwia oskar ola patrycja patryk paulina paweł piotr piotrek pola przemysław radosław rafał remigiusz robert roch róża ryszard ' +
    'samuel sandra sara sebastian sławomir sonia stanisław staś stefan stefania stella sylwia szymon tadeusz tamara tatiana teodor teresa tola tomasz tomek tosia tymon tymoteusz tymek urszula wanda weronika wiktor wiktoria wincenty witold wit wojciech wojtek zofia zosia zuza zuzanna zuzia zygmunt żaneta').split(' '));
  const zna = s => IMIONA.has(s.toLowerCase());
  const ladnie = s => s === s.toUpperCase() && s.length > 1 ? s.toLowerCase().replace(/(^|-)\p{L}/gu, x => x.toUpperCase()) : s[0].toUpperCase() + s.slice(1);

  /** Słowa z tekstu: bez liczb, dat, kropek i numerów. */
  const slowa = t => t.split(/[\s,;|]+/).map(s => s.replace(/^[\d.)(]+|[.)(]+$/g, '')).filter(s => /^\p{L}[\p{L}'’-]*$/u.test(s));
  const komorki = l => l.split(/[\t;]/).map(k => k.trim());

  /** Kolumny z nagłówka tabeli: {razem} – imię i nazwisko w jednej, {nazwisko, imie, drugie} – osobno. null – to nie jest nagłówek. */
  function naglowek(linia) {
    const k = komorki(linia.toLowerCase()), im = x => x.search(/imi(ę|e|ona)/), nz = x => x.indexOf('nazwisko');
    if (im(linia.toLowerCase()) < 0 && nz(linia.toLowerCase()) < 0) return null;
    const razem = k.findIndex(x => im(x) >= 0 && nz(x) >= 0);
    if (razem >= 0) return { razem, nazwiskoPierwsze: nz(k[razem]) < im(k[razem]) };
    const n = k.findIndex(x => nz(x) >= 0), i = k.findIndex(x => im(x) >= 0 && !/drug/.test(x));
    return n >= 0 && i >= 0 ? { nazwisko: n, imie: i, drugie: k.findIndex(x => im(x) >= 0 && /drug/.test(x)), nazwiskoPierwsze: n < i } : {};
  }

  /** Cała lista: {dzieci: [{numer, imie, inicjal, nazwisko, imionaPelne}], nazwiskoPierwsze}. Tylko dla komputera.
      nazwiskoPierwsze: true/false wymusza kolejność, bez niego program ją rozpoznaje. */
  function odczytajPelne(tekst, nazwiskoPierwsze) {
    let nag = null; const w = [];
    for (const linia of String(tekst).split(/\r?\n/)) {
      if (!linia.trim()) continue;
      const n = naglowek(linia); if (n) { nag = n; continue; }
      const m = /^\s*(\d{1,3})(?!\d)/.exec(linia), numer = m && +m[1] ? +m[1] : null, k = komorki(linia), x = { numer };
      if (nag && nag.nazwisko >= 0 && slowa(k[nag.nazwisko] || '').length && slowa(k[nag.imie] || '').length) {
        x.a = slowa(k[nag.nazwisko]); x.b = slowa(k[nag.imie]).concat(slowa(k[nag.drugie] || '')); if (!nag.nazwiskoPierwsze) [x.a, x.b] = [x.b, x.a];
        x.pewne = true;
      } else {
        const z = k.map(slowa).filter(s => s.length); if (!z.length) continue;
        x.razem = nag && nag.razem >= 0 && slowa(k[nag.razem] || '').length ? slowa(k[nag.razem]) : z.find(s => s.length > 1) || z.flat();
        if (z.length > 1) x.osobno = [z[0], z[1]];
      }
      w.push(x);
    }
    // dwie kolumny bez nagłówka: w jednej z nich są same imiona
    const same = s => s.every(zna), dwie = w.filter(x => x.osobno);
    if (!(nag && nag.razem >= 0) && dwie.length && dwie.filter(x => same(x.osobno[0]) || same(x.osobno[1])).length * 2 > dwie.length) dwie.forEach(x => { [x.a, x.b] = x.osobno; });
    if (nazwiskoPierwsze === undefined) {
      let glos = 0;
      w.forEach(x => {
        if (x.a) glos += (zna(x.a[0]) ? 1 : 0) - (zna(x.b[0]) ? 1 : 0);
        else if (x.razem.length > 1) glos += (zna(x.razem[0]) ? 1 : 0) - (zna(x.razem[1]) || zna(x.razem[x.razem.length - 1]) ? 1 : 0);
      });
      nazwiskoPierwsze = nag && nag.nazwiskoPierwsze !== undefined ? nag.nazwiskoPierwsze : glos < 0;
    }
    const numery = w.map(x => x.numer), dobre = numery.every(Boolean) && new Set(numery).size === numery.length;
    const dzieci = w.map((x, i) => {
      let im, nz;
      if (x.a) [nz, im] = nazwiskoPierwsze ? [x.a, x.b] : [x.b, x.a];
      else {
        const s = x.razem; let c = 1;
        if (nazwiskoPierwsze) { const z = s.findIndex((y, j) => j > 0 && zna(y)); if (z > 0) c = z; [nz, im] = s.length > 1 ? [s.slice(0, c), s.slice(c)] : [[], s]; }   // także „Nowak Zielińska Ala Maria”
        else { while (c < s.length - 1 && zna(s[c])) c++; [im, nz] = [s.slice(0, c), s.slice(c)]; }
      }
      const nazwisko = nz.map(ladnie).join(' ');
      return { numer: dobre ? x.numer : i + 1, imie: ladnie(im[0]), inicjal: nazwisko ? nazwisko[0].toUpperCase() : '', nazwisko: nazwisko.length > 1 ? nazwisko : '', imionaPelne: im.map(ladnie).join(' ') };
    });
    return { dzieci, nazwiskoPierwsze };
  }
  /** To samo dla telefonu: zostaje numer, imię i pierwsza litera nazwiska. */
  function odczytaj(tekst, nazwiskoPierwsze) {
    const o = odczytajPelne(tekst, nazwiskoPierwsze);
    return { dzieci: o.dzieci.map(d => ({ numer: d.numer, imie: d.imie, inicjal: d.inicjal })), nazwiskoPierwsze: o.nazwiskoPierwsze };
  }

  /** Dokłada odczytane dzieci do obecnych. Te same zostają, z poprawionym numerem. Nikogo nie usuwa.
      To samo dziecko: nazwisko i imię; numer, imię i inicjał; a na końcu jedyne takie imię z inicjałem na obu listach. */
  function polacz(obecne, nowe, nowyId) {
    const wynik = obecne.map(d => ({ ...d })), zajete = new Set(), pary = nowe.map(() => null), m = s => (s || '').toLowerCase();
    const zgodne = (d, n) => (m(d.imie) === m(n.imie) || m(d.imionaPelne).split(' ')[0] === m(n.imie)) && (!d.inicjal || !n.inicjal || d.inicjal === n.inicjal) && (!d.nazwisko || !n.nazwisko || m(d.nazwisko) === m(n.nazwisko));
    const szukaj = warunek => {
      const kand = nowe.map((n, i) => pary[i] ? [] : wynik.filter(d => !zajete.has(d.id) && warunek(d, n)));
      kand.forEach((k, i) => { if (k.length === 1 && kand.filter(x => x.includes(k[0])).length === 1) { pary[i] = k[0]; zajete.add(k[0].id); } });
    };
    szukaj((d, n) => d.nazwisko && n.nazwisko && zgodne(d, n) && d.numer === n.numer);
    szukaj((d, n) => d.nazwisko && n.nazwisko && zgodne(d, n));
    szukaj((d, n) => d.numer === n.numer && zgodne(d, n));
    szukaj(zgodne);
    let dodane = 0;
    nowe.forEach((n, i) => {
      if (pary[i]) { Object.assign(pary[i], { numer: n.numer, aktywne: true }); ['inicjal', 'nazwisko', 'imionaPelne'].forEach(k => { if (n[k]) pary[i][k] = n[k]; }); }
      else { dodane++; wynik.push({ id: nowyId(), ...n, aktywne: true, wystawInformacje: true }); }
    });
    return { dzieci: wynik, dodane, brakuje: obecne.filter(d => d.aktywne && !zajete.has(d.id)) };
  }

  const L = { odczytaj, odczytajPelne, polacz, IMIONA };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else glob.ListaDzieci = L;
})(globalThis);
