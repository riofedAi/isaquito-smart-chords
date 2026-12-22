# Rapport ASTRA V9.2

## Décision

V10 est prématurée. La V9.2 est une version expérimentale locale. Elle conserve V5.1 et apporte des gains modestes de fondamentales sur plusieurs extraits. Les extensions, les transitions et la validation sur des compositions indépendantes restent insuffisantes. Aucun résultat ne démontre 90 % ou 95 % sur l’ensemble des chansons réelles.

## Corpus et protocole

Neuf enregistrements ont été traités. Trois titres des Beatles de FMP ont servi au développement. Deux interprétations de Schubert D911-06 ont servi à la validation exploratoire. Deux interprétations de D911-07 ont été réservées au test, sans réglage sur celles-ci. Les deux chansons personnelles ne possèdent pas de grille horodatée validée. Elles permettent une comparaison entre sorties uniquement.

Les deux interprétations d’une même œuvre ne sont pas deux compositions indépendantes. Les fichiers FMP sont issus de https://www.audiolabs-erlangen.de/resources/MIR/FMP/C5/C5S3_ChordRec_Beatles.html . Les annotations et interprétations Schubert proviennent de Schubert Winterreise Dataset, https://zenodo.org/records/10839767 . Les droits et conditions des corpus restent ceux des auteurs. Les fichiers audio tiers ne sont pas redistribués ici.

Dix contrôles synthétiques A à J couvrent piano, guitare, voix simulée, percussion, ensemble, arpèges, suspensions, bruit et changements rapides. Voir reports/controls-synthetic.json. Ces signaux ne remplacent pas des prises réelles indépendantes. Les catégories réelles piano seul, guitare seule, guitare et voix, voix basse batterie, et bruit/réverbération restent à constituer avec des annotations validées.

## Comparateurs et limites

La comparaison locale comprend V5.1, V8, V9, la V9.1 originale de l’archive de stabilisation et V9.2. La V9.1 complète est exécutée pour les mesures du benchmark. Les anciens résultats V9 sont conservés comme comparateur historique.

Les sorties Swaram archivées et ChordNet local sont disponibles pour les deux titres personnels. Le site ChordMini était indisponible pendant la collecte. ChordNet local est un comparateur distinct. Les résultats du site ChordMini ne sont donc pas évalués. Les sorties externes n’ont pas de mesures CPU comparables sur cette machine. La comparaison réelle complète des quatre moteurs demandés reste ouverte.

Les matrices CSV sont alignées sur l’union des frontières temporelles, avec début et fin en secondes. Les fichiers divergences retiennent les différences de symbole, y compris les qualités et basses. Une différence entre moteurs ne constitue pas une preuve d’erreur. Les fichiers personnels ne permettent pas de déterminer lequel a raison.

## Résultats réels

Fondamentales et symboles exacts, pourcentage de durée annotée. Les résultats Expert sont présentés séparément pour V9.1 et V9.2.

| Extrait | V9.1 fondamentale | V9.2 fondamentale | V9.1 symbole | V9.2 symbole | Expert V9.1 symbole | Expert V9.2 symbole |
|---|---:|---:|---:|---:|---:|---:|
| HereComesTheSun | 79,57 | 80,54 | 79,71 | 80,62 | 77,06 | 80,62 |
| ObLaDiObLaDa | 84,29 | 84,29 | 84,35 | 84,35 | 70,37 | 83,89 |
| PennyLane | 77,07 | 77,07 | 69,63 | 69,63 | 62,11 | 69,16 |
| Schubert_D911-06_HU33 | 65,97 | 66,23 | 32,26 | 32,26 | 34,36 | 35,60 |
| Schubert_D911-06_SC06 | 64,24 | 68,59 | 39,30 | 41,66 | 45,23 | 45,89 |
| Schubert_D911-07_HU33 | 58,60 | 60,70 | 36,71 | 37,39 | 35,42 | 37,24 |
| Schubert_D911-07_SC06 | 54,81 | 55,83 | 34,26 | 35,02 | 28,61 | 33,94 |

Les annotations Beatles sont simplifiées. Sur Schubert 07, la fondamentale reste très loin de 90 %. Le mode Expert régresse sur certains symboles. Les scores de frontières à ±200 ms peuvent rester inférieurs aux objectifs. Consulter reports/benchmark/summary.json pour la précision, le rappel, F1, la basse, la couverture, les changements manqués ou supplémentaires et le délai signé. Les CSV détaillent les événements.

