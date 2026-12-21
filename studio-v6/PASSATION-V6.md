# ISAQUITO Smart Chords — Studio ASTRA 6 CPU

À placer dans `studio-v6/` à côté de `studio-v5/` et `studio-v51/`. Version de départ f7f307d. Les sources historiques restent dans leurs répertoires. Les pistes viennent du dépôt d’origine ; vérifier les droits avant tout nouvel hébergement. Le rapport et les résultats bruts se trouvent dans public/rapport-v6.txt et reports/.

Node 20.19+ ou 22.12+, npm ci, bash pack.sh (nécessite zip), npm run build, node server.mjs. Ouvrir http://127.0.0.1:8766/. Le dossier dist peut être servi à la racine sans API. Microphone : HTTPS ou localhost. Pour l’API hors localhost : HOST, PORT, API_TOKEN, proxy TLS ; Authorization: Bearer <jeton>. Les fichiers statiques, sources incluses si pack.sh exécuté, sont publics. Les imports navigateur sont locaux et ne persistent pas au rechargement.

## API
GET /api/health, GET /api/schema, POST /api/analyze. Deux analyses simultanées maximum. Mono PCM float32 little-endian 48 kHz, 0,5 à 900 s.

    ffmpeg -i morceau.wav -ac 1 -ar 48000 -f f32le mono.f32
    curl -X POST http://127.0.0.1:8766/api/analyze -H 'Content-Type: application/octet-stream' -H 'X-Sample-Rate: 48000' --data-binary @mono.f32

Lire result.profiles.v6 : id (N si indéterminé), start/end/duration en secondes, bass (classe de hauteur estimée ou null), detected (indices spectraux, pas une transcription), alternatives. result.segments reste le profil V5 par compatibilité. Les anciens profils sont v51, v5 et v4. Les corrections de grille ne modifient pas le signal ni les segments. L’export JSON du lecteur inclut le tempo, la métrique et le décalage choisis.

## Reproduction
Après construction : npx tsc --noEmit ; node tests/api.mjs ; node public/astra/test.mjs ; node public/astra/test-file.mjs ; node tests/v5.mjs ; node tests/rhythm.mjs ; node tests/live.mjs ; node tests/v6.mjs ; node tests/notation.mjs ; node tests/inversions.mjs ; node tests/interference.mjs.

Télécharger séparément les WAV et CSV cités par AudioLabs dans le rapport. Convertir avec FFmpeg comme ci-dessus. Pour chaque morceau :

    node tests/fmp6.mjs mono.f32 fichier_Chords_simplified.csv resultat.json
    node tests/detail6.mjs LetItBe.f32 LetItBe_Chords.csv

Le second outil traite uniquement le vocabulaire de Let It Be. Pour renouveler chaque cache, convertir le M4A correspondant et exécuter node tests/cache.mjs mono.f32 src/il-nous-appartient-tous.json ou src/refais-ma-vie.json selon le titre. Relancer pack.sh et la compilation après modification. Le menu ⋯ propose les rapports et l’archive.
