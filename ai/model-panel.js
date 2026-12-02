// Sélection du contrôleur des robots IA de l'équipe 1 : « IA de base » ou modèle appris (ONNX + .json). Modèles conservés dans IndexedDB, jamais écrasés par un autre nom.
import { loadPolicy, createController } from './policy.js';
import { idbBackend } from './store.js';

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/', SEL = 'robotPushLabAiModelId';
let ortP;
const getOrt = () => ortP || (ortP = import(ORT + 'ort.min.mjs').then((m) => { const o = m.default || m; o.env.wasm.wasmPaths = ORT; o.env.wasm.numThreads = 1; return o; }));

export function mount({ arena, parent = document.body }) {
  const db = idbBackend('robotPushLab-models'), el = document.createElement('div');
  el.innerHTML = '<div class="row" style="margin-top:6px"><span>IA adverse</span><select data-m></select><button data-i>Importer</button><button data-r title="Retirer ce modèle">✕</button><input data-f type="file" accept=".onnx,.json" multiple hidden></div><label><input data-rv type="checkbox"> Dégagement renforcé (tous les robots IA)</label><div data-s></div>';
  parent.appendChild(el);
  const sel = el.querySelector('[data-m]'), file = el.querySelector('[data-f]'), say = (t) => { el.querySelector('[data-s]').textContent = t; };
  const rv = el.querySelector('[data-rv]'); rv.checked = localStorage.getItem('robotPushLabAiRecov') !== '0';
  rv.onchange = () => { rv.blur(); try { localStorage.setItem('robotPushLabAiRecov', rv.checked ? '1' : '0'); } catch {} };
  let ctl = null, team = 1;

  async function refresh(pick) {
    const l = (await db.list()).sort((a, b) => (a.created < b.created ? 1 : -1));
    sel.innerHTML = '<option value="">IA de base</option>' + l.map((m) => `<option value="${m.id}">${m.id}</option>`).join('');
    sel.value = l.some((m) => m.id === pick) ? pick : '';
  }
  async function choose(id) {
    ctl = null;
    try { localStorage.setItem(SEL, id || ''); } catch {}
    if (!id) { say('IA de base'); return; }
    try {
      say('Chargement du modèle…');
      const rec = await db.get(id), meta = JSON.parse(rec.data.json), ort = await getOrt();
      ctl = createController(await loadPolicy(rec.data.onnx, meta, ort), { hz: meta.hz || 30 });
      const a = meta.arena, same = a && Math.abs(a.width - arena.width) < 0.01 * a.width && Math.abs(a.length - arena.length) < 0.01 * a.length;
      say(`Modèle actif (équipe 1)${same ? '' : ' — ⚠ arène différente de celle de l’entraînement'}`);
    } catch (e) { sel.value = ''; say('Échec : ' + e.message); }
  }
  sel.onchange = () => { sel.blur(); choose(sel.value); };
  el.querySelector('[data-i]').onclick = (e) => { e.target.blur(); file.click(); };
  el.querySelector('[data-r]').onclick = async (e) => { e.target.blur(); if (sel.value && confirm('Retirer ce modèle du navigateur ? (le fichier exporté n’est pas touché)')) { await db.remove(sel.value); await refresh(''); choose(''); } };
  file.onchange = async () => {
    const fs = [...file.files], o = fs.find((f) => f.name.endsWith('.onnx')), j = fs.find((f) => f.name.endsWith('.json')); file.value = '';
    if (!o || !j) { say('Sélectionne le .onnx ET le .json du même modèle.'); return; }
    try {
      const json = await j.text(), meta = JSON.parse(json); if (meta.kind !== 'ctrl1v1') throw new Error('fichier .json inattendu');
      await db.put({ id: meta.name, created: meta.created || new Date().toISOString() }, { onnx: await o.arrayBuffer(), json });
      await refresh(meta.name); await choose(meta.name);
    } catch (e) { say('Import impossible : ' + e.message); }
  };
  refresh(localStorage.getItem(SEL) || '').then(() => choose(sel.value));
  return {
    drives: (R) => !!ctl && R.team === team,
    cmd: (R, dt, getInputs) => ctl.cmd(R.index, dt, getInputs),
    setTeam: (t) => { team = t; },            // équipe pilotée par le modèle (1 par défaut ; -1 = aucune)
    reset: () => ctl && ctl.reset(),
    settle: () => (ctl ? ctl.settle() : Promise.resolve()),
    get recovery() { return rv.checked; },
    get active() { return !!ctl; },
    get info() { return sel.value ? { id: sel.value } : null; },
  };
}
