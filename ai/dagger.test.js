import test from 'node:test';
import assert from 'node:assert/strict';
import { createTakeover, createButtonEdge } from './dagger.js';
import { makeScenario, yawQuat, yawToward, SCENARIOS } from './scenarios.js';
import * as H from '../hockey.js';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';
import { createController } from './policy.js';

const dt = 1 / 60, run = (t, secs, hc) => { let h; for (let i = 0; i < secs / dt; i++) h = t.update(dt, hc); return h; };

test('reprise : sticks au neutre = IA ; mouvement franc = humain ; retour après 1 s de neutre', () => {
  const t = createTakeover();
  assert.equal(run(t, 1, { f: 0, t: 0 }), false);
  assert.equal(run(t, 0.2, { f: -0.8, t: 0 }), true);
  assert.equal(run(t, 0.5, { f: 0, t: 0 }), true);          // pas encore 1 s de neutre : on garde la main
  assert.equal(run(t, 0.6, { f: 0, t: 0 }), false);         // 1,1 s de neutre : retour à l'IA
});

test('reprise : petit bruit de stick ignoré ; micro-pause pendant la conduite ne rend pas la main', () => {
  const t = createTakeover(); assert.equal(run(t, 1, { f: -0.1, t: 0.1 }), false);
  run(t, 0.2, { f: 0, t: -0.9 }); run(t, 0.5, { f: 0, t: 0 }); assert.equal(run(t, 0.3, { f: -0.9, t: 0 }), true);
  run(t, 0.9, { f: 0, t: 0 }); assert.equal(t.human, true);
});

test('retour forcé (bouton Options) : pas de reprise tant que les sticks ne sont pas repassés au neutre', () => {
  const t = createTakeover(); run(t, 0.3, { f: -1, t: 0 });
  t.forceModel(); assert.equal(run(t, 0.5, { f: -1, t: 0 }), false);   // stick encore enfoncé : ignoré
  run(t, 0.1, { f: 0, t: 0 }); assert.equal(run(t, 0.2, { f: -1, t: 0 }), true);
});

test('bouton Options : front montant uniquement', () => {
  let pressed = false; const edge = createButtonEdge(9, () => [{ buttons: Array.from({ length: 12 }, (_, i) => ({ pressed: i === 9 && pressed })) }]);
  assert.equal(edge(), false); pressed = true; assert.equal(edge(), true); assert.equal(edge(), false); pressed = false; edge(); pressed = true; assert.equal(edge(), true);
});

// Ring Micro réel (1,65 × 3,3 m, robot ≈ 0,16 m de rayon, palet Ø 31,7 mm, buts 0,52 m) : aucun chevauchement, rien hors limites, bonne orientation.
test('exercices : ring Micro, aucun chevauchement ni position hors limites', () => {
  const A = { width: 1.65, length: 3.3, robotR: 0.162, puckR: 0.01585, goalWidth: 0.52 }, hw = A.width / 2, hl = A.length / 2;
  const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const k of Object.keys(SCENARIOS)) for (const team of [0, 1]) for (let i = 0; i < 400; i++) {
    const { robot: r, puck: p } = makeScenario(k, { ...A, team }, seeded(i + 1)), tag = `${k} équipe ${team} #${i}`;
    assert.ok(Math.abs(Math.hypot(r.fx, r.fz) - 1) < 1e-9, `${tag} : cap non unitaire`);
    assert.ok(Math.abs(r.x) <= hw - A.robotR && Math.abs(r.z) <= hl - A.robotR, `${tag} : robot touche un mur`);
    assert.ok(Math.abs(p.x) <= hw - A.puckR && Math.abs(p.z) <= hl - A.puckR, `${tag} : palet hors ring`);
    assert.ok(Math.hypot(p.x - r.x, p.z - r.z) >= A.robotR + A.puckR, `${tag} : palet sous le robot`);
    if (Math.abs(r.z) > hl - 2 * A.robotR) assert.ok(Math.abs(r.x) >= A.goalWidth / 2 + A.robotR - 1e-9 || k === 'puckwall', `${tag} : robot devant l’ouverture du but`);
    if (k === 'wall') assert.ok(Math.abs(r.x) >= hw - 1.2 * A.robotR || Math.abs(r.z) >= hl - 1.2 * A.robotR, `${tag} : pas collé au mur`);
    if (k === 'wall') assert.ok(Math.abs(r.fx) + Math.abs(r.fz) === 1, `${tag} : doit faire face au mur`);
    if (k === 'corner') assert.ok(Math.abs(r.x) >= hw - 1.2 * A.robotR && Math.abs(r.z) >= hl - 1.2 * A.robotR, `${tag} : pas dans le coin`);
    if (k === 'away') assert.ok((p.x - r.x) * r.fx + (p.z - r.z) * r.fz < 0, `${tag} : doit tourner le dos au palet`);
    if (k === 'far') assert.ok(Math.hypot(p.x - r.x, p.z - r.z) > 2.5, `${tag} : palet pas assez loin`);
    if (k === 'puckwall') assert.ok(hw - Math.abs(p.x) < 2 * A.puckR && (p.x - r.x) * r.fx > 0, `${tag} : palet contre le mur, robot face à lui`);
    assert.deepEqual(makeScenario(k, { ...A, team }, seeded(i + 1)), { robot: r, puck: p }, `${tag} : non reproductible à graine égale`);
  }
});

