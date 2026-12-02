// Sessions JSONL -> dataset d'entraînement 1v1. Les features viennent de features.js (implémentation unique, jeu et entraînement identiques).
// Anti-fuite : la commande « précédente » en entrée = commande de la ligne précédente du même segment (0 au début), jamais la cible de la ligne.
import { rowToFrame, egoFeatures, FEATURE_NAMES } from './features.js';
import { parseJSONL } from './recorder.js';

const r5 = (v) => Math.round(v * 1e5) / 1e5;

export function buildDataset(texts, names = [], { daggerWeight = 3 } = {}) {
  const d = { schema: 1, kind: 'ctrl1v1', feature_names: FEATURE_NAMES, hz: null, arena: null, X: [], Y: [], w: [], sid: [], sessions: [], skipped: [] };
  texts.forEach((txt, k) => {
    const name = names[k] ?? `session${k}`, { header, rows } = parseJSONL(txt), a = header.arena;
    if (header.mode !== '1v1' || header.schema !== 1) return d.skipped.push({ name, reason: 'mode/schema' });
    if (!d.arena) { d.arena = { width: a.width, length: a.length, unit: a.unit || 1 }; d.hz = header.hz; }
    if (a.width !== d.arena.width || a.length !== d.arena.length || (a.unit || 1) !== d.arena.unit) return d.skipped.push({ name, reason: 'arène différente' });
    let prev = null, n = 0; const wt = header.dagger ? daggerWeight : 1;   // les corrections DAgger pèsent plus (états réellement rencontrés par le modèle)
    for (const row of rows) {
      const f = rowToFrame(row, 2), [me, op] = f.blocks;
      const p = prev && prev.seg === f.seg ? prev : { f: 0, t: 0 };
      prev = { seg: f.seg, f: me.f, t: me.t };
      if (me.ctl !== 0) continue;                       // uniquement les démonstrations humaines
      d.X.push(egoFeatures({ self: { ...me, f: p.f, t: p.t }, opp: op, puck: f.puck, arena: d.arena, team: header.team }).map(r5));
      d.Y.push([me.f, me.t]); d.w.push(wt); d.sid.push(d.sessions.length); n++;
    }
    d.sessions.push({ name, rows: n, team: header.team, dagger: !!header.dagger });
  });
  return d;
}
