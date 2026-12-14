import test from 'node:test';
import assert from 'node:assert/strict';
import { warnings } from './evaluate.js';

const side = (idle) => ({ idleFrac: idle, stuckPerMin: 0, possessionFrac: 0 });
test('évaluation : deux robots immobiles à 100 % sont signalés comme évaluation invalide', () => {
  assert.ok(warnings({ n: 20, score: 0.5, timeouts: 20, focus: side(1), other: side(1) }).some((w) => /INVALIDE/.test(w)));
  assert.ok(!warnings({ n: 20, score: 0.5, timeouts: 0, focus: side(0.4), other: side(0.3) }).some((w) => /INVALIDE/.test(w)), 'jeu normal : pas d’alerte');
  assert.ok(!warnings({ n: 20, score: 0.5, timeouts: 0, focus: side(1), other: side(0.07) }).some((w) => /INVALIDE/.test(w)), 'un seul côté passif : pas invalide');
});
