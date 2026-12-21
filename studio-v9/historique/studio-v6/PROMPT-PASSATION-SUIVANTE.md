# Prompt à transmettre à l’agent

Tu reprends ISAQUITO SMART CHORDS. Utilise tes compétences disponibles en musique, traitement du signal, guitare, piano et développement web. Si un outil spécialisé est disponible, examine sa documentation et utilise-le lorsqu’il aide à vérifier les résultats.

Dépôt https://github.com/riofedAi/isaquito-smart-chords

Base actuelle https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v6

Versions précédentes https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v51 et https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v5

Passation et diagnostic https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v6/PASSATION-V6.md

Rapport https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v6/public/rapport-v6.txt

Revue https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v6/REVUE-PRODUCTION.md

Moteur https://github.com/riofedAi/isaquito-smart-chords/blob/main/studio-v6/public/astra/v6.mjs

Audio https://github.com/riofedAi/isaquito-smart-chords/tree/main/studio-v6/public/audio

Référence https://chordmini.me

Clone le dépôt et travaille dans une nouvelle version en conservant les précédentes. Lis les rapports et vérifie les résultats. La V6 est expérimentale.

Mes observations et demandes

- Dans la grille, afficher simplement B, sans nom développé. Mettre les notes dans le diagramme.
- Afficher E/B si Mi majeur avec basse Si est étayé. Sur « Il nous appartient tous », mesure 6, j’observe E, E/B, B. Vérifie le signal et la durée de chaque événement avant de choisir une représentation. Garde les vrais changements et propose un détail consultable.
- Pour B, Bsus4, B, privilégie une lecture stable de la base lorsque la suspension est brève. Si elle est musicalement soutenue, conserve Bsus4. Compare les erreurs de lissage.
- En cas d’incertitude, proposer une triade seulement si les notes la soutiennent. Sinon afficher un état discret indéterminé et permettre une correction.
- Détecter tonalité, pulsations et mesures. Évaluer les changements de tempo et le suivi visuel.
- Calculer plusieurs doigtés et choisir des positions faciles à enchaîner depuis l’accord précédent. Ajouter les numéros des doigts, les barrés et des alternatives.
- Conserver import, micro, API, export, affichage mobile et fonctionnement CPU. Les technologies restent libres, y compris un modèle préentraîné si son coût et son intérêt sont documentés.

Évalue de bout en bout sur des chansons annotées indépendantes, avec voix, percussions, jazz et inversions. Sépare les morceaux de réglage des morceaux de test. Vise 95 % sur les métriques définies à l’avance et rapporte les résultats réels, la couverture et les limites. Compare ChordMini sur les mêmes fichiers si possible.

Compile, teste l’interface et l’API, mesure la latence micro et vérifie sur téléphone. Publie le code, les tests et une nouvelle passation sur GitHub. Donne un avis explicite avant toute mise en production publique.
