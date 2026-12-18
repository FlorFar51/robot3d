// Section ③ « Évaluer » : N matchs automatisés, candidat (A) contre adversaire (B), côtés alternés, mêmes graines pour tous les candidats.
// A et B = IA de base ou n'importe quel modèle (nouveau modèle contre modèle de référence, contrôle IA de base contre IA de base...).
import { withRescue, withHold, baseId, RESCUE_SUFFIX, HOLD_SUFFIX } from './rescue.js';
import { earlyStopRule, runEvaluation, formatSummary, formatRanking } from './evaluate.js';
import { idbBackend, download } from './store.js';

const yieldUI = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });   // non bridé en onglet masqué
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mount({ parent, env, model, level = 5, arena, unit = 1 }) {
  const db = idbBackend('robotPushLab-evals'), el = document.createElement('div');
  el.innerHTML = `<div class="hint">Matchs automatisés, avec 0 joueur humain (réglage « Joueurs humains »). Le candidat A joue contre l’adversaire B, côtés alternés. Avec N ≥ 20 le résultat devient fiable.</div>
    <div class="row"><label>Candidat A</label><select data-a></select></div><div class="row"><label>Adversaire B</label><select data-b></select></div>
    <div class="row"><label>N <input data-n type="number" min="2" max="200" value="20" style="width:48px"></label><label>niv. IA de base <input data-l type="number" min="1" max="10" value="${level}" style="width:40px"></label><label>graine <input data-s type="number" value="1234" style="width:62px"></label></div>
    <div class="row"><button data-go>▶ Lancer</button><button data-rank title="Chaque modèle coché en ④ joue N matchs contre l’adversaire B">Classer les modèles cochés</button><button data-h>Historique</button></div>
    <label class="hint"><input data-rk type="checkbox"> Classement : ajouter aussi chaque modèle avec la règle de secours et avec le maintien (variantes « + secours » et « + maintien », expérimental ; triple le temps)</label>
    <label class="hint">Durée d’un match (s) <input data-dur type="number" min="30" max="300" step="10" value="300" style="width:4.5em"> — 300 = normal ; 120 divise le temps par 2,5 (compare les modèles avec la MÊME durée)</label>
    <label class="hint"><input data-es type="checkbox" checked> Classement : arrêt anticipé (écarte un modèle dès qu’il est clairement derrière le meilleur, après ≥ 8 matchs)</label><div data-p></div>
    <pre data-r style="margin:4px 0 0;font:11px ui-monospace,monospace;white-space:pre;overflow:auto;max-height:260px" hidden></pre><ul data-hist hidden></ul>`;
  parent.appendChild(el);
  const $ = (s) => el.querySelector(s), go = $('[data-go]'), pr = $('[data-p]'), out = $('[data-r]'), hist = $('[data-hist]'), selA = $('[data-a]'), selB = $('[data-b]');
  let busy = false, stop = false;

  model.subscribe((ms) => {
    const a = selA.value, b = selB.value, opts = '<option value="">IA de base</option>' + ms.flatMap((m) => [m.id, m.id + RESCUE_SUFFIX, m.id + HOLD_SUFFIX]).map((id) => `<option value="${esc(id)}">🤖 ${esc(model.label(id))}</option>`).join('');
    selA.innerHTML = selB.innerHTML = opts;
    selA.value = a && ms.some((m) => m.id === baseId(a)) ? a : (ms.find((m) => !m.ref) || ms[0] || {}).id || '';
    selB.value = b && ms.some((m) => m.id === baseId(b)) ? b : (ms.find((m) => m.ref) || {}).id || '';   // adversaire par défaut = modèle ★ (s0), sinon IA de base
  });
  async function renderHist() {
    const l = (await db.list()).sort((a, b) => (a.created < b.created ? 1 : -1));
    hist.innerHTML = l.map((m) => `<li><span>${m.created.slice(5, 16).replace('T', ' ')} · ${esc(m.label)} · ${m.W}-${m.D}-${m.L} · ${Math.round(m.score * 100)} % (N=${m.n})</span><span><button data-x="${m.id}">Exporter</button> <button data-d="${m.id}">✕</button></span></li>`).join('') || '<li>Aucune évaluation</li>';
  }
  const evErr = () => (model.evalErrors ? model.evalErrors() : { A: 0, B: 0, msg: '' });
  let engineFail = false; const dead = () => { const e = evErr(); if (e.A + e.B > 400) engineFail = true; return engineFail; }, ENGINE_MSG = '\n⛔ Le moteur ONNX a échoué (erreur « null function » du WebAssembly) : évaluation arrêtée, résultats INVALIDES. Recharge la page (Ctrl+F5) et relance ; si ça se reproduit, évalue moins de modèles à la suite.';
  const setDur = () => { engineFail = false; const v = +$('[data-dur]').value || 0; if (env.setDuration) env.setDuration(v); return v; };   // tolère un model-panel / main plus ancien
  async function ranking() {   // chaque modèle (≠ B) contre B, mêmes N / niveau / graine : le critère de choix est le résultat en match, pas l'erreur de validation
    const n = +$('[data-n]').value | 0, lvl = +$('[data-l]').value | 0, seed = +$('[data-s]').value | 0, b = selB.value, bases = model.models.filter((m) => m.inc !== false).map((m) => m.id), cands = ($('[data-rk]').checked ? bases.flatMap((id) => [id, withRescue(id), withHold(id)]) : bases).filter((id) => id !== b), rows = [], errs = [], fails = [];
    if (!cands.length) { pr.textContent = 'Aucun modèle coché à classer (cases en ④).'; return; }
    const dur = setDur(); busy = true; stop = false; go.textContent = '■ Annuler'; out.hidden = true;
    try {
      for (const [i, id] of cands.entries()) {
       try {
        if (stop) break; await model.prepareEval(id, b);
        const rep = await runEvaluation({ env, n, level: lvl, seed, arenaL: arena.length, unit, yieldUI, cancelled: () => stop || dead(), shouldStop: (ms) => ($('[data-es]').checked ? earlyStopRule(rows.filter((r) => !r.early).sort((x, y) => y.s.score - x.s.score)[0]?.s)(ms) : false), onProgress: (k, t) => { pr.textContent = `Classement ${i + 1}/${cands.length} · ${model.label(id)} · match ${k}/${t}`; } });
        { const er = evErr(); if (er.A || er.B) errs.push(`${model.label(id)} : candidat ${er.A}, adversaire ${er.B}${er.msg ? ' (' + er.msg.slice(0, 80) + ')' : ''}`); }
        if (engineFail) break;
        if (!rep.n || stop) break;
        const la = model.label(id), lb = model.label(b); rows.push({ label: la, s: rep.summary, early: rep.early });
        Object.assign(rep, { label: `${la} vs ${lb} · niv.${lvl}`, A: { id, label: la }, B: { id: b, label: lb }, inferenceErrors: evErr(), recovery: model.recovery, created: new Date().toISOString(), arena: { width: arena.width, length: arena.length } });
        await db.put({ id: `e_${Date.now().toString(36)}${i}`, created: rep.created, label: rep.label, W: rep.summary.W, D: rep.summary.D, L: rep.summary.L, score: rep.summary.score, n: rep.summary.n }, rep);
       } catch (e) { fails.push(`${model.label(id)} : ${String((e && e.stack) || e).split('\n').slice(0, 2).join(' ').slice(0, 160)}`); model.endEval(); }   // un candidat en erreur n'interrompt plus tout le classement
      }
      if (rows.length) { out.textContent = `Adversaire B : ${model.label(b)}${b ? '' : ` (niv. ${lvl})`}\n` + formatRanking(rows, n) + (errs.length ? '\n⚠ Erreurs d’inférence (résultats NON fiables) : ' + errs.join(' ; ') : '') + (fails.length ? '\n⚠ Candidats en erreur (ignorés) : ' + fails.join(' | ') : '') + (dur && dur < 300 ? `\n(matchs de ${dur} s)` : '') + (engineFail ? ENGINE_MSG : ''); out.hidden = false; }
      pr.textContent = stop ? 'Annulé (classement partiel).' : 'Terminé.'; renderHist();
    } catch (e) { pr.textContent = 'Classement impossible : ' + e.message; }
    model.endEval(); busy = false; go.textContent = '▶ Lancer';
  }
  async function start() {
    const n = +$('[data-n]').value | 0, lvl = +$('[data-l]').value | 0, seed = +$('[data-s]').value | 0, a = selA.value, b = selB.value;
    setDur(); busy = true; stop = false; go.textContent = '■ Annuler'; out.hidden = true;
    try {
      await model.prepareEval(a, b);
      const rep = await runEvaluation({ env, n, level: lvl, seed, arenaL: arena.length, unit, yieldUI, cancelled: () => stop || dead(), onProgress: (i, t) => { pr.textContent = `Match ${i}/${t}…`; } });
      if (!rep.n) { pr.textContent = 'Aucun match terminé.'; return; }
      const la = model.label(a), lb = model.label(b), label = `${la} vs ${lb}` + (a === b && !a ? '' : '') + ` · niv.${lvl} · ${model.recovery ? 'dég.renforcé' : 'dég.classique'}`, s = rep.summary;
      Object.assign(rep, { label, A: { id: a, label: la }, B: { id: b, label: lb }, inferenceErrors: evErr(), recovery: model.recovery, created: new Date().toISOString(), arena: { width: arena.width, length: arena.length } });
      { const er = evErr(); out.textContent = label + '\n' + formatSummary(s, [la, lb]) + (er.A || er.B ? `\n⚠ Erreurs d’inférence : candidat ${er.A}, adversaire ${er.B}${er.msg ? ' (' + er.msg.slice(0, 80) + ')' : ''} — résultats NON fiables.` : '') + (engineFail ? ENGINE_MSG : ''); } out.hidden = false; pr.textContent = stop ? 'Annulé (résultats partiels).' : 'Terminé.';
      await db.put({ id: `e_${Date.now().toString(36)}`, created: rep.created, label, W: s.W, D: s.D, L: s.L, score: s.score, n: s.n }, rep);
      renderHist();
    } catch (e) { pr.textContent = 'Évaluation impossible : ' + e.message; }
    model.endEval(); busy = false; go.textContent = '▶ Lancer';
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur();
    if (b === go) busy ? (stop = true) : start();
    else if (b.dataset.rank !== undefined) { if (!busy) ranking(); }
    else if (b.dataset.h !== undefined) { hist.hidden = !hist.hidden; if (!hist.hidden) renderHist(); }
    else if (b.dataset.x) { const r = await db.get(b.dataset.x); if (r) download(`rpl-eval-${r.meta.created.slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(r.data, null, 1)); }
    else if (b.dataset.d && confirm('Supprimer cette évaluation ?')) { await db.remove(b.dataset.d); renderHist(); }
  });
  for (const i of el.querySelectorAll('input,select')) i.addEventListener('change', () => i.blur());
}
