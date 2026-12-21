# Revue locale et évolution de l’interface

## Décision

Production publique déconseillée. Le moteur reste ASTRA 7. Les changements de cette révision concernent l’écoute et l’export MIDI. La compilation Vite et le parcours visuel mobile n’ont pas été vérifiés dans cet environnement sans dépendances installées.

## Tests exécutés

Les scripts v7, delay, rhythm, api-core et midi ont terminé avec succès. Le test MIDI décode l’en-tête et les événements de notes. Le test API vérifie santé, schéma, rejet et analyse PCM. Le délai micro simulé est proche de 606 ms, sans mesure matérielle.

Comparaison locale sur les trois enregistrements FMP déjà utilisés précédemment. Pourcentage de durée annotée sur des accords majeurs/mineurs simplifiés, après réduction des extensions, basse ignorée.

| Titre | 5.1 | 7 |
| --- | ---: | ---: |
| Here Comes the Sun | 79,71 % | 79,47 % |
| Ob-La-Di, Ob-La-Da | 84,35 % | 84,47 % |
| Penny Lane | 69,63 % | 69,32 % |

Références [AudioLabs FMP](https://www.audiolabs-erlangen.de/resources/MIR/FMP/C5/C5S3_ChordRec_Beatles.html). Ces titres sont connus du développement. Ils ne constituent pas une évaluation aveugle. Les résultats par fichier se trouvent dans reports/review-fmp7-*.json. Aucun audio externe supplémentaire n’est redistribué.

Le rapport fourni pour V7 indique 35,29 % de symboles complets sur trois compositions de Schubert et 25,77 % sur 17 accompagnements GuitarSet. Ces chiffres proviennent du rapport fourni. Ils n’ont pas été reproduits dans cette revue. Les références et limites sont détaillées dans public/rapport-v7.txt.

## Modifications

- Bouton MIDI visible dans les commandes du lecteur. Export Standard MIDI File format 0, piano, tempo constant et accords de la grille corrigée. Les événements indéterminés sont omis. Les basses explicitement écrites sont ajoutées.
- Un clic sur la grille déplace la lecture, met la chanson en pause et joue le voicing synthétisé de l’instrument sélectionné. Relancer la lecture pour comparer au passage original.
- Les diagrammes et l’écoute partagent le même calcul de voicing. Le parcours dans le navigateur reste à vérifier après compilation.

## Limites et suite

Les erreurs sur les extensions et basses persistent. Les annotations simplifiées ne valident pas les accords jazz complets. La couverture n’est pas une précision. Une grille globale suit mal le rubato. Le test mobile simulé décrit dans le rapport V7 précède ces changements. Vérifier la lisibilité et l’accès au diagramme sur téléphone réel.

Geler les profils, réserver un corpus inédit par artiste et mesurer séparément précision complète, basse, transitions, pulsations et latence. Conserver les échecs. Une cible de 95 % doit être associée à une métrique et à un corpus définis avant les essais.
