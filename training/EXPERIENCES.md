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

`--ref-base` ajoute, pour les états **lents ou arrêtés conduits par le modèle** (donc sans démonstration de ta part), la commande que donnerait l'IA de base niveau 7 (`ai/baseref.js`, fonction pure `hockey.aiCommand`), loin du palet seulement, à poids faible (0,1). Ces lignes ne sont jamais dans la validation (le script d'entraînement les garde en entraînement).

```bash
node training/export_dataset.mjs $SESS --exclude <sessions suspectes> --drop-blocked --ref-base -o dataset_R.json
# variantes : --ref-weight 0.05   --ref-all (tous les états du modèle, pas seulement les lents : plus risqué)
python3 training/train_1v1.py dataset_R.json --init $S0 --lr 3e-4 --epochs 100 --seeds 3 --seed 70 --label "R référence base" --out models/experimental
```

Sur tes données : 2 567 états lents conduits par s0 ; s0 y est quasi immobile 34 % du temps (|t| moyen 0,11) contre 0 % pour l'IA de base (|t| 0,70) ; même sens d'avance dans 94 % des cas. Combinable avec `--smart-weights` et avec la règle de secours.
Essai s72 (référence sur TOUS les états lents, poids 0,3) : inactivité 8 % (contre 28 %) mais poussées réussies 24 %, progression -0,3 m/min, oscillations de cap ×5 : la référence s'appliquait aussi aux poussées lentes au contact. D'où la condition « loin du palet » et le poids 0,1.
Limites : l'IA de base ne connaît ni l'anti-blocage ni les pièges du jeu ; avec `--ref-all` elle tire s0 vers un style plus lent (|f| 0,15 contre 0,60).

## 0c. Exercices pilotés (toi seul au volant) comme référence forte

Nouveaux exercices dans « Placer l'exercice » : **Pousser le palet en ligne droite**, **Tourner à 90° vers le palet**, **Demi-tour (palet derrière)**, **Repérer le palet (cap au hasard)** (+ les 5 existants). Position tirée au hasard à chaque placement (pas de mémorisation d'un seul départ).

1. Passe en **mode Solo** (bouton « Solo » du menu : 1v0, sans adversaire), l'enregistreur et « Placer l'exercice » y sont maintenant disponibles. Les trames contiennent alors un adversaire fictif immobile à sa position de départ. Enregistre en pilotant toi-même (aucun modèle) : place l'exercice, fais le geste proprement, replace, recommence (≥ 30 répétitions par exercice, des deux côtés du ring ; pour « demi-tour » et « repérer », TOURNE vers le palet, ne recule pas).
2. **Renomme chaque fichier avec « exo » dans le nom** (ex. `rpl-exo-demitour-01.jsonl`).
3. Exporte en fixant la **part de la perte** que doivent représenter ces exercices :

```bash
node training/export_dataset.mjs $SESS --exclude <sessions suspectes> --drop-blocked --exercise-share 0.1 -o dataset_exo.json
# ou un multiplicateur brut : --exercise-mult 100   (déconseillé : le script affiche la part obtenue et avertit au-delà de 50 %)
```

Pourquoi une part plutôt que ×100 / ×1000 : l'entraînement normalise par la somme des poids ; quelques milliers de lignes ×1000 deviendraient ~99 % de la perte et le modèle oublierait s0. Avec `--exercise-share 0.1`, le multiplicateur effectif (affiché) s'adapte au nombre de lignes enregistrées, et l'impact reste très fort. Ces lignes ne sont jamais dans la validation. Commence à 0,1 (puis 0,15 si l’effet est trop faible) : au-delà de 0,5 le jeu général se dégrade. Les lignes de RECUL des exercices sont retirées automatiquement (`noBack`) : on apprend à tourner vers le palet, pas à reculer vers lui.

## 0d. RECETTE RECOMMANDÉE (cause trouvée sur le candidat 224255)

Le candidat 224255 avait été entraîné **depuis zéro** (sans `--init`), avec 24 % de démonstrations, 46 % de corrections DAgger et 30 % d'exercices (sans retrait du recul) : bon score de validation, mais échec en jeu (80 % inactif, 0 victoire). Recette sûre :

```bash
node training/export_dataset.mjs $SESS --exclude rpl-dagger-2026-12-05-22-46-15.jsonl,rpl-dagger-2026-12-05-22-51-52.jsonl,rpl-dagger-2026-12-05-22-54-18.jsonl --drop-blocked --mix demo=0.6,dagger=0.25,exo=0.15 -o dataset_mix.json
python3 training/train_1v1.py dataset_mix.json --init models/comparaison_avec/ctrl1v1_20261204-005620-s0.pt --lr 3e-4 --epochs 60 --seeds 3 --seed 90 --out models/experimental
```

