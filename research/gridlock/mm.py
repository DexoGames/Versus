from an import canon
import collections as C
V={}
for l in open('tree11.txt'):
    if ';' not in l:continue
    a,b,_=l.split(';',2);w,v=map(int,b.split());cl=lambda x:max(-60,min(60,x));V[tuple(a.split())]=(cl(w)+cl(v))/8
who=[0]+[1,1,0,0]*3
lev={11:V}
for L in range(10,0,-1):
    U=C.defaultdict(list)
    for k,v in lev[L+1].items():U[k[:L]].append(v)
    lev[L]={k:(min if who[L] else max)(v) for k,v in U.items()}
def ch(k):
    c=[[(5,0)],[(0,5)]]
    for i,m in enumerate(k):c[who[i]].append((int(m[0]),int(m[1])))
    return [canon(x) for x in c]
def nm(k):
    a,b=ch(k);return a[0],b[0],('same' if a[1]==b[1] else 'cross') if b[0] else ''
def table(L,filt=None):
    return sorted(((v,)+nm(k)+(k,) for k,v in lev[L].items()),reverse=True)
def pv(k):
    k=tuple(k)
    while len(k)<11:
        o=[(v,q) for q,v in lev[len(k)+1].items() if q[:len(k)]==k];k=(min if who[len(k)] else max)(o)[1]
    return ' '.join(k),nm(k)
if __name__=='__main__':
    print('start',lev[1]);
    print('after P1 turn 1');[print('  %+.2f'%v,a,b,s,pv(k)) for v,a,b,s,k in table(3)]
    print('after P0 turn 2 (P0 3, P1 2)');[print('  %+.2f'%v,a,b,s,pv(k)[1]) for v,a,b,s,k in table(5)]
    # stem-vs-stem: P0's first 5 best value per line given best P1
    print('after P1 turn 2 (P0 3, P1 4)')
    rows=table(7);best=lev[5]
    for v,a,b,s,k in rows:
        d=v-lev[5][k[:5]];
        if d<=1.01: print('  %+.2f %s %s %s  loss vs best reply %.2f'%(v,a,b,s,d))
