import gzip, json, statistics as st, pathlib
med=st.median
u=json.load(gzip.open("rerun030.json.gz"))["units"]
home=pathlib.Path.home()
R=range(5)
def of(k,c,e): return [u[f"{k}/{c}/r{r}/{e}"]["data"] for r in R]
def rng(v,f="{:.1f}"): return f"{f.format(med(v))} ({f.format(min(v))}-{f.format(max(v))})"
loads=[x for v in u.values() for x in v["load"]]
print("units",len(u),"load",min(loads),max(loads),min(v["started"] for v in u.values()),max(v["started"] for v in u.values()))
W=["v030","scraper","v021","pre11","pr11"]
base=of("work","cc","v030")[0]["pages"]
same=[p for p in base if base[p]["check"]==of("work","cc","scraper")[0]["pages"][p]["check"]]
print("equal pages v030/scraper",len(same))
for e in W:
    d=of("work","cc",e); print(e,"failed",sum(len(x["failed"]) for x in d),"check diff vs v030",sum(any(x["pages"][p]["check"]!=base[p]["check"] for p in base) for x in d), sum(d[0]["pages"][p]["check"]!=base[p]["check"] for p in base))
def tot(e,r,col,ps): return sum(med(t[col] for t in of("work","cc",e)[r]["pages"][p]["t"]) for p in ps)/1e6
for label,ps in (("all",list(base)),("equal",same)):
    for col,n in enumerate(["parse","links","tables","select"]):
        X={e:[tot(e,r,col,ps) for r in R] for e in W}
        print(label,n,{e:rng(v) for e,v in X.items()})
        for a,b in (("v030","scraper"),("v030","v021"),("pr11","pre11"),("pr11","scraper")):
            q=[x/y for x,y in zip(X[a],X[b])]; print("    ",a,"/",b,rng(q,"{:.3f}"))
folders={"cc-second":home/".cache/fibrin-cc2/data/utf8","fetched-pages":home/".cache/fibrin-claims/pages","whatwg-spec":home/".cache/fibrin-claims/pages"}
P=["v030","v021","lexbor","lexbor-lto","lexbor-reuse"]
for c,f in folders.items():
    pages=sorted(of("parse",c,"v030")[0]["pages"]); sets=[(c,pages)]
    if c=="fetched-pages": sets.append(("21 without spec",[p for p in pages if p!="spec"]))
    for label,ps in sets:
        sz=sum((f/f"{p}.html").stat().st_size for p in ps)
        S={e:[sz*1000/sum(med(d["pages"][p]["t"]) for p in ps) for d in of("parse",c,e)] for e in P}
        print(label,len(ps),round(sz/1e6,1),{e:rng(v,"{:.0f}") for e,v in S.items()},"failed",sum(len(d["failed"]) for e in P for d in of("parse",c,e)))
        for l in P[2:]:
            q=[a/b for a,b in zip(S["v030"],S[l])]; print("    v030/",l,rng(q,"{:.2f}"))
S=of("start","x","x") if False else [u[f"start/r{r}"]["data"] for r in R]
for n in S[0]:
    print("start",n,rng([med(v[2] for v in s[n].values())/1e6 for s in S],"{:.3f}"),"" if "empty" in n else "first parse us "+rng([med(v[0] for v in s[n].values())/1e3 for s in S],"{:.0f}"))
for a in ("v030","v021"):
    for b in ("lexbor","lexbor-lto"):
        q=[med(s[a][p][2]/s[b][p][2] for p in s[a]) for s in S]; print("paired",a,b,rng(q,"{:.3f}"))
M=[u[f"mbench/r{r}"]["data"] for r in range(7)]
pages=sorted(M[0])
for mode in ("parse","query"):
    X={}
    for e in ("m-030","m-021"):
        ms=[sum(med(m[p][mode][e]["t"]) for p in pages)/1e6 for m in M]
        cy=[sum(m[p][mode][e]["cycles elapsed"] for p in pages)/1e9 for m in M]
        ins=[sum(m[p][mode][e]["instructions retired"] for p in pages)/1e9 for m in M]
        X[e]=(ms,cy,ins)
        print(mode,e,"ms",rng(ms,"{:.2f}"),"Gcycles",rng(cy,"{:.3f}"),"Ginstr",rng(ins,"{:.3f}"))
    for i,n in enumerate(["ms","cycles","instr"]):
        print("   ratio",n,rng([a/b for a,b in zip(X["m-030"][i],X["m-021"][i])],"{:.3f}"))
    if mode=="query":
        print("  check mismatches",sum(m[p][mode]["m-030"]["check"]!=m[p][mode]["m-021"]["check"] for m in M for p in pages))
    per=[med(med(m[p][mode]["m-030"]["t"])/med(m[p][mode]["m-021"]["t"]) for m in M) for p in pages]
    print("   per-page ratio median",round(med(per),3),"min",round(min(per),3),"max",round(max(per),3),sorted(zip([round(x,3) for x in per],pages))[-4:])
for c in folders:
    pages=sorted(of("parse",c,"v030")[0]["pages"])
    for l in ("lexbor","lexbor-reuse"):
        q=[med(x for d in of("parse",c,l) for x in d["pages"][p]["t"])/med(x for d in of("parse",c,"v030") for x in d["pages"][p]["t"]) for p in pages]
        print("per page",c,"v030/",l,"median",round(med(q),2),"min",round(min(q),2),"max",round(max(q),2),"under 2x",sum(x<2 for x in q),"of",len(q))
