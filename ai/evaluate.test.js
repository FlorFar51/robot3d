import test from 'node:test';
import assert from 'node:assert/strict';
import { createTracker, derive, emptySums } from './metrics.js';
import { runEvaluation, summarize, wilson, formatSummary, warnings, formatRanking } from './evaluate.js';

const dt = 1 / 60, L = 10;
const robot = (team, o = {}) => ({ team, x: 0, z: team === 0 ? 3 : -3, fx: 0, fz: team === 0 ? -1 : 1, vx: 0, vz: 0, f: 0, t: 0, stuck: false, ...o });
const st = (o = {}) => ({ phase: 'play', score: [0, 0], puck: { x: 0, z: 0, vx: 0, vz: 0 }, robots: [robot(0), robot(1)], ...o });

test('métriques : touche = front montant avec hystérésis, temps de 1re touche, alignement', () => {
  const tr = createTracker({ dt, arenaL: L });
  for (let i = 0; i < 60; i++) tr.update(st());                                        // 1 s sans contact
  for (let i = 0; i < 30; i++) tr.update(st({ robots: [robot(0, { z: 0.8 }), robot(1)] }));   // contact prolongé = 1 seule touche
  const [a, b] = tr.result(), d = derive(a);
  assert.equal(a.touches, 1); assert.equal(b.touches, 0);
  assert.ok(Math.abs(d.recoverySec - 1) < 0.05, `rec=${d.recoverySec}`);
  assert.ok(d.approachAlign > 0.99);                                                    // robot 0 en +z derrière le palet, but adverse en -z
  assert.ok(d.headingErrDeg < 1);
});

test('métriques : poussée réussie (gain de vitesse vers le but adverse), interception, blocage, inactivité', () => {
  const tr = createTracker({ dt, arenaL: L, unit: 1 });
  tr.update(st({ puck: { x: 0, z: 0.5, vx: 0, vz: -2 }, robots: [robot(0, { z: 1.5 }), robot(1)] }));   // touche un palet déjà mobile
  for (let i = 0; i < 30; i++) tr.update(st({ puck: { x: 0, z: -1, vx: 0, vz: -5 }, robots: [robot(0, { z: 1.5, stuck: i > 10 }), robot(1)] }));
  const a = tr.result()[0], d = derive(a);
  assert.equal(a.inter, 1); assert.equal(a.stuck, 1); assert.equal(a.pushN, 1); assert.equal(a.pushOk, 1);
  assert.ok(d.idleFrac > 0.5 && d.stuckPerMin > 0);
  assert.equal(tr.result()[1].touches, 0);
});

test('métriques : hors jeu = ignoré ; mise en jeu sans touche comptée', () => {
  const tr = createTracker({ dt, arenaL: L });
  for (let i = 0; i < 100; i++) tr.update(st({ phase: 'countdown' }));
  tr.update(st()); tr.update(st({ phase: 'goal' }));
  const [a] = tr.result(); assert.equal(a.play, dt); assert.equal(a.noTouchRel, 1);
});

test('wilson : bornes cohérentes, élargies quand N est petit', () => {
  const [l1, h1] = wilson(0.5, 10), [l2, h2] = wilson(0.5, 100);
  assert.ok(l1 < l2 && h1 > h2 && l2 > 0.39 && h2 < 0.61); assert.deepEqual(wilson(0, 0), [0, 1]);
});

const fakeEnv = (scores) => {
  let g = -1, k = 0, cur, log = [];
  return { log, dt, check: () => null, begin: () => log.push('begin'), end: () => log.push('end'),
    reset(mt, lvl) { g++; k = 0; cur = { mt, lvl }; log.push(['reset', mt, lvl]); }, step() { k++; }, settle: async () => {},
    state: () => ({ phase: k >= 5 ? 'ended' : 'play', score: scores[g], puck: { x: 0, z: 0, vx: 0, vz: 0 }, robots: [robot(0), robot(1)] }) };
};

test('runner : côtés alternés, agrégation V-N-D, begin/end toujours appelés', async () => {
  const env = fakeEnv([[0, 2], [1, 1], [3, 0], [0, 1]]);   // match i : focus = i%2 (0,1,0,1) -> focus=0:L, focus=1:D, focus=0:W, focus=1:W
  const r = await runEvaluation({ env, n: 4, level: 7, arenaL: L });
  assert.deepEqual([r.summary.W, r.summary.D, r.summary.L], [2, 1, 1]); assert.deepEqual([r.summary.gf, r.summary.ga], [5, 3]);
  assert.deepEqual(env.log.filter((x) => Array.isArray(x)).map((x) => x[1]), [0, 1, 0, 1]); assert.equal(env.log.at(-1), 'end');
  assert.ok(formatSummary(r.summary).includes('V-N-D 2-1-1'));
});

