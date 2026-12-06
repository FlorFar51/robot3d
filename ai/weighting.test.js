import test from 'node:test';
import assert from 'node:assert/strict';
import { rowWeights, normalizeMean, WEIGHT_DEFAULTS } from './weighting.js';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, hz = 30;
const mk = (n, f) => Array.from({ length: n }, (_, i) => { const o = f(i); return { seg: 0, puck: { x: 0, z: 0, vx: 0, vz: 0, ...o.puck }, self: { x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ...o.self } }; });
const W = (frames, o = {}) => rowWeights(frames, { team: 0, arena, hz, ...o });

test('pondération : les états qui précèdent un contact pèsent plus que les états inactifs loin du palet', () => {
  const approach = mk(60, (i) => ({ self: { z: 1 - 0.033 * i, vz: -1, f: -1 }, puck: {} }));   // fonce vers le palet (z = 0) : contact vers la ligne 26
  const idle = mk(60, () => ({ self: { x: 0.6, z: 1.2 }, puck: { x: -0.3, z: -1.2 } }));       // immobile, commandes neutres, palet loin
  const a = W(approach).w, b = W(idle).w;
  assert.ok(a[5] > 1.2 && a[15] > 1.6, `pré-contact attendu : ${a[5]} / ${a[15]}`);
  assert.ok(a[20] > a[5], 'plus le contact est proche, plus le poids est élevé');
  assert.ok(b[10] < 0.5, `inactivité réelle réduite : ${b[10]}`);
});

test('pondération : la progression du palet vers le but adverse après contact est valorisée, le recul est pénalisé', () => {
  const push = (dir) => mk(40, (i) => ({ self: { z: 0.2 - 0.02 * i * dir, vz: -0.6 * dir, f: -1 }, puck: { z: 0.1 - 0.02 * i * dir, vz: -0.6 * dir } }));   // robot au contact, palet poussé
  const good = W(push(1)).w[2], bad = W(push(-1)).w[2];   // équipe 0 attaque -z
  assert.ok(good > bad * 1.5, `${good} vs ${bad}`);
});

test('pondération : défense, réorientation et anticipation ne sont jamais réduites', () => {
  const still = (puck, self = {}) => mk(40, () => ({ self: { x: 0.5, z: 0.2, ...self }, puck }));
  const passive = W(still({ x: -0.5, z: 1.0 })).w[5];                          // palet statique dans notre moitié, robot inactif : réduit
  const defend = W(still({ x: -0.5, z: 1.0, vz: 0.5 }), {}).w[5];             // palet qui file vers NOTRE but (+z pour l'équipe 0) : défense
  assert.ok(passive < 0.5 && defend >= 1, `${passive} / ${defend}`);
  const turn = W(mk(40, (i) => ({ self: { x: 0, z: 1, fx: 0, fz: 1, t: 0.8 }, puck: { x: 0, z: -0.8 } }))).w[3];   // dos au palet et il pivote : réorientation
  assert.ok(turn >= 1, `réorientation préservée : ${turn}`);
});

test('pondération : bornes floor/cap et moyenne ramenée à 1', () => {
  const r = W(mk(80, (i) => ({ self: { z: 1 - 0.02 * i, vz: -0.6, f: -1 }, puck: {} })), { floor: 0.4, cap: 1.5 }).w;
  assert.ok(Math.min(...r) >= 0.4 - 1e-9 && Math.max(...r) <= 1.5 + 1e-9);
  const n = normalizeMean([0.5, 1, 2, 4]); assert.ok(Math.abs(n.reduce((a, b) => a + b) / 4 - 1) < 1e-9);
});

test('pondération : aucune fenêtre ne franchit un changement de segment ni une téléportation', () => {
  const base = mk(60, (i) => ({ self: { z: 1 - 0.033 * i, vz: -1, f: -1 }, puck: {} }));
  const cut = base.map((f, i) => ({ ...f, seg: i < 10 ? 0 : 1 }));                                   // pause à la ligne 10 : le contact (ligne ~26) n'est plus dans la fenêtre
  assert.ok(W(cut).w[5] < W(base).w[5], 'contact après la pause ignoré');
  const tele = base.map((f, i) => (i < 10 ? f : { ...f, self: { ...f.self, z: 0.1 }, puck: { ...f.puck } }));   // saut de 0,9 m dans le même segment (exercice « Placer »)
  assert.ok(W(tele).w[5] < W(base).w[5], 'contact après téléportation ignoré');
});

// --- dataset : pas de fuite du futur dans les entrées ---
const blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
const session = (n, futureShift = 0) => {
  const r = createRecorder({ hz }); r.start({ team: 0, arena, hz });
  for (let i = 0; i < n; i++) r.tick(1 / hz, () => ({ team: 0, puck: { x: 0.2, z: i < 20 ? -1 : -1 + futureShift, vx: 0, vz: 0 }, blocks: [blk({ z: 1 - 0.02 * i, f: -0.5 + 0.01 * i, t: 0.1 }), blk({ x: 0.5, z: -1, ctl: 1 })] }));
  return r.toJSONL();
};
test('dataset : la pondération ne modifie ni X ni Y', () => {
  const a = buildDataset([session(60)]), b = buildDataset([session(60)], [], { weighting: true });
  assert.deepEqual(b.X, a.X); assert.deepEqual(b.Y, a.Y);
  assert.ok(a.w.every((v) => v === 1)); assert.ok(b.w.some((v) => v !== 1));
});
test('dataset : changer uniquement le FUTUR ne change pas les entrées X des lignes passées (seulement leur poids)', () => {
  const a = buildDataset([session(60, 0)], [], { weighting: true }), b = buildDataset([session(60, 0.8)], [], { weighting: true });   // le palet bouge après la ligne 20
  assert.deepEqual(a.X.slice(0, 20), b.X.slice(0, 20));
  assert.notDeepEqual(a.w.slice(0, 20), b.w.slice(0, 20), 'le poids, lui, peut dépendre du futur');
});
test('dataset : moyenne des poids = poids de session (DAgger ×2 conservé) et métadonnées enregistrées', () => {
  const d = buildDataset([session(60)], [], { weighting: true, daggerWeight: 2 });
  assert.ok(Math.abs(d.w.reduce((x, y) => x + y) / d.w.length - 1) < 0.01);   // session non DAgger : moyenne 1
  assert.equal(d.weighting.version, 1); assert.equal(d.weighting.idleWeight, WEIGHT_DEFAULTS.idleWeight); assert.ok(d.sessions[0].weights);
});
