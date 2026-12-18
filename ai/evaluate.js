// Matchs automatisés : runner (env injecté, testable sans navigateur), agrégation, intervalle de confiance, mise en forme.
import { createReward } from './reward.js';
import { createTracker, addSums, emptySums, derive } from './metrics.js';

export function wilson(p, n, z = 1.96) {
  if (!n) return [0, 1];
  const d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

// env : { dt, check()->string|null, begin(), end(), reset(modelTeam, level), step(), settle()->Promise, state() }
// Candidat (A = « focus ») contre adversaire (B), côtés alternés à chaque match. Le choix de A/B (IA de base ou modèle) est fait avant, dans l'env.
// Mêmes graines pour tous les candidats : le bruit de l'IA de base est identique d'un candidat à l'autre (match i = graine seed+i).
export async function runEvaluation({ env, n, level = 5, seed = 1234, arenaL, unit = 1, maxSimSeconds = 1500, indices = null, yieldUI = async () => {}, onProgress = () => {}, cancelled = () => false, shouldStop = () => false, now = () => performance.now() }) {
  const err = env.check(); if (err) throw new Error(err);
  const matches = []; let params = null, early = null; env.begin();
  try {
    const order = indices || Array.from({ length: n }, (_, k) => k);   // indices : sous-ensemble de matchs (banc headless parallèle) ; chaque match dépend seulement de son indice (graine + i, côté i % 2)
    for (let q = 0; q < order.length && !cancelled(); q++) {
      const i = order[q], focus = i % 2;
      env.seed?.(seed + i); env.reset(focus, level);
      const tr = createTracker({ dt: env.dt, unit, arenaL }); params = tr.params; let sim = 0, k = 0, last = now(), s, rsec = 0; const RW = [0, 1].map((team) => createReward({ team, arena: { length: arenaL, unit }, hz: 1 / env.dt }));
      for (;;) {
        env.step(); await env.settle(); s = env.state(); tr.update(s); sim += env.dt;
        if (s.phase === 'play' || s.phase === 'goal' || s.phase === 'reset') { rsec += env.dt; RW.forEach((R, t) => s.robots[t] && R.step({ puck: s.puck, self: s.robots[t] })); }   // récompense (ai/reward.js) par équipe, mêmes phases que l'enregistreur
        if (s.phase === 'ended' || sim > maxSimSeconds) break;
        if (++k % 128 === 0 && now() - last > 40) { await yieldUI(); last = now(); if (cancelled()) break; }
      }
      if (cancelled()) break;
      matches.push({ i, focus, score: [...s.score], sim: Math.round(sim), timeout: s.phase !== 'ended', metrics: tr.result(), reward: RW.map((R) => R.totals().sum), rewardSec: rsec });
      onProgress(matches.length, order.length);
      early = shouldStop(matches) || null; if (early) break;   // arrêt anticipé (voir earlyStopRule)
    }
  } finally { env.end(); }
  return { level, seed, n: matches.length, params: { ...params, unit, arenaL, dt: env.dt }, matches, early, summary: summarize(matches) };
}

// Arrêt anticipé d'un candidat : après au moins minN matchs (nombre PAIR : côtés équilibrés), on s'arrête si le HAUT de son intervalle de confiance
// est sous le BAS de celui du meilleur candidat déjà évalué en entier (best = résumé du meilleur). Le classement n'en est pas changé : un modèle écarté
// ainsi est de toute façon clairement derrière ; seul son nombre de matchs est réduit.
export function earlyStopRule(best, { minN = 8 } = {}) {
  return (matches) => {
    if (!best || best.n < minN || matches.length < minN || matches.length % 2) return false;
    const s = summarize(matches);
    return s.ci[1] < best.ci[0] ? 'clairement derrière le meilleur' : false;
  };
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
  r.bySide = [0, 1].map((side) => {   // détail par équipe du « focus » : révèle un biais de côté ou une IA de base anormale sur un côté
    const ms = matches.filter((m) => m.focus === side), s = { side, n: ms.length, W: 0, D: 0, L: 0, gf: 0, ga: 0 };
    let F = emptySums(), O = emptySums();
    for (const m of ms) { const a = m.score[side], b = m.score[1 - side]; a > b ? s.W++ : a < b ? s.L++ : s.D++; s.gf += a; s.ga += b; F = addSums(F, m.metrics[side]); O = addSums(O, m.metrics[1 - side]); }
    return { ...s, focus: derive(F), other: derive(O) };
  });
  const rs = matches.filter((m) => m.reward && m.rewardSec > 0), secs = rs.reduce((a, m) => a + m.rewardSec, 0) / 60;   // récompense par minute de jeu
  if (secs > 0) r.reward = { focus: rs.reduce((a, m) => a + m.reward[m.focus], 0) / secs, other: rs.reduce((a, m) => a + m.reward[1 - m.focus], 0) / secs };
  r.score = r.n ? (r.W + 0.5 * r.D) / r.n : 0; r.ci = wilson(r.score, r.n);
  r.focus = derive(F); r.other = derive(O);
  return r;
}

const f2 = (v, d = 2) => (v == null ? '—' : v.toFixed(d));
const pc = (v) => (v == null ? '—' : `${Math.round(v * 100)} %`);

// Une victoire n'est pas une preuve de maîtrise : on signale les victoires obtenues avec un jeu dégradé, et les échantillons trop petits.
export function warnings(s) {
  const w = [], f = s.focus;
  if (s.n && f.idleFrac >= 0.98 && s.other && s.other.idleFrac >= 0.98) w.push('ÉVALUATION INVALIDE : aucun robot n’a bougé (inactivité ≥ 98 % des deux côtés). Ce n’est pas un résultat de modèle (inférence en échec ou match qui ne démarre pas) : recharge la page et relance ; le panneau affiche « Erreurs d’inférence » s’il y en a.');
  if (s.n < 20) w.push(`N = ${s.n} < 20 : intervalle de confiance large, résultat peu fiable.`);
  if (s.score >= 0.6) {
    const bad = [];
    if (f.idleFrac > 0.4) bad.push(`inactif ${pc(f.idleFrac)}`);
    if (f.stuckPerMin > 10) bad.push(`${f2(f.stuckPerMin, 0)} blocages/min`);
    if (f.possessionFrac != null && f.possessionFrac < 0.15) bad.push(`possession ${pc(f.possessionFrac)}`);
    if (f.recoveryRate != null && f.recoveryRate < 0.8) bad.push(`blocages dégagés ${pc(f.recoveryRate)}`);
    if (bad.length) w.push(`Victoires sans maîtrise : ${bad.join(', ')}.`);
  }
  if (s.timeouts) w.push(`${s.timeouts} match(s) interrompu(s) (durée max atteinte).`);
  return w;
}

const ROWS = [['touches/min', 'touchesPerMin', 1], ['poussées réussies', 'pushSuccess', 'pc'], ['poussées utiles/min', 'usefulPushPerMin', 1], ['gain vitesse poussée (m/s)', 'pushGain', 2],
  ['progression vers le but (m/min)', 'progPerMin', 1], ['interceptions', 'interceptRate', 'pc'], ['alignement d’approche (1 = idéal)', 'approachAlign', 2], ['écart de cap (°)', 'headingErrDeg', 0],
  ['temps 1re touche (s)', 'recoverySec', 1], ['temps de recherche du palet', 'searchFrac', 'pc'], ['mises en jeu sans touche', 'noTouchReleases', 0],
  ['blocages/min', 'stuckPerMin', 2], ['durée moy. d’un blocage (s)', 'stuckDurSec', 1], ['blocages dégagés', 'recoveryRate', 'pc'], ['temps inactif', 'idleFrac', 'pc'],
  ['contrôle du palet', 'possessionFrac', 'pc'], ['possession moy. (s)', 'possessionMeanSec', 1], ['instabilité (Δcommande)', 'jerk', 2], ['oscillations de cap/min', 'flipsPerMin', 1], ['m/touche', 'distPerTouch', 1]];
export function formatSummary(s, labels = ['Candidat', 'Adversaire']) {
  const cell = (v, d) => (d === 'pc' ? pc(v) : f2(v, d)), W = 34;
  const head = `V-N-D ${s.W}-${s.D}-${s.L} · buts ${s.gf}-${s.ga} · score ${pc(s.score)} [IC95 ${pc(s.ci[0])}–${pc(s.ci[1])}] · ${s.n} matchs`;
  const side = (s.bySide || []).filter((x) => x.n).map((x) => `candidat côté ${x.side ? 'rouge' : 'bleu'}: ${x.W}-${x.D}-${x.L} buts ${x.gf}-${x.ga} | inactif ${pc(x.focus.idleFrac)}/${pc(x.other.idleFrac)} blocages/min ${f2(x.focus.stuckPerMin, 1)}/${f2(x.other.stuckPerMin, 1)}`);
  return [head, ...warnings(s).map((x) => '⚠ ' + x), ...side, `${''.padEnd(W)}${labels[0].slice(0, 12).padEnd(13)}${labels[1].slice(0, 12)}`,
    ...ROWS.map(([l, k, d]) => `${l.padEnd(W)}${cell(s.focus[k], d).padEnd(13)}${cell(s.other[k], d)}`),
    ...(s.reward ? [`${'récompense (par min)'.padEnd(W)}${f2(s.reward.focus, 0).padEnd(13)}${f2(s.reward.other, 0)}`] : [])].join('\n');
}

// Classement de plusieurs candidats contre le même adversaire, mêmes conditions (même graine, même N). rows = [{ label, s: summary }]
export function formatRanking(rows, n) {
  const gd = (r) => r.s.gf - r.s.ga, sorted = [...rows].sort((a, b) => b.s.score - a.s.score || gd(b) - gd(a)), top = sorted[0];
  const lines = sorted.map((r, i) => `${String(i + 1).padStart(2)}. ${r.label.slice(0, 26).padEnd(27)} ${r.s.W}-${r.s.D}-${r.s.L}  buts ${r.s.gf}-${r.s.ga}  score ${pc(r.s.score)} [${pc(r.s.ci[0])}–${pc(r.s.ci[1])}]${i && r.s.ci[1] >= top.s.ci[0] ? '  ≈ 1er ?' : ''}  inactif ${pc(r.s.focus.idleFrac)}  progr ${f2(r.s.focus.progPerMin, 1)}${r.s.reward ? `  récomp ${f2(r.s.reward.focus, 0)}` : ''}${r.early ? `  ⏹ arrêté à ${r.s.n}/${n} (${r.early})` : ''}`);
  return [`Classement (N = ${n} matchs par candidat, mêmes graines)`, ...lines, '≈ 1er ? : intervalle compatible avec le premier, l’écart n’est pas démontré.'].join('\n');
}
