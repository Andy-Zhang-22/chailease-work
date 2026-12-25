/*
 * 找名單載入中的「跟拍超跑」影片（版本 643；使用者 2026/12/25「找名單的車子跑動沒有做到寫實」「看起來不行」）。
 * 不再是一張車子圖片原地抖：整個鏡頭用距離場建模、光線步進算出來——
 *   超跑（楔形車身、玻璃、側進氣口、車燈、五幅輪框會轉、紅卡鉗）、清漆反射天空與地平線、車底接觸陰影與落影；
 *   海濱大道（柏油顆粒與磨損、車道虛線、路緣、人行道、欄杆、路燈、一排棕櫚的樹幹與垂下的葉子、樹影落在沙灘）；
 *   沙灘、浪花、海面反光、遠方的島、黃金時刻的天空與雲。
 * 鏡頭跟著車平移（稍微斜前方），每格用 8 個時間取樣做動態模糊＋次像素抗鋸齒。
 * 世界在 x 方向每 48 公尺重複一次、車速 16 m/s，3 秒剛好走完一圈＝影片可以無縫循環。
 * 在開發環境由 build-drive.js 跑一次、存成影片，網站上不會現場算（找名單載入時主執行緒很忙，影片由瀏覽器另外播，不會卡）。
 */
(function () {
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float T; uniform float FR;
const float PI=3.14159265, TAU=6.28318531;
const float LOOP=3., SPD=16., PER=48., WR=.34105;
const vec3 SUN=vec3(-.8338,.2943,.4659);   // normalize(-.85,.30,.475)：太陽在鏡頭後左方、低低的＝黃金時刻
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
// x 方向有週期的雜訊（N 格一圈），讓路面、沙子每 48 公尺接得起來
float pn(vec2 p,float N){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=h2(vec2(mod(i.x,N),i.y)),b=h2(vec2(mod(i.x+1.,N),i.y)),c=h2(vec2(mod(i.x,N),i.y+1.)),d=h2(vec2(mod(i.x+1.,N),i.y+1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float pf(vec2 p,float N){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*pn(p,N);p*=2.;p.y+=3.7;N*=2.;a*=.5;}return s;}
// 世界座標 → 週期雜訊（f＝每公尺幾格，PER*f 要是整數）
float wf(vec2 xz,float f){return pf(xz*f,PER*f);}
float wn(vec2 xz,float f){return pn(xz*f,PER*f);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdCapT(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r0,r1,h);}

// ───── 天空 ─────
vec3 sky(vec3 rd,bool disk){
  float y=max(rd.y,0.);
  float sd=dot(rd,SUN);
  // 背對太陽：上面深藍、地平線粉橘（反暮光帶）
  vec3 top=vec3(.10,.24,.58), mid=vec3(.38,.46,.78), hor=vec3(.98,.62,.48);
  vec3 c=mix(hor,mid,smoothstep(0.,.10,y)); c=mix(c,top,smoothstep(.08,.42,y));
  c=mix(c,vec3(.98,.56,.38),.35*exp(-y*22.));
  c+=vec3(1.,.6,.3)*pow(max(sd,0.),6.)*.5;
  if(disk) c+=vec3(1.,.9,.7)*pow(max(sd,0.),400.)*3.;
  // 雲：兩層，被斜陽照到的那面是金粉色
  if(rd.y>0.){
    vec2 cp=rd.xz/(rd.y+.06);
    float c1=fbm(cp*vec2(.22,.9)+vec2(4.,1.)); float m1=smoothstep(.52,.78,c1)*smoothstep(.0,.06,rd.y)*(1.-smoothstep(.35,.6,rd.y));
    float c2=fbm(cp*vec2(.5,1.6)+vec2(9.,3.)+c1); float m2=smoothstep(.58,.82,c2)*smoothstep(.02,.1,rd.y)*.7;
    float lit=clamp(fbm(cp*vec2(.22,.9)+vec2(4.3,.8))-c1+.55,0.,1.);
    vec3 cs=mix(vec3(.48,.36,.55),vec3(1.,.74,.56),lit);
    c=mix(c,cs,m1*.9); c=mix(c,mix(vec3(.62,.5,.66),vec3(1.,.82,.66),lit),m2*.6);
  }
  // 遠方的島（右前方地平線上，霧濛濛的）
  float az=atan(rd.x,-rd.z);
  float hill=.012*smoothstep(.15,.35,az)*smoothstep(.95,.6,az)*(1.+.6*sin(az*14.)+.3*sin(az*41.))+.004*smoothstep(-.9,-.5,az)*smoothstep(-.2,-.45,az);
  if(rd.y>-.001&&rd.y<hill) c=mix(c,vec3(.55,.45,.6),.55);
  return c;
}
float gCarX=0.;
// 反射用的環境：地平線以下是路面、遠處的沙灘
vec3 envR(vec3 r){
  if(r.y>0.){
    vec3 c=sky(r,false);
    // 鏡頭後面那一側的街景（大樓、樹），在車漆上反成一條條暗影，跟著車子移動
    if(r.z>0.){
      float az=atan(r.x,r.z); float u=az*5.+gCarX/PER*16.;
      float cell=floor(u); float hb=.04+.16*h1(mod(cell,16.))*step(.25,h1(mod(cell,16.)+7.));
      float tree=.05+.03*sin(u*9.)*sin(u*3.7);
      float m=max(step(r.y,hb)*step(.12,fract(u)),step(r.y,tree));
      c=mix(c,mix(vec3(.16,.15,.2),vec3(.5,.42,.4),smoothstep(0.,.18,r.y))*(.8+.4*h1(mod(cell,16.)+2.)),m*.85);
    }
    return c;
  }
  return mix(vec3(.05,.05,.055),vec3(.5,.42,.36),smoothstep(-.3,-.01,r.y));
}

// ───── 超跑（車身座標：x 往前、y 往上、z 往側邊；原點在車底正中）─────
vec2 PV(int i){
  if(i==0) return vec2(2.30,.24); if(i==1) return vec2(2.40,.36); if(i==2) return vec2(2.22,.50); if(i==3) return vec2(1.02,.80);
  if(i==4) return vec2(-.12,1.14); if(i==5) return vec2(-.82,1.12); if(i==6) return vec2(-1.62,.98); if(i==7) return vec2(-2.22,.90);
  if(i==8) return vec2(-2.34,.82); if(i==9) return vec2(-2.36,.36); if(i==10) return vec2(-2.05,.20); return vec2(1.9,.17);
}
float sdProfile(vec2 p){
  vec2 v0=PV(0); float d=dot(p-v0,p-v0); float s=1.; vec2 vj=PV(11);
  for(int i=0;i<12;i++){
    vec2 vi=PV(i); vec2 e=vj-vi, w=p-vi; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b));
    bvec3 c=bvec3(p.y>=vi.y,p.y<vj.y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s*=-1.;
    vj=vi;
  }
  return s*sqrt(d);
}
const vec3 WF=vec3(1.40,WR,.84), WB=vec3(-1.42,WR,.84);
float body(vec3 p){
  float yy=clamp((p.y-.52)/.3,-1.,1.);
  float hw=.955-.15*yy*yy*(yy<0.?1.3:1.);                                          // 側面是圓弧的（反光才會有一條地平線）
  hw+=.035*exp(-pow((p.x-WF.x)/.55,2.))*smoothstep(.3,.6,p.y)+.05*exp(-pow((p.x-WB.x)/.6,2.))*smoothstep(.3,.62,p.y); // 輪拱鼓起
  hw=mix(hw,.66,smoothstep(.76,1.1,p.y));                           // 往上收（側窗往內倒）
  hw-=.10*smoothstep(1.7,2.4,p.x)+.05*smoothstep(-1.9,-2.4,p.x);    // 鼻頭與車尾往內收
  hw-=.035*smoothstep(.5,.25,p.y);                                 // 下緣往內收
  float rr=.07;
  vec2 w=vec2(sdProfile(p.xy)+rr,abs(p.z)-hw+rr);
  float d=min(max(w.x,w.y),0.)+length(max(w,0.))-rr;
  float arch=min(length(p.xy-WF.xy)-.43,length(p.xy-WB.xy)-.44);
  d=max(d,-max(arch,.52-abs(p.z)));
  return d;
}
float wheel(vec3 p,vec3 c){
  vec3 q=p-vec3(c.x,c.y,0.); q.z=abs(q.z)-c.z;
  vec2 dd=vec2(length(q.xy)-WR+.04,abs(q.z)-.13);
  return min(max(dd.x,dd.y),0.)+length(max(dd,0.))-.04;
}
vec2 carMap(vec3 p){
  float b=body(p); vec2 r=vec2(b,1.);
  float w=min(wheel(p,WF),wheel(p,WB)); if(w<r.x) r=vec2(w,2.);
  return r;
}
vec3 carN(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(carMap(p+e.xyy).x-carMap(p-e.xyy).x,carMap(p+e.yxy).x-carMap(p-e.yxy).x,carMap(p+e.yyx).x-carMap(p-e.yyx).x));}
// 光線進到車子的外框才步進
float carHit(vec3 ro,vec3 rd,out float id){
  id=0.;
  vec3 bmin=vec3(-2.5,-.02,-1.12), bmax=vec3(2.55,1.25,1.12);
  vec3 t0=(bmin-ro)/rd, t1=(bmax-ro)/rd; vec3 tn=min(t0,t1), tx=max(t0,t1);
  float a=max(max(tn.x,tn.y),tn.z), b=min(min(tx.x,tx.y),tx.z);
  if(b<max(a,0.)) return -1.;
  float t=max(a,0.);
  for(int i=0;i<90;i++){ vec2 h=carMap(ro+rd*t); if(h.x<.0006*t+.0004){id=h.y;return t;} t+=h.x*.9; if(t>b) break; }
  return -1.;
}
float carShadow(vec3 ro,vec3 rd){
  float res=1.,t=.02;
  for(int i=0;i<40;i++){ float h=carMap(ro+rd*t).x; res=min(res,8.*h/t); t+=clamp(h,.02,.3); if(res<.01||t>6.) break; }
  return clamp(res,0.,1.);
}
float inPoly4(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d){ // 凸四邊形（逆時針）裡面＝正
  float e1=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x), e2=(c.x-b.x)*(p.y-b.y)-(c.y-b.y)*(p.x-b.x);
  float e3=(d.x-c.x)*(p.y-c.y)-(d.y-c.y)*(p.x-c.x), e4=(a.x-d.x)*(p.y-d.y)-(a.y-d.y)*(p.x-d.x);
  return min(min(e1,e2),min(e3,e4));
}
// 車的顏色：清漆＋金屬漆、玻璃、碳纖維、車燈、輪框（會轉）
vec3 shadeCar(vec3 p,vec3 n,vec3 rd,float id,float spin,float sh){
  vec3 V=-rd; vec3 L=SUN; vec3 H=normalize(L+V);
  float NL=max(dot(n,L),0.), NV=max(dot(n,V),.001), NH=max(dot(n,H),0.);
  vec3 alb=vec3(.86,.48,.015); float rough=.28, metal=0., coat=1.; vec3 emi=vec3(0.);
  if(id<1.5){
    float side=step(.55,abs(n.z));
    float win=inPoly4(p.xy,vec2(1.06,.79),vec2(-.13,1.215),vec2(-.86,1.2),vec2(-1.2,.86));
    if(win>.0&&n.y<.86){                                   // 玻璃（擋風玻璃、側窗）
      alb=vec3(.02,.025,.03)*(1.+2.*smoothstep(.8,1.15,p.y)); rough=.04; coat=1.6;
      if(win<.012) alb=vec3(.015);                         // 窗框黑邊
    }
    if(side>.5){
      float intake=inPoly4(p.xy,vec2(-.38,.47),vec2(-.62,.82),vec2(-1.22,.82),vec2(-1.22,.47));
      if(intake>0.){ alb=vec3(.02)*(.6+.4*step(.5,fract(p.y*26.))); rough=.6; coat=.2; }
      if(abs(p.x-.98)<.006&&p.y<.8&&p.y>.3) alb*=.25;   // 車門縫
      if(abs(p.x+.36)<.006&&p.y<.8&&p.y>.47) alb*=.25;
      if(abs(p.y-.62+.06*p.x)<.004&&p.x>-.3&&p.x<1.) alb*=.6; // 腰線
    }
    if(p.y<.29){ alb=vec3(.03); rough=.5; coat=.15; }      // 下擾流（碳纖維）
    if(n.y>.55&&p.x<-1.02&&p.x>-2.0){ float sl=step(.55,fract(p.x*13.)); alb=mix(alb,vec3(.02),sl*step(abs(p.z),.55)); }  // 引擎蓋百葉
    if(p.x>2.05&&abs(p.y-.53)<.028&&n.x>.2){ emi=vec3(1.,.96,.88)*2.2; alb=vec3(.9); }   // 前燈細縫
    if(p.x>1.6&&abs(p.y-.6+.13*(p.x-1.6))<.008&&side>.5){ emi=vec3(1.,.97,.9)*1.3; }   // 日行燈
    if(p.x<-2.22&&abs(p.y-.76)<.025){ emi=vec3(1.,.08,.04)*1.8; alb=vec3(.4,.02,.02); } // 尾燈
  } else {
    // 輪胎＋輪框：外側那一面是輪框（五幅，會轉）
    vec3 c=p.x>0.?WF:WB; vec2 q=p.xy-c.xy; float r=length(q);
    float face=step(.6,abs(n.z));
    alb=vec3(.035); rough=.75; coat=0.;
    if(r<WR-.075&&face>.5){
      float a=atan(q.y,q.x)+spin; float sp=abs(fract(a*5./TAU+.5)-.5);
      float spoke=step(sp,.12-.06*smoothstep(.06,.2,r))*step(.055,r);
      vec3 rim=vec3(.78,.79,.83);
      float cal=step(abs(atan(q.y,q.x)-2.2),.55)*step(.13,r)*step(r,.23)*(1.-spoke);     // 紅卡鉗（不會轉）
      alb=mix(vec3(.06),rim,spoke); metal=spoke; rough=mix(.6,.22,spoke); coat=.4*spoke;
      if(r<.055) { alb=vec3(.12); metal=1.; rough=.3; }
      if(cal>.5){ alb=vec3(.75,.04,.03); metal=0.; rough=.35; coat=.5; }
      if(r>WR-.1) { alb=vec3(.4,.41,.44); metal=1.; rough=.3; }   // 輪框外圈
    }
  }
  float a2=max(rough*rough,.003); a2*=a2; float D=a2/(PI*pow(NH*NH*(a2-1.)+1.,2.));
  vec3 F0=mix(vec3(.04),alb,metal); vec3 F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.);
  float k=(rough+1.)*(rough+1.)/8.; float G=NL/(NL*(1.-k)+k)*NV/(NV*(1.-k)+k);
  vec3 sun=vec3(1.,.84,.66)*2.7;
  vec3 col=(alb*(1.-metal)/PI*3.+D*F*G/(4.*NL*NV+.001))*sun*NL*sh;
  // 天空的環境光：上面藍紫、下面路面的反光（暖）
  float occ=clamp(.35+.65*smoothstep(.0,.5,p.y),0.,1.);
  col+=alb*(1.-metal)*mix(vec3(.25,.2,.17),vec3(.45,.5,.72),n.y*.5+.5)*.5*occ;
  // 清漆反射：天空、地平線、路面（這一道就是寫實感的來源）
  vec3 rf=reflect(rd,n); float fr=.08+.92*pow(1.-NV,4.);
  vec3 ref=envR(rf);
  col+=ref*mix(vec3(fr),alb*.9,metal)*coat*1.4*(1.-rough*.6)*mix(.45,1.,occ);
  col+=emi;
  return col;
}

