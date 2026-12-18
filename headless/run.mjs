// Évaluation hors navigateur, en parallèle sur tous les cœurs. Exemple (PowerShell) :
//   node run.mjs --a ..\models\comparaison_avec\ctrl1v1_20261204-005620-s0.onnx --b base --level 7 --n 40 --duration 120
// --b : « base » (IA de base) ou un .onnx ; suffixes +secours / +maintien acceptés. --workers N (défaut : cœurs - 1). --query "humanPlayers=0&..." : réglages du jeu copiés de l'adresse du navigateur.
import os from 'node:os';
import fs from 'node:fs';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, splitIndices, parseSpec } from './lib.mjs';

const o = parseArgs(process.argv.slice(2)); if (!o.a) { console.error('Usage : node run.mjs --a <modele.onnx[+secours][+maintien]> [--b base|<modele.onnx>] [--level 7] [--n 40] [--seed 1234] [--duration 120] [--workers N] [--query "..."] [--no-recovery] [--out fichier.json]'); process.exit(1); }
const workers = o.workers || Math.max(1, os.cpus().length - 1), parts = splitIndices(o.n, workers), t0 = Date.now(), done = new Array(parts.length), progress = new Array(parts.length).fill(0);
const reg = fileURLToPath(new URL('./register.mjs', import.meta.url)), cwd = fileURLToPath(new URL('./', import.meta.url));
console.log(`${o.n} matchs sur ${parts.length} processus (niveau ${o.level}, graine ${o.seed}${o.duration ? `, matchs de ${o.duration} s` : ''}) …`);
await Promise.all(parts.map((indices, w) => new Promise((ok, ko) => {
  const p = fork(fileURLToPath(new URL('./worker.mjs', import.meta.url)), [], { execArgv: ['--import', reg], cwd, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  p.on('message', (m) => { if (m.progress) { progress[w] = m.progress[0]; process.stdout.write(`\r  ${progress.reduce((a, b) => a + b, 0)}/${o.n} matchs terminés · ${Math.round((Date.now() - t0) / 1000)} s   `); } else if (m.done) { done[w] = m.done; ok(); } else if (m.error) ko(new Error(m.error)); });
  p.on('exit', (c) => { if (!done[w]) ko(new Error(`processus ${w} arrêté (code ${c})`)); });
  p.send({ a: o.a, b: o.b, level: o.level, seed: o.seed, indices, duration: o.duration, n: o.n, recovery: o.recovery, query: o.query });
})));
console.log('');
const root = new URL('../', import.meta.url), { summarize, formatSummary } = await import(new URL('ai/evaluate.js', root).href);
const matches = done.flatMap((d) => d.matches).sort((a, b) => a.i - b.i), s = summarize(matches), errA = done.reduce((a, d) => a + d.errors.A, 0), errB = done.reduce((a, d) => a + d.errors.B, 0);
const lab = (spec) => { const sp = parseSpec(spec); if (!sp) return 'IA de base'; let n = sp.path.split(/[\\/]/).pop().replace(/\.onnx$/, ''); try { const m = JSON.parse(fs.readFileSync(sp.path.replace(/\.onnx$/, '.json'), 'utf8')); n = m.label || m.name || n; } catch { /* nom du fichier */ } return n + (sp.rescue ? ' + secours' : '') + (sp.hold ? ' + maintien' : ''); };
const la = lab(o.a), lb = lab(o.b), label = `${la} vs ${lb}${parseSpec(o.b) ? '' : ` · niv.${o.level}`} · ${o.recovery ? 'dég.renforcé' : 'sans dég.renforcé'}${o.duration ? ` · matchs de ${o.duration} s` : ''} (headless)`;
console.log(label + '\n' + formatSummary(s, [la, lb]));
if (errA || errB) console.log(`\n⚠ Erreurs d’inférence : candidat ${errA}, adversaire ${errB} — résultats NON fiables.`);
const out = o.out || `rpl-eval-headless-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
fs.writeFileSync(out, JSON.stringify({ level: o.level, seed: o.seed, n: o.n, matches, summary: s, label, A: { id: o.a, label: la }, B: { id: o.b, label: lb }, recovery: o.recovery, created: new Date().toISOString(), matchSeconds: o.duration || 300, inferenceErrors: { A: errA, B: errB }, headless: true, workers: parts.length, wallSeconds: Math.round((Date.now() - t0) / 1000) }));
console.log(`\nTerminé en ${Math.round((Date.now() - t0) / 1000)} s · résultat enregistré : ${out}`);
