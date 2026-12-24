import sys,collections as C
def load(f='sp.txt'):
    G=[]
    for l in open(f):
        w=l.split()
        if len(w)<8 or len(w)!=5+int(w[4]):continue
        G.append((int(w[0]),int(w[1]),int(w[2]),int(w[3]),[(int(m[0]),int(m[1])) for m in w[5:]]))
    return G
def split(mv):
    # chains from strict alternation in the opening (1,2,2,...); only valid early
    ch=[[(5,0)],[(0,5)]];p=0;k=1
    for m in mv[:23]:
        ch[p].append(m);k+=1
        if k==2:k=0;p^=1
    return ch
def canon(ch):
    c=ch[0];ex=1 if c[0]==0 else -1;ey=1 if c[1]==0 else -1
    s=[((b[0]-a[0])*ex,(b[1]-a[1])*ey) for a,b in zip(ch,ch[1:])]
    ax='x'
    if s and s[0][0]==0:s=[(b,a) for a,b in s];ax='y'
    return ''.join({(1,0):'F',(0,1):'U',(-1,0):'B',(0,-1):'D'}.get(t,'*') for t in s),ax
class R:
    def __init__(s):s.n=s.w=s.d=0;s.m=0
    def add(s,r,m):s.n+=1;s.w+=r==1;s.d+=r==.5;s.m+=m
    def __str__(s):return f'n={s.n:5d} score={100*(s.w+.5*s.d)/s.n:5.1f}% margin={s.m/s.n:+.2f}'
def rows(G):
    for w,a,b,why,mv in G:
        ch=split(mv);c=[canon(x) for x in ch];same=c[0][1]==c[1][1]
        r=.5 if w==2 else 1-w
        yield r,(a-b)/4,c[0][0],c[1][0],same
if __name__=='__main__':
    G=load(sys.argv[1] if len(sys.argv)>1 else 'sp.txt');n=len(G);print(n,'games')
    c=C.Counter(g[0] for g in G);print('P0/P1/draw',c[0]/n,c[1]/n,c[2]/n,'why',C.Counter(g[3] for g in G),'plies',sum(len(g[4]) for g in G)/n)
    X=list(rows(G))
    for L in (2,3,4):
        for p in (0,1):
            T=C.defaultdict(R)
            for r,m,a,b,s in X:T[(a,b)[p][:L]].add(r if p==0 else 1-r,m if p==0 else -m)
            print(f'-- P{p} first {L}');[print('  ',k,v) for k,v in sorted(T.items(),key=lambda t:-t[1].n) if v.n>=n/400]
    T=C.defaultdict(R)
    for r,m,a,b,s in X:T[a[:3],b[:3],'same' if s else 'cross'].add(r,m)
    print('-- matchups (P0 view)');[print('  ',*k,v) for k,v in sorted(T.items(),key=lambda t:-t[1].n)[:50]]
