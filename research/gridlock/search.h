#include "grid.h"
typedef struct{u64 k;int16_t v;int8_t d;uint8_t f,m;}TE; // f:0 exact 1 lower 2 upper
typedef struct{Sim s;TE*tt;u64 mask,nodes,limit;int stop;int hist[2][D][D];int aborted;}Srch;
static Srch*mk(int bits){Srch*S=calloc(1,sizeof*S);S->mask=(1ull<<bits)-1;S->tt=calloc(S->mask+1,sizeof(TE));return S;}
static inline u64 key(const Sim*s){return s->h^zT[s->cp*2+s->tc];}
static int leaf(const Sim*s){return s->sc[0]-s->sc[1];} // quarters, P0 view
// value in quarters from P0's view; wins = +-(WIN+margin) 
static int term(const Sim*s){return s->win==2?0:s->win==0?WIN:-WIN;}
static int srch(Srch*S,int dep,int a,int b){
  Sim*s=&S->s; if(s->over)return term(s); if(dep<=0)return leaf(s);
  if(++S->nodes>S->limit){S->aborted=1;return 0;}
  u64 k=key(s);TE*t=&S->tt[k&S->mask];int hm=255;
  if(t->k==k){hm=t->m;if(t->d>=dep||abs(t->v)>=WIN){if(t->f==0)return t->v;if(t->f==1&&t->v>=b)return t->v;if(t->f==2&&t->v<=a)return t->v;}}
  uint8_t m[4];int n=gen(s,s->cp,m),mx=s->cp==0,fr=head(s,s->cp),p=s->cp;
  // forced move extension
  int nd=n==1?dep:dep-1; if(n==1&&s->len[0]+s->len[1]>118)nd=dep-1;
  int sc[4];for(int i=0;i<n;i++){int d=m[i];sc[i]=d==hm?1<<30:(s->no[d][0]+s->no[d][1]?1<<20:0)+S->hist[p][fr][d];}
  int best=mx?-INF:INF,bm=255,oa=a,ob=b;
  for(int i=0;i<n;i++){int j=i;for(int q=i+1;q<n;q++)if(sc[q]>sc[j])j=q;int tm=m[i];m[i]=m[j];m[j]=tm;tm=sc[i];sc[i]=sc[j];sc[j]=tm;
    Undo u;apply(s,m[i],&u);int v;
    if(i==0)v=srch(S,nd,a,b);
    else if(mx){v=srch(S,nd,a,a+1);if(v>a&&v<b)v=srch(S,nd,v,b);}
    else{v=srch(S,nd,b-1,b);if(v<b&&v>a)v=srch(S,nd,a,v);}
    undo(s,&u);if(S->aborted)return 0;
    if(mx){if(v>best){best=v;bm=m[i];}if(v>a)a=v;}else{if(v<best){best=v;bm=m[i];}if(v<b)b=v;}
    if(a>=b){S->hist[p][fr][m[i]]+=dep*dep;if(S->hist[p][fr][m[i]]>1<<18)for(int x=0;x<D;x++)for(int y=0;y<D;y++)S->hist[p][x][y]/=2;break;}}
  if(t->k!=k||t->d<=dep||1){*t=(TE){k,best,dep>127?127:dep,best<=oa?2:best>=ob?1:0,bm};}
  return best;}
// iterative deepening under a node limit; returns value, fills depth reached and best move
static int think(Srch*S,u64 limit,int maxd,int*depth,int*bm){
  S->nodes=0;S->limit=limit;S->aborted=0;int v=0;*depth=0;uint8_t m[4];gen(&S->s,S->s.cp,m);*bm=m[0];
  for(int d=2;d<=maxd;d+=2){int x=srch(S,d,-INF,INF);if(S->aborted)break;v=x;*depth=d;
    TE*t=&S->tt[key(&S->s)&S->mask];if(t->k==key(&S->s)&&t->m!=255&&!(abs(v)>=WIN&&(v>0)!=(S->s.cp==0)&&d>2))*bm=t->m;
    if(abs(v)>=WIN)break;}
  return v;}
