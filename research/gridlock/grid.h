// Fast 6x6 two-player Gridlock: exact port of src/games/gridlock/sim.ts
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <time.h>
typedef unsigned __int128 u128; typedef uint64_t u64;
#define N 6
#define D 36
#define INF 100000
#define WIN 20000
#define DOT(x,y) ((x)*N+(y))
static int NE; static int eid[D][D]; static int ea[128],eb[128];
static int nO[D],nG[D]; static uint8_t adjO[D][4],adjG[D][4],eO[D][4],eG[D][4];
static u128 togQ[128], togM[128], onM[128];
static int crs[D][D];
static u64 zE[128],zH[2][D],zQ[2][100],zT[4];
#define BIT(i) ((u128)1<<(i))
static inline int pop(u128 v){return __builtin_popcountll((u64)v)+__builtin_popcountll((u64)(v>>64));}
static u64 sm(u64*s){u64 z=(*s+=0x9E3779B97F4A7C15ull);z=(z^(z>>30))*0xBF58476D1CE4E5B9ull;z=(z^(z>>27))*0x94D049BB133111EBull;return z^(z>>31);}
static int raycross(double px,double py,double ax,double ay,double bx,double by){
  double x1=ax,y1=ay,x2=bx,y2=by; if(ay>by){x1=bx;y1=by;x2=ax;y2=ay;}
  if(py==y1||py==y2)py+=0.0001;
  if(py<y1||py>y2||px>fmax(x1,x2))return 0;
  if(px<fmin(x1,x2))return 1;
  double s=(x2-x1)/(y2-y1); return px<x1+(py-y1)*s;
}
static void init(void){
  static const int o[4][2]={{1,0},{-1,0},{0,1},{0,-1}},g[4][2]={{1,1},{1,-1},{-1,1},{-1,-1}};
  memset(eid,-1,sizeof eid);
  for(int x=0;x<N;x++)for(int y=0;y<N;y++){int d=DOT(x,y);
    for(int pass=0;pass<2;pass++)for(int k=0;k<4;k++){const int*q=pass?g[k]:o[k];int nx=x+q[0],ny=y+q[1];
      if(nx<0||ny<0||nx>=N||ny>=N)continue;int e=DOT(nx,ny);
      if(eid[d][e]<0){eid[d][e]=eid[e][d]=NE;ea[NE]=d;eb[NE]=e;NE++;}
      if(pass){adjG[d][nG[d]]=e;eG[d][nG[d]++]=eid[d][e];}else{adjO[d][nO[d]]=e;eO[d][nO[d]++]=eid[d][e];}}}
  static const double qo[4][2]={{.25,.5},{.75,.5},{.5,.25},{.5,.75}};
  for(int e=0;e<NE;e++){double ax=ea[e]/N,ay=ea[e]%N,bx=eb[e]/N,by=eb[e]%N;
    for(int c=0;c<25;c++)for(int k=0;k<4;k++){double px=c%5+qo[k][0],py=c/5+qo[k][1];
      if((ay<py&&by>=py)||(by<py&&ay>=py)) if(ax+(py-ay)/(by-ay)*(bx-ax)<px) togQ[e]|=BIT(c*4+k);}
    for(int m=0;m<NE;m++){double px=(ea[m]/N+eb[m]/N)/2.0,py=(ea[m]%N+eb[m]%N)/2.0;
      if(px>=fmin(ax,bx)&&px<=fmax(ax,bx)&&py>=fmin(ay,by)&&py<=fmax(ay,by)&&fabs((py-ay)*(bx-ax)-(px-ax)*(by-ay))<1e-9)onM[e]|=BIT(m);
      if(raycross(px,py,ax,ay,bx,by))togM[e]|=BIT(m);}}
  for(int a=0;a<D;a++)for(int b=0;b<D;b++)crs[a][b]=(a/N+b/N)*(a%N-b%N);
  u64 s=12345;for(int i=0;i<128;i++)zE[i]=sm(&s);for(int p=0;p<2;p++){for(int i=0;i<D;i++)zH[p][i]=sm(&s);for(int i=0;i<100;i++)zQ[p][i]=sm(&s);}for(int i=0;i<4;i++)zT[i]=sm(&s);
}
typedef struct{ uint8_t ch[2][120]; int len[2]; uint8_t occ[D][2][8]; uint8_t no[D][2];
  u128 edges,block,own[2]; int sc[2],regs[2],areas; int cp,tc,over,win/*0,1,2=draw*/,why/*1 lead 2 full 3 stuck*/; u64 h; } Sim;
typedef struct{ u128 block,claimed; u64 h; int cp,tc,edge,cap; } Undo;
static void reset(Sim*s){memset(s,0,sizeof*s);s->ch[0][0]=DOT(5,0);s->ch[1][0]=DOT(0,5);s->len[0]=s->len[1]=1;
  s->occ[DOT(5,0)][0][0]=0;s->no[DOT(5,0)][0]=1;s->occ[DOT(0,5)][1][0]=0;s->no[DOT(0,5)][1]=1;s->tc=1;s->win=-1;s->h=zH[0][DOT(5,0)]^zH[1][DOT(0,5)];}
