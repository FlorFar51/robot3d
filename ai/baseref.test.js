import test from 'node:test';
import assert from 'node:assert/strict';
import { baseCommand } from './baseref.js';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });

test('IA de base en référence : mêmes conventions que le jeu (tourne vers le palet, avance quand aligné)', () => {
  const at = (puck, self = {}) => baseCommand({ self: { x: 0, z: 1, fx: 0, fz: -1, ...self }, puck, arena, team: 0 });
  assert.ok(at({ x: 0.4, z: -0.5 })[1] > 0, 'palet à droite : tourner à droite');
  assert.ok(at({ x: -0.4, z: -0.5 })[1] < 0, 'palet à gauche : tourner à gauche');
  assert.deepEqual(at({ x: 0, z: 1.4 }, { z: 0 }).map(Math.abs), [0, 1], 'palet dans le dos : pivoter sur place');
  assert.ok(at({ x: 0, z: -1 })[0] < 0, 'palet en face : crochets en avant');
  assert.deepEqual(at({ x: 0.3, z: -0.4 }), at({ x: 0.3, z: -0.4 }), 'fonction pure : même état, même commande');
});

// 20 lignes modèle lentes, 20 lignes modèle rapides, 20 lignes humaines
const session = () => {
  const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30 });
  for (let i = 0; i < 60; i++) r.tick(1 / 30, () => ({ team: 0, puck: { x: 0.3, z: -0.6, vx: 0, vz: 0 }, blocks: [blk(i < 20 ? { ctl: 2 } : i < 40 ? { ctl: 2, vz: -0.5, f: -1 } : { f: -1, vz: -0.5 }), blk({ x: 0.5, z: -1, ctl: 1 })] }));
  return r.toJSONL();
};
test('dataset --ref : seuls les états lents conduits par le modèle sont étiquetés par l’IA de base, à poids faible', () => {
  const a = buildDataset([session()]), b = buildDataset([session()], [], { ref: true });
  assert.equal(b.src.filter((s) => s === 'r').length, 20); assert.equal(b.src.filter((s) => s === 'h').length, 20);
  assert.deepEqual(b.X.slice(0, 20), a.X); assert.deepEqual(b.Y.slice(0, 20), a.Y, 'les lignes humaines sont inchangées');
  const k = b.src.indexOf('r'); assert.equal(b.w[k], 0.3);
  assert.deepEqual(b.Y[k], baseCommand({ self: blk(), puck: { x: 0.3, z: -0.6 }, arena, team: 0 }).map((v) => Math.round(v * 1e5) / 1e5));
  assert.equal(buildDataset([session()], [], { ref: { mode: 'all', weight: 0.1 } }).src.filter((s) => s === 'r').length, 40);
  assert.ok(!buildDataset([session()]).src.includes('r') && !('ref' in a), 'option désactivée par défaut');
});
