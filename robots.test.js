import test from 'node:test';
import assert from 'node:assert/strict';
import * as RB from './robots.js';

test('listing de dossier : seuls les fichiers de robot, décodés, sans doublon', () => {
  const html = '<a href="../">..</a><a href="Mon%20Robot.step">x</a><a href="a.glb">x</a><a href="a.glb">x</a><a href="index.json">x</a><a href="notes.txt">x</a><a href="sub/b.STL">x</a>';
  assert.deepEqual(RB.parseListing(html), ['Mon Robot.step', 'a.glb', 'b.STL']);
});

test('fusion manifeste + listing : nom du manifeste prioritaire, nom par défaut dérivé du fichier', () => {
  const r = RB.mergeRepo([{ file: 'x_y.step', name: 'Super Bot', flipFront: true }, { file: 'bad.txt' }], ['x_y.step', 'new_robot.glb']);
  assert.deepEqual(r.map((e) => e.name), ['Super Bot', 'new robot']); assert.equal(r[0].flipFront, true);
});

test('init : robots du dépôt enregistrés, noms uniques, param en dernier, ids acceptés par normalize', async () => {
  const files = { 'robots/index.json': JSON.stringify([{ file: 'a.step', name: 'Bot' }, { file: 'b.step', name: 'Bot' }]), 'robots/': '<a href="c.glb">c</a>' };
  await RB.init({ fetchFn: async (u) => ({ ok: u in files, json: async () => JSON.parse(files[u]), text: async () => files[u] }) });
  const ids = RB.IDS.filter((i) => i.startsWith('repo:'));
  assert.deepEqual(ids.map((i) => RB.LABELS[i]), ['Bot', 'Bot (2)', 'c']);
  assert.equal(RB.IDS.at(-1), 'param'); assert.equal(RB.normalize(ids[0]), ids[0]);
  assert.equal(RB.normalize('inconnu'), 'formula'); assert.ok(RB.IDS.every((i) => RB.LABELS[i]));
});