test('runner : graines par match, annulation, erreurs de vérification', async () => {
  const env = fakeEnv([[1, 0], [1, 0]]), seeds = []; env.seed = (x) => seeds.push(x);
  await runEvaluation({ env, n: 2, seed: 100, arenaL: L }); assert.deepEqual(seeds, [100, 101]);
  const e2 = fakeEnv([[1, 0]]); let c = false; e2.step = () => { c = true; };
  const r2 = await runEvaluation({ env: e2, n: 5, arenaL: L, cancelled: () => c }); assert.equal(r2.n, 0); assert.equal(e2.log.at(-1), 'end');
  await assert.rejects(runEvaluation({ env: { ...fakeEnv([]), check: () => 'humains présents' }, n: 1, arenaL: L }), /humains/);
});

test('summarize : match interrompu signalé, vide sans plantage', () => {
  assert.equal(summarize([]).n, 0);
  const z = emptySums(), s = summarize([{ focus: 0, score: [0, 0], timeout: true, metrics: [z, z] }]);
  assert.equal(s.timeouts, 1); assert.equal(s.D, 1);
});

test('détail par côté dans le résumé', async () => {
  const r = await runEvaluation({ env: fakeEnv([[0, 2], [1, 1], [3, 0], [0, 1]]), n: 4, arenaL: L });
  assert.deepEqual(r.summary.bySide.map((x) => [x.n, x.W, x.D, x.L]), [[2, 1, 0, 1], [2, 1, 1, 0]]);
  assert.ok(formatSummary(r.summary).includes('candidat côté rouge'));
});

test('avertissements : victoires sans maîtrise et petit échantillon', () => {
  const s = { n: 10, score: 0.9, timeouts: 1, focus: { idleFrac: 0.66, stuckPerMin: 28, possessionFrac: 0.08, recoveryRate: 0.4 } }, w = warnings(s).join(' | ');
  assert.match(w, /N = 10/); assert.match(w, /Victoires sans maîtrise.*inactif 66 %.*28 blocages\/min.*possession 8 %.*dégagés 40 %/); assert.match(w, /interrompu/);
  assert.deepEqual(warnings({ n: 30, score: 0.9, timeouts: 0, focus: { idleFrac: 0.1, stuckPerMin: 2, possessionFrac: 0.4, recoveryRate: 1 } }), []);
});

test('nouvelles métriques : durée et taux de dégagement des blocages, possession, recherche, progression, oscillations', () => {
  const tr = createTracker({ dt, arenaL: L });
  const far = (o = {}) => st({ puck: { x: 0, z: -4, vx: 0, vz: 0 }, robots: [robot(0, { z: 4, ...o }), robot(1)] });
  for (let i = 0; i < 60; i++) tr.update(far({ stuck: i >= 10 && i < 40 }));                     // 1 blocage de 0,5 s, dégagé ; robot loin et immobile = recherche
  for (let i = 0; i < 30; i++) tr.update(far({ stuck: true }));                                  // 2e blocage jamais dégagé avant la fin du jeu
  tr.update(st({ phase: 'goal' }));
  const d = derive(tr.result()[0]);
  assert.equal(tr.result()[0].stuck, 2); assert.equal(tr.result()[0].stuckEnd, 1);
  assert.ok(Math.abs(d.stuckDurSec - 0.5) < 0.05, `dur=${d.stuckDurSec}`); assert.equal(d.recoveryRate, 0.5); assert.ok(d.searchFrac > 0.9);
  const t2 = createTracker({ dt, arenaL: L });
  for (let i = 0; i < 30; i++) t2.update(st({ puck: { x: 0, z: 0.5 - i * 0.02, vx: 0, vz: -1 }, robots: [robot(0, { z: 1.2 }), robot(1)] }));   // touche puis le palet avance vers -z
  const e = derive(t2.result()[0]); assert.ok(e.progPerMin > 0 && e.possessionFrac > 0.5);
  const t3 = createTracker({ dt, arenaL: L });
  for (let i = 0; i < 60; i++) t3.update(st({ robots: [robot(0, { t: i % 2 ? 1 : -1, f: -1 }), robot(1)] }));
  const g = derive(t3.result()[0]); assert.ok(g.flipsPerMin > 1000 && g.jerk > 1);                // cap qui oscille à chaque pas = très instable
});

test('classement : trié par score, égalités possibles signalées par les intervalles', () => {
  const mk = (W, D, L, gf, ga) => { const n = W + D + L, score = (W + 0.5 * D) / n; return { W, D, L, gf, ga, n, score, ci: wilson(score, n), focus: { idleFrac: 0.2, progPerMin: 1.5 } }; };
  const txt = formatRanking([{ label: 'B', s: mk(14, 0, 16, 40, 44) }, { label: 'A', s: mk(18, 0, 12, 50, 41) }, { label: 'C', s: mk(2, 0, 28, 10, 90) }], 30).split('\n');
  assert.match(txt[1], /^ 1\. A/); assert.match(txt[2], /^ 2\. B.*≈ 1er \?/); assert.match(txt[3], /^ 3\. C/); assert.ok(!/≈ 1er/.test(txt[3]));
});
