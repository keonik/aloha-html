import gzip,json,sys,statistics as st
med=st.median
u=json.load(gzip.open(sys.argv[1]))["units"]
F=u["work/cc/r0/fibrin-new"]["data"]["pages"]; S=u["work/cc/r0/scraper"]["data"]["pages"]
tf=[sum(v["check"][i] for v in F.values()) for i in range(6)]
ts=[sum(v["check"][i] for v in S.values()) for i in range(6)]
print("fibrin",tf);print("scraper",ts)
for k,n in enumerate(["links","tables","select"]):
    d=[p for p in F if F[p]["check"][2*k:2*k+2]!=S[p]["check"][2*k:2*k+2]]
    more=sum(S[p]["check"][2*k]>F[p]["check"][2*k] for p in d); less=sum(S[p]["check"][2*k]<F[p]["check"][2*k] for p in d)
    print(n,len(d),"scraper more count",more,"fewer",less,"same count diff bytes",len(d)-more-less, d[:6], [(F[p]["check"][2*k:2*k+2],S[p]["check"][2*k:2*k+2]) for p in d[:4]])
    same=[p for p in F if p not in set(d)]
    for r in range(3):
        a=u[f"work/cc/r{r}/fibrin-new"]["data"]["pages"];b=u[f"work/cc/r{r}/scraper"]["data"]["pages"]
        x=sum(med(t[k+1] for t in a[p]["t"]) for p in same);y=sum(med(t[k+1] for t in b[p]["t"]) for p in same)
        print("   equal-result pages only r",r,"ratio",round(x/y,3),len(same))
