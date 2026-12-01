import test from 'node:test';
import assert from 'node:assert/strict';
import { columns, BLOCKS_1V1, frameToRow, rowToFrame, egoFeatures, FEATURE_DIM } from './features.js';
import { createRecorder, parseJSONL, SCHEMA } from './recorder.js';
import { createStore, memoryBackend } from './store.js';
import { isEnabled } from './recorder-panel.js';

const blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: -0.5, t: 0.25, ctl: 0, ...o });
const frame = (o = {}) => ({ team: 0, puck: { x: 0.1, z: -1, vx: 0, vz: 0 }, blocks: [blk(), blk({ z: -1, ctl: 1 })], ...o });
const arena = { width: 6, length: 10, unit: 1 };

test('colonnes et ligne : aller-retour sans perte', () => {
  const cols = columns(BLOCKS_1V1), row = frameToRow(1.5, 2, frame());
  assert.equal(row.length, cols.length);
  const f = rowToFrame(row, 2);
  assert.equal(f.seg, 2); assert.equal(f.blocks[0].f, -0.5); assert.equal(f.blocks[1].ctl, 1); assert.equal(f.puck.x, 0.1);
});

test('le format 2v2 est déjà supporté par les colonnes', () => {
  assert.equal(columns(['self', 'ally', 'opp1', 'opp2']).length, 6 + 4 * 10);
});

test('échantillonnage à 30 Hz depuis un pas de 1/120 s', () => {
  const r = createRecorder({ hz: 30 }); r.start();
  for (let i = 0; i < 120; i++) r.tick(1 / 120, () => frame());
  assert.ok(Math.abs(r.samples - 30) <= 1, `samples=${r.samples}`);
  assert.ok(Math.abs(r.duration - 1) < 1e-6);
});

test('getFrame n\'est appelé que quand un échantillon est dû', () => {
  const r = createRecorder({ hz: 30 }); r.start(); let calls = 0;
  for (let i = 0; i < 60; i++) r.tick(1 / 60, () => { calls++; return frame(); });
  assert.equal(calls, r.samples); assert.ok(calls < 60);
});

test('pause incrémente seg ; frame nulle ou mal formée ignorée ; rien avant start', () => {
  const r = createRecorder({ hz: 30 }); r.tick(1, () => frame()); assert.equal(r.samples, 0);
  r.start(); r.tick(1 / 30, () => frame()); r.pause(); r.tick(1 / 30, () => frame());
  r.tick(1 / 30, () => null); r.tick(1 / 30, () => frame({ blocks: [blk()] }));
  const { rows } = r.stop(); assert.deepEqual(rows.map((x) => x[1]), [0, 1]);
});

test('JSONL : en-tête versionné + lignes exploitables', () => {
  const r = createRecorder({ hz: 30 }); r.start({ team: 0 });
  for (let i = 0; i < 10; i++) r.tick(1 / 30, () => frame());
  const { header, rows } = parseJSONL(r.toJSONL());
  assert.equal(header.schema, SCHEMA); assert.equal(header.mode, '1v1'); assert.equal(header.samples, 10);
  assert.equal(rows.length, 10); assert.equal(rows[0].length, header.cols.length);
});

test('features : dimension, finitude, symétrie des équipes', () => {
  const a = frame(), f0 = egoFeatures({ self: a.blocks[0], opp: a.blocks[1], puck: a.puck, arena, team: 0 });
  assert.equal(f0.length, FEATURE_DIM); assert.ok(f0.every(Number.isFinite));
  const m = (b) => ({ ...b, x: -b.x, z: -b.z, fx: -b.fx, fz: -b.fz, vx: -b.vx, vz: -b.vz });   // même situation vue de l'équipe 1
  const f1 = egoFeatures({ self: m(a.blocks[0]), opp: m(a.blocks[1]), puck: { ...a.puck, x: -a.puck.x, z: -a.puck.z }, arena, team: 1 });
  f0.forEach((v, i) => assert.ok(Math.abs(v - f1[i]) < 1e-9, `feature ${i}`));
});

test('features : puck droit devant => angle nul, distance correcte', () => {
  const s = blk({ x: 0, z: 2, fx: 0, fz: -1 }), f = egoFeatures({ self: s, opp: blk({ z: -3 }), puck: { x: 0, z: -1, vx: 0, vz: 0 }, arena, team: 0 });
  assert.ok(Math.abs(f[0] - 3) < 1e-9 && Math.abs(f[1]) < 1e-9 && Math.abs(f[3]) < 1e-9 && Math.abs(f[4] - 1) < 1e-9);
});

test('store : put/list/get/remove, écrasement par id, created conservé', async () => {
  const st = createStore(memoryBackend()), h = { mode: '1v1', schema: 1, samples: 3, duration: 1 };
  const m1 = await st.put({ id: 'a', header: h, jsonl: 'x\n' });
  await st.put({ id: 'b', header: h, jsonl: 'y\n' });
  const m2 = await st.put({ id: 'a', header: { ...h, samples: 9 }, jsonl: 'xx\n' });
  assert.equal(m2.created, m1.created); assert.equal((await st.list()).length, 2);
  assert.equal((await st.get('a')).data, 'xx\n'); assert.equal((await st.list()).find((m) => m.id === 'a').samples, 9);
  await st.remove('a'); assert.equal(await st.get('a'), null);
});

test('activation : désactivé par défaut, ?airec=1 mémorisé, ?airec=0 désactive', () => {
  const store = new Map(), s = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(isEnabled('?mode=hockey', s), false);
  assert.equal(isEnabled('?airec=1', s), true); assert.equal(isEnabled('?mode=hockey', s), true);
  assert.equal(isEnabled('?airec=0', s), false); assert.equal(isEnabled('', s), false);
});
