# ISAQUITO Studio V5

Le dossier conserve les sources de l’archive de passation et ajoute un studio web autonome. Le studio autonome utilise uniquement Node.js et les API audio du navigateur. Aucun GPU ni installation de dépendances ne sont nécessaires pour ce studio.

## Démarrage

Depuis ce dossier, exécuter `node server.mjs`, puis ouvrir [le studio local](http://127.0.0.1:8766/web/). Importer un fichier audio depuis l’appareil. Le décodage et l’analyse dans l’interface restent locaux. Les formats décodables dépendent du navigateur. La limite est de 120 Mo et 15 minutes.

Le moteur ASTRA 4 est sélectionné par défaut. ASTRA 5 propose des extensions et des basses d’inversion expérimentales. Comparer les deux à l’oreille. La grille suit la lecture, colore les accords, indique les temps et permet de naviguer par accord ou par temps. Le tempo, le premier temps et la mesure sont modifiables. Le recalage facultatif déplace uniquement les frontières proches du temps. Les diagrammes de guitare et de piano utilisent une projection en perspective et des positions suggérées.

Le microphone nécessite localhost ou HTTPS et l’autorisation du navigateur. Le studio lisse les prédictions successives. Le résultat dépend du bruit et de la distance au micro.

Pour un téléphone, déployer le serveur derrière un proxy HTTPS. Une adresse IP locale en HTTP ne suffit généralement pas pour le microphone. Par défaut le serveur écoute uniquement sur localhost. Pour une écoute réseau, définir `HOST`, `PORT` et un `API_TOKEN` robuste. Avec un jeton, les requêtes API exigent un en-tête Bearer. Le proxy doit assurer TLS et le contrôle d’accès au studio. Aucun hébergement public n’est configuré ici.

## API

Les routes sont `GET /api/health`, `GET /api/schema` et `POST /api/analyze`. La dernière reçoit du PCM mono float32 little-endian à 48 kHz avec `Content-Type: application/octet-stream`. La réponse contient `result` avec les accords horodatés, les profils, la tonalité et le rythme estimés. Ajouter `Authorization: Bearer <jeton>` si le serveur exige un jeton. Un maximum de deux analyses simultanées est accepté.

```powershell
curl.exe -X POST http://127.0.0.1:8766/api/analyze -H "Content-Type: application/octet-stream" -H "X-Sample-Rate: 48000" --data-binary "@audio-mono-48k.f32"
```

## Vérification

```powershell
node tests/v5.mjs
node tests/api.mjs
node tests/rhythm.mjs
node public/astra/test-file.mjs
node public/astra/test.mjs
```

Pour reproduire une comparaison FMP, fournir un fichier PCM mono 48 kHz et son CSV d’annotations simplifiées, puis exécuter `node tests/fmp.mjs audio.f32 accords.csv rapport.json`. Les sources et résultats figurent dans `RAPPORT-V5.md`. Les fichiers audio de référence externes ne sont pas redistribués.

Le dossier `src/app` contient aussi l’interface Next de l’archive. Elle reste disponible pour intégration. Les nouvelles fonctionnalités décrites ici sont dans `web/` et le serveur Node autonome.
