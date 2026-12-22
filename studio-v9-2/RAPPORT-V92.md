# Rapport ASTRA V9.2

## Décision

V10 est prématurée. La V9.2 est une version expérimentale locale. Elle conserve V5.1 et apporte des gains modestes de fondamentales sur plusieurs extraits. Les extensions, les transitions et la validation sur des compositions indépendantes restent insuffisantes. Aucun résultat ne démontre 90 % ou 95 % sur l’ensemble des chansons réelles.

## Corpus et protocole

Neuf enregistrements ont été traités. Trois titres des Beatles de FMP ont servi au développement. Deux interprétations de Schubert D911-06 ont servi à la validation exploratoire. Deux interprétations de D911-07 ont été réservées au test, sans réglage sur celles-ci. Les deux chansons personnelles ne possèdent pas de grille horodatée validée. Elles permettent une comparaison entre sorties uniquement.

Les deux interprétations d’une même œuvre ne sont pas deux compositions indépendantes. Les fichiers FMP sont issus de https://www.audiolabs-erlangen.de/resources/MIR/FMP/C5/C5S3_ChordRec_Beatles.html . Les annotations et interprétations Schubert proviennent de Schubert Winterreise Dataset, https://zenodo.org/records/10839767 . Les droits et conditions des corpus restent ceux des auteurs. Les fichiers audio tiers ne sont pas redistribués ici.

Dix contrôles synthétiques A à J couvrent piano, guitare, voix simulée, percussion, ensemble, arpèges, suspensions, bruit et changements rapides. Voir reports/controls-synthetic.json. Ces signaux ne remplacent pas des prises réelles indépendantes. Les catégories réelles piano seul, guitare seule, guitare et voix, voix basse batterie, et bruit/réverbération restent à constituer avec des annotations validées.

## Comparateurs et limites

La comparaison locale comprend V5.1 structurelle, V8, le moteur V9 historique et V9.2. Le code V9.1 annoncé comme corrigeant le faux F initial n’a pas été identifié dans l’archive fournie. Son moteur V9 et son cache contiennent encore F de 0 à 0,171 s sur « Il nous appartient tous ». Le prototype ASTRA distinct demandé n’a pas été retrouvé comme artefact autonome identifiable. Le moteur V8 sert de comparateur historique et ne doit pas être interprété comme ce prototype.

Les sorties Swaram archivées et ChordNet local sont disponibles pour les deux titres personnels. Le site ChordMini était indisponible pendant la collecte. ChordNet local est un comparateur distinct. Les résultats du site ChordMini ne sont donc pas évalués. Les sorties externes n’ont pas de mesures CPU comparables sur cette machine. La comparaison réelle complète des quatre moteurs demandés reste ouverte.

Les matrices CSV sont alignées sur l’union des frontières temporelles, avec début et fin en secondes. Les fichiers divergences retiennent les différences de symbole, y compris les qualités et basses. Une différence entre moteurs ne constitue pas une preuve d’erreur. Les fichiers personnels ne permettent pas de déterminer lequel a raison.

## Résultats réels

Fondamentales et symboles exacts, pourcentage de durée annotée. Pour V5.1 et V9.2, le symbole exact dépend du mode. Le résultat Expert est présenté séparément.

| Extrait | V5.1 fondamentale | V9.2 fondamentale | V5.1 symbole | Expert symbole |
|---|---:|---:|---:|---:|
| Here Comes the Sun | 79,57 | 80,54 | 79,71 | 80,62 |
| Ob-La-Di, Ob-La-Da | 84,29 | 84,29 | 84,35 | 83,89 |
| Penny Lane | 77,07 | 77,07 | 69,63 | 69,16 |
| Schubert 06 HU33 | 66,10 | 66,37 | 32,32 | 35,89 |
| Schubert 06 SC06 | 64,24 | 68,59 | 39,30 | 45,89 |
| Schubert 07 HU33, test | 58,60 | 60,70 | 36,71 | 37,24 |
| Schubert 07 SC06, test | 54,81 | 55,83 | 34,26 | 33,94 |

Les annotations Beatles sont simplifiées. Sur Schubert 07, la fondamentale reste très loin de 90 %. Le mode Expert régresse sur certains symboles. Les scores de frontières à ±200 ms sont parfois inchangés ou inférieurs à V5.1. Consulter reports/benchmark/summary.json pour la précision, le rappel, F1, la basse, la couverture, les changements manqués ou supplémentaires et le délai signé. Les CSV détaillent les événements.

