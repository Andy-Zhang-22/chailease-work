/*
 * 三格海濱大道的高畫質分層畫面（版本 657）。只在開發環境用無頭瀏覽器算一次（tools/real-art/build-pano.js），
 * 結果是 assets/img/real/pano/ 底下的 webp，網站只是把幾層圖疊起來（street-film.js），執行時不用算 3D。
 *
 * 每一層各自是一台「推掃式」相機：上下照真的透視（地平線、地面越遠越扁），左右照那一層的距離換算，
 * 所以中景、近景可以左右無縫重複（任何寬度的螢幕都鋪得滿），滑鼠一動各層移動的量不一樣＝視差。
 *   back：天空、太陽、雲、遠方的城市天際線與島、海（不重複，cover 鋪滿）
 *   mid ：沙灘、浪花線、欄杆、路燈、一排棕櫚（重複）
 *   near：人行道、路緣、柏油路（重複）
 *   hero：靠近鏡頭的一棵大棕櫚（單棵、透明底，網站上放幾棵、各自微微擺動）
 *   car ：超跑側面（透明底，網站上偶爾開過去）
 * tod：0＝午後金色陽光、1＝黃昏、2＝夜晚（深藍不是黑）。
 * 每個像素 16 個次像素取樣，邊緣沒有鋸齒。
 */
