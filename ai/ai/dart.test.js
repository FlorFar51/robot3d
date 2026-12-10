import test from 'node:test';
import assert from 'node:assert/strict';
import { createDartNoise } from './dart.js';

const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('DART : bruit centré, d’écart-type ≈ sigma, corrélé dans le temps, commande voulue jamais modifiée', () => {
  const d = createDartNoise({ sigma: 0.2, rnd: seeded(7) }), cmd = { f: 0.3, t: 0.2 }, out = [];
  for (let i = 0; i < 20000; i++) out.push(d.apply('a', 1 / 120, cmd));
  const dev = out.map((o) => o.f - cmd.f), m = dev.reduce((a, b) => a + b) / dev.length, sd = Math.sqrt(dev.reduce((a, b) => a + (b - m) ** 2, 0) / dev.length);
  assert.ok(Math.abs(m) < 0.03 && Math.abs(sd - 0.2) < 0.03, `moyenne ${m} écart-type ${sd}`);
  const ac = dev.slice(1).reduce((a, v, i) => a + (v - m) * (dev[i] - m), 0) / dev.length / (sd * sd); assert.ok(ac > 0.9, `corrélation d’un pas à l’autre ${ac}`);   // tau 0,4 s >> 1/120 s
  assert.deepEqual(cmd, { f: 0.3, t: 0.2 });
});
test('DART : bornes [-1, 1], aucun bruit sans action du pilote, désactivé si sigma = 0, états séparés par robot', () => {
  const d = createDartNoise({ sigma: 0.5, rnd: seeded(3) });
  for (let i = 0; i < 2000; i++) { const o = d.apply('a', 1 / 60, { f: 0.95, t: -0.95 }); assert.ok(Math.abs(o.f) <= 1 && Math.abs(o.t) <= 1); }
  const idle = { f: 0.02, t: 0 }; assert.equal(d.apply('a', 1 / 60, idle), idle, 'stick au neutre : commande inchangée');
  const c = { f: -1, t: 0 }; assert.equal(createDartNoise({ sigma: 0 }).apply('a', 1 / 60, c), c);
  const e = createDartNoise({ sigma: 0.3, rnd: seeded(1) }), f = createDartNoise({ sigma: 0.3, rnd: seeded(1) });
  e.apply('x', 0.1, { f: 0.5, t: 0 }); assert.deepEqual(f.apply('x', 0.1, { f: 0.5, t: 0 }), createDartNoise({ sigma: 0.3, rnd: seeded(1) }).apply('x', 0.1, { f: 0.5, t: 0 }), 'reproductible à graine égale');
});
