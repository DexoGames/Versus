// Lazy-SMP solver. usage: solve THREADS TTBITS SECONDS "x,y x,y ..."  -> score search then win proofs
#include "grid.h"
typedef struct{_Atomic u64 k,d;}SE; static SE*tt;static u64 mask;
static atomic_int stop; static atomic_ullong total;
typedef struct{Sim s;u64 n;int hist[2][D][D];u64 rng;int id;}T;
static inline u64 key(const Sim*s){u64 b=(u64)s->block*0x9E3779B97F4A7C15ull^(u64)(s->block>>64)*0xC2B2AE3D27D4EB4Full;return s->h^zT[s->cp*2+s->tc]^(b^(b>>29));}
static inline u64 pk(int v,int d,int f,int m){return (u64)(uint16_t)(int16_t)v|(u64)d<<16|(u64)f<<24|(u64)m<<32;}
static int srch(T*S,int dep,int a,int b){Sim*s=&S->s;
  if(s->over)return s->win==2?0:s->win==0?WIN:-WIN; if(dep<=0)return s->sc[0]-s->sc[1];
  if((++S->n&4095)==0&&stop)return 0;
  u64 k=key(s);SE*t=&tt[k&mask];int hm=255;u64 d0=atomic_load_explicit(&t->d,memory_order_relaxed),k0=atomic_load_explicit(&t->k,memory_order_relaxed);
  if((k0^d0)==k){int v=(int16_t)d0,d=d0>>16&255,f=d0>>24&255;hm=d0>>32&255;if(d>=dep||abs(v)>=WIN&&(f==0||(v>0?f==1:f==2))){if(f==0||(f==1&&v>=b)||(f==2&&v<=a))return v;}}
  uint8_t m[4];int n=gen(s,s->cp,m),mx=s->cp==0,fr=head(s,s->cp),p=s->cp,nd=dep-1;
  int sc[4];for(int i=0;i<n;i++){int d=m[i];sc[i]=d==hm?1<<30:(s->no[d][0]+s->no[d][1]?1<<20:0)+S->hist[p][fr][d];if(S->id&&d!=hm){S->rng^=S->rng<<13;S->rng^=S->rng>>7;S->rng^=S->rng<<17;if((S->rng&15)==0)sc[i]+=1<<21;}}
  int best=mx?-INF:INF,bm=255,oa=a,ob=b;
  for(int i=0;i<n;i++){int j=i;for(int q=i+1;q<n;q++)if(sc[q]>sc[j])j=q;int x=m[i];m[i]=m[j];m[j]=x;x=sc[i];sc[i]=sc[j];sc[j]=x;
    Undo u;apply(s,m[i],&u);int v;
    if(i==0||b-a==1)v=srch(S,nd,a,b);
    else if(mx){v=srch(S,nd,a,a+1);if(v>a&&v<b)v=srch(S,nd,v,b);}
    else{v=srch(S,nd,b-1,b);if(v<b&&v>a)v=srch(S,nd,a,v);}
    undo(s,&u);if(stop)return 0;
    if(mx){if(v>best){best=v;bm=m[i];}if(v>a)a=v;}else{if(v<best){best=v;bm=m[i];}if(v<b)b=v;}
    if(a>=b){int*h=&S->hist[p][fr][m[i]];*h+=dep*dep;if(*h>1<<18)for(int x=0;x<D;x++)for(int y=0;y<D;y++)S->hist[p][x][y]/=2;break;}}
  int f=best<=oa?2:best>=ob?1:0;u64 d=pk(best,dep,f,bm);atomic_store_explicit(&t->d,d,memory_order_relaxed);atomic_store_explicit(&t->k,k^d,memory_order_relaxed);
  return best;}
typedef struct{Sim root;int dep,a,b,v,done;pthread_mutex_t mu;}Job;static Job J;
static void*run(void*x){T*S=x;S->s=J.root;S->n=0;int v=srch(S,J.dep,J.a,J.b);pthread_mutex_lock(&J.mu);if(!stop){J.v=v;J.done=1;stop=1;}pthread_mutex_unlock(&J.mu);total+=S->n;return 0;}
static T*ts[64];static int NT;static struct timespec t0;static double now(){struct timespec b;clock_gettime(CLOCK_MONOTONIC,&b);return b.tv_sec-t0.tv_sec+(b.tv_nsec-t0.tv_nsec)/1e9;}
static double LIM;
static void*timer(void*x){while(!stop){struct timespec q={0,50000000};nanosleep(&q,0);if(now()>LIM){stop=2;}}return 0;}
static int psearch(int d,int a,int b,int*v){stop=0;J.dep=d;J.a=a;J.b=b;J.done=0;pthread_t t[64],tm;for(int i=0;i<NT;i++)pthread_create(t+i,0,run,ts[i]);pthread_create(&tm,0,timer,0);for(int i=0;i<NT;i++)pthread_join(t[i],0);stop=1;pthread_join(tm,0);*v=J.v;return J.done;}
static void pv(Sim s,char*o){*o=0;for(int i=0;i<60&&!s.over;i++){u64 k=key(&s);SE*t=&tt[k&mask];u64 d=t->d;if((t->k^d)!=k)break;int m=d>>32&255;uint8_t g[4];int n=gen(&s,s.cp,g),ok=0;for(int j=0;j<n;j++)ok|=g[j]==m;if(!ok)break;o+=sprintf(o,"%s%d%d",i&&s.tc==0?" | ":i?" ":"",m/6,m%6);Undo u;apply(&s,m,&u);}}
int main(int c,char**v){init();NT=atoi(v[1]);mask=(1ull<<atoi(v[2]))-1;LIM=atof(v[3]);tt=calloc(mask+1,sizeof(SE));pthread_mutex_init(&J.mu,0);
 for(int i=0;i<NT;i++){ts[i]=calloc(1,sizeof(T));ts[i]->id=i;ts[i]->rng=88172645463325252ull*(i+1);}
 Sim s;reset(&s);Undo u;for(char*t=c>4?strtok(v[4]," "):0;t;t=strtok(0," "))apply(&s,DOT(t[0]-'0',t[1]-'0'),&u);J.root=s;clock_gettime(CLOCK_MONOTONIC,&t0);
 char line[2000];
 for(int d=4;d<=120;d+=2){int x;if(!psearch(d,-INF,INF,&x))break;pv(s,line);printf("d%d score=%.2f t=%.1f n=%.0fM  %s\n",d,abs(x)>=WIN?x/200.0:x/4.0,now(),total/1e6,line);fflush(stdout);if(abs(x)>=WIN)break;
 }
 printf("END t=%.1f\n",now());}
