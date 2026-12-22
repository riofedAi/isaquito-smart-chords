import fs from "node:fs";
import os from "node:os";
const read = (name) =>
  JSON.parse(fs.readFileSync("public/bench/" + name + ".json"));
const rows = read("results"),
  controls = read("controls"),
  out = [];
const log = (...items) =>
  out.push(
    items
      .map((v) => (typeof v === "number" ? v.toFixed(3) : (v ?? "—")))
      .join(" | "),
  );
log(`ISAQUITO SMART CHORDS · ASTRA 9 RC — NON VALIDÉE

Correction fonctionnelle, pas une autorisation de mise en production. Base : https://github.com/riofedAi/isaquito-smart-chords à 7a724e36f2224daf16113634a35c5ff6d3de1510, studio-v8. Le ZIP « development (3) » et les captures annoncées n'étaient pas joints. Impossible d'attester l'identité du ZIP. Les deux M4A du dépôt reproduisent exactement les sept profils en cache de chacun des deux morceaux (comparaison JSON après nouveau décodage). Jamais de MP3 dans les mesures. Le lecteur peut utiliser la copie MP3 historique en secours si le navigateur ne sait pas lire AAC.

1. DIAGNOSTIC REPRODUCTIBLE
Les rapports historiques recommandent déjà la branche 5.1 pour les triades. Dans le rapport V8, 54,84 % de symboles avec basse sur quatre arrangements générés ne valident pas les chansons. Le gain V8 par rapport à V7 sur ces exemples est reproductible (public/tests/compare8.txt). Sur les deux M4A, V9 rétablit les triades mais ne dépasse pas V5.1. Les résultats des deux outils sont des comparateurs, pas des vérités de terrain.

Chemin actif : studio.mjs:extract → dsp.mjs:ChordEngine.analyze, FFT 8192 centrée, pas 2048 à 48 kHz, chroma, basse sous 190 Hz. buildChroma atténue les harmoniques. Les utilitaires harmonic-v3.mjs:analyzeDiagnosticFrames et file-analysis.mjs:analyzeTrack ne sont pas des étapes du décodage 5.1 de analyzeV8. rhythm.mjs:estimateRhythm fournit une grille à tempo constant, pas les frontières des triades.
V5.1 = v5.mjs:analyzeV5 → v4.mjs:triads(...,'context'), pas decodeV5 (profil v5 enrichi). Deux passes, groupes de 4 trames ≈ 171 ms, 24 triades + N, chemin dynamique pénalisant les changements de 0,34, pondération racine/tierce/quinte 1,12/1/0,88 et bonus basse 0,21, a priori de durée borné à 0,085. Énergie < −55 dB écartée. Les notes n'ont pas besoin d'être simultanées. Une mauvaise triade fréquente peut se renforcer.
V6 = v6.mjs:analyzeV6, observations FFT 16384 toutes les 100 ms, snap à moins de min(80 ms, 16 % du temps), sous-segmentation au battement. observe retient une classe si chroma > 11 % du pic. decide exige ≥2 notes locales à 33 %, ≥3 dans le contexte à 16 % et au moins 3 du modèle. Reprise possible sur ensemble exact soutenu à 76 %. Cette porte annule une ancre pourtant soutenue par la trajectoire entière. Le vote de basse à 64 % n'est pas une condition nécessaire à la triade.
Refais ma vie : B de 0 à 1,024 s, observations B 10/11, D# 0/11, F# 3/11. F# jusqu'à 2,901333 s : F# et C# 19/19, A# 2/19, sous 16 %. La tierce manque dans les deux cas. Les 7 N contigus ne sont pas sept silences acoustiques. Contre-épreuve : decide avec fenêtre complète non découpée et candidat identique à l'ancre renvoie N puis N, également sans basse et, séparément, en recalculant buildChroma sans atténuation. Ces facteurs ne suffisent pas à expliquer ni à réparer l'ouverture. Ne pas généraliser ce résultat à toutes les transitions. Le premier découpage à 0,631 s puis 0,988 s montre que la grille déplace certaines frontières. Voir results.json, audit.
V7 = v7.mjs:refine ne reprend pas N ; si ≥4 notes la basse peut privilégier une autre lecture. stabilize replie certaines sus4 entre deux symboles identiques (< min(360 ms, 0,65 temps)), conservées dans raw7. V8 = v8.mjs:evidence/resolve, pics ≥38 et <1250 Hz, amplitude >20 %, filtrage de partiels, présence ≥60 %, ensemble exact de 3 à 5 notes, basse prioritaire. Cela peut reprendre N ou changer la racine mais pas restaurer une tierce absente. Les désaccords ne permettent pas d'attribuer une faute musicale certaine au filtre. Voir changements ci-dessous.
V9 = public/astra/v9.mjs:project, un calcul partagé. Niveau A copie la trajectoire V5.1 non quantifiée au tempo. Sur une prise entière avec moins de deux classes observées, abstention (test si isolé, initialement classé B). Ce garde-fou global ne résout pas la monophonie intermittente. Niveau B intersecte les événements V8 avec les frontières A, rétablit raw7 sur ornement, conserve basses et alternatives ; sur N détaillé, expose l'ancre marquée « structure seule », sans inventer une extension. Les divergences restent visibles sans changer A. Les deux vues ne sont pas deux votes indépendants. Les durées expertes peuvent contenir plusieurs fenêtres d'un même symbole. Pas de confiance calibrée. Aucun seuil historique modifié. Ni réglage ni entraînement sur annotations.

2. OUTILS
Swaram : https://ecoliving-tips.github.io/js/chord-finder.js → POST file original à https://vineethwilson-swaram-chord-service.hf.space/analyze, réponses *.m4a.json sans préfixe dans public/bench. /health : 3.0.4 BTC-large-voca. Sources consultées : https://huggingface.co/spaces/vineethwilson/swaram-chord-service/tree/114601f126f8959fae6cf2735bf68551ef46adc5, app.py, inference_utils.py, postprocess.py. Pipeline constaté : log-CQT, classifieur BTC appris, lissage HMM/Viterbi de persistance indépendant de la tonalité, fusion. Pas de preuve que HPSS, chromagramme à gabarits ou estimation de tonalité dirigent ce décodage. Ne pas confondre descriptions d'autres versions et service actif. Durées rapportées du service 2,225 et 1,064 s, matériel distant inconnu, pas un benchmark CPU comparable. Une CQT offre une résolution fréquentielle musicale avec coût multirésolution, HPSS impose filtrage temps/fréquence supplémentaire, Viterbi dense coûte O(T K²) contre O(T K) pour le meilleur prédécesseur global V5.1. Pas d'ablation isolant leur gain dans ASTRA : aucun ajouté. Le coût du niveau B local vient surtout de la seconde FFT V6. Pas de GPU ni appel externe dans le studio V9.
ChordMiniApp : endpoints web recognize-chords et recognize-chords-btc-sl en erreur 500/503, réponses conservées (mini- et btc-). Comparaison effective avec le dépôt officiel https://github.com/ptnghia-j/ChordMini, commit aa6e3a8d7b017f082fd2aaff9329d5c26af49c03, ChordNet 2E1D, options publiées overlap, gaussienne, agrégation logit, smooth_predictions. Extraction CQT et predict_sliding_windows officielles sur les mêmes fichiers. Le sous-module pointé par l'application (3d186fc9) ne contenait pas ces poids. Pas d'identité postulée avec le site, ses réglages ou les captures. ChordNet : double encodeur, pas un oracle ; les deux comparateurs peuvent partager des biais. Sorties chordnet-*.json, vocabulaire original, pas 2048/22050 s. Pour comparer les captures elles-mêmes fournir les exports originaux minutés avec modèle, options et empreinte. Référence : Phan & Jin, Enhancing Automatic Chord Recognition via Pseudo-Labeling and Knowledge Distillation, arXiv:2602.19778.

3. MÉTHODE
Intersections temporelles réelles, pas de moyenne des trames. Bornes Swaram = débuts suivants (arrondis au centième), dernière fin = début + durée. Pas d'extrapolation aux queues audio. ChordNet tronqué à la durée source. Enharmoniques normalisées, pas de recalage appris. Racine sur référence non N. Maj/min = racine ET tierce du modèle quand définie, non applicable à sus et aux étiquettes non modélisées. Symbole = chaîne exacte (slash inclus, N inclus), plus basse observée exigée si explicitement annotée. Les slashs prédits face aux références simplifiées sont pénalisés ; ne pas assimiler à une erreur de basse prouvée. Extensions = symbole sans slash pour familles autres que maj/m/N, y compris sus, dim et hors vocabulaire. Basse uniquement sur annotation explicite, sinon —. Couverture = 100 − N. Transitions de symbole, hors première, appariement chronologique un-à-un à ±200 ms, sans exiger l'identité des accords ; F1 événementiel, retard moyen signé en ms sur paires. Manqué = segment de référence sonore sans la bonne racine à aucun instant ; faux + / − = transitions non appariées. N raté = secondes d'abstention sur référence sonore ; substitution = secondes de mauvaise racine hors N. Voir results.json pour les intervalles, références manquées et durées par famille. Comparaisons externes sans référence humaine sur les M4A. Les lignes « ChordMini » et « Swaram » sont deux lectures des mêmes prises, pas quatre morceaux.
`);
for (const r of rows) {
  log("\n" + r.group + " · " + r.name + " · " + r.duration.toFixed(3) + " s");
  if (r.sha256) log("SHA256 source " + r.sha256);
  log(
    "Profil | Racine % | Maj/min % | Symbole % | Ext % | Basse % | F1 % | Couv % | N % | Manqués | Faux + | Faux − | Retard ms | N raté s | Substitution s",
  );
  for (const [v, s] of Object.entries(r.scores))
    log(
      v,
      s.root,
      s.majmin,
      s.exact,
      s.ext,
      s.bass,
      s.F1,
      s.coverage,
      s.N,
      String(s.absent),
      String(s.falseChanges),
      String(s.missedChanges),
      s.delayMs,
      s.miss,
      s.wrong,
    );
  if (r.group === "Swaram") {
    log(
      "Consensus des deux racines non N : profil | durée commune | consensus s | % retrouvé | N contigus | N s | autre racine que les deux sur durée commune s",
    );
    for (const [v, { consensus: c }] of Object.entries(r.scores))
      if (c)
        log(v, c.common, c.agree, c.rate, String(c.ns), c.missing, c.foreign);
    const data = read(r.name),
      cs = read("consensus-" + r.name);
    log("Changements racine V7 → V8 (N inclus) : " + cs.changes.length);
    for (const t of cs.changes) {
      const mid = (t.start + t.end) / 2;
      log(
        t.start,
        t.end,
        t.v7 + " → " + t.v8,
        ...["swaram", "chordmini"].map(
          (k) =>
            k +
            " " +
            (data.profiles[k].find((s) => s.start <= mid && s.end > mid)?.id ??
              "—"),
        ),
      );
    }
    log(
      "Voir consensus-" +
        r.name +
        ".json : missed = racine commune perdue, unexpected = racine sonore ASTRA absente des deux, disagreements = désaccords des outils. Les CSV donnent toutes les bornes et les basses.",
    );
  }
}
log(
  "\n4. FAMILLES · secondes annotées, paires % racine / symbole (N : symbole seulement)",
);
for (const group of new Set(rows.map((r) => r.group))) {
  const subset = rows.filter((r) => r.group === group),
    profiles = ["v51", "v6", "v7", "v8", "v9", "expert"];
  log(group, "s", ...profiles);
  for (const family of new Set(
    subset.flatMap((r) => Object.keys(r.scores.v9.families)),
  )) {
    const sum = (v, k) =>
        subset.reduce(
          (a, r) => a + (r.scores[v].families[family]?.[k] || 0),
          0,
        ),
      sec = sum("v9", "seconds");
    log(
      family,
      sec,
      ...profiles.map((v) =>
        ["root", "exact"]
          .map((k) =>
            k === "root" && family === "N"
              ? "—"
              : ((100 * sum(v, k)) / sec).toFixed(2),
          )
          .join("/"),
      ),
    );
  }
}
log(
  `\n5. COÛTS ET TESTS\n${process.version} · ${os.cpus()[0].model}. Un processus neuf par moteur et M4A, CPU utilisateur + système, temps mural hors FFmpeg ; pic RSS incluant Node et le PCM. Une passe, bruit JIT : ne pas inférer un avantage de quelques ms. v51 inclut la construction de tous les profils analyzeV5. V9 inclut Expert. Pour les autres prises results.json indique le pic cumulatif, non isolé.\nPiste | moteur | CPU ms | mur ms | pic Mio`,
);
for (const r of controls.resources) log(r.song, r.v, r.cpuMs, r.ms, r.rss);
log(
  "Contrôles synthétiques séparés, sinusoïdes 2 s par accord, arpège à 6 notes/s. Pas une validation du chant, de la guitare ni des suspensions très brèves.",
);
for (const r of controls.tests) log(r.chart, r.structure, r.expert);
log(`Scripts historiques rejoués sans modification : tests/{v5,v6,v7,compare8,rhythm}.mjs, sorties public/tests. L'intégralité des tests historiques et des fonctions live n'est pas certifiée. bench.mjs : 12 signaux, durée cumulée vérifiée pour 6 profils, égalité stricte V9 structure/V5.1 sur ces prises, silence, ouverture et contrôle des empreintes. controls.mjs : égalité des calculs indépendants et profils du pipeline, 8 contrôles. browser.mjs : scénario lecture, correction, exports et navigation, pas une certification exhaustive de parité.

6. DÉCISION
La segmentation structurelle est meilleure que V8 face aux deux outils sur les deux prises, pas meilleure que V5.1. Le mode Expert ne préserve pas tous les gains de F1. L'ouverture B, F#, G#m, D#m est rétablie ; pas la totalité de la séquence Swaram : B de 6,48 à 7,13 s manque, ChordNet prolonge D#m7 puis passe à Esus2. Sur Il nous appartient tous, la première estimation F de 171 ms contredit les deux B. La diminution des abstentions augmente aussi les propositions absentes des deux outils. Ne pas confondre couverture et précision.
Les quatre FMP sont réels mais déjà exploités en développement. Les quatre arrangements historiques ne sont pas aveugles. SWD 2.1, Zenodo 10839767, shorthand, D911-04 et D911-05 HU33 : deux œuvres testées séparément des D911-01 à 03 du rapport V7, même corpus et interprète, pas une validation indépendante multi-styles ni un essai préenregistré. Résultat V9 structure pondéré : 58,77 % de fondamentales sur 443,64 s, sous 90 %. Régression face à V8 sur D911-04 et certains arrangements synthétiques ; erreur fréquente sur dim7, septièmes et renversements. Les comparaisons M4A ne remplacent pas une transcription humaine, surtout pour suspensions et basses. Requérir double annotation et nouveaux titres réservés avant décision. Aucune supériorité générale démontrée.

7. FICHIERS
Voir README-V9.md. Le dossier historique conserve le dépôt original. Nouveaux modules : public/astra/v9.mjs, public/v9-worker.mjs. Interface : index.html, src/App.tsx, src/index.css, src/Review.tsx, src/midi.* (copies), public/nuit.jpg, public/studio-v8.html. Outils : bench.mjs, controls.mjs, browser.mjs, corpus.py, chordmini.py, rapport.mjs, package.json et lock (npm). Sorties : public/bench, public/tests, public/rapport-v9.txt. Ressources historiques copiées sans remplacement des données de référence.`);
fs.writeFileSync("public/rapport-v9.txt", out.join("\n") + "\n");
