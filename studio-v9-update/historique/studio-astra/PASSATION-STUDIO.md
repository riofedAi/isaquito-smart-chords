# Passation ISAQUITO — Studio

Lire ce dossier et les fichiers du dépôt racine, notamment PASSATION-ISAQUITO.md et rapport diagnostique.md. Le commit f65e8ad contient les premières comparaisons V3. Le morceau de référence se trouve dans ../audio/refais-ma-vie.m4a.

## Objectif

Créer un outil haut de gamme pour guitaristes et pianistes de tous niveaux. Reconnaître les accords d’un mix réel avec chant et percussions, aligner les changements sur les temps et mesures, proposer les positions 3D de l’instrument choisi. Fonctionner sur CPU, sur ordinateur et téléphone, sans GPU obligatoire. Un modèle local peut être évalué si son coût, sa licence et sa qualité le justifient.

## État

Le dossier conserve les sources du projet de développement reçu, avec son interface Next.js et ses moteurs V3-B. La distribution autonome portable/ et studio.py ont été ajoutés. Elle propose import local, grille à tempo constant éditable, comparaison des profils historiques, lecture, boucle, export et microphone historique. La grille utilise une estimation expérimentale. La reconnaissance en direct reste celle du moteur historique.

## Évaluation réelle

Le fichier audio complet dure environ 185 s. Le décodage FFmpeg en mono 48 kHz donne 4 336 fenêtres. Sur cet extrait complet, le profil Original couvre 45,90 % de la durée, Short 72,22 %, Studio V3-B 75,59 % et la nouvelle grille 20,24 %. La grille estime environ 168 BPM. Ces nombres sont des sorties de l’algorithme. Le BPM, les temps, les mesures et les accords ne sont pas validés par une annotation indépendante. Le rapport détaillé figure dans reports/refais-full-report.json.

L’import du fichier réel et l’affichage de la grille ont été vérifiés dans un navigateur de bureau. Les tests synthétiques historiques donnent 627/627 et 20/20. Le test de rythme synthétique passe à 120 BPM. Le rendu mobile est prévu par CSS. Aucun téléphone physique n’a été testé.

## Travail demandé

Lire le code et comparer les résultats au morceau réel. Les captures ChordMini et du troisième modèle seront fournies par l’utilisateur. ChordMini est une référence de comparaison utile, dont les accords et temps doivent être vérifiés sur l’audio. Son site est https://www.chordmini.me/analyze et le dépôt cité est https://github.com/riofedAi/ChordMiniApp.

Améliorer en priorité la précision sur des mixages réels. Examiner les spectres, les basses, les notes manquantes, les ambiguïtés, les transitions et les hypothèses de tempo à moitié ou double vitesse. Ajouter un jeu annoté indépendant avec accords, beats et débuts de mesure. Mesurer l’exactitude pondérée par la durée, les frontières, la couverture et les erreurs de tempo. Évaluer les méthodes DSP et les modèles CPU selon ces mêmes mesures. Développer ensuite les positions 3D et le mode pédagogique.

Horizons est une démo synthétique dont la grille est connue. Sa réussite ne garantit pas les performances sur Refais ma vie. Aucun accord de référence complet et vérifié n’est fourni pour ce titre.
