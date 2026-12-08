import test from 'node:test';
import assert from 'node:assert/strict';
import { runEvaluation, formatSummary } from './evaluate.js';

const rob = (team, o = {}) => ({ team, x: 0, z: team === 0 ? 0.5 : -1.5, fx: 0, fz: team === 0 ? -1 : 1, vx: 0, vz: -0.3, f: -1, t: 0, stuck: false, ...o });
const env = () => { let k = 0; return { dt: 1 / 30, check: () => null, begin() {}, end() {}, seed() {}, reset() { k = 0; }, step() { k++; }, settle: async () => {}, state: () => ({ phase: k >= 90 ? 'ended' : k < 5 ? 'countdown' : 'play', score: [1, 0], puck: { x: 0, z: 0.4, vx: 0, vz: 0 }, robots: [rob(0), rob(1)] }) }; };

test('évaluation : la récompense par minute est mesurée pour chaque camp, hors compte à rebours, et affichée', async () => {
  const r = await runEvaluation({ env: env(), n: 2, arenaL: 3.3, unit: 0.1 });
  assert.ok(r.matches[0].reward[0] > r.matches[0].reward[1], 'le robot au contact du palet gagne plus');
  assert.ok(Math.abs(r.matches[0].rewardSec - 85 / 30) < 1e-9, 'seulement les phases de jeu');
  assert.ok(r.summary.reward.focus !== undefined && r.summary.reward.other !== undefined);
  assert.match(formatSummary(r.summary), /récompense \(par min\)/);
});
