import test from 'node:test';
import assert from 'node:assert/strict';
import { createReward } from './reward.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 };
const run = (frames, team = 0) => { const R = createReward({ team, arena }); frames.forEach((f) => R.step(f)); return R.totals(); };
const me = (o = {}) => ({ x: 0, z: 0.5, fx: 0, fz: -1, vx: 0, vz: -0.4, f: -1, t: 0, ...o });
const hold = (secs, z0 = 0.4) => Array.from({ length: Math.round(secs * 30) }, (_, i) => ({ puck: { x: 0, z: z0 - 0.4 * (i / 30), vx: 0, vz: -0.4 }, self: me({ z: z0 + 0.1 - 0.4 * (i / 30) }) }));   // robot colle et pousse le palet vers -z (but adverse équipe 0)

test('récompense : la possession rapporte de plus en plus avec sa durée', () => {
  const a = run(hold(1)).pos, b = run(hold(4)).pos; assert.ok(b > 4 * a * 1.15, `${a} / ${b}`);   // plus que linéaire (×1,15 minimum), plafonné
  assert.ok(run(hold(40)).pos < 40 * 1 * 3 * 1.001, 'plafond ×3');
});
test('récompense : but marqué après possession > but sans possession ; but encaissé / contre son camp pénalisés', () => {
  const goal = (poss) => [...(poss ? hold(2.5, 0.4) : []), { puck: { x: 0, z: -1.7, vx: 0, vz: -2 }, self: me({ z: 0.4, vz: 0 }) }];
  const withP = run(goal(true)).goal, without = run(goal(false)).goal; assert.ok(withP >= 19.9 && without === 10, `${withP} / ${without}`);
  const conceded = run([{ puck: { x: 0, z: 1.7, vx: 0, vz: 2 }, self: me({ z: -1, vz: 0 }) }]).goal; assert.equal(conceded, -5);
  const own = run([...hold(0.5, 1.0).map((f) => ({ ...f, puck: { ...f.puck, z: 1.0 + (1.0 - f.puck.z) } })), { puck: { x: 0, z: 1.7, vx: 0, vz: 2 }, self: me({ z: 1.5, vz: 0 }) }]).goal;
  assert.ok(own === -10 || own === -5, `contre son camp : ${own}`);
});
test('récompense : taper sans cesse ne rapporte pas plus que posséder ; inactivité et oscillations pénalisées ; progression signée', () => {
  const taps = Array.from({ length: 120 }, (_, i) => ({ puck: { x: 0, z: 0, vx: 0, vz: 0 }, self: me({ z: (i % 6 < 2 ? 0.05 : 0.6), vz: 0 }) }));   // touche brève 1 pas sur 3, 4 s
  assert.ok(run(taps).touch <= 0.5 * 4 / 0.5 + 1e-9 && run(taps).sum < run(hold(4)).sum);
  const idle = Array.from({ length: 90 }, () => ({ puck: { x: 0, z: -1, vx: 0, vz: 0 }, self: me({ vz: 0 }) })); assert.ok(run(idle).idle < -2.5);
  const jitter = Array.from({ length: 60 }, (_, i) => ({ puck: { x: 0, z: 0, vx: 0, vz: 0 }, self: me({ t: i % 2 ? 1 : -1 }) })); assert.ok(run(jitter).osc < -10);
  assert.ok(run(hold(1)).prog > 0, 'vers le but adverse'); const back = Array.from({ length: 30 }, (_, i) => ({ puck: { x: 0, z: 0.4 + 0.4 * (i / 30), vx: 0, vz: 0.4 }, self: me({ z: 0.5 + 0.4 * (i / 30) }) })); assert.ok(run(back).prog < 0, 'vers son propre but');
  assert.deepEqual(run(hold(2)), run(hold(2)), 'déterministe');
});
