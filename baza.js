/* Zapis w telefonie (IndexedDB). Każda zmiana układu danych to nowa pozycja na końcu MIGRACJE; starych nie zmieniaj, bo telefon przechodzi przez nie po kolei. */
(function (glob) {
  'use strict';
  const MIGRACJE = [
    db => { db.createObjectStore('dzieci', { keyPath: 'id' }); db.createObjectStore('wpisy', { keyPath: 'id' }); db.createObjectStore('ustawienia', { keyPath: 'klucz' }); },
    db => { db.createObjectStore('dostarczone', { keyPath: 'id' }); }   // identyfikatory wpisów, które są już na komputerze
  ];
  function otworz(nazwa, migracje) {
    migracje = migracje || MIGRACJE;
    return new Promise((ok, zle) => {
      const q = indexedDB.open(nazwa, migracje.length);
      q.onupgradeneeded = e => { for (let v = e.oldVersion; v < migracje.length; v++) migracje[v](q.result, q.transaction); };
      q.onerror = () => zle(q.error);
      q.onsuccess = () => {
        const db = q.result;
        ok({
          db,
          wszystko: sklep => new Promise((ok2, zle2) => { const r = db.transaction(sklep).objectStore(sklep).getAll(); r.onsuccess = () => ok2(r.result); r.onerror = () => zle2(r.error); }),
          /** Zapis jest gotowy dopiero, gdy telefon potwierdzi zapisanie na stałe (durability: strict). */
          zapisz: (sklep, lista) => new Promise((ok2, zle2) => {
            const t = db.transaction(sklep, 'readwrite', { durability: 'strict' });
            t.oncomplete = () => ok2(); t.onerror = t.onabort = () => zle2(t.error || new Error('zapis przerwany'));
            lista.forEach(x => t.objectStore(sklep).put(x));
          }),
          /** Kilka zmian jednym ruchem: zapisuje się wszystko albo nic. zmiany dostaje sklepy po nazwach. */
          razem: (sklepy, zmiany) => new Promise((ok2, zle2) => {
            const t = db.transaction(sklepy, 'readwrite', { durability: 'strict' });
            t.oncomplete = () => ok2(); t.onerror = t.onabort = () => zle2(t.error || new Error('zapis przerwany'));
            zmiany(Object.fromEntries(sklepy.map(x => [x, t.objectStore(x)])));
          }),
          usun: (sklep, id) => new Promise((ok2, zle2) => { const t = db.transaction(sklep, 'readwrite', { durability: 'strict' }); t.oncomplete = () => ok2(); t.onerror = t.onabort = () => zle2(t.error); t.objectStore(sklep).delete(id); })
        });
      };
    });
  }
  const skasuj = nazwa => new Promise((ok, zle) => { const q = indexedDB.deleteDatabase(nazwa); q.onsuccess = () => ok(); q.onerror = () => zle(q.error); });
  glob.Baza = { MIGRACJE, otworz, skasuj };
})(globalThis);
