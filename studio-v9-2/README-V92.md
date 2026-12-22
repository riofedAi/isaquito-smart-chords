# ISAQUITO SMART CHORDS — ASTRA V9.2 expérimentale

Studio local CPU. La V9.2 est une expérience de recherche. Le passage à V10 reste refusé à ce stade. Lire RAPPORT-V92.md pour les mesures, limites et décisions.

## Démarrage

Avec Node.js installé, dans ce dossier :

    npm ci
    npm run dev

Ouvrir l’adresse affichée par Vite. Pour la version compilée :

    npm run build
    npm run preview

Le traitement est effectué sur l’appareil. Aucun GPU, service distant ou abonnement n’est requis. L’import dépend des formats audio décodables par le navigateur.

## Vérifications

    node tests-v92.mjs
    node controls-v92.mjs
    node calibrate-roots.mjs chemin-vers-manifeste.json

La calibration est réservée aux données de développement. Ne pas utiliser le jeu indépendant pour régler les paramètres.

## Benchmark reproductible

Créer un manifeste JSON suivant manifest.example.json. Les fichiers PCM sont des Float32 little-endian mono à 48 kHz sans en-tête. Les références sont des CSV à séparateur point-virgule avec en-tête et colonnes début, fin, symbole de type Harte. Les chemins d’exemple sont à remplacer. Les enregistrements tiers ne sont pas inclus.

    node bench-v92.mjs mon-manifeste.json reports/benchmark
    python compare-external.py reports/benchmark
    node profile-v92.mjs mon-manifeste.json reports/module-costs.json

Les sorties externes facultatives swaram et chordnet désignent des JSON archivés au format des exemples public/bench. Le script de comparaison produit un accord entre moteurs, sans valeur de vérité terrain. Pour rendre les rapports visibles dans le studio, copier les fichiers de benchmark vers public/review92.

## Architecture

Le worker public/v92-worker.mjs appelle public/astra/v92.mjs. Une seule extraction spectrale alimente les triades structurelles V9.1, la politique de racines et la fusion locale des indices d’extensions et de basse. Les modes Simplifié et Expert partagent les mêmes observations. Le mode Expert peut se tromper sur les extensions et renversements. Les indices ne sont pas des probabilités calibrées.

Les modules historiques restent disponibles. Le rapport précise ce qui a réellement été comparé et les conditions de réutilisation des données.

Pour vérifier la correction de l’attaque initiale, exécuter `node tests-v91-baseline.mjs`. Le moteur original V9.1 est conservé dans public/astra/v91-engine/.
