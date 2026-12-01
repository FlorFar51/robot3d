// Matchs automatisés : runner (env injecté, testable sans navigateur), agrégation, intervalle de confiance, mise en forme.
import { createTracker, addSums, emptySums, derive } from './metrics.js';

export function wilson(p, n, z = 1.96) {
  if (!n) return [0, 1];
  const d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

// env : { dt, check()->string|null, begin(), end(), reset(modelTeam, level), step(), settle()->Promise, state() }
// mode 'model' : le modèle joue contre l'IA de base niveau `level`, côtés alternés. mode 'control' : IA de base contre IA de base (biais de côté / bruit).
export async function runEvaluation({ env, n, mode = 'model', level = 5, arenaL, unit = 1, maxSimSeconds = 1500, yieldUI = async () => {}, onProgress = () => {}, cancelled = () => false, now = () => performance.now() }) {
  const err = env.check(); if (err) throw new Error(err);
  const matches = []; let params = null; env.begin();
  try {
    for (let i = 0; i < n && !cancelled(); i++) {
      const focus = mode === 'model' ? i % 2 : 1;
      env.reset(mode === 'model' ? focus : -1, level);
      const tr = createTracker({ dt: env.dt, unit, arenaL }); params = tr.params; let sim = 0, k = 0, last = now(), s;
      for (;;) {
        env.step(); await env.settle(); s = env.state(); tr.update(s); sim += env.dt;
        if (s.phase === 'ended' || sim > maxSimSeconds) break;
        if (++k % 128 === 0 && now() - last > 12) { await yieldUI(); last = now(); if (cancelled()) break; }
      }
      if (cancelled()) break;
      matches.push({ i, focus, score: [...s.score], sim: Math.round(sim), timeout: s.phase !== 'ended', metrics: tr.result() });
      onProgress(matches.length, n);
    }
  } finally { env.end(); }
  return { mode, level, n: matches.length, params: { ...params, unit, arenaL, dt: env.dt }, matches, summary: summarize(matches) };
}

export function summarize(matches) {
  const r = { n: matches.length, W: 0, D: 0, L: 0, gf: 0, ga: 0, timeouts: 0 };
  let F = emptySums(), O = emptySums();
  for (const m of matches) {
    const f = m.focus, o = 1 - f, a = m.score[f], b = m.score[o];
    if (a > b) r.W++; else if (a < b) r.L++; else r.D++;
    r.gf += a; r.ga += b; r.timeouts += m.timeout ? 1 : 0;
    F = addSums(F, m.metrics[f]); O = addSums(O, m.metrics[o]);
  }
  r.score = r.n ? (r.W + 0.5 * r.D) / r.n : 0; r.ci = wilson(r.score, r.n);
  r.focus = derive(F); r.other = derive(O);
  return r;
}

const f2 = (v, d = 2) => (v == null ? '—' : v.toFixed(d));
export function formatSummary(s, labels = ['Focus', 'Adversaire']) {
  const pc = (v) => (v == null ? '—' : `${Math.round(v * 100)} %`), rows = [
    ['touches/min', 'touchesPerMin', 1], ['poussées réussies', 'pushSuccess', 'pc'], ['gain vitesse poussée (m/s)', 'pushGain', 2], ['interceptions', 'interceptRate', 'pc'],
    ['alignement d’approche (1 = idéal)', 'approachAlign', 2], ['écart de cap (°)', 'headingErrDeg', 0], ['temps 1re touche (s)', 'recoverySec', 1],
    ['mises en jeu sans touche', 'noTouchReleases', 0], ['blocages/min', 'stuckPerMin', 2], ['temps inactif', 'idleFrac', 'pc'], ['contrôle du palet', 'possessionFrac', 'pc'], ['m/touche', 'distPerTouch', 1]];
  const cell = (v, d) => (d === 'pc' ? pc(v) : f2(v, d));
  const head = `V-N-D ${s.W}-${s.D}-${s.L} · buts ${s.gf}-${s.ga} · score ${pc(s.score)} [IC95 ${pc(s.ci[0])}–${pc(s.ci[1])}] · ${s.n} matchs${s.timeouts ? ` (${s.timeouts} interrompus)` : ''}`;
  return [head, `${''.padEnd(32)}${labels[0].padEnd(12)}${labels[1]}`, ...rows.map(([l, k, d]) => `${l.padEnd(32)}${cell(s.focus[k], d).padEnd(12)}${cell(s.other[k], d)}`)].join('\n');
}
