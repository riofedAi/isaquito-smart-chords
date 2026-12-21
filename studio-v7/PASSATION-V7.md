# ISAQUITO SMART CHORDS — studio-v7
Base riofedAi/isaquito-smart-chords 66b1c14f96a337b66ea3f8085d6a2c2b3974e563. Version isolée : ne pas remplacer les versions historiques. Lire public/rapport-v7.txt et PROTOCOLE.md. Bêta locale uniquement. Pas de publication distante confirmée.

## Utilisation
Node 20.19+ ou 22.12+, npm ci, bash pack.sh, npm run build, node server.mjs. Ouvrir http://127.0.0.1:8766/. Le client peut aussi être servi seul à la racine. Micro : localhost ou HTTPS. Les morceaux du dépôt ont été convertis en MP3 pour la lecture ; analyses effectuées sur les M4A décodés en PCM mono 48 kHz. Vérifier les droits avant toute redistribution. Import WAV ou format décodable par le navigateur, ≤120 Mo et 0,5–900 s. Imports et corrections en mémoire ; sauvegarder via l’export JSON, pas de réimport de projet. Changer la métrique ou le tempo modifie le placement des corrections indexées par temps. La première piste s’ouvre sur la mesure 6 à 15,6 s. Les positions sont des suggestions heuristiques locales, sans optimisation globale. La vue 3D historique n’est pas intégrée à cette interface.

## API
GET /api/health et /api/schema. POST /api/analyze : application/octet-stream, X-Sample-Rate: 48000, float32 little-endian mono 48 kHz. Deux travaux simultanés. API_TOKEN obligatoire hors localhost, Bearer sous TLS derrière un proxy ; les ressources statiques dont le ZIP restent publiques. Lire result.profiles.v7 et raw7 ; result.segments reste V5. rhythm.meter : 3, 4 ou null, beats en secondes. La grille utilise 4 et 100 BPM à défaut d’estimation, ajustables. La jauge de confiance rythmique n’est pas une probabilité.

## Contrôles
Après build : npx tsc --noEmit ; node tests/api.mjs ; node public/astra/test.mjs ; node public/astra/test-file.mjs ; puis exécuter avec Node chaque fichier tests/{v5,v6,v7,notation,rhythm,live,delay,playing,inversions7}.mjs. Pour tests/browser.mjs installer playwright et @sparticuz/chromium (testé Linux Chromium 147, Playwright 1.66.1) dans l’environnement de test ou indiquer TOOL_ROOT=/chemin/vers/package.json. Fournir les bibliothèques partagées NSS / NSPR du système. Micro synthétique uniquement.

Reproduction externe : convertir chaque entrée avec ffmpeg -i source.wav -ac 1 -ar 48000 -f f32le nom.f32. Aucune donnée de référence dans le navigateur. Pour renouveler un cache : node tests/cache.mjs nom.f32 public/data/nom.json.
- https://zenodo.org/records/3371780 : annotation.zip et audio_mono-mic.zip. Sélection exacte dans guitarset-results.json. Mettre ensemble les .f32 (retirer _mic du nom WAV) et .jams de même base. node tests/guitarset.mjs dossier.
- https://zenodo.org/records/10839767 : archive SWD v2.1. Pour les six noms de swd-results.json placer les .f32, puis les fichiers des dossiers ann_audio_chord et ann_audio_measure sous les noms <base>_chord.csv et <base>_measure.csv, et ann_audio_globalkey.csv sous key.csv. node tests/swd.mjs dossier. Ne pas republier les enregistrements de test.

## Suite
Geler ces profils. Prévoir des références indépendantes avec batterie, voix, tempo variable, plusieurs styles et double annotation des basses. Travailler sur le suivi local des pulsations, la phase de mesure et la séparation mélodie/basse avant d’étendre le vocabulaire. Évaluer distinctement événements bruts, grille et latence sur matériel réel. Ne pas réutiliser les corpus ci-dessus comme test aveugle, ni présenter la couverture comme une exactitude.