static inline int head(const Sim*s,int p){return s->ch[p][s->len[p]-1];}
static inline int gen(const Sim*s,int p,uint8_t*to){int d=head(s,p),n=0;
  for(int i=0;i<nO[d];i++)if(!(s->edges>>eO[d][i]&1))to[n++]=adjO[d][i];
  if(n)return n;
  for(int i=0;i<nG[d];i++)if(!(s->edges>>eG[d][i]&1))to[n++]=adjG[d][i];
  return n;}
static inline int can(const Sim*s,int p){uint8_t t[4];return gen(s,p,t)>0;}
typedef struct{u64 mask;int par,area;uint8_t dot,p,i,dep;}BN;
// returns 1 and fills quarter mask + block mask if a loop closes
static int enclose(Sim*s,int p,int e,u128*Q,u128*M){
  if(s->block>>e&1)return 0;
  BN q[260];int qn=0;u128 vis[2]={0,0};int si=s->len[p]-1,st=s->ch[p][si];
  q[qn++]=(BN){1ull<<st,-1,0,st,p,si,1};vis[p]|=BIT(si);int best=1<<30,bi=-1;
  for(int qi=0;qi<qn;qi++){BN nd=q[qi];
    for(int k=-1;k<=1;k+=2){int ni=nd.i+k;if(ni<0||ni>=s->len[nd.p]||(vis[nd.p]>>ni&1))continue;
      vis[nd.p]|=BIT(ni);int d=s->ch[nd.p][ni];
      if(d==st&&nd.dep>2){int a=abs(nd.area+crs[nd.dot][st]);if(a<best){best=a;bi=qi;}continue;}
      if(nd.mask>>d&1)continue;
      BN x={nd.mask|1ull<<d,qi,nd.area+crs[nd.dot][d],d,0,0,nd.dep+1};
      for(int p2=0;p2<2;p2++)for(int j=0;j<s->no[d][p2];j++){int i2=s->occ[d][p2][j];
        if((p2==nd.p&&i2==ni)||(vis[p2]>>i2&1))continue;vis[p2]|=BIT(i2);x.p=p2;x.i=i2;q[qn++]=x;}
      x.p=nd.p;x.i=ni;q[qn++]=x;}}
  if(bi<0)return 0;
  u128 tq=0,tm=0,on=0;int prev=st;
  for(int i=bi;i>=0;i=q[i].par){int f=eid[prev][q[i].dot];if(prev!=q[i].dot){tq^=togQ[f];tm^=togM[f];on|=onM[f];}prev=q[i].dot;}
  *Q=tq;*M=tm&~on;return 1;}
static void apply(Sim*s,int to,Undo*u){int p=s->cp,fr=head(s,p),e=eid[fr][to];
  u->block=s->block;u->claimed=0;u->h=s->h;u->cp=p;u->tc=s->tc;u->edge=e;u->cap=0;
  int i=s->len[p]++;s->ch[p][i]=to;s->occ[to][p][s->no[to][p]++]=i;s->edges|=BIT(e);
  s->h^=zE[e]^zH[p][fr]^zH[p][to];
  if(s->no[to][0]+s->no[to][1]>1){u128 Q,M;if(enclose(s,p,e,&Q,&M)){Q&=~(s->own[0]|s->own[1]);u->cap=1;u->claimed=Q;s->own[p]|=Q;s->block|=M;s->sc[p]+=pop(Q);s->regs[p]++;s->areas++;
    for(u128 q=Q;q;){int b=(u64)q?__builtin_ctzll((u64)q):64+__builtin_ctzll((u64)(q>>64));s->h^=zQ[p][b];q&=q-1;}}}
  int un=100-s->sc[0]-s->sc[1];int w=-1;
  if(!un)w=s->sc[0]==s->sc[1]?2:s->sc[0]<s->sc[1];
  else if(s->sc[0]>un+s->sc[1])w=0;else if(s->sc[1]>un+s->sc[0])w=1;
  if(w>=0){s->over=1;s->win=w;s->why=un?1:2;return;}
  int l=0;do{s->tc^=1;if(!s->tc)s->cp^=1;if(++l>5){s->over=1;s->why=3;s->win=s->sc[0]==s->sc[1]?2:s->sc[0]<s->sc[1];return;}}while(!can(s,s->cp));
}
static void undo(Sim*s,const Undo*u){int p=u->cp;int to=s->ch[p][--s->len[p]];s->no[to][p]--;s->edges&=~BIT(u->edge);
  if(u->cap){s->own[p]&=~u->claimed;s->sc[p]-=pop(u->claimed);s->regs[p]--;s->areas--;}
  s->block=u->block;s->h=u->h;s->cp=u->cp;s->tc=u->tc;s->over=0;s->win=-1;s->why=0;}