(() => {
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float LAYER; uniform float TOD; uniform float PX; uniform float SEED; uniform float SPP; uniform float GROW;
const float PI=3.14159265, TAU=6.28318531;
const float K=.78;          // 一張圖的高＝0.78 弧度（約 45 度）
const float HOR=.52;        // 地平線在圖高 52% 的位置
const float CAMY=2.4, CAMZ=7.5;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
// x 方向每 PX 公尺接得起來的雜訊（f＝每公尺幾格）
float pn(vec2 p,float N){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=h2(vec2(mod(i.x,N),i.y)),b=h2(vec2(mod(i.x+1.,N),i.y)),c=h2(vec2(mod(i.x,N),i.y+1.)),d=h2(vec2(mod(i.x+1.,N),i.y+1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float wn(vec2 xz,float f){float N=max(1.,floor(PX*f+.5));return pn(vec2(xz.x*N/PX,xz.y*f),N);}
float wf(vec2 xz,float f){float N=max(1.,floor(PX*f+.5));vec2 p=vec2(xz.x*N/PX,xz.y*f);float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*pn(p,N);p*=2.;p.y+=3.7;N*=2.;a*=.5;}return s;}
float sdCapT(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r0,r1,h);}

// ───── 時段 ─────
vec3 SUN; vec3 SUNC; vec3 AMB; float NIGHT; float SUNAZ; float SUNEL;
void setTime(){
  float d=TOD;
  SUNAZ=mix(.36,.30,clamp(d,0.,1.)); SUNEL=mix(.20,.012,clamp(d,0.,1.));
  NIGHT=clamp(d-1.,0.,1.);
  if(NIGHT>0.){ SUNAZ=-.62; SUNEL=.13; }   // 夜晚：月亮在左邊、剛升上海面（版本 703：原本高到畫面外，海上只有倒影看不到月亮）
  SUN=normalize(vec3(sin(SUNAZ)*cos(SUNEL),sin(SUNEL),-cos(SUNAZ)*cos(SUNEL)));
  SUNC=mix(vec3(1.,.78,.54)*3.3,vec3(1.,.55,.26)*2.6,clamp(d,0.,1.));
  AMB=mix(vec3(.46,.52,.72),vec3(.50,.36,.46),clamp(d,0.,1.));
  if(NIGHT>0.){ SUNC=vec3(.55,.62,.9)*.55; AMB=vec3(.16,.17,.34); }
}

// ───── 天空（方向 → 顏色）─────
vec3 skyCol(vec3 rd,bool disk){
  float y=max(rd.y,0.); float sd=dot(rd,SUN); float d=clamp(TOD,0.,1.);
  vec3 top=mix(vec3(.10,.28,.66),vec3(.20,.17,.46),d), mid=mix(vec3(.34,.54,.86),vec3(.84,.40,.42),d), hor=mix(vec3(.96,.80,.64),vec3(1.,.58,.24),d);
  if(NIGHT>0.){ top=vec3(.05,.07,.22); mid=vec3(.12,.13,.36); hor=vec3(.36,.26,.46); }
  vec3 c=mix(hor,mid,smoothstep(0.,.16,y)); c=mix(c,top,smoothstep(.10,.55,y));
  float glow=NIGHT>0.?.15:1.;
  c+=SUNC*.06*pow(max(sd,0.),4.)*glow;
  c+=SUNC*.16*pow(max(sd,0.),30.)*glow;
  c+=SUNC*.5*pow(max(sd,0.),300.)*glow;
  if(disk){
    float ds=smoothstep(.99965,.99985,sd);
    if(NIGHT>0.){ c=mix(c,vec3(1.,.98,.9)*1.3*(.85+.15*fbm(rd.xy*900.)),ds); c+=vec3(.6,.65,.9)*.12*pow(max(sd,0.),600.); }
    else c+=vec3(1.,.92,.75)*ds*5.;
  }
  // 雲：卷積雲＋低層積雲，向陽那面金色、背陽紫灰
  if(rd.y>0.){
    vec2 cp=vec2(atan(rd.x,-rd.z)*3.2,1./(rd.y+.05))*vec2(1.,.55)+vec2(SEED,0.);
    float c1=fbm(cp*vec2(1.1,2.2)+vec2(4.,1.));
    float m1=smoothstep(.50,.80,c1)*smoothstep(.0,.08,rd.y)*(1.-smoothstep(.28,.5,rd.y));
    float c2=fbm(cp*vec2(3.5,1.2)+vec2(9.,3.)+c1*.6);
    float m2=smoothstep(.56,.84,c2)*smoothstep(.06,.2,rd.y)*.65;
    float lit=clamp(fbm(cp*vec2(1.1,2.2)+vec2(4.4,.85))-c1+.55,0.,1.);
    float sl=pow(max(sd,0.),6.);
    vec3 dark=mix(vec3(.55,.55,.70),vec3(.48,.34,.50),d), bright=mix(vec3(1.,.95,.88),vec3(1.,.70,.48),d);
    if(NIGHT>0.){ dark=vec3(.10,.11,.26); bright=vec3(.30,.31,.50); }
    vec3 cs=mix(dark,bright,lit)+SUNC*.18*sl*lit*glow;
    c=mix(c,cs,m1*.92); c=mix(c,mix(dark,bright,.6+.4*lit),m2*.55);
  }
  if(NIGHT>0.&&rd.y>0.){ float st=step(.9965,h2(floor(rd.xy*vec2(900.,900.))))*smoothstep(.05,.3,rd.y); c+=vec3(.9,.9,1.)*st*.8; }
  return c;
}

// ───── 背景：遠方天際線、島、海 ─────
// 天際線：左邊海灣對岸，幾十棟玻璃大樓（方位角 → 樓高），有窗格、頂樓、霧
float gEl=0.;
float bldH(float i){ float r=h1(i*1.7+.3); return .016+.050*r*r+.016*h1(i+9.); }
// 版本 699（使用者 2026/12/27「大樓的圖怎麼做的那麼差」）：原本一排一樣寬的方塊。改成前後兩排（後排矮、霧濃），
// 每棟寬窄不同、上面有退縮的塔樓、少數有尖頂，整排泡在海面上的霧氣裡（越遠越淡、樓腳最淡）。row：0＝前排、1＝後排
vec4 skyrow(float az,float el,float row){
  if(az<-1.55||az>-.12) return vec4(0.);
  float w=row>.5?.017:.026; float o=row*37.; float i=floor(az/w);
  float env=smoothstep(-1.55,-1.2,az)*smoothstep(-.12,-.45,az);
  float best=0.; vec4 r=vec4(0.);
  for(int k=-1;k<=1;k++){
    float j=i+float(k); float gth=.3+.7*h1(j+o+31.);   // 版本 703：城市跟著業績長高——每棟各有自己開始長的時間點，GROW＝1 就是原本的樣子
    float H=bldH(j+o)*env*(.6+.4*h1(j+o+4.))*(row>.5?.62:1.)*mix(.42,1.,smoothstep(gth-.3,gth,GROW));
    float c=(j+.5)*w+(h1(j+o+2.)-.5)*w*.6; float hw=w*(.22+.36*h1(j+o+5.));
    float d=abs(az-c); float v=el/max(H,1e-5);
    float setb=h1(j+o+11.);                        // 六成的樓上面三成縮一圈
    float lim=hw*((setb>.4&&v>.72)?(.5+.2*h1(j+o+12.)):1.);
    bool hit=d<lim&&v<1.;
    if(h1(j+o+13.)>.78&&d<hw*.07&&v<1.22) hit=true;   // 尖頂
    if(hit&&H>best){ best=H; r=vec4(1.,j+o,(az-c)/hw*.5+.5,min(v,1.)); }
  }
  return r;
}
vec3 skyshade(vec4 sk,vec3 haze,float row){
    float j=sk.y, u=sk.z, v=sk.w;
    float tone=h1(j+7.);
    vec3 glass=mix(vec3(.16,.22,.32),vec3(.30,.36,.46),tone);
    if(TOD>.5) glass=mix(glass,vec3(.62,.45,.52),.6);
    if(NIGHT>0.) glass=mix(vec3(.09,.10,.22),vec3(.13,.14,.28),tone);
    // 向陽那面亮、背光那面暗（一棟樓看得到兩個面），帷幕的直條與樓層線
    float face=smoothstep(.56,.64,u+(h1(j+21.)-.5)*.3); glass*=mix(1.12,.72,face);
    float H=bldH(j); float floors=floor(H*2600.);
    float vf=gEl*2600./floors;   // 版本 703：樓層照實際高度算（不跟著樓高拉長），樓長高時是往上多蓋幾層
    float fl=fract(vf*floors), col=fract(u*(6.+floor(h1(j+3.)*6.)));
    float mull=smoothstep(.0,.08,fl)*smoothstep(1.,.9,fl)*smoothstep(0.,.06,col)*smoothstep(1.,.94,col);
    glass*=.86+.14*mull;
    glass+=SUNC*.09*pow(max(dot(normalize(vec3(.4,0.,1.)),SUN),0.),2.)*(1.-face);
    float win=h2(vec2(floor(u*(6.+floor(h1(j+3.)*6.))),floor(vf*floors))+j);
    float winN=h2(vec2(floor(u*(3.+floor(h1(j+3.)*3.))),floor(vf*floors/3.))+j);
    float on=NIGHT>0.?step(.92,winN)*.5:TOD>.5?step(.93,win):0.;   // 版本 703：底圖只留零星幾扇，其他的燈是打一通亮一扇（street-film.js）
    glass=mix(glass,vec3(1.,.78,.45)*1.4,on*(NIGHT>0.?1.:mull)*.9);
    // 霧：樓腳最濃、往上淡；後排整排更淡
    float fogk=(row>.5?.80:.52)-(row>.5?.14:.24)*v; if(NIGHT>0.) fogk-=.05;
    return mix(glass,haze,clamp(fogk,0.,1.));
}
float gGlint=0.;
vec3 backdrop(vec2 fc){
  float az=(fc.x-.5*R.x)/R.y*K; float el=(fc.y/R.y-HOR)*K;
  vec3 rd=normalize(vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)));
  vec3 c=skyCol(rd,true);
  vec3 haze=skyCol(normalize(vec3(rd.x,.015,rd.z)),false);
  // 島：右邊遠方，兩層山，越遠越藍
  float h1v=.022*smoothstep(.55,.85,az)*smoothstep(1.55,1.15,az)*(.7+.3*sin(az*17.)+.2*sin(az*53.)+.25*fbm(vec2(az*30.,0.)));
  float h2v=.012*smoothstep(-.1,.2,az)*smoothstep(.75,.45,az)*(.8+.3*sin(az*29.+1.)+.3*fbm(vec2(az*40.,3.)));
  if(el>0.&&el<h1v){ vec3 m=mix(vec3(.36,.38,.52),vec3(.42,.34,.46),clamp(TOD,0.,1.)); if(NIGHT>0.) m=vec3(.08,.09,.2); c=mix(m,haze,.55-.25*el/h1v); }
  if(el>0.&&el<h2v){ vec3 m=mix(vec3(.46,.50,.62),vec3(.55,.44,.52),clamp(TOD,0.,1.)); if(NIGHT>0.) m=vec3(.1,.11,.24); c=mix(m,haze,.62); }
  // 天際線：先後排、再前排（LAYER 5＝不畫天際線的底圖，天際線另外一層疊上去）
  gEl=el;
  if(el>0.&&LAYER<4.5){
    vec4 s1=skyrow(az,el,1.); if(s1.x>.5) c=skyshade(s1,haze,1.);
    vec4 s0=skyrow(az,el,0.); if(s0.x>.5) c=skyshade(s0,haze,0.);
  }
  // 海
  if(el<0.){
    float t=CAMY/max(-rd.y,1e-4); vec3 p=vec3(0.,CAMY,CAMZ)+rd*t;
    vec2 xz=p.xz;
    // 波的法線：遠的平、近的有起伏
    vec2 g=vec2(0.);
    g+=vec2(.7,1.)*.025*sin(xz.x*.21+xz.y*.9+1.+2.*fbm(xz*.05))+vec2(-.4,1.)*.02*sin(xz.x*.37-xz.y*1.3+2.);
    float fn=fbm(xz*vec2(.35,1.1)); g+=vec2(fn-.5,fbm(xz*vec2(.35,1.1)+5.)-.5)*.26;
    float fn2=fbm(xz*vec2(1.4,3.6)+2.); g+=vec2(fn2-.5,fbm(xz*vec2(1.4,3.6)+8.)-.5)*.10;
    g*=exp(-t*.004)*1.;
    vec3 n=normalize(vec3(-g.x,1.,-g.y));
    vec3 rf=reflect(rd,n);
    float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);
    vec3 deep=mix(vec3(.02,.17,.30),vec3(.10,.14,.30),clamp(TOD,0.,1.)); if(NIGHT>0.) deep=vec3(.02,.04,.12);
    vec3 shal=mix(vec3(.05,.38,.46),vec3(.30,.30,.40),clamp(TOD,0.,1.)); if(NIGHT>0.) shal=vec3(.03,.06,.16);
    vec3 w=mix(deep,shal,smoothstep(80.,20.,t));
    vec3 sc=skyCol(rf,false);
    c=w*(.6+.4*max(dot(n,SUN),0.))*(NIGHT>0.?.6:1.)+sc*fr;
    // 太陽（月亮）的碎光：一條金色的光路
    float spk=pow(max(dot(rf,SUN),0.),NIGHT>0.?260.:420.);
    float twk=smoothstep(.55,.9,fbm(xz*vec2(1.2,3.)+7.));
    c+=SUNC*spk*(1.5+6.*twk)*(NIGHT>0.?2.:1.);
    float twk2=smoothstep(.62,.9,fbm(xz*vec2(1.6,4.)+SEED*7.3));
    gGlint=clamp(pow(max(dot(rf,SUN),0.),NIGHT>0.?120.:160.)*twk2*6.*smoothstep(400.,40.,t),0.,1.);
    c+=SUNC*.05*pow(max(dot(rf,SUN),0.),18.);
    // 白浪
    float cap=smoothstep(.74,.86,fbm(xz*vec2(.35,.9)+11.))*smoothstep(160.,30.,t);
    c=mix(c,vec3(.92,.92,.95)*(NIGHT>0.?.25:1.),cap*.35);
    // 遠的融進霧
    c=mix(c,haze,smoothstep(80.,900.,t)*.6);
  }
  return c;
}

