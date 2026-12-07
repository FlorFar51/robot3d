import test from 'node:test';
import assert from 'node:assert/strict';
import { createRescue, reachable, wrapWithRescue, withRescue, baseId, hasRescue, RESCUE_SUFFIX } from './rescue.js';

const arena = { width: 1.65, length: 3.3, unit: 0.1 };
const inp = (o = {}) => ({ team: 0, arena, self: { x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, ...o.self }, opp: { x: 0.7, z: -1.3, fx: 0, fz: 1, vx: 0, vz: 0, ...o.opp }, puck: { x: 0.4, z: -0.5, vx: 0, vz: 0, ...o.puck } });
const NET = { f: 0, t: 0 };
const all = (r, secs, i = inp(), net = NET, playing = true, dt = 1 / 30) => { const o = []; for (let t = 0; t < secs - 1e-9; t += dt) o.push(r.step('a', dt, i, net, playing)); return o; };
const run = (...a) => all(...a).at(-1);
const has = (outs, re) => outs.some((o) => re.test(o.reason));

test('secours : pas d’intervention avant 1 s d’inactivité, puis déplacement vers le palet', () => {
  const r = createRescue();
  assert.equal(run(r, 0.9).active, false);
  const o = run(r, 0.3);
  assert.equal(o.active, true);
  assert.ok(o.cmd.f < 0, 'crochets en avant'); assert.ok(o.cmd.t > 0, 'palet à droite : tourner à droite');   // palet en +x, robot orienté -z
});

test('secours : palet dans le dos -> pivoter sur place (recherche)', () => {
  const r = createRescue(), i = inp({ puck: { x: 0, z: 1.4 } });
  const o = run(r, 1.2, i); assert.equal(o.active, true); assert.equal(o.cmd.f, 0); assert.equal(Math.abs(o.cmd.t), 1);
});

test('secours : inactivité « réelle » seulement (robot qui pivote, au contact ou hors jeu = pas d’intervention)', () => {
  assert.equal(run(createRescue(), 3, inp({ self: { w: 2 } })).active, false, 'pivote vite : réorientation préservée');
  assert.equal(run(createRescue(), 3, inp({ puck: { x: 0, z: 0.9 } })).active, false, 'au contact');
  assert.equal(run(createRescue(), 3, inp(), NET, false).active, false, 'compte à rebours / fin');
  assert.equal(run(createRescue(), 3, inp({ self: { vx: 0.5 } })).active, false, 'robot en mouvement');
});

test('secours : palet inatteignable -> pas d’intervention', () => {
  assert.equal(reachable(inp({ puck: { z: 1.7 } })).ok, false);                                  // dans un but
  assert.equal(reachable(inp({ puck: { x: 1.2 } })).ok, false);                                  // hors du ring
  assert.equal(reachable(inp({ opp: { x: 0.2, z: 0.2 } })).ok, false);                           // adversaire sur le chemin
  assert.equal(reachable(inp({ puck: { x: 0.81, z: -0.5 } })).ok, true);                         // palet collé au mur : atteignable
  assert.equal(run(createRescue(), 3, inp({ opp: { x: 0.2, z: 0.2 } })).active, false);
});

test('secours : au contact et orienté vers le but adverse -> poussée, puis retour au réseau', () => {
  const r = createRescue(); run(r, 1.2);
  const push = all(r, 0.3, inp({ puck: { x: 0, z: 0.95 } }), { f: 0.5, t: 0 });   // robot en (0,1) cap -z, but adverse en -z
  assert.ok(push.every((o) => o.active && o.cmd.f === -1 && /poussée/.test(o.reason)));
  const end = all(r, 1.2, inp({ puck: { x: 0, z: 0.95 } }), { f: 0.5, t: 0 });   // au-delà de pushMax (1,2 s)
  assert.ok(has(end, /contact/)); assert.deepEqual(end.at(-1).cmd, { f: 0.5, t: 0 });
});

test('secours : au contact mais orienté vers son propre but -> retour immédiat au réseau (pas de poussée à l’envers)', () => {
  const r = createRescue(); run(r, 1.2, inp({ self: { fx: 0, fz: 1 }, puck: { x: 0, z: 1.4 } }));
  const o = all(r, 0.1, inp({ self: { fx: 0, fz: 1 }, puck: { x: 0, z: 1.1 } }), { f: -1, t: 0.2 });
  assert.equal(o[0].active, false); assert.deepEqual(o[0].cmd, { f: -1, t: 0.2 }); assert.match(o[0].reason, /contact/);
});

test('secours : poussée désactivable (pushMax 0)', () => {
  const r = createRescue({ pushMax: 0 }); run(r, 1.2);
  const o = all(r, 0.1, inp({ puck: { x: 0, z: 0.95 } }), { f: -1, t: 0.2 });
  assert.equal(o[0].active, false); assert.match(o[0].reason, /contact/);
});

