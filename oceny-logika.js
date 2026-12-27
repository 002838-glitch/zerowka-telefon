/* Logika ocen, wspólna dla telefonu i okna programu. Bez dostępu do ekranu i pamięci. Test: node testy/oceny.test.js
   Każda ocena to osobny wpis. Obowiązuje najnowszy wpis dla pary dziecko–umiejętność w danym etapie.
   „Umie” z wcześniejszego etapu obowiązuje dalej, dopóki nauczycielka go nie zmieni; wylicza się to przy odczycie. */
(function (glob) {
  'use strict';
  const ETAPY = ['jesien', 'zima', 'wiosna'];
  const ETAP_NAZWA = { jesien: 'jesień', zima: 'zima', wiosna: 'wiosna' }, ETAP_OD = { jesien: 'jesieni', zima: 'zimy', wiosna: 'wiosny' };
  const OCENY = ['umie', 'z_pomoca', 'nie_umie'], OCENA_NAZWA = { umie: 'Umie', z_pomoca: 'Z pomocą', nie_umie: 'Nie umie' };
  const OBSZARY = { S: 'Społeczny', O: 'Osobisty', J: 'Językowy', M: 'Matematyczny', P: 'Przyrodniczy', T: 'Techniczny', C: 'Cyfrowy', A: 'Artystyczny', R: 'Ruchowy' };
  const RUBRYKA_OBSZARU = { S: 'SPO', O: 'EMO', J: 'POZ', M: 'POZ', P: 'POZ', T: 'POZ', C: 'POZ', A: 'ROZ', R: 'FIZ' };   // dla umiejętności własnych

  // ---------- daty: tekst „RRRR-MM-DD” w czasie miejscowym ----------
  const dwa = n => String(n).padStart(2, '0');
  const dzien = d => d.getFullYear() + '-' + dwa(d.getMonth() + 1) + '-' + dwa(d.getDate());
  const zDnia = s => { const [r, m, d] = s.split('-').map(Number); return new Date(r, m - 1, d, 12); };
  /** Domyślne terminy etapów w roku szkolnym, do którego należy ten dzień. */
  function terminy(dz) {
    const r = +dz.slice(0, 4) - (+dz.slice(5, 7) >= 9 ? 0 : 1);
    return { jesien: r + '-11-30', zima: dzien(new Date(r + 1, 2, 0, 12)), wiosna: (r + 1) + '-04-09' };
  }
  function etapNaDzien(dz, t) { t = t || terminy(dz); return ETAPY.find(e => dz <= t[e]) || 'wiosna'; }

  function wolne(r) {   // dni ustawowo wolne; poniedziałek wielkanocny i Boże Ciało liczone od Wielkanocy
    const a = r % 19, b = Math.floor(r / 100), c = r % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    const po = x => dzien(new Date(r, Math.floor(n / 31) - 1, n % 31 + 1 + x, 12));
    return new Set(['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'].map(x => r + '-' + x).concat(po(1), po(60)));
  }
  /** Dni od poniedziałku do piątku, bez świąt, razem z oboma końcami. */
  function dniRobocze(od, doDnia) {
    let n = 0;
    for (const d = zDnia(od); dzien(d) <= doDnia; d.setDate(d.getDate() + 1)) if (d.getDay() % 6 && !wolne(d.getFullYear()).has(dzien(d))) n++;
    return n;
  }

  // ---------- stan wyliczony z wpisów ----------
  const nowszy = (a, b) => a.czas > b.czas || (a.czas === b.czas && a.id > b.id);
  class Stan {
    constructor(wpisy) { this.oceny = new Map(); this.notatki = new Map(); this.usuniete = new Set(); this.znane = new Set(); this.ostatni = ''; (wpisy || []).forEach(w => this.dodaj(w)); }
    get ile() { return this.znane.size; }
    /** Dokłada wpis. Kolejność i powtórzenia nie mają znaczenia. */
    dodaj(w) {
      if (this.znane.has(w.id)) return;
      this.znane.add(w.id); if (w.czas > this.ostatni) this.ostatni = w.czas;
      if (w.typ === 'notatka') { this.notatki.set(w.id, w); return; }
      if (w.notatkaId) { this.usuniete.add(w.notatkaId); return; }
      const k = w.dzieckoId + '|' + w.umiejetnoscId, e = this.oceny.get(k) || {};
      if (!e[w.etap] || nowszy(w, e[w.etap])) { e[w.etap] = w; this.oceny.set(k, e); }
    }
    /** Ocena wystawiona w tym etapie albo null. */
    wlasna(d, u, etap) { const e = this.oceny.get(d + '|' + u), w = e && e[etap]; return w && w.typ === 'ocena' ? w.ocena : null; }
    /** Ocena obowiązująca: {ocena, etap}. etap inny niż pytany – „umie” przeniesione z wcześniejszego. null – nie oceniono. */
    obowiazuje(d, u, etap) {
      for (let i = ETAPY.indexOf(etap); i >= 0; i--) {
        const o = this.wlasna(d, u, ETAPY[i]);
        if (o) return ETAPY[i] === etap || o === 'umie' ? { ocena: o, etap: ETAPY[i] } : null;
      }
      return null;
    }
    /** Czy ta para czeka na ocenę. odNowa – „umie” z wcześniejszego etapu nie wystarcza. */
    czeka(d, u, etap, odNowa) { return odNowa ? !this.wlasna(d, u, etap) : !this.obowiazuje(d, u, etap); }
    notatkiDziecka(d) { return [...this.notatki.values()].filter(n => n.dzieckoId === d && !this.usuniete.has(n.id)).sort((a, b) => nowszy(a, b) ? -1 : 1); }
    maWpisy(d) { for (const k of this.oceny.keys()) if (k.startsWith(d + '|')) return true; return [...this.notatki.values()].some(n => n.dzieckoId === d); }
    /** Czas nowego wpisu, zawsze późniejszy od ostatniego – także gdy ktoś cofnie zegar w telefonie. */
    czas(teraz) { const t = teraz.toISOString(); return t > this.ostatni ? t : new Date(Date.parse(this.ostatni) + 1).toISOString(); }
  }

  // ---------- lista umiejętności ----------
  /** Umiejętności widoczne przy tych ustawieniach. Przełączenie listy zmienia tylko to, co widać. */
  function widoczne(wszystkie, wlasne, pelna, ukryte) {
    const u = new Set(ukryte || []);
    return wszystkie.filter(x => pelna || x.skrocona).concat(wlasne || []).filter(x => !u.has(x.id));
  }
  const brakujace = (stan, dzieci, u, etap, odNowa) => dzieci.filter(d => stan.czeka(d.id, u.id, etap, odNowa));
  /** Dzieci do przycisku „Pozostali: umie”: bez oceny i obecne. */
  const pozostali = (stan, dzieci, u, etap, odNowa, nieobecni) => brakujace(stan, dzieci, u, etap, odNowa).filter(d => !nieobecni.includes(d.id));

  /** „Na dziś”: najwięcej brakujących ocen, z różnych obszarów. Przy remisie najpierw obszar, w którym zrobiono najmniej. */
  function naDzis(stan, dzieci, um, etap, odNowa, ile, pomin) {
    const obszar = {}, l = um.map((u, i) => {
      const brak = brakujace(stan, dzieci, u, etap, odNowa).length, o = obszar[u.obszar] = obszar[u.obszar] || { brak: 0, ile: 0 };
      o.brak += brak; o.ile++; return { u, i, brak };
    }).filter(x => x.brak && !(pomin || []).includes(x.u.id));
    const cz = x => obszar[x.u.obszar].brak / obszar[x.u.obszar].ile;
    l.sort((a, b) => b.brak - a.brak || cz(b) - cz(a) || a.i - b.i);
    const w = [], uzyte = new Set();
    for (const x of l) if (w.length < ile && !uzyte.has(x.u.obszar)) { w.push(x.u.id); uzyte.add(x.u.obszar); }
    for (const x of l) if (w.length < ile && !w.includes(x.u.id)) w.push(x.u.id);   // gdy zostało mniej obszarów niż miejsc
    return w;
  }
  /** Ile umiejętności dziennie wystarczy, żeby zdążyć przed końcem etapu. dni = 0 – termin minął. */
  function tempo(stan, dzieci, um, etap, odNowa, dz, koniec) {
    const zostalo = um.filter(u => brakujace(stan, dzieci, u, etap, odNowa).length).length, dni = dz <= koniec ? dniRobocze(dz, koniec) : 0;
    return { zostalo, dni, dziennie: dni ? Math.ceil(zostalo / dni) : zostalo };
  }

  /** odmiana(5, 'dziecko', 'dzieci', 'dzieci') → „5 dzieci” */
  function odmiana(n, jeden, kilka, wiele) { const d = n % 10, s = n % 100; return n + ' ' + (n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele); }

  const L = { ETAPY, ETAP_NAZWA, ETAP_OD, OCENY, OCENA_NAZWA, OBSZARY, RUBRYKA_OBSZARU, dzien, zDnia, terminy, etapNaDzien, dniRobocze, Stan, widoczne, brakujace, pozostali, naDzis, tempo, odmiana };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else glob.Oceny = L;
})(globalThis);