// ───── 棕櫚（每棵有自己的形狀：高度、彎、葉子）─────
float pH(float i){ return 4.0+1.9*h1(i*3.1+.7); }
vec3 pBase(float i,float x0,float z0){ return vec3(x0,0.14,z0); }
vec3 trunk(float i,vec3 b,float s){ float H=pH(i); float bend=(h1(i+5.)-.5)*1.4; return b+vec3(bend*s*s,H*s,.2*s*s); }
// 一片葉子：中肋＋兩側幾十片小葉往下垂
float frond(vec3 p,vec3 base,float ang,float len,float lift,out float along,out float side){
  float best=1e9; along=0.; side=0.; vec3 dir=vec3(cos(ang),0.,sin(ang)); vec3 prev=base;
  for(int i=1;i<=7;i++){
    float s=float(i)/7.;
    vec3 cur=base+dir*s*len+vec3(0.,len*((.62+lift)*s-(1.05+lift*.5)*s*s),0.);
    vec3 ba=cur-prev; vec3 pa=p-prev; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
    vec3 q=pa-ba*h; float ss=(float(i-1)+h)/7.;
    vec3 t=normalize(ba); vec3 sd=normalize(cross(t,vec3(0,1,0))); vec3 nm=cross(sd,t);
    float x=dot(q,sd); float ax=abs(x);
    float y=dot(q,nm)+ax*.75+ax*ax*1.6;          // 小葉往下垂成 V 形
    float W=.36*len*sin(PI*min(ss*1.02,1.))*(.35+.65*ss);
    float NL=34.;                                  // 一邊幾片小葉
    float g=fract(ss*NL-ax*2.2);                   // 小葉斜斜往前
    float leaflet=abs(g-.5)*2.;                    // 0＝小葉中間、1＝兩片之間的縫
    float lw=mix(.55,.15,ax/max(W,1e-3));          // 小葉越往外越細
    float gap=smoothstep(lw-.08,lw+.08,leaflet);
    float ragged=step(W*(.75+.25*h2(vec2(floor(ss*NL-ax*2.2),float(i)))),ax);  // 小葉長短不一
    float leaf=max(max(abs(y)-.010,ax-W),abs(dot(q,t))-.004);
    leaf+= .06*max(gap,ragged)*step(.03,ax);
    float d=min(leaf,length(q)-.018*(1.-ss*.7));
    if(d<best){best=d;along=ss;side=ax/max(W,1e-3);}
    prev=cur;
  }
  return best;
}
vec3 gPB; float gPI;
vec2 palmMap(vec3 p){
  float i=gPI; vec3 b=gPB;
  float tr=1e9; vec3 a=trunk(i,b,0.);
  for(int k=1;k<=6;k++){ float s=float(k)/6.; vec3 c=trunk(i,b,s); float rr=.17-.065*s; float s0=float(k-1)/6.; float r0=.17-.065*s0+.10*pow(1.-s0,6.); tr=min(tr,sdCapT(p,a,c,r0,rr+.10*pow(1.-s,6.))); a=c; }
  // 樹幹的環節（凹凸）
  tr+=.0035*sin(p.y*44.+h1(i)*6.);
  vec2 r=vec2(tr,3.);
  vec3 top=trunk(i,b,1.);
  // 頂上的芽苞
  float bud=length((p-top-vec3(0.,.02,0.))*vec3(1.,.8,1.))-.17; if(bud<r.x) r=vec2(bud,3.5);
  if(length(p-top)<4.3){
    float al,sd; float seed=h1(i+11.)*6.;
    // 版本 699：葉子 14 → 22 片，分上下兩圈（上圈短而挺、下圈長而垂），樹冠才滿
    for(int k=0;k<22;k++){ float fk=float(k); float up=mod(fk,2.);
      float ang=fk*.2856+seed+.12*sin(fk*3.1+seed);
      float len=(up>.5?2.05:2.75)+.35*sin(fk*2.3+seed)+.2*h1(fk+i);
      float lift=(up>.5?.34:-.20)+.14*sin(fk*1.9+1.+seed);
      float d=frond(p,top,ang,len,lift,al,sd);
      if(d*.55<r.x) r=vec2(d*.55,4.+al*.9+floor(sd*4.)*0.); }
  }
  return r;
}
vec3 palmN(vec3 p){vec2 e=vec2(.003,0.);return normalize(vec3(palmMap(p+e.xyy).x-palmMap(p-e.xyy).x,palmMap(p+e.yxy).x-palmMap(p-e.yxy).x,palmMap(p+e.yyx).x-palmMap(p-e.yyx).x));}
float palmTrace(vec3 ro,vec3 rd,float tMax,out float id){
  id=0.; vec3 b=gPB; float H=pH(gPI);
  vec2 oc=ro.xz-b.xz; float A=dot(rd.xz,rd.xz), B=dot(oc,rd.xz), C=dot(oc,oc)-4.4*4.4;
  float t=0., t1=tMax;
  if(A>1e-6){ float disc=B*B-A*C; if(disc<0.) return -1.; float sq=sqrt(disc); t=max((-B-sq)/A,0.); t1=min((-B+sq)/A,tMax); if(t1<t) return -1.; }
  else { if(C>0.) return -1.; }
  for(int k=0;k<140;k++){ vec3 p=ro+rd*t; vec2 h=palmMap(p); if(h.x<.0015){ if(p.y>H+3.2) return -1.; id=h.y; return t; } t+=max(h.x,.006); if(t>t1) break; }
  return -1.;
}
// 一排棕櫚落在地上的影子（g 是中景那一層的世界座標）：往太陽方向找樹幹與樹冠
float rowShadow(vec3 g){
  if(NIGHT>0.) return 1.;
  float tz=(-4.2-g.z)/SUN.z; if(tz<0.) return 1.;
  vec3 q=g+SUN*tz; float s=1.;
  float c0=floor(q.x/6.);
  for(int k=-1;k<=1;k++){ float i=c0+float(k); float ii=mod(i,8.);
    float pi=ii+SEED*13.; vec3 b=vec3(i*6.+3.+(h1(ii*1.3+SEED)-.5)*2.2,.14,-4.2+(h1(ii+3.)-.5)*.6);
    float H=pH(pi);
    if(q.y<H){ float sv=clamp((q.y-.14)/H,0.,1.); vec3 tp=trunk(pi,b,sv); s=min(s,mix(.25,1.,smoothstep(.12,.30,abs(q.x-tp.x)))); }
    vec3 top=trunk(pi,b,1.); vec2 d=vec2(q.x-top.x,q.y-top.y+.4);
    float r=length(d*vec2(1.,1.5)); float ang=atan(d.y,d.x);
    float leaf=smoothstep(.55,.35,fbm(vec2(ang*2.2,r*3.)+pi))*smoothstep(2.3,1.0,r);
    s=min(s,1.-leaf*.75);
  }
  // 路燈柱
  float lx=floor((q.x-11.)/24.+.5)*24.+11.; float tz2=(-1.9-g.z)/SUN.z;
  if(tz2>0.){ vec3 q2=g+SUN*tz2; if(q2.y<4.7) s=min(s,mix(.35,1.,smoothstep(.05,.12,abs(q2.x-lx)))); }
  return s;
}
vec3 shadePalm(vec3 p,vec3 n,vec3 rd,float id){
  vec3 V=-rd; float NL=max(dot(n,SUN),0.);
  vec3 sky=AMB*(.6+.4*n.y);
  vec3 lamp=vec3(0.); if(NIGHT>0.){ float lx=p.x-(floor((p.x-12.3)/24.+.5)*24.+12.3); lamp=vec3(1.,.62,.3)*.9*exp(-lx*lx*.12)*smoothstep(6.,2.,p.y)*(.5+.5*max(n.z,0.)); }
  if(id<3.9){
    float H=pH(gPI); float s=(p.y-.14)/H;
    float ring=smoothstep(.10,.0,abs(fract(p.y*11.+h1(gPI)*3.+.3*fbm(p.xz*9.))-.5)-.38)*.6;
    float bark=fbm(vec2(atan(p.z-gPB.z,p.x-gPB.x)*4.,p.y*18.));
    vec3 alb=mix(vec3(.34,.27,.20),vec3(.60,.50,.39),bark)*(1.-.30*ring);
    alb=mix(alb,vec3(.42,.36,.20),smoothstep(.88,1.,s));
    if(id>3.4) alb=vec3(.30,.34,.14);
    float rim=pow(1.-max(dot(n,V),0.),3.)*max(dot(-V,SUN)*.5+.5,0.);
    return alb*(SUNC*NL*.33+sky*.75+lamp)+SUNC*rim*.14;
  }
  float al=id-4.;
  float var=fbm(p.xz*7.+p.y*3.);
  vec3 alb=mix(vec3(.08,.20,.06),vec3(.30,.46,.12),al*.8+.2*var);
  alb=mix(alb,vec3(.50,.44,.18),smoothstep(.8,1.,al)*.4);   // 葉尖有點黃
  float back=max(dot(rd,SUN),0.);
  float trans=pow(back,3.)*(1.-abs(dot(n,SUN)))*1.2;       // 逆光時葉子透光
  vec3 c=alb*(SUNC*NL*.36+sky*.55+lamp)+alb*vec3(1.,.95,.45)*SUNC*.14*trans;
  c+=skyCol(reflect(rd,n),false)*.04;
  return c;
}

