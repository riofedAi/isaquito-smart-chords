import csv,json,sys,collections
from pathlib import Path
folder=Path(sys.argv[1] if len(sys.argv)>1 else "reports/benchmark")
out={}
def root(s):
    import re
    m=re.match(r"^[A-G]#?",s or "")
    return m.group() if m else None
for f in sorted(folder.glob("*.csv")):
    if f.stem.endswith("-divergences"): continue
    with f.open(encoding="utf-8-sig",newline="") as stream:
        rows=list(csv.DictReader(stream,delimiter=";"))
    if not rows or "reference" not in rows[0]: continue
    counts=collections.defaultdict(float); examples=[]
    for row in rows:
        a,b=float(row["start"]),float(row["end"])
        ref=row["reference"]; pred=row.get("v92",""); expert=row.get("expert92","")
        if not ref: continue
        if root(ref)!=root(pred):
            kind="fondamentale"
        elif ref.split("/")[0]!=expert.split("/")[0] and root(ref):
            kind="qualite_expert"
        elif "/" in ref and ref.split("/")[-1] != (expert.split("/")[1] if "/" in expert else ""):
            kind="basse_expert"
        else: continue
        counts[kind]+=b-a
        if b-a>=.15:
            examples.append({"start":round(a,3),"end":round(b,3),"type":kind,
              "reference":ref,"v92":pred,"expert92":expert})
    out[f.stem]={"secondsByFirstError":dict(counts),
      "longestExamples":sorted(examples,key=lambda x:x["end"]-x["start"],reverse=True)[:12]}
(folder.parent/"divergence-review.json").write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding="utf-8")
