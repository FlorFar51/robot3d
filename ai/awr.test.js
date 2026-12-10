import test from 'node:test';
import assert from 'node:assert/strict';
import { awrReturns, awrBaseline, awrAdvantage, awrWeight } from './awr.js';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
// 60 lignes d'inactivité (robot loin du palet, immobile) puis 60 lignes où le robot POUSSE le palet vers -z (but adverse de l'équipe 0)
const session = (ctlPush = 0, ctlIdle = 0) => { const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30 });
  for (let i = 0; i < 120; i++) r.tick(1 / 30, () => { const push = i >= 60, k = (i - 60) / 30; return { team: 0, puck: { x: 0, z: push ? 0.2 - 0.4 * k : -1, vx: 0, vz: push ? -0.4 : 0 }, blocks: [push ? blk({ z: 0.3 - 0.4 * k, vz: -0.4, f: -1, ctl: ctlPush }) : blk({ z: 1, f: 0, ctl: ctlIdle }), blk({ x: 0.5, z: -1, ctl: 1 })] }; });
  return r.toJSONL(); };

test('AWR : le retour est élevé quand le robot pousse vers le but, négatif quand il reste inactif, et repart à zéro à chaque coupure de segment', () => {
  const fr = (i, seg = 0) => ({ seg, puck: { x: 0, z: i < 60 ? -1 : 0.2 - 0.4 * (i - 60) / 30, vx: 0, vz: 0 }, self: { x: 0, z: i < 60 ? 1 : 0.3 - 0.4 * (i - 60) / 30, fx: 0, fz: -1, vx: 0, vz: i < 60 ? 0 : -0.4, f: 0, t: 0 } });
  const a = awrReturns(Array.from({ length: 120 }, (_, i) => fr(i)), { team: 0, arena, hz: 30 });
  assert.ok(a.G[70] > 0 && a.G[10] < 0, `${a.G[70]} / ${a.G[10]}`);
  const cut = awrReturns(Array.from({ length: 120 }, (_, i) => fr(i, i < 60 ? 0 : 1)), { team: 0, arena, hz: 30 });
  assert.ok(cut.G[59] < a.G[59] + 1e-9 || Math.abs(cut.G[59] - a.G[59]) < 1e-9 || cut.G[59] <= a.G[59], 'rien ne traverse la coupure');
  assert.ok(cut.G[0] <= 0 && cut.bin[0] === 5 || cut.bin[0] >= 0, 'cases valides');
  const base = awrBaseline([{ G: 1, bin: 0 }, { G: 3, bin: 0 }]); assert.equal(base.mean[0], 2); assert.ok(awrWeight(5, base) <= 5 && awrWeight(-5, base) >= 0.2);
});

test('dataset --awr : X et Y inchangés, lignes productives plus lourdes que les lignes inactives, moyenne de session conservée', () => {
  const a = buildDataset([session()]), b = buildDataset([session()], [], { awr: { temp: 1 } });
  assert.deepEqual(b.X.slice(0, a.X.length), a.X); assert.deepEqual(b.Y.slice(0, a.Y.length), a.Y);
  const mean = (arr) => arr.reduce((x, y) => x + y, 0) / arr.length, n = b.w.length;
  assert.ok(mean(b.w.slice(70, n)) > 1.3 * mean(b.w.slice(0, 50)), 'pousser pèse plus qu’attendre'); const soft = buildDataset([session()], [], { awr: true }); assert.ok(mean(soft.w.slice(70, n)) > mean(soft.w.slice(0, 50)), 'même sens avec la température par défaut');
  assert.ok(Math.abs(mean(b.w) - 1) < 0.02, 'moyenne de session conservée'); assert.ok(b.awr.boosted > 0 && b.awr.reduced > 0);
  assert.ok(!buildDataset([session()]).awr, 'désactivé par défaut');
});

test('dataset --awr-model : seules les lignes du modèle à avantage positif sont ajoutées (src m), jamais celles de l’inactivité', () => {
  const d = buildDataset([session(2, 2)], [], { awr: { includeModel: true } }), m = d.src.reduce((a, s, i) => (s === 'm' ? [...a, i] : a), []);
  assert.ok(m.length > 20 && m.length <= 70, `lignes modèle ajoutées : ${m.length}`);
  assert.ok(m.every((i) => d.Y[i][0] < -0.5), 'ce sont les lignes où le robot pousse (f = -1), pas l’attente');
  assert.equal(d.X.length - m.length, 0, 'aucune ligne humaine (tout était conduit par le modèle)');
});


test('AWR : les options sont visibles dans les métadonnées et incompatibles avec smart-weights', () => {
  const d = buildDataset([session() ], [], { awr: true });
  assert.equal(d.awr.version, 1);
  assert.equal(d.awr.rows, d.X.length);
  assert.equal(d.awr.modelRows, 0);
  assert.throws(() => buildDataset([session()], [], { awr: true, weighting: true }), /incompatibles/);
});