// ───── 中景：沙灘、浪花、欄杆、路燈、一排棕櫚（推掃式相機，距離 DREF）─────
const float ZPALM=-4.2, ZLAMP=-1.9, ZRAIL=-4.85, ZSHORE=-21.;
vec4 midLayer(vec2 fc){
  float D=CAMZ-ZPALM;
  float xw=fc.x/R.y*K*D; float el=(fc.y/R.y-HOR)*K;
  vec3 ro=vec3(xw,CAMY,CAMZ); vec3 rd=normalize(vec3(0.,sin(el),-cos(el)));
  float tH=1e9; int kind=0; vec3 col=vec3(0.); float a=0.;
  // 沙灘（平面 y=0.05，從欄杆後到浪花線）
  float shore=ZSHORE+.8*sin(xw*TAU*3./PX)+.45*sin(xw*TAU*7./PX+1.)+.3*(wn(vec2(xw,0.),.4)-.5);
  if(rd.y<0.){ float t=(.05-CAMY)/rd.y; vec3 p=ro+rd*t; if(p.z<ZRAIL-.2&&p.z>shore-1.6){ tH=t; kind=1; } }
  // 欄杆
  { float t=(ZRAIL-CAMZ)/rd.z; vec3 p=ro+rd*t; if(p.y>.14&&p.y<1.02&&t<tH){
      float px=abs(fract(p.x/2.)-.5)*2.; float post=step(px,.03);
      float r1=step(abs(p.y-.98),.03), r2=step(abs(p.y-.58),.016);
      if(post+r1+r2>.5){ tH=t; kind=2; } } }
  // 人行道後半（欄杆前的地磚，接到近景）
  // 路燈：每 24 公尺一支，燈柱＋彎臂＋燈罩
  { float t=(ZLAMP-CAMZ)/rd.z; vec3 p=ro+rd*t; float lx=floor(p.x/24.+.5)*24.+11.; float dx=p.x-lx;
    float pole=step(abs(dx),.055+.035*smoothstep(1.0,0.,p.y))*step(p.y,4.7)*step(.14,p.y);
    vec2 q=vec2(dx,p.y-4.7); float armc=4.7+.35*sin(clamp(dx/1.1,0.,1.)*1.57)-.02*dx*dx;
    float arm=step(abs(p.y-armc),.03)*step(0.,dx)*step(dx,1.1)+step(abs(dx),.05)*step(4.6,p.y)*step(p.y,4.75);
    vec2 hq=vec2(dx-1.3,p.y-5.0); float head=step(abs(hq.x),.34)*step(-.07-.05*smoothstep(.34,0.,abs(hq.x)),hq.y)*step(hq.y,.045);
    if((pole+arm+head)>.5&&t<tH){ tH=t; kind=head>.5?5:3; col=vec3(dx,p.y,0.); } }
  // 一排棕櫚：每 6 公尺一棵（位置有點亂）
  float pid=0.;
  { float c0=floor(xw/6.);
    for(int k=-1;k<=1;k++){ float i=c0+float(k); float ii=mod(i,PX/6.);
      gPI=ii+SEED*13.; gPB=vec3(i*6.+3.+(h1(ii*1.3+SEED)-.5)*2.2,.14,ZPALM+(h1(ii+3.)-.5)*.6);
      float id; float t=palmTrace(ro,rd,tH,id); if(t>0.&&t<tH){ tH=t; kind=4; pid=id; vec3 p=ro+rd*t; col=shadePalm(p,palmN(p),rd,id); } }
  }
  if(kind==0) return vec4(0.);
  vec3 p=ro+rd*tH;
  if(kind==1){
    float dz=p.z-shore;
    float rip=sin(p.x*2.6+wn(p.xz,1.5)*6.+p.z*1.1)*.5+.5;
    vec3 sand=mix(vec3(.80,.66,.50),vec3(.95,.84,.68),wf(p.xz,3.))*(.92+.08*rip)*(.93+.10*wn(p.xz,60.));
    vec3 n=normalize(vec3((wn(p.xz,8.)-.5)*.2,1.,(wn(p.xz+3.,8.)-.5)*.2));
    float shd=rowShadow(p);
    vec3 c=sand*(SUNC*max(dot(n,SUN),0.)*.33*shd+AMB*.55);
    // 樹影
    float wet=smoothstep(3.5,0.,dz);
    c=mix(c,c*.55+skyCol(reflect(rd,vec3(0,1,0)),false)*.25,wet);
    // 浪花線（白色泡沫，邊緣碎碎的）
    float foam=smoothstep(1.4,.0,abs(dz-.2))*smoothstep(.35,.7,wf(p.xz,2.)+.2);
    c=mix(c,vec3(.95,.95,.96)*(NIGHT>0.?.3:1.),foam*.85);
    float a=smoothstep(-1.6,-.4,dz);   // 浪花線以外透明（看到後面的海）
    c=mix(c,skyCol(normalize(vec3(0.,.02,-1.)),false),.08);
    return vec4(c,a);
  }
  if(kind==2){
    vec3 alb=vec3(.86,.86,.84); float sh=1.;
    vec3 c=alb*(SUNC*.12+AMB*.55)*(NIGHT>0.?.6:1.);
    c+=SUNC*.06*smoothstep(.9,1.,p.y);  // 扶手頂端的光
    return vec4(c,1.);
  }
  if(kind==3||kind==5){
    vec3 alb=vec3(.20,.21,.24);
    vec3 c=alb*(AMB*.6+SUNC*.1);
    float rim=smoothstep(.03,.06,abs(col.x))*.0;
    if(kind==5){ c=vec3(.18,.18,.2)*(AMB*.6+SUNC*.08); if(col.y<4.965) c=mix(c,vec3(1.,.86,.6)*(NIGHT>0.?3.:.7),.85); }
    return vec4(c,1.);
  }
  // 棕櫚：融一點霧
  col=mix(col,skyCol(normalize(vec3(0.,.03,-1.)),false),.06);
  return vec4(col,1.);
}

