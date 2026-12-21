# Revue avant production ASTRA 6

## Décision

Prototype expérimental. Mise en production publique déconseillée à ce stade. Une bêta locale avec vérification à l’oreille est envisageable.

Le rapport fourni indique 79,05 % de durée correctement étiquetée après réduction majeure/mineure sur quatre titres, contre 79,52 % pour 5.1. La correspondance stricte sur ces mêmes labels passe de 79,52 % à 74,00 %. Le F1 des changements passe de 67,64 % à 65,21 %. Ces titres ont déjà servi au développement. Les résultats ne valident pas 95 % sur de nouveaux morceaux.

Sur Let It Be détaillé, le rapport donne 69,38 % pour le symbole complet avec basse en V6 et 2,30 % sur les passages à basse spécifiée. Les tests sinusoïdaux ne représentent pas un mix avec voix et percussion. Les pistes personnelles ne disposent pas de grilles validées.

## Observations de code et tests locaux

- Les tests unitaires V6 et rythme passent. Le test micro simulé s’exécute. Le banc d’inversions affiche des résultats sans imposer de seuil de réussite. Sur les exemples générés, m7 et m7b5 atteignent chacun 12/48 symboles exacts.
- Le test d’interférences synthétiques rapporte 61,78 % pour la basse seule dans le mélange. Il ne valide pas les voix ni une batterie réelle.
- La grille échantillonne chaque temps à 46 %. Elle peut masquer un accord bref et différer de l’accord instantané du lecteur. Le tempo est global.
- Le code affiche des noms développés sous les symboles dans la grille. L’interface démarre sur V6 alors que le rapport recommande 5.1 pour les triades.
- Le moteur de doigtés cherche une position isolée avec des coûts de portée. Il ne tient pas compte du doigté précédent. Les chiffres des doigts et les transitions doivent être développés et vérifiés.
- La notation E/B signifie Mi majeur avec Si à la basse. Si la basse est hors des notes de l’accord, il s’agit d’un accord sur basse, sans nécessairement constituer un renversement.
- Les tests de notation nécessitent Vite. Sans les dépendances ni compilation, ils n’ont pas été exécutés ici. La compilation et le parcours navigateur complet restent à vérifier dans cet environnement.

## Plan proposé

1. Afficher par défaut uniquement le symbole, par exemple B ou E/B. Placer les notes et explications dans le diagramme ou un panneau facultatif.
2. Séparer accord harmonique, basse et notes de passage. Afficher E/B si la basse est suffisamment étayée. Conserver les changements de B vers Bsus4 réellement soutenus. Regrouper visuellement les fluctuations brèves autour d’une même base avec possibilité d’ouvrir les événements détaillés.
3. En cas d’incertitude, conserver la triade étayée si les notes la justifient. Sinon afficher un état indéterminé discret et permettre la correction manuelle. Ne pas inventer une fondamentale.
4. Générer plusieurs positions jouables, attribuer les doigts et choisir une suite selon les déplacements, les barrés et les contraintes de la basse. Proposer une alternative à l’utilisateur.
5. Valider sur des morceaux inédits avec accords complets et temps annotés. Mesurer séparément symboles, basses, transitions, temps forts, abstentions et latence micro. Fixer un objectif de 95 % par métrique avant les essais et publier les échecs.
6. Vérifier compilation, API, import, lecture, export, microphone réel et téléphone sous HTTPS avant décision de lancement.
