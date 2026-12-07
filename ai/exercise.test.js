import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';
import { makeScenario, SCENARIOS } from './scenarios.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
const session = (n) => { const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30 }); for (let i = 0; i < n; i++) r.tick(1 / 30, () => ({ team: 0, puck: { x: 0.2, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f: -0.5 + 0.01 * i }), blk({ x: 0.5, z: -1, ctl: 1 })] })); return r.toJSONL(); };
const names = ['rpl-1v1-a.jsonl', 'rpl-exo-turn.jsonl'], texts = () => [session(100), session(20)];
const part = (d, k) => d.w.reduce((a, v, i) => a + (d.src[i] === k ? v : 0), 0);

test('exercices pilotés : la part de la perte est fixée (share), pas un multiplicateur aveugle', () => {
  const d = buildDataset(texts(), names, { exercise: { share: 0.3 } });
  assert.equal(d.src.filter((s) => s === 'e').length, 20);
  const tot = d.w.reduce((a, b) => a + b); assert.ok(Math.abs(part(d, 'e') / tot - 0.3) < 0.01, `part ${part(d, 'e') / tot}`);
  assert.ok(d.exercise.mult > 1 && Math.abs(d.exercise.share - 0.3) < 0.01);
  assert.ok(d.w.filter((_, i) => d.src[i] === 'h').every((v) => v === 1), 'les autres lignes ne changent pas');
});
test('exercices pilotés : multiplicateur brut possible (×100), enregistré, désactivé par défaut', () => {
  const d = buildDataset(texts(), names, { exercise: { mult: 100 } });
  assert.ok(d.w.filter((_, i) => d.src[i] === 'e').every((v) => v === 100)); assert.equal(d.exercise.mult, 100); assert.ok(d.exercise.share > 0.9);
  const plain = buildDataset(texts(), names); assert.ok(!plain.src.includes('e') && !plain.exercise && plain.w.every((v) => v === 1));
});

test('nouveaux exercices : push, turn90, turn180, locate (ring Micro, cap et palet cohérents)', () => {
  const A = { width: 1.65, length: 3.3, robotR: 0.162, puckR: 0.01585, goalWidth: 0.52 };
  assert.ok(['push', 'turn90', 'turn180', 'locate'].every((k) => k in SCENARIOS));
  for (const team of [0, 1]) { const own = team === 0 ? 1 : -1;
    for (let i = 0; i < 300; i++) {
      const rnd = ((a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(i + 1);
      const ang = (s) => { const dx = s.puck.x - s.robot.x, dz = s.puck.z - s.robot.z; return (Math.atan2(s.robot.fx * dz - s.robot.fz * dx, s.robot.fx * dx + s.robot.fz * dz) * 180) / Math.PI; };
      const p = makeScenario('push', { ...A, team }, rnd), t9 = makeScenario('turn90', { ...A, team }, rnd), t18 = makeScenario('turn180', { ...A, team }, rnd);
      assert.ok(Math.abs(ang(p)) < 10 && Math.sign(p.robot.fz) === -own, 'push : palet droit devant, cap vers le but adverse');
      assert.ok(Math.abs(Math.abs(ang(t9)) - 90) < 0.5, `turn90 : ${ang(t9)}`);
      assert.ok(Math.abs(Math.abs(ang(t18)) - 180) < 0.5, `turn180 : ${ang(t18)}`);
    } }
});

test('exercices pilotés : les lignes de recul sont retirées (jamais apprises), les autres sessions gardent leur recul', () => {
  const sess = (f) => { const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30 }); for (let i = 0; i < 30; i++) r.tick(1 / 30, () => ({ team: 0, puck: { x: 0.2, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f }), blk({ x: 0.5, z: -1, ctl: 1 })] })); return r.toJSONL(); };
  const d = buildDataset([sess(0.8), sess(0.8)], ['rpl-1v1-a.jsonl', 'rpl-exo-b.jsonl'], { exercise: { share: 0.2 } });
  assert.equal(d.src.filter((s) => s === 'e').length, 0); assert.equal(d.src.filter((s) => s === 'h').length, 30);   // recul de l'exercice retiré, session normale conservée
  const keep = buildDataset([sess(-0.8)], ['rpl-exo-c.jsonl'], { exercise: { share: 0.2 } }); assert.equal(keep.src.filter((s) => s === 'e').length, 30);
  assert.equal(buildDataset([sess(0.8)], ['rpl-exo-b.jsonl'], { exercise: { noBack: false } }).src.filter((s) => s === 'e').length, 30);
});
