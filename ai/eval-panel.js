// Panneau d'évaluation : N matchs automatisés (modèle vs IA de base, côtés alternés, ou contrôle IA vs IA). Historique conservé et exportable.
import { runEvaluation, formatSummary } from './evaluate.js';
import { idbBackend, download } from './store.js';

const yieldUI = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });   // non bridé en onglet masqué

export function mount({ parent, env, model, level = 5, arena, unit = 1 }) {
  const db = idbBackend('robotPushLab-evals'), el = document.createElement('div');
  el.innerHTML = `<div class="row" style="margin-top:6px"><button data-go>Évaluer</button><label>N <input data-n type="number" min="2" max="100" value="10" style="width:44px"></label>
    <label>niv. <input data-l type="number" min="1" max="10" value="${level}" style="width:38px"></label><select data-mode><option value="model">Modèle vs IA</option><option value="control">Contrôle IA vs IA</option></select><button data-h>Historique</button></div>
    <div data-p></div><pre data-r style="margin:4px 0 0;font:11px ui-monospace,monospace;white-space:pre;overflow:auto;max-height:200px" hidden></pre><ul data-hist hidden></ul>`;
  parent.appendChild(el);
  const $ = (s) => el.querySelector(s), go = $('[data-go]'), pr = $('[data-p]'), out = $('[data-r]'), hist = $('[data-hist]');
  let busy = false, stop = false;

  async function renderHist() {
    const l = (await db.list()).sort((a, b) => (a.created < b.created ? 1 : -1));
    hist.innerHTML = l.map((m) => `<li><span>${m.created.slice(5, 16).replace('T', ' ')} · ${m.label} · ${m.W}-${m.D}-${m.L} · ${Math.round(m.score * 100)} %</span><span><button data-x="${m.id}">Exporter</button> <button data-d="${m.id}">✕</button></span></li>`).join('') || '<li>Aucune évaluation</li>';
  }
  async function start() {
    const mode = $('[data-mode]').value, n = +$('[data-n]').value | 0, lvl = +$('[data-l]').value | 0;
    if (mode === 'model' && !model.active) { pr.textContent = 'Choisis d’abord un modèle (IA adverse).'; return; }
    busy = true; stop = false; go.textContent = '■ Annuler'; out.hidden = true;
    try {
      const rep = await runEvaluation({ env, n, mode, level: lvl, arenaL: arena.length, unit, yieldUI, cancelled: () => stop, onProgress: (i, t) => { pr.textContent = `Match ${i}/${t}…`; } });
      if (!rep.n) { pr.textContent = 'Aucun match terminé.'; return; }
      const label = (mode === 'model' ? `${model.info?.id || 'modèle'} vs niv.${lvl}` : `contrôle niv.${lvl}`) + (model.recovery ? ' · dég.renforcé' : ' · dég.classique'), s = rep.summary;
      rep.label = label; rep.model = model.info; rep.recovery = model.recovery; rep.created = new Date().toISOString(); rep.arena = { width: arena.width, length: arena.length };
      out.textContent = label + '\n' + formatSummary(s, mode === 'model' ? ['Modèle', 'IA de base'] : ['Éq. 1', 'Éq. 0']); out.hidden = false; pr.textContent = stop ? 'Annulé (résultats partiels).' : 'Terminé.';
      await db.put({ id: `e_${Date.now().toString(36)}`, created: rep.created, label, W: s.W, D: s.D, L: s.L, score: s.score }, rep);
      renderHist();
    } catch (e) { pr.textContent = 'Évaluation impossible : ' + e.message; }
    busy = false; go.textContent = 'Évaluer';
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur();
    if (b === go) busy ? (stop = true) : start();
    else if (b.dataset.h !== undefined) { hist.hidden = !hist.hidden; if (!hist.hidden) renderHist(); }
    else if (b.dataset.x) { const r = await db.get(b.dataset.x); if (r) download(`rpl-eval-${r.meta.created.slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(r.data, null, 1)); }
    else if (b.dataset.d && confirm('Supprimer cette évaluation ?')) { await db.remove(b.dataset.d); renderHist(); }
  });
  for (const i of el.querySelectorAll('input,select')) i.addEventListener('change', () => i.blur());
}
