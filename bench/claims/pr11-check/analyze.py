import gzip, json, statistics as st, pathlib, sys, collections, os
med=st.median
u=json.load(gzip.open(sys.argv[1]))["units"]
home=pathlib.Path.home()
def of(k,c,e): return [u[f"{k}/{c}/r{r}/{e}"]["data"] for r in range(3)]
E=["fibrin-021","fibrin-base","fibrin-new","lexbor","scraper"]
for e in E[:]:
    print(e,"failed",[len(d["failed"]) for d in of("work","cc",e)],"pages",[len(d["pages"]) for d in of("work","cc",e)])
base={p:v["check"] for p,v in of("work","cc","fibrin-new")[0]["pages"].items()}
for e in E:
    for r,d in enumerate(of("work","cc",e)):
        diff=[0,0,0]; pages=set()
        for p,v in d["pages"].items():
            c=v["check"]; b=base.get(p)
            if b is None: continue
            for i in range(3):
                if c[2*i:2*i+2]!=b[2*i:2*i+2]: diff[i]+=1
        print("check diff vs fibrin-new",e,r,"links/tables/select pages",diff)
tot=[sum(v[i] for v in base.values()) for i in range(6)]
print("totals links n,b tables cells,b select hits,b",tot)
per={}
for col,name in ((1,"links"),(2,"tables"),(3,"select")):
    for e in E:
        per[(name,e)]=[sum(med(t[col] for t in v["t"]) for v in d["pages"].values())/1e6 for d in of("work","cc",e)]
        print(name,e,[round(x,1) for x in per[(name,e)]])
    for a,b in (("fibrin-new","fibrin-base"),("fibrin-new","scraper"),("fibrin-new","lexbor"),("fibrin-base","scraper")):
        print("  ratio",a,b,[round(x/y,3) for x,y in zip(per[(name,a)],per[(name,b)])])
    slot=[[u[f"work/cc/r{r}/{e}"]["started"][11:] for e in E] for r in range(3)]
for r in range(3):
    print("r",r,{e:(u[f"work/cc/r{r}/{e}"]["started"][11:],[round(x,1) for x in u[f"work/cc/r{r}/{e}"]["load"]]) for e in E})
folders={"cc-second":home/".cache/fibrin-cc2/data/utf8","fetched-pages":home/".cache/fibrin-claims/pages","whatwg-spec":home/".cache/fibrin-claims/pages"}
for c,f in folders.items():
    R={e:of("parse",c,e) for e in ["fibrin-new","lexbor","html5ever","scraper"]}
    pages=sorted(R["fibrin-new"][0]["pages"])
    sz={p:(f/f"{p}.html").stat().st_size for p in pages}
    T=sum(sz.values())
    sp={e:[T*1000/sum(med(d["pages"][p]["t"]) for p in pages) for d in R[e]] for e in R}
    pooled={e:T*1000/sum(med([x for d in R[e] for x in d["pages"][p]["t"]]) for p in pages) for e in R}
    print(c,len(pages),T,{e:[round(x) for x in v] for e,v in sp.items()},"failed",{e:[len(d['failed']) for d in R[e]] for e in R})
    print("  pooled ratio f/lex",pooled["fibrin-new"]/pooled["lexbor"],"per round",[round(a/b,2) for a,b in zip(sp["fibrin-new"],sp["lexbor"])])
    rat=[med(x for d in R["lexbor"] for x in d["pages"][p]["t"])/med(x for d in R["fibrin-new"] for x in d["pages"][p]["t"]) for p in pages]
    print("  per-page ratio median",med(rat),"min",min(rat),"max",max(rat), "geomean",st.geometric_mean(rat))
    if c=="fetched-pages":
        no=[p for p in pages if p!="spec"]
        x={e:sum(sz[p] for p in no)*1000/sum(med([x for d in R[e] for x in d["pages"][p]["t"]]) for p in no) for e in R}
        print("  without spec",{e:round(v) for e,v in x.items()},x["fibrin-new"]/x["lexbor"])
S=[u[f"start/r{r}"]["data"] for r in range(3)]
for n in S[0]:
    print(n,[round(med(v[2] for v in s[n].values())/1e6,3) for s in S])
for a,b in (("fibrin-new","lexbor"),("fibrin-021","lexbor")):
    for r,s in enumerate(S):
        rr=[s[a][p][2]/s[b][p][2] for p in s[a]]
        dd=[(s[a][p][2]-s[b][p][2])/1e3 for p in s[a]]
        q=st.quantiles(rr,n=10)
        print(a,b,"r",r,"paired median ratio",round(med(rr),3),"p10/p90",round(q[0],2),round(q[-1],2),"diff us",round(med(dd)),"ratio of med",round(med(v[2] for v in s[a].values())/med(v[2] for v in s[b].values()),3))
pages=list(S[0]["lexbor"])
sz={p:(home/f".cache/fibrin-cc/data/utf8/{p}.html").stat().st_size for p in pages}
o=sorted(pages,key=sz.get)
for k in range(4):
    g=o[k*50:(k+1)*50]
    print("size quartile",k,sz[g[0]],sz[g[-1]],{n:round(med(S[r][n][p][2] for r in range(3) for p in g)/1e6,3) for n in ("fibrin-new","lexbor")})
for n in ("fibrin-new","lexbor"):
    print(n,"first parse us",[round(med(v[0] for v in s[n].values())/1e3) for s in S])
