/* Ma Police — sauvegarde locale (IndexedDB). Une police = un enregistrement, écrit en une transaction :
 * jamais à moitié enregistré. Si IndexedDB est indisponible (navigation privée), tout reste en mémoire. */
(function (root) {
  'use strict';
  const DB = 'ma-police', STORE = 'polices', VERSION = 1, FORMAT = 1;
  let dbp = null;
  const memory = new Map();
  let persistent = true;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      let req;
      try { req = indexedDB.open(DB, VERSION); } catch (e) { persistent = false; resolve(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { persistent = false; resolve(null); };
      req.onblocked = () => { persistent = false; resolve(null); };
      setTimeout(() => resolve(null), 4000);
    });
    return dbp;
  }

  function tx(mode, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      if (!db) { persistent = false; const r = fn(null); resolve(r && r.result !== undefined ? r.result : r); return; }
      let out;
      try {
        const t = db.transaction(STORE, mode);
        const s = t.objectStore(STORE);
        out = fn(s);
        t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Enregistrement annulé'));
      } catch (e) { reject(e); }
    }));
  }

  // migration des anciens formats (aucun pour l'instant, mais la porte est prête)
  function upgrade(rec) {
    if (!rec) return rec;
    if (!rec.format) rec.format = FORMAT;
    rec.settings = Object.assign({ weight: 0, slant: 0, spacing: 50 }, rec.settings || {});
    rec.glyphs = rec.glyphs || {};
    return rec;
  }

  const api = {
    get persistent() { return persistent; },
    ready: open,
    async list() {
      const all = await tx('readonly', (s) => (s ? s.getAll() : { result: [...memory.values()] }));
      return (all || []).map(upgrade).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    },
    async get(id) {
      const r = await tx('readonly', (s) => (s ? s.get(id) : { result: memory.get(id) }));
      return upgrade(r || null);
    },
    async put(rec) {
      rec.format = FORMAT; rec.updated = Date.now();
      memory.set(rec.id, rec);
      try { await tx('readwrite', (s) => s && s.put(rec)); } catch (e) { persistent = false; throw e; }
      return rec;
    },
    async remove(id) {
      memory.delete(id);
      await tx('readwrite', (s) => s && s.delete(id));
    },
  };
  root.MPStore = api;
})(typeof self !== 'undefined' ? self : this);
