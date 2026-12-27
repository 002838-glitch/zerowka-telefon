/* Ekrany telefonu. Adresy: # start, #u lista umiejętności, #o/J obszar, #k/k27 umiejętność i cała grupa, #d dzieci, #p/<id> jedno dziecko, #lista, #tel połączenie z komputerem, #ust, #ust/um. */
(function () {
  'use strict';
  const L = globalThis.Oceny, LD = globalThis.ListaDzieci, B = globalThis.Baza, P = globalThis.Polaczenie, W = globalThis.UMIEJETNOSCI, PODSTAWA = globalThis.PODSTAWA;
  const RODZAJE = { fakt: 'Fakt', zainteresowanie: 'Zainteresowanie', sprawdzic: 'Do sprawdzenia' };
  const PRAWDZIWA = 'zerowka', PROBNA = 'zerowka-proba';   // próba ma osobną bazę, więc nigdy nie miesza się z prawdziwą grupą
  let baza, stan, dzieci = [], ust = {}, swieze = [], proba = localStorage.getItem('proba') === '1', kanal, stare = false;
  const $e = document.getElementById('ekran');

  // ---------- drobiazgi ----------
  /** Buduje element. Teksty trafiają zawsze jako tekst, nigdy jako HTML. */
  function h(znacznik, cechy, ...dzieciaki) {
    const e = document.createElement(znacznik);
    for (const [k, v] of Object.entries(cechy || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...dzieciaki.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return e;
  }
  const RYS = { wstecz: 'M15 5l-7 7 7 7', ust: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7' };
  function ikona(nazwa, opis, klik, cechy) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', RYS[nazwa]); s.append(p);
    return h('button', { class: 'ikona', 'aria-label': opis, onclick: klik, ...cechy }, s);
  }
  const id = () => crypto.randomUUID();
  const dzis = () => L.dzien(new Date());
  const terminy = () => L.terminy(dzis());
  const etap = () => ust.etap && ust.etap !== 'sam' ? ust.etap : L.etapNaDzien(dzis(), terminy());
  const aktywne = () => dzieci.filter(d => d.aktywne).sort((a, b) => a.numer - b.numer || a.imie.localeCompare(b.imie, 'pl'));
  const umiejetnosci = () => L.widoczne(W, ust.wlasne, ust.pelna, ust.ukryte);
  const kazda = u => W.concat(ust.wlasne || []).find(x => x.id === u);
  const nieobecni = () => ust.nieobecni && ust.nieobecni.data === dzis() ? ust.nieobecni.kto : [];
  const podpis = d => d.imie + (d.inicjal ? ' ' + d.inicjal + '.' : '');
  const drga = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
  const data = d => (typeof d === 'string' ? new Date(d.length === 10 ? d + 'T12:00' : d) : d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
  const ileMa = u => { const a = aktywne(); return a.length - L.brakujace(stan, a, u, etap(), ust.odNowa).length; };
  const idz = a => { location.hash = a; };

  // ---------- zapis ----------
  const daj = (zmiana) => { if (kanal) kanal.postMessage(zmiana); };
  async function ustaw(klucz, wartosc) {
    ust[klucz] = wartosc;
    try { await baza.zapisz('ustawienia', [{ klucz, wartosc }]); daj('zmiana'); } catch (e) { klopot(e); }
  }
  /** Dopisuje wpisy: najpierw na ekran, od razu potem na stałe. Gdy telefon odmówi zapisu, ekran wraca do tego, co naprawdę zapisane. */
  async function dopisz(pola) {
    const zam = ust.zamiany || {};   // dziecko mogło właśnie dostać identyfikator z komputera
    const wpisy = pola.map(p => { const w = { id: id(), etap: etap(), czas: stan.czas(new Date()), urzadzenie: ust.urzadzenie, ...p, dzieckoId: zam[p.dzieckoId] || p.dzieckoId }; stan.dodaj(w); swieze.push(w); return w; });
    try { await baza.zapisz('wpisy', wpisy); daj('zmiana'); } catch (e) { klopot(e); }
  }
  async function klopot(e) {
    await wczytaj(); rysuj();
    okno('Nie udało się zapisać', [h('p', {}, 'Ostatnia zmiana nie została zapisana. Sprawdź, czy w telefonie jest wolne miejsce, i spróbuj jeszcze raz.'), h('p', { class: 'szary maly' }, String(e && e.message || e))]);
  }
  async function zapiszDzieci(nowe) { dzieci = nowe; try { await baza.zapisz('dzieci', nowe); daj('zmiana'); } catch (e) { klopot(e); } }
  async function wczytaj() {
    swieze = [];
    const [d, w, u] = await Promise.all(['dzieci', 'wpisy', 'ustawienia'].map(baza.wszystko));
    dzieci = d; stan = new L.Stan(w); swieze.forEach(x => stan.dodaj(x));   // także ocena dotknięta w trakcie wczytywania
    ust = Object.fromEntries(u.map(x => [x.klucz, x.wartosc]));
    if (!ust.urzadzenie) await ustaw('urzadzenie', id());
    await syn.wczytaj();
  }
  async function otworz() {
    if (baza) baza.db.close();
    baza = await B.otworz(proba ? PROBNA : PRAWDZIWA);
    baza.db.onversionchange = () => { baza.db.close(); location.reload(); };   // nowsza wersja w drugim oknie
    await wczytaj();
  }

  // ---------- komputer ----------
  const syn = globalThis.Synchronizacja({
    baza: () => baza, ust: () => ust, ustaw, proba: () => proba, dzieci: () => dzieci, stan: () => pokazStan(),
    /** W trakcie oceniania ekran się nie przerysowuje, chyba że zmieniły się identyfikatory dzieci. */
    async poZmianie(z) {
      if (z.dane || z.zamiany) { await wczytaj(); daj('zmiana'); }
      if (document.querySelector('dialog')) return;
      if (z.zamiany || (z.dane && /^#?(d|tel)?$/.test(location.hash))) { const y = scrollY; rysuj(); scrollTo(0, y); }
    }
  });
  const doWyslania = () => { let n = 0; stan.znane.forEach(i => { if (!syn.dostarczone.has(i)) n++; }); return n; };
  const kiedy = c => (L.dzien(new Date(c)) === dzis() ? 'dziś' : data(c)) + ', ' + new Date(c).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  function opisStanu() {
    const n = doWyslania();
    if (syn.trwa) return 'Łączę z komputerem…';
    if (n) return 'Do wysłania: ' + n + '. Otwórz mnie w domu, a wyślę je na komputer.';
    return ust.sync ? 'Wszystko jest na komputerze (' + kiedy(ust.sync.czas) + ').' : 'Połączenie jest zapisane.';
  }
  function pokazStan() {
    document.querySelectorAll('.stansyn').forEach(e => { e.textContent = opisStanu(); });
    document.querySelectorAll('.bladsyn').forEach(e => { e.textContent = syn.blad; e.hidden = !syn.blad || syn.trwa; });
    document.querySelectorAll('.przysyn').forEach(e => { e.disabled = syn.trwa; });
  }

  // ---------- okienka i „Cofnij” ----------
  function okno(tytul, tresc, przyciski) {
    const d = h('dialog', { 'aria-label': tytul }, h('h2', {}, tytul), tresc);
    d.append(h('div', { class: 'obok' }, (przyciski || [['Dobrze']]).map(([t, klik, klasa]) => h('button', { class: 'b ' + (klasa || ''), onclick: async () => { if (klik && await klik() === false) return; d.close(); } }, t))));
    d.onclose = () => d.remove();
    document.body.append(d); d.showModal(); return d;
  }
  let zegar = 0;
  function schowajCofnij() { clearTimeout(zegar); document.querySelectorAll('.cofnij').forEach(b => { b.nextSibling.hidden = false; b.remove(); }); }
  /** „Cofnij” zajmuje na chwilę miejsce pierwszego przycisku na dole. Nie może zasłaniać ocen, bo szybki kciuk by w nie trafiał. */
  function pokazCofnij(co, ms, cofnij) {
    schowajCofnij();
    const dol = $e.querySelector('.dol .obok'); if (!dol) return;
    dol.firstChild.hidden = true;
    dol.prepend(h('button', { class: 'b cofnij', onclick: () => { schowajCofnij(); drga(15); cofnij(); } }, 'Cofnij: ' + co));
    zegar = setTimeout(schowajCofnij, ms);
  }
  /** Przywraca poprzedni stan nowymi wpisami, niczego nie kasując. przed: [{d, u, etap, ocena|null}] */
  const przywroc = przed => dopisz(przed.map(p => ({ typ: p.ocena ? 'ocena' : 'cofniecie', dzieckoId: p.d, umiejetnoscId: p.u, etap: p.etap, ...(p.ocena ? { ocena: p.ocena } : {}) })));

  // ---------- wiersz z trzema przyciskami ----------
  let jedzie = 0;
  /** Przewijanie jest włączone, dopóki ktoś go nie wyłączy w ustawieniach. */
  const przewija = klucz => ust[klucz] !== false;
  /** Przewija tak, żeby przyciski tego wiersza stanęły na wysokości y, czyli pod kciukiem. W trakcie ruchu dotknięcia ocen nie działają. */
  function podKciuk(w, y) {
    const od = scrollY, cel = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, od + w.querySelector('.oc').getBoundingClientRect().top - y)), ile = cel - od, start = performance.now(), CZAS = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 200, nr = ++jedzie;
    if (Math.abs(ile) < 1) { jedzie = 0; return; }   // nie ma dokąd przewinąć, więc nic nie wstrzymuje dotknięć
    const krok = t => { if (nr !== jedzie) return; const p = Math.min(1, Math.max(0, (t - start) / CZAS)); scrollTo(0, od + ile * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(krok); else jedzie = 0; };
    requestAnimationFrame(krok);
  }
  /** dalej(e) – następny wiersz do oceny; bez niego ekran się nie przewija. */
  function wiersz(d, u, napis, poZmianie, dopisek, dalej) {
    const kto = h('button', { class: 'kto', onclick: () => notatka(d), oncontextmenu: e => { e.preventDefault(); notatka(d); } }, napis, h('small', {}));
    const przyciski = L.OCENY.map(o => h('button', { class: 'o ' + o, onclick: () => ocen(o) }, h('i', {}), L.OCENA_NAZWA[o]));
    const e = h('div', { class: 'w' }, kto, h('div', { class: 'oc', role: 'group', 'aria-label': podpis(d) + ', ' + u.nazwa }, przyciski));
    function odswiez() {
      const w = stan.wlasna(d.id, u.id, etap()), ob = stan.obowiazuje(d.id, u.id, etap()), dawna = ob && !w;
      przyciski.forEach((p, i) => {
        const o = L.OCENY[i]; p.classList.toggle('jest', w === o); p.classList.toggle('dawna', !!dawna && o === 'umie'); p.setAttribute('aria-pressed', String(w === o));
      });
      const op = [dopisek && dopisek(), dawna && 'umie od ' + L.ETAP_OD[ob.etap]].filter(Boolean).join(', ');
      kto.lastChild.textContent = op; e.classList.toggle('nie', !!(dopisek && dopisek()));
    }
    function ocen(o) {
      if (jedzie) return;
      const y = e.lastChild.getBoundingClientRect().top, w = stan.wlasna(d.id, u.id, etap()), przed = [{ d: d.id, u: u.id, etap: etap(), ocena: w }], czysci = w === o;
      drga(15);
      dopisz([{ typ: czysci ? 'cofniecie' : 'ocena', dzieckoId: d.id, umiejetnoscId: u.id, ...(czysci ? {} : { ocena: o }) }]);
      odswiez(); poZmianie();
      const nast = dalej && !w && dalej(e); if (nast) podKciuk(nast, y);
      pokazCofnij(podpis(d), 5000, () => { przywroc(przed); odswiez(); poZmianie(); if (nast) podKciuk(e, y); });
    }
    odswiez();
    return { e, odswiez };
  }

  // ---------- notatka ----------
  function notatka(d) {
    if (document.querySelector('dialog')) return;
    const t = h('textarea', { 'aria-label': 'Treść notatki', placeholder: 'Np. układa z klocków całe miasta' }), uzyj = h('input', { type: 'checkbox' });
    const rodz = Object.entries(RODZAJE).map(([k, n]) => h('label', { class: 'wybor' }, h('input', { type: 'radio', name: 'rodzaj', value: k, checked: k === 'fakt' }), h('span', {}, n)));
    const o = okno('Notatka: ' + podpis(d), [t, h('p', { class: 'szary maly' }, 'Pisz bez imion innych dzieci. Możesz też podyktować: mikrofon jest na klawiaturze.'), h('fieldset', {}, h('legend', {}, 'Rodzaj'), rodz),
      h('label', { class: 'wybor' }, uzyj, h('span', {}, 'Użyj w opisie', h('small', {}, 'Tylko zaznaczone notatki trafią do opisu gotowości.')))],
      [['Anuluj'], ['Zapisz', async () => {
        const tekst = t.value.trim(); if (!tekst) { t.focus(); return false; }
        await dopisz([{ typ: 'notatka', dzieckoId: d.id, tekst, rodzajNotatki: o.querySelector('[name=rodzaj]:checked').value, doOpisu: uzyj.checked }]);
        const n = stan.notatkiDziecka(d.id)[0]; if (location.hash.startsWith('#p/')) rysuj();
        pokazCofnij('notatka', 5000, async () => { await usunNotatke(n); if (location.hash.startsWith('#p/')) rysuj(); });
      }, 'pri']]);
    t.focus();
  }
  const usunNotatke = n => dopisz([{ typ: 'cofniecie', dzieckoId: n.dzieckoId, notatkaId: n.id, etap: n.etap }]);

  // ---------- szkielet ekranu ----------
  let glebokosc = 0;
  const wstecz = () => ikona('wstecz', 'Wstecz', () => { if (glebokosc > 0) history.back(); else idz(''); });
  function uklad(tytul, tresc, op) {
    op = op || {};
    $e.className = op.start ? 'duzy' : '';
    $e.replaceChildren(h('header', {}, op.start ? null : wstecz(), h('h1', { tabindex: '-1' }, tytul, op.start ? h('small', { class: 'wersja' }, opisWersji()) : null), op.prawo || null), h('main', { class: op.dol ? 'zpaskiem' : '' }, tresc), op.dol ? h('div', { class: 'dol' }, h('div', { class: 'obok' }, op.dol)) : '');
    document.title = tytul === 'Zerówka' ? tytul : tytul + ' – Zerówka';
  }
  const pozycja = (napis, stanTekst, cel, gotowe) => h('li', {}, h('a', { class: 'poz', href: cel }, h('span', { class: 'naz' }, napis), h('span', { class: 'st' + (gotowe ? ' gotowe' : '') }, stanTekst)));
  const pozUm = (u, naDzis) => { const n = ileMa(u), m = aktywne().length, g = n >= m || naDzis === true && gotoweDzis(u); return pozycja(u.nazwa, (g ? '✓ ' : '') + n + '/' + m, '#k/' + u.id, g); };
  /** Na dziś gotowe: ocenione są wszystkie obecne dzieci. Nieobecne zostają do uzupełnienia w inny dzień. */
  const gotoweDzis = u => !L.pozostali(stan, aktywne(), u, etap(), ust.odNowa, nieobecni()).length;

  // ---------- start ----------
  function paskiInformacji() {
    const p = [];
    if (proba) p.push(h('p', { class: 'pasek' }, 'To jest próba ze zmyślonymi dziećmi. ', h('button', { class: 'link', onclick: koniecProby }, 'Zakończ próbę')));
    if (ust.etap && ust.etap !== 'sam') p.push(h('p', { class: 'pasek' }, 'Wpisujesz oceny do etapu: ' + L.ETAP_NAZWA[ust.etap] + '. ', h('button', { class: 'link', onclick: async () => { await ustaw('etap', 'sam'); rysuj(); } }, 'Wróć do bieżącego')));
    return p;
  }
  /** Propozycje układają się raz dziennie, żeby lista nie zmieniała się pod palcem. */
  function naDzis() {
    const klucz = [dzis(), etap(), !!ust.pelna, !!ust.odNowa].join(), um = umiejetnosci(), z = ust.naDzis;
    if (z && z.klucz === klucz && z.lista.length) return z.lista.filter(i => um.some(u => u.id === i));
    const lista = L.naDzis(stan, aktywne(), um, etap(), ust.odNowa, 3); ustaw('naDzis', { klucz, lista }); return lista;
  }
  function start() {
    if (!dzieci.length) return powitanie();
    const a = aktywne(), um = umiejetnosci(), e = etap(), koniec = terminy()[e], t = L.tempo(stan, a, um, e, ust.odNowa, dzis(), koniec);
    const przyp = (ust.przypiete || []).filter(i => um.some(u => u.id === i)), lista = naDzis().filter(i => !przyp.includes(i)), wsz = przyp.concat(lista).map(kazda);
    const gotowe = wsz.length > 0 && wsz.every(gotoweDzis), nb = nieobecni();
    const kolejne = gotowe ? L.naDzis(stan, a.filter(d => !nb.includes(d.id)), um, e, ust.odNowa, 3, wsz.map(u => u.id)) : [];
    const plan = !t.zostalo ? 'W tym etapie wszystko jest ocenione.' : t.dni ? 'Żeby zdążyć do ' + data(koniec) + ', ' + L.odmiana(t.dziennie, 'wystarczy', 'wystarczą', 'wystarczy').replace(/^\d+ /, '') + ' ' + L.odmiana(t.dziennie, 'umiejętność', 'umiejętności', 'umiejętności') + ' dziennie.' : 'Termin etapu minął ' + data(koniec) + '. Do oceny zostało: ' + L.odmiana(t.zostalo, 'umiejętność', 'umiejętności', 'umiejętności') + '.';
    const nowe = stan.ile - (ust.plik ? ust.plik.ile : 0);
    uklad('Zerówka', [paskiInformacji(),
      h('p', {}, h('b', {}, 'Etap: ' + L.ETAP_NAZWA[e]), h('span', { class: 'szary' }, ', do ' + data(koniec))),
      h('h2', {}, 'Na dziś'),
      wsz.length ? h('ul', { class: 'lista' }, wsz.map(u => pozUm(u, true))) : null,
      h('p', { class: 'szary', id: 'tempo' }, plan),
      kolejne.length ? h('button', { class: 'b', onclick: async () => { await ustaw('naDzis', { klucz: ust.naDzis.klucz, lista: kolejne }); rysuj(); } }, 'Dołóż kolejne') : null,
      h('div', { class: 'obok' }, h('button', { class: 'b pri', onclick: () => idz('u') }, 'Oceniam umiejętność'), h('button', { class: 'b pri', onclick: () => idz('d') }, 'Oceniam dziecko')),
      h('h2', {}, 'Obszary'),
      h('ul', { class: 'lista' }, Object.entries(L.OBSZARY).map(([o, n]) => {
        const l = um.filter(u => u.obszar === o); if (!l.length) return null;
        const g = l.filter(u => ileMa(u) >= a.length).length, i = h('i', {}); i.style.width = 100 * l.reduce((s, u) => s + ileMa(u), 0) / Math.max(1, l.length * a.length) + '%';
        return h('li', {}, h('a', { class: 'poz', href: '#o/' + o }, h('span', { class: 'naz' }, n, h('span', { class: 'postep' }, i)), h('span', { class: 'st' + (g === l.length ? ' gotowe' : '') }, g + ' z ' + l.length)));
      })),
      ust.komputer ? [h('p', { class: 'szary maly stansyn', id: 'zapisane' }, opisStanu()), h('button', { class: 'link', onclick: () => idz('tel') }, 'Połączenie z komputerem')]
        : [h('p', { class: 'szary maly', id: 'zapisane' }, stan.ile ? 'Wszystko jest zapisane w tym telefonie. ' + (nowe > 0 ? 'Jeszcze nie w pliku: ' + L.odmiana(nowe, 'zapis', 'zapisy', 'zapisów') + '.' : 'Ostatni plik ma już wszystko.') : 'Oceny zapisują się w telefonie same, także bez internetu.'),
          h('button', { class: 'link', onclick: () => idz('tel') }, 'Połącz z komputerem')]
    ], { start: true, prawo: ikona('ust', 'Ustawienia', () => idz('ust')) });
  }
  function powitanie() {
    uklad('Zerówka', [paskiInformacji(), h('p', {}, 'Dodaj dzieci ze swojej grupy albo najpierw wypróbuj aplikację na zmyślonych.'),
      h('button', { class: 'b pri', onclick: () => idz('lista') }, 'Dodaj listę dzieci'),
      h('button', { class: 'b', onclick: () => idz('tel') }, 'Pobierz listę z komputera'),
      proba ? null : h('button', { class: 'b', onclick: zacznijProbe }, 'Wypróbuj na zmyślonej grupie'),
      h('p', { class: 'szary maly' }, 'W telefonie zostaje tylko numer, imię i pierwsza litera nazwiska. Telefon powinien mieć włączoną blokadę ekranu.')], { start: true, prawo: ikona('ust', 'Ustawienia', () => idz('ust')) });
  }

  // ---------- wybór umiejętności i dziecka ----------
  function listaUmiejetnosci(obszar) {
    const um = umiejetnosci().filter(u => !obszar || u.obszar === obszar);
    const box = h('div', {}), szukaj = h('input', { type: 'search', placeholder: 'Szukaj, np. głoska', 'aria-label': 'Szukaj umiejętności', oninput: () => pokaz() });
    const prosto = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
    function pokaz() {
      const q = prosto(szukaj.value.trim()), l = um.filter(u => !q || prosto(u.nazwa + ' ' + (u.podpowiedz || '')).includes(q));
      box.replaceChildren(...Object.keys(L.OBSZARY).flatMap(o => { const x = l.filter(u => u.obszar === o); return x.length ? [obszar ? '' : h('h2', {}, L.OBSZARY[o]), h('ul', { class: 'lista' }, x.map(u => pozUm(u)))] : []; }), l.length ? '' : h('p', { class: 'szary' }, 'Nie ma takiej umiejętności na liście.'));
    }
    pokaz();
    uklad(obszar ? 'Obszar: ' + L.OBSZARY[obszar].toLowerCase() : 'Wybierz umiejętność', [obszar ? null : szukaj, box]);
  }
  function wybierzDziecko() {
    const um = umiejetnosci();
    uklad('Wybierz dziecko', h('ul', { class: 'lista' }, aktywne().map(d => {
      const n = um.filter(u => stan.czeka(d.id, u.id, etap(), ust.odNowa)).length;
      return pozycja(d.numer + '. ' + podpis(d), n ? 'brakuje ' + n : '✓', '#p/' + d.id, !n);
    })));
  }

  // ---------- jedna umiejętność i cała grupa ----------
  function ekranUmiejetnosci(u) {
    const a = aktywne(), ile = h('span', { class: 'ile', 'aria-live': 'off' }), przyp = () => (ust.przypiete || []).includes(u.id);
    const reszta = h('button', { class: 'b', onclick: pozostali }, 'Pozostali: umie');
    const w = a.map(d => ({ d, ...wiersz(d, u, h('b', {}, d.numer + ' ' + podpis(d)), licz, () => nieobecni().includes(d.id) && 'dziś nieobecne', przewija('przewGrupa') && nastepne) }));
    /** Następne obecne dziecko bez oceny, niżej na liście. */
    function nastepne(e) { const i = w.findIndex(x => x.e === e), x = w.slice(i + 1).find(y => stan.czeka(y.d.id, u.id, etap(), ust.odNowa) && !nieobecni().includes(y.d.id)); return x && x.e; }
    const naOcene = () => L.pozostali(stan, a, u, etap(), ust.odNowa, nieobecni());
    function licz() { ile.textContent = ileMa(u) + '/' + a.length; reszta.disabled = !naOcene().length; }
    const odswiez = () => { w.forEach(x => x.odswiez()); licz(); };
    function pozostali() {
      const kto = naOcene(), n = kto.length, nb = L.brakujace(stan, a, u, etap(), ust.odNowa).length - n;
      okno('Ocenić ' + L.odmiana(n, 'dziecko', 'dzieci', 'dzieci') + ' jako „umie”?', [h('p', {}, kto.map(podpis).join(', ')), nb ? h('p', { class: 'szary' }, 'Pominięte, bo dziś nieobecne: ' + nb + '.') : null], [['Anuluj'], ['Tak, umie', () => {
        const przed = kto.map(d => ({ d: d.id, u: u.id, etap: etap(), ocena: stan.wlasna(d.id, u.id, etap()) }));
        drga(30); dopisz(kto.map(d => ({ typ: 'ocena', dzieckoId: d.id, umiejetnoscId: u.id, ocena: 'umie' }))); odswiez();
        pokazCofnij(L.odmiana(n, 'dziecko', 'dzieci', 'dzieci'), 10000, () => { przywroc(przed); odswiez(); });
      }, 'pri']]);
    }
    function ktoNieobecny() {
      const p = a.map(d => h('label', { class: 'wybor' }, h('input', { type: 'checkbox', value: d.id, checked: nieobecni().includes(d.id) }), h('span', {}, d.numer + '. ' + podpis(d))));
      const o = okno('Kogo dziś nie ma?', [h('p', { class: 'szary' }, 'Zaznaczasz raz na cały dzień.'), p], [['Anuluj'], ['Zapisz', async () => { await ustaw('nieobecni', { data: dzis(), kto: [...o.querySelectorAll('input:checked')].map(x => x.value) }); odswiez(); }, 'pri']]);
    }
    const pin = ikona('pin', 'Przypnij do „Na dziś”', async () => { await ustaw('przypiete', przyp() ? ust.przypiete.filter(x => x !== u.id) : (ust.przypiete || []).concat(u.id)); pin.setAttribute('aria-pressed', String(przyp())); }, { 'aria-pressed': String(przyp()) });
    uklad(u.nazwa, [h('div', { class: 'wsk' }, u.podpowiedz ? h('span', {}, u.podpowiedz) : null,
      u.punkty.length ? h('details', {}, h('summary', {}, 'Co mówi podstawa programowa'), u.punkty.map(p => h('p', { class: 'szary maly' }, PODSTAWA[p][0].toUpperCase() + PODSTAWA[p].slice(1) + '.'))) : null),
      w.map(x => x.e)], { prawo: [ile, pin], dol: [h('button', { class: 'b', onclick: ktoNieobecny }, 'Nieobecni'), reszta] });
    licz();
  }

  // ---------- jedno dziecko ----------
  function ekranDziecka(d) {
    const um = umiejetnosci(), ile = h('span', { class: 'ile' }), czeka = u => stan.czeka(d.id, u.id, etap(), ust.odNowa);
    const licz = () => { ile.textContent = um.filter(u => !czeka(u)).length + '/' + um.length; };
    const grupy = [['Do oceny', um.filter(czeka)], ['Ocenione', um.filter(u => !czeka(u))]];
    const n = stan.notatkiDziecka(d.id), wiersze = [];
    const jeden = u => { const x = { u, e: wiersz(d, u, h('b', {}, u.nazwa), licz, null, przewija('przewDziecko') && nastepny).e }; wiersze.push(x); return x.e; };
    const nastepny = e => { const i = wiersze.findIndex(x => x.e === e), x = wiersze.slice(i + 1).find(y => czeka(y.u)); return x && x.e; };
    uklad(podpis(d), [n.length ? [h('h2', {}, 'Notatki'), n.map(x => h('div', { class: 'notatka' }, h('p', {}, x.tekst), h('div', { class: 'szary maly' }, data(x.czas) + ', ' + RODZAJE[x.rodzajNotatki].toLowerCase() + (x.doOpisu ? ', do opisu' : ''),
        h('button', { class: 'link', onclick: () => okno('Usunąć tę notatkę?', h('p', {}, x.tekst), [['Anuluj'], ['Usuń', async () => { await usunNotatke(x); rysuj(); }, 'zle']]) }, 'Usuń'))))] : null,
      grupy.map(([t, l]) => l.length ? h('section', { class: 'pod' }, h('h2', {}, t), l.map(jeden)) : null)], { prawo: ile, dol: [h('button', { class: 'b', onclick: () => notatka(d) }, 'Dodaj notatkę')] });
    licz();
  }

  // ---------- lista dzieci ----------
  /** Po połączeniu lista przychodzi z komputera i tam się ją zmienia. */
  const zKomputera = () => !!(ust.komputer && ust.sync);
  function ekranListy() {
    if (zKomputera()) return uklad('Dzieci', [h('p', {}, 'Listę zmieniasz na komputerze, w zakładce „Grupa”. Telefon pobierze ją przy następnym połączeniu.'),
      h('ul', { class: 'lista' }, aktywne().map(d => h('li', {}, h('div', { class: 'poz' }, h('span', { class: 'naz' }, d.numer + '. ' + podpis(d))))))]);
    const t = h('textarea', { 'aria-label': 'Lista dzieci', autocapitalize: 'words', placeholder: '1 Ala Zielna\n2 Bartek Wymysłowski', oninput: () => { kolejnosc = undefined; pokaz(); } }), box = h('div', {});
    let kolejnosc;
    function pokaz() {
      const o = LD.odczytaj(t.value, kolejnosc); if (!o.dzieci.length) { box.replaceChildren(); return; }
      box.replaceChildren(h('h2', {}, 'Sprawdź imiona'), h('p', {}, o.dzieci.map(d => d.numer + '. ' + podpis(d)).join(', ')),
        h('button', { class: 'b', onclick: () => { kolejnosc = !o.nazwiskoPierwsze; pokaz(); } }, 'Zamień imię z nazwiskiem'),
        h('button', { class: 'b pri', onclick: async () => {
          const bylo = dzieci.length, w = LD.polacz(dzieci, o.dzieci, id); t.value = ''; await zapiszDzieci(w.dzieci);
          if (!proba && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
          rysuj(); if (!bylo) { history.replaceState(null, '', '#'); glebokosc = 0; rysuj(); }
          else okno('Lista zapisana', [h('p', {}, 'Dodano: ' + w.dodane + '.'), w.brakuje.length ? h('p', {}, 'Na nowej liście nie ma: ' + w.brakuje.map(podpis).join(', ') + '. Te dzieci zostają w aplikacji. Możesz je wypisać poniżej.') : null]);
        } }, 'Zapisz: ' + L.odmiana(o.dzieci.length, 'dziecko', 'dzieci', 'dzieci')));
    }
    const l = dzieci.slice().sort((a, b) => b.aktywne - a.aktywne || a.numer - b.numer);
    uklad('Dzieci', [h('p', {}, 'Wklej listę z dziennika albo wpisz dzieci, każde w nowej linii.'), t, h('p', { class: 'szary maly' }, 'Nazwiska nie są zapisywane, zostaje tylko pierwsza litera.'), box,
      l.length ? [h('h2', {}, 'W grupie: ' + aktywne().length), h('ul', { class: 'lista' }, l.map(d => h('li', {}, h('button', { class: 'poz' + (d.aktywne ? '' : ' ukryta'), onclick: () => edytuj(d) }, h('span', { class: 'naz' }, d.numer + '. ' + podpis(d)), h('span', { class: 'st' }, d.aktywne ? 'Zmień' : 'wypisane')))))] : null]);
  }
  function edytuj(d) {
    const nr = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '99', value: String(d.numer) }), im = h('input', { value: d.imie, maxlength: '30' }), ini = h('input', { value: d.inicjal, maxlength: '1', autocapitalize: 'characters' });
    const zmien = async p => { await zapiszDzieci(dzieci.map(x => x.id === d.id ? { ...x, ...p } : x)); rysuj(); };
    const o = okno('Zmień dane', [h('label', { class: 'pole' }, 'Numer', nr), h('label', { class: 'pole' }, 'Imię', im), h('label', { class: 'pole' }, 'Pierwsza litera nazwiska', ini),
      h('button', { class: 'b zle', onclick: async () => { o.close(); if (d.aktywne && !stan.maWpisy(d.id)) { dzieci = dzieci.filter(x => x.id !== d.id); try { await baza.usun('dzieci', d.id); daj('zmiana'); } catch (e) { klopot(e); } rysuj(); } else zmien({ aktywne: !d.aktywne }); } },
        !d.aktywne ? 'Przywróć do grupy' : stan.maWpisy(d.id) ? 'Wypisz z grupy (oceny zostaną)' : 'Usuń z listy')],
      [['Anuluj'], ['Zapisz', () => { if (!im.value.trim() || !(+nr.value > 0)) return false; zmien({ numer: Math.round(+nr.value), imie: im.value.trim(), inicjal: ini.value.trim().toUpperCase() }); }, 'pri']]);
  }

  // ---------- próba na zmyślonej grupie ----------
  const ZMYSLENI = 'Ala K,Bartek W,Celina M,Dawid Z,Ela P,Filip S,Gabrysia N,Hubert L,Iga R,Janek B,Kalina T,Leon D,Maja C,Natan G,Ola J,Patryk F,Róża H,Staś O,Tola U,Tymek K,Ula M,Wiktor P,Zosia S,Zuza W,Żaneta B';
  async function zacznijProbe() {
    proba = true; localStorage.setItem('proba', '1'); await otworz();
    if (!dzieci.length) await zapiszDzieci(LD.odczytaj(ZMYSLENI.replace(/,/g, '\n'), false).dzieci.map(d => ({ id: id(), ...d, aktywne: true, wystawInformacje: true })));
    idz(''); rysuj();
  }
  function koniecProby() {
    okno('Zakończyć próbę?', h('p', {}, 'Zmyślone dzieci i wszystkie oceny z próby znikną. Prawdziwa grupa, jeśli już jest, pozostaje bez zmian.'), [['Anuluj'], ['Zakończ', async () => {
      proba = false; localStorage.removeItem('proba'); baza.db.close(); baza = null; await B.skasuj(PROBNA); await otworz(); schowajCofnij(); idz(''); rysuj();
    }, 'zle']]);
  }

  // ---------- połączenie z komputerem ----------
  let strumien = null;
  function zamknijAparat() { if (strumien) strumien.getTracks().forEach(t => t.stop()); strumien = null; }
  function ekranTelefonu() {
    const k = ust.komputer, obraz = h('video', { muted: true, playsinline: '' }), aparat = h('div', { class: 'aparat', hidden: true }, obraz, h('button', { class: 'b', onclick: () => { zamknijAparat(); aparat.hidden = true; } }, 'Anuluj'));
    const komunikat = h('p', { class: 'pasek bladsyn', role: 'alert', hidden: true });
    async function skanuj() {
      const nieda = t => { komunikat.textContent = t; komunikat.hidden = false; };
      komunikat.hidden = true;
      if (!('BarcodeDetector' in window)) return nieda('Ta przeglądarka nie odczytuje kodów. Otwórz Zerówkę w Chrome.');
      let st, czytnik;
      try { czytnik = new BarcodeDetector({ formats: ['qr_code'] }); st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
      catch (e) { return nieda('Aparat jest niedostępny. Zezwól Zerówce na aparat i spróbuj jeszcze raz.'); }
      zamknijAparat(); strumien = st; aparat.hidden = false; obraz.srcObject = st;
      try { await obraz.play(); } catch (e) { }
      while (strumien === st) {
        let kody = []; try { kody = await czytnik.detect(obraz); } catch (e) { }
        for (const x of kody) {
          const n = P.rozbierzKod(x.rawValue); if (!n || strumien !== st) continue;
          zamknijAparat();
          if (n.proba !== proba) { aparat.hidden = true; return nieda(n.proba ? 'Komputer pracuje teraz na zmyślonej grupie. Najpierw włącz w ustawieniach „Wypróbuj na zmyślonej grupie”.' : 'To jest kod do prawdziwej grupy. Najpierw zakończ próbę.'); }
          drga(30); syn.blad = ''; await ustaw('komputer', n); rysuj(); return;
        }
        await new Promise(r => setTimeout(r, 150));
      }
    }
    if (!k) return uklad('Połącz z komputerem', [h('ol', {}, h('li', {}, 'Na komputerze otwórz Zerówkę i zakładkę „Telefon”.'), h('li', {}, 'Dotknij przycisku poniżej i skieruj telefon na kod.')), komunikat, h('button', { class: 'b pri', onclick: skanuj }, 'Zeskanuj kod'), aparat]);
    uklad('Komputer', [h('p', { class: 'stansyn' }, opisStanu()), komunikat,
      h('button', { class: 'b pri przysyn', onclick: () => syn.wTle(true) }, ust.sync ? 'Połącz teraz' : 'Połącz'),
      ust.sync ? h('p', { class: 'szary maly' }, 'W domu, gdy komputer jest włączony, otwarta Zerówka łączy się sama.') : h('p', { class: 'szary' }, 'Kod jest zapisany. Jeśli Chrome zapyta o dostęp do urządzeń w sieci lokalnej, wybierz „Zezwól”.'),
      h('h2', {}, 'Gdy to nie działa'),
      h('button', { class: 'b przysyn', onclick: () => syn.przeskok().catch(klopot) }, 'Wyślij na komputer'), h('p', { class: 'szary maly' }, 'Otworzy się na chwilę strona komputera i zaraz wrócisz do aplikacji.'),
      h('button', { class: 'b', onclick: skanuj }, 'Zeskanuj nowy kod'), aparat]);
    pokazStan();
  }
  async function wrocZKomputera() {
    if (!location.hash.startsWith('#odp=')) return;
    const hash = location.hash; history.replaceState({ g: 0 }, '', '#tel'); tu = '#tel'; glebokosc = 0;
    const u = await syn.powrot(hash); rysuj();
    if (u) okno('Oceny są na komputerze', h('p', {}, opisStanu()));
  }

  // ---------- plik z ocenami ----------
  /** Ta sama paczka, którą wysyła synchronizacja, ale ze wszystkimi wpisami. Przed połączeniem z komputerem nie ma jeszcze klucza, więc plik jest zwykłym tekstem. */
  async function zrobPlik() {
    const p = await syn.paczka(true), t = new Date(), z = n => String(n).padStart(2, '0'), tresc = ust.komputer ? await P.zamknij(ust.komputer.klucz, 'telefon', p) : JSON.stringify(p);
    return { ile: p.wpisy.length, plik: new File([tresc], 'zerowka-' + (proba ? 'proba-' : '') + L.dzien(t) + '-' + z(t.getHours()) + z(t.getMinutes()) + '.txt', { type: 'text/plain' }) };
  }
  /** Plik trafia do Pobranych. navigator.share pominięte celowo: na Samsungu Quick Share zgłasza błąd dla pliku z Chrome, a ten sam plik z Pobranych dochodzi. */
  async function wyslijPlik() {
    const { plik, ile } = await zrobPlik(), a = h('a', { href: URL.createObjectURL(plik), download: plik.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    await ustaw('plik', { czas: new Date().toISOString(), ile }); rysuj();
    okno('Plik jest w telefonie', [h('p', {}, h('b', {}, plik.name)), h('p', {}, 'Teraz wyślij go na komputer:'),
      h('ol', {}, h('li', {}, 'Otwórz aplikację Moje pliki, a w niej folder Pobrane.'), h('li', {}, 'Przytrzymaj ten plik i dotknij Udostępnij.'), h('li', {}, 'Wybierz Quick Share, a potem swój komputer.'), ust.komputer ? h('li', {}, 'Na komputerze w Zerówce, w zakładce „Telefon”, kliknij „Wczytaj plik”.') : null),
      h('p', { class: 'szary maly' }, 'Możesz też przenieść plik kablem. Nie wysyłaj go mailem ani komunikatorem.')]);
  }

  // ---------- ustawienia ----------
  const przelacznik = (klucz, napis, opis) => h('label', { class: 'wybor' }, h('input', { type: 'checkbox', checked: klucz.startsWith('przew') ? przewija(klucz) : !!ust[klucz], onchange: async e => { await ustaw(klucz, e.target.checked); } }), h('span', {}, napis, h('small', {}, opis)));
  function ustawienia() {
    const e = L.etapNaDzien(dzis(), terminy()), trwale = h('p', { class: 'szary maly' });
    const wyb = h('select', { onchange: async x => { await ustaw('etap', x.target.value); } }, [['sam', 'Sam według daty (teraz ' + L.ETAP_NAZWA[e] + ')'], ...L.ETAPY.map(x => [x, L.ETAP_NAZWA[x]])].map(([v, n]) => h('option', { value: v, selected: (ust.etap || 'sam') === v }, n)));
    uklad('Ustawienia', [
      h('label', { class: 'pole' }, 'Etap oceniania', wyb),
      h('fieldset', {}, h('legend', {}, 'Lista umiejętności'), [[false, 'Skrócona', '60 najważniejszych'], [true, 'Pełna', '114, cała podstawa programowa']].map(([v, n, o]) => h('label', { class: 'wybor' }, h('input', { type: 'radio', name: 'lista', checked: !!ust.pelna === v, onchange: () => ustaw('pelna', v) }), h('span', {}, n, h('small', {}, o))))),
      h('p', { class: 'szary maly' }, 'Zmiana listy nie usuwa żadnej oceny.'),
      przelacznik('odNowa', 'Oceniam wszystko od nowa', 'Bez tego „umie” z wcześniejszego etapu obowiązuje dalej.'),
      h('fieldset', { id: 'przew' }, h('legend', {}, 'Po ocenie przewijaj samo do następnej'),
        przelacznik('przewDziecko', 'Gdy oceniam jedno dziecko', 'Następne pytanie podjeżdża pod kciuk.'), przelacznik('przewGrupa', 'Gdy oceniam całą grupę', 'Następne dziecko bez oceny podjeżdża pod kciuk. Nieobecne są pomijane.')),
      h('ul', { class: 'lista' }, h('li', {}, h('a', { class: 'poz', href: '#ust/um' }, h('span', { class: 'naz' }, 'Własne i ukryte umiejętności'))), h('li', {}, h('a', { class: 'poz', href: '#lista' }, h('span', { class: 'naz' }, 'Dzieci'), h('span', { class: 'st' }, String(aktywne().length))))),
      h('h2', {}, 'Komputer'), h('ul', { class: 'lista' }, h('li', {}, h('a', { class: 'poz', href: '#tel' }, h('span', { class: 'naz' }, 'Połączenie z komputerem'), h('span', { class: 'st' }, ust.komputer ? 'połączony' : 'Połącz')))),
      h('h2', {}, 'Plik z ocenami'),
      h('p', {}, ust.komputer ? 'Plik przyda się, gdy telefon nie może połączyć się z komputerem. Jest zaszyfrowany i odczyta go tylko Twój komputer.' : 'Plik zawiera imiona i oceny i nie jest zaszyfrowany. Przenieś go na komputer kablem albo przez Quick Share, nie mailem.'),
      h('button', { class: 'b pri', disabled: !stan.ile, onclick: wyslijPlik }, 'Wyślij plik'),
      ust.plik ? h('p', { class: 'szary maly' }, 'Ostatni zapisany plik: ' + new Date(ust.plik.czas).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.') : null,
      h('h2', {}, 'Dane w telefonie'), trwale,
      proba ? h('button', { class: 'b zle', onclick: koniecProby }, 'Zakończ próbę') : [h('button', { class: 'b zle', disabled: !zKomputera() || doWyslania() > 0, onclick: usunDane }, 'Usuń dane z telefonu'), h('p', { class: 'szary maly' }, zKomputera() && !doWyslania() ? 'Wszystkie oceny są na komputerze.' : 'Będzie można usunąć dane, gdy wszystkie oceny znajdą się na komputerze.'), h('button', { class: 'b', onclick: zacznijProbe }, 'Wypróbuj na zmyślonej grupie')]
    ]);
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(t => { trwale.textContent = 'Zapisów: ' + stan.ile + '. ' + (t ? 'Telefon nie usunie ich sam.' : 'Zainstaluj aplikację na ekranie głównym, żeby telefon nie usunął ich sam, gdy zabraknie miejsca.'); });
  }
  function usunDane() {
    okno('Usunąć dane z tego telefonu?', h('p', {}, 'Z telefonu znikną dzieci, oceny i połączenie z komputerem. Na komputerze wszystko zostanie. Nie da się tego cofnąć w telefonie.'), [['Anuluj'], ['Usuń', async () => {
      if (doWyslania()) return;
      baza.db.close(); baza = null; await B.skasuj(PRAWDZIWA); localStorage.clear(); await otworz(); idz(''); rysuj();
    }, 'zle']]);
  }
  function ustawieniaUm() {
    const nazwa = h('input', { maxlength: '45', placeholder: 'Np. Wiąże sznurowadła' }), obszar = h('select', {}, Object.entries(L.OBSZARY).map(([k, n]) => h('option', { value: k }, n)));
    const wsz = L.widoczne(W, ust.wlasne, ust.pelna, []), uk = () => ust.ukryte || [];
    const przycisk = u => {
      const p = h('button', { class: 'poz', onclick: async () => { await ustaw('ukryte', uk().includes(u.id) ? uk().filter(x => x !== u.id) : uk().concat(u.id)); odsw(); } }, h('span', { class: 'naz' }, u.nazwa), h('span', { class: 'st' }));
      const odsw = () => { const s = uk().includes(u.id); p.classList.toggle('ukryta', s); p.lastChild.textContent = s ? 'Pokaż' : 'Ukryj'; };
      odsw(); return h('li', {}, p);
    };
    uklad('Własne i ukryte', [h('h2', {}, 'Dodaj własną'), h('label', { class: 'pole' }, 'Nazwa', nazwa), h('label', { class: 'pole' }, 'Obszar', obszar),
      h('button', { class: 'b pri', onclick: async () => {
        const n = nazwa.value.trim(); if (!n) { nazwa.focus(); return; }
        const w = ust.wlasne || [], nr = 1 + Math.max(0, ...w.map(x => +x.id.slice(1)));
        await ustaw('wlasne', w.concat({ id: 'w' + String(nr).padStart(2, '0'), nazwa: n, obszar: obszar.value, punkty: [], rubryka: L.RUBRYKA_OBSZARU[obszar.value], skrocona: true })); rysuj();
      } }, 'Dodaj'),
      h('h2', {}, 'Ukryj niepotrzebne'), h('p', { class: 'szary' }, 'Oceny ukrytych umiejętności zostają.'),
      Object.entries(L.OBSZARY).map(([o, n]) => { const l = wsz.filter(u => u.obszar === o); return l.length ? [h('h2', {}, n), h('ul', { class: 'lista' }, l.map(przycisk))] : null; })]);
  }

  // ---------- przechodzenie między ekranami ----------
  const miejsca = {}; let tu = location.hash;
  function rysuj() {
    const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/');
    const u = a === 'k' && kazda(b), d = a === 'p' && dzieci.find(x => x.id === b);
    zamknijAparat();
    if (a === 'lista') ekranListy(); else if (a === 'tel') ekranTelefonu(); else if (a === 'ust') { if (b === 'um') ustawieniaUm(); else ustawienia(); }
    else if (!dzieci.length) powitanie();
    else if (u) ekranUmiejetnosci(u); else if (d) ekranDziecka(d); else if (a === 'u') listaUmiejetnosci(); else if (a === 'o' && L.OBSZARY[b]) listaUmiejetnosci(b); else if (a === 'd') wybierzDziecko(); else start();
  }
  history.scrollRestoration = 'manual';
  addEventListener('popstate', e => { glebokosc = (e.state && e.state.g) || 0; });
  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#odp=')) { wrocZKomputera(); return; }
    jedzie = 0; miejsca[tu] = przewiniecie; const nowe = !history.state; if (nowe) { glebokosc++; history.replaceState({ g: glebokosc }, ''); }
    tu = location.hash; schowajCofnij(); document.querySelectorAll('dialog').forEach(x => x.close());
    rysuj(); scrollTo(0, nowe ? 0 : miejsca[tu] || 0); przewiniecie = scrollY;
    const n = $e.querySelector('h1'); if (n) n.focus({ preventScroll: true });
    aktualizuj();
  });
  let przewiniecie = 0; addEventListener('scroll', () => { przewiniecie = scrollY; }, { passive: true });

  // powrót po dłuższej przerwie: mógł zmienić się dzień, etap albo dane w drugim oknie
  let dzienRysunku = dzis();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { zamknijAparat(); document.querySelectorAll('.aparat').forEach(e => { e.hidden = true; }); }
    if (document.hidden || !baza) return;
    if (stare) { stare = false; await wczytaj(); } else if (dzienRysunku === dzis()) return;
    dzienRysunku = dzis(); if (!document.querySelector('dialog')) { const y = scrollY; rysuj(); scrollTo(0, y); }
  });

  // ---------- numer wersji: data wydania i czy jest aktualna ----------
  const STANY = { sprawdzam: 'sprawdzam…', aktualna: '✓ aktualna', pobieram: 'pobieram nową…', bez: 'nie sprawdzono, brak internetu' };
  let stanWersji = 'sprawdzam', sprawdzono = 0;
  function opisWersji() { return 'Wersja: ' + new Date(globalThis.WERSJA.czas).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ', ' + STANY[stanWersji]; }
  function ustawWersje(s) { stanWersji = s; document.querySelectorAll('.wersja').forEach(e => { e.textContent = opisWersji(); }); }
  async function sprawdzWersje() {
    if (!rejestracja || Date.now() - sprawdzono < 60000) return;
    sprawdzono = Date.now(); ustawWersje('sprawdzam');
    try { await rejestracja.update(); ustawWersje(rejestracja.installing || rejestracja.waiting ? 'pobieram' : 'aktualna'); aktualizuj(); }
    catch (e) { sprawdzono = 0; ustawWersje('bez'); }
  }
  addEventListener('online', sprawdzWersje);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sprawdzWersje(); });

  // ---------- nowa wersja aplikacji: przełącza się tylko na ekranie startowym, nigdy w trakcie oceniania ----------
  let rejestracja;
  function aktualizuj() { if (rejestracja && rejestracja.waiting && /^#?$/.test(location.hash) && !document.querySelector('dialog')) rejestracja.waiting.postMessage('przejmij'); }
  function sw() {
    if (!('serviceWorker' in navigator)) return;
    const byl = !!navigator.serviceWorker.controller; let raz = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (byl && !raz) { raz = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
      rejestracja = r; aktualizuj(); sprawdzWersje();
      r.addEventListener('updatefound', () => { const n = r.installing; if (byl) ustawWersje('pobieram');
        n.addEventListener('statechange', () => { if (n.state === 'installed' && byl) aktualizuj(); if (n.state === 'activated' && !byl) ustawWersje('aktualna'); if (n.state === 'redundant' && byl) { sprawdzono = 0; ustawWersje('bez'); } }); });
    }).catch(() => ustawWersje('bez'));
  }

  (async () => {
    try {
      await otworz();
      if ('BroadcastChannel' in window) { kanal = new BroadcastChannel('zerowka'); kanal.onmessage = async () => { stare = true; if (!document.hidden) { stare = false; await wczytaj(); if (!document.querySelector('dialog')) { const y = scrollY; rysuj(); scrollTo(0, y); } } }; }
      if (!history.state) history.replaceState({ g: 0 }, ''); else glebokosc = history.state.g || 0;
      if (location.hash.startsWith('#odp=')) await wrocZKomputera(); else rysuj();
      ['komputer', 'przeskok', 'wyniki'].forEach(k => localStorage.removeItem(k));   // po próbnej aplikacji z etapu 0
      syn.sam();
    } catch (e) {
      $e.replaceChildren(h('main', {}, h('h1', {}, 'Nie można otworzyć ocen'), h('p', {}, 'Zamknij wszystkie okna Zerówki i otwórz ją jeszcze raz. Oceny nie zostały usunięte.'), h('p', { class: 'szary maly' }, String(e && e.message || e))));
    }
    sw();
  })();
})();
