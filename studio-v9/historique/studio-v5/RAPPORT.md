# ISAQUITO – essai exploratoire ASTRA 4

Base étudiée : riofedAi/isaquito-smart-chords, e26a7bf, studio-astra. Les deux interfaces historiques restent dans le dépôt amont. Extraction v0.1 et décodages importés dans public/astra, avec ajout de la classe de basse (pic dominant sous 190 Hz) et option de raffinement de tempo. ASTRA 4 utilise un chemin dynamique sur 24 triades et N, pas de séparation des voix, pas de suivi du rubato. Une fenêtre de décision regroupe 4 sauts de 2048 échantillons. Les changements votent pour une phase de mesure à 4 temps. Le réglage de mesure dans l'interface ne recalcule pas les segments. Le tempo et les positions sont des hypothèses. Le microphone utilise l'ancien moteur. Diagrammes 2D de triades, sans renversements ; les extensions ne sont pas reproduites.

## Évaluation

Résultats non arrondis au pourcentage dans tests/report.json. Les moteurs reçoivent le même PCM. Accord = étiquette exacte (7 ≠ majeur), fondamentale = classe de hauteur, pondérées par intersection temporelle / durée annotée, N compris au dénominateur. F1 = 2 appariements / (prédits + annotés), appariement chronologique un à un, ±200 ms transitions internes, ±70 ms pulsation et débuts de mesure. MAE uniquement sur événements appariés. Couverture = durée hors N, jamais une mesure de justesse.

- FMP C5, Let It Be, 4 premières mesures, 12,856 s, 8 accords simplifiés : accord / fondamentale, ASTRA 4 94,5 / 94,5 %, Studio V3-B 72,4 / 83,6 %, Original 63,8 / 70,4 %, Grille 70,4 / 70,4 %. ASTRA 4 retrouve 7 transitions sur 7, MAE 101 ms, supérieure aux 39 ms de l'Original qui prédit 15 transitions. Cet extrait d'introduction ne représente pas un couplet chanté avec batterie. La grille simplifiée favorise le vocabulaire restreint de la V4.
- madmom sample.wav, seulement 2,8 s, 4 temps manuels et un début de mesure. La première V4 proposait 174,08 BPM et 8 temps, F1 0,667. Après observation, division par deux au-delà de 160 BPM (risque sur titres rapides) : 87,04 contre 87,5 BPM, F1 1, MAE 20,4 ms, début de mesure à 15,9 ms. Ce cas de réglage n'est pas un test aveugle ; 175 est aussi une hypothèse dans sample.tempo.
- Refais ma vie, mix complet 184,974 s : B majeur estimé, 83,97 ou 167,93 BPM. Couvertures ASTRA 4 99,1 %, V3-B 75,6 %, Original 45,9 %, Grille 20,2 %. 149 segments V4. Une couverture haute peut signifier que le moteur force des accords. Aucune grille indépendante disponible, pas de score, pas de conclusion sur ChordMini. Ni captures horodatées ni second M4A fournis. Pas d'écoute humaine certifiée.
- Horizons synthétique : 97,9 % V4, 98,2 % V3-B et 99,8 % Grille. La démo affiche par défaut la partition source à 120 BPM, pas une prédiction. Sélectionner un moteur pour voir sa sortie.

## Reproduction (Node 22, curl, git, ffmpeg)

Depuis la racine dans un environnement temporaire. Les enregistrements externes restent hors du projet ; respecter les conditions d'usage des sources.

```sh
node public/astra/test.mjs
node public/astra/test-file.mjs
node tests/rhythm.mjs
node tests/demo.mjs && node tests/prepare.mjs
d=$(mktemp -d)
u=https://www.audiolabs-erlangen.de/resources/MIR/FMP/data/C5/FMP_C5_F01_Beatles_LetItBe-mm1-4_Original
curl -fLs "$u.wav" -o "$d/lib.wav"
curl -fLs "${u}_Chords_simplified.csv" -o "$d/lib.lab"
curl -fLs https://raw.githubusercontent.com/CPJKU/madmom/27f032e8947204902c675e5e341a3faf5dc86dae/tests/data/audio/sample.wav -o "$d/mad.wav"
curl -fLs https://raw.githubusercontent.com/CPJKU/madmom/27f032e8947204902c675e5e341a3faf5dc86dae/tests/data/annotations/sample.beats -o "$d/sample.beats"
curl -fLs https://raw.githubusercontent.com/riofedAi/isaquito-smart-chords/e26a7bf6b9ba0605dc58af73eab997bdb5745c44/audio/refais-ma-vie.m4a -o "$d/refais.m4a"
for f in "$d"/*.wav "$d"/*.m4a; do ffmpeg -i "$f" -ac 1 -ar 48000 -f f32le "${f%.*}.f32"; done
node tests/bench.mjs "$d/lib.f32" "$d/lib.lab" "$d/mad.f32" "$d/sample.beats" "$d/refais.f32"
```

Prochaine validation : https://isophonics.net/content/reference-annotations-beatles (vérifier édition et alignement CD) et https://github.com/smashub/choco (JAMS audio en secondes, pas partitions en mesures). Les annotations seules ne fournissent pas les mixes correspondants. Éviter de compter deux fois Isophonics inclus dans ChoCo. Réserver des titres chantés entiers hors réglage, annoter séparément les passages ambigus et comparer ChordMini comme autre prédiction, pas comme référence absolue.
