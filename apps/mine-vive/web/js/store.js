// Sauvegarde de la troupe dans IndexedDB (repli en mémoire si indisponible).
// Chaque perso porte un numéro de version de format pour les migrations futures.
var Store = (function () {
  var DB = 'minevive', VER = 1, ST = 'persos', FORMAT = 1;
  var mem = {}, dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res) {
      try {
        var rq = indexedDB.open(DB, VER);
        rq.onupgradeneeded = function () {
          var db = rq.result;
          if (!db.objectStoreNames.contains(ST)) db.createObjectStore(ST, { keyPath: 'id' });
        };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { res(null); };
        rq.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      if (!db) return fn(null);
      return new Promise(function (res, rej) {
        var t = db.transaction(ST, mode), s = t.objectStore(ST), out;
        var r = fn(s);
        if (r && 'onsuccess' in r) r.onsuccess = function () { out = r.result; };
        t.oncomplete = function () { res(out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('db')); };
      });
    });
  }
  function valid(p) {
    return p && typeof p.id === 'string' && typeof p.png === 'string' && p.png.indexOf('data:image/png') === 0 &&
      p.joints && typeof p.joints === 'object' && p.w > 0 && p.h > 0;
  }
  return {
    FORMAT: FORMAT,
    all: function () {
      return tx('readonly', function (s) { return s ? s.getAll() : null; }).then(function (list) {
        if (!list) list = Object.keys(mem).map(function (k) { return mem[k]; });
        return list.filter(valid).sort(function (a, b) { return b.created - a.created; });
      }).catch(function () { return []; });
    },
    put: function (p) {
      p.format = FORMAT;
      mem[p.id] = p;
      return tx('readwrite', function (s) { return s ? s.put(p) : null; }).catch(function () {});
    },
    del: function (id) {
      delete mem[id];
      return tx('readwrite', function (s) { return s ? s.delete(id) : null; }).catch(function () {});
    }
  };
})();
