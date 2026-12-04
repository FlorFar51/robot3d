import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecovery } from './recovery.js';

const dt = 1 / 60, wall = { x: 0, z: 4.5, fx: 0.2, fz: 0.98, speed: 0, w: 0, cmd: { f: -0.6, t: 0 }, unit: 1 };
const run = (rc, r, secs, log = []) => { for (let i = 0; i < secs / dt; i++) log.push(rc.step('a', dt, r)); return log; };

test('robot qui pousse contre le mur : détection, recul, pivot vers le centre, répit', () => {
  const rc = createRecovery(), log = run(rc, wall, 1.2);
  assert.equal(log[0], null);
  const first = log.find((c) => c); assert.deepEqual(first, { f: 1, t: 0 });             // recule (f>0), sans braquer
  const turn = log.find((c) => c && c.f === 0); assert.ok(turn, 'phase de pivot');
  assert.equal(turn.t, -1);                                                               // palet/centre à gauche du cap : t = -sign(angle)
});

test('pivot dans l’autre sens quand le centre est de l’autre côté ; fin dès que le cap est bon', () => {
  const rc = createRecovery(), r = { ...wall, fx: -0.2 };
  const turn = run(rc, r, 1.2).find((c) => c && c.f === 0); assert.equal(turn.t, 1);
  const rc2 = createRecovery(), ok = { ...wall, fx: 0, fz: -1 };                          // déjà face au centre
  const log = run(rc2, ok, 2.5); assert.ok(!log.some((c) => c && c.f === 0), 'pas de pivot inutile');
});

test('blocages répétés : recul de plus en plus long, plafonné ; une pause remet à zéro', () => {
  const dur = []; const rc = createRecovery();
  for (let k = 0; k < 6; k++) {
    let back = 0, started = false;
    for (let i = 0; i < 6 / dt; i++) { const c = rc.step('a', dt, { ...wall, fx: 0, fz: -1 }); if (c && c.f === 1) { started = true; back += dt; } else if (started) break; }
    // nouvelle poussée immédiate : on re-simule un robot qui n'avance toujours pas
    dur.push(back);
  }
  assert.ok(dur[1] > dur[0] && dur[2] > dur[1], dur.join()); assert.ok(Math.max(...dur) <= 2.05);
  const rc2 = createRecovery(); run(rc2, { ...wall, fx: 0, fz: -1 }, 3);
  run(rc2, { ...wall, cmd: { f: 0, t: 0 } }, 6);                                          // 6 s sans vouloir bouger : la fenêtre expire
  const again = []; for (let i = 0; i < 2 / dt; i++) { const c = rc2.step('a', dt, wall); if (c && c.f === 1) again.push(1); }
  assert.ok(again.length * dt < 0.7);
});

test('robot libre ou immobile volontaire : jamais d’intervention', () => {
  const rc = createRecovery();
  assert.ok(run(rc, { ...wall, speed: 3 }, 3).every((c) => c === null));
  assert.ok(run(rc, { ...wall, cmd: { f: 0, t: 0 } }, 3).every((c) => c === null));
});
