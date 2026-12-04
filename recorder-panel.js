// Laboratoire IA : conteneur du panneau (bandeau « qui pilote quoi » + 4 sections) et enregistreur de sessions (section ②).
// Actif seulement si ?airec=1 (mémorisé), en hockey 1v1.
import { createRecorder } from './recorder.js';
import { BLOCKS_1V1 } from './features.js';
import { createStore, idbBackend, download } from './store.js';

const KEY = 'robotPushLabAiRec';
export function isEnabled(search, storage) {
  const p = new URLSearchParams(search).get('airec');
  try { if (p === '1') storage.setItem(KEY, '1'); else if (p === '0') storage.removeItem(KEY); return storage.getItem(KEY) === '1'; } catch { return p === '1'; }
}

const CSS = `#aiRec{position:fixed;left:12px;bottom:12px;z-index:30;width:340px;max-height:86vh;overflow:auto;font:12px/1.35 var(--ui-font,system-ui);color:var(--ink,#1d1d1f);background:var(--sheet,rgba(245,245,247,.92));backdrop-filter:blur(16px);border:1px solid var(--line,#ddd);border-radius:var(--r,14px);padding:8px 10px}
#aiRec button,#aiRec select,#aiRec input[type=number],#aiRec input[type=text]{font:inherit;color:inherit;background:var(--fill,#eee);border:0;border-radius:8px;padding:4px 8px}
#aiRec button{cursor:pointer}#aiRec .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0}#aiRec .on{background:#ff3b30;color:#fff}
#aiRec .aiHd{display:flex;gap:8px;align-items:center}#aiRec .aiHd b{flex:1;font-size:13px}
#aiRec .aiBadge{padding:2px 8px;border-radius:999px;font-weight:600;background:#8e8e93;color:#fff}#aiRec .aiBadge.human{background:#0a84ff}#aiRec .aiBadge.ai{background:#30a14e}
#aiRec .aiSum{margin:4px 0;padding:5px 8px;border-radius:8px;background:var(--fill,#eee)}#aiRec .hint{opacity:.75;margin:2px 0}
#aiRec details{border-top:1px solid var(--line,#ddd);padding:4px 0}#aiRec summary{cursor:pointer;font-weight:600}
#aiRec select{max-width:100%}#aiRec ul{list-style:none;margin:4px 0 0;padding:0;max-height:140px;overflow:auto}#aiRec li{display:flex;gap:6px;align-items:center;justify-content:space-between;padding:2px 0}
#aiRec output{font-variant-numeric:tabular-nums}#aiRec.min .aiBody,#aiRec.min .aiSum{display:none}`;