test('exercices : positions dans l’arène, robot réellement collé au mur / face au mur', () => {
  const a = { width: 6, length: 10, team: 0 };
  for (const k of Object.keys(SCENARIOS)) for (let i = 0; i < 50; i++) {
    const s = makeScenario(k, a); const { robot: r, puck: p } = s;
    for (const o of [r, p]) assert.ok(Math.abs(o.x) <= 3 && Math.abs(o.z) <= 5, `${k} hors arène`);
    if (k === 'wall') assert.ok(Math.abs(r.fx) + Math.abs(r.fz) === 1 && (Math.abs(r.x) >= 2.3 || Math.abs(r.z) >= 4.3));
    if (k === 'away') assert.ok((p.x - r.x) * r.fx + (p.z - r.z) * r.fz < 0, 'le robot doit tourner le dos au palet');
    if (k === 'far') assert.ok(Math.hypot(p.x - r.x, p.z - r.z) > 6);
  }
  assert.throws(() => makeScenario('x', a));
});

test('yawQuat : amène exactement le cap du jeu (hockey.hookDir) sur la cible', () => {
  for (const q0 of [{ x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: Math.sin(0.4), z: 0, w: Math.cos(0.4) }, { x: 0, y: Math.sin(-1.1), z: 0, w: Math.cos(-1.1) }]) {
    const cur = H.hookDir(q0);
    for (const tgt of [{ fx: 1, fz: 0 }, { fx: 0, fz: -1 }, { fx: -0.6, fz: 0.8 }]) {
      const out = H.hookDir(yawQuat(q0, yawToward(cur, tgt))), n = Math.hypot(out.fx, out.fz);
      assert.ok(Math.abs(out.fx / n - tgt.fx) < 1e-6 && Math.abs(out.fz / n - tgt.fz) < 1e-6, `cap ${JSON.stringify(tgt)} -> ${JSON.stringify(out)}`);
    }
  }
});

const arena = { width: 6, length: 10, unit: 1 };
const blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
const sess = (rows, dagger) => {   // rows : [[f, t, ctl]]
  const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30, ...(dagger ? { dagger: { model: 'm' } } : {}) });
  rows.forEach(([f, t, ctl]) => r.tick(1 / 30, () => ({ team: 0, puck: { x: 0, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f, t, ctl }), blk({ z: -3, ctl: 1 })] })));
  return r.toJSONL();
};

test('dataset DAgger : seules les reprises humaines sont gardées, poids ×2, la commande précédente vient du modèle', () => {
  const d = buildDataset([sess([[-0.5, 0, 2], [-0.6, 0.1, 2], [-1, 0.5, 0], [-0.9, 0.4, 0], [-0.4, 0, 2]], true), sess([[-1, 0, 0], [-1, 0, 0]], false)]);
  assert.equal(d.X.length, 4); assert.deepEqual(d.w, [2, 2, 1, 1]); assert.deepEqual(d.Y[0], [-1, 0.5]);
  const i = d.feature_names.indexOf('prev_f'), j = d.feature_names.indexOf('prev_t');
  assert.deepEqual([d.X[0][i], d.X[0][j]], [-0.6, 0.1]);          // l'état de la reprise hérite de la dernière commande du modèle
  assert.deepEqual(d.sessions.map((s) => s.dagger), [true, false]);
  assert.equal(buildDataset([sess([[-1, 0, 0]], true)], [], { daggerWeight: 5 }).w[0], 5);
});

