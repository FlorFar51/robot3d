import test from 'node:test';
import assert from 'node:assert/strict';
import { egoFeatures, FEATURE_NAMES, columns, BLOCKS_1V1 } from './features.js';
import { createRecorder } from './recorder.js';
import { buildDataset } from './dataset.js';
import { createController, loadPolicy } from './policy.js';

const arena = { width: 6, length: 10, unit: 1 };
const blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
const session = (cmds, { ctl = 0, brkAt = -1, team = 0 } = {}) => {
  const r = createRecorder({ hz: 30 }); r.start({ team, arena, hz: 30 });
  cmds.forEach(([f, t], i) => { if (i === brkAt) r.pause(); r.tick(1 / 30, () => ({ team, puck: { x: 0.2, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f, t, x: i * 0.01 }), blk({ z: -2, ctl: 1 })].map((b, k) => (k === 0 ? { ...b, ctl } : b)) })); });
  return r.toJSONL();
};

test('dataset : cible = commande de la ligne, entrée prev = commande de la ligne précédente (pas de fuite)', () => {
  const d = buildDataset([session([[-1, 0.5], [-0.5, -0.25], [0, 1]])]), i = FEATURE_NAMES.indexOf('prev_f'), j = FEATURE_NAMES.indexOf('prev_t');
  assert.deepEqual(d.Y, [[-1, 0.5], [-0.5, -0.25], [0, 1]]);
  assert.deepEqual([d.X[0][i], d.X[0][j]], [0, 0]);
  assert.deepEqual([d.X[1][i], d.X[1][j]], [-1, 0.5]);
  assert.deepEqual([d.X[2][i], d.X[2][j]], [-0.5, -0.25]);
});

test('dataset : prev remis à 0 au début d’un nouveau segment', () => {
  const d = buildDataset([session([[-1, 1], [-1, 1], [-1, 1]], { brkAt: 2 })]), i = FEATURE_NAMES.indexOf('prev_f');
  assert.equal(d.X[1][i], -1); assert.equal(d.X[2][i], 0);
});

test('dataset : sessions pilotées par IA ignorées, arène différente ignorée, équipes séparées par sid', () => {
  const other = session([[0, 0]]).replace('"width":6', '"width":7');
  const d = buildDataset([session([[1, 0]]), session([[1, 0]], { ctl: 1 }), other, session([[1, 0], [1, 0]], { team: 1 })]);
  assert.equal(d.X.length, 3); assert.deepEqual(d.sid, [0, 2, 2]); assert.equal(d.skipped.length, 1);
  assert.equal(d.skipped[0].reason, 'arène différente');
});

test('symétrie gauche/droite : règle de miroir utilisée par train_1v1.py', () => {
  const NEG = ['puck_l', 'puck_sin', 'puck_vl', 'self_vl', 'self_w', 'opp_l', 'opp_vl', 'goalAtk_l', 'goalOwn_l', 'prev_t'];
  const mir = (b) => ({ ...b, x: -b.x, fx: -b.fx, vx: -b.vx, w: -b.w, t: -b.t });
  const s = blk({ x: 0.7, z: 2, fx: 0.3, fz: -0.95, vx: 0.4, vz: -1, w: 0.8, f: -0.6, t: 0.4 }), o = blk({ x: -1, z: -3, vx: 0.2, vz: 0.5 }), p = { x: 1.1, z: -0.5, vx: -0.3, vz: 0.2 };
  const a = egoFeatures({ self: s, opp: o, puck: p, arena, team: 0 }), b = egoFeatures({ self: mir(s), opp: mir(o), puck: { ...p, x: -p.x, vx: -p.vx }, arena, team: 0 });
  FEATURE_NAMES.forEach((n, k) => {
    const expect = NEG.includes(n) ? -a[k] : n === 'wall_xp' ? a[FEATURE_NAMES.indexOf('wall_xm')] : n === 'wall_xm' ? a[FEATURE_NAMES.indexOf('wall_xp')] : a[k];
    assert.ok(Math.abs(b[k] - expect) < 1e-9, n);
  });
});

