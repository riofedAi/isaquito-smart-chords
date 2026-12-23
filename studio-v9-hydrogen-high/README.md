# ISAQUITO Smart Chords · V9-Hydrogen-High

Version bêta locale du Studio 9, avec le moteur ASTRA 9.

## Démarrage

Installer Node.js 20 ou une version compatible avec Vite 7, puis lancer depuis ce dossier

```sh
npm ci
npm run dev
```

Ouvrir l’adresse affichée par Vite. Pour compiler, utiliser `npm run build`.

Le studio propose une grille d’accords, le suivi rythmique, les positions guitare et piano, la correction manuelle et les exports MIDI et JSON. Les moteurs ASTRA se trouvent dans `public/astra`.

## Limites

Bêta assistée. Les accords, basses et mesures doivent être vérifiés à l’oreille. Les tests synthétiques ne garantissent pas la précision sur les enregistrements réels.