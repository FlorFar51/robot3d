// Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> ... [-o dataset.json]
import fs from 'node:fs';
import path from 'node:path';
import { buildDataset } from '../ai/dataset.js';

const args = process.argv.slice(2), oi = args.indexOf('-o'), out = oi >= 0 ? args.splice(oi, 2)[1] : 'dataset.json';
const files = args.flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(a, f)) : [a]));
if (!files.length) { console.error('Aucune session. Usage : node training/export_dataset.mjs <fichiers.jsonl | dossier> [-o dataset.json]'); process.exit(1); }
const d = buildDataset(files.map((f) => fs.readFileSync(f, 'utf8')), files.map((f) => path.basename(f)));
if (!d.X.length) { console.error('Aucune ligne humaine exploitable.'); console.error(d.skipped); process.exit(1); }
fs.writeFileSync(out, JSON.stringify(d));
console.log(`${d.X.length} échantillons, ${d.sessions.length} session(s) -> ${out}`);
d.sessions.forEach((s) => console.log(`  ${s.name}: ${s.rows}`));
d.skipped.forEach((s) => console.warn(`  IGNORÉE ${s.name}: ${s.reason}`));