`--init` (fine-tuning de s0, jamais depuis zéro) ; `--mix` fixe la part de la perte de chaque groupe (démos / DAgger / exercices, ces derniers sans recul) quelle que soit la quantité enregistrée.

## 0e. AWR : poids par avantage calculés avec la récompense (expérimental, sans nouvel enregistrement)

```bash
node training/export_dataset.mjs $SESS --exclude <3 sessions suspectes> --drop-blocked --awr -o dataset_awr.json          # poids seulement
node training/export_dataset.mjs $SESS --exclude <3 sessions suspectes> --drop-blocked --awr-model -o dataset_awr_m.json   # + lignes du modèle à avantage positif
python3 training/train_1v1.py dataset_awr.json --init models/comparaison_avec/ctrl1v1_20261204-005620-s0.pt --lr 3e-4 --epochs 60 --seeds 3 --seed 100 --out models/experimental
```

Principe (AWR) : retour actualisé de `ai/reward.js` -> avantage par rapport aux états comparables (6 cases) -> poids exp(A / (écart-type × 2)). Les lignes qui mènent à une bonne suite pèsent plus, celles qui mènent à du temps perdu moins ; moyenne de session conservée (le ×2 DAgger reste). `--awr-model` ajoute les lignes où le MODÈLE conduisait et obtenait un avantage positif avec une commande non neutre (jamais l'attente) : de la donnée en plus, étiquetée par sa propre commande. Limite : une commande peut être créditée pour une bonne suite qui ne lui doit rien ; évalue toujours en match. Sur tes sessions : taille d'échantillon efficace 0,62, 541 des 6 040 lignes du modèle retenues.
Remplace `--smart-weights` (heuristique) ; ne pas combiner.

## 0f. Bruit DART à l'enregistrement (expérimental)

Ouvre le jeu avec `?dart=0.2` à la fin de l'URL (ou `localStorage.setItem('rpl.dart','0.2')`), puis enregistre normalement en pilotant toi-même (ou en reprenant la main en DAgger). Pendant un enregistrement, le robot reçoit ta commande **plus un petit bruit lent** (écart-type 0,2 sur l'échelle -1..1, constante de temps 0,4 s) ; le fichier garde **ta commande voulue**. Tu t'écartes un peu de la trajectoire idéale et tu montres comment te rattraper : des démonstrations de récupération sans les reprises de main bruitées du DAgger. `0` ou rien = désactivé. Le niveau est écrit dans l'en-tête de session (`dart`).

Conseils : commence à 0,15-0,2 (au-delà de 0,3 le robot devient difficile à piloter) ; stick au neutre = aucun bruit ; pas d'effet en dehors d'un enregistrement ni en évaluation. Mélange ces sessions aux autres avec `--mix` (groupe « demo »). Limite : la commande précédente (`prev_f`, `prev_t`) enregistrée est la commande voulue et non celle réellement appliquée, un léger décalage avec ce que le modèle voit en jeu.

## 0g. Soup (moyenne de poids) et « + maintien » (sans réentraînement)

**Soup** : moyenne des poids de modèles issus du même parent (ici s0). Aucun PyTorch nécessaire :
```bash
python3 training/soup.py models/experimental/ctrl1v1_20261215-soup-xx  a.onnx b.onnx c.onnx --label "soup xx"      # chaque .onnx a son .json à côté ; refuse d'écraser
```
Choisis des membres entraînés sur des **données différentes** (ex. s110, s90, s51) : les s30-s34 ont les mêmes données, leur moyenne ressemble à s30 (écart 0,008). Importe ensuite le `.onnx` + `.json` dans « Mes modèles ».

**Maintien** (`ai/hold.js`) : si le réseau sort une commande quasi nulle (|f|, |t| < 0,15) juste après une vraie commande (≥ 0,3) il y a moins de 0,3 s, palet loin, on répète la dernière commande utile. Jamais au contact ni hors jeu. Variante d'un modèle = id `<modèle>+maintien` (combinable : `+secours+maintien`) dans « Mon robot », « Adversaire » et « Évaluer » ; case de classement « variantes + secours et + maintien » (triple le temps). Limite : un maintien de 0,3 s ne corrige que les hésitations brèves, pas les arrêts de plusieurs secondes.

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
