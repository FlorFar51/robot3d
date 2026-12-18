// Démarre le vrai main.js sous Node (jsdom pour le DOM, rendu factice) et retourne l'environnement d'évaluation du jeu.
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);

export async function boot({ root = new URL('../', import.meta.url), recovery = true, query = '' } = {}) {
  // mêmes réglages que dans le navigateur : colle ici la partie « ?... » de l'adresse du jeu (réglages, robots) ; par défaut 1v1 sans joueur humain
  const qp = new URLSearchParams({ airec: '1', mode: 'hockey', humanPlayers: '0', teamSize: '1' }); for (const [k, v] of new URLSearchParams(String(query).replace(/^\?/, ''))) qp.set(k, v); qp.set('mode', 'hockey');
  const html = fs.readFileSync(new URL('index.html', root), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/?' + qp.toString(), pretendToBeVisual: true }), w = dom.window;
  const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  for (const k of ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'DOMParser', 'URL', 'Blob', 'FileReader']) if (w[k] !== undefined) set(k, w[k]);
  set('window', Object.assign(w, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} }), requestAnimationFrame: () => 0, cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, ResizeObserver: class { observe() {} disconnect() {} } }));
  set('requestAnimationFrame', (cb) => (globalThis.__rpl ? 0 : setTimeout(() => cb(performance.now()), 5)));   // quelques images pour monter le panneau IA, puis plus rien
  for (const k of ['matchMedia', 'cancelAnimationFrame', 'devicePixelRatio', 'innerWidth', 'innerHeight', 'ResizeObserver']) set(k, w[k]);
  for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) set(k, w[k].bind(w));
  // fetch : les chemins relatifs sont lus dans le dépôt (robots STEP, etc.) ; le reste passe par le vrai fetch
  const realFetch = globalThis.fetch;
  set('fetch', async (url, opts) => {
    const u = String(url); if (/^https?:/.test(u)) return realFetch(url, opts);
    try { const buf = fs.readFileSync(new URL(decodeURIComponent(u.split('?')[0]), root)); return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), text: async () => buf.toString('utf8'), json: async () => JSON.parse(buf.toString('utf8')) }; }
    catch { return { ok: false, status: 404, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }; }
  });
  // lecteur STEP : la balise <script> du CDN est remplacée par le paquet npm occt-import-js (mêmes résultats)
  const head = w.document.head, realAppend = head.append.bind(head);
  head.append = (...els) => { for (const el of els) { if (el.tagName === 'SCRIPT' && /occt-import-js/.test(el.src)) { const dist = fileURLToPath(new URL('node_modules/occt-import-js/dist/', import.meta.url)); globalThis.occtimportjs = (o) => require('occt-import-js')({ ...o, locateFile: (n) => dist + n }); setTimeout(() => el.onload && el.onload(), 0); } else realAppend(el); } };
  set('navigator', Object.assign(w.navigator, { getGamepads: () => [] }));
  w.localStorage.setItem('robotPushLabAiRecov', recovery ? '1' : '0');   // « dégagement renforcé » (même réglage que le panneau)
  globalThis.__RPL_HEADLESS = true;
  await import(new URL('main.js', root).href);
  for (let i = 0; i < 100 && !globalThis.__rpl; i++) await new Promise((r) => setTimeout(r, 20));   // le panneau IA se monte au premier tick
  if (!globalThis.__rpl) throw new Error('environnement d’évaluation introuvable (le panneau IA ne s’est pas monté)');
  return globalThis.__rpl;
}
