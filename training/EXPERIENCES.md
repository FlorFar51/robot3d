# Expériences A / B / C (pondération et règle de secours) — expérimental

s0 (`models/comparaison_avec/ctrl1v1_20261204-005620-s0.*`) et tous les anciens modèles ne sont jamais modifiés : les nouveaux modèles sont écrits dans `models/experimental/` avec un nom horodaté.

| Variante | Modèle | Règle de secours |
|---|---|---|
| **A** pondération seule | modèle entraîné avec `--smart-weights` | désactivée (`<id>`) |
| **B** secours seul | s0 inchangé | activée (`ctrl1v1_20261204-005620-s0+secours`) |
| **C** pondération + secours | le même modèle que A | activée (`<id A>+secours`) |
| (témoin T) | même fine-tuning SANS pondération | désactivée |

Le témoin T sert à savoir si un gain de A vient de la pondération ou simplement du fine-tuning supplémentaire.

## 0. Auditer et nettoyer les sessions AVANT d'entraîner

```bash
node training/audit_sessions.mjs $SESS            # repère les sessions suspectes (recul > 45 %, poussées à l'arrêt > 5 %, téléportations sans pause, trop courtes)
node training/export_dataset.mjs $SESS --exclude <a.jsonl,b.jsonl> --drop-blocked -o dataset_propre.json
```

`--drop-blocked` retire les poussées franches (|f| > 0,5) pendant ≥ 0,5 s alors que le robot est à l'arrêt (contre un mur ou l'adversaire) : le robot ne bouge pas, donc la cible n'enseigne rien.
Les anciennes sessions d'exercices contiennent des « téléportations sans pause » : c'est corrigé à l'enregistrement (`aiPlace` coupe le segment) ; la pondération les ignore déjà.

## 0b. Variante R (expérimentale) : l'IA de base comme référence

`--ref-base` ajoute, pour les états **lents ou arrêtés conduits par le modèle** (donc sans démonstration de ta part), la commande que donnerait l'IA de base niveau 7 (`ai/baseref.js`, fonction pure `hockey.aiCommand`), à poids faible (0,3). Ces lignes ne sont jamais dans la validation (le script d'entraînement les garde en entraînement).

```bash
node training/export_dataset.mjs $SESS --exclude <sessions suspectes> --drop-blocked --ref-base -o dataset_R.json
# variantes : --ref-weight 0.1   --ref-all (tous les états du modèle, pas seulement les lents : plus risqué)
python3 training/train_1v1.py dataset_R.json --init $S0 --lr 3e-4 --epochs 100 --seeds 3 --seed 70 --label "R référence base" --out models/experimental
```

Sur tes données : 2 567 états lents conduits par s0 ; s0 y est quasi immobile 34 % du temps (|t| moyen 0,11) contre 0 % pour l'IA de base (|t| 0,70) ; même sens d'avance dans 94 % des cas. Combinable avec `--smart-weights` et avec la règle de secours.
Limites : l'IA de base ne connaît ni l'anti-blocage ni les pièges du jeu ; avec `--ref-all` elle tire s0 vers un style plus lent (|f| 0,15 contre 0,60).

## 1. Entraîner A (et T)

```bash
SESS=sessions     # dossier avec TOUTES les sessions .jsonl (démonstrations rpl-1v1-* et corrections rpl-dagger-*)
S0=models/comparaison_avec/ctrl1v1_20261204-005620-s0.pt

# aperçu des poids sans entraîner
node training/export_dataset.mjs $SESS -o dataset_A.json --smart-weights
python3 training/train_1v1.py dataset_A.json --dry-run

# A : pondération (3 graines pour mesurer la variabilité)
python3 training/train_1v1.py dataset_A.json --init $S0 --lr 3e-4 --epochs 100 --seeds 3 --seed 50 --label "A pondéré" --out models/experimental

# T : témoin, mêmes données sans pondération
node training/export_dataset.mjs $SESS -o dataset_T.json
python3 training/train_1v1.py dataset_T.json --init $S0 --lr 3e-4 --epochs 100 --seeds 3 --seed 60 --label "T témoin" --out models/experimental
```

Dans le dataset, `w` = (poids de session, ×2 pour les corrections DAgger) × (pondération normalisée à moyenne 1 par session). `X` et `Y` sont strictement identiques avec ou sans pondération (test automatisé).

## 2. Comparer A, B, C dans le jeu

1. Panneau ④ : importer le `.onnx` + `.json` de chaque modèle de `models/experimental/` (s0 est déjà là).
2. Panneau Évaluer : cocher « Classement : ajouter aussi chaque modèle avec la règle de secours ».
3. Choisir l'adversaire B (IA de base niv. 7 dégagement renforcé, ou ★ s0), **N ≥ 20**, même graine, puis « Classer les modèles cochés ».
   Lignes à comparer : `s0`, `s0 + secours` (B), `A`, `A + secours` (C), `T`.
4. Critères : temps inactif ↓, touches/min ↑, progression vers le but ↑, **poussées réussies / utiles** non dégradées, buts marqués/encaissés.
5. Jouer à la main avec « 🤖 … + secours » dans « Mon robot » / « Adversaire » active la règle ; la version sans suffixe la désactive.

## 3. Tests automatisés

```bash
node --test ai/weighting.test.js ai/rescue.test.js     # nouvelles fonctionnalités (18 tests)
node --test ai/dagger.test.js hockey.test.js           # exercices, 3v3
node --test                                            # tout (1 échec connu : copie parasite dagger.test.js à la racine)
```

## 4. Réglages

`ai/weighting.js` → `WEIGHT_DEFAULTS` (fenêtres, boosts, `idleWeight`, `searchWeight`, bornes `floor`/`cap`).
`ai/rescue.js` → `RESCUE_DEFAULTS` (`idleAfter` = 1 s, seuils de vitesse, `maxHold`, `cool`).
