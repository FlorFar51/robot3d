// Sessions JSONL -> dataset d'entraînement 1v1. Les features viennent de features.js (implémentation unique, jeu et entraînement identiques).
// Anti-fuite : la commande « précédente » en entrée = commande de la ligne précédente du même segment (0 au début), jamais la cible de la ligne.
import { rowToFrame, egoFeatures, FEATURE_NAMES } from './features.js';
import { parseJSONL } from './recorder.js';
import { rowWeights, normalizeMean } from './weighting.js';
import { baseCommand, REF_DEFAULTS } from './baseref.js';
import { awrReturns, awrBaseline, awrAdvantage, awrWeight, AWR_DEFAULTS } from './awr.js';

const r5 = (v) => Math.round(v * 1e5) / 1e5;

// Sessions DAgger : la fin d'une correction contient ~1 s de sticks au neutre (le temps que la main revienne à l'IA). Ces lignes ne sont PAS des démonstrations
// (« ne rien faire ») et apprendraient au modèle à rester immobile : on ne garde que les lignes à moins de `pad` lignes d'une commande active.
export const NEUTRAL = 0.15, PAD = 8;   // 8 lignes = 0,27 s à 30 Hz

function trimNeutral(items, pad) {
  const keep = new Array(items.length).fill(false);
  for (let a = 0; a < items.length;) {
    let b = a; while (b + 1 < items.length && items[b + 1].run === items[a].run) b++;
    const n = b - a + 1, d = new Array(n).fill(Infinity);
    for (let i = 0; i < n; i++) d[i] = items[a + i].act ? 0 : (i ? d[i - 1] + 1 : Infinity);
    for (let i = n - 2; i >= 0; i--) d[i] = Math.min(d[i], d[i + 1] + 1);
    for (let i = 0; i < n; i++) keep[a + i] = d[i] <= pad;
    a = b + 1;
  }
  return items.filter((_, i) => keep[i]);
}

// Lignes « poussée contre un obstacle » : le robot est à l'arrêt (< 0,3 × unit/s) alors que le pilote donne un appui franc (|f| > 0,5) pendant au moins 0,5 s.
// Ces cibles n'apprennent rien d'utile (le robot ne bouge pas) et pèsent lourd dans les sessions de reprise de blocage. Option `dropBlocked`.
export const BLOCK_SPEED = 0.3, BLOCK_MIN_ROWS = 15;
export function dropBlockedRuns(items) {
  for (let a = 0; a < items.length;) {
    let b = a; while (b + 1 < items.length && items[b + 1].bl === items[a].bl && items[b + 1].idx === items[b].idx + 1) b++;
    if (items[a].bl && b - a + 1 >= BLOCK_MIN_ROWS) items.splice(a, b - a + 1); else a = b + 1;
  }
  return items;
}

