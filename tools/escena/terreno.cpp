// Las montañas: relieve inventado y gastado por la lluvia (erosión), sin copiar ningún sitio real.
// Mapa de alturas de N x N que cubre [-W/2, W/2] x [Y0, Y0+W] en metros, y malla repartida como la ve la cámara.
//   g++ -O3 -march=native -ffast-math -pthread terreno.cpp -o terreno
//   ./terreno semilla gotas alturas.f32 malla.f32 [escala altura punta [columnas filas]]
#include <cstdio>
#include <cmath>
#include <vector>
#include <random>
#include <algorithm>
#include <thread>
using namespace std; typedef float F;
static const int N = 2048; static const F W = 30000, Y0 = 6000; static F ESC=7000, ALT=3300, EXPO=1.45f;
static unsigned h2(int x, int y, unsigned s){ unsigned h = x*374761393u + y*668265263u + s*2246822519u; h = (h^(h>>13))*1274126177u; return h^(h>>16); }
static F grad(int ix,int iy,F dx,F dy,unsigned s){ F a = (h2(ix,iy,s)&65535)/65536.f*6.2831853f; return cos(a)*dx+sin(a)*dy; }
static F q(F t){ return t*t*t*(t*(t*6-15)+10); }
static F noise(F x,F y,unsigned s){ int ix=floor(x),iy=floor(y); F fx=x-ix,fy=y-iy; F a=grad(ix,iy,fx,fy,s),b=grad(ix+1,iy,fx-1,fy,s),c=grad(ix,iy+1,fx,fy-1,s),d=grad(ix+1,iy+1,fx-1,fy-1,s); F u=q(fx),v=q(fy); return (a+(b-a)*u+((c+(d-c)*u)-(a+(b-a)*u))*v)*1.5f; }
static F ridged(F x,F y,int o,unsigned s){ F sum=0,amp=.5f,w=1,f=1; for(int i=0;i<o;i++){ F n=1-fabs(noise(x*f,y*f,s+i)); n*=n; n*=w; w=min(1.f,max(0.f,n*2.f)); sum+=n*amp; amp*=.5f; f*=2.03f; } return sum; }
static F fbm(F x,F y,int o,unsigned s){ F sum=0,amp=.5f,f=1; for(int i=0;i<o;i++){ sum+=noise(x*f,y*f,s+i)*amp; amp*=.5f; f*=2.01f; } return sum; }
static F ss(F a,F b,F x){ F t=min(1.f,max(0.f,(x-a)/(b-a))); return t*t*(3-2*t); }
int main(int argc,char**argv){
  unsigned seed = argc>1?atoi(argv[1]):7; long drops = argc>2?atol(argv[2]):3000000; const char* out = argc>3?argv[3]:"alturas.f32"; if(argc>5)ESC=atof(argv[5]); if(argc>6)ALT=atof(argv[6]); if(argc>7)EXPO=atof(argv[7]);
  vector<F> H(N*N); F cell=W/N;
  auto fill=[&](int a,int b){ for(int j=a;j<b;j++)for(int i=0;i<N;i++){ F x=(i+.5f)*cell-W/2,y=Y0+(j+.5f)*cell; F X=x/ESC,Y=y/ESC; F wx=fbm(X*1.1f+5,Y*1.1f,4,seed+50)*.26f, wy=fbm(X*1.1f,Y*1.1f+9,4,seed+60)*.26f;
      F r=ridged(X+wx,Y+wy,9,seed); F big=.5f+.5f*fbm(X*.35f+3,Y*.35f,3,seed+90)*1.6f;
      F az=atan2(x,y); // valle abierto en el centro, cumbres a los lados
      F side=ss(.02f,.42f,fabs(az+.03f)); F depth=ss(Y0+200,Y0+4200,y); F far_=ss(9000,20000,y);
      F lift=(.30f+.80f*side)*(1-.25f*far_)+.30f*far_*(1-side);
      F h=pow(r,EXPO)*ALT*lift*(.55f+.6f*big)*depth; h+=fbm(X*3,Y*3,5,seed+33)*120*depth; H[j*N+i]=max(h-60,-60.f); } };
  vector<thread> th; int nt=4; for(int t=0;t<nt;t++) th.emplace_back(fill,t*N/nt,(t+1)*N/nt); for(auto&t:th)t.join();
  // Erosión por gotas de agua
  mt19937 rng(seed); uniform_real_distribution<F> U(1,N-3); const F inertia=.06f,cap=5.f,ev=.012f,dep=.28f,ero=.34f,gmin=.01f; const int R=3; vector<F> kw; vector<int> kd; F ks=0;
  for(int dy=-R;dy<=R;dy++)for(int dx=-R;dx<=R;dx++){ F d=sqrt((F)dx*dx+dy*dy); if(d<R){ kw.push_back(1-d/R); kd.push_back(dy*N+dx); ks+=1-d/R; } } for(auto&k:kw)k/=ks;
  F s=1.f/cell; for(auto&h:H)h*=s; // trabaja en unidades de celda
  for(long n=0;n<drops;n++){ F x=U(rng),y=U(rng),dx=0,dy=0,v=1,w=1,sed=0; for(int it=0;it<90;it++){ int ix=x,iy=y; F fx=x-ix,fy=y-iy; int k=iy*N+ix; F a=H[k],b=H[k+1],c=H[k+N],d=H[k+N+1]; F gx=(b-a)*(1-fy)+(d-c)*fy,gy=(c-a)*(1-fx)+(d-b)*fx; F h=a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+d*fx*fy;
      dx=dx*inertia-gx*(1-inertia); dy=dy*inertia-gy*(1-inertia); F l=sqrt(dx*dx+dy*dy); if(l<1e-6f)break; dx/=l;dy/=l; F nx=x+dx,ny=y+dy; if(nx<R+1||ny<R+1||nx>=N-R-2||ny>=N-R-2)break;
      int jx=nx,jy=ny; F gx2=nx-jx,gy2=ny-jy; int m=jy*N+jx; F h2_=H[m]*(1-gx2)*(1-gy2)+H[m+1]*gx2*(1-gy2)+H[m+N]*(1-gx2)*gy2+H[m+N+1]*gx2*gy2; F dh=h2_-h; F C=max(-dh,gmin)*v*w*cap;
      if(sed>C||dh>0){ F q_=dh>0?min(dh,sed):(sed-C)*dep; sed-=q_; H[k]+=q_*(1-fx)*(1-fy);H[k+1]+=q_*fx*(1-fy);H[k+N]+=q_*(1-fx)*fy;H[k+N+1]+=q_*fx*fy; }
      else { F q_=min((C-sed)*ero,-dh); for(size_t z=0;z<kw.size();z++)H[k+kd[z]]-=q_*kw[z]; sed+=q_; }
      v=sqrt(max(0.f,v*v-dh*4.f)); v=min(v,6.f); w*=1-ev; x=nx;y=ny; } }
  for(auto&h:H)h*=cell; 
  if(argc>4){ // malla repartida como la ve la cámara: columnas en tangente, filas en distancia logarítmica, con detalle de roca
    const int C=argc>8?atoi(argv[8]):3400,Rw=argc>9?atoi(argv[9]):1500; const F T=.97f,D0=6050,D1=35600; vector<F> V((size_t)C*Rw*3);
    auto at=[&](F gx,F gy){ gx=min(max(gx,1.f),N-3.f); gy=min(max(gy,1.f),N-3.f); int i=gx,j=gy; F u=gx-i,v=gy-j; auto cr=[](F a,F b,F c,F d,F t){ return b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))); }; F r[4]; for(int k=0;k<4;k++){ const F*p=&H[(j-1+k)*N+i-1]; r[k]=cr(p[0],p[1],p[2],p[3],u); } return cr(r[0],r[1],r[2],r[3],v); };
    auto go=[&](int a,int b){ for(int j=a;j<b;j++){ F y=D0*pow(D1/D0,(F)j/(Rw-1)); for(int i=0;i<C;i++){ F x=y*(-T+2*T*i/(C-1)); F gx=(x+W/2)/cell-.5f,gy=(y-Y0)/cell-.5f; F h=at(gx,gy); F sx=(at(gx+1,gy)-at(gx-1,gy))/(2*cell),sy=(at(gx,gy+1)-at(gx,gy-1))/(2*cell); F sl=min(1.6f,sqrt(sx*sx+sy*sy)); F k=ss(.35f,1.1f,sl);
        F d=(ridged(x/170,y/170,5,seed+200)-.45f)*(2.5+34*k)+(ridged(x/46,y/46,3,seed+300)-.45f)*(.4+8*k); F shore=ss(0,60,h); h+=d*shore; F*p=&V[((size_t)j*C+i)*3]; p[0]=x;p[1]=y;p[2]=h; } } };
    vector<thread> t2; for(int t=0;t<4;t++) t2.emplace_back(go,t*Rw/4,(t+1)*Rw/4); for(auto&t:t2)t.join(); FILE*g=fopen(argv[4],"wb"); fwrite(V.data(),4,V.size(),g); fclose(g); }
  F mx=*max_element(H.begin(),H.end()); FILE*f=fopen(out,"wb"); fwrite(H.data(),4,N*(size_t)N,f); fclose(f); printf("max %.0f m\n",mx); }
