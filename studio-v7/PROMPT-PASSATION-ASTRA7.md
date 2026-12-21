# Passation à GPT-6.3 ASTRA

Tu reprends ISAQUITO SMART CHORDS. Utilise toutes les compétences pertinentes disponibles en théorie musicale, harmonie jazz, guitare, piano, traitement du signal, tests et développement web. Examine les outils et compétences réellement disponibles.

## Sources

- Dépôt https://github.com/riofedAi/isaquito-smart-chords
- Base actuelle https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v7
- Version 6 https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v6
- Version 5.1 https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v51
- Moteur actuel https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v7/public/astra/v7.mjs
- Rapport https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v7/public/rapport-v7.txt
- Passation https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v7/PASSATION-V7.md
- Protocole https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v7/PROTOCOLE.md
- Audio https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v7/public/audio
- Comparaison facultative https://chordmini.me

Clone le dépôt. La base contient déjà une expérimentation ASTRA 7. Audite-la, conserve les versions historiques et améliore-la dans une nouvelle version si nécessaire.

## Mes observations et priorités

La clé, le tempo et les BPM semblent corrects à l’oreille sur mes morceaux. Vérifie cette impression sur des références indépendantes. Les accords complexes et les basses restent à valider.

1. Au clic sur un accord de la grille, faire entendre le voicing de l’instrument sélectionné, comme dans le diagramme. Permettre de comparer le son synthétisé et le passage original à cet instant. Distinguer clairement écouter l’accord, déplacer la lecture et lire le morceau. Prévoir le tactile et le clavier.
2. Ajouter si possible un bouton MIDI léger, par exemple un export Standard MIDI File des notes et durées estimées. Documenter le tempo et les limites des voicings. Vérifier le fichier produit.
3. Vérifier sur de vrais formats mobiles et en simulation que la grille, l’accord actif et le diagramme restent faciles à consulter. Donner des mesures et des captures du parcours.
4. Explorer la détection des cadences harmoniques à partir des accords et de la tonalité. Signaler les cas ambigus et permettre de consulter les accords concernés.
5. Améliorer les inversions, extensions et accords jazz. Calibrer la confiance, distinguer basse observée et supposée, et conserver les cas indéterminés. Vérifier B–Bsus4–B et E–E/B–B à l’oreille. Optimiser les doigtés entre accords avec les numéros de doigts.
6. Valider les endpoints API par des tests de bout en bout, y compris les entrées invalides et les réponses sous charge. Documenter le contrat pour l’intégration dans une autre application.

## Évaluation et livraison

Utilise des morceaux inédits annotés indépendamment, avec voix, percussion, jazz et tempo variable. Les corpus GuitarSet et SWD cités dans le rapport ont déjà été consultés. Réserve un nouveau lot avant le réglage. Mesure les symboles complets, les basses, les changements, le beat, les temps forts, la tonalité, les abstentions et la latence. L’objectif est 95 % sur les échantillons évalués, selon des métriques définies avant les tests. Publie les scores réellement obtenus, même si l’objectif n’est pas atteint.

Attribue une note argumentée sur 10 à l’outil après les essais, avec les critères et les limites. Vérifie la compilation et les parcours complets. Donne un avis explicite sur la production. Conserve les fonctions existantes et le fonctionnement CPU. Publie les changements, les résultats et une nouvelle passation sur GitHub.