// ───── 近景：人行道（前半）、路緣、柏油路（推掃式，距離 DNEAR）─────
vec4 nearLayer(vec2 fc){
  float D=CAMZ-.2;
  float xw=fc.x/R.y*K*D; float el=(fc.y/R.y-HOR)*K;
  vec3 ro=vec3(xw,CAMY,CAMZ); vec3 rd=normalize(vec3(0.,sin(el),-cos(el)));
  if(rd.y>=0.) return vec4(0.);
  // 路面 y=0、路緣以後人行道 y=.14（z<-1.5）
  float t0=-CAMY/rd.y; vec3 p0=ro+rd*t0;
  float t14=(.14-CAMY)/rd.y; vec3 p14=ro+rd*t14;
  vec3 p; vec3 n=vec3(0,1,0); int kind;
  if(p14.z<-1.5){ p=p14; kind=2; if(p.z<-4.75) return vec4(0.); }
  else if(p0.z<-1.5){ float t=(-1.5-CAMZ)/rd.z; p=ro+rd*t; kind=3; n=vec3(0,0,1); }
  else { p=p0; kind=1; }
  vec3 c;
  float shd=rowShadow(vec3(p.x*(CAMZ+4.2)/(CAMZ-.2),p.y,p.z));
  if(kind==1){
    vec2 xz=p.xz;
    float g=wf(xz,7.), g2=wf(xz,.9), g3=wn(xz,70.), g4=wn(xz,140.);
    vec3 alb=vec3(.11,.11,.12)*(.72+.5*g)*(.86+.28*g2)*(.82+.3*g3)*(.9+.2*g4);
    // 補丁、裂縫
    float patch=smoothstep(.62,.66,wf(xz+9.,.35)); alb=mix(alb,alb*.75+vec3(.01),patch);
    float crack=smoothstep(.012,.0,abs(wf(xz*vec2(1.,1.6),1.2)-.5))*smoothstep(.5,.7,wf(xz,.5)); alb*=1.-.5*crack;
    // 輪胎磨亮的兩條
    float lanes=exp(-pow((p.z-1.25)*2.6,2.))+exp(-pow((p.z-.05)*2.6,2.));
    alb*=1.-.10*lanes;
    // 車道線：中間白色虛線、靠路緣黃色實線，舊舊的
    float dash=step(fract(p.x/9.),.42)*step(abs(p.z-.65),.06);
    float edge=step(abs(p.z+1.25),.06);
    float wear=smoothstep(.22,.6,wf(xz,5.));
    alb=mix(alb,vec3(.82,.80,.74)*(.85+.15*g),dash*wear*.92);
    alb=mix(alb,vec3(.86,.66,.22)*(.85+.15*g),edge*wear*.9);
    // 路緣下的陰影、排水
    float gutter=smoothstep(-1.2,-1.5,p.z); alb*=1.-.35*gutter;
    vec3 rf=reflect(rd,n); float fr=.04+.96*pow(1.-max(dot(n,-rd),0.),5.);
    c=alb*(SUNC*max(dot(n,SUN),0.)*.33*shd+AMB*.6)+skyCol(rf,false)*fr*.35*(1.-.5*g);
    c+=SUNC*.06*pow(max(dot(rf,SUN),0.),60.)*(1.-g);
    if(NIGHT>0.){ float xm=p.x*(CAMZ+4.2)/(CAMZ-.2); float lx=mod(xm-12.3,24.)-12.; c+=alb*vec3(1.,.62,.3)*1.6*exp(-lx*lx*.03)*exp(-pow(p.z+1.9,2.)*.15); }
  } else if(kind==3){
    vec3 alb=vec3(.62,.60,.56)*(.82+.25*wn(p.xy*vec2(1.,8.),12.));
    c=alb*(AMB*.5+SUNC*.05);
  } else {
    // 人行道：淡色石磚＋灰縫＋一點髒
    float tx=fract(p.x/.6), tz=fract((p.z+1.5)/.6);
    float grout=smoothstep(.0,.035,tx)*smoothstep(1.,.965,tx)*smoothstep(.0,.035,tz)*smoothstep(1.,.965,tz);
    vec2 tile=floor(vec2(p.x/.6,(p.z+1.5)/.6));
    vec3 alb=mix(vec3(.66,.60,.54),vec3(.78,.72,.64),h2(vec2(mod(tile.x,PX/.6),tile.y)))*(.88+.2*wf(p.xz,4.));
    alb*=.78+.22*grout;
    if(p.z>-1.85) alb=vec3(.72,.70,.66)*(.86+.22*wn(p.xz,30.));   // 路緣石頂
    c=alb*(SUNC*max(dot(n,SUN),0.)*.33*shd+AMB*.6);
    if(NIGHT>0.){ float xm=p.x*(CAMZ+4.2)/(CAMZ-.2); float lx=mod(xm-12.3,24.)-12.; c+=alb*vec3(1.,.62,.3)*1.4*exp(-lx*lx*.05)*exp(-pow(p.z+1.9,2.)*.4); }
  }
  return vec4(c,1.);
}

