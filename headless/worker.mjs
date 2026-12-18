// Processus de calcul : démarre le jeu, construit les deux contrôleurs et joue sa part des matchs. Reçoit un message { a, b, level, seed, indices, duration, n }.
import fs from 'node:fs';
import { boot } from './boot.mjs';
import ort from './ort-web.mjs';

const root = new URL('../', import.meta.url);
const parseSpec = (s) => (!s || s === 'base' ? null : { path: s.replace('+secours', '').replace('+maintien', ''), hold: s.includes('+maintien'), rescue: s.includes('+secours') });

async function makeCtl(spec, isPlaying) {
  const sp = parseSpec(spec); if (!sp) return null;   // IA de base
  const { loadPolicy, createController } = await import(new URL('ai/policy.js', root).href), { createRescue, wrapWithRescue } = await import(new URL('ai/rescue.js', root).href), { createHold, wrapWithHold } = await import(new URL('ai/hold.js', root).href);
  const meta = JSON.parse(fs.readFileSync(sp.path.replace(/\.onnx$/, '.json'), 'utf8')), pol = await loadPolicy(new Uint8Array(fs.readFileSync(sp.path)), meta, ort);
  let c = createController(pol, { hz: pol.meta.hz || 30 });
  if (sp.hold) c = wrapWithHold(c, createHold(), { playing: isPlaying });
  if (sp.rescue) c = wrapWithRescue(c, createRescue(), { playing: isPlaying });
  return c;
}

export async function work({ a, b, level, seed, indices, duration, n, recovery = true, query = '' }) {
  const rpl = await boot({ recovery, query }), { runEvaluation } = await import(new URL('ai/evaluate.js', root).href);
  const A = await makeCtl(a, rpl.isPlaying), B = await makeCtl(b, rpl.isPlaying);
  rpl.model.setEvalControllers(A, B); if (duration > 0) rpl.env.setDuration(duration);
  const t0 = Date.now(), rep = await runEvaluation({ env: rpl.env, n, indices, level, seed, arenaL: rpl.arena.length, unit: rpl.unit, onProgress: (k, t) => process.send?.({ progress: [k, t] }) });
  const er = rpl.model.evalErrors();
  return { matches: rep.matches, params: rep.params, errors: er, ms: Date.now() - t0 };
}

if (process.send) process.on('message', async (job) => { try { process.send({ done: await work(job) }); } catch (e) { process.send({ error: String((e && e.stack) || e) }); } process.exit(0); });
