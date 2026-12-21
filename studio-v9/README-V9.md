# ISAQUITO Smart Chords — ASTRA V9 RC · NON VALIDÉE

Lire `public/rapport-v9.txt` avant toute publication. Base : https://github.com/riofedAi/isaquito-smart-chords.git, commit 7a724e36f2224daf16113634a35c5ff6d3de1510 (répertoire `historique`, sans dépôt .git). Le ZIP mentionné n'était pas joint. Ne pas redistribuer les enregistrements sans vérifier les droits.

## Utilisation

L'archive contient `dist` prêt à servir hors connexion avec `python3 -m http.server 8080 --bind 127.0.0.1 -d dist`, puis http://127.0.0.1:8080/. Pas d'ouverture par file:// : workers et fetch exigent un serveur HTTP. Pour que le bouton de téléchargement de l'archive fonctionne aussi depuis la copie locale, copier le ZIP original dans dist/ASTRA-V9.zip (pas d'archive récursive). Aucun service de transcription ni GPU requis. Sur une nouvelle machine, compilation : Node 20.20.2 sous Linux x64, `npm ci`, `npm run build`, `npm run preview`. L'installation initiale nécessite internet ou un cache npm. Le serveur doit servir à la racine.

Titre du lecteur = choix du morceau. Espace = lecture. Réglages en haut à droite = moteur historique et accès au studio V8 conservé ; son serveur d'origine reste dans `historique/studio-v8`. Import d'audio 0,5–900 s selon les codecs du navigateur, mono 48 kHz, worker local. Les prises importées restent en mémoire et sont perdues au rechargement. Corrections par titre/profil/segment conservées dans localStorage ; pour les imports, la clé repose sur nom, taille et date du fichier, pas sur une empreinte. JSON : segments corrigés à la racine, profils bruts conservés ; CSV et MIDI : vue active. Comparaison = profils bruts exclusivement. Les modes simplifié et expert V9 ont une analyse commune, pas de synchronisation automatique des corrections. Les vues de comparaison et le rapport identifient explicitement la version locale de ChordMini.

## Reproduction des mesures (Linux x64, Python 3.11, curl, zip)

À la racine après npm ci. Le binaire FFmpeg fourni pour Linux x64 est réservé aux tests ; ailleurs utiliser la variable FFMPEG qui pointe vers un exécutable 4.1 ou compatible.

1. `python3 corpus.py` : téléchargement des WAV et annotations AudioLabs FMP C5 (Here Comes the Sun, Let It Be, Ob-La-Di, Penny Lane), du chiffre FSDD 3_jackson_0 de Jackson, CC BY-SA 4.0, et des extraits du ZIP Schubert Winterreise Dataset v2.1 DOI 10.5281/zenodo.10839767 (D911-04 et 05, HU33). WAV et CSV non redistribués, stockage local /tmp/astra-corpus et /tmp/voice.wav. Nécessite accès HTTP Range à Zenodo. Supprimer ces fichiers manuellement après usage. Ne pas utiliser ces œuvres comme un nouveau test aveugle.
2. `for f in v5 v6 v7 compare8 rhythm; do node historique/studio-v8/tests/$f.mjs > public/tests/$f.txt || exit 1; done`. Autres tests et protocoles originaux dans historique/studio-v8. Les versions TypeScript historiques ont leur propre package.json.
3. `node bench.mjs && node controls.mjs && node rapport.mjs` : recalcule les profils via Node, génère public/bench et le rapport. Le script se sert des réponses externes archivées, sans réseau ni modèle Python. Il ne modifie pas les références. Le pipeline V9 est calculé avant l'évaluation. Pour comparer les dates et temps CPU, conserver la sortie précédente dans un autre dossier. Temps, mémoire et sorties de services non déterministes. Colonnes et limites dans le rapport. CSV horodatés complets : public/bench/{refais-ma-vie,il-nous-appartient-tous}.csv. JSON détaillés, empreintes et intersections : results.json, controls.json et consensus-*.json.
4. `npx tsc --noEmit && npm run build && node browser.mjs`. Sous Linux minimal dépourvu de libnspr4 ou NSS installer les bibliothèques de Chromium ou extraire localement celles du paquet @sparticuz/chromium : `mkdir -p /tmp/astra-libs; node -e "process.stdout.write(require('zlib').brotliDecompressSync(require('fs').readFileSync('node_modules/@sparticuz/chromium/bin/al2023.tar.br')))" | tar xf - -C /tmp/astra-libs` puis `LD_LIBRARY_PATH=/tmp/astra-libs/lib node browser.mjs`.
5. `bash pack-v9.sh` : construit le ZIP de travail. `npm run build` pour le servir depuis le rapport. Le dossier historique est exclu des calculs sauf fixtures. Les dépendances Web sont installées par npm et ne sont pas dans le ZIP.

## Refaire la comparaison externe (facultatif, jamais requis au fonctionnement)

Swaram : vérifier les SHA-256 du rapport. Pour chaque M4A du dépôt dont on a le droit de partager le contenu, exécuter `curl -fS -F file=@public/audio/refais-ma-vie.m4a https://vineethwilson-swaram-chord-service.hf.space/analyze -o /tmp/refais-ma-vie.m4a.json` et pareil pour il-nous-appartient-tous. Conserver les nouvelles réponses séparément. Le service peut changer. Les réponses exactes analysées sont dans public/bench/*.m4a.json sans préfixe ; mini- et btc- sont les erreurs du site ChordMiniApp, non exploitées comme prédictions.

ChordMini : modèle officiel ChordNet local distinct de l'instance web. Référence complète dans le rapport. Pour réexécuter dans une **copie** de ce projet, Linux Python 3.11 x64 (plusieurs Go temporaires) :

```sh
root=$PWD
git clone https://github.com/ptnghia-j/ChordMini.git /tmp/ChordMini
cd /tmp/ChordMini
git checkout aa6e3a8d7b017f082fd2aaff9329d5c26af49c03
pip install --target /tmp/mini-env --no-deps --index-url https://download.pytorch.org/whl/cpu torch==2.8.0+cpu
pip install --target /tmp/mini-env $(grep -v '^torch' requirements.txt) filelock typing-extensions sympy==1.14.0 networkx jinja2 fsspec numba==0.61.2
PATH=$root/node_modules/@ffmpeg-installer/linux-x64:$PATH PYTHONPATH=/tmp/mini-env:. OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 python "$root/chordmini.py"
cd "$root"
```

PyTorch CPU 2.8.0 au lieu du 2.9.1 indiqué dans le requirements d'origine. Aucun poids n'est distribué, aucun entraînement. La sortie remplace les deux chordnet-*.json dans cette copie. Puis reprendre à l'étape 3. Ne pas présenter les sorties ChordNet comme un export du site ChordMiniApp ni les pourcentages de concordance comme une précision absolue.
