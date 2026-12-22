# Vérifications réalisées

- Suite historique DSP et suite historique fichier exécutées avec succès. Voir reports/test-historical-dsp.txt et reports/test-historical-file.txt.
- node tests-v92.mjs réussit sur les cas de basse, suspension, septième, silence et continuité.
- node controls-v92.mjs exécute dix contrôles synthétiques A à J.
- TypeScript sans émission et compilation Vite de production réussies.
- Chrome automatisé sur 1366 × 900 et 390 × 844. Passage Simplifié / Expert et ouverture du rapport réussis. Aucune erreur JavaScript ni débordement horizontal sur ces deux vues.
- Aucun téléphone physique, microphone physique ou test de charge longue n’a été validé.
- Pour reproduire le contrôle navigateur, exécuter npm run build puis node smoke-v92.mjs. Playwright utilise son Chromium installé ou le chemin fourni par CHROME_PATH.

- Intégration de l’archive V9.1 originale. tests-v91-baseline.mjs et tests-v92.mjs réussis.
- verify-v91-corpus.mjs compare le chemin rapide au moteur complet sur neuf enregistrements. Zéro seconde de désaccord sur ce corpus. Voir reports/v91-fast-path-check.json.
- Benchmark intégral recalculé avec V9.1 et V9.2. Les deux titres personnels ne disposent pas de référence annotée validée.
- TypeScript et compilation de production vérifiés après intégration.
