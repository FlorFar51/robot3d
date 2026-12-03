import test from 'node:test';
import assert from 'node:assert/strict';
import { columns, BLOCKS_2V2, EXTRA_2V2, rowToFrame, frameToRow } from './features.js';
import { createRecorder, parseJSONL } from './recorder.js';
import { buildDataset } from './dataset.js';
import { buildTactics, tacticFeatures, labelWindow, TACTIC_NAMES, ROLES } from './dataset2v2.js';

const arena = { width: 6, length: 10, unit: 1 };
const B = (x, z, o = {}) => ({ x, z, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
const puck0 = { x: 0, z: 0, vx: 0, vz: 0 };

test('2v2 : colonnes, en-tête, aller-retour des lignes avec contexte (score, chrono)', () => {
  assert.equal(columns(BLOCKS_2V2, EXTRA_2V2).length, 6 + 4 * 10 + 3);
  const f = { puck: puck0, blocks: [B(1, 2), B(-1, 3, { ctl: 1 }), B(0, -3, { ctl: 1 }), B(2, -4, { ctl: 1 })], extra: [2, 1, 123.4] };
  const g = rowToFrame(frameToRow(5, 1, f), 4, 3);
  assert.deepEqual(g.extra, [2, 1, 123.4]); assert.equal(g.blocks[3].x, 2); assert.equal(g.blocks[1].ctl, 1);
  const r = createRecorder({ hz: 30, blocks: BLOCKS_2V2, extra: EXTRA_2V2 }); r.start({ team: 0, arena });
  r.tick(1 / 30, () => f); r.tick(1 / 30, () => ({ ...f, extra: [1] })); r.tick(1 / 30, () => ({ ...f, blocks: f.blocks.slice(0, 2) }));   // formats invalides ignorés
  const { header, rows } = parseJSONL(r.toJSONL());
  assert.equal(header.mode, '2v2'); assert.equal(rows.length, 1); assert.equal(rows[0].length, header.cols.length);
});

test('pipelines séparés : le 1v1 ignore les sessions 2v2 et inversement', () => {
  const r2 = createRecorder({ blocks: BLOCKS_2V2, extra: EXTRA_2V2 }); r2.start({ team: 0, arena, hz: 30 });
  r2.tick(1, () => ({ puck: puck0, blocks: [B(0, 1), B(1, 1), B(0, -3), B(1, -3)], extra: [0, 0, 300] }));
  const r1 = createRecorder({}); r1.start({ team: 0, arena, hz: 30 }); r1.tick(1, () => ({ puck: puck0, blocks: [B(0, 1), B(0, -3)] }));
  assert.equal(buildDataset([r2.toJSONL()]).skipped[0].reason, 'mode/schema');
  assert.equal(buildTactics([r1.toJSONL()]).skipped[0].reason, 'mode/schema');
});

const frame = (o = {}) => ({ puck: { x: 0.5, z: -1, vx: 0.2, vz: -0.4 }, blocks: [B(1, 2, { vx: 0.3, vz: -1, fx: 0.2, fz: -0.98 }), B(-1, 3), B(0.5, -2), B(-2, -3)], ...o });
const feat = (f, team = 0) => tacticFeatures({ blocks: f.blocks, puck: f.puck, arena, team, score: [2, 1], timeLeft: 150 });

test('features tactiques : dimension, symétrie d’équipe, ordre canonique des adversaires', () => {
  const f = frame(), a = feat(f); assert.equal(a.length, TACTIC_NAMES.length); assert.ok(a.every(Number.isFinite));
  const m = (o) => ({ ...o, x: -o.x, z: -o.z, vx: -o.vx, vz: -o.vz, fx: -o.fx, fz: -o.fz });
  const b = feat({ puck: m(f.puck), blocks: f.blocks.map(m) }, 1); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, TACTIC_NAMES[i]));   // même situation vue de l'équipe 1
  const sw = feat({ ...f, blocks: [f.blocks[0], f.blocks[1], f.blocks[3], f.blocks[2]] }); a.forEach((v, i) => assert.ok(Math.abs(v - sw[i]) < 1e-9));   // opp1/opp2 permutés
});