// ───── 天際線獨立一層（透明底，版本 703）：樓本身＋海面上淡淡的倒影 ─────
vec4 skyLayer(vec2 fc){
  float az=(fc.x-.5*R.x)/R.y*K; float el=(fc.y/R.y-HOR)*K;
  if(az<-1.6||az>-.08||el>.11||el<-.07) return vec4(0.);
  vec3 rd=normalize(vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)));
  vec3 haze=skyCol(normalize(vec3(rd.x,.015,rd.z)),false);
  if(el>0.){
    gEl=el; vec4 r=vec4(0.);
    vec4 s1=skyrow(az,el,1.); if(s1.x>.5) r=vec4(skyshade(s1,haze,1.),1.);
    vec4 s0=skyrow(az,el,0.); if(s0.x>.5) r=vec4(skyshade(s0,haze,0.),1.);
    return r;
  }
  // 倒影：上下顛倒、被波浪左右扯碎，越往下越淡
  float t=CAMY/max(-rd.y,1e-4); vec2 xz=(vec3(0.,CAMY,CAMZ)+rd*t).xz;
  float wob=(fbm(xz*vec2(.35,1.1))-.5)+(fbm(xz*vec2(1.4,3.6)+2.)-.5)*.5;
  float e2=-el*1.15+wob*.004; float a2=az+wob*.012*smoothstep(0.,.02,-el);
  gEl=e2; vec4 r=vec4(0.);
  vec4 s1=skyrow(a2,e2,1.); if(s1.x>.5) r=vec4(skyshade(s1,haze,1.),.5);
  vec4 s0=skyrow(a2,e2,0.); if(s0.x>.5) r=vec4(skyshade(s0,haze,0.),1.);
  if(r.a<=0.) return r;
  float brk=smoothstep(.25,.6,fbm(xz*vec2(.5,2.6)+13.));
  r.a*=(NIGHT>0.?.34:.26)*smoothstep(.07,.0,-el)*(.45+.55*brk);
  return r;
}

