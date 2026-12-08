import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: -0.3, w: 0, f: -0.5, t: 0, ctl: 0, ...o });
const sess = (n, dagger) => { const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30, dagger }); for (let i = 0; i < n; i++) r.tick(1 / 30, () => ({ team: 0, puck: { x: 0.2, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f: -0.5 + 0.001 * i }), blk({ x: 0.5, z: -1, ctl: 1 })] })); return r.toJSONL(); };
test('composition : chaque groupe reçoit la part de perte demandée, quelle que soit sa taille', () => {
  const d = buildDataset([sess(100, false), sess(300, true), sess(50, false)], ['rpl-1v1-a.jsonl', 'rpl-dagger-b.jsonl', 'rpl-exo-c.jsonl'], { exercise: { pattern: 'exo' }, mix: { demo: 0.6, dagger: 0.25, exo: 0.15 }, daggerWeight: 2 });
  const part = (g) => d.w.reduce((a, v, i) => a + ((d.src[i] === 'e' ? 'exo' : d.sessions[d.sid[i]].dagger ? 'dagger' : 'demo') === g ? v : 0), 0), T = d.w.reduce((a, b) => a + b);
  assert.ok(Math.abs(part('demo') / T - 0.6) < 0.01 && Math.abs(part('dagger') / T - 0.25) < 0.01 && Math.abs(part('exo') / T - 0.15) < 0.01);
  assert.equal(d.mix.rows.demo, 100); assert.equal(d.mix.rows.dagger, 300); assert.equal(d.mix.rows.exo, 50);
  assert.ok(!buildDataset([sess(100, false)]).mix, 'désactivé par défaut');
});
