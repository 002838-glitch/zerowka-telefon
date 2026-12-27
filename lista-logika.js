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

  /** Zwraca {dzieci: [{numer, imie, inicjal}], nazwiskoPierwsze}. nazwiskoPierwsze: true/false wymusza kolejność, bez niego program ją rozpoznaje. */
  function odczytaj(tekst, nazwiskoPierwsze) {
    let zNaglowka = null;
    const w = [];
    for (const linia of String(tekst).split(/\r?\n/)) {
      if (!linia.trim()) continue;
      const mala = linia.toLowerCase(), im = mala.search(/imi(ę|e|ona)/), na = mala.indexOf('nazwisko');
      if (im >= 0 || na >= 0) { if (im >= 0 && na >= 0) zNaglowka = na < im; continue; }   // nagłówek tabeli podpowiada kolejność
      const m = /^\s*(\d{1,3})(?!\d)/.exec(linia), numer = m && +m[1] ? +m[1] : null;
      const slowa = linia.split(/[\s,;|]+/).map(s => s.replace(/^[\d.)(]+|[.)(]+$/g, '')).filter(s => /^\p{L}[\p{L}'’-]*$/u.test(s));
      if (slowa.length) w.push({ numer, slowa });
    }
    if (nazwiskoPierwsze === undefined) {
      let glos = 0;
      w.forEach(x => { if (x.slowa.length > 1) glos += (zna(x.slowa[0]) ? 1 : 0) - (zna(x.slowa[1]) || zna(x.slowa[x.slowa.length - 1]) ? 1 : 0); });
      nazwiskoPierwsze = zNaglowka !== null ? zNaglowka : glos < 0;
    }
    const numery = w.map(x => x.numer), dobre = numery.every(Boolean) && new Set(numery).size === numery.length;
    const dzieci = w.map((x, i) => {
      const s = x.slowa; let imie = s[0], nazw = s.length > 1 ? s[s.length - 1] : '';
      if (nazwiskoPierwsze && s.length > 1) { nazw = s[0]; imie = s.slice(1).find(zna) || s[1]; }   // także „Nowak Zielińska Ala Maria”
      return { numer: dobre ? x.numer : i + 1, imie: ladnie(imie), inicjal: nazw ? nazw[0].toUpperCase() : '' };
    });
    return { dzieci, nazwiskoPierwsze };
  }

  /** Dokłada odczytane dzieci do obecnych. Te same (numer i imię albo jedyne takie imię z inicjałem) zostają, z poprawionym numerem. Nikogo nie usuwa. */
  function polacz(obecne, nowe, nowyId) {
    const wynik = obecne.map(d => ({ ...d })), zajete = new Set();
    const pary = nowe.map(() => null);
    const szukaj = warunek => nowe.forEach((n, i) => {
      if (pary[i]) return;
      const k = wynik.filter(d => !zajete.has(d.id) && warunek(d, n));
      if (k.length === 1) { pary[i] = k[0]; zajete.add(k[0].id); }
    });
    const imie = (d, n) => d.imie.toLowerCase() === n.imie.toLowerCase(), inicjal = (d, n) => !d.inicjal || !n.inicjal || d.inicjal === n.inicjal;
    szukaj((d, n) => d.numer === n.numer && imie(d, n) && inicjal(d, n));
    szukaj((d, n) => imie(d, n) && inicjal(d, n));
    let dodane = 0;
    nowe.forEach((n, i) => {
      if (pary[i]) { pary[i].numer = n.numer; if (n.inicjal) pary[i].inicjal = n.inicjal; pary[i].aktywne = true; }
      else { dodane++; wynik.push({ id: nowyId(), numer: n.numer, imie: n.imie, inicjal: n.inicjal, aktywne: true, wystawInformacje: true }); }
    });
    return { dzieci: wynik, dodane, brakuje: obecne.filter(d => d.aktywne && !zajete.has(d.id)) };
  }

  const L = { odczytaj, polacz };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else glob.ListaDzieci = L;
})(globalThis);
