// Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> ... [-o dataset.json]
import fs from 'node:fs';
import path from 'node:path';
import { buildDataset } from '../ai/dataset.js';

const args = process.argv.slice(2), oi = args.indexOf('-o'), out = oi >= 0 ? args.splice(oi, 2)[1] : 'dataset.json';
const wi = args.indexOf('--dagger-weight'), daggerWeight = wi >= 0 ? +args.splice(wi, 2)[1] : 2;
const ni = args.indexOf('--no-dagger'), skipDagger = ni >= 0; if (ni >= 0) args.splice(ni, 1);   // --no-dagger : mêmes sessions SANS les corrections (expérience contrôlée)
const ki = args.indexOf('--keep-neutral'), trim = ki < 0; if (ki >= 0) args.splice(ki, 1);   // --keep-neutral : désactive le nettoyage des corrections DAgger
const si = args.indexOf('--smart-weights'), weighting = si >= 0; if (si >= 0) args.splice(si, 1);   // --smart-weights : pondération par contact / progression / inactivité (expérimental, ai/weighting.js)
const files = args.flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(a, f)) : [a]));
if (!files.length) { console.error('Aucune session. Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> [-o dataset.json]'); process.exit(1); }
const d = buildDataset(files.map((f) => fs.readFileSync(f, 'utf8')), files.map((f) => path.basename(f)), { daggerWeight, trim, skipDagger, weighting });
if (!d.X.length) { console.error('Aucune ligne humaine exploitable.'); console.error(d.skipped); process.exit(1); }
fs.writeFileSync(out, JSON.stringify(d));
console.log(`${d.X.length} échantillons, ${d.sessions.length} session(s) -> ${out}`);
const pc = (v) => Math.round(v * 100) + ' %';
d.sessions.forEach((s) => console.log(`  ${s.name}: ${s.rows}${s.dagger ? `  (correction DAgger, poids ×${daggerWeight} ; lignes sans commande : ${pc(s.neutralBefore)} -> ${pc(s.neutralAfter)}, ${s.trimmed} retirées)` : `  (démonstration ; lignes sans commande : ${pc(s.neutralBefore)})`}`));
if (weighting) d.sessions.forEach((s) => s.weights && console.log(`  poids ${s.name}: min ${s.weights.min} max ${s.weights.max} · valorisées ${s.weights.boosted} · réduites ${s.weights.reduced} · protégées ${s.weights.protect}`));
d.skipped.forEach((s) => console.warn(`  IGNORÉE ${s.name}: ${s.reason}`));
