// Score de récompense par session (ai/reward.js) : récompense par minute pour les lignes humaines (ctl 0) et celles conduites par le modèle (ctl 2).
// Usage : node training/score_sessions.mjs <dossier | fichiers.jsonl> ...
import fs from 'node:fs';
import path from 'node:path';
import { parseJSONL } from '../ai/recorder.js';
import { rowToFrame } from '../ai/features.js';
import { createReward } from '../ai/reward.js';

export function scoreSession(text) {
  const { header: h, rows } = parseJSONL(text), R = createReward({ team: h.team, arena: h.arena, hz: h.hz }), acc = { 0: { r: 0, n: 0 }, 2: { r: 0, n: 0 } };
  for (const row of rows) { const f = rowToFrame(row, 2), me = f.blocks[0], o = R.step({ puck: f.puck, self: me }), a = acc[me.ctl]; if (a) { a.r += o.r; a.n++; } }
  const per = (a, hz) => (a.n ? (a.r / a.n) * hz * 60 : null);
  return { human: per(acc[0], h.hz), model: per(acc[2], h.hz), nh: acc[0].n, nm: acc[2].n, parts: R.totals() };
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const walk = (a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).flatMap((f) => walk(path.join(a, f))) : a.endsWith('.jsonl') ? [a] : []);
  const files = process.argv.slice(2).flatMap(walk).sort(), f1 = (v) => (v === null ? '   — ' : v.toFixed(0).padStart(5));
  let H = 0, nH = 0, M = 0, nM = 0;
  for (const f of files) { const s = scoreSession(fs.readFileSync(f, 'utf8')); if (s.human !== null) { H += s.human * s.nh; nH += s.nh; } if (s.model !== null) { M += s.model * s.nm; nM += s.nm; } console.log(`${path.basename(f).slice(0, 44).padEnd(44)} humain ${f1(s.human)}/min   modèle ${f1(s.model)}/min`); }
  console.log(`\nMOYENNE pondérée : humain ${nH ? (H / nH).toFixed(0) : '—'}/min · modèle ${nM ? (M / nM).toFixed(0) : '—'}/min`);
}
