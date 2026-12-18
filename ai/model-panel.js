// Sections ① « Qui joue ? » et ④ « Mes modèles » : choix du pilote de chaque équipe (humain / IA de base / modèle entraîné), reprise de contrôle (DAgger),
// exercices de placement et gestion des modèles (nom, ★ référence, import ONNX + .json). Les modèles restent dans IndexedDB et ne sont jamais écrasés.
import { loadPolicy, createController } from './policy.js';
import { idbBackend } from './store.js';
import { createRescue, wrapWithRescue, hasRescue, hasHold, baseId, RESCUE_SUFFIX, HOLD_SUFFIX } from './rescue.js';
import { createHold, wrapWithHold } from './hold.js';
import { createTakeover, createButtonEdge } from './dagger.js';
import { SCENARIOS } from './scenarios.js';

// Modèle de référence de la compétition : DAgger s0 (models/comparaison_avec/). Marqué ★ automatiquement s'il est importé et qu'aucun autre ★ n'existe ; jamais retiré ni remplacé.
const REFERENCE_ID = 'ctrl1v1_20261204-005620-s0';
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/', K = { seat: 'robotPushLabAiSeat', opp: 'robotPushLabAiOpp', old: 'robotPushLabAiModelId', rv: 'robotPushLabAiRecov' };
let ortP;
const getOrt = () => ortP || (ortP = import(ORT + 'ort.min.mjs').then((m) => { const o = m.default || m; o.env.wasm.wasmPaths = ORT; o.env.wasm.numThreads = 1; return o; }));
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mount({ arena, parent, listParent, ui, getLevel = () => 5, onChange = () => {}, onPlace = () => {}, isPlaying = () => true }) {
  const db = idbBackend('robotPushLab-models'), policies = new Map(), take = createTakeover(), optBtn = createButtonEdge(9);
  let models = [], seatId = ls.get(K.seat) || '', oppId = ls.get(K.opp) ?? ls.get(K.old) ?? '', seat = null, opp = null, ev = null, badge = '', subs = [];
  const nm = (m) => `${m.ref ? '★ ' : ''}${m.alias || m.id}`, byId = (id) => models.find((m) => m.id === baseId(id)), label = (id) => (id ? (byId(id) ? nm(byId(id)) + (hasRescue(id) ? ' + secours' : '') + (hasHold(id) ? ' + maintien' : '') : id) : 'IA de base');   // « <modèle>+secours » = même modèle + règle de secours (ai/rescue.js), expérimental
  const variantIds = () => models.flatMap((m) => [m.id, m.id + RESCUE_SUFFIX, m.id + HOLD_SUFFIX]);

  parent.innerHTML = `<div class="hint">IA de base = l’IA d’origine du jeu. IA entraînée = un modèle appris sur tes parties (gestion en ④).</div>
    <div class="row"><label>🔵 Mon robot</label><select data-seat></select></div><div class="hint" data-seathint></div>
    <div class="row"><label>🔴 Adversaire</label><select data-opp></select></div>
    <label><input data-rv type="checkbox"> Dégagement renforcé (tous les robots IA)</label>
    <div class="row"><select data-scn>${Object.entries(SCENARIOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button data-place>Placer l’exercice</button></div>
    <div class="hint">Exercice : replace ton robot dans une situation difficile (pendant la partie) pour t’entraîner ou corriger l’IA.</div><div data-st></div>`;
  listParent.innerHTML = '<div class="hint">☑ = inclus au classement (③). ★ = modèle de référence. Le nom affiché est modifiable ; le fichier d’origine n’est jamais touché.</div><div data-list></div><div class="row"><button data-imp>Importer un modèle (.onnx + .json)</button></div><input data-f type="file" accept=".onnx,.json" multiple hidden>';
  const q = (s) => parent.querySelector(s), lq = (s) => listParent.querySelector(s), selS = q('[data-seat]'), selO = q('[data-opp]'), rv = q('[data-rv]'), say = (t) => { q('[data-st]').textContent = t; };
  rv.checked = ls.get(K.rv) !== '0';

  const setBadge = (t, c) => { const k = t + c; if (k !== badge) { badge = k; ui.setBadge(t, c); } };
  const summary = () => ui.setSummary(ev ? 'Évaluation en cours…' : `🔵 ${seatId ? `IA « ${label(seatId)} » + toi (tu reprends à la manette)` : 'toi (manette)'}  ·  🔴 ${oppId ? `IA « ${label(oppId)} »` : `IA de base (niv. ${getLevel()})`}`);
  const refreshSeatBadge = () => (seat ? setBadge('L’IA pilote', 'ai') : setBadge('Moi', ''));

  async function getPolicy(id) {
    id = baseId(id);
    if (policies.has(id)) return policies.get(id);
    const rec = await db.get(id); if (!rec) throw new Error('modèle introuvable : ' + id);
    const meta = JSON.parse(rec.data.json), p = await loadPolicy(rec.data.onnx, meta, await getOrt()); policies.set(id, p); return p;
  }
  const makeCtl = async (id) => { if (!id) return null; const pol = await getPolicy(id), c = createController(pol, { hz: pol.meta.hz || 30 }); const h = hasHold(id) ? wrapWithHold(c, createHold(), { playing: isPlaying }) : c; return hasRescue(id) ? wrapWithRescue(h, createRescue(), { playing: isPlaying }) : h; };

  async function refreshLists() {
    models = (await db.list()).sort((a, b) => (a.created < b.created ? 1 : -1));
    const s0 = models.find((m) => m.id === REFERENCE_ID);
    if (s0 && !models.some((m) => m.ref)) { const r = await db.get(s0.id); if (r) { await db.put({ ...s0, ref: true }, r.data); s0.ref = true; } }
    selS.innerHTML = '<option value="">Moi seul (manette)</option>' + variantIds().map((id) => `<option value="${esc(id)}">🤖 ${esc(label(id))} — l’IA pilote, je corrige</option>`).join('');
    selO.innerHTML = '<option value="">IA de base</option>' + variantIds().map((id) => `<option value="${esc(id)}">🤖 ${esc(label(id))}</option>`).join('');
    if (seatId && !byId(seatId)) seatId = ''; if (oppId && !byId(oppId)) oppId = '';
    selS.value = seatId; selO.value = oppId;
    lq('[data-list]').innerHTML = models.map((m) => `<div class="row" data-m="${esc(m.id)}"><input type="checkbox" data-inc title="Inclure dans « Classer les modèles cochés »"${m.inc === false ? '' : ' checked'}><button data-ref title="Marquer comme référence">${m.ref ? '★' : '☆'}</button><input type="text" data-alias maxlength="40" value="${esc(m.alias || '')}" placeholder="${esc(m.id)}" style="flex:1;min-width:8em"><button data-del title="Retirer ce modèle du navigateur">✕</button>
      <div class="hint" style="width:100%">${esc(m.id)}${m.summary ? ` · R² avancer ${m.summary.r2f?.toFixed(2)} · tourner ${m.summary.r2t?.toFixed(2)} · ${m.summary.sessions ?? '?'} session(s)${m.summary.dagger ? ` dont ${m.summary.dagger} de correction` : ''}` : ''}</div></div>`).join('') || '<div class="hint">Aucun modèle importé.</div>';
    subs.forEach((f) => f(models)); summary();
  }
  async function choose(which, id) {
    try {
      say('Chargement du modèle…');
      const c = await makeCtl(id);
      if (which === 'seat') { seatId = id; seat = c; ls.set(K.seat, id); take.reset(); refreshSeatBadge(); q('[data-seathint]').textContent = id ? 'L’IA pilote ton robot. Bouge un stick ou une gâchette pour reprendre ; lâche tout 1 s (ou appuie sur Options) pour rendre la main. Enregistre en ②.' : ''; }
      else { oppId = id; opp = c; ls.set(K.opp, id); }
      say(id ? `Modèle prêt : ${label(id)}` : ''); onChange(); summary();
    } catch (e) { selS.value = seatId; selO.value = oppId; say('Échec : ' + e.message); }
  }
  selS.onchange = () => { selS.blur(); choose('seat', selS.value); };
  selO.onchange = () => { selO.blur(); choose('opp', selO.value); };
  rv.onchange = () => { rv.blur(); ls.set(K.rv, rv.checked ? '1' : '0'); };
  q('[data-place]').onclick = (e) => { e.target.blur(); const r = onPlace(q('[data-scn]').value); if (r) say(r); };
  q('[data-scn]').onchange = (e) => e.target.blur();

  listParent.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur();
    const row = b.closest('[data-m]'), id = row?.dataset.m, m = byId(id);
    if (b.hasAttribute('data-imp')) lq('[data-f]').click();
    else if (b.hasAttribute('data-ref') && m) { const r = await db.get(id); await db.put({ ...m, ref: !m.ref }, r.data); await refreshLists(); }
    else if (b.hasAttribute('data-del') && m && confirm(`Retirer « ${nm(m)} » du navigateur ? (le fichier exporté n’est pas touché)`)) { await db.remove(id); policies.delete(id); await refreshLists(); if (!byId(seatId)) choose('seat', ''); if (!byId(oppId)) choose('opp', ''); }
  });
  listParent.addEventListener('change', async (e) => {
    if (e.target.matches('[data-inc]')) { const id = e.target.closest('[data-m]').dataset.m, m = byId(id), r = await db.get(id); await db.put({ ...m, inc: e.target.checked }, r.data); await refreshLists(); }
    else if (e.target.matches('[data-alias]')) { const id = e.target.closest('[data-m]').dataset.m, m = byId(id), r = await db.get(id); await db.put({ ...m, alias: e.target.value.trim() }, r.data); await refreshLists(); }
    else if (e.target.matches('[data-f]')) {
      const fs = [...e.target.files], o = fs.find((f) => f.name.endsWith('.onnx')), j = fs.find((f) => f.name.endsWith('.json')); e.target.value = '';
      if (!o || !j) { say('Sélectionne le .onnx ET le .json du même modèle.'); return; }
      try {
        const json = await j.text(), meta = JSON.parse(json); if (meta.kind !== 'ctrl1v1') throw new Error('fichier .json inattendu');
        const ss = meta.dataset?.sessions || [];
        await db.put({ id: meta.name, created: meta.created || new Date().toISOString(), alias: meta.label || '', ref: false, summary: { r2f: meta.metrics?.r2_f, r2t: meta.metrics?.r2_t, sessions: ss.length, dagger: ss.filter((s) => s.dagger).length } }, { onnx: await o.arrayBuffer(), json });
        await refreshLists(); say(`Modèle « ${meta.name} » importé.`);
      } catch (err) { say('Import impossible : ' + err.message); }
    }
  });

  refreshLists().then(async () => { if (seatId) await choose('seat', seatId); if (oppId) await choose('opp', oppId); summary(); });
  const ctlFor = (team) => (ev ? (team === ev.focus ? ev.A : ev.B) : team === 0 ? seat : opp);
  return {
    get recovery() { return rv.checked; },
    get seatModel() { return seatId ? { id: seatId, label: label(seatId) } : null; },
    get oppModel() { return oppId ? { id: oppId, label: label(oppId) } : null; },
    get models() { return models; }, label, subscribe: (f) => { subs.push(f); f(models); },
    drives: (R) => !!ctlFor(R.team),
    cmd: (R, dt, getInputs) => ctlFor(R.team).cmd(R.index, dt, getInputs),
    kind: (team) => (ctlFor(team) ? 'model' : 'base'),
    // Robot « humain » piloté par le modèle jusqu'à reprise : retourne { cmd, human } ou null (= commande manette inchangée).
    seatCmd(R, dt, hc, getInputs) {
      if (ev || !seat) return null;
      if (optBtn()) take.forceModel();
      const human = take.update(dt, hc);
      if (human) { seat.observe(R.index, hc); setBadge('Je pilote', 'human'); return { cmd: hc, human: true, quiet: take.quiet > 0.25 }; }
      setBadge('L’IA pilote', 'ai'); return { cmd: seat.cmd(R.index, dt, getInputs), human: false };
    },
    reset() { for (const c of [seat, opp, ev?.A, ev?.B]) c?.reset(); take.reset(); },
    settle: () => Promise.all([ev?.A, ev?.B, seat, opp].filter(Boolean).map((c) => c.settle())),
    // --- évaluation : A (candidat) contre B, côtés alternés ---
    async prepareEval(aId, bId) { ev = { A: await makeCtl(aId), B: await makeCtl(bId), focus: 0 }; summary(); },
    setEvalControllers(A, B) { ev = { A, B, focus: 0 }; },   // banc headless : contrôleurs construits hors du panneau
    evalErrors() { return { A: ev?.A?.errors || 0, B: ev?.B?.errors || 0, msg: ev?.A?.lastError || ev?.B?.lastError || '' }; },   // erreurs d'inférence avalées pendant l'évaluation
    setEvalTeam(t) { if (ev) { ev.focus = t; ev.A?.reset(); ev.B?.reset(); } },
    endEval() { ev = null; summary(); refreshSeatBadge(); },
  };
}
