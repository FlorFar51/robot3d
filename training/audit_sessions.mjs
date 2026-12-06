// Audit des sessions .jsonl avant entraînement : repère les sessions qui risquent de fausser un fine-tuning.
// Usage : node training/audit_sessions.mjs <dossier | fichiers.jsonl> ...    (affiche aussi la liste à passer à export_dataset.mjs --exclude)
import fs from 'node:fs';
import path from 'node:path';
import { parseJSONL } from '../ai/recorder.js';
import { rowToFrame } from '../ai/features.js';
import { BLOCK_SPEED, BLOCK_MIN_ROWS } from '../ai/dataset.js';

export const LIMITS = { backMax: 0.45, blockedMax: 0.05, minHuman: 300, jumpR: 3.5 };
export function auditSession(text, name = '') {
  const { header: h, rows } = parseJSONL(text), U = h.arena?.unit || 1, F = rows.map((r) => rowToFrame(r, 2));
  let hum = 0, mod = 0, back = 0, blocked = 0, jumps = 0, sat = 0, run = 0, prev = null;
  F.forEach((f, i) => {
    const m = f.blocks[0];
    if (prev && prev.seg === f.seg && (Math.hypot(f.puck.x - prev.puck.x, f.puck.z - prev.puck.z) > LIMITS.jumpR * U || Math.hypot(m.x - prev.blocks[0].x, m.z - prev.blocks[0].z) > LIMITS.jumpR * U)) jumps++;   // téléportation sans pause (anciens « Placer »)
    prev = f; if (m.ctl === 2) mod++;
    if (m.ctl !== 0) { run = 0; return; }
    hum++; if (m.f > 0.15) back++; if (Math.abs(m.f) > 0.98) sat++;
    if (Math.hypot(m.vx, m.vz) < BLOCK_SPEED * U && Math.abs(m.f) > 0.5) { run++; if (run === BLOCK_MIN_ROWS) blocked += BLOCK_MIN_ROWS; else if (run > BLOCK_MIN_ROWS) blocked++; } else run = 0;
  });
  const r = { name, dagger: !!h.dagger, rows: rows.length, hum, mod, back: hum ? back / hum : 0, blocked: hum ? blocked / hum : 0, sat: hum ? sat / hum : 0, jumps, flags: [] };
  if (hum < LIMITS.minHuman) r.flags.push('trop courte');
  if (r.back > LIMITS.backMax) r.flags.push(`recul ${Math.round(100 * r.back)} %`);
  if (r.blocked > LIMITS.blockedMax) r.flags.push(`poussées à l'arrêt ${Math.round(100 * r.blocked)} %`);
  if (jumps) r.flags.push(`${jumps} téléportation(s) sans pause`);
  return r;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2), walk = (a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).flatMap((f) => walk(path.join(a, f))) : a.endsWith('.jsonl') ? [a] : []), files = args.flatMap(walk).sort((x, y) => path.basename(x).localeCompare(path.basename(y)));
  if (!files.length) { console.error('Usage : node training/audit_sessions.mjs <dossier | fichiers.jsonl> ...'); process.exit(1); }
  const res = files.map((f) => auditSession(fs.readFileSync(f, 'utf8'), path.basename(f))), pc = (v) => `${Math.round(100 * v)}`.padStart(3) + ' %';
  for (const r of res) console.log(`${r.name.slice(0, 44).padEnd(44)} ${r.dagger ? 'DAgger' : 'démo  '} humain ${String(r.hum).padStart(5)} modèle ${String(r.mod).padStart(5)} · recul ${pc(r.back)} · à l'arrêt ${pc(r.blocked)}${r.flags.length ? '  ⚠ ' + r.flags.join(', ') : ''}`);
  const bad = res.filter((r) => r.flags.some((x) => !/téléportation/.test(x)));
  console.log(`\n${bad.length} session(s) suspecte(s) : ${bad.map((r) => r.name).join(', ') || 'aucune'}`);
  if (bad.length) console.log(`Pour les exclure : node training/export_dataset.mjs <dossier> --exclude ${bad.map((r) => r.name).join(',')} --drop-blocked -o dataset_propre.json`);
}