test('secours : retour au réseau dès que le robot bouge, aligné sur le palet', () => {
  const r = createRescue(); run(r, 1.2);
  const o = all(r, 0.6, inp({ self: { vz: -0.5 }, puck: { x: 0, z: -1 } }), { f: -1, t: 0 });
  assert.ok(has(o, /mouvement/)); assert.equal(o.at(-1).active, false); assert.deepEqual(o.at(-1).cmd, { f: -1, t: 0 });
});

test('secours : délai maximal puis délai de repos avant une nouvelle intervention', () => {
  const r = createRescue(), back = inp({ puck: { x: 0, z: 1.4 } });   // robot qui ne bouge pas (simulation figée)
  let o = run(r, 1.1, back); assert.equal(o.active, true);
  assert.ok(has(all(r, 3.2, back), /délai/));
  assert.equal(run(r, 1.0, back).active, false, 'repos 1,5 s malgré 1 s d’inactivité');
  assert.equal(run(r, 0.4, back).active, true, 'puis nouvelle intervention');
});

test('secours : robot aligné mais bloqué -> recule brièvement', () => {
  const r = createRescue(), i = inp({ puck: { x: 0, z: -1 } }); run(r, 1.1, i);
  let o; for (let t = 0; t < 1; t += 1 / 30) { o = r.step('a', 1 / 30, i, NET, true); if (o.reason === 'dégagement') break; }
  assert.equal(o.reason, 'dégagement'); assert.equal(o.cmd.f, 1);
});

// --- boucle fermée : robot cinématique, réseau passif (sorties nulles) ---
function simulate(useRescue, secs = 12) {
  const dt = 1 / 120, r = createRescue(), me = { x: 0, z: 1.2, a: Math.PI / 2 }, puck = { x: 0.3, z: -0.8 };   // cap +z : le palet est dans le dos
  let contact = -1;
  for (let t = 0; t < secs; t += dt) {
    const fx = Math.cos(me.a), fz = Math.sin(me.a), inpt = { team: 0, arena, self: { x: me.x, z: me.z, fx, fz, vx: me.vx || 0, vz: me.vz || 0, w: me.w || 0 }, opp: { x: 0.7, z: -1.3, fx: 0, fz: 1, vx: 0, vz: 0 }, puck: { ...puck, vx: 0, vz: 0 } };
    const spd = Math.hypot(me.vx || 0, me.vz || 0), ang = Math.atan2(fz * (puck.x - me.x) - fx * (puck.z - me.z), fx * (puck.x - me.x) + fz * (puck.z - me.z));
    const net = spd > 0.1 ? { f: -0.6, t: Math.max(-1, Math.min(1, -2 * ang)) } : NET;   // réseau réaliste : immobile reste passif, une fois lancé il continue vers le palet
    const c = useRescue ? r.step('a', dt, inpt, net, true).cmd : net;
    me.vx = -c.f * 0.5 * fx; me.vz = -c.f * 0.5 * fz; me.w = c.t * 3; me.a += c.t * 3 * dt; me.x += me.vx * dt; me.z += me.vz * dt;
    if (contact < 0 && Math.hypot(puck.x - me.x, puck.z - me.z) < 0.13) { contact = t; break; }
  }
  return { contact, stats: r.stats() };
}
test('secours : en boucle fermée, un réseau passif atteint le palet avec la règle, jamais sans', () => {
  assert.equal(simulate(false).contact, -1);
  const s = simulate(true); assert.ok(s.contact > 0 && s.contact < 11, `contact à ${s.contact}`); assert.ok(s.stats.triggers >= 1);
});

test('secours : variantes « + secours » et enveloppe de contrôleur', () => {
  assert.equal(withRescue('m1'), 'm1' + RESCUE_SUFFIX); assert.equal(withRescue('m1+secours'), 'm1+secours'); assert.equal(withRescue(''), '');
  assert.equal(baseId('m1+secours'), 'm1'); assert.equal(baseId('m1'), 'm1'); assert.ok(hasRescue('m1+secours') && !hasRescue('m1'));
  const calls = []; const ctl = { errors: 0, cmd: () => ({ f: -0.3, t: 0.1 }), observe: (k, c) => calls.push(['o', k]), reset: (k) => calls.push(['r', k]), settle: () => Promise.resolve() };
  const w = wrapWithRescue(ctl, createRescue()), gi = () => inp();
  assert.deepEqual(w.cmd('a', 1 / 30, gi), { f: -0.3, t: 0.1 }, 'réseau non inactif : commande du réseau inchangée');
  w.observe('a', { f: 0, t: 0 }); w.reset('a'); assert.deepEqual(calls, [['o', 'a'], ['r', 'a']]);
  let c; for (let t = 0; t < 1.3; t += 1 / 30) c = w.cmd('b', 1 / 30, gi);
  assert.notDeepEqual(c, { f: -0.3, t: 0.1 }, 'après 1 s d’immobilité la commande de secours remplace celle du réseau');
});
