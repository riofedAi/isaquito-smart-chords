import { useEffect, useState } from "react";
import type { Analysis } from "./App";
type Score = { root:number|null; exact:number|null; precision:number|null; recall:number|null;
  F1:number|null; boundaryF1:number|null; bass:number|null; coverage:number|null };
type Row = { name:string; category:string; reference:string; scores:Record<string,Score>;
  resources:Record<string,{cpuMs:number;wallMs:number;peakMiB:number}> };
export default function Review92({tab,song}: {tab:number;data:Analysis; song:string;time:number;seek:(n:number)=>void}) {
  const [rows,setRows]=useState<Row[]>([]);
  const [failed,fail]=useState(false);
  const [agreement,setAgreement]=useState<Record<string,Record<string,{rootAgreement:number;commonVoicedSeconds:number}>>>({});
  useEffect(()=>{fetch("/review92/summary.json").then(r=>{if(!r.ok)throw Error();return r.json();})
    .then(x=>setRows(x.rows)).catch(()=>fail(true));},[]);
  useEffect(()=>{fetch("/review92/external-agreement.json").then(r=>r.json())
    .then(setAgreement).catch(()=>{});},[]);
  const selected=rows.find(r=>r.name===song);
  const pct=(x:number|null|undefined)=>x==null?"—":(100*x).toFixed(2)+" %";
  return <section className="panel">
    <h2>{tab===1?"Comparaison des moteurs":"Validation V9.2"}</h2>
    <p>Références annotées pour les corpus publics. Les titres personnels n’ont pas de vérité terrain validée.</p>
    {failed && <p>Rapport indisponible.</p>}
    {rows.filter(r=>tab===2 || r===selected).map(r=><article key={r.name}>
      <h3>{r.name}</h3><p>{r.category} · {r.reference}</p>
      <div className="overflow-auto"><table><thead><tr>
        {["Moteur","Fondamentale","Symbole","Précision","Rappel","F1","Transitions","Basse"].map(s=><th key={s}>{s}</th>)}
      </tr></thead><tbody>{Object.entries(r.scores).map(([k,s])=><tr key={k}>
        <td>{k}</td>{[s.root,s.exact,s.precision,s.recall,s.F1,s.boundaryF1,s.bass].map((v,i)=><td key={i}>{pct(v)}</td>)}
      </tr>)}</tbody></table></div>
      {agreement[r.name] && <div>
        <p>Concordance des fondamentales entre moteurs sur leurs dur�es communes. Cette mesure ne donne pas la pr�cision r�elle.</p>
        <ul>{Object.entries(agreement[r.name]).filter(([k])=>k.startsWith("v92 /")).map(([k,a])=>
          <li key={k}>{k} � {pct(a.rootAgreement)} � {a.commonVoicedSeconds.toFixed(1)} s</li>)}</ul>
      </div>}
      {tab===2 && <p>{Object.entries(r.resources).map(([k,s])=>k+" · "+Math.round(s.cpuMs)+" ms CPU · "+s.peakMiB.toFixed(1)+" MiB").join(" | ")}</p>}
      <a href={"/review92/"+r.name+".csv"} download>Timeline CSV</a>{" · "}
      <a href={"/review92/"+r.name+"-divergences.csv"} download>Divergences CSV</a>
    </article>)}
    <p>Swaram est une sortie archivée. ChordNet local ne représente pas le site ChordMini.</p>
  </section>;
}