Les métriques sont pondérées par durée. La fondamentale exclut les annotations sans accord. Le symbole exact exige une basse correcte si elle est explicitement annotée. Le F1 temporel des frontières utilise une tolérance de 200 ms et mesure les changements indépendamment de leur identité. Les qualités inconnues restent des erreurs en comparaison stricte. Les trous non annotés sont exclus.

## CPU et mémoire

Machine Windows x64, AMD Ryzen 7 5700U, Node v26.5.0. Chaque moteur local est exécuté dans un processus séparé sur le même PCM. Le rapport JSON donne temps CPU, temps réel et maximum RSS. Une seule exécution par moteur et extrait. La lecture du PCM précède le chronométrage. V5.1 mesure extraction et triades, tandis que les autres analyses incluent aussi des opérations de studio. La comparaison de coût n’est donc pas parfaitement équivalente. Le pic RSS comprend le processus et ses entrées.

Le coût par module est dans reports/module-costs.json. Les mesures sont séquentielles dans un processus, donc la mémoire est cumulative. Les données de cache préanalysées du studio évitent le calcul pour les deux titres personnels. Le benchmark, lui, recalcule chaque moteur.

## Fusion et non-régression

La V5.1 structurelle reste disponible. V9.2 réutilise son extraction et ses triades, puis applique une politique de réévaluation des racines. Les paramètres ont été sélectionnés sur les trois titres FMP de développement, avec une limite de perte par titre. Le détail figure dans reports/root-calibration.json. La politique n’a pas été réglée sur D911-07.

La fusion examine des fenêtres locales et les notes constitutives, la basse et la répétition temporelle. Elle propose une extension ou une basse seulement si les indices dépassent les seuils conservateurs. Ces seuils sont heuristiques et les valeurs de soutien ne sont pas des probabilités calibrées. La segmentation Expert reste liée aux événements structurels, ce qui peut manquer des variations brèves. La fusion n’exécute pas quatre moteurs à chaque analyse. Elle ne dispose pas encore de poids appris par catégorie ni de confiance confirmée/probable/incorrecte validée.

V5.1 reste sélectionnable dans les résultats historiques et les tests synthétiques vérifient la continuité et les cas de basse, suspension, septième et silence. Les résultats V9.2 sont comparés à V5.1 sur les mêmes annotations dans le rapport. Aucune garantie globale de non-régression n’est établie.

## Étapes recommandées

1. Obtenir les sorties authentiques ChordMini et le prototype exact, sur les mêmes fichiers, avec des conditions de licence compatibles.
2. Constituer des corpus réels disjoints par composition pour A à J, annotés et revus musicalement.
3. Évaluer séparément les basses, qualités et événements courts, puis calibrer les états de confiance sur validation.
4. Tester les stratégies de segmentation et l’abstention sur un nouveau jeu indépendant. Répéter les mesures CPU et mémoire à chaud et à froid sur ordinateur et téléphone.
5. N’ouvrir V10 qu’après gains reproductibles sur voix et instruments, réduction des faux positifs et absence de régression importante de V5.1.

## Correction du démarrage

Sur l’audio personnel « Il nous appartient tous », V9 affichait F de 0 à 0,171 s puis B. V9.2 rejette désormais cette attaque courte lorsque les observations suivantes soutiennent durablement une autre triade et que la première manque de soutien. Le résultat est N de 0 à 0,171 s puis B. N désigne une attaque indéterminée. La règle n’impose aucun nom d’accord et conserve les ouvertures courtes suffisamment soutenues.

Le studio affiche aussi la durée des différences de symboles avec V9. Sur ce titre, les sorties simplifiées diffèrent pendant environ 1,54 s sur 88,93 s, dont le démarrage. La correction ponctuelle ne démontre pas une amélioration globale. Il faut encore une grille de référence validée pour juger les autres divergences, notamment F# contre D#m vers 65 s.

Exécuter node tests-start-repair.mjs pour les tests synthétiques. Ajouter le chemin d’un PCM mono 48 kHz float32 pour reproduire le contrôle sur ce titre. Le benchmark a été recalculé après cette correction. V9.1 devra être comparée directement si sa source exacte devient disponible.
