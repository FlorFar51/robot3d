// Choix du robot par joueur : préréglages du dépôt (Formula Hockey, Robot A), modèle paramétrique, robot importé par l'utilisateur.
// Le préréglage est lu une fois (STEP : plusieurs secondes) puis gardé dans IndexedDB.
import * as RI from './robotimport.js';
import * as RIUI from './robotimport-ui.js?v=20261201-robots-v1';

export const DEFAULT = 'formula';
const PRESETS = {
  formula: { label: 'Formula Hockey', file: 'Formula_Hockey.step', ignore: /^(front_rampa v4|fibra_carbono_rampa v2)$/i, opts: { flipFront: true, flipUp: true } },  // « Inverser l'avant » + « Retourner haut / bas » : orientation correcte par défaut  // rampes exclues ; le reste suit la détection automatique
  robotA: { label: 'Robot A', file: 'robotA.glb' },
};
export const MASS = 0.454, CACHE_V = 2;   // 2 : Formula Hockey avec avant inversé + retourné (invalide le cache IndexedDB v1)
export const LABELS = { ...Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label])), param: 'Modèle paramétrique', custom: 'Robot importé' };
export const IDS = Object.keys(LABELS);
export const normalize = v => IDS.includes(v) ? v : DEFAULT;

export async function loadRobot(id) {
  if (id === 'param') return null;
  if (id === 'custom') return RIUI.loadStoredModel();
  const P = PRESETS[id], key = `preset:${id}:${CACHE_V}`, hit = await RIUI.kvGet(key);
  if (hit) return hit;
  const res = await fetch(P.file); if (!res.ok) throw new Error(`${P.file} : HTTP ${res.status}`);
  const raw = await RI.readParts(P.file, await res.arrayBuffer(), RIUI.deps);
  let parts = RI.scaleParts(raw.parts, RI.unitScale(raw.parts, 'auto', raw.unit));
  if (parts.length === 1) parts = RI.splitComponents(parts[0]);
  const roles = RI.detectRoles(parts).roles.map((r, i) => P.ignore?.test(parts[i].name) ? 'ignore' : r);
  const model = { ...RI.buildModel(parts, roles, { upHint: raw.up, name: id, ...P.opts }), mass: MASS };
  await RIUI.kvPut(key, model);
  return model;
}
