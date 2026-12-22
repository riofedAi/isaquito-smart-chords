# ISAQUITO Studio

Le projet fourni comprend une interface Next.js dans `src/` et les moteurs dans `public/astra/`. Le dossier `portable/` ajoute une interface web autonome responsive, utilisable sans installer de paquet npm.

## Démarrer la version autonome

```powershell
python studio.py
```

Ouvrir http://127.0.0.1:8765/portable/ . Choisir un fichier audio. Le navigateur décode le fichier et lance le calcul dans un Web Worker. Les fichiers restent sur l’appareil. Les formats pris en charge dépendent du navigateur. Le microphone nécessite localhost ou HTTPS.

Pour un téléphone, héberger le contenu du dossier sur un serveur statique HTTPS en conservant les chemins relatifs de `portable/` et `public/astra/`. Ouvrir `portable/`. Le serveur Python fourni écoute uniquement sur localhost. Le microphone et le stockage dépendent des permissions et du navigateur.

## Grille expérimentale

Le tempo constant est estimé par flux spectral et autocorrélation. Le premier temps proposé et la mesure se corrigent dans l’interface. La grille utilise une classification par temps et un décodage avec pénalité de changement. Les profils historiques restent sélectionnables. Le compteur de mesures dépend du premier temps saisi. Aucun suivi du tempo variable ni détection fiable des premiers temps de mesure n’est garanti.

La lecture, la navigation, la boucle A-B et l’export JSON sont disponibles. Le microphone fournit des accords instantanés avec le moteur historique. La grille rythmique concerne les fichiers importés. La 3D reste à développer.

## Tests

```powershell
node public/astra/test.mjs
node public/astra/test-file.mjs
node tests/replay.mjs
node tests/rhythm.mjs
node tests/demo.mjs
node tests/measure.mjs
```

Pour reproduire le diagnostic du morceau, décoder localement le fichier avec FFmpeg, puis lancer le test sur le PCM mono 48 kHz flottant.

```powershell
ffmpeg -i ../audio/refais-ma-vie.m4a -ac 1 -ar 48000 -f f32le refais.f32
node tests/real-audio.mjs refais.f32 report.json
```

Les rapports de couverture ne mesurent pas la justesse sans transcription de référence horodatée. Voir PASSATION-STUDIO.md.
