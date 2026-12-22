import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from './colors.js';

test('couleurs : validation, valeurs par défaut et configuration', () => {
  assert.ok(C.isHex('#1aa4dc') && !C.isHex('1aa4dc') && !C.isHex('#fff') && !C.isHex(null));
  assert.deepEqual(C.makeConfig({ team0: 'rouge', team1: '#ABCDEF' }), { team0: '#1aa4dc', team1: '#abcdef', orig: {} });
  assert.ok(C.PALETTE.every(C.isHex) && C.PALETTE.length === 12);
});
test('couleurs : nuances proches de celles du tableau de score d’origine, texte lisible', () => {
  const k = C.tokens('#1aa4dc'); const d = (a, b) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
  assert.ok(d(k.dark, "#0f6f98") < 20 && d(k.light, "#8fdcff") < 20, `${k.dark} ${k.light}`);
  assert.equal(C.inkFor('#0f6f98'), '#ffffff'); assert.equal(C.inkFor('#ffd60a'), '#111418'); assert.equal(C.tokens('#ffd60a').ink, '#ffffff', 'plaque sombre : texte blanc');
  assert.equal(C.shade('#808080', -1), '#000000'); assert.equal(C.shade('#808080', 1), '#ffffff');
});
test('couleurs : couleur d’origine par robot, stockage et application à l’interface', () => {
  const cfg = C.makeConfig(); C.setOriginal(cfg, 2, true); assert.ok(C.isOriginal(cfg, 2) && !C.isOriginal(cfg, 0)); C.setOriginal(cfg, 2, false); assert.ok(!C.isOriginal(cfg, 2));
  const mem = {}, st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  cfg.team1 = '#30d158'; C.setOriginal(cfg, 1, true); C.save(st, cfg); assert.deepEqual(C.load(st), cfg);
  assert.deepEqual(C.load({ getItem: () => '{pas du json' }), C.makeConfig(), 'stockage corrompu : valeurs par défaut');
  const css = {}; C.applyTokens({ style: { setProperty: (k, v) => { css[k] = v; } } }, cfg);
  assert.equal(css['--team1'], '#30d158'); assert.equal(css['--ui-red'], '#30d158'); assert.ok(css['--team0-dark'] && css['--team1-light'] && css['--team1-ink']);
  assert.equal(C.teamInt(C.makeConfig(), 0), 0x1aa4dc); assert.equal(C.defaultInt(1), 0xe8553d);
});

test('couleurs : le nom et le libellé de l’équipe suivent la couleur choisie', () => {
  const cfg = C.makeConfig();
  assert.equal(C.teamColorName(cfg, 0), 'bleue');
  assert.equal(C.teamColorName(cfg, 1), 'rouge');
  assert.equal(C.teamLabel(cfg, 0), 'Équipe bleue');
  cfg.team0 = '#30d158';
  cfg.team1 = '#bf5af2';
  assert.equal(C.teamColorName(cfg, 0), 'verte');
  assert.equal(C.teamColorName(cfg, 1), 'violette');
  assert.equal(C.teamLabel(cfg, 0), 'Équipe verte');
  assert.equal(C.teamLabel(cfg, 1), 'Équipe violette');
});