// ───── 一棵靠近鏡頭的大棕櫚（透明底）─────
vec4 heroLayer(vec2 fc){
  // 畫面：寬 R.x、高 R.y；樹立在畫面底部中間，距離 9.5 公尺
  float D=CAMZ+1.9; float s=K/R.y;
  float xw=(fc.x-.5*R.x)*s*D; float el=(fc.y/R.y-HOR)*K;
  vec3 ro=vec3(xw,CAMY,CAMZ); vec3 rd=normalize(vec3(0.,sin(el),-cos(el)));
  gPI=SEED; gPB=vec3(0.,.14,CAMZ-D);
  float id; float t=palmTrace(ro,rd,40.,id);
  if(t<0.) return vec4(0.);
  vec3 p=ro+rd*t; vec3 c=shadePalm(p,palmN(p),rd,id);
  return vec4(c,1.);
}

vec3 tone(vec3 col){
  col*=.88; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.18);
  return pow(clamp(col,0.,1.),vec3(1./2.2));
}
void main(){
  setTime();
  vec3 acc=vec3(0.); float aa=0.;
  for(int s=0;s<16;s++){
    if(float(s)>=SPP) break;
    float fs=float(s);
    vec2 jit=vec2(fract(fs*.618034+.31),fract(fs*.381966+.77))-.5;
    vec2 fc=gl_FragCoord.xy+jit;
    vec4 r;
    if(LAYER<.5||(LAYER>4.5&&LAYER<5.5)) r=vec4(backdrop(fc),1.);
    else if(LAYER>5.5) r=skyLayer(fc);
    else if(LAYER>3.5&&LAYER<4.5){ backdrop(fc); r=vec4(vec3(1.,.95,.82)*(NIGHT>0.?vec3(.85,.9,1.):vec3(1.)),gGlint); }
    else if(LAYER<1.5) r=midLayer(fc);
    else if(LAYER<2.5) r=nearLayer(fc);
    else r=heroLayer(fc);
    acc+=tone(r.rgb)*r.a; aa+=r.a;
  }
  float A=aa/SPP;
  vec3 col=A>0.?acc/aa:vec3(0.);
  col+=(h2(gl_FragCoord.xy*1.37+LAYER*9.)-.5)*.012*A;
  gl_FragColor=vec4(col*A,A);   // 預乘 alpha
}`;
  let gl = null; let cv = null; let U = null;
  function init(w, h) {
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: true, alpha: true });
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['R', 'LAYER', 'TOD', 'PX', 'SEED', 'SPP', 'GROW'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
  }
  const LAYERS = { back: 0, mid: 1, near: 2, hero: 3, glint: 4, base: 5, sky: 6 };   // base＝沒有天際線的遠景、sky＝只有天際線（版本 703）
  // 每一層在圖上的寬度（像素）換成世界裡的長度（公尺），重複的層要用來讓雜訊接起來
  // back／glint 不重複，用不到週期
  function periodM(layer, w, h) { const D = layer === 'mid' ? 7.5 + 4.2 : layer === 'near' ? 7.5 - 0.2 : 7.5 + 1.9; return w / h * 0.78 * D; }
  function render(layer, tod, w, h, opt = {}) {
    if (!gl || cv.width !== w || cv.height !== h) init(w, h);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.R, w, h); gl.uniform1f(U.LAYER, LAYERS[layer]); gl.uniform1f(U.TOD, tod);
    gl.uniform1f(U.PX, opt.px || periodM(layer, w, h)); gl.uniform1f(U.SEED, opt.seed || 0); gl.uniform1f(U.SPP, opt.spp || 16); gl.uniform1f(U.GROW, opt.grow == null ? 1 : opt.grow);
    gl.enable(gl.SCISSOR_TEST);
    const band = opt.band || 8;
    for (let y = 0; y < h; y += band) { gl.scissor(0, y, w, band); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
    gl.disable(gl.SCISSOR_TEST);
    return cv;
  }
  window.RealPano = { render, periodM };
})();
