// self-play: play THREADS GAMES NODES TEMP(quarters) BOOKPLIES SEED [nodes for seat 1]
#include "search.h"
static atomic_int nextg;static int G,BP;static u64 L[2];static double TEMP;static u64 SEED;static pthread_mutex_t mu=PTHREAD_MUTEX_INITIALIZER;
static double rnd(u64*r){return (sm(r)>>11)*0x1p-53;}
static void*work(void*x){Srch*S=mk(21);int g;while((g=nextg++)<G){u64 r=SEED+g*7919ull;sm(&r);reset(&S->s);char o[2000];int n=0;int ply=0;
  while(!S->s.over){Sim*s=&S->s;uint8_t m[4];int k=gen(s,s->cp,m),mv;int p=s->cp;
    if(k==1)mv=m[0];
    else if(ply<BP){double w[4],best=-1e9,sum=0;for(int i=0;i<k;i++){Undo u;apply(s,m[i],&u);int d,b;double v;if(s->over)v=term(s);else{v=think(S,20000,60,&d,&b);}undo(s,&u);v=p?-v:v;w[i]=v;if(v>best)best=v;}
      for(int i=0;i<k;i++){w[i]=exp((w[i]-best)/TEMP);sum+=w[i];}double q=rnd(&r)*sum;mv=m[k-1];for(int i=0;i<k;i++){if(q<w[i]){mv=m[i];break;}q-=w[i];}}
    else{int d;if(L[0]!=L[1])memset(S->tt,0,(S->mask+1)*sizeof(TE)); // don't lend the weaker side the stronger one's analysis
      think(S,L[p],90,&d,&mv);}
    Undo u;apply(s,mv,&u);n+=sprintf(o+n,"%d%d ",mv/6,mv%6);ply++;}
  pthread_mutex_lock(&mu);printf("%d %d %d %d %d %s\n",S->s.win,S->s.sc[0],S->s.sc[1],S->s.why,ply,o);fflush(stdout);pthread_mutex_unlock(&mu);}
  return 0;}
int main(int c,char**v){init();int T=atoi(v[1]);G=atoi(v[2]);L[0]=L[1]=atoll(v[3]);TEMP=atof(v[4]);BP=atoi(v[5]);SEED=atoll(v[6]);if(c>7)L[1]=atoll(v[7]);pthread_t t[64];for(int i=0;i<T;i++)pthread_create(t+i,0,work,0);for(int i=0;i<T;i++)pthread_join(t[i],0);}
