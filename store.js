// Stockage des sessions : meta (légère, listable) + données (JSONL) séparées. Backend injectable (IndexedDB navigateur, mémoire pour les tests).
export function memoryBackend() {
  const m = new Map();
  return { async put(meta, data) { m.set(meta.id, { meta, data }); }, async get(id) { return m.get(id) || null; },
    async list() { return [...m.values()].map((v) => v.meta); }, async remove(id) { m.delete(id); } };
}

export function idbBackend(name = 'robotPushLab-ai') {
  const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const q = indexedDB.open(name, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('meta', { keyPath: 'id' }); q.result.createObjectStore('data'); };
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  }));
  return {
    async put(meta, data) { const t = (await open()).transaction(['meta', 'data'], 'readwrite'); t.objectStore('meta').put(meta); t.objectStore('data').put(data, meta.id); return done(t); },
    async get(id) { const t = (await open()).transaction(['meta', 'data']); const [meta, data] = await Promise.all([wrap(t.objectStore('meta').get(id)), wrap(t.objectStore('data').get(id))]); return meta ? { meta, data } : null; },
    async list() { return wrap((await open()).transaction('meta').objectStore('meta').getAll()); },
    async remove(id) { const t = (await open()).transaction(['meta', 'data'], 'readwrite'); t.objectStore('meta').delete(id); t.objectStore('data').delete(id); return done(t); },
  };
}

export function createStore(backend) {
  return {
    // put : même id = écrase la même session (points de sauvegarde). Les sessions ne sont jamais fusionnées ni modifiées ailleurs.
    async put({ id, header, jsonl }) {
      const now = new Date().toISOString();
      const old = await backend.get(id);
      const meta = { id, mode: header.mode, schema: header.schema, created: old?.meta.created || now, updated: now, samples: header.samples, duration: header.duration, bytes: jsonl.length, dagger: !!header.dagger };
      await backend.put(meta, jsonl); return meta;
    },
    get: (id) => backend.get(id),
    async list() { return (await backend.list()).sort((a, b) => (a.created < b.created ? 1 : -1)); },
    remove: (id) => backend.remove(id),
  };
}

export function download(filename, text) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }));
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