// ───── 棕櫚（每 6 公尺一棵，8 棵一圈；矮的幾棵葉子會垂進畫面）─────
float palmH(float i){ float k=mod(i,8.); return k<.5?5.4:k<1.5?3.15:k<2.5?6.2:k<3.5?4.5:k<4.5?3.35:k<5.5?5.8:k<6.5?2.95:4.9; }
vec3 palmBase(float i){ return vec3(i*6.+1.1+(h1(mod(i,8.))-.5)*1.6,0.14,-4.35+(h1(mod(i,8.)+3.)-.5)*.5); }
vec3 trunkAt(float i,float s){ float H=palmH(i); float bend=(h1(mod(i,8.)+5.)-.5)*.9; return palmBase(i)+vec3(bend*s*s,H*s,.15*s*s); }
float frond(vec3 p,vec3 base,float ang,float len,float lift,out float along){
  float best=1e9; along=0.; vec3 dir=vec3(cos(ang),0.,sin(ang)); vec3 prev=base;
  for(int i=1;i<=5;i++){
    float s=float(i)/5.;
    vec3 cur=base+dir*s*len+vec3(0.,len*((.3+lift)*s-(1.15+lift*.6)*s*s),0.);
    vec3 ba=cur-prev; vec3 pa=p-prev; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
    vec3 q=pa-ba*h; float ss=(float(i-1)+h)/5.;
    vec3 t=normalize(ba); vec3 sd=normalize(cross(t,vec3(0,1,0))); vec3 nm=cross(sd,t);
    float x=dot(q,sd), y=dot(q,nm)+abs(x)*.9+x*x*1.2;
    float W=.32*len*sin(PI*min(ss*1.05,1.))*(.3+.7*ss);
    float g=fract(ss*len*9.-abs(x)*4.);
    float cut=smoothstep(.45,.6,g)*.09;
    float leaf=max(max(abs(y)-.012,abs(x)-W),abs(dot(q,t))-.004)+cut*step(.05,abs(x));
    float d=min(leaf,length(q)-.022*(1.-ss*.7));
    if(d<best){best=d;along=ss;}
    prev=cur;
  }
  return best;
}
vec2 palmMap(vec3 p,float i){
  float tr=1e9; vec3 a=trunkAt(i,0.);
  float H=palmH(i);
  for(int k=1;k<=5;k++){ float s=float(k)/5.; vec3 b=trunkAt(i,s); tr=min(tr,sdCapT(p,a,b,.21-.08*(s-.2),.2-.08*s)); a=b; }
  vec2 r=vec2(tr,3.);
  vec3 top=trunkAt(i,1.);
  if(length(p-top)<3.4){
    float al; float seed=mod(i,8.)*1.7;
    for(int k=0;k<11;k++){ float fk=float(k); float d=frond(p,top,fk*.5712+seed+.2*sin(fk*3.1),2.1+.45*sin(fk*2.3+seed),.25*sin(fk*1.9+1.+seed)-.1,al); if(d*.6<r.x) r=vec2(d*.6,4.+al*.9); }
  }
  return r;
}
float palmHit(vec3 ro,vec3 rd,float i,float tMax,out float id){
  id=0.; vec3 b=palmBase(i); float H=palmH(i);
  // 外框：圓柱（含樹冠）
  vec2 oc=ro.xz-b.xz-vec2(.3,0.); float A=dot(rd.xz,rd.xz), B=dot(oc,rd.xz), C=dot(oc,oc)-3.4*3.4;
  float disc=B*B-A*C; if(disc<0.) return -1.;
  float sq=sqrt(disc); float t=max((-B-sq)/A,0.), t1=(-B+sq)/A; t1=min(t1,tMax);
  if(t1<t) return -1.;
  for(int k=0;k<80;k++){ vec3 p=ro+rd*t; vec2 h=palmMap(p,i); if(h.x<.002+t*.0006){ if(p.y>H+1.2) return -1.; id=h.y; return t; } t+=max(h.x,.01); if(t>t1) break; }
  return -1.;
}
vec3 palmN(vec3 p,float i){vec2 e=vec2(.004,0.);return normalize(vec3(palmMap(p+e.xyy,i).x-palmMap(p-e.xyy,i).x,palmMap(p+e.yxy,i).x-palmMap(p-e.yxy,i).x,palmMap(p+e.yyx,i).x-palmMap(p-e.yyx,i).x));}
vec3 shadePalm(vec3 p,vec3 n,vec3 rd,float id,float i){
  vec3 V=-rd; float NL=max(dot(n,SUN),0.);
  vec3 sun=vec3(1.,.82,.62)*3.;
  if(id<3.5){
    // 樹幹：一圈一圈的節、粗糙的樹皮
    float s=(p.y-.14)/palmH(i);
    float ring=smoothstep(.2,.0,abs(fract(p.y*5.2+h1(i)*3.)-.5)-.28);
    float bark=fbm(vec2(atan(p.z-palmBase(i).z,p.x-palmBase(i).x)*3.,p.y*14.));
    vec3 alb=mix(vec3(.38,.31,.25),vec3(.55,.47,.38),bark)*(1.-.35*ring);
    alb=mix(alb,vec3(.3,.26,.2),smoothstep(.85,1.,s));
    vec3 c=alb/PI*3.*sun*NL*.9+alb*mix(vec3(.3,.25,.22),vec3(.5,.54,.72),n.y*.5+.5)*.7;
    return c;
  }
  float al=id-4.;
  vec3 alb=mix(vec3(.05,.17,.05),vec3(.22,.4,.1),al)*(.75+.5*fbm(p.xz*9.+p.y*3.));
  float back=pow(max(dot(-V,SUN)*.5+.5,0.),2.);
  vec3 c=alb/PI*3.*sun*max(dot(n,SUN),0.)*.9+alb*vec3(.45,.5,.62)*.8;
  c+=alb*vec3(1.,.9,.5)*.6*(1.-abs(dot(n,SUN)))*.6;   // 葉子透光
  c+=envR(reflect(rd,n))*.05;
  return c;
}

