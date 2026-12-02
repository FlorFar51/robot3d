// Interface d'import de robot (fenêtre de configuration) et stockage du modèle dans IndexedDB.
import * as RI from './robotimport.js';

const LOADERS = 'https://esm.sh/three@0.181.1/examples/jsm/loaders/', OCCT = 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/';
let occtPromise = null;
export const deps = {
  loader: async n => (await import(`${LOADERS}${n}.js`))[n],
  occt: () => occtPromise ??= new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = `${OCCT}occt-import-js.js`;
    s.onload = () => globalThis.occtimportjs({ locateFile: n => OCCT + n }).then(ok, ko);
    s.onerror = () => ko(new Error('Lecteur STEP indisponible (réseau)')); document.head.append(s);
  }),
};

// ---- stockage : un seul modèle, clé « robotModel » ----
const idb = () => new Promise((ok, ko) => { if (!globalThis.indexedDB) return ok(null); const r = indexedDB.open('robotpushlab', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const run = async (mode, fn) => { const db = await idb(); if (!db) return null; return new Promise((ok, ko) => { const tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(req.result ?? null); tx.onerror = () => ko(tx.error); }); };
export const loadStoredModel = () => run('readonly', st => st.get('robotModel')).catch(() => null);
export const storeModel = m => run('readwrite', st => st.put(m, 'robotModel'));
export const kvGet = k => run('readonly', st => st.get(k)).catch(() => null);
export const kvPut = (k, v) => run('readwrite', st => st.put(v, k)).catch(() => null);
export const clearStoredModel = () => run('readwrite', st => st.delete('robotModel'));
// ---- bibliothèque : plusieurs robots nommés (robotLib:index + robotLib:<id>) ----
const kvDel = k => run('readwrite', st => st.delete(k)).catch(() => null);
export const listLib = async () => (await kvGet('robotLib:index')) || [];
export const getLib = id => kvGet('robotLib:' + id);
export async function saveLib(model, name, id = 'r' + Date.now().toString(36)) {
  await kvPut('robotLib:' + id, model);
  const l = await listLib(), i = l.findIndex(x => x.id === id), e = { id, name, created: i >= 0 ? l[i].created : new Date().toISOString() };
  i >= 0 ? (l[i] = e) : l.push(e); await kvPut('robotLib:index', l); return id;
}
export async function renameLib(id, name) { const l = await listLib(), e = l.find(x => x.id === id); if (e) { e.name = name; await kvPut('robotLib:index', l); } }
export async function deleteLib(id) { await kvPut('robotLib:index', (await listLib()).filter(x => x.id !== id)); await kvDel('robotLib:' + id); if (id === 'legacy') await clearStoredModel(); }
export async function migrateLegacy() {   // l'ancien robot importé unique devient le premier robot de la bibliothèque
  const l = await listLib(); if (l.length) return l;
  const m = await loadStoredModel(); if (!m) return l;
  await saveLib(m, m.name || 'Robot importé', 'legacy'); return listLib();
}

// ---- interface ----
// Carte « Robot importé » : zone de dépôt, résumé du robot actif, puis éditeur (aperçu, réglages, pièces) après lecture d'un fichier.
// Même logique qu'avant (RI.readParts → unitScale → detectRoles → buildModel → modelCheck) ; seul l'habillage change (classes .imp* dans style.css).
const ROLES = [['wheel', 'Roue'], ['chassis', 'Châssis'], ['ignore', 'Ignorer']], UNITS = [['auto', 'Auto'], ['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'pouce']];
const mm = v => (v * 1000).toFixed(0), FORMATS = 'STEP · IGES · STL · OBJ · GLB · GLTF · PLY';
const ICON_UP = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const seg = (items, value, onPick, label) => {   // commande segmentée accessible
  const g = el('div', 'seg impSeg'); g.setAttribute('role', 'group'); if (label) g.setAttribute('aria-label', label);
  const set = v => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  for (const [v, t] of items) { const b = el('button', null, t); b.type = 'button'; b.dataset.v = v; b.onclick = () => { set(v); onPick(v); }; g.append(b); }
  set(value); g.set = set; return g;
};
const toggle = (title, hint) => {   // interrupteur : <label><input role=switch>
  const l = el('label', 'impSwitch'), i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('role', 'switch');
  const t = el('span', 'impSwitchText'); t.append(el('b', null, title)); if (hint) t.append(el('small', null, hint)); l.append(t, i, el('span', 'impKnob')); l.input = i; return l;
};

export function mountImportUI(container, anchor, current, onChange = () => location.reload()) {
  const box = el('section', 'imp'); box.id = 'robotImport'; box.setAttribute('aria-label', 'Robot importé');
  const head = el('div', 'impHead'), hText = el('div'); hText.append(el('h3', null, 'Robot importé'), el('p', null, 'Utilise ton propre robot en 3D à la place du modèle paramétrique.'));
  const badge = el('span', 'impBadge', 'Modèle paramétrique'); head.append(hText, badge);

  // --- robot actif ---
  const active = el('div', 'impActive hidden');   // liste des robots enregistrés (nom modifiable)
  const chip = (t, kind) => el('span', 'impChip' + (kind ? ' ' + kind : ''), t);
  const chipsFor = m => [chip(`${mm(m.dims.width)} × ${mm(m.dims.length)} mm`), chip(`${m.wheels.length} roue${m.wheels.length > 1 ? 's' : ''}`), chip(`${m.hulls.length} enveloppes de collision`), chip(`${(m.mass * 1000).toFixed(0)} g`)];

  // --- zone de dépôt ---
  const drop = el('label', 'impDrop'), file = document.createElement('input'); file.type = 'file'; file.className = 'impFile';
  file.accept = '.step,.stp,.iges,.igs,.brep,.stl,.obj,.glb,.gltf,.ply';
  const dText = el('span', 'impDropText'); dText.append(el('b', null, 'Importer un robot'), el('small', null, 'ou le glisser-déposer ici'), el('em', null, FORMATS));
  const dIcon = el('span', 'impDropIcon'); dIcon.innerHTML = ICON_UP; drop.append(dIcon, dText, file);
  const status = el('p', 'impStatus'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');

  // --- éditeur ---
  const editor = el('div', 'impEditor hidden');
  const top = el('div', 'impTop'), canvas = document.createElement('canvas'); canvas.className = 'impView'; canvas.setAttribute('aria-label', 'Aperçu du robot vu de dessus');
  const side = el('div', 'impSide'), dims = el('div', 'impDims'), verdict = el('div', 'impVerdict'), sChips = el('div', 'impChips'), notes = el('p', 'impNote');
  side.append(el('small', 'impLabel', 'Dimensions'), dims, verdict, sChips, notes); top.append(canvas, side);
  const legend = el('p', 'impLegend'); legend.innerHTML = '<i class="a"></i> Avant &nbsp; <i class="w"></i> Roue &nbsp; <i class="c"></i> Châssis';

  const settingsBox = el('div', 'impGroup'); settingsBox.append(el('h4', null, 'Réglages'));
  const unitRow = el('div', 'impRow'); unitRow.append(el('span', 'impRowLabel', 'Unité du fichier'));
  const unitSeg = seg(UNITS, 'auto', v => { unit = v; raw && recompute(true); }, 'Unité du fichier'); let unit = 'auto'; unitRow.append(unitSeg);
  const front = toggle('Inverser l’avant', 'La flèche orange de l’aperçu indique l’avant.'), up = toggle('Retourner haut / bas', 'À utiliser si le robot apparaît à l’envers.');
  const massRow = el('div', 'impRow'), massIn = document.createElement('input'); massIn.type = 'number'; massIn.min = 20; massIn.max = 2000; massIn.step = 1; massIn.value = 454; massIn.className = 'impNum'; massIn.setAttribute('aria-label', 'Masse en grammes');
  const massWrap = el('span', 'impNumWrap'); massWrap.append(massIn, el('span', null, 'g')); massRow.append(el('span', 'impRowLabel', 'Masse'), massWrap);
  const nameRow = el('div', 'impRow'), nameIn = document.createElement('input'); nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.className = 'impNum'; nameIn.style.width = '11em'; nameIn.setAttribute('aria-label', 'Nom du robot'); nameRow.append(el('span', 'impRowLabel', 'Nom du robot'), nameIn);
  settingsBox.append(nameRow, unitRow, front, up, massRow);

  const partsBox = el('div', 'impGroup'), partsTitle = el('h4', null, 'Pièces'), partsHost = el('div', 'impParts'); partsBox.append(partsTitle, partsHost);
  const actions = el('div', 'impActions'), apply = el('button', 'primary impBtn', 'Utiliser ce robot'), cancel = el('button', 'tinted impBtn', 'Annuler'); apply.type = cancel.type = 'button'; actions.append(apply, cancel);
  editor.append(top, legend, settingsBox, partsBox, actions);
  box.append(head, active, drop, status, editor);
  container.insertBefore(box, anchor);

  // --- état ---
  let raw = null, parts = [], roles = [], model = null, scaleKey = '';
  const say = (t, kind = '') => { status.textContent = t; status.dataset.kind = kind; };
  const renderLib = async () => {
    const lib = await migrateLegacy(); active.replaceChildren(); active.classList.toggle('hidden', !lib.length);
    badge.textContent = lib.length ? `${lib.length} robot${lib.length > 1 ? 's' : ''} enregistré${lib.length > 1 ? 's' : ''}` : 'Modèle paramétrique'; badge.dataset.on = lib.length ? '1' : '';
    for (const r of lib) {
      const row = el('div', 'impPart'), nm = document.createElement('input'); nm.type = 'text'; nm.value = r.name; nm.maxLength = 40; nm.className = 'impNum'; nm.style.width = '9em'; nm.setAttribute('aria-label', 'Nom du robot');
      nm.onchange = () => renameLib(r.id, nm.value.trim() || r.name);
      const use = el('button', 'tinted impBtn', 'Utiliser (bleu 1)'), del = el('button', 'tinted impBtn', 'Supprimer'); use.type = del.type = 'button';
      use.onclick = () => onChange('lib:' + r.id);
      del.onclick = async () => { if (confirm(`Supprimer « ${r.name} » ?`)) { await deleteLib(r.id); onChange(false, 'lib:' + r.id); } };
      row.append(nm, use, del); active.append(row);
    }
    if (!lib.length) say('Aucun robot importé : le modèle paramétrique est utilisé. Les fichiers placés dans le dossier robots/ du dépôt apparaissent automatiquement dans la liste des robots.');
  };
  renderLib();

  const draw = () => {
    const g = canvas.getContext?.('2d'); if (!g || !model) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), cw = Math.max(200, Math.round(canvas.clientWidth || 300)), ch = Math.round(cw * 0.72);
    canvas.width = cw * dpr; canvas.height = ch * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.fillStyle = '#0b1522'; g.fillRect(0, 0, cw, ch);
    const b = model.bounds, w = b.max[0] - b.min[0], l = b.max[2] - b.min[2], sc = Math.min((cw - 56) / w, (ch - 64) / l), cx = cw / 2, cy = ch / 2 + 8, midX = (b.max[0] + b.min[0]) / 2, midZ = (b.max[2] + b.min[2]) / 2;
    const X = x => cx + (x - midX) * sc, Z = z => cy - (z - midZ) * sc;
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;   // quadrillage 5 cm
    for (let v = -0.5; v <= 0.5; v += 0.05) { g.beginPath(); g.moveTo(X(midX + v), 0); g.lineTo(X(midX + v), ch); g.moveTo(0, Z(midZ + v)); g.lineTo(cw, Z(midZ + v)); g.stroke(); }
    for (const p of model.parts) { if (p.role === 'ignore') continue; g.fillStyle = p.role === 'wheel' ? 'rgba(240,240,240,.9)' : 'rgba(80,160,255,.45)'; const P = p.positions, I = p.indices;
      for (let t = 0; t < I.length; t += 3) { g.beginPath(); g.moveTo(X(P[I[t] * 3]), Z(P[I[t] * 3 + 2])); g.lineTo(X(P[I[t + 1] * 3]), Z(P[I[t + 1] * 3 + 2])); g.lineTo(X(P[I[t + 2] * 3]), Z(P[I[t + 2] * 3 + 2])); g.fill(); } }
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,.4)'; g.strokeRect(X(b.min[0]), Z(b.max[2]), w * sc, l * sc); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '11px -apple-system,system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(`${mm(w)} mm`, cx, Z(b.min[2]) + 14);
    g.save(); g.translate(X(b.min[0]) - 8, cy); g.rotate(-Math.PI / 2); g.fillText(`${mm(l)} mm`, 0, 0); g.restore();
    g.fillStyle = '#ffb34d'; const ay = Z(b.max[2]) - 4; g.beginPath(); g.moveTo(cx, ay - 12); g.lineTo(cx - 8, ay + 2); g.lineTo(cx + 8, ay + 2); g.fill();   // avant = haut
  };
  const renderParts = () => {
    partsHost.replaceChildren(); partsTitle.textContent = `Pièces (${parts.length})`;
    parts.forEach((p, i) => { const row = el('div', 'impPart'), name = el('span', 'impPartName', p.name); name.title = p.name;
      const s = seg(ROLES, roles[i], v => { roles[i] = v; recompute(false); }, `Rôle de ${p.name}`); row.append(name, s); partsHost.append(row); });
  };
  const recompute = reset => {
    const sc = RI.unitScale(raw.parts, unit, raw.unit), key = `${sc}|${raw.parts.length}`; let note = '';
    if (key !== scaleKey) { scaleKey = key; parts = RI.scaleParts(raw.parts, sc); if (parts.length === 1) parts = RI.splitComponents(parts[0]); reset = true; }
    if (reset) { const d = RI.detectRoles(parts); roles = d.roles; note = d.note; renderParts(); }
    try { model = RI.buildModel(parts, roles, { flipFront: front.input.checked, flipUp: up.input.checked, upHint: raw.up, name: raw.name }); }
    catch (e) { model = null; apply.disabled = true; verdict.className = 'impVerdict bad'; verdict.textContent = e.message; return; }
    apply.disabled = false;
    const mass = (+massIn.value || 454) / 1000, bad = RI.modelCheck(model, mass);
    dims.textContent = `${mm(model.dims.width)} × ${mm(model.dims.length)} mm`;
    verdict.className = 'impVerdict ' + (bad.length ? 'warn' : 'ok'); verdict.textContent = bad.length ? `Hors règlement Micro : ${bad.join(', ')}` : 'Conforme au gabarit Micro (20 × 20 cm, 454 g)';
    sChips.replaceChildren(...chipsFor({ ...model, mass }));
    if (reset) notes.textContent = [note, model.note].filter(Boolean).join(' '); else if (model.note) notes.textContent = model.note;
    draw();
  };
  const readFile = async f => {
    if (!f) return; say(`Lecture de ${f.name}…`, 'busy');
    try { const r = await RI.readParts(f.name, await f.arrayBuffer(), deps); raw = { ...r, name: f.name.replace(/\.[^.]+$/, '') }; nameIn.value = raw.name; scaleKey = ''; unit = 'auto'; unitSeg.set('auto'); front.input.checked = up.input.checked = false;
      editor.classList.remove('hidden'); recompute(true); say(`${f.name} : ${raw.parts.length} partie${raw.parts.length > 1 ? 's' : ''} lue${raw.parts.length > 1 ? 's' : ''}. Vérifie l’aperçu puis valide.`, 'ok'); }
    catch (err) { raw = null; model = null; editor.classList.add('hidden'); say(`Fichier illisible ou format non pris en charge (${err.message}).`, 'error'); }
  };
  file.onchange = e => { readFile(e.target.files[0]); e.target.value = ''; };
  for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, e => { e.preventDefault(); drop.dataset.drag = '1'; });
  for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, e => { e.preventDefault(); delete drop.dataset.drag; });
  drop.addEventListener('drop', e => readFile(e.dataTransfer?.files?.[0]));
  for (const c of [front.input, up.input, massIn]) c.onchange = () => raw && recompute(false);
  cancel.onclick = () => { raw = null; model = null; editor.classList.add('hidden'); say(current ? 'Import annulé : le robot actif est conservé.' : 'Import annulé.'); };
  apply.onclick = async () => { if (!model) return; apply.disabled = true; say('Enregistrement…', 'busy'); const name = nameIn.value.trim() || raw.name, id = await saveLib({ ...model, name, mass: (+massIn.value || 454) / 1000 }, name); onChange(id ? 'lib:' + id : false); };
  if (globalThis.ResizeObserver) new ResizeObserver(() => model && draw()).observe(canvas);
}
