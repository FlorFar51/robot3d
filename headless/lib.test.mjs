import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpec, splitIndices, parseArgs } from './lib.mjs';

test('headless : répartition des matchs en tourniquet, sans perte ni doublon', () => {
  const s = splitIndices(10, 4); assert.deepEqual(s, [[0, 4, 8], [1, 5, 9], [2, 6], [3, 7]]);
  assert.deepEqual(splitIndices(3, 8), [[0], [1], [2]], 'pas plus de processus que de matchs'); assert.equal(splitIndices(40, 7).flat().length, 40);
  assert.equal(new Set(splitIndices(40, 7).flat()).size, 40);
});
test('headless : variantes de modèle et options de la ligne de commande', () => {
  assert.equal(parseSpec('base'), null); assert.deepEqual(parseSpec('m/a.onnx+secours+maintien'), { path: 'm/a.onnx', hold: true, rescue: true });
  assert.deepEqual(parseSpec('m/a.onnx'), { path: 'm/a.onnx', hold: false, rescue: false });
  const o = parseArgs(['--a', 'x.onnx', '--level', '10', '--n', '20', '--duration', '120', '--no-recovery']); assert.equal(o.level, 10); assert.equal(o.recovery, false); assert.equal(o.b, 'base'); assert.equal(o.duration, 120);
  assert.throws(() => parseArgs(['--zzz']));
});
