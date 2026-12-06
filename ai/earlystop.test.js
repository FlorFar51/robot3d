import test from 'node:test';
import assert from 'node:assert/strict';
import { runEvaluation, earlyStopRule, summarize, formatRanking } from './evaluate.js';

const robot = (team) => ({ team, x: 0, z: team === 0 ? 3 : -3, fx: 0, fz: team === 0 ? -1 : 1, vx: 0, vz: 0, f: 0, t: 0, stuck: false });
// faux environnement : chaque match dure 3 pas ; le candidat (focus) gagne si wins(i) est vrai
const fakeEnv = (wins) => { let i = -1, k = 0, focus = 0; return { dt: 1 / 60, check: () => null, begin() {}, end() {}, seed() {}, reset(f) { i++; k = 0; focus = f; }, step() { k++; }, settle: async () => {}, state: () => ({ phase: k >= 3 ? 'ended' : 'play', score: wins(i) ? (focus === 0 ? [1, 0] : [0, 1]) : (focus === 0 ? [0, 1] : [1, 0]), puck: { x: 0, z: 0, vx: 0, vz: 0 }, robots: [robot(0), robot(1)] }) }; };
const run = (wins, shouldStop, n = 20) => runEvaluation({ env: fakeEnv(wins), n, arenaL: 10, shouldStop });

test('arrêt anticipé : un candidat toujours battu est écarté après 8 matchs (nombre pair), un bon candidat va au bout', async () => {
  const strong = { n: 20, ci: [0.8, 1], score: 1 };
  const loser = await run(() => false, earlyStopRule(strong)); assert.equal(loser.n, 8); assert.match(loser.early, /derrière/);
  const winner = await run(() => true, earlyStopRule(strong)); assert.equal(winner.n, 20); assert.equal(winner.early, null);
});

test('arrêt anticipé : aucune règle sans meilleur de référence, ni avec un référent trop court, ni à nombre impair', async () => {
  assert.equal((await run(() => false, earlyStopRule(undefined))).n, 20, 'premier candidat : jamais écarté');
  assert.equal((await run(() => false, earlyStopRule({ n: 4, ci: [0.9, 1] }))).n, 20, 'référent < 8 matchs');
  const rule = earlyStopRule({ n: 20, ci: [0.8, 1] }); assert.equal(rule(Array.from({ length: 9 }, () => ({ focus: 0, score: [0, 1], metrics: [{}, {}] }))), false);
});

test('arrêt anticipé : sans règle le comportement est inchangé, et le classement signale les arrêts', async () => {
  const full = await run((i) => i % 2 === 0); assert.equal(full.n, 20); assert.equal(full.early, null);
  const s = (await run(() => false, earlyStopRule({ n: 20, ci: [0.8, 1] }))).summary;
  assert.match(formatRanking([{ label: 'A', s: full.summary }, { label: 'B', s, early: 'clairement derrière le meilleur' }], 20), /arrêté à 8\/20/);
});