test('contrôleur : cadence 30 Hz, pas d’inférences empilées, prev = dernière sortie, bornage et NaN', async () => {
  const calls = []; let release;
  const policy = { run: (feat) => { calls.push(feat); return new Promise((r) => { release = () => r([5, Number.NaN]); }); } };
  const c = createController(policy, { hz: 30 }), inp = () => ({ self: blk(), opp: blk({ z: -2 }), puck: { x: 0, z: -1, vx: 0, vz: 0 }, team: 0, arena });
  for (let i = 0; i < 10; i++) c.cmd('r', 1 / 120, inp);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.length, 1);                                   // une seule inférence en vol
  release(); await new Promise((r) => setImmediate(r));
  assert.deepEqual(c.cmd('r', 0, inp), { f: 0, t: 0 });            // NaN rejeté : on garde l’ancienne commande
  const pi = FEATURE_NAMES.indexOf('prev_f');
  const ok = { run: async () => [5, -0.2] }, c2 = createController(ok, { hz: 30 });
  c2.cmd('r', 1 / 30, inp); await new Promise((r) => setImmediate(r));
  assert.deepEqual(c2.cmd('r', 0, inp), { f: 1, t: -0.2 });        // f borné à 1
  const seen = []; const c3 = createController({ run: async (f) => { seen.push(f[pi]); return [-0.4, 0]; } }, { hz: 30 });
  for (let k = 0; k < 3; k++) { c3.cmd('r', 1 / 30, inp); await new Promise((r) => setImmediate(r)); }
  assert.deepEqual(seen, [0, -0.4, -0.4]);
});

test('contrôleur : une erreur d’inférence ne bloque pas le robot', async () => {
  const c = createController({ run: async () => { throw new Error('x'); } }, { hz: 30 }), inp = () => ({ self: blk(), opp: blk(), puck: { x: 0, z: 0, vx: 0, vz: 0 }, team: 0, arena });
  c.cmd('r', 1 / 30, inp); await new Promise((r) => setImmediate(r));
  assert.deepEqual(c.cmd('r', 1 / 30, inp), { f: 0, t: 0 }); assert.equal(c.errors, 1);
});

test('loadPolicy refuse un modèle dont les features ne correspondent pas', async () => {
  await assert.rejects(loadPolicy(new ArrayBuffer(1), { kind: 'ctrl1v1', feature_names: ['a'] }, {}), /Features/);
  await assert.rejects(loadPolicy(new ArrayBuffer(1), { kind: 'autre', feature_names: FEATURE_NAMES }, {}), /incompatible/);
});

test('loadPolicy : les inférences sont sérialisées par session (jamais deux sess.run en même temps) et les erreurs sont conservées', async () => {
  let running = 0, maxRunning = 0, fail = false;
  const ort = { Tensor: class { constructor(t, d, s) { this.data = d; } }, InferenceSession: { create: async () => ({ run: async () => { running++; maxRunning = Math.max(maxRunning, running); await new Promise((r) => setTimeout(r, 5)); running--; if (fail) throw new Error('Session already started'); return { cmd: { data: [0.5, -0.5] } }; } }) } };
  const { loadPolicy, createController } = await import('./policy.js'); const { FEATURE_NAMES } = await import('./features.js');
  const pol = await loadPolicy(new Uint8Array(1), { kind: 'ctrl1v1', feature_names: FEATURE_NAMES }, ort), f = new Array(FEATURE_NAMES.length).fill(0);
  await Promise.all([pol.run(f), pol.run(f), pol.run(f)]); assert.equal(maxRunning, 1, 'jamais d’appels concurrents');
  fail = true; const c = createController(pol), gi = () => ({ self: { x: 0, z: 0, fx: 0, fz: -1, vx: 0, vz: 0, w: 0 }, opp: { x: 0, z: 1, fx: 0, fz: 1, vx: 0, vz: 0, w: 0 }, puck: { x: 0, z: 0.5, vx: 0, vz: 0 }, arena: { width: 1.65, length: 3.3, unit: 0.1 }, team: 0 });
  c.cmd('a', 1, gi); await c.settle(); assert.equal(c.errors, 1); assert.match(c.lastError, /already started/);
});

test('loadPolicy : file unique pour TOUTES les sessions (candidat et adversaire n’appellent jamais le moteur en même temps)', async () => {
  let running = 0, maxRunning = 0;
  const mk = () => ({ run: async () => { running++; maxRunning = Math.max(maxRunning, running); await new Promise((r) => setTimeout(r, 3)); running--; return { cmd: { data: [0, 0] } }; } });
  const ort = { Tensor: class { constructor(t, d) { this.data = d; } }, InferenceSession: { create: async () => mk() } };
  const { loadPolicy } = await import('./policy.js'); const { FEATURE_NAMES } = await import('./features.js'), f = new Array(FEATURE_NAMES.length).fill(0);
  const a = await loadPolicy(new Uint8Array(1), { kind: 'ctrl1v1', feature_names: FEATURE_NAMES }, ort), b = await loadPolicy(new Uint8Array(1), { kind: 'ctrl1v1', feature_names: FEATURE_NAMES }, ort);
  await Promise.all([a.run(f), b.run(f), a.run(f), b.run(f)]); assert.equal(maxRunning, 1);
});
