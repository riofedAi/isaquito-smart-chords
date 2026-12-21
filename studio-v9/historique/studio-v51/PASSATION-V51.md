# ISAQUITO Smart Chords — Studio 5.1 CPU

Version React/Vite autonome, issue du moteur studio-v5 du commit 82bdbc4. Conserver les deux dossiers historiques. Ce dossier peut être placé sous studio-v51/ dans le dépôt d’origine. Les pistes publiques viennent de son répertoire audio ; vérifier leurs droits avant tout nouvel hébergement.

## Démarrage
Node 20.19+ ou 22.12+, npm ci, npm run build puis node server.mjs. Ouvrir http://127.0.0.1:8766/ . Le dossier dist seul permet d’utiliser le studio sans l’API. Une mise en ligne sous la racine du domaine est attendue. Micro : HTTPS ou localhost. Le serveur n’expose que dist et l’API ; pour écouter hors localhost définir HOST, PORT et API_TOKEN, ajouter TLS via proxy ; les fichiers statiques sont publics. Si le jeton est défini, fournir Authorization: Bearer <jeton> aux requêtes API. Pas de GPU requis.

## API
GET /api/health, GET /api/schema, POST /api/analyze avec Content-Type: application/octet-stream et X-Sample-Rate: 48000. Corps : mono PCM float32 little-endian de 0,5 à 900 s, deux analyses simultanées maximum. Exemple :

    ffmpeg -i morceau.wav -ac 1 -ar 48000 -f f32le mono.f32
    curl -X POST http://127.0.0.1:8766/api/analyze -H 'Content-Type: application/octet-stream' -H 'X-Sample-Rate: 48000' --data-binary @mono.f32

result.profiles.v51 est la sortie contextuelle par défaut de l’interface. result.profiles.v4 : historique. result.profiles.v5 et result.segments : V5 enrichi, compatibilité. Temps en secondes. L’API ne renvoie pas les adaptations manuelles de la grille ; l’export JSON du lecteur les inclut.

## Organisation
- src/App.tsx : lecteur, acquisition micro, bibliothèque en mémoire pour la session, grille par temps (échantillonnage à 46 %), export CSV/JSON. Les deux JSON de src sont des caches d’analyse des pistes du dépôt. Régénérer avec analyzeV5 sur PCM mono 48 kHz si le moteur change.
- public/astra/v4.mjs : triads, mode context ; public/astra/v5.mjs : décodeur enrichi et assemblage. public/worker.mjs et public/live.mjs : workers locaux. src/Instrument.tsx et public/instrument.mjs : doigtés proposés, vues 2D/3D Canvas. Les positions complexes peuvent être simplifiées. La synthèse d’écoute est indicative.
- Les imports restent dans le navigateur. Plafond 120 Mo et 15 minutes, la mémoire réelle disponible peut être inférieure sur mobile. La bibliothèque importée est perdue au rechargement. La notation française utilise les noms chromatiques avec dièses, pas une orthographe tonale complète.
- public/rapport.txt décrit les résultats, les réserves et les priorités ; reports/ contient les mesures brutes. L’archive distribuable, exclue de Git, est régénérée par bash pack.sh avant npm run build. Dans le studio, menu … du lecteur pour télécharger le rapport et les sources.

## Test
Après compilation : npx tsc --noEmit ; node tests/api.mjs ; node tests/v5.mjs ; node tests/rhythm.mjs ; node tests/live.mjs ; node public/astra/test.mjs ; node public/astra/test-file.mjs.
Pour reproduire l’évaluation, récupérer les WAV et CSV pointés par AudioLabs FMP C5S3_ChordRec_Beatles (voir rapport), sans les ajouter à Git. Pour chaque WAV, convertir comme ci-dessus puis exécuter :

    node tests/fmp.mjs mono.f32 titre_Chords_simplified.csv resultat.json
    node tests/detail.mjs LetItBe.f32 LetItBe_Chords.csv

Le second script est spécialisé pour le vocabulaire de Let It Be et rejette les étiquettes inconnues. En production, ne pas régler le moteur sur le prochain lot de validation. Utiliser un jeu de développement distinct des morceaux de test.
