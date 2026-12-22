# Robot Push Lab V15

Simulateur 3D de robots pousseurs et de hockey, développé en HTML, CSS et JavaScript avec Three.js et Rapier. Le projet réunit un laboratoire de conception et d'essais, des outils d'intelligence artificielle et un mode Hockey jouable.

> Branche documentée : `backup22_12`

## Fonctionnalités

### Laboratoire et essais
- Test manuel d'un robot et réglage de ses paramètres physiques.
- Simulation de plusieurs palets et obstacles dans le laboratoire.
- Réglages de géométrie, masse, centre de gravité, suspension, roues, adhérence et amortissement.
- Affichage d'informations de simulation et outils de diagnostic.

### Mode Hockey
- Matchs **1v1, 2v2 et 3v3**, ainsi qu'un mode **Solo** sans adversaire.
- Répartition configurable entre joueurs humains et IA.
- Difficulté de l'IA réglable.
- Score, chronomètre, durée de match, score de victoire et remise en jeu du palet configurables.
- Paramètres dédiés au terrain, aux buts, au palet et aux robots.
- Plusieurs vues caméra : latérale, derrière le but, suivi d'un robot et **vue collective cadrant tous les robots**.

### Commandes
- Clavier configurable (ZQSD par défaut).
- Manettes compatibles avec l'API Gamepad du navigateur.
- Jusqu'à **quatre profils de manette indépendants**, avec affectation des axes et boutons et inversion séparée des axes.
- Test en direct des entrées de la manette.
- Commandes de réinitialisation, changement de caméra et diagnostic configurables.

### Robots et IA
- Bibliothèque de robots et import de modèles 3D (STEP, STL, OBJ, GLB selon les formats pris en charge par le module d'import).
- Panneaux dédiés à l'enregistrement de données, aux modèles IA et à leur évaluation.
- Outils de scénarios et de récupération pour les essais IA.

## Lancer le projet

Le projet utilise des modules JavaScript et importe Three.js et Rapier depuis un CDN. Il doit être servi par un serveur HTTP local : l'ouverture directe de `index.html` avec `file://` peut empêcher le chargement des modules.

Par exemple, avec Python installé :

```bash
python -m http.server 8000
```

Puis ouvrir :

```text
http://localhost:8000
```

Aucune étape de compilation n'est nécessaire pour lancer la version navigateur. Une connexion Internet est nécessaire pour charger les dépendances hébergées sur le CDN.

## Utilisation

1. Ouvrir le projet dans le navigateur via le serveur local.
2. Choisir **Test manuel**, **Test IA** ou configurer un match dans le menu.
3. Ouvrir **Configuration** pour ajuster les paramètres du robot, de la simulation ou du match.
4. Ouvrir **Commandes** pour remapper le clavier ou configurer les profils de manette.
5. En mode Hockey, choisir le format, le nombre de joueurs humains, les robots et la difficulté de l'IA avant de lancer le match.

Les réglages et affectations de commandes sont conservés dans le stockage local du navigateur.

## Commandes par défaut

| Action | Clavier |
|---|---|
| Avancer | Z |
| Reculer | S |
| Tourner à gauche | Q |
| Tourner à droite | D |
| Réinitialiser | R |
| Changer de caméra | C |
| Diagnostic | V |

Les commandes clavier et manette peuvent être modifiées depuis le panneau **Commandes**. Pour une manette, la première utilisation peut nécessiter d'appuyer sur un bouton après l'avoir connectée afin que le navigateur la détecte.

## Structure du projet

| Fichier / dossier | Rôle |
|---|---|
| `index.html` | Interface, menus, configuration et commandes |
| `main.js` | Initialisation, simulation, contrôles et boucle principale |
| `style.css` | Mise en page et styles |
| `hockey.js` | Logique du mode Hockey |
| `robots.js`, `robotimport.js`, `robotimport-ui.js` | Bibliothèque, chargement et import des robots |
| `colors.js`, `i18n.js` | Couleurs et traductions |
| `ai/` | Enregistrement, caractéristiques, modèles, évaluation, scénarios et outils IA |

## Notes

- Les paramètres sont exprimés en unités SI lorsque cela s'applique (mètres, kilogrammes, secondes).
- Les réglages du laboratoire et ceux du mode Hockey sont organisés par catégories dans la configuration.
- Les performances et le comportement dépendent du navigateur et de la puissance de la machine.
- Les fonctions de manette nécessitent un navigateur prenant en charge l'API Gamepad.
