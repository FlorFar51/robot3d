# Évaluation hors navigateur (headless)

Joue les matchs d'évaluation avec **le vrai code du jeu** (`main.js`, Rapier, mêmes règles et mêmes métriques) dans Node, **sans navigateur ni rendu**, et répartit les matchs sur **tous les cœurs** du processeur. Pas de limitation d'onglet en arrière-plan.

**GPU : aucun gain possible.** La physique (Rapier) et le petit réseau (24→64→64→64→2) tournent sur le processeur ; un GPU serait plus lent sur des appels aussi petits. Le gain vient du parallélisme (≈ un match par cœur) et de l'absence de navigateur.

## Installation (une fois)
```powershell
cd headless
npm install
```
(Node 20 ou plus récent.)

## Utilisation
```powershell
node run.mjs --a ..\models\comparaison_avec\ctrl1v1_20261204-005620-s0.onnx --b base --level 7 --n 40 --duration 120
node run.mjs --a ..\models\experimental\mon_modele.onnx+maintien --b ..\models\comparaison_avec\ctrl1v1_20261204-005620-s0.onnx --n 40
```
| Option | Rôle |
|---|---|
| `--a` | candidat : chemin du `.onnx` (le `.json` du même nom doit être à côté) ; suffixes `+secours`, `+maintien` |
| `--b` | adversaire : `base` (IA de base, défaut) ou un `.onnx` |
| `--level` | niveau de l'IA de base (défaut 7) |
| `--n`, `--seed` | nombre de matchs (défaut 40), graine (défaut 1234, comme le panneau) |
| `--duration` | durée d'un match en secondes de jeu (0 = normal, 300) ; 120 va 2,5 fois plus vite |
| `--workers` | processus en parallèle (défaut : cœurs − 1) |
| `--no-recovery` | désactive le « dégagement renforcé » (activé par défaut, comme tes évaluations) |
| `--query` | réglages du jeu : colle la partie `?...` de l'adresse du navigateur (par défaut 1v1, 0 humain) |
| `--out` | fichier JSON de résultat (défaut `rpl-eval-headless-<date>.json`) |

Sortie : le même tableau que le panneau « Évaluer » (V-N-D, IC95, métriques, récompense/min), plus l'alerte « Erreurs d'inférence » si besoin. Le premier démarrage de chaque processus prend ~6 s (chargement du jeu et du robot STEP).

## Vérifier que c'est comparable au navigateur
Lance une fois `s0` contre l'IA de base niveau 7, 40 matchs, durée normale, et compare au navigateur (10-0-10 sur 20 matchs, 15 % d'inactivité, 5,7 touches/min). Les intervalles de confiance doivent se recouvrir. Utilise la **même durée** pour tous les modèles que tu compares.

## Test des fonctions pures
```powershell
node --test headless\lib.test.mjs
```
