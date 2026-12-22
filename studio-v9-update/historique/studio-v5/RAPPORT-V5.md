# Évaluation V5

## Comparaison sur des morceaux réels

Les références simplifiées proviennent de [FMP AudioLabs](https://www.audiolabs-erlangen.de/resources/MIR/FMP/C5/C5S3_ChordRec_Beatles.html). Les scores représentent la fraction de durée annotée correctement étiquetée. Les basses d’inversion sont ignorées. La colonne maj/min réduit les extensions aux triades correspondantes lorsque possible.

| Extrait | ASTRA 4 exact | ASTRA 5 exact | ASTRA 5 maj/min |
| --- | ---: | ---: | ---: |
| Here Comes the Sun | 73,9 % | 69,8 % | 72,6 % |
| Penny Lane | 68,1 % | 63,5 % | 68,7 % |
| Ob-La-Di, Ob-La-Da | 79,4 % | 77,7 % | 79,7 % |

Les deux premiers morceaux ont servi à régler V5. Le troisième a été conservé pour une vérification hors réglage. Les annotations sont simplifiées et ne permettent pas de valider les accords jazz, les extensions ni les renversements. Les résultats motivent le choix de V4 par défaut.

Le test synthétique V5 atteint 87,1 % de durée exacte sur une suite de dix accords générés. Ce test couvre un timbre simple et ne représente pas un groupe avec voix et percussion.

Sur les deux fichiers utilisateur, l’analyse termine. Pour « Il nous appartient tous », le tempo estimé est proche de 87 BPM et la tonalité de si majeur. Il manque une grille de référence horodatée validée pour mesurer la précision des accords sur ces enregistrements. La proportion de durée étiquetée ne constitue pas un score de précision.

## Vérifications et limites

Les tests automatisés couvrent le moteur, le rythme et l’API. L’import de « Il nous appartient tous » et le changement de profil ont été vérifiés dans le navigateur. La présentation à 390 × 844 a été inspectée et le débordement du titre long corrigé.

Les accords enrichis et les basses restent sensibles aux voix, aux harmoniques et aux percussions. Les mesures supposent un tempo constant et une métrique choisie. Le premier temps et les changements rapides peuvent nécessiter une correction. Les positions instrumentales sont des suggestions. La stabilité sur un microphone physique et les performances sur téléphone restent à mesurer. Aucun résultat ne démontre 99 % de précision.

Pour aller plus loin, constituer un jeu indépendant de morceaux annotés avec accords complets, inversions, temps et mesures. Séparer réglage et évaluation, puis mesurer les résultats par qualité d’accord et par type de transition. Les annotations jazz de [JAAH](https://zenodo.org/records/1290737) peuvent aider, sous réserve de disposer des enregistrements correspondants et des droits nécessaires.