Les métriques sont pondérées par durée. La fondamentale exclut les annotations sans accord. Le symbole exact exige une basse correcte si elle est explicitement annotée. Le F1 temporel des frontières utilise une tolérance de 200 ms et mesure les changements indépendamment de leur identité. Les qualités inconnues restent des erreurs en comparaison stricte. Les trous non annotés sont exclus.

## CPU et mémoire

Machine Windows x64, AMD Ryzen 7 5700U, Node v26.5.0. Chaque moteur local est exécuté dans un processus séparé sur le même PCM. Le rapport JSON donne temps CPU, temps réel et maximum RSS. Une seule exécution par moteur et extrait. La lecture du PCM précède le chronométrage. V5.1 mesure extraction et triades, tandis que les autres analyses incluent aussi des opérations de studio. La comparaison de coût n’est donc pas parfaitement équivalente. Le pic RSS comprend le processus et ses entrées.

Le coût par module est dans reports/module-costs.json. Les mesures sont séquentielles dans un processus, donc la mémoire est cumulative. Les données de cache préanalysées du studio évitent le calcul pour les deux titres personnels. Le benchmark, lui, recalcule chaque moteur.

## Fusion et non-régression

La V5.1 structurelle reste disponible comme référence historique. V9.2 réutilise l’extraction et les triades structurelles de V9.1, puis applique une politique de réévaluation des racines. Les paramètres de la politique avaient été sélectionnés sur les trois titres FMP de développement avec l’ancienne base, avec une limite de perte par titre. Ils n’ont pas été réajustés après intégration de V9.1. Le détail figure dans reports/root-calibration.json. La politique n’a pas été réglée sur D911-07.

La fusion examine des fenêtres locales et les notes constitutives, la basse et la répétition temporelle. Elle propose une extension ou une basse seulement si les indices dépassent les seuils conservateurs. Ces seuils sont heuristiques et les valeurs de soutien ne sont pas des probabilités calibrées. La segmentation Expert reste liée aux événements structurels, ce qui peut manquer des variations brèves. La fusion n’exécute pas quatre moteurs à chaque analyse. Elle ne dispose pas encore de poids appris par catégorie ni de confiance confirmée/probable/incorrecte validée.

V5.1 reste sélectionnable dans les résultats historiques et les tests synthétiques vérifient la continuité et les cas de basse, suspension, septième et silence. Les résultats V9.2 sont comparés à V9.1 et aux moteurs historiques sur les mêmes annotations dans le rapport. Aucune garantie globale de non-régression n’est établie.

## Étapes recommandées

1. Obtenir les sorties authentiques ChordMini et le prototype exact, sur les mêmes fichiers, avec des conditions de licence compatibles.
2. Constituer des corpus réels disjoints par composition pour A à J, annotés et revus musicalement.
3. Évaluer séparément les basses, qualités et événements courts, puis calibrer les états de confiance sur validation.
4. Tester les stratégies de segmentation et l’abstention sur un nouveau jeu indépendant. Répéter les mesures CPU et mémoire à chaud et à froid sur ordinateur et téléphone.
5. N’ouvrir V10 qu’après gains reproductibles sur voix et instruments, réduction des faux positifs et absence de régression importante de V5.1.

## Correction du démarrage et provenance V9.1

L’archive de stabilisation contient le moteur original public/astra/v91.mjs. Sa correction pondère les groupes d’attaque incomplets après silence par le nombre de fenêtres voisées. Elle ne force aucun nom d’accord. Sur « Il nous appartient tous », le profil structurel V9.1 donne B de 0 à 2,901 s puis E. V9.2 conserve B dès le début, sans segment N ajouté.

Le décodeur structurel V9.1 est réutilisé avec ses paramètres originaux. Un contrôle léger de présence de plusieurs classes de hauteur reproduit le garde global d’abstention sur les sons isolés. Ce contrôle est une approximation du garde original. Le benchmark V9.1 exécute le moteur complet de l’archive. Le test tests-v91-baseline.mjs compare les trajectoires structurelles au moteur complet sur silence, note seule et fichiers fournis en arguments.

Exécuter node tests-v91-baseline.mjs, ou ajouter des chemins PCM mono 48 kHz float32. La règle heuristique de suppression d’attaque ajoutée précédemment a été retirée. Le studio permet de comparer directement les symboles V9.2 à V9.1. La vérification du chemin structurel rapide sur tout le corpus est consignée dans reports/v91-fast-path-check.json.
