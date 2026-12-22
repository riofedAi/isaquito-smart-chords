"""Compare root timelines only. Agreement is not ground truth."""
import csv, json, pathlib, re, itertools, sys
base=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "reports/benchmark")
flats={"Db":"C#","Eb":"D#","Gb":"F#","Ab":"G#","Bb":"A#","Cb":"B","Fb":"E"}
def root(s):
    if not s:return None
    m=re.match(r"^[A-G][#b]?",s)
    return flats.get(m[0],m[0]) if m else ("N" if s=="N" else None)
results={}
for name in ("refais-ma-vie","il-nous-appartient-tous"):
    with (base/(name+".csv")).open(encoding="utf8",newline="") as f:
        rows=list(csv.DictReader(f,delimiter=";"))
    engines=[k for k in rows[0] if k not in ("start","end")]
    pairs={}
    for a,b in itertools.combinations(engines,2):
        common=agree=0.0
        for r in rows:
            x,y=root(r[a]),root(r[b])
            if x in (None,"N") or y in (None,"N"):continue
            d=float(r["end"])-float(r["start"])
            common+=d
            if x==y:agree+=d
        pairs[a+" / "+b]={"commonVoicedSeconds":common,"rootAgreement":agree/common if common else None}
    results[name]=pairs
(base/"external-agreement.json").write_text(json.dumps(results,indent=2),encoding="utf8")
