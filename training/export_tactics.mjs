// Usage : node training/export_tactics.mjs <fichiers.jsonl | dossier> ... [-o tactics.json]   (sessions 2v2 uniquement ; les sessions 1v1 sont ignorées)
import fs from 'node:fs';
import path from 'node:path';
import { buildTactics, ROLES } from '../ai/dataset2v2.js';

const args = process.argv.slice(2), oi = args.indexOf('-o'), out = oi >= 0 ? args.splice(oi, 2)[1] : 'tactics.json';
const files = args.flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(a, f)) : [a]));
if (!files.length) { console.error('Aucune session. Usage : node training/export_tactics.mjs <fichiers.jsonl | dossier> [-o tactics.json]'); process.exit(1); }
const d = buildTactics(files.map((f) => fs.readFileSync(f, 'utf8')), files.map((f) => path.basename(f)));
if (!d.X.length) { console.error('Aucun exemple tactique exploitable (il faut des sessions 2v2 avec au moins un robot humain).'); console.error(d.skipped); process.exit(1); }
fs.writeFileSync(out, JSON.stringify(d));
console.log(`${d.X.length} exemples, ${d.sessions.length} session(s) 2v2 -> ${out}`);
console.log('rôles déduits : ' + ROLES.map((r, i) => `${r} ${Math.round(100 * d.roleCounts[i] / d.X.length)} %`).join(' · '));
d.sessions.forEach((s) => console.log(`  ${s.name}: ${s.rows} exemples (${s.humans} humain(s))`));
d.skipped.forEach((s) => console.warn(`  IGNORÉE ${s.name}: ${s.reason}`));
