// Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> ... [-o dataset.json]
import fs from 'node:fs';
import path from 'node:path';
import { buildDataset } from '../ai/dataset.js';

const args = process.argv.slice(2), oi = args.indexOf('-o'), out = oi >= 0 ? args.splice(oi, 2)[1] : 'dataset.json';
const wi = args.indexOf('--dagger-weight'), daggerWeight = wi >= 0 ? +args.splice(wi, 2)[1] : 2;
const ni = args.indexOf('--no-dagger'), skipDagger = ni >= 0; if (ni >= 0) args.splice(ni, 1);   // --no-dagger : mêmes sessions SANS les corrections (expérience contrôlée)
const ki = args.indexOf('--keep-neutral'), trim = ki < 0; if (ki >= 0) args.splice(ki, 1);   // --keep-neutral : désactive le nettoyage des corrections DAgger
const si = args.indexOf('--smart-weights'), weighting = si >= 0; if (si >= 0) args.splice(si, 1);   // --smart-weights : pondération par contact / progression / inactivité (expérimental, ai/weighting.js)
const xi = args.indexOf('--exclude'), excluded = xi >= 0 ? args.splice(xi, 2)[1].split(',') : [];   // --exclude a.jsonl,b.jsonl : sessions écartées (voir audit_sessions.mjs)
const bi = args.indexOf('--drop-blocked'), dropBlocked = bi >= 0; if (bi >= 0) args.splice(bi, 1);   // --drop-blocked : retire les poussées franches alors que le robot est à l'arrêt
const ri = args.indexOf('--ref-base'), refBase = ri >= 0; if (ri >= 0) args.splice(ri, 1);   // --ref-base : états conduits par le modèle étiquetés par l'IA de base (poids 0,1, niveau 7, loin du palet) — expérimental
const rw = args.indexOf('--ref-weight'), refWeight = rw >= 0 ? +args.splice(rw, 2)[1] : undefined, rm = args.indexOf('--ref-all'), refAll = rm >= 0; if (rm >= 0) args.splice(rm, 1);   // --ref-weight 0.3 ; --ref-all : tous les états du modèle (défaut : seulement les états lents)
const es = args.indexOf('--exercise-share'), exShare = es >= 0 ? +args.splice(es, 2)[1] : undefined, em = args.indexOf('--exercise-mult'), exMult = em >= 0 ? +args.splice(em, 2)[1] : undefined, ep = args.indexOf('--exercise-pattern'), exPat = ep >= 0 ? args.splice(ep, 2)[1] : 'exo';   // sessions d'exercices pilotés = fichiers dont le nom contient « exo » ; --exercise-share 0.3 (part de la perte, recommandé) ou --exercise-mult N (multiplicateur brut)
const exercise = exShare !== undefined || exMult !== undefined ? { pattern: exPat, ...(exShare !== undefined ? { share: exShare } : {}), ...(exMult !== undefined ? { mult: exMult } : {}) } : false;
const mi = args.indexOf('--mix'), mix = mi >= 0 ? Object.fromEntries(args.splice(mi, 2)[1].split(',').map((p) => { const [k, v] = p.split('='); return [k, +v]; })) : null;   // --mix demo=0.6,dagger=0.25,exo=0.15 : part de la perte de chaque groupe (recommandé)
const ai = args.indexOf('--awr'), awrOn = ai >= 0; if (ai >= 0) args.splice(ai, 1); const am = args.indexOf('--awr-model'), awrModel = am >= 0; if (am >= 0) args.splice(am, 1);   // --awr : poids par avantage (récompense) ; --awr-model : + lignes du modèle à avantage positif
const files = args.flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(a, f)) : [a]));
if (!files.length) { console.error('Aucune session. Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> [-o dataset.json]'); process.exit(1); }
files.splice(0, files.length, ...files.filter((f) => !excluded.includes(path.basename(f))));
const d = buildDataset(files.map((f) => fs.readFileSync(f, 'utf8')), files.map((f) => path.basename(f)), { daggerWeight, trim, skipDagger, weighting, dropBlocked, awr: awrOn || awrModel ? { includeModel: awrModel } : false, exercise: exercise || (mix && mix.exo ? { pattern: exPat } : false), mix, ref: refBase ? { ...(refWeight !== undefined ? { weight: refWeight } : {}), ...(refAll ? { mode: 'all' } : {}) } : false });
if (!d.X.length) { console.error('Aucune ligne humaine exploitable.'); console.error(d.skipped); process.exit(1); }
fs.writeFileSync(out, JSON.stringify(d));
console.log(`${d.X.length} échantillons, ${d.sessions.length} session(s) -> ${out}`);
const pc = (v) => Math.round(v * 100) + ' %';
d.sessions.forEach((s) => console.log(`  ${s.name}: ${s.rows}${s.dagger ? `  (correction DAgger, poids ×${daggerWeight} ; lignes sans commande : ${pc(s.neutralBefore)} -> ${pc(s.neutralAfter)}, ${s.trimmed} retirées)` : `  (démonstration ; lignes sans commande : ${pc(s.neutralBefore)})`}`));
if (weighting) d.sessions.forEach((s) => s.weights && console.log(`  poids ${s.name}: min ${s.weights.min} max ${s.weights.max} · valorisées ${s.weights.boosted} · réduites ${s.weights.reduced} · protégées ${s.weights.protect}`));
if (d.exercise) console.log(`exercices pilotés : ${d.exercise.rows} lignes (${d.exercise.droppedBack} lignes de recul retirées), multiplicateur effectif ×${d.exercise.mult}, part du poids total ${Math.round(100 * d.exercise.share)} %${d.exercise.share > 0.5 ? '  ⚠ > 50 % : risque d’oublier le reste' : ''}`);
if (d.mix) console.log(`composition : ${Object.entries(d.mix.rows).map(([g, n]) => `${g} ${n} lignes`).join(' · ')} -> parts de la perte ${Object.entries(d.mix.requested).map(([g, v]) => `${g} ${Math.round(100 * v)} %`).join(' · ')}`);
if (d.awr) console.log(`AWR : ${d.awr.humanRows} lignes humaines (valorisées ${d.awr.boosted}, réduites ${d.awr.reduced}) · lignes du modèle ${d.awr.modelRowsAdded}/${d.awr.modelRowsSeen} ajoutées`);
d.skipped.forEach((s) => console.warn(`  IGNORÉE ${s.name}: ${s.reason}`));
