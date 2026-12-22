import { useEffect, useState } from "react";
import { clock, tint, versions, type Analysis } from "./App";
import { Download, FileText } from "lucide-react";
type Score = {
  consensus?: { rate: number; agree: number; foreign: number; ns: number };
  root: number;
  majmin: number;
  exact: number;
  ext: number | null;
  bass: number | null;
  N: number;
  coverage: number;
  F1: number;
  absent: number;
  falseChanges: number;
  delayMs: number | null;
  errors: { start: number; end: number; expected: string; actual: string }[];
};
type Row = {
  name: string;
  group: string;
  cpuMs: number;
  peakMiB: number;
  scores: Record<string, Score>;
};
export default function Review({
  tab,
  data,
  song,
  time,
  seek,
}: {
  tab: number;
  data: Analysis;
  song: string;
  time: number;
  seek: (n: number) => void;
}) {
  const [rows, set] = useState<Row[]>([]),
    [filter, choose] = useState("v9"),
    [reference, ref] = useState("Swaram");
  useEffect(() => {
    fetch("/bench/results.json")
      .then((r) => r.json())
      .then(set);
  }, []);
  const row = rows.find((x) => x.name === song && x.group === reference),
    consensus = rows.find((x) => x.name === song && x.group === "Swaram")
      ?.scores[filter].consensus,
    profiles = ["v51", "v6", "v7", "v8", "v9", "expert"];
  const pct = (n: number | null) => (n == null ? "—" : n.toFixed(2) + " %");
  function table(entries: [string, Score][]) {
    return (
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "Profil / piste",
                "Fondamentale",
                "Maj./min.",
                "Symbole",
                "Extensions",
                "Basse",
                "F1 ±200 ms",
                "Couverture",
                "N",
                "Manqués",
                "Faux chg.",
                "Décalage",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map(([v, s]) => (
              <tr key={v}>
                <td>{versions[v] || v}</td>
                {[
                  s.root,
                  s.majmin,
                  s.exact,
                  s.ext,
                  s.bass,
                  s.F1,
                  s.coverage,
                  s.N,
                ].map((n, i) => (
                  <td key={i}>{pct(n)}</td>
                ))}
                <td>{s.absent}</td>
                <td>{s.falseChanges}</td>
                <td>{s.delayMs?.toFixed(1)} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const chooser = (
    <select value={filter} onChange={(e) => choose(e.target.value)}>
      {profiles.map((k) => (
        <option key={k} value={k}>
          {versions[k]}
        </option>
      ))}
    </select>
  );
  return tab === 1 ? (
    <section className="review">
      <h2>Accords à {clock(time)}</h2>
      <div className="comp">
        {[...profiles, "swaram", "chordmini"].map((k) => {
          const s = data.profiles[k]?.find(
            (x) => x.start <= time && x.end > time,
          );
          return (
            <button key={k} disabled={!s} onClick={() => s && seek(s.start)}>
              {versions[k]}
              <strong style={{ color: tint(s?.id || "") }}>
                {s?.id || "—"}
              </strong>
              {s
                ? `${s.start.toFixed(2)} – ${s.end.toFixed(2)} s`
                : "Indisponible"}
            </button>
          );
        })}
      </div>
      <p>
        Profils bruts, sans correction manuelle. ChordMini : ChordNet 2E1D
        exécuté localement, hors service web.
      </p>
      {row ? (
        <>
          <h2>
            Concordance avec{" "}
            <select value={reference} onChange={(e) => ref(e.target.value)}>
              <option>Swaram</option>
              <option>ChordMini</option>
            </select>
          </h2>
          <p>
            Durées communes uniquement. Un accord entre logiciels ne constitue
            pas une validation humaine.
          </p>
          {table(Object.entries(row.scores))}
          <h2>Écarts de fondamentale {chooser}</h2>
          {consensus && (
            <p>
              Sur {consensus.agree.toFixed(2)} s de consensus externe :{" "}
              {pct(consensus.rate)} de concordance, {consensus.ns} plage(s) N.
              Sur la durée commune, la fondamentale proposée diffère des deux
              outils pendant {consensus.foreign.toFixed(2)} s (hors N).{" "}
              <a
                className="accent"
                href={"/bench/consensus-" + song + ".json"}
                download
              >
                Télécharger les écarts
              </a>
            </p>
          )}
          <div className="errors">
            {row.scores[filter].errors.map((e, i) => (
              <button key={i} onClick={() => seek(e.start)}>
                {e.start.toFixed(2)} – {e.end.toFixed(2)} s{" "}
                <strong>
                  {versions[filter]} : {e.actual}
                </strong>{" "}
                {reference} : {e.expected}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>Aucune référence externe pour cet import.</p>
      )}
    </section>
  ) : (
    <section className="review">
      <div className="box">
        <h2>ASTRA V9 · Non validée</h2>
        <p>
          La branche structurelle rétablit les triades V5.1, mais l’objectif de
          90 % de fondamentales sur un corpus indépendant n’est pas atteint.
          Comparaison réalisée avec Swaram et ChordMini ChordNet local. Les deux
          outils ne remplacent pas une transcription humaine.
        </p>
        <div className="flex gap-3 flex-wrap">
          <a className="btn primary" href="/ASTRA-V9.zip" download>
            <Download />
            Archive source V9
          </a>
          <a className="btn" href="/rapport-v9.txt" target="_blank">
            <FileText />
            Rapport détaillé
          </a>
          <a className="btn" href="/bench/results.json" download>
            Résultats JSON
          </a>
        </div>
      </div>
      <h2>Résultats par corpus {chooser}</h2>
      <p>
        Pourcentages pondérés par durée, sauf F1. Le tiret indique une mesure
        sans référence applicable. Les pistes Swaram et ChordMini mesurent une
        concordance, pas une exactitude.
      </p>
      {[...new Set(rows.map((r) => r.group))].map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          {table(
            rows
              .filter((r) => r.group === g)
              .map((r) => [r.name, r.scores[filter]]),
          )}
        </div>
      ))}
      <h2>Ressources de calcul</h2>
      <p>
        Pipeline complet sur CPU, décodage exclu. Pic mémoire cumulatif du
        processus.
      </p>
      <div className="overflow-auto">
        <table>
          <tbody>
            {rows
              .filter((r) => r.group !== "ChordMini")
              .map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{r.cpuMs.toFixed(1)} ms CPU</td>
                  <td>{r.peakMiB.toFixed(1)} Mio</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