test('symétrie gauche/droite : règle de miroir de train_2v2.py (colonnes en x, vx, fx inversées)', () => {
  const f = frame(), mir = (o) => ({ ...o, x: -o.x, vx: -o.vx, fx: -o.fx }), a = feat(f), b = feat({ puck: mir(f.puck), blocks: f.blocks.map(mir) });
  TACTIC_NAMES.forEach((n, i) => { const neg = /(^|_)(x|vx|fx)$/.test(n); assert.ok(Math.abs(b[i] - (neg ? -a[i] : a[i])) < 1e-9, n); });
});

const win = (fn, n = 31) => Array.from({ length: n }, (_, i) => fn(i / (n - 1)));
const ctx = { arena, team: 0 };

test('rôles : attaque (le plus proche du palet), défense (reste dans sa moitié), soutien (ailleurs)', () => {
  const atk = labelWindow(win((u) => ({ puck: puck0, blocks: [B(0, 2 - 1.8 * u), B(2, 4)] })), 0, ctx);
  assert.equal(ROLES[atk.role], 'attack'); assert.ok(atk.target[1] < 0.1);
  const def = labelWindow(win(() => ({ puck: puck0, blocks: [B(0, 4), B(0, 0.5)] })), 0, ctx); assert.equal(ROLES[def.role], 'defend'); assert.ok(def.target[1] > 0.7);
  const sup = labelWindow(win(() => ({ puck: { x: 0, z: -3, vx: 0, vz: 0 }, blocks: [B(2, -0.2), B(0, -2.5)] })), 0, ctx); assert.equal(ROLES[sup.role], 'support');
  const t1 = labelWindow(win((u) => ({ puck: puck0, blocks: [B(0, -2 + 1.8 * u), B(2, -4)] })), 0, { arena, team: 1 }); assert.equal(ROLES[t1.role], 'attack');   // équipe 1 : repère retourné
});

const session = (n, { ctl = [0, 1], brk = -1 } = {}) => {
  const r = createRecorder({ hz: 30, blocks: BLOCKS_2V2, extra: EXTRA_2V2 }); r.start({ team: 0, arena, hz: 30 });
  for (let i = 0; i < n; i++) { if (i === brk) r.pause(); r.tick(1 / 30, () => ({ puck: puck0, blocks: [B(0, 3 - 3 * Math.min(1, i / 60), { ctl: ctl[0] }), B(2, 4, { ctl: ctl[1] }), B(0, -3, { ctl: 1 }), B(1, -3, { ctl: 1 })], extra: [0, 0, 250] })); }
  return r.toJSONL();
};

test('dataset tactique : exemples humains seulement, fenêtres à cheval sur une coupure ignorées, 2 humains = 2 perspectives', () => {
  const one = buildTactics([session(120)], [], { stride: 10 }), n1 = one.X.length;
  assert.ok(n1 > 5); assert.equal(one.sessions[0].humans, 1); assert.equal(one.roleCounts.reduce((a, b) => a + b), n1);
  const cut = buildTactics([session(120, { brk: 60 })], [], { stride: 10 }); assert.ok(cut.X.length < n1);
  const two = buildTactics([session(120, { ctl: [0, 0] })], [], { stride: 10 }); assert.equal(two.X.length, 2 * n1);
  const ix = TACTIC_NAMES.indexOf('self_x'), ax = TACTIC_NAMES.indexOf('ally_x');
  assert.ok(Math.abs(two.X[0][ix] - two.X[1][ax]) < 1e-9 && Math.abs(two.X[0][ax] - two.X[1][ix]) < 1e-9);   // perspective échangée
  assert.equal(buildTactics([session(120, { ctl: [1, 1] })]).X.length, 0);
  assert.equal(buildTactics([session(120)], ['a'], { stride: 10 }).skipped.length, 0);
});
