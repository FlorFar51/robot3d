import test from 'node:test';
import assert from 'node:assert/strict';
import { createTracker, derive, emptySums } from './metrics.js';
import { runEvaluation, summarize, wilson, formatSummary } from './evaluate.js';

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
  const r = await runEvaluation({ env, n: 4, mode: 'model', level: 7, arenaL: L });
  assert.deepEqual([r.summary.W, r.summary.D, r.summary.L], [2, 1, 1]); assert.deepEqual([r.summary.gf, r.summary.ga], [5, 3]);
  assert.deepEqual(env.log.filter((x) => Array.isArray(x)).map((x) => x[1]), [0, 1, 0, 1]); assert.equal(env.log.at(-1), 'end');
  assert.ok(formatSummary(r.summary).includes('V-N-D 2-1-1'));
});

test('runner : mode contrôle = aucun modèle, annulation et erreurs de vérification', async () => {
  const env = fakeEnv([[1, 0], [1, 0]]);
  const r = await runEvaluation({ env, n: 2, mode: 'control', level: 5, arenaL: L }); assert.deepEqual(env.log.filter(Array.isArray).map((x) => x[1]), [-1, -1]);
  const e2 = fakeEnv([[1, 0]]); let c = false; e2.step = () => { c = true; };
  const r2 = await runEvaluation({ env: e2, n: 5, arenaL: L, cancelled: () => c }); assert.equal(r2.n, 0); assert.equal(e2.log.at(-1), 'end');
  await assert.rejects(runEvaluation({ env: { ...fakeEnv([]), check: () => 'humains présents' }, n: 1, arenaL: L }), /humains/);
});

test('summarize : match interrompu signalé, vide sans plantage', () => {
  assert.equal(summarize([]).n, 0);
  const z = emptySums(), s = summarize([{ focus: 0, score: [0, 0], timeout: true, metrics: [z, z] }]);
  assert.equal(s.timeouts, 1); assert.equal(s.D, 1);
});
