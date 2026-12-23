# PROJECT_CONTEXT — Robot Push Lab

Dernière mise à jour : 21/11/2026 (Hockey 1v1 / 2v2 (3v3 rétabli le 05/12/2026) ; réinitialisation du palet ; reprise sans blocage après un but ; HUD Diffusion ; difficulté d'IA 1-10 ; refonte de l'interface).

## 1. Architecture

Projet web sans build ni `package.json`. Three.js 0.181.1 et Rapier 0.19.3 sont chargés depuis `esm.sh`.

| Fichier | Rôle |
|---|---|
| `index.html` | Menus, panneau COMMANDES, HUD. Charge `main.js` en module. |
| `main.js` | Tout le jeu : réglages, monde Rapier, robots, laboratoire, hockey, contrôles, boucle. |
| `hockey.js` | **Nouveau.** Règles du hockey en logique pure (terrain, départs, buts, match, IA). Seul fichier ajouté, car il est testable sans navigateur. |
| `hockey.test.js` | **Nouveau.** 14 tests unitaires : `node --test hockey.test.js` (Node 20+, aucune dépendance). |
| `robots.js` | **Ajouté (01/12/2026).** Catalogue des robots choisissables par joueur : `formula` (Formula_Hockey.step, défaut et référence des essais IA), `robotA` (robotA.glb), `param` (modèle paramétrique), `custom` (robot importé par l'utilisateur). Les préréglages sont lus une fois puis gardés dans IndexedDB (clé `preset:<id>:1` ; incrémenter `CACHE_V` si la lecture change). |
| `i18n.js` | **Ajouté (01/12/2026).** Langue FR / PT-BR : traduit le DOM à partir d'un dictionnaire (le code garde ses textes français). |
| `i18n.test.js` | **Ajouté.** 5 tests : `node --test i18n.test.js`. |
| `style.css` | Styles (non modifié). |

Flux : `index.html` → `main.js` lit les réglages dans l'URL (`?mode=human|ai|hockey&clé=valeur…`) → crée le monde et les robots → `start()` → `loop()`. Les réglages se changent dans le menu puis s'appliquent au prochain lancement (la page se recharge avec les réglages en paramètres d'URL).

Dans `main.js` : `createRobot(team,color,spawn)` construit un robot (caisse, crochets, plaque, véhicule à 2 roues). `robots[]` contient tous les robots, `robots[0]` est le robot « principal » (caméra, diagnostic, touche R). Les constantes `robot`, `vehicle`, `wheelPos`… désignent `robots[0]`. `hockeyTick(dt)` est appelé à chaque pas physique (1/120 s) et fait avancer le match.

## 2. Hockey : règles

Sources : IIHF Official Rule Book 2026/27 v1.0 (juin 2026). Lu : règle 1 (patinoire, buts, palet), 76 (remises en jeu), 77 (chrono), 78 (buts), 85 (palet sorti). Non lu en détail : règles de contact (41, 42, 56, 69), 84 (prolongation), 86, annexe VI (position des lignes bleues, zone de but).

| Règle IIHF | Adaptation | Statut |
|---|---|---|
| Durée de la partie | 5 minutes d'un seul tenant, sans périodes (règlement RoboCore Hockey de Robôs, §4.1) | 1 temps de `periodDuration` s (défaut 300, réglable 60-600), temps effectif | Fait (27/11/2026) |
| But : palet entièrement franchi, entre les poteaux | Centre du palet au-delà de la ligne + rayon, palet entièrement dans l'ouverture. Testé à chaque pas physique (1/120 s) | Fait |
| But contre son camp compte pour l'adversaire | Équipe 0 défend z = +L/2, équipe 1 défend z = −L/2 | Fait |
| Remise en jeu après un but | Réglage `puckReset` (Configuration › Match – Hockey). **1** : le palet remonte à 4,5 m au centre pendant `goalResetDelay` (1,4 s) puis est lâché. **0** : le palet reste où il est et le jeu continue ; un palet resté dans le but ne marque qu'une fois, il doit ressortir. Dans les deux cas les robots **ne sont ni bloqués, ni repositionnés, ni ralentis** et le chrono s'arrête seulement pendant le retour du palet | Fait |
| Palet sorti / coincé (3 s) | Bandes pleines : le palet ne sort pas. Palet immobile (< 0,4 m/s) 6 s sur le terrain (pas au fond d'un but) ou hors du terrain → le palet revient au centre comme après un but, sans point et sans toucher aux robots | Fait |
| Départ de match et de mort subite | Seul moment où les commandes sont verrouillées : robots replacés, décompte 3-2-1, puis lâcher | Fait |
| Mode solo (1v0) | Un seul robot, sans adversaire (section 4) | Fait |
| Égalité : mort subite (§4.4) | Pause de 4 s puis remise en jeu comme au départ ; le premier but gagne, sans limite de temps (le chrono affiche le temps écoulé, « +m:ss »). Pas de match nul | Fait (27/11/2026) |
| Gardien, hors-jeu, icing, pénalités, changements | Pas en V1 | Reporté |
| Contacts autorisés, interférence | Contacts libres. Un robot renversé plus de 3 s est replacé à son départ | Fait (non issu des règles IIHF) |

`winningScore` (défaut 0 = aucun, le règlement ne fixe que la durée) reste disponible comme score cible optionnel : > 0, le match s'arrête dès qu'une équipe l'atteint. `overtimeDuration` est supprimé (mort subite illimitée).

## 3. Dimensions

Référence IIHF : patinoire 60 m × 26-30 m, coins arrondis 7-8,5 m, ligne de but à 4,0 m du fond, but 1,83 × 1,22 m, cercle de remise en jeu rayon 4,5 m, palet 7,6 cm × 2,5 cm. Soit 150 m² par joueur sur la patinoire officielle (12 joueurs), beaucoup trop pour des robots.

Robot actuel : 2,3 m de large, châssis 1,9 m + crochets 1,55 m. Palet actuel : 0,9 m de diamètre, 0,22 m de haut.

| | 1v1 | 2v2 | 3v3 |
|---|---|---|---|
| Terrain (l × L) | 20 × 33 m | 24 × 39,6 m | 28 × 46,2 m |
| Aire par robot | 330 m² | 238 m² | 216 m² |
| But (ouverture × profondeur) | 6,5 × 3,5 m | idem | idem |
| Départ des robots | z = ±0,3 L, répartis sur la largeur | idem | idem |

Choix : le 1v1 garde le terrain et le but **déjà réglés** (20 × 33 m ; but 6,5 m ≈ 2,8 largeurs de robot, proche de l'hypothèse « 3 robots »). Chaque robot supplémentaire par équipe ajoute 20 % aux deux dimensions (`fieldScale`). Les chiffres des formats 2v2 et 3v3 sont une hypothèse de départ, à ajuster en jouant. Non fait : coins arrondis (équivalent des 7-8,5 m officiels), cercles de remise en jeu, lignes bleues.

## 4. Contrôleurs

Les joueurs humains sont les `humanPlayers` premiers robots (équipe 0 / équipe 1 en alternance) ; les autres sont pilotés par l'IA de `hockey.js` (niveau `aiLevel`, section 9).

**Attribution par joueur** (menu › Hockey, une ligne par joueur humain, transmise par le paramètre d'URL `devices`) :
- **Automatique** (défaut) : joueur 1 = clavier A (touches de COMMANDES, modifiables) + manette 1 ; joueur 2 = manette 2 + clavier B ; joueur 3 et suivants = manette de même numéro, sinon IA.
- **Clavier A** (Z S Q D, modifiable), **Clavier B** (flèches, fixes), **Manette 1 à 4** (n-ième manette connectée) : le joueur n'utilise que ce périphérique.
- Pas de conflit : un périphérique choisi par un joueur est grisé chez les autres, et un joueur en « Automatique » n'empiète pas sur un périphérique choisi par un autre. Une manette choisie mais absente laisse le robot immobile (le menu affiche « non détectée »).
- Toutes les manettes partagent la même configuration d'axes et d'inversions (panneau COMMANDES). Les boutons reset/caméra/diagnostic viennent de la première manette connectée.

**Mode solo (1v0)** : bouton « Solo » du menu (réglage `solo`). Un seul robot (équipe bleue), terrain 1v1, aucun adversaire ni IA. Un but dans le but adverse compte pour le joueur ; un but contre son camp compte pour l'équipe rouge absente. Les règles de match (périodes, prolongation, score cible) restent celles du hockey.

## 5. Physique

**Aucun paramètre physique modifié.** Mesures sur l'ancien code (banc d'essai Node avec le vrai Rapier) :

- Robot : atteint ≈ 23 m/s en 0,5 s, ≈ 26 m/s au maximum.
- Palet libre : décélération ≈ 6,5 m/s² (10 m/s → arrêt en ≈ 1,5 s ; 6 m/s → 2,8 m).
- Rebond palet sur mur : 13 % de la vitesse à 25 m/s.
- Ces deux valeurs sont cohérentes avec une moyenne des coefficients palet/sol (0,1 et 1,2 → 0,65) et palet/mur (0,25 et 0 → 0,125), ce qui est la règle de combinaison par défaut de Rapier (non vérifiée dans le code Rapier lui-même). Si c'est bien le cas, `hockeyPuckSlide` et `hockeyPuckBounce` agissent bien moins que leur valeur affichée. **À décider avec toi** après essais à la main : changer ces valeurs modifie nettement la sensation du palet.

Seule correction de comportement : `driveRobot` réveille le robot (`wakeUp`) dès qu'il reçoit une commande, et le palet est réveillé au lâcher.
- Problème : un robot immobile depuis plus de 2 s ne réagissait pas à la touche S (reculer = crochets en avant) tant qu'une autre entrée ne le réveillait pas. Défaut déjà présent dans le code d'origine (mesuré : 0,00 m en 1 s). Pendant le compte à rebours de 3 s, robots et palet s'endormaient aussi.
- Résultat observé : S déplace maintenant le robot de 3,43 m en 1 s ; trajectoires du laboratoire identiques à l'ancien code.

## 6. Tests réalisés (banc d'essai Node : vrai `main.js`, vrai Rapier et Three, DOM simulé)

- 21 tests unitaires de `hockey.js` : 21/21 réussis (dont les deux options de réinitialisation, la continuité après un but, le départ de match/période, la difficulté de l'IA).
- Continuité après un but, vrai moteur, 1v1/2v2/3v3 × `puckReset` 1 et 0 : aucun robot téléporté, vitesse non remise à zéro, commandes actives pendant tout le but, palet au centre au lâcher (option 1) ou resté dans le but sans double but (option 0), chrono cohérent.
- Laboratoire (modes manuel et IA) : trajectoires ancien/nouveau code identiques sur 8 s simulées (57 lignes, 18 objets physiques inclus).
- Matchs IA contre IA (périodes de 60 s, score cible 9, une partie déterministe par ligne, donc indicatif et non statistique) :

| Format | Buts/min | Remises sans but | Robot renversé | Palet max |
|---|---|---|---|---|
| 1v1 | 20,8 | 0 | 0 % | 24,5 m/s |
| 2v2 | 6,5 | 4 | 2,8 % | 32,7 m/s |
| 3v3 | 12,9 | 1 | 0 % | 27,1 m/s |

- Vrai navigateur (Chromium headless, rendu logiciel, `esm.sh` redirigé vers les copies npm) : le jeu démarre en 1v1 et 2v2, le HUD s'affiche et se met à jour (décompte, score, chrono, bandeau de but), aucune erreur de console.
- Attribution des périphériques, 15 scénarios avec de fausses manettes branchées sur le vrai moteur (clavier A/B, manettes 1-2, échange des rôles, conflit, manette absente, « Automatique ») : tous conformes.
- Mode solo, avec et sans remise du palet : 8 contrôles chacun (un seul robot, normalisation d'une URL contradictoire, pilotage, buts dans les deux sens).
- Tous les réglages listés dans les menus existent et se transmettent par l'URL.

**Non testé** : le rendu en 3v3 et sur de grands écrans, le cadrage des caméras en 2v2/3v3 (voir section 8), commandes tactiles, vraies manettes, sensations et équilibrage avec des humains, performances sur appareil lent.

## 7. Problèmes connus, non corrigés

- Touche « avancer » (Z) : le robot roule côté opposé aux crochets (mesuré). L'attaque se fait en marche arrière (S) ; l'IA utilise donc `f < 0`. Conservé tel quel pour garder les sensations.
- `base.scale.set(baseWidth/2.3, baseHeight/.65, baseLength/3.25)` dans `tuneRobot` : avec les valeurs par défaut (largeur 2,3, hauteur 0,55, longueur 1,9) le châssis visible est réduit à 85 % en hauteur et 58 % en longueur par rapport à sa boîte physique. Visuel seulement, à vérifier à l'écran.
- `goalResetDelay` n'était lu par aucun code. Il règle maintenant la durée du retour du palet après un but (défaut 1,4 s ; l'ancien code figeait 0,85 s).
- README « V15 » et `index.html` « V20 » : numéros de version incohérents.
- L'IA reste simple : elle ne sait pas tirer, passer ni défendre intelligemment. Le niveau 10 est « le plus fort de cette IA », pas un expert (voir section 9).
- Avec `puckReset = 0`, l'IA récupère mal un palet resté dans le but : 3 buts en 3 minutes de jeu observés en IA contre IA, contre 2 à 7 buts/min avec `puckReset = 1`. Un joueur humain peut le sortir.
- Les robots non principaux n'ont pas de diagnostic visuel (raycasts) : réservé à `robots[0]`.

## 8. Interface

**Refonte faite** dans l'esprit Apple classique, clair ou sombre selon le système : `style.css` entièrement réécrit (jetons, boutons avec retour d'appui `scale(.97)` en 160 ms, listes groupées, contrôles segmentés, interrupteur, feuilles translucides, états de focus clavier, mouvement/transparence/contraste réduits). Classes manipulées par le JS conservées (`hidden`, `waiting`, `connected`, `started`, `phone`, `ai`).

- **Menu** (`index.html`) : configuration de match intégrée (format 1v1/2v2, joueurs humains, difficulté IA, palet remis au centre) qui pilote les vrais réglages ; laboratoire en liste. Tient en 1280 × 720 sans défilement.
- **Configuration** : feuille avec recherche, sections groupées, 32 réglages.
- **Commandes**, **navigation en jeu**, **statistiques du laboratoire**, **commandes tactiles** : même système. Textes en casse normale (JS et HTML).
- **HUD hockey « Diffusion »** : inchangé, conservé en fin de `style.css`.

**Vérifié dans Chromium** (clair et sombre) : menu, clics de la configuration de match (les réglages réels changent, les joueurs humains sont ramenés à 2 en repassant en 1v1), recherche de réglages (11 lignes pour « palet »), feuille des commandes, navigation et HUD en jeu, plus petite police 13 px, aucune erreur de console.

**Contrastes (WCAG AA, texte)** : mesurés sur les pixels rendus dans Chromium, clair et sombre. Avant correctifs : 58 textes sous 4,5:1 sur 172 (texte secondaire gris et texte bleu en clair, blanc sur bleu du bouton principal en sombre). Après : 252 textes d'interface (menu en 3 états, configuration, commandes) et 52 textes en jeu, dont le pire cas sur fond blanc, **0 sous le seuil**. Correctifs : texte secondaire plus foncé, bleu d'accent dédié au texte (`--accent-text`), fond de bouton dédié (`--accent-btn`), matières translucides plus opaques en jeu, tuile sombre derrière le décompte. Non mesuré : contrastes des composants non textuels (bordures, interrupteur, anneau de focus), menu déroulant natif des sélecteurs, mesure sur l'ensemble des images d'une partie (une seule image par écran).

**Non vérifié** : lecteur d'écran, navigation complète au clavier, commandes tactiles sur téléphone, passe `break-ui` (noms très longs, valeurs extrêmes), écrans plus petits que 1280 × 720.

**Reste à faire** : profil de commandes par manette ; boutons reset/caméra par joueur ; cadrage de la caméra par défaut en 2v2/3v3 (le fond du terrain sort de l'écran en vue Iso suivie).

## 9. IA et difficulté

Réglage `aiLevel` (1 à 10, défaut 5), dans le menu et dans Configuration › Match – Hockey. `aiProfile(niveau)` dans `hockey.js` :

| | Niveau 1 | Niveau 10 |
|---|---|---|
| Vitesse maximale (commande) | 0,3 | 0,6 |
| Délai de réaction | 0,30 s | 0 |
| Erreur de visée | 0,35 rad | 0 |
| Approche « derrière le palet » | non (fonce droit) | oui (à partir du niveau 6) |

**Mesures** (vrai moteur, parties de 3 × 30 s, 3 graines × 2 côtés, donc 6 parties par comparaison : tendance, pas statistique) :
- Délai de réaction : le levier le plus fort (délai 0 : 28 buts contre 18 ; délai 0,3 : 7 contre 12).
- Vitesse : gain régulier de 0,3 à 0,6 ; au-delà de ≈ 0,65 la poussée sature (le robot plafonne à ≈ 25 m/s) et l'IA perd le contrôle du palet (0,85 : 17 buts contre 28 ; 1,0 : nettement perdant). D'où le plafond à 0,6.
- Anticipation de la vitesse du palet : faisait perdre dans les deux réglages testés, supprimée.
- Approche derrière le palet : neutre en 1v1, décisive en équipe (sans elle 7-17 en 2v2 et 9-16 en 3v3), donc réservée aux niveaux 6+.
- Ordre de force obtenu en 1v1 : 10 bat 8 (5-1), 8 bat 6 (5-1), 6 bat 4 (4-1), 10 bat 5 (5-0), 10 bat 1 (5-1) ; 4 contre 1 à égalité (3-3). En 2v2 et 3v3, le niveau 10 bat les niveaux 5 et 2 à chaque fois (5-0 ou 6-0).
- Première version (vitesse jusqu'à 1,0, anticipation) : le niveau 10 perdait contre le niveau 3. Corrigée par ces mesures.

## 10. Réglages supprimés (audit de simplification)

Méthode : chacun des 55 réglages physiques, de caméra et de terrain a été mis à son minimum puis à son maximum, dans 3 scénarios identiques et reproductibles (laboratoire manuel, laboratoire IA, hockey avec tirs dans le but et contre le mur), en comparant l'état complet des corps (position, rotation, vitesse) ; un 4e scénario fait chuter un robot de 10 kg sous gravité maximale. Les 9 réglages de match (format, durées, IA, palet…) n'ont pas été testés : ils ne sont pas physiques.

**Supprimés (64 → 58), sans aucun effet sur toute leur plage :**

| Réglage | Preuve |
|---|---|
| `goalHeight` (hauteur des buts) | Lu par aucune ligne de code ; aucun effet mesuré. |
| `playerForce` (force moteur joueur) | Bornait une force qui ne dépasse jamais 595 N (accélération max 59,5 × masse max 10) alors que le curseur commençait à 1 020 N : ne pouvait jamais agir. Min, max et 10⁷ N identiques ; seule la valeur 1 N, hors curseur, change quelque chose. |
| `brake` (frein au relâchement) | Effet seulement sous ≈ 10 N ; curseur de 30 à 270 N : inerte. |
| `brakeDeceleration` et `brakePower` (frein en marche arrière) | Effet seulement sous ≈ 32 N au total ; curseurs ≥ 61 N pour toute masse : inertes. `brakePower` n'était qu'un plafond dans un `min()`. |
| `maxSuspensionForce` | Min (1 500), max et 10⁷ N identiques, y compris dans la chute d'un robot de 10 kg ; seule la valeur 1 N change. |

Remplacés par une constante de 75 N par roue pour les deux freins (au-dessus des seuils mesurés) ; la suspension garde la valeur par défaut de la bibliothèque.

**Preuve d'équivalence** : ancien et nouveau code donnent des états physiques strictement identiques sur 11 configurations (4 scénarios, masses 2, 4 et 10 kg, accélération et vitesse maximales), et le laboratoire reste identique au code d'origine.

**Conservés** : tous les autres réglages physiques ont un effet mesuré (au moins dans un scénario). Les 6 réglages de caméra n'ont aucun effet physique (vérifié) mais règlent la vue : conservés. `aiForce` n'agit que sous ≈ 96 N (le curseur va de 35 à 295 N) : conservé car il agit dans une partie de sa plage.

**Limite** : « aucun effet » est établi dans ces scénarios et sur la plage des curseurs ; une situation non couverte pourrait exister. Les anciennes configurations exportées qui contiennent les clés supprimées restent chargeables (clés ignorées).

## 11. Simplification des réglages (58 → 32)

Principe : seuls les vrais leviers de jeu restent des curseurs ; le reste devient une constante égale à l'ancienne valeur par défaut, donc la physique par défaut ne change pas. Les constantes se modifient dans la ligne `Object.assign(settings,{…})` de `main.js` (juste après la lecture de l'URL) ; elles ne sont plus réglables depuis l'interface ni par l'URL.

**Suspension : 7 réglages → 2.** `stiffness` (raideur) et `damping` (amortissement unique : détente = `damping`, compression = 0,75 × `damping`, le rapport des anciens défauts 6 et 4,5). Fixés : `suspensionRest` 0,16, `wheelHeight` 0,18, `wheelRadius` 0,29. `grip` (adhérence des roues) reste.

**Autres réglages fixés** (valeur = ancien défaut) : `baseHeight`, `hookThickness`, `centerOfMassX`, `centerOfMassZ`, `aiForce`, `aiSpin`, `gravity`, `restitution`, `timestep` (120 Hz), `wallHeight`, `wallThickness`, `goalDepth`, `hockeyPuckHeight`, `puckHeight`, `puckRestitution`, `puckFriction`, et les 6 réglages de caméra.

**Réglages conservés (32)** : Match – Hockey (9) ; Terrain – Hockey : `fieldWidth`, `fieldLength`, `goalWidth` ; Palet – Hockey : diamètre, masse, rebond, glissement ; Robot : `baseWidth`, `baseLength`, `hookLength`, `mass`, `centerOfMassY` ; Moteurs : `maxSpeed`, `acceleration`, `playerSpin` ; Suspension et roues : `stiffness`, `damping`, `grip` ; Physique : `friction`, `linearDamping`, `angularDamping` ; Palets – laboratoire : diamètre, nombre.

**Preuve d'équivalence** : la version à 58 réglages et celle à 32 donnent des états physiques strictement identiques sur 23 configurations (laboratoire manuel et IA, hockey, chute d'un robot de 10 kg ; masses, raideur, amortissement 3 / 9 / 10 avec l'ancien couple compression-détente correspondant, adhérence, vitesses, dimensions du robot et du terrain, palets). Laboratoire identique au code d'origine ; 21 tests unitaires, continuité, solo et périphériques inchangés ; 32 lignes dans la feuille de configuration, sans erreur de console.

**Limite** : la physique est identique aux valeurs par défaut et aux valeurs testées des curseurs conservés ; les valeurs figées ne peuvent plus être explorées sans modifier le code.

## Calibrage Hockey Micro (règlement Robocore 15/01/2024) — ajouté par Claude

Tout est maintenant en mètres réels (SI). Source : `Regras - Hockey.pdf` (§2.2, 2.8.5, 2.8.6, 3.2).

| Élément | Valeur | Origine |
|---|---|---|
| Robot | 454 g, châssis 0,18 × 0,13 m + nez 0,07 m (≤ 0,20 m) | règlement §2.2 |
| Ring | 3,3 × 1,65 m (45 % du Pro), fixe quel que soit le format | §3.2.1 (2,93–3,66 × 1,46–1,83) |
| Buts / murs / coins | 0,52 m, 0,18 m de haut, coins de rayon 0,135 m | §3.2.2, 3.2.3, 3.2.1 |
| Palet | Ø 31,7 × 12,7 mm, **12 g (estimation, non fixée par le règlement)** | §3.2.5 |
| Vitesse max / accélération | 3 m/s / 6 m/s² commandés (≈ 3,2 m/s² mesurés) | **hypothèse**, à vérifier sur un vrai robot |
| Rotation | ≈ 8 rad/s après 1 s (playerSpin 0,5) | **hypothèse** |
| Grip roues / friction palet / rebond | 1,1 / 0,25 / 0,4 | **hypothèse** (caoutchouc sur sol dur) |

- `hockeyPuckSlide` et `hockeyPuckBounce` sont maintenant les coefficients réels (friction = minimum, rebond = maximum des deux surfaces).
- Nez arrondi : `hockey.js` → `scoopShape` (règles §2.8.5 : creux ≤ ½ palet ; §2.8.6 : ouverture ≥ 40 mm), `noseParts` (collisions, polygones convexes) et `noseOutline` (affichage). Réglages `scoopRadius`, `scoopDepth`. `microCheck` affiche la conformité dans le menu.
- Centre de gravité avant/arrière : réglage `centerOfMassZ` rétabli (0 = sur l'essieu ; > 0 charge le nez et réduit la traction : à +6 cm le robot ne démarre plus).
- Robot importé (à faire) : fournir à `noseParts` les polygones convexes issus du modèle ; la boucle de collision de `createRobot` les utilise déjà.
- Corrigé : `tuneRobot` mettait le châssis visuel à l'échelle de l'ancien modèle (÷2,3) ; il utilise maintenant `chassisSize`.
- IA réglée pour le Micro (causes trouvées au banc : le correcteur de cap n'avait pas d'amortissement et faisait tourner le robot en rond ; le point d'approche tombait hors du ring près des murs ; le robot renvoyait le palet à pleine vitesse). Corrections : gain proportionnel sur l'angle (la rotation est asservie en vitesse, voir ci-dessous), point d'approche ramené dans le ring (on attaque le palet s'il est déjà atteint), vitesse × 0,8 à moins de 30 cm du palet (`NEAR_PUCK_SLOW`), sortie d'impasse dans `thinkAI` (recul de 0,6 s après 0,8 s bloqué).
  Mesures sur 12 min simulées : IA seule niv. 10 ≈ 1,1 but/min ; IA contre IA niv. 10 : 1v1 1,8, 2v2 0,7, 3v3 1,1 but/min ; niv. 6-8 : 0,3 à 1,2. Niv. 5 et moins : marque rarement, par conception (pas de visée vers le but). Ancien terrain : ≈ 2,5 but/min en 1v1. Pas de mesure contre un humain.
- Le laboratoire (caisses, murs, rampe) a été réduit d'un facteur 10 ; démarrage vérifié, comportement non testé en détail.

## Import d'un robot (STEP, IGES, STL, OBJ, GLB/GLTF, PLY) — ajouté par Claude

- `robotimport.js` (pur, testable) : `readParts` (lecture), `unitScale`/`scaleParts`, `splitComponents` (pièce unique → composants connexes), `detectRoles` (roues = corps de révolution par paires coaxiales, nom « wheel/roue/… » favorisé, moyeux et vis coaxiaux rattachés), `buildModel` (orientation : essieu = axe latéral, haut = côté où les roues touchent le sol, avant = côté où le châssis dépasse le plus des roues ; centre de gravité par volume ; hitboxes), `modelCheck` (gabarit 20 × 20 cm, 454 g), `applyToSettings`.
- `robotimport-ui.js` : zone « Robot importé » dans la Configuration (unité, inversion avant / haut-bas, masse, rôle de chaque partie modifiable, aperçu de dessus avec l'avant en haut) et stockage dans IndexedDB (clé `robotModel`). « Utiliser ce robot » recharge la page ; « Revenir au robot paramétrique » efface le modèle.
- Dans le jeu : le châssis et le nez paramétriques sont remplacés par le modèle ; collisions = une enveloppe convexe par pièce pleine, ou des tranches de 1 cm (coupe exacte des triangles) pour une pièce creusée (nez arrondi) ; les roues sont des roues de véhicule (nombre quelconque, rayon et position du modèle) ; les dimensions, le centre de gravité et la masse du modèle écrasent les réglages (le curseur de centre de gravité reste réglable ensuite).
- Lecteurs : STEP/IGES/BREP via `occt-import-js` (chargé depuis jsDelivr), les autres via les chargeurs Three.js (esm.sh). Hors ligne, seul un format déjà en cache fonctionne.
- Limites : pièce unique dont les roues sont soudées au châssis (STEP « fusionné ») → roues non détectables, tout est châssis, roues par défaut ; la forme du nez importé n'est pas contrôlée (§2.8.5/2.8.6) ; GLTF avec fichiers externes non résolu ; FBX, 3MF, DAE non pris en charge.
- Corrigé au passage : l'inertie était plafonnée à 0,01 kg·m² (≈ 5× la valeur réelle) ; la friction du châssis est maintenant le coefficient réel (règle « minimum » avec le sol) ; la rotation est asservie en vitesse (`maxTurnRate` 9 rad/s, force limitée par `playerSpin`), donc indépendante de l'inertie et du centre de gravité.
- Fichiers de test : `test-robots/` (robot de référence en STEP, STL, OBJ, GLB, script `gen.py` cadquery). `robotimport.test.js` ignore les tests de fichiers si `occt-import-js` et `three` ne sont pas installés.

## Terrain hockey et maniabilité (26/11/2026)

- Terrain : sol de 2 cm (dessus à y = 0, sol extérieur à y = -2 cm), arêtes noires des murs de 1 cm, sol visible à coins arrondis de même rayon que la face intérieure des murs, buts ouverts (le bloc noir de 12 cm qui les recouvrait est supprimé). Collider du sol : un seul cuboïde continu sous terrain et buts ; un `convexHull` plat laisse traverser le palet dans Rapier, et deux colliders jointifs font décoller le palet à la ligne de but.
- Freinage (hockey uniquement) : `setWheelBrake` n'a aucun effet mesurable (3 à 75 N identiques) et provoque un coup de lacet de plusieurs rad/s au relâchement. Le robot freine donc avec le moteur (`HOCKEY_BRAKE_GAIN`) : arrêt depuis 2,2 m/s en 0,5 s sur 0,4 m, au lieu de plus de 1,6 s et 2 m. L'inversion de commande passe aussi par le moteur. Le mode laboratoire garde l'ancien comportement.
- Valeurs réelles (mesurées, robot Micro 454 g) : accélération réelle ≈ min(0,95 × annoncée ; 1,55 × vitesse max), vitesse réelle ≈ 0,9 × vitesse max. Au défaut, 6 m/s² annoncés donnent ≈ 4,7 m/s² et 3 m/s donnent ≈ 2,7 m/s. L'interface l'affiche sous les curseurs « Moteurs ».
- Réglages inertes ou limites : `acceleration` n'agit plus au-delà de 1,55 × vitesse max / 0,95 ; `grip` n'agit que sous ≈ 0,45 ; `playerSpin` < 0,3 est instable ; `maxSpeed` ≥ 3,5 retourne le robot en virage serré ; `maxTurnRate` n'a pas d'effet net sur les retournements.
- Retournements : encore 1 cas sur 10 en conduite aléatoire de 12 s aux réglages par défaut (4 sur 10 avant le freinage moteur), au contact du mur de fond en rotation rapide. Un robot renversé plus de 3 s est replacé à son départ.
- Adhérence latérale (hockey) : la rigidité du frottement latéral Rapier valait 1 (défaut), donc le robot glissait comme sur de la glace (0,5 m/s de vitesse latérale ne perdait que 0,16 m/s en 0,5 s) ; `grip` ne la modifie pas. `HOCKEY_SIDE_GRIP` = 15 : arrêt latéral en 0,25 s (0,04 m) et 0 retournement sur 30 conduites aléatoires de 12 s (contre 4 à 6 sur 30 avant). Les deux roues du robot par défaut sont aussi alignées sur le même essieu en hockey (la roue droite était décalée de 4,2 cm vers l'arrière) : la rotation sur place pivote autour du centre sans glissement des roues (0,37 m/s avant, 0 après). Le robot importé garde les roues de son modèle.

## Correctifs du 27/11/2026 : palet, murs, caméras

- Palet lâché à la remise en jeu : il tombe de 0,45 m (`holdHeight`) à ~3 m/s et traversait un collider de sol de 2 cm. Le collider du sol fait maintenant 30 cm (`floorColliderT`) ; le sol visible reste à 2 cm.
- Robot plaqué contre un mur : throttle maintenu + braquage donnait 0° de rotation en 1,5 s (relâché : plus de 500°), car la poussée contre le mur bloquait la rotation. En hockey, si la vitesse est quasi nulle et la rotation < 35 % de la consigne depuis 0,25 s, le robot recule 0,3 s (40 % de l'accélération) dans le sens opposé à sa poussée (`HOCKEY_UNSTICK_DELAY`, `HOCKEY_UNSTICK_TIME`) : même cas = 560° en 1,5 s. Attention aux mesures de rotation : les angles doivent être cumulés (un angle ramené entre -180° et 180° donne de faux « blocages »).
- But du fond : entré en biais, le robot peut se retrouver en travers entre les poteaux ; la marche avant/arrière ne fait que le pousser contre l'autre poteau, il faut pivoter (la rotation y fonctionne, 150° en 1,5 s).
- Caméras : curseurs hauteur / éloignement / angle pour la caméra latérale, la caméra derrière le but et la caméra de suivi (groupes « Caméra … » des options). Valeurs par défaut (28/11/2026) : latérale 1,5 m / 0,2 m / 0° ; derrière le but 1,5 m / 0,2 m / 0° ; suivi 0,75 / 1,2 / 0° (avant : 2,2 / 1,6 ; 1,9 / 0,9). Les anciennes valeurs de caméra étaient réimposées par un `Object.assign` après lecture de l'URL, donc les réglages étaient perdus au lancement : elles sont maintenant dans `SETTINGS_DEF`. L'angle des caméras fixes est une rotation horizontale de la vue ; celui de la caméra de suivi est un angle autour du robot (0 = côté crochets).
- Glissement en mouvement (27/11, suite) : en virage le robot dérapait de 19° à 42° (0° en ligne droite). `HOCKEY_SIDE_GRIP` passe de 15 à 60 et la rotation demandée diminue avec la vitesse (`HOCKEY_TURN_SPEED_LIMIT` = 1,5 : ×1 à l'arrêt, ~×0,3 à vitesse max, comme une roue extérieure limitée par le moteur). Résultat mesuré : dérapage 3–12°, rotation à pleine vitesse 2,6–3,8 rad/s, rotation sur place inchangée (8,9 rad/s), 0 retournement sur 30 conduites aléatoires, arrêt latéral en 0,01 m.

## Durée du match et rayons de roues (27/11/2026)

- Règlement (Regras do Jogo, §4.1 à 4.4) : la partie dure 5 minutes, sans périodes ; pas de score cible ; en cas d'égalité, mort subite jusqu'au premier but. `hockey.js` : `RULES.periods` = 1, plus de pauses entre périodes, évènement `overtime` à l'égalité, chrono qui compte le temps écoulé en mort subite. `hockey.js` est importé avec `?v=` dans `main.js` : à changer à chaque modification (sinon le navigateur garde l'ancienne logique).
- Robots qui se penchent en avant, roues qui montent, retournements au contact des murs et des buts : les roues du véhicule sont des rayons verticaux ; quand le châssis s'enfonce de quelques mm dans un mur, le rayon d'une roue partait de l'intérieur du mur et renvoyait une réaction de plus de 250 N (suspension normale ≈ 2 N), qui catapultait le robot (4,5 m/s en un pas). Cause d'autant plus fréquente que le robot importé (`robotA.glb`) a des roues à 8,5 cm du centre pour un châssis de 19 cm. `updateVehicle` n'interroge maintenant que le collider du sol en hockey (`world.hockeyFloorHandle`). Mesuré avec le robot importé : 3 conduites aléatoires sur 8 retournées (jusqu'à 136°) avant, 0 sur 20 après (inclinaison max 4°) ; 90 essais crochets contre murs/poteaux/fond de but sans anomalie.
- Les tests de conduite doivent aussi être faits avec le robot importé : ses dimensions, son centre de gravité et sa masse écrasent les réglages (`RI.applyToSettings`).

## Entraînement de l'IA (27/11/2026)
> **Section INVALIDÉE le 30/11/2026** : ces mesures ont été faites avec `aiMode` vrai, configuration que le jeu n'utilise pas en hockey (voir la section « Correction IA » en fin de fichier). Les valeurs apprises ont été abandonnées.


- Méthode : simulateur de matchs IA contre IA qui exécute le vrai code du jeu (`thinkAI`, `hockeyTick`, remises en jeu, physique Rapier) avec le robot importé `robotA.glb`, graine aléatoire fixée (parties reproductibles, ≈ 1,7 s réelles pour 60 s de match en 1v1, 2,3 s en 2v2). Optimisation par CEM (échantillonnage gaussien des paramètres, moyenne des meilleurs), 12 candidats × 6 matchs contre l'ancien niveau 10 à chaque génération.
- Attaque : 9 paramètres réglés en 1v1 (10 générations). Défenseur : 5 paramètres réglés en 2v2 avec l'attaque figée (8 générations). Les valeurs sont dans `AI_TUNING` (`hockey.js`) ; les valeurs d'origine sont indiquées en commentaire.
- Tendances apprises : plus de gaz (0,6 → 0,81), braquage plus vif (0,9 → 1,52), poussée du palet plus longue (2,0 → 2,58), défenseur plus en retrait (0,32 → 0,41 de la longueur) et plus lent (0,8 → 0,59).
- Validation sur des graines jamais vues pendant l'entraînement, vrai nouveau `hockey.js` contre vrai ancien `hockey.js`, côtés alternés : 1v1 = 25 victoires, 1 nul, 14 défaites sur 40 (64 %, +0,28 but/match) ; 2v2 = 44 victoires, 1 nul, 15 défaites sur 60 (74 %, +0,92 but/match). Les « meilleurs candidats » d'une génération ne comptent pas : ils sont en partie dus à la chance, seule la validation sur graines neuves fait foi.
- Niveaux : le niveau 3 perd toujours contre le 10 (6-2-12 sur 20 matchs), mais les niveaux 6, 8 et 10 sont presque indiscernables en 1v1 (écart -0,1 but/match, dans le bruit). Les réglages structurels s'appliquent à tous les niveaux ; seuls le gaz, le délai de réaction et l'erreur de visée varient avec le niveau.
- Limites : entraîné avec un seul robot (importé) et contre l'ancien niveau 10 uniquement ; 3v3 retiré ; pas de réseau de neurones. Les parties durent 60 s dans l'entraînement (le jeu : 5 min).

## Défauts de match, 3v3 retiré, import du robot (27/11/2026)

- Défauts de match : 5 minutes (`periodDuration` = 300 s) et aucune limite de but (`winningScore` = 0). Le score cible restait à 5 car `CONFIG_V6_DEFAULTS` (réglages de la version 6 des configurations) réécrit la valeur par défaut de chaque curseur après la définition de `SETTINGS_DEF` : toute valeur par défaut modifiée dans `SETTINGS_DEF` doit aussi l'être, ou être retirée, dans ce bloc (même piège que pour les caméras, avec `Object.assign(settings,{...})` qui s'exécute après la lecture de l'URL). Les choix explicites des options ou de l'URL (durée, score cible) restent respectés. Mesuré avec le vrai code : défauts 300 s / 0 ; `?periodDuration=180&winningScore=3` → 180 s / 3.
- 3v3 retiré : `teamSize` est limité à 1 ou 2 (curseur, bouton du menu, et valeur lue dans l'URL ramenée à 1-2) ; `humanPlayers` est limité à 2 × `teamSize` (max 4). `H.arenaFor` et le placement des robots restent génériques (n robots par équipe) mais ne sont plus utilisés au-delà de 2. Les mesures d'IA de 3v3 plus haut dans ce fichier sont historiques.
- Import du robot : `robotimport-ui.js` refait (classes `.imp*` dans `style.css`). Carte « Robot importé » avec badge d'état (modèle paramétrique / robot actif), résumé du robot actif (dimensions, roues, enveloppes, masse), zone de dépôt (clic ou glisser-déposer), aperçu vu de dessus (quadrillage 5 cm, cotes, flèche d'avant), verdict de conformité au gabarit Micro, réglages (unité en commande segmentée, interrupteurs avant / haut-bas, masse), liste des pièces avec rôle roue / châssis / ignorer, boutons « Utiliser ce robot » et « Annuler ». La logique de lecture et de stockage (`RI.readParts`, `unitScale`, `detectRoles`, `buildModel`, `modelCheck`, IndexedDB `robotModel`) est inchangée. Testé dans un DOM simulé (jsdom) avec `robotA.glb` : lecture, rôles, unité, interrupteurs, masse hors règlement, annulation, validation, fichier invalide, robot actif, retour au paramétrique. Le rendu visuel n'a pas été vu dans un vrai navigateur.

## IA : buts contre son camp (28/11/2026)
> **Section INVALIDÉE le 30/11/2026** : ces mesures ont été faites avec `aiMode` vrai, configuration que le jeu n'utilise pas en hockey (voir la section « Correction IA » en fin de fichier). Les valeurs apprises ont été abandonnées.


- Symptôme : le robot de l'équipe du joueur semblait viser « n'importe quel but ». Deux causes mesurées avec un test à un seul robot actif (adversaire immobile, 25 s, palet et robot placés au hasard, tout but crédité à l'adversaire = but contre son camp) :
  1. Les niveaux 1 à 5 (dont le niveau 5 par défaut) n'avaient pas l'approche « derrière le palet » (`smart`) et fonçaient droit sur le palet, donc le poussaient n'importe où : niveau 5 = 2 buts adverses et 18 scénarios sans but sur 20. `smart` est maintenant vrai à tous les niveaux ; la difficulté vient du gaz, du délai de réaction et de l'erreur de visée.
  2. Même avec `smart`, un robot placé entre le palet et le but adverse rejoignait le point d'approche en ligne droite, donc traversait le palet et le poussait vers son but (tous les buts contre son camp restants, 4 sur 80 scénarios). `AI_TUNING.clear` : si le palet est sur ce trajet, le robot passe d'abord sur le côté du palet.
- Résultats : test à un robot, 30 scénarios par niveau : niveau 5 = 16 buts adverses et 0 contre son camp (avant : 2 / 0 sur 20 mais 18 sans but) ; niveau 10 = 20 et 0 (avant : 10 et 1). 0 but contre son camp sur 120 scénarios. En matchs complets (dernier robot en contact avec le palet) en 1v1 : niveau 5 : 5 % de buts contre son camp (avant 20 %), niveau 6 : 4 % (avant 47 %), niveau 10 : 0 % (avant 30 %) ; en 2v2 il en reste (niveau 5 : 15 %, niveau 10 : 25 %), probablement des déviations de défenseurs : non traité. Le niveau 3 en marque encore beaucoup (6 sur 9 en 1v1) : visée très bruitée et réaction lente par conception.
- Non-régression contre l'ancien `hockey.js` (niveau 10), 30 matchs chacun : 1v1 = 16 victoires, 3 nuls, 11 défaites (+0,10 but/match) ; 2v2 = 22 victoires, 1 nul, 7 défaites (+0,80 but/match).

## Correction IA (30/11/2026)

- Piège de configuration : en hockey, `start(false)` met `aiMode` à faux, donc les robots IA utilisent les paramètres du joueur (accélération complète, `playerSpin`), jamais `aiForce` / `aiSpin` (réservés au « Test IA » du laboratoire). Mes simulateurs mettaient `aiMode` à vrai : tout l'entraînement et ses « 72-75 % » ne valaient que pour cette configuration. Dans la vraie, les réglages appris perdaient (35 % de victoires contre les valeurs d'origine) : `AI_TUNING` est revenu aux valeurs d'origine du dépôt. Un témoin (nouveau code réglé comme l'ancien) donne bien 50 % (20-20, écart 0,00) : le banc n'est pas biaisé.
- Corrections conservées : `smart` à tous les niveaux (sans cela le niveau 5 par défaut pousse le palet n'importe où) ; contournement du palet limité à la zone proche de son but (`clearZone` = 0,4 de la longueur) car appliqué partout il coûtait du temps (33 % de victoires en 2v2 contre l'ancien niveau 10) ; défenseur plus mobile (`guardX` 0,8, `guardDead` 0,8, suivi en profondeur `guardK` disponible mais à 0) ; détection de blocage de l'IA étendue aux rotations seules.
- Mesures dans la configuration réelle, 40 matchs de 60 s en 2v2 contre l'ancien niveau 10 : 43 % de victoires (-0,2 but/match), dans la marge d'erreur (± 8 %). Test à un robot (25 s, 20 scénarios, tout but crédité à l'adversaire = contre son camp) : niveau 5 = 11 buts adverses, 0 contre son camp ; niveau 10 = 16 et 1.
- Défaut « l'IA ne s'active que si on la touche ou après un but » : reproduit dans le vrai navigateur (Chromium headless + WebGL), IA contre IA en 2v2 : un défenseur restait garé 91 % du temps (0,6 m parcourus en 40 s). C'est le rôle de défenseur (position fixe près de son but, zone morte de 20 cm). Après correction : 77 % pour le plus immobile, 1,4 m parcourus ; en 1v1 les deux robots sont actifs en permanence (14-16 m en 35 s). Un défenseur qui avance avec le palet (`guardK` 0,15 à 0,6) bouge davantage mais perd plus (35-45 % de victoires) : compromis non tranché.
- Méthode de test navigateur : paquet npm `@sparticuz/chromium` (Chromium embarqué) + `puppeteer-core`, serveur local qui remplace les deux imports Internet (Three.js, Rapier) par les copies de `node_modules` et expose `window.__dbg` (robots, match, réglages) ; lancer avec `AWS_EXECUTION_ENV=AWS_Lambda_nodejs20.x` et `--use-angle=swiftshader`. Le rendu logiciel tourne à ~6 images/s : la simulation avance moins vite que le temps réel, ce qui ne change pas les mesures en temps de jeu simulé. Chaque test de comportement doit se faire dans cette configuration (`mode=hockey`), pas dans un simulateur à `aiMode` vrai.

## Choix du robot par joueur et langue (01/12/2026)
- **Robot par joueur** : paramètre d'URL `robots=a,b,c,d` (dans l'ordre des robots : bleu 1, rouge 1, bleu 2, rouge 2), un sélecteur par joueur dans le menu Hockey. Défaut : `formula`. `main.js` charge un modèle par choix distinct ; `createRobot(team,color,spawn,robotModel,settings)` reçoit le modèle et une copie des réglages propre au robot (`R.S`, `R.model`, `R.chassisSize`) ; `tuneRobot` et `driveRobot` les relisent. Le robot 0 reste la référence des réglages globaux (caméra, diagnostic, IA). Limite connue : `thinkAI` et la caméra ne lisent que `settings.aiLevel/teamSize/unit` et le robot 0, donc aucune dimension globale n'est utilisée pour les autres robots.
- **Formula Hockey** : rôles de l'import automatique conservés ; seules les pièces `Front_Rampa v4` et `Fibra_Carbono_Rampa v2` sont ignorées. Résultat (mesuré) : 164 × 171 mm, 2 roues Ø 59 mm, 72 enveloppes, aucun défaut au contrôle Micro. Masse fixée à 454 g.
- **Robot importé** : la carte d'import ne concerne que le robot de l'utilisateur ; après « Utiliser ce robot », il est choisi pour le joueur 1 (`custom`).
- **Test IA** : utilise le robot du joueur 1, donc Formula Hockey par défaut. L'entraînement/les mesures d'IA des sections précédentes ont été faits avec un autre robot et ne sont PAS refaits.
- **Langue** : `fr` (source) ou `pt-BR`. Défaut = langue de l'appareil (`pt*` → PT, sinon FR) ; le choix manuel (bouton FR/PT en haut à droite) est mémorisé dans `localStorage.robotPushLabLang`. Un texte absent du dictionnaire reste en français. Pour traduire un nouveau texte : ajouter la clé française dans `PT` (modèle `{x}` pour une valeur variable). `hud-hockey.html` (prototype non utilisé) n'est pas traduit.
- **Vérifié** (Chromium headless, imports Internet redirigés vers les copies npm) : menu, partie 1v1 avec deux modèles différents (dimensions et roues propres à chaque robot), mode Test IA, cache IndexedDB (7,0 s puis 2,7 s), robot importé + robot paramétrique dans la même partie, interface en PT-BR (262 textes comparés FR/PT : 10 identiques par nature), retour exact en FR, textes écrits dynamiquement par le jeu, console sans erreur. Tests Node : 5 (langue/robots), 47 existants, 15 d'import avec dépendances.
- **Non vérifié** : appareil réel (Safari/iOS, Android), CDN réels (esm.sh, jsDelivr), hébergement GitHub Pages, parties jouées jusqu'au bout avec robots différents, qualité de l'IA avec Formula Hockey, relecture des traductions par un lecteur natif.



## 02/12/2026 — Orientation Formula Hockey, outils IA
- **Formula Hockey** : préréglage importé avec `flipFront` + `flipUp` (réglages « Inverser l'avant » et « Retourner haut / bas ») par défaut (`robots.js`, `CACHE_V = 2`). **Les sessions et modèles IA enregistrés avant ce changement ont été faits avec l'ancienne orientation : à réenregistrer / réentraîner.**
- **Outils IA (`?airec=1`)** : dossier `ai/` (recorder 1v1, dataset, modèle ONNX, évaluation par matchs, dégagement renforcé optionnel) ; entraînement dans `training/`. Désactivés par défaut.

## 02/12/2026 — Robots nommés, Laboratoire IA, DAgger
- **Robots** : bibliothèque IndexedDB de robots importés, chacun avec un nom (`robotimport-ui.js`, `robotLib:*`) ; les fichiers placés dans `robots/` sont détectés (`robots/index.json` généré par `node tools/robots-index.mjs` ou GitHub Actions ; listing de dossier en serveur local). Ids : `repo:<fichier>`, `lib:<id>`.
- **Laboratoire IA** (`?airec=1`) : ① Qui joue (humain / IA de base / modèle par équipe), ② Enregistrer, ③ Évaluer (candidat A vs adversaire B, graines fixes), ④ Mes modèles (nom, ★ référence, import).
- **DAgger** : choisir un modèle pour « Mon robot » ; l'IA pilote, reprise à la manette (stick/gâchette), retour après 1 s de neutre ou bouton Options. Sessions marquées `dagger`, poids ×3 à l'entraînement (`--dagger-weight`). Exercices de placement (mur, coin, dos au palet, loin, palet au mur).
- **Entraînement** : `train_1v1.py` accepte `--init <modele.pt>` (fine-tuning) et `--label`. Chaque modèle garde son `.pt`. Ne jamais écraser un modèle.

## 02/12/2026 — Phases 4-5 : 2v2
- **Phase 4 (recorder 2v2)** : en 2v2 (`?airec=1`), seul l'enregistrement est disponible (② ). Session `mode:'2v2'` : 4 blocs `self, ally, opp1, opp2` + `score_self, score_opp, time_left`. Les pipelines 1v1 et 2v2 s'ignorent mutuellement.
- **Phase 5 (modèle tactique)** : `node training/export_tactics.mjs <dossier>` puis `python training/train_2v2.py tactics.json`. Rôles (attaque/défense/soutien) et position visée déduits a posteriori d'une fenêtre de 1 s (heuristiques, seuils dans `ai/dataset2v2.js`). Sorties ONNX : `role` (3 logits), `target` (x, z). Non entraîné sur données réelles à ce jour.
- **Phase 6 (combinaison)** : à faire après un 1v1 stable et des sessions 2v2 réelles.

## 03/12/2026 — Résultat DAgger 2 et protocole d'expérience contrôlée
- DAgger 2 vs ctrl1v1_20261201-225314 (N = 30) : 4-0-26, buts 34-106, score 13 % [5–30 %] : nettement moins bon. DAgger 1 (N = 5) était déjà moins bon.
- Corrigé : fin de correction (sticks au neutre) exclue de l'entraînement ; poids DAgger par défaut ×2. Touches/min de 4,3 à 7,2 après correction : l'inactivité était en partie due à ce défaut.
- NON mesuré : variabilité d'un entraînement à l'autre. Comparer un modèle à un seul autre confond l'effet des corrections et le hasard de l'entraînement.
- Outils ajoutés : `export_dataset.mjs --no-dagger`, `train_1v1.py --seeds N`, bouton « Classer tous les modèles » (section ③). Le critère de choix d'un modèle est le résultat en match, pas la perte de validation.

## 05/12/2026 — 3v3 rétabli, exercices, modèle de référence
- **3v3** : `teamSize` 1-3 (curseur, bouton du menu, URL). `humanPlayers` reste limité à 4 (claviers A/B + manettes). Aucun paramètre physique ni de terrain nouveau : le ring Micro est fixe (`fieldGrow` 0), `H.arenaFor`, `H.startPose` et `H.aiCommand` étaient déjà génériques en n robots par équipe. Départs : x = -0,41 / 0 / +0,41 m, z = ±0,99 m. L'enregistreur/évaluateur IA reste 1v1 (+ enregistreur 2v2) : désactivé en 3v3.
- **Exercices** (`ai/scenarios.js`) : les marges (0,65 à 1,2 m) venaient de l'ancien grand terrain, donc « collé au mur », « coin », « loin » et « palet contre le mur » ne l'étaient pas dans le ring de 1,65 × 3,3 m. Elles sont maintenant proportionnelles au rayon du robot (`robotR`, crochets compris), au rayon du palet et à l'ouverture des buts, passés par `aiPlace`. Robot jamais face à l'ouverture du but, palet jamais sous un robot, `aiPlace` évite aussi les autres robots (30 tirages). Les tirages restent aléatoires (`Math.random`) ; `makeScenario` accepte un générateur à graine (test de reproductibilité).
- **Modèle de référence** : `REFERENCE_ID` (`ai/model-panel.js`) = `ctrl1v1_20261204-005620-s0`. S'il est importé dans « Mes modèles » et qu'aucun ★ n'existe, il est marqué ★ ; l'adversaire B du panneau Évaluer prend par défaut le modèle ★. Les modèles et leurs poids ne sont jamais modifiés. Les modèles sont dans IndexedDB du navigateur, pas chargés depuis `models/`.

## 06/12/2026 — Enregistrement et évaluation
- **Enregistreur** (`aiRecTick`) : enregistre aussi pendant les phases `goal` et `reset` (robots libres, ils se replacent) et pendant le compte à rebours de début de match ; seuls `intermission` et `ended` mettent en pause (nouveau `seg`). Pendant un enregistrement, `hockeyCmd` ne verrouille plus les commandes du compte à rebours, pour piloter/reprendre la main en DAgger dès le début (hors évaluation).
- **Évaluation** : `loop()` ne fait plus ni `sync()`, ni caméra, ni rendu tant que `aiEvalRun` est vrai ; cession à l'UI toutes les 40 ms au lieu de 12 ms.

## 06/12/2026 — Expériences pondération + règle de secours (A/B/C)
- `ai/weighting.js` : poids par ligne (`rowWeights`) à partir du FUTUR (contact dans la seconde, progression du palet vers le but adverse après contact, pénalité si le palet recule) ; réduit les lignes réellement inactives / en recherche inefficace, sauf défense, réorientation, anticipation. Fenêtres coupées aux changements de segment et aux téléportations (exercice « Placer »). Activé par `buildDataset(..., { weighting: true })` / `export_dataset.mjs --smart-weights` ; `X`/`Y` inchangés ; métadonnées dans `dataset.weighting`.
- `ai/rescue.js` : règle de secours (inactivité réelle > 1 s, palet atteignable, pivoter puis avancer derrière le palet, retour au réseau au contact ou en mouvement aligné, délai max 3 s + repos 1,5 s). Variante d'un modèle = id `<modèle>+secours` (aucun fichier de modèle modifié) ; choix dans les listes « Mon robot / Adversaire / Évaluer », classement avec case dédiée.
- `aiPlace` coupe maintenant le segment d'enregistrement (le placement téléporte robot et palet).
- Commandes et protocole : `training/EXPERIENCES.md`.

## 06/12/2026 — Audit des sessions
- `training/audit_sessions.mjs` (+ `export_dataset.mjs --exclude … --drop-blocked`, `buildDataset({ dropBlocked })`) : sessions 22-46-15 et 22-51-52 écartées (recul 48-53 %, 7-11 % de poussées à l'arrêt, 2-4× plus éloignées de s0) ; s51 (dagger6) les avait intégrées (accord de signe de f en validation 0,899 contre 0,935 pour s30-s34).

## 06/12/2026 — Référence IA de base
- `ai/baseref.js` + `buildDataset({ ref })` / `export_dataset.mjs --ref-base [--ref-weight N] [--ref-all]` : états lents conduits par le modèle étiquetés par `hockey.aiCommand` (niveau 7, poids 0,3), champ `src` ('h'/'r') ; `train_1v1.py` garde ces lignes hors validation. Tests : `ai/baseref.test.js`.

## 06/12/2026 — Évaluation plus rapide
- Classement : arrêt anticipé (`earlyStopRule`, case cochée par défaut) : un candidat est écarté après ≥ 8 matchs (pairs) si le haut de son intervalle de confiance est sous le bas de celui du meilleur déjà évalué en entier ; signalé « ⏹ arrêté à k/N » dans le classement.
- `aiEvalEnv.step` saute le compte à rebours et la pause d'égalité (phases verrouillées, ignorées par les métriques) ; les phases but/remise en jeu sont conservées (les robots s'y replacent). Tests : `ai/earlystop.test.js`.

## 07/12/2026 — Secours : poussée au contact
- Essai s0 + secours vs s0 (20 matchs) : touches/min 9,3 mais 0,2 m/touche, poussées réussies 11 %, progression 0,0 : la règle rendait la main au contact et s0 ne poussait pas. `rescue.js` : au contact, si le cap est à ±60° de la direction palet->but adverse, poussée (`pushMax` 1,2 s) avant retour au réseau ; `pushMax: 0` la désactive.

## 07/12/2026 — Exercices pilotés
- `ai/scenarios.js` : exercices `push`, `turn90`, `turn180`, `locate` (palet/robot tirés au hasard, géométrie testée sur le ring Micro). `buildDataset({ exercise: { share | mult, pattern } })` / `export_dataset.mjs --exercise-share 0.3` : les sessions dont le nom contient « exo » reçoivent un poids global qui fixe leur PART de la perte (ou un multiplicateur brut), `src` = 'e', jamais en validation (`train_1v1.py`), métadonnées dans `dataset.exercise`. Tests : `ai/exercise.test.js`.

## 07/12/2026 — Enregistrement en mode Solo
- `main.js` : l'enregistreur IA et les exercices sont disponibles en Solo (1v0). `aiFrame` fournit un adversaire fictif immobile à son point de départ (`H.startPose`) ; la méta de session porte `solo: true`. Non testé dans un navigateur.

## 07/12/2026 — Audit de l'entraînement et de l'inférence
- Vérifié sans anomalie : normalisation des modèles fine-tunés identique à s0 (écart 0,0), `mirror()` = vrai miroir physique (1 571 trames), perte pondérée normalisée, ONNX == PyTorch, `--init` repart des poids ET de la normalisation du parent.
- Anomalie d'inférence corrigée : `loadPolicy` lançait `sess.run` en parallèle sur la même session quand deux robots jouent le même modèle (ex. s0 contre s0 + secours) et `createController` avalait l'erreur (le robot restait à sa dernière commande, donc immobile). Désormais appels sérialisés par session, `lastError` conservé et message « ⚠ Erreurs d'inférence (résultats NON fiables) » dans le panneau Évaluer. Test : `ai/policy.test.js`.

## 08/12/2026 — Programme de récompense (base d'un futur entraînement par récompense)
- `ai/reward.js` (`createReward`) : récompense par pas à partir de l'état seulement : possession croissante (×1 à ×3 selon sa durée), bonus de touche espacé, +5/m de palet poussé vers le but adverse (signé), approche quand loin, −1/s d'inactivité, pénalité d'oscillation, but +10 (+10 si après ≥ 2 s de possession), encaissé −5, contre son camp −10. `training/score_sessions.mjs` : récompense/min par session (humain ctl 0 / modèle ctl 2). Tests : `ai/reward.test.js`.
- Calibrage sur les enregistrements : sessions humaines normales 40-140/min ; les 3 sessions écartées (22-46-15, 22-51-52, 22-54-18) ≈ −14 à 13/min ; lignes conduites par le modèle 45/min en moyenne (très variable sur peu de lignes).

- Évaluation : `runEvaluation` calcule la récompense (`ai/reward.js`) pour chaque équipe pendant les phases play/goal/reset ; `summarize().reward` (par minute, candidat / adversaire), ligne « récompense (par min) » dans le détail et colonne « récomp » dans le classement. Test : `ai/rewardeval.test.js`.

## 08/12/2026 — Composition des données (`--mix`)
- Candidat 224255 : `parent` null (entraîné depuis zéro), parts de perte démos 24 % / DAgger 46 % / exercices 30 % (exercices avec recul : exporté avant `noBack`) -> 0 victoire sur 20, 80 % inactif, alors que hors jeu il ressemble à s0 (recul 21 % vs 20 %). `buildDataset({ mix })` / `export_dataset.mjs --mix demo=0.6,dagger=0.25,exo=0.15` fixe la part de la perte de chaque groupe. Test : `ai/mix.test.js`.

## 09/12/2026 — AWR
- `ai/awr.js` + `buildDataset({ awr })` / `export_dataset.mjs --awr [--awr-model]` : poids exp(avantage/(σ·temp 2)) à partir de `reward.js` (retour actualisé γ 0,98, baseline par 6 cases d'état), lignes du modèle à avantage positif ajoutées (`src` 'm', jamais en validation, jamais de commande neutre). Tests : `ai/awr.test.js`.

## 09/12/2026 — Bruit DART
- `ai/dart.js` (`createDartNoise`, bruit d'Ornstein-Uhlenbeck, tests `ai/dart.test.js`) ; `main.js` : avec `?dart=σ` (ou localStorage `rpl.dart`), pendant un enregistrement le robot piloté par l'humain reçoit la commande perturbée alors que `R.lastCmd` (enregistré) reste la commande voulue ; inactif au neutre, en évaluation et quand le modèle conduit ; σ dans l'en-tête de session (`dart`). Non testé dans un navigateur.

## 15/12/2026 — Couleurs d'équipe et couleur d'origine
- `colors.js` (+ `colors.test.js`) : palette de 12 couleurs, couleur personnalisée (sélecteur natif), nuances dérivées (plaque sombre, teinte claire, texte lisible), stockage `localStorage rpl.colors`. `main.js` : couleur d'équipe appliquée à la création des robots ; bouton « Couleur d'origine » par robot (modèle importé : couleurs du fichier STEP/GLB sans mélange d'équipe, roues déjà d'origine ; robot par défaut : bleu/rouge d'origine) ; `recolorRobots()` recolore en direct ; panneau `#qColors` dans le menu Hockey. `style.css` : tableau de score (plaques, bandeaux) et pastilles d'équipe suivent `--team0/1-dark|light|ink` ; `--ui-blue/--ui-red` mis à jour. Non testé dans un navigateur.

## 15/12/2026 — Soup et maintien
- `training/soup.py` : moyenne des poids ONNX (sans PyTorch), contrôle de cohérence ; soup s30-s34 produit (≈ s30). `ai/hold.js` (+ `hold.test.js`) : variante `+maintien` (répète la dernière commande utile ≤ 0,3 s quand le réseau hésite, palet loin) ; helpers d'id dans `rescue.js` (`HOLD_SUFFIX`, `hasHold`, `withHold`, `baseId` retire les deux suffixes) ; `model-panel.js` / `eval-panel.js` : 3 versions par modèle dans les listes et le classement.

## 18/12/2026 — Banc d'évaluation headless (hors navigateur, parallèle)
- `headless/` : `boot.mjs` démarre le vrai `main.js` sous Node (jsdom pour le DOM, three.js avec rendu factice, Rapier et onnxruntime-web npm, `fetch` relatif lu sur disque, lecteur STEP `occt-import-js` npm) via les hooks `loader.mjs` ; `worker.mjs` joue une part des matchs (`runEvaluation({ indices })`), `run.mjs` répartit sur tous les cœurs et affiche le tableau habituel. `main.js` expose `globalThis.__rpl` si `__RPL_HEADLESS` ; `model-panel.js` : `setEvalControllers`. Essai sous Node : 85 s de jeu en 28 s sur un cœur, 0 erreur d'inférence. À valider contre le navigateur (voir `headless/README.md`).
- Correction : `ai/eval-panel.js` du zip « engine » contenait une faute de syntaxe (`let` dans une liste `const`) ; corrigée. Vérifier les fichiers en mode module (copie en `.mjs`).

## 22/12/2026 — Soulèvement au choc
Je ne l'ai pas validé en jeu avec les moteurs. Pour l'ajuster, change la ligne FLEX dans main.js : baisse force (0,5) si ça saute trop, et vibration (0,3) règle le tremblement.

## 23/12/2026 — Robot bloqué contre les murs et dans les buts
- Cause : colliders des murs arrêtés à y=0 ; le bas du robot passait sous l'arête et restait pincé contre le sol (reproduit : 6 essais sur 75). Ils descendent maintenant de 0,1 m sous le sol (`staticBox`, hockey).
- Coincement volontaire et rare : `JAM` dans `main.js` (chance 2 % par choc violent près d'un mur, 1,2 s de gaz pour se dégager ; `chance:0` = jamais).
- Souplesse des nez (22/12) : elle visait l'arrière (-Z) et son test de zone était toujours faux, donc elle n'agissait jamais. Corrigée (nez en +Z) ; `FLEX.force:0` la désactive. À valider en jeu.
- Test : `node --test headless/murs.test.mjs`.
- Les parties et évaluations IA d'avant ne sont plus strictement comparables (physique et tirages aléatoires).
