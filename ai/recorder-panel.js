// Panneau d'enregistrement minimal (Phase 1). Actif seulement si ?airec=1 (mémorisé), en hockey 1v1 avec un joueur humain.
import { createRecorder } from './recorder.js';
import { createStore, idbBackend, download } from './store.js';

const KEY = 'robotPushLabAiRec';
export function isEnabled(search, storage) {
  const p = new URLSearchParams(search).get('airec');
  try { if (p === '1') storage.setItem(KEY, '1'); else if (p === '0') storage.removeItem(KEY); return storage.getItem(KEY) === '1'; } catch { return p === '1'; }
}

const CSS = `#aiRec{position:fixed;left:12px;bottom:12px;z-index:30;font:12px var(--ui-font,system-ui);color:var(--ink,#1d1d1f);background:var(--sheet,rgba(245,245,247,.85));backdrop-filter:blur(16px);border:1px solid var(--line,#ddd);border-radius:var(--r,14px);padding:8px 10px;max-width:320px}
#aiRec button{font:inherit;color:inherit;background:var(--fill,#eee);border:0;border-radius:8px;padding:4px 10px;cursor:pointer}
#aiRec .row{display:flex;gap:8px;align-items:center}#aiRec .on{background:#ff3b30;color:#fff}#aiRec output{font-variant-numeric:tabular-nums}
#aiRec ul{list-style:none;margin:6px 0 0;padding:0;max-height:160px;overflow:auto}#aiRec li{display:flex;gap:6px;align-items:center;justify-content:space-between;padding:2px 0}`;

export function mount({ settings, arena, getFrame, hz = 30 }) {
  const rec = createRecorder({ hz }), store = createStore(idbBackend());
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'aiRec';
  el.innerHTML = '<div class="row"><button data-a="rec">● Enregistrer</button><output data-o="t">0:00</output><output data-o="n">0</output><button data-a="list">Sessions</button></div><div data-o="msg"></div><ul hidden></ul>';
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), btn = $('[data-a=rec]'), ul = $('ul'), msg = (m) => { $('[data-o=msg]').textContent = m; };
  let id = null, timer = 0, ckpt = 0;
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const refresh = () => { $('[data-o=t]').textContent = fmt(rec.duration); $('[data-o=n]').textContent = `${rec.samples} éch.`; };
  const plain = Object.fromEntries(Object.entries(settings).filter(([, v]) => ['number', 'boolean', 'string'].includes(typeof v)));

  async function save() { const jsonl = rec.toJSONL(), h = JSON.parse(jsonl.slice(0, jsonl.indexOf('\n'))); await store.put({ id, header: h, jsonl }); }
  async function renderList() {
    const l = await store.list();
    ul.innerHTML = l.map((m) => `<li><span>${m.created.slice(5, 16).replace('T', ' ')} · ${fmt(m.duration)} · ${m.samples}</span><span><button data-x="${m.id}">Exporter</button> <button data-d="${m.id}">✕</button></span></li>`).join('') || '<li>Aucune session</li>';
  }
  function start() {
    const f = getFrame();
    if (!f || f.blocks[0].ctl !== 0) { msg('Aucun robot humain à enregistrer.'); return; }
    id = `s_${Date.now().toString(36)}`;
    rec.start({ team: f.team, arena: { width: arena.width, length: arena.length, unit: arena.unit || 1 }, settings: plain, created: new Date().toISOString() });
    btn.textContent = '■ Arrêter'; btn.classList.add('on'); msg('Enregistrement… (arrêt auto en fin de match)');
    timer = setInterval(refresh, 250); ckpt = setInterval(() => save().catch(() => {}), 30000);
  }
  async function stop(why = 'Session sauvegardée.') {
    if (!rec.recording) return;
    rec.stop(); clearInterval(timer); clearInterval(ckpt); refresh();
    btn.textContent = '● Enregistrer'; btn.classList.remove('on');
    try { await save(); msg(why); } catch (e) { msg('Échec de la sauvegarde : ' + e.message); }
    renderList();
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur();   // évite qu'Espace/Entrée redéclenche le bouton pendant le jeu
    if (b.dataset.a === 'rec') rec.recording ? stop() : start();
    else if (b.dataset.a === 'list') { ul.hidden = !ul.hidden; if (!ul.hidden) renderList(); }
    else if (b.dataset.x) { const s = await store.get(b.dataset.x); if (s) download(`rpl-${s.meta.mode}-${s.meta.created.slice(0, 19).replace(/[:T]/g, '-')}.jsonl`, s.data); }
    else if (b.dataset.d && confirm('Supprimer cette session ?')) { await store.remove(b.dataset.d); renderList(); }
  });
  addEventListener('pagehide', () => { if (rec.recording) save().catch(() => {}); });
  return {
    get recording() { return rec.recording; },
    tick: (dt, fn) => rec.tick(dt, fn),
    pause(final) { rec.pause(); if (final) stop('Match terminé : session sauvegardée.'); },
  };
}
