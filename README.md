# Combat de hockey

**Combat de hockey** est un simulateur 3D de robots conçu autour d'un jeu de hockey. Il permet de piloter des robots, de configurer des matchs et de tester leur comportement dans un environnement physique simulé avec Three.js et Rapier.

> Branche documentée : `backup22_12`

## Fonctionnalités

### Modes de jeu et essais
- Matchs de hockey **1v1, 2v2 et 3v3**.
- Mode **Solo** : un joueur sans adversaire.
- Répartition configurable entre joueurs humains et robots contrôlés par l'IA.
- Mode Test manuel et mode Test IA.
- Paramètres physiques et réglages de simulation.

### Configuration des matchs
- Difficulté de l'IA réglable.
- Durée du match, score de victoire et chronomètre.
- Remise au centre du palet après un but activable ou désactivable.
- Réglages du terrain, des buts, du palet et des robots.

### Caméras
- Vue latérale.
- Vue derrière le but.
- Vue de suivi d'un robot.
- **Vue collective** cadrant l'ensemble des robots.

### Commandes
- Clavier configurable (ZQSD par défaut).
- Manettes compatibles avec l'API Gamepad du navigateur.
- Jusqu'à **quatre profils de manette indépendants**.
- Affectation personnalisable des axes et des boutons.
- Inversion indépendante de l'avance/recul et de la rotation pour chaque profil.
- Test en direct des entrées de la manette.

### Robots et intelligence artificielle
- Bibliothèque de robots.
- Import de modèles 3D (STEP, STL, OBJ, GLB selon les formats pris en charge par le module d'import).
- Outils d'enregistrement de données, de gestion de modèles IA, d'évaluation et de scénarios.

## Lancer le jeu

Le projet fonctionne dans un navigateur et utilise des modules JavaScript. Three.js et Rapier sont chargés depuis un CDN.

Il faut lancer un serveur HTTP local plutôt que d'ouvrir directement `index.html` avec `file://`.

Avec Python :

```bash
python -m http.server 8000
```

Puis ouvrir cette adresse dans le navigateur :

```text
http://localhost:8000
```

Aucune compilation n'est nécessaire. Une connexion Internet est requise pour charger les dépendances hébergées sur le CDN.

## Prise en main

1. Lancer le serveur local et ouvrir le jeu dans le navigateur.
2. Choisir **Test manuel**, **Test IA** ou configurer un match de hockey.
3. Dans **Configuration**, ajuster les paramètres du robot, du terrain et du match.
4. Dans **Commandes**, personnaliser le clavier et les profils de manette.
5. Pour un match, sélectionner le format, les joueurs humains, les robots et la difficulté de l'IA, puis lancer la partie.

Les réglages et affectations de commandes sont conservés dans le stockage local du navigateur.

## Commandes clavier par défaut

| Action | Touche |
|---|---|
| Avancer | Z |
| Reculer | S |
| Tourner à gauche | Q |
| Tourner à droite | D |
| Réinitialiser | R |
| Changer de caméra | C |
| Diagnostic | V |

Les commandes peuvent être modifiées depuis le panneau **Commandes**. Pour détecter une manette, connecte-la puis appuie sur un bouton si le navigateur ne l'a pas encore reconnue.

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

## Informations techniques

- Les paramètres physiques utilisent les unités SI lorsque cela s'applique : mètres, kilogrammes et secondes.
- Les performances dépendent du navigateur et de la puissance de la machine.
- Les fonctions de manette nécessitent un navigateur prenant en charge l'API Gamepad.