export function mount({ settings, arena, getFrame, getMeta = () => ({}), hz = 30, blocks = BLOCKS_1V1, extra = [] }) {
  const rec = createRecorder({ hz, blocks, extra }), store = createStore(idbBackend());
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'aiRec';
  el.innerHTML = `<div class="aiHd"><b>Laboratoire IA</b><span class="aiBadge" data-badge>Moi</span><button data-a="min" title="Réduire / agrandir">–</button></div>
    <div class="aiSum" data-sum></div><div class="aiBody">
    <details open><summary>① Qui joue ?</summary><div data-s="1"></div></details>
    <details><summary>② Enregistrer</summary><div data-s="2"><div class="hint" data-hint></div>
      <div class="row"><button data-a="rec">● Enregistrer</button><output data-o="t">0:00</output><output data-o="n">0 éch.</output><button data-a="list">Sessions</button></div><div data-o="msg"></div><ul hidden></ul></div></details>
    <details><summary>③ Évaluer</summary><div data-s="3"></div></details>
    <details><summary>④ Mes modèles</summary><div data-s="4"></div></details></div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), btn = $('[data-a=rec]'), ul = $('ul'), msg = (m) => { $('[data-o=msg]').textContent = m; };
  const sections = { s1: $('[data-s="1"]'), s2: $('[data-s="2"]'), s3: $('[data-s="3"]'), s4: $('[data-s="4"]') };
  let id = null, timer = 0, ckpt = 0;
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const refreshCounters = () => { $('[data-o=t]').textContent = fmt(rec.duration); $('[data-o=n]').textContent = `${rec.samples} éch.`; };
  const plain = Object.fromEntries(Object.entries(settings).filter(([, v]) => ['number', 'boolean', 'string'].includes(typeof v)));
  const refresh = () => { $('[data-hint]').textContent = blocks.length === 4 ? 'Mode 2v2 (Phase 4) : joue normalement ; les 4 robots, le palet, le score et le chrono sont enregistrés. Avec 2 manettes, les deux robots humains servent de démonstration tactique.' : getMeta().dagger ? 'Mode correction : l’IA pilote ; seules les reprises de contrôle à la manette servent à entraîner. Enregistre pendant que tu joues.' : 'Enregistre ce que tu fais avec la manette (démonstrations).'; };

  async function save() { const jsonl = rec.toJSONL(), h = JSON.parse(jsonl.slice(0, jsonl.indexOf('\n'))); await store.put({ id, header: h, jsonl }); }
  async function renderList() {
    const l = await store.list();
    ul.innerHTML = l.map((m) => `<li><span>${m.dagger ? '🛠 ' : ''}${m.created.slice(5, 16).replace('T', ' ')} · ${fmt(m.duration)} · ${m.samples}</span><span><button data-x="${m.id}">Exporter</button> <button data-d="${m.id}">✕</button></span></li>`).join('') || '<li>Aucune session</li>';
  }
  function start() {
    const f = getFrame();
    if (!f || ![0, 2, 3].includes(f.blocks[0].ctl)) { msg('Aucun robot humain à enregistrer.'); return; }
    id = `s_${Date.now().toString(36)}`;
    rec.start({ team: f.team, arena: { width: arena.width, length: arena.length, unit: arena.unit || 1 }, settings: plain, created: new Date().toISOString(), ...getMeta() });
    btn.textContent = '■ Arrêter'; btn.classList.add('on'); msg('Enregistrement… (arrêt auto en fin de match)');
    timer = setInterval(refreshCounters, 250); ckpt = setInterval(() => save().catch(() => {}), 30000);
  }
  async function stop(why = 'Session sauvegardée.') {
    if (!rec.recording) return;
    rec.stop(); clearInterval(timer); clearInterval(ckpt); refreshCounters();
    btn.textContent = '● Enregistrer'; btn.classList.remove('on');
    try { await save(); msg(why); } catch (e) { msg('Échec de la sauvegarde : ' + e.message); }
    renderList();
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur();   // évite qu'Espace/Entrée redéclenche le bouton pendant le jeu
    if (b.dataset.a === 'min') el.classList.toggle('min');
    else if (b.dataset.a === 'rec') rec.recording ? stop() : start();
    else if (b.dataset.a === 'list') { ul.hidden = !ul.hidden; if (!ul.hidden) renderList(); }
    else if (b.dataset.x) { const s = await store.get(b.dataset.x); if (s) download(`rpl-${s.meta.dagger ? 'dagger' : s.meta.mode}-${s.meta.created.slice(0, 19).replace(/[:T]/g, '-')}.jsonl`, s.data); }
    else if (b.dataset.d && confirm('Supprimer cette session ?')) { await store.remove(b.dataset.d); renderList(); }
  });
  addEventListener('pagehide', () => { if (rec.recording) save().catch(() => {}); });
  refresh();
  return {
    sections, refresh,
    get recording() { return rec.recording; },
    tick: (dt, fn) => rec.tick(dt, fn),
    pause(final) { rec.pause(); if (final) stop('Match terminé : session sauvegardée.'); },
    setBadge(text, cls = '') { const b = $('[data-badge]'); b.textContent = text; b.className = 'aiBadge ' + cls; },
    setSummary(text) { $('[data-sum]').textContent = text; },
  };
}