export function buildDataset(texts, names = [], { daggerWeight = 2, trim = true, skipDagger = false, weighting = false, dropBlocked = false, ref = false, exercise = false, mix = null, awr = false } = {}) {
  const d = { schema: 1, kind: 'ctrl1v1', feature_names: FEATURE_NAMES, hz: null, arena: null, X: [], Y: [], w: [], sid: [], src: [], sessions: [], skipped: [] };   // src : 'h' = démonstration humaine, 'r' = état du modèle étiqueté par l'IA de base (option ref)
  const ex = exercise ? (typeof exercise === 'object' ? exercise : {}) : null, exPat = ex ? (ex.pattern instanceof RegExp ? ex.pattern : new RegExp(ex.pattern || 'exo', 'i')) : null;
  const ao = awr ? { ...AWR_DEFAULTS, ...(awr === true ? {} : awr) } : null, awrRows = [], awrModel = [];   // AWR : poids par avantage (remplace `weighting`) ; includeModel : lignes du modèle à avantage positif
  const rf = ref ? { ...REF_DEFAULTS, ...(ref === true ? {} : ref) } : null; if (rf) d.ref = { version: 1, ...rf };
  texts.forEach((txt, k) => {
    const name = names[k] ?? `session${k}`, { header, rows } = parseJSONL(txt), a = header.arena;
    if (header.mode !== '1v1' || header.schema !== 1) return d.skipped.push({ name, reason: 'mode/schema' });
    if (skipDagger && header.dagger) return d.skipped.push({ name, reason: 'corrections DAgger exclues (--no-dagger)' });
    if (!d.arena) { d.arena = { width: a.width, length: a.length, unit: a.unit || 1 }; d.hz = header.hz; }
    if (a.width !== d.arena.width || a.length !== d.arena.length || (a.unit || 1) !== d.arena.unit) return d.skipped.push({ name, reason: 'arène différente' });
    const isEx = !!(exPat && exPat.test(name));   // session d'exercice piloté : démonstrations propres, poids fixé globalement (voir plus bas)
    // Pondération optionnelle (futur autorisé pour le POIDS seulement ; X est calculé comme avant, sans le futur).
    const aw = ao && !isEx ? awrReturns(rows.map((r) => { const f = rowToFrame(r, 2); return { seg: f.seg, puck: f.puck, self: f.blocks[0] }; }), { team: header.team, arena: d.arena, hz: header.hz, ...ao }) : null;
    const wopt = weighting && !isEx && !ao ? (weighting === true ? {} : weighting) : null, frames = wopt ? rows.map((r) => { const f = rowToFrame(r, 2); return { seg: f.seg, puck: f.puck, self: f.blocks[0] }; }) : null;
    const mw = wopt ? rowWeights(frames, { team: header.team, arena: d.arena, hz: header.hz, ...wopt }) : null;
    if (mw && !d.weighting) d.weighting = { version: 1, ...mw.params };
    let prev = null, last = -2, run = -1; const items = [], refItems = [], wt = isEx ? 1 : header.dagger ? daggerWeight : 1;   // les corrections DAgger pèsent plus (états réellement rencontrés par le modèle)
    rows.forEach((row, idx) => {
      const f = rowToFrame(row, 2), [me, op] = f.blocks;
      const p = prev && prev.seg === f.seg ? prev : { f: 0, t: 0 };
      prev = { seg: f.seg, f: me.f, t: me.t };
      if (rf && me.ctl === 2 && (rf.mode === 'all' || Math.hypot(me.vx, me.vz) < rf.slowSpeed * (d.arena.unit || 1)) && Math.hypot(f.puck.x - me.x, f.puck.z - me.z) > rf.minDist * 1.3 * (d.arena.unit || 1)) refItems.push({ x: egoFeatures({ self: { ...me, f: p.f, t: p.t }, opp: op, puck: f.puck, arena: d.arena, team: header.team }).map(r5), y: baseCommand({ self: me, puck: f.puck, arena: d.arena, team: header.team, level: rf.level }).map(r5) });
      if (isEx && ex.noBack !== false && me.f > 0.15) { d.exDropped = (d.exDropped || 0) + 1; return; }   // exercices pilotés : jamais de recul (on apprend à TOURNER vers le palet, pas à reculer vers lui)
      if (aw && ao.includeModel && me.ctl === 2) awrModel.push({ x: egoFeatures({ self: { ...me, f: p.f, t: p.t }, opp: op, puck: f.puck, arena: d.arena, team: header.team }).map(r5), y: [me.f, me.t].map(r5), G: aw.G[idx], bin: aw.bin[idx], sid: d.sessions.length });
      if (me.ctl !== 0) return;                       // uniquement les démonstrations humaines (ctl 2 = modèle, 3 = main en train de revenir à l'IA)
      if (last !== idx - 1) run++; last = idx;
      items.push({ run, act: Math.max(Math.abs(me.f), Math.abs(me.t)) >= NEUTRAL, x: egoFeatures({ self: { ...me, f: p.f, t: p.t }, opp: op, puck: f.puck, arena: d.arena, team: header.team }).map(r5), y: [me.f, me.t], G: aw ? aw.G[idx] : 0, bin: aw ? aw.bin[idx] : 0, m: mw ? mw.w[idx] : 1, bl: Math.hypot(me.vx, me.vz) < BLOCK_SPEED * (d.arena.unit || 1) && Math.abs(me.f) > 0.5, idx });
    });
    if (dropBlocked) dropBlockedRuns(items);
    const kept = header.dagger && trim ? trimNeutral(items, PAD) : items, nf = (l) => (l.length ? l.filter((i) => !i.act).length / l.length : 0);
    const mult = mw ? normalizeMean(kept.map((i) => i.m)) : null;   // moyenne 1 par session : le poids ×daggerWeight de la session est conservé
    kept.forEach((i, k) => { d.X.push(i.x); d.Y.push(i.y); d.w.push(+(wt * (mult ? mult[k] : 1)).toFixed(4)); d.sid.push(d.sessions.length); d.src.push(isEx ? 'e' : 'h'); if (aw) awrRows.push({ di: d.X.length - 1, sid: d.sessions.length, G: i.G, bin: i.bin }); });
    for (const i of refItems) { d.X.push(i.x); d.Y.push(i.y); d.w.push(rf.weight); d.sid.push(d.sessions.length); d.src.push('r'); }   // états sans démonstration : l'IA de base sert de référence, à poids faible
    const ws = mult ? { min: +Math.min(...mult).toFixed(2), max: +Math.max(...mult).toFixed(2), boosted: mult.filter((v) => v > 1.25).length, reduced: mult.filter((v) => v < 0.8).length, ...mw.info } : undefined;
    d.sessions.push({ weights: ws, refRows: refItems.length, name, rows: kept.length, team: header.team, dagger: !!header.dagger, neutralBefore: +nf(items).toFixed(3), neutralAfter: +nf(kept).toFixed(3), trimmed: items.length - kept.length });
  });
  // Exercices pilotés : on fixe leur PART de la perte (share, recommandé) ou un multiplicateur brut (mult). Un multiplicateur ×100/×1000 donnerait à quelques milliers de lignes
  // presque toute la perte (le modèle oublierait le reste) ; `share` obtient le même effet « très fort » de façon contrôlée. Poids effectif enregistré dans d.exercise.
  if (ex && !mix) {
    let we = 0, wo = 0, ne = 0; d.w.forEach((v, i) => { if (d.src[i] === 'e') { we += v; ne++; } else wo += v; });
    if (ne) {
      const share = ex.share ?? 0.1, f = ex.mult ?? (share / (1 - share)) * wo / we;
      d.w = d.w.map((v, i) => (d.src[i] === 'e' ? +(v * f).toFixed(4) : v));
      d.exercise = { version: 1, rows: ne, mult: +f.toFixed(2), share: +(f * we / (f * we + wo)).toFixed(3), requested: ex.mult !== undefined ? { mult: ex.mult } : { share }, droppedBack: d.exDropped || 0 };
    }
  }
  if (ao && (awrRows.length || awrModel.length)) {   // poids AWR : exp(avantage / écart-type), moyenne de session conservée ; lignes du modèle à avantage positif ajoutées (src 'm')
    const base = awrBaseline([...awrRows, ...awrModel]), before = {}, after = {}; let up = 0, down = 0;
    for (const e of awrRows) { const w0 = d.w[e.di], k = awrWeight(awrAdvantage(e, base), base, ao); before[e.sid] = (before[e.sid] || 0) + w0; d.w[e.di] = w0 * k; after[e.sid] = (after[e.sid] || 0) + w0 * k; }
    for (const e of awrRows) { d.w[e.di] = +(d.w[e.di] * before[e.sid] / after[e.sid]).toFixed(4); if (d.w[e.di] > 1.25 * (before[e.sid] / awrRows.filter((q) => q.sid === e.sid).length)) up++; else if (d.w[e.di] < 0.8 * (before[e.sid] / awrRows.filter((q) => q.sid === e.sid).length)) down++; }
    let added = 0; for (const e of awrModel) { const A = awrAdvantage(e, base); if (A > ao.modelMinAdv * base.std && Math.max(Math.abs(e.y[0]), Math.abs(e.y[1])) >= ao.modelMinCmd) {   // jamais une commande neutre : on n'apprend pas à attendre
       d.X.push(e.x); d.Y.push(e.y); d.w.push(+(ao.modelWeight * awrWeight(A, base, ao)).toFixed(4)); d.sid.push(e.sid); d.src.push('m'); added++; } }
    d.awr = { version: 1, ...ao, humanRows: awrRows.length, boosted: up, reduced: down, modelRowsSeen: awrModel.length, modelRowsAdded: added };
  }
  // Composition du jeu de données : part de la perte de chaque groupe (démos humaines / corrections DAgger / exercices pilotés). Les lignes de référence IA de base ('r') ne sont pas touchées.
  // Cause trouvée sur le candidat 224255 : 24 % démos, 46 % DAgger, 30 % exercices -> le modèle apprend surtout des manœuvres de reprise et des gestes isolés.
  if (mix) {
    const grp = (i) => (d.src[i] === 'e' ? 'exo' : d.src[i] === 'h' ? (d.sessions[d.sid[i]].dagger ? 'dagger' : 'demo') : null), W = { demo: 0, dagger: 0, exo: 0 };
    d.w.forEach((v, i) => { const g = grp(i); if (g) W[g] += v; });
    const T = Object.values(W).reduce((a, b) => a + b, 0), present = Object.keys(W).filter((g) => W[g] > 0 && (mix[g] ?? 0) > 0), S = present.reduce((a, g) => a + mix[g], 0);
    const f = Object.fromEntries(present.map((g) => [g, (mix[g] / S) * T / W[g]]));
    d.w = d.w.map((v, i) => { const g = grp(i); return g && f[g] ? +(v * f[g]).toFixed(4) : v; });
    d.mix = { version: 1, requested: mix, factors: Object.fromEntries(present.map((g) => [g, +f[g].toFixed(3)])), rows: Object.fromEntries(['demo', 'dagger', 'exo'].map((g) => [g, d.w.filter((_, i) => grp(i) === g).length])) };
  }
  return d;
}