// ───── 路燈（每 24 公尺一支，在路緣後）─────
float poleHit(vec3 ro,vec3 rd,out vec3 nn,out float px){
  float best=-1.;
  float x0=ro.x+rd.x*((-2.95-ro.z)/rd.z);
  for(int k=-1;k<=1;k++){
    float c=floor(x0/24.)+float(k); vec2 cen=vec2(c*24.+13.,-2.95);
    vec2 oc=ro.xz-cen; float A=dot(rd.xz,rd.xz), B=dot(oc,rd.xz), C=dot(oc,oc)-.065*.065;
    float d=B*B-A*C; if(d<0.) continue;
    float t=(-B-sqrt(d))/A; vec3 p=ro+rd*t;
    if(t>0.&&p.y<7.&&p.y>.14&&(best<0.||t<best)){ best=t; nn=normalize(vec3(p.x-cen.x,0.,p.z-cen.y)); px=cen.x; }
  }
  return best;
}

// ───── 地面：路、路緣、人行道、沙灘、海 ─────
float palmShadow(vec3 g){
  // 從地面往太陽看，會不會碰到樹幹或樹冠（解析近似，夠快）
  float s=1.;
  float tz=(-4.35-g.z)/SUN.z; if(tz<0.) return 1.;
  vec3 q=g+SUN*tz;
  float c0=floor((q.x-1.1)/6.+.5);
  for(int k=-1;k<=1;k++){
    float i=c0+float(k); float H=palmH(i);
    float y=q.y; if(y<H){ float sv=clamp((y-.14)/H,0.,1.); vec3 tp=trunkAt(i,sv); s=min(s,smoothstep(.12,.24,abs(q.x-tp.x))); }
    vec3 top=trunkAt(i,1.); vec3 rel=g-top; float tt=dot(-rel,SUN); vec3 cl=rel+SUN*tt; float r=length(cl);
    float leaf=smoothstep(.62,.38,fbm(vec2(atan(cl.y,cl.x)*3.,r*2.)+i))*smoothstep(2.6,1.2,r);
    s=min(s,1.-leaf*.85);
  }
  float lx=floor((q.x-13.)/24.+.5)*24.+13.; float tz2=(-2.95-g.z)/SUN.z;
  if(tz2>0.){ vec3 q2=g+SUN*tz2; if(q2.y<7.) s=min(s,smoothstep(.04,.1,abs(q2.x-lx))); }
  return s;
}
vec3 ground(vec3 ro,vec3 rd,float t,float y0,vec3 carP,float tm){
  vec3 p=ro+rd*t; vec3 col; vec3 n=vec3(0,1,0); float spec=0., rough=.8, gao=1.;
  vec2 xz=p.xz;
  float sh=palmShadow(p);
  if(p.z>-2.6){
    // 柏油：細顆粒＋大塊補丁＋輪胎磨亮的兩條
    float g=wf(xz,9.), g2=wf(xz,1.3), g3=wn(xz,60.);
    col=vec3(.085,.083,.086)*(.75+.5*g)*(.85+.3*g2); col*=.85+.3*g3;
    float lanes=exp(-pow((p.z-.84)*3.,2.))+exp(-pow((p.z+.84)*3.,2.));
    col*=1.-.12*lanes; rough=mix(.75,.45,lanes);
    // 車道虛線（z=2.0）、路邊實線（z=-2.35），舊舊的
    float dash=step(fract((p.x+.8)/6.),.5)*step(abs(p.z-2.0),.07);
    float edge=step(abs(p.z+2.32),.07);
    float wear=smoothstep(.25,.65,wf(xz,6.));
    col=mix(col,vec3(.78,.76,.7)*(.8+.2*g),max(dash,edge)*wear*.9);
    // 車子的影子與車底接觸陰影
    vec3 cp=p-vec3(carP.x,0.,0.);
    vec2 bx=abs(cp.xz)-vec2(2.15,.92); float bd=length(max(bx,0.))+min(max(bx.x,bx.y),0.);
    sh*=.2+.8*smoothstep(-.3,.6,bd);
    float ca=0.; for(int w=0;w<4;w++){ vec2 wc=vec2(w<2?WF.x:WB.x,mod(float(w),2.)<.5?WF.z:-WF.z); vec2 dd=(cp.xz-wc)/vec2(.5,.42); ca=max(ca,exp(-dot(dd,dd)*1.3)); }
    sh*=1.-.85*ca; gao=mix(.3,1.,smoothstep(-.25,.75,bd))*(1.-.65*ca);
    if(length(cp.xz-vec2(-.5,-1.5))<5.5) sh*=carShadow(cp+vec3(0,.01,0),SUN);
    spec=.5;
  } else if(p.z>-5.45||y0>.1&&p.z>-5.5){
    if(y0<.1){ // 路緣的側面
      col=vec3(.55,.52,.48)*(.8+.3*wn(xz,20.)); n=vec3(0,0,1);
    } else {
      // 人行道：地磚
      float tx=fract(p.x*1.5), tz=fract(p.z*1.5);
      float gap=step(.04,tx)*step(.04,tz);
      col=mix(vec3(.38,.33,.3),vec3(.6,.52,.45),wf(xz,3.))*(.75+.25*gap);
      if(p.z>-2.75) col=vec3(.62,.6,.56)*(.85+.25*wn(xz,25.));   // 路緣石頂
      // 樹下的圓形植栽
      float pc=floor((p.x-1.1)/6.+.5); vec3 pb=palmBase(pc); float pr=length(p.xz-pb.xz);
      if(pr<.75) col=mix(vec3(.25,.18,.12),vec3(.12,.2,.08),wf(xz,12.))*(.7+.5*wn(xz,40.));
    }
  } else {
    // 沙灘 → 濕沙 → 浪花 → 海
    float shore=-27.+.9*sin(p.x*TAU/24.+tm*TAU/LOOP)+.5*sin(p.x*TAU/16.-tm*TAU*2./LOOP+1.);
    float dz=p.z-shore;
    float rip=sin(p.x*3.+wn(xz,2.)*6.+p.z*1.3)*.5+.5;
    vec3 sand=mix(vec3(.78,.62,.46),vec3(.92,.79,.62),wf(xz,4.))*(.9+.1*rip);
    sand*=.92+.12*wn(xz,80.);
    if(dz>0.){
      col=mix(sand*.62,sand,smoothstep(0.,4.,dz)); spec=.6*smoothstep(3.,0.,dz); rough=.25;
    } else {
      // 海：週期的波（x 每 48 公尺、時間每 3 秒接得起來）
      float ph=tm*TAU/LOOP;
      vec2 gd=vec2(0.);
      gd+=vec2(cos(p.x*TAU*3./PER+p.z*.9-ph),.9)*.04*cos(p.x*TAU*3./PER+p.z*.9-ph);
      gd+=vec2(.35,1.4)*.03*cos(p.x*TAU*5./PER+p.z*1.4-2.*ph+1.);
      gd+=vec2(1.2,.6)*.02*cos(p.x*TAU*11./PER-p.z*2.1+ph+2.);
      gd+=vec2(-.8,2.6)*.012*cos(p.x*TAU*23./PER+p.z*2.6-3.*ph);
      n=normalize(vec3(-gd.x,1.,-gd.y));
      float dist=t;
      vec3 deep=vec3(.03,.16,.24), shal=vec3(.12,.42,.46);
      col=mix(shal,deep,smoothstep(0.,14.,-dz));
      float foam=smoothstep(1.2,0.,-dz)*smoothstep(.35,.7,wf(xz+vec2(0.,tm*0.),2.5)+.25)+exp(-pow((-dz-5.+.6*sin(p.x*TAU*2./PER-ph))*1.4,2.))*smoothstep(.45,.75,wf(xz,1.5))*.7;
      col=mix(col,vec3(.92,.9,.88),clamp(foam,0.,1.));
      spec=1.; rough=.08;
      n=normalize(mix(n,vec3(0,1,0),smoothstep(30.,120.,dist)*.6));
    }
  }
  float NL=max(dot(n,SUN),0.);
  vec3 sun=vec3(1.,.82,.62)*3.;
  vec3 c=col/PI*3.*sun*NL*sh*.95+col*mix(vec3(.3,.25,.22),vec3(.5,.54,.75),n.y*.5+.5)*.65;
  // 反射：海與濕沙反天空；路面只有一點
  vec3 rf=reflect(rd,n); float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);
  c*=gao;
  c+=sky(rf,false)*fr*spec*(1.-rough*.7)*gao;
  // 太陽在海面的閃光（背光這邊很少，主要是碎光）
  float gl=pow(max(dot(rf,SUN),0.),200.); c+=vec3(1.,.85,.6)*gl*spec*4.;
  // 霧：遠的變淡（偏天空色）
  vec3 fogc=sky(normalize(vec3(rd.x,.02,rd.z)),false);
  c=mix(c,fogc,1.-exp(-t*.006));
  return c;
}
// 欄杆（人行道靠沙灘那側）：每 2 公尺一根柱子、兩條橫桿
vec4 railing(vec3 ro,vec3 rd){
  float t=(-5.42-ro.z)/rd.z; if(t<0.) return vec4(-1.);
  vec3 p=ro+rd*t; if(p.y<.14||p.y>.98) return vec4(-1.);
  float px=abs(fract(p.x/2.)-.5)*2.;
  float post=step(px,.035);
  float r1=step(abs(p.y-.95),.025), r2=step(abs(p.y-.55),.015);
  if(post+r1+r2<.5) return vec4(-1.);
  float nx=post>.5?(fract(p.x/2.)-.5)/.0175:0.;
  return vec4(t,nx,r1>.5?1.:0.,1.);
}