test('contrôleur : observe() aligne la commande précédente sur la commande humaine appliquée', async () => {
  const seen = []; const c = createController({ run: async (f) => { seen.push(f[22]); return [-0.2, 0]; } }, { hz: 30 });
  const inp = () => ({ self: blk(), opp: blk({ z: -2 }), puck: { x: 0, z: -1, vx: 0, vz: 0 }, team: 0, arena });
  c.observe('r', { f: -0.7, t: 0.2 }); c.cmd('r', 1 / 30, inp); await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen, [-0.7]);
});

test('dataset DAgger : le retour de main (sticks au neutre) n’est pas une démonstration ; démonstrations simples intactes ; ctl 3 exclu', () => {
  const act = Array.from({ length: 20 }, () => [-0.8, 0.5, 0]), tail = Array.from({ length: 30 }, () => [0, 0, 0]), back = Array.from({ length: 10 }, () => [0, 0, 3]);
  const d = buildDataset([sess([...act, ...tail, ...back], true)]);
  assert.equal(d.X.length, 20 + 8);                                    // 20 actives + 8 lignes de marge (0,27 s), pas les 22 autres
  assert.ok(d.sessions[0].trimmed === 22 && d.sessions[0].neutralBefore > 0.5 && d.sessions[0].neutralAfter < 0.35);
  assert.equal(buildDataset([sess([...act, ...tail], true)], [], { trim: false }).X.length, 50);   // --keep-neutral
  assert.equal(buildDataset([sess([...act, ...tail], false)]).X.length, 50);                       // démonstration normale : on garde tout
  const mid = [...act, ...Array.from({ length: 5 }, () => [0, 0, 0]), ...act];                       // courte pause (< 2×marge) au milieu : conservée
  assert.equal(buildDataset([sess(mid, true)]).X.length, 45);
});

test('reprise : le temps de neutre est exposé pour étiqueter la fin de correction', () => {
  const t = createTakeover(); run(t, 0.2, { f: -1, t: 0 }); run(t, 0.5, { f: 0, t: 0 });
  assert.ok(t.quiet > 0.45 && t.quiet < 0.55 && t.human === true);
});

test('--no-dagger : mêmes sessions sans les corrections', () => {
  const d = buildDataset([sess([[-1, 0, 0], [-1, 0, 0]], false), sess([[-0.5, 0.2, 0], [-0.5, 0.2, 0]], true)], [], { skipDagger: true });
  assert.equal(d.X.length, 2); assert.match(d.skipped[0].reason, /DAgger exclues/);
});

test('exercices : la règle « palet immobile 6 s » du moteur défait l’exercice sauf si le compteur est suspendu (match.stall = -1e9)', () => {
  const cfg = { periodDuration: 300, winningScore: 0, goalDelay: 2, resetPuck: true, arenaW: 6, arenaL: 10, goalWidth: 2, goalDepth: 1, wallH: 0.5, unit: 1, puckRadius: 0.05 };
  const resting = { x: 1, y: 0.05, z: 2, speed: 0 }, still = (m, secs) => { const ev = []; for (let i = 0; i < secs * 60; i++) ev.push(...H.stepMatch(m, 1 / 60, resting)); return ev.map((e) => e.type); };
  const play = () => { const m = H.createMatch(cfg); for (let i = 0; i < 60 * 8 && m.phase !== 'play'; i++) H.stepMatch(m, 1 / 60, { x: 0, y: 0.5, z: 0, speed: 0 }); assert.equal(m.phase, 'play'); return m; };
  assert.ok(still(play(), 8).includes('stall'));                                       // sans correction : remise au centre
  const m = play(); m.stall = -1e9; assert.ok(!still(m, 60).includes('stall'));        // avec : l'exercice tient
  H.stepMatch(m, 1 / 60, { x: 1, y: 0.05, z: 2, speed: 3 });                           // le palet bouge : règle normale rétablie
  assert.ok(still(m, 8).includes('stall'));
});
