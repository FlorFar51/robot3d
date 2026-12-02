// Choix du robot par joueur : préréglages du dépôt (Formula Hockey, Robot A), robots déposés dans robots/ (détectés automatiquement),
// robots importés et nommés par l'utilisateur (bibliothèque IndexedDB), modèle paramétrique.
// Le modèle lu (STEP : plusieurs secondes) est gardé dans IndexedDB.
import * as RI from './robotimport.js';
import * as RIUI from './robotimport-ui.js?v=20261202-lib';

export const DEFAULT = 'formula';
const PRESETS = {
  formula: { label: 'Formula Hockey', file: 'Formula_Hockey.step', ignore: /^(front_rampa v4|fibra_carbono_rampa v2)$/i, opts: { flipFront: true, flipUp: true } },  // « Inverser l'avant » + « Retourner haut / bas » par défaut
  robotA: { label: 'Robot A', file: 'robotA.glb' },
};
export const MASS = 0.454, CACHE_V = 2;
export const LABELS = { ...Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label])), param: 'Modèle paramétrique', custom: 'Robot importé' };
export const IDS = Object.keys(LABELS);
const EXTRA = {};   // id dynamique -> { kind: 'repo' | 'lib', ... }
export const ROBOT_EXT = /\.(step|stp|iges|igs|stl|obj|glb|gltf|ply)$/i;
export const normalize = v => IDS.includes(v) ? v : (v === 'custom' && IDS.includes('lib:legacy') ? 'lib:legacy' : DEFAULT);

// ---- détection des fichiers du dépôt (dossier robots/) ----
const pretty = f => f.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
export const parseListing = html => [...new Set([...String(html).matchAll(/href="([^"?#]+)"/gi)].map(m => { try { return decodeURIComponent(m[1]).split('/').pop(); } catch { return ''; } }).filter(f => ROBOT_EXT.test(f)))];
// manifeste robots/index.json : [{ file, name?, flipFront?, flipUp?, mass?, size?, mtime? }] ; le listing du dossier (serveur local) complète
export function mergeRepo(manifest, listed) {
  const out = new Map();
  for (const e of Array.isArray(manifest) ? manifest : []) if (e && ROBOT_EXT.test(e.file || '')) out.set(e.file, { ...e, name: e.name || pretty(e.file) });
  for (const f of listed || []) if (!out.has(f)) out.set(f, { file: f, name: pretty(f) });
  return [...out.values()];
}
function register(id, label, info) {
  const taken = new Set(Object.values(LABELS)); let l = label, n = 2;
  while (taken.has(l)) l = `${label} (${n++})`;
  if (!IDS.includes(id)) IDS.push(id);
  LABELS[id] = l; EXTRA[id] = info;
}
let initP = null;
export const init = (o = {}) => initP ??= (async () => {
  const f = o.fetchFn || (typeof fetch === 'function' ? fetch : null), get = async (u, json) => { try { const r = await f(u); if (!r.ok) return null; return json ? await r.json() : await r.text(); } catch { return null; } };
  const lib = (await RIUI.migrateLegacy().catch(() => [])) || [];
  if (lib.length) { delete LABELS.custom; const i = IDS.indexOf('custom'); if (i >= 0) IDS.splice(i, 1); }
  if (f) for (const e of mergeRepo(await get('robots/index.json', true), parseListing((await get('robots/')) || '')))
    register('repo:' + encodeURIComponent(e.file), e.name, { kind: 'repo', ...e });
  for (const r of lib) register('lib:' + r.id, r.name, { kind: 'lib', libId: r.id });
  const p = IDS.indexOf('param'); if (p >= 0) IDS.push(...IDS.splice(p, 1));   // « Modèle paramétrique » en dernier
  return IDS.length;
})();

async function stampOf(e) {
  if (e.size || e.mtime) return `${e.size || 0}|${e.mtime || 0}`;
  try { const r = await fetch('robots/' + encodeURI(e.file), { method: 'HEAD' }); return `${r.headers.get('content-length')}|${r.headers.get('last-modified')}`; } catch { return 'x'; }
}
async function fromFile(P, key, id) {
  const hit = await RIUI.kvGet(key); if (hit) return hit;
  const res = await fetch(P.url); if (!res.ok) throw new Error(`${P.url} : HTTP ${res.status}`);
  const raw = await RI.readParts(P.file, await res.arrayBuffer(), RIUI.deps);
  let parts = RI.scaleParts(raw.parts, RI.unitScale(raw.parts, 'auto', raw.unit));
  if (parts.length === 1) parts = RI.splitComponents(parts[0]);
  const roles = RI.detectRoles(parts).roles.map((r, i) => P.ignore?.test(parts[i].name) ? 'ignore' : r);
  const model = { ...RI.buildModel(parts, roles, { upHint: raw.up, name: P.name || id, ...P.opts }), mass: P.mass || MASS };
  await RIUI.kvPut(key, model);
  return model;
}
export async function loadRobot(id) {
  if (id === 'param') return null;
  if (id === 'custom') return RIUI.loadStoredModel();
  const X = EXTRA[id];
  if (X?.kind === 'lib') return RIUI.getLib(X.libId);
  if (X?.kind === 'repo') return fromFile({ url: 'robots/' + encodeURI(X.file), file: X.file, name: X.name, opts: { flipFront: !!X.flipFront, flipUp: !!X.flipUp }, mass: X.mass }, `repo:${X.file}:${CACHE_V}:${await stampOf(X)}:${+!!X.flipFront}${+!!X.flipUp}`, id);
  const P = PRESETS[id];
  return fromFile({ ...P, url: P.file }, `preset:${id}:${CACHE_V}`, id);
}
