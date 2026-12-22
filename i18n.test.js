import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { tr, detect } from './i18n.js';
import * as RB from './robots.js';
const src = fs.readFileSync(new URL('./i18n.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('const PT = {'), src.indexOf('};', src.indexOf('const PT = {')));
const entries = [...body.matchAll(/'((?:[^'\\]|\\.)*)':\s*'((?:[^'\\]|\\.)*)'/g)].map(m => [m[1], m[2]]);
const ph = s => (s.match(/\{\w+\}/g) || []).sort().join();

test('dictionnaire : aucune clé en double (la dernière écraserait la première sans erreur)', () => {
  const seen = new Set(), dup = [];
  for (const [k] of entries) { if (seen.has(k)) dup.push(k); seen.add(k) }
  assert.ok(entries.length > 150); assert.deepEqual(dup, []);
});
test('dictionnaire : mêmes {variables} dans la clé et dans la traduction', () => {
  for (const [k, v] of entries) assert.equal(ph(k), ph(v), k);
});
test('tr : texte exact, espaces conservés, modèle à variable, texte inconnu et nombres inchangés', () => {
  assert.equal(tr('Combat de hockey'), 'Combate de hockey');
  assert.equal(tr('Équipe verte'), 'Equipe verde');
  assert.equal(tr('Équipe violette'), 'Equipe violeta');
  assert.equal(tr('Équipe orange'), 'Equipe laranja');
  assert.equal(tr('Équipe blanche'), 'Equipe branca');
  assert.equal(tr('Importer un robot'), 'Importar um robô');
    assert.equal(tr('Supprimer'), 'Excluir');
    assert.equal(tr('Utiliser (bleu 1)'), 'Usar (azul 1)');
    assert.equal(tr('Couleur personnalisée'), 'Cor personalizada');
    assert.equal(tr('Lance la partie avec 0 joueur humain (réglage « Joueurs humains »).'), 'Inicie a partida com 0 jogadores humanos (ajuste « Jogadores humanos »).');
    assert.equal(tr('Avancer'), 'Avançar');
  assert.equal(tr('  Avancer \n'), '  Avançar \n');
  assert.equal(tr('Joueur 2'), 'Jogador 2');
  assert.equal(tr('Robot rouge 1'), 'Robô vermelho 1');
  assert.equal(tr('Manette 1 · Xbox Wireless'), 'Controle 1 · Xbox Wireless');
  assert.equal(tr('Texte inconnu'), 'Texte inconnu');
  assert.equal(tr('12,5 mm'), '12,5 mm');
  assert.equal(tr('0:45'), '0:45'); assert.equal(tr(''), '');
});
test('detect : langue de l’appareil (pt* → pt, fr* → fr, autre → fr), première langue reconnue gagne', () => {
  assert.equal(detect(['pt-BR', 'en']), 'pt'); assert.equal(detect(['pt-PT']), 'pt');
  assert.equal(detect(['en-US', 'pt-BR']), 'pt'); assert.equal(detect(['fr-CA', 'pt']), 'fr');
  assert.equal(detect(['en-US', 'de']), 'fr'); assert.equal(detect([]), 'fr');
});
test('robots : choix inconnu → Formula Hockey (référence) ; chaque choix a un libellé', () => {
  assert.equal(RB.DEFAULT, 'formula'); assert.equal(RB.normalize('nimporte'), 'formula'); assert.equal(RB.normalize('robotA'), 'robotA'); assert.equal(RB.normalize(undefined), 'formula');
  for (const id of RB.IDS) assert.ok(RB.LABELS[id]);
  assert.ok(RB.IDS.includes('custom') && RB.IDS.includes('param'));
});

test('interface : les panneaux dynamiques du laboratoire IA sont traduits', () => {
  const cases = [
    ['Laboratoire IA', 'Laboratório de IA'],
    ['■ Annuler', '■ Cancelar'],
    ['▶ Lancer', '▶ Iniciar'],
    ['Sessions', 'Sessões'],
    ['● Enregistrer', '● Gravar'],
    ['① Qui joue ?', '① Quem joga?'],
    ['② Enregistrer', '② Gravar'],
    ['③ Évaluer', '③ Avaliar'],
    ['④ Mes modèles', '④ Meus modelos'],
    ['Aucun robot humain à enregistrer.', 'Nenhum robô humano para gravar.'],
    ['Enregistrement… (arrêt auto en fin de match)', 'Gravando… (para automaticamente no fim da partida)'],
    ['Supprimer cette session ?', 'Excluir esta sessão?'],
    ['Classement impossible : problème', 'Não foi possível classificar: problema'],
    ['Évaluation impossible : problème', 'Não foi possível avaliar: problema'],
    ['Modèle prêt : test', 'Modelo pronto: test'],
    ['Modèle « test » importé.', 'Modelo « test » importado.'],
    ['Aperçu du robot vu de dessus', 'Prévia do robô vista de cima'],
    ['Couleur d’origine', 'Cor original'],
    ['Config copiée', 'Configuração copiada']
  ];
  for (const [fr, pt] of cases) assert.equal(tr(fr), pt, fr);
});
