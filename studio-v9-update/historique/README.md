# ISAQUITO SMART CHORDS

Application locale de reconnaissance harmonique pour guitare et piano. Version 0.2.0.

## Démarrage

Prérequis Python 3.10+ et Node.js 20+. Aucune dépendance npm externe.

```powershell
python project.py serve
```

Ouvrir http://localhost:8080. Le diagnostic est disponible sur /diagnostic.html.

## Vérifications

```powershell
python project.py check --require-node
node test.mjs
node test-file.mjs
```

Le moteur utilise FFT, chroma et profils harmoniques. L’import audio est analysé dans un Web Worker. Les tests synthétiques ne garantissent pas la précision sur les chansons réelles.

## Objectif

Améliorer la reconnaissance sur les mixages avec voix et percussions, synchroniser les accords au tempo et afficher les positions jouables en 3D pour l’instrument choisi. Voir PASSATION-ISAQUITO.md pour le contexte et les résultats du diagnostic.