vec3 render(vec2 fc,float tm){
  float carX=SPD*tm; gCarX=carX;
  float bob=.006*sin(tm*TAU*4./LOOP)+.003*sin(tm*TAU*9./LOOP+1.);
  vec2 uv=(fc-.5*R)/R.y;
  vec3 ro=vec3(carX+1.25,.74,6.4);
  vec3 ta=vec3(carX+.35,.6,0.);
  ro.y+=.004*sin(tm*TAU*3./LOOP); ro.x+=.01*sin(tm*TAU*2./LOOP+.5);   // 跟拍的一點手持晃動
  vec3 fw=normalize(ta-ro), rt=normalize(cross(fw,vec3(0,1,0))), up=cross(rt,fw);
  float fl=3.15;
  vec3 rd=normalize(fw*fl+rt*uv.x+up*uv.y);
  // 最近的東西
  float tH=1e9; vec3 col=sky(rd,true); int kind=0;
  // 地面
  float y0=-1.;
  if(rd.y<0.){
    float t14=(.14-ro.y)/rd.y, t0=-ro.y/rd.y; vec3 p14=ro+rd*t14, p0=ro+rd*t0;
    if(p14.z<-2.6&&p14.z>-5.5){ tH=t14; y0=.14; }
    else if(p14.z>=-2.6&&p0.z<-2.6){ tH=(-2.6-ro.z)/rd.z; y0=0.05; }
    else { tH=t0; y0=0.; }
    kind=1;
  }
  // 欄杆
  vec4 rl=railing(ro,rd); if(rl.x>0.&&rl.x<tH){ tH=rl.x; kind=2; }
  // 路燈
  vec3 pn; float plx; float tp=poleHit(ro,rd,pn,plx); if(tp>0.&&tp<tH){ tH=tp; kind=3; }
  // 棕櫚
  float pid=0., pi=0.;
  float xz=ro.x+rd.x*((-4.35-ro.z)/rd.z);
  float c0=floor((xz-1.1)/6.+.5);
  for(int k=-1;k<=1;k++){ float i=c0+float(k); float id; float tq=palmHit(ro,rd,i,tH,id); if(tq>0.&&tq<tH){ tH=tq; kind=4; pid=id; pi=i; } }
  // 車
  vec3 cro=ro-vec3(carX,bob,0.);
  float cid; float tc=carHit(cro,rd,cid);
  if(tc>0.&&tc<tH){ tH=tc; kind=5; }
  vec3 carP=vec3(carX,0.,0.);
  if(kind==1) col=ground(ro,rd,tH,y0,carP,tm);
  else if(kind==2){ vec3 p=ro+rd*tH; vec3 n=normalize(vec3(rl.y,rl.z>.5?.6:0.,1.)); vec3 a=vec3(.32,.33,.36); col=a/PI*3.*vec3(1.,.82,.62)*3.*max(dot(n,SUN),0.)*palmShadow(p)+a*vec3(.4,.42,.55)*.6+envR(reflect(rd,n))*.15; col=mix(col,sky(normalize(vec3(rd.x,.02,rd.z)),false),1.-exp(-tH*.006)); }
  else if(kind==3){ vec3 p=ro+rd*tH; vec3 a=vec3(.2,.21,.23); float NL=max(dot(pn,SUN),0.); col=a/PI*3.*vec3(1.,.82,.62)*3.*NL+a*vec3(.4,.42,.55)*.7+envR(reflect(rd,pn))*.25; }
  else if(kind==4){ vec3 p=ro+rd*tH; vec3 n=palmN(p,pi); col=shadePalm(p,n,rd,pid,pi); col=mix(col,sky(normalize(vec3(rd.x,.02,rd.z)),false),1.-exp(-tH*.006)); }
  else if(kind==5){
    vec3 p=cro+rd*tc; vec3 n=carN(p);
    float spin=-carX/WR;
    float sh=carShadow(p+n*.01,SUN);
    vec3 wp=p+vec3(carX,0.,0.); sh*=palmShadow(wp);
    col=shadeCar(p,n,rd,cid,spin,sh);
  }
  return col;
}
void main(){
  vec3 acc=vec3(0.);
  // 8 個取樣：時間（快門 1/60 秒）＋次像素位置一起抖
  for(int s=0;s<8;s++){
    float fs=float(s);
    vec2 jit=vec2(fract(fs*.618034+.31),fract(fs*.381966+.77))-.5;
    float tm=T+(fs+.5)/8.*(1./120.);
    vec3 c=render(gl_FragCoord.xy+jit,mod(tm,LOOP));
    acc+=c;
  }
  vec3 col=acc/8.;
  col*=.82; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.12);
  vec2 q=gl_FragCoord.xy/R; col*=.9+.1*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y),.15);
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  col+=(h2(gl_FragCoord.xy+FR*17.31)-.5)*.018;   // 一點底片顆粒
  gl_FragColor=vec4(col,1.);
}`;
  let gl = null; let cv = null; let U = null;
  function init(w, h) {
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['R', 'T', 'FR'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
  }
  // 第 frame 格（每秒 fps 格）；回傳畫布。分成幾條橫帶畫，免得一次算太久被瀏覽器判定當掉
  function frame(i, fps, w, h) {
    if (!gl || cv.width !== w || cv.height !== h) init(w, h);
    gl.viewport(0, 0, w, h); gl.uniform2f(U.R, w, h); gl.uniform1f(U.T, i / fps); gl.uniform1f(U.FR, i);
    gl.enable(gl.SCISSOR_TEST);
    const band = 16;
    for (let y = 0; y < h; y += band) { gl.scissor(0, y, w, band); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
    gl.disable(gl.SCISSOR_TEST);
    return cv;
  }
  window.RealDrive = { frame, LOOP: 3 };
})();
