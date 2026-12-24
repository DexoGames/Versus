// evaluates every opening position at a given ply: tree THREADS PLY DEPTH
#include "search.h"
typedef struct{uint8_t m[16];double v;int a,b;char pv[200];}P;static P ps[200000];static int np;static int PL,DP;static atomic_int nx;static pthread_mutex_t mu=PTHREAD_MUTEX_INITIALIZER;
static void en(Sim*s,uint8_t*m,int n){if(n==PL||s->over){memcpy(ps[np++].m,m,n);return;}uint8_t g[4];int k=gen(s,s->cp,g);for(int i=0;i<k;i++){Undo u;apply(s,g[i],&u);m[n]=g[i];en(s,m,n+1);undo(s,&u);}}
static void*work(void*x){Srch*S=mk(23);int i;while((i=nx++)<np){P*p=ps+i;memset(S->tt,0,(S->mask+1)*sizeof(TE));memset(S->hist,0,sizeof S->hist);reset(&S->s);Undo u;for(int j=0;j<PL;j++)apply(&S->s,p->m[j],&u);S->limit=1ull<<62;S->nodes=0;S->aborted=0;int v=0,w=0;for(int d=2;d<=DP;d+=2){w=v;v=srch(S,d,-INF,INF);if(abs(v)>=WIN){w=v;break;}}
  pthread_mutex_lock(&mu);for(int j=0;j<PL;j++)printf("%d%d ",p->m[j]/6,p->m[j]%6);printf("; %d %d ;",w,v);
  Sim s=S->s;for(int j=0;j<14&&!s.over;j++){TE*t=&S->tt[key(&s)&S->mask];if(t->k!=key(&s)||t->m==255)break;uint8_t g[4];int k=gen(&s,s.cp,g),ok=0;for(int q=0;q<k;q++)ok|=g[q]==t->m;if(!ok)break;printf(" %d%d",t->m/6,t->m%6);apply(&s,t->m,&u);}
  puts("");fflush(stdout);pthread_mutex_unlock(&mu);}return 0;}
int main(int c,char**v){init();int T=atoi(v[1]);PL=atoi(v[2]);DP=atoi(v[3]);Sim s;reset(&s);Undo u;apply(&s,DOT(4,0),&u);uint8_t m[16];m[0]=DOT(4,0);en(&s,m,1);fprintf(stderr,"%d positions\n",np);if(T==0)return 0;
 pthread_t t[64];for(int i=0;i<T;i++)pthread_create(t+i,0,work,0);for(int i=0;i<T;i++)pthread_join(t[i],0);}
