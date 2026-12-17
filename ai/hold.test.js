import test from 'node:test';
import assert from 'node:assert/strict';
import { createHold, wrapWithHold } from './hold.js';
import { withRescue, withHold, baseId, hasRescue, hasHold } from './rescue.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 };
const inp = (puck = { x: 0.4, z: -1 }) => ({ team: 0, arena, self: { x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0 }, opp: { x: 0.5, z: -1, fx: 0, fz: 1, vx: 0, vz: 0 }, puck: { ...puck, vx: 0, vz: 0 } });
const GO = { f: -0.8, t: 0.4 }, NIL = { f: 0, t: 0.02 };

test('maintien : répète la dernière commande utile pendant 0,3 s quand le réseau hésite, palet loin', () => {
  const h = createHold();
  assert.deepEqual(h.step('a', 1 / 30, inp(), GO).cmd, GO);                        // commande utile du réseau : inchangée, mémorisée
  const held = h.step('a', 1 / 30, inp(), NIL); assert.equal(held.active, true); assert.deepEqual(held.cmd, GO);
  for (let i = 0; i < 8; i++) h.step("a", 1 / 30, inp(), NIL);                      // ≈ 0,3 s : encore maintenu
  assert.equal(h.step('a', 1 / 30, inp(), NIL).active, false, 'au-delà de 0,3 s : le réseau reprend');
  assert.deepEqual(h.step('a', 1 / 30, inp(), NIL).cmd, NIL);
});
test('maintien : jamais près du palet, hors jeu, ni sans commande utile préalable ; commande franche du réseau respectée', () => {
  let h = createHold(); h.step('a', 1 / 30, inp(), GO);
  assert.equal(h.step('a', 1 / 30, inp({ x: 0, z: 0.9 }), NIL).active, false, 'au contact : pas de maintien');
  h = createHold(); h.step('a', 1 / 30, inp(), GO); assert.equal(h.step('a', 1 / 30, inp(), NIL, false).active, false, 'hors jeu');
  assert.equal(createHold().step('a', 1 / 30, inp(), NIL).active, false, 'aucune commande utile avant');
  h = createHold(); h.step('a', 1 / 30, inp(), GO); assert.deepEqual(h.step('a', 1 / 30, inp(), { f: 0.5, t: 0 }).cmd, { f: 0.5, t: 0 }, 'une commande non neutre du réseau n’est pas écrasée');
});
test('maintien : enveloppe de contrôleur, variantes d’identifiants « + secours » / « + maintien »', () => {
  const ctl = { errors: 0, cmd: () => NIL, observe() {}, reset() {}, settle: async () => {} }, w = wrapWithHold(ctl, createHold());
  const seq = [GO, NIL]; const c2 = { ...ctl, cmd: () => seq.shift() || NIL }; const w2 = wrapWithHold(c2, createHold());
  assert.deepEqual(w2.cmd('a', 1 / 30, () => inp()), GO); assert.deepEqual(w2.cmd('a', 1 / 30, () => inp()), GO, 'maintenu'); assert.deepEqual(w.cmd('b', 1 / 30, () => inp()), NIL);
  assert.equal(withHold('m1'), 'm1+maintien'); assert.equal(baseId('m1+secours+maintien'), 'm1'); assert.ok(hasHold('m1+maintien') && !hasHold('m1') && hasRescue('m1+secours+maintien') && !hasRescue('m1+maintien'));
  assert.equal(withRescue('m1+maintien'), 'm1+maintien+secours'); assert.equal(baseId('m1+maintien+secours'), 'm1');
});
