/*
 * 貼紙的 3D 算圖（版本 639；使用者 2026/12/25「物件能像3D大道的圖片一樣寫實嗎」）。
 * 跟 3D 大道同一種做法：每個物件用距離場建模（球、椰子、陽傘、冰棒、墨鏡、紅鶴泳圈、衝浪板、小島、太陽），
 * 光線步進求交，主光（暖色太陽）＋天空環境光、柔和陰影、環境遮蔽、菲涅耳反射、粗糙度高光、冰棒與泳圈的透光，
 * 地面只留落影（透明背景）。在開發環境由 build.js 用無頭瀏覽器跑一次、存成圖，網站上不會現場算。
 * window.RealSDF.render(name, size) → 透明底的 canvas（先算 2 倍再縮小＝抗鋸齒）。
 */
(function () {
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float OBJ; uniform vec4 CAM; uniform vec3 TGT;
const float PI=3.14159265;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float sdCap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-r;}
float sdCapT(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r0,r1,h);}
float sdEll(vec3 p,vec3 r){float k0=length(p/r);float k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float sdRBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float sdTorus(vec3 p,vec2 t){vec2 q=vec2(length(p.xz)-t.x,p.y);return length(q)-t.y;}
float sdCyl(vec3 p,float h,float r){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
// 棕櫚葉：沿一條往外又垂下的弧，葉片是一片片的小葉
float frond(vec3 p,vec3 base,float ang,float len,float lift,out float along){
  float best=1e9; along=0.;
  vec3 dir=vec3(cos(ang),0.,sin(ang));
  vec3 prev=base;
  for(int i=1;i<=5;i++){
    float s=float(i)/5.;
    vec3 cur=base+dir*s*len+vec3(0.,len*((.3+lift)*s-(1.05+lift*.6)*s*s),0.);
    vec3 ba=cur-prev; vec3 pa=p-prev; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
    vec3 q=pa-ba*h; float ss=(float(i-1)+h)/5.;
    vec3 t=normalize(ba); vec3 sd=normalize(cross(t,vec3(0,1,0))); vec3 nm=cross(sd,t);
    float x=dot(q,sd), y=dot(q,nm)+abs(x)*.9+x*x*1.4;   // 小葉往兩邊斜斜垂下
    float W=.3*len*sin(PI*min(ss*1.05,1.))*(.3+.7*ss);
    float g=fract(ss*len*22.-abs(x)*7.);       // 一條一條細長的小葉（往葉尖斜）
    float cut=smoothstep(.5,.62,g)*.035;
    float leaf=max(max(abs(y)-.006,abs(x)-W),abs(dot(q,t))-.002)+cut*step(.025,abs(x));
    float rach=length(q)-.009*(1.-ss*.7);
    float d=min(leaf,rach);
    if(d<best){best=d;along=ss;}
    prev=cur;
  }
  return best;
}
// 回傳 (距離, 材質)
vec2 map(vec3 p){
  vec2 r=vec2(1e9,0.);
  if(OBJ<.5){ // 海灘球
    r=vec2(length(p-vec3(0,.92,0))-.92,1.);
  } else if(OBJ<1.5){ // 椰子飲料
    vec3 q=p-vec3(0,.78,0);
    float shell=sdEll(q,vec3(.86,.8,.86)); shell+= (fbm3(vec3(atan(q.z,q.x)*6.,q.y*14.,0.))-.5)*.012;
    float cut=q.y-.42; float d=max(shell,cut);
    float inner=sdEll(q,vec3(.74,.68,.74)); d=max(d,-max(inner,-1.)); // 殼有厚度
    float milk=max(sdEll(q,vec3(.73,.67,.73)),q.y-.33);
    r=vec2(d,2.); if(milk<r.x) r=vec2(milk,3.);
    float straw=sdCap(p,vec3(.18,.95,.06),vec3(.5,2.05,.2),.045); if(straw<r.x) r=vec2(straw,4.);
    float stick=sdCap(p,vec3(-.2,1.,-.05),vec3(-.42,1.95,-.1),.012); if(stick<r.x) r=vec2(stick,6.);
    vec3 u=p-vec3(-.42,1.95,-.1); float um=max(abs(length(u-vec3(0,-.32,0))-.4)-.008,-u.y-.0); um=max(um,length(u.xz)-.33);
    if(um<r.x) r=vec2(um,5.);
  } else if(OBJ<2.5){ // 太陽
    r=vec2(length(p-vec3(0,0,0))-.62,7.);
  } else if(OBJ<3.5){ // 陽傘
    vec3 c=p-vec3(0,1.55,0); c.xy=rot(.12)*c.xy;
    float ang=atan(c.z,c.x); float ribs=1.-.035*abs(sin(ang*4.));
    float dome=abs(length((c-vec3(0,-.55,0))/vec3(ribs*1.15,1.,ribs*1.15))-.85)-.012;
    dome=max(dome,-(c.y+.02-.06*abs(sin(ang*4.))));
    r=vec2(dome*.8,8.);
    float pole=sdCap(p,vec3(-.1,0.,0),vec3(.0,1.75,0),.028); if(pole<r.x) r=vec2(pole,9.);
    float tip=length(c-vec3(0,.22,0))-.04; if(tip<r.x) r=vec2(tip,9.);
  } else if(OBJ<4.5){ // 冰棒
    vec3 q=p-vec3(0,1.15,0);
    float body=sdRBox(q,vec3(.42,.66,.15),.15);
    float dr=1e9; for(int i=0;i<3;i++){float fi=float(i);vec3 dp=q-vec3(-.28+fi*.27,-.66-.06*fi*(2.-fi),.08);dr=min(dr,sdCap(q,dp+vec3(0,.12,0)+q-q,dp,.055+.012*fi));}
    body=smin(body,dr,.06);
    r=vec2(body,10.);
    float stick=sdRBox(p-vec3(0,.28,0),vec3(.1,.38,.035),.05); if(stick<r.x) r=vec2(stick,6.);
  } else if(OBJ<5.5){ // 墨鏡
    vec3 q=p-vec3(0,.55,0);
    vec2 l=vec2(abs(q.x)-.48,q.y);   // 左右對稱
    vec2 bq=abs(l)-vec2(.3,.18); float d2=length(max(bq,0.))+min(max(bq.x,bq.y),0.)-.1;
    d2=max(d2,length(l*vec2(.8,1.)-vec2(0,.16))-.42);
    float lz=q.z+l.x*l.x*.25;           // 鏡片微微彎
    float lens=max(d2,abs(lz)-.012); r=vec2(lens,11.);
    float frame=max(abs(d2)-.028,abs(lz)-.04);
    float bar=sdRBox(q-vec3(0,.27,0),vec3(.88,.025,.03),.02);
    float bridge=sdCap(q,vec3(-.14,.2,0),vec3(.14,.2,0),.026);
    vec3 qa=vec3(abs(q.x),q.y,q.z); float temples=sdCap(qa,vec3(.9,.25,-.02),vec3(.96,.2,-1.),.022);
    float f=min(min(frame,bar),min(bridge,temples)); if(f<r.x) r=vec2(f,12.);
  } else if(OBJ<6.5){ // 紅鶴泳圈
    vec3 q=p-vec3(0,.3,0);
    float ring=sdTorus(q,vec2(.86,.3)); r=vec2(ring,13.);
    vec3 P0=vec3(.62,.38,0.),P1=vec3(.82,.8,0.),P2=vec3(.62,1.2,0.),P3=vec3(.7,1.62,0.),P4=vec3(.88,1.72,0.);
    float neck=min(min(sdCapT(q,P0,P1,.2,.14),sdCapT(q,P1,P2,.14,.12)),sdCapT(q,P2,P3,.12,.11));
    float head=smin(length(q-P4)-.17,sdCapT(q,P3,P4,.11,.15),.05);
    float b=smin(smin(ring,neck,.12),head,.05); r=vec2(b,13.);
    float beak=sdCapT(q,P4+vec3(.12,-.02,0),P4+vec3(.36,-.18,0),.07,.025); if(beak<r.x) r=vec2(beak,14.);
    float eye=length(q-(P4+vec3(.06,.06,.13)))-.035; if(eye<r.x) r=vec2(eye,15.);
  } else if(OBJ<7.5){ // 衝浪板
    vec3 q=p-vec3(0,.98,0); q.xy=rot(-.38)*q.xy; q.yz=rot(.2)*q.yz;
    float board=sdEll(q,vec3(.34,1.08,.075)); r=vec2(board,16.);
    float fin=sdRBox(q-vec3(0,-.85,-.12),vec3(.012,.08,.07),.01); if(fin<r.x) r=vec2(fin,16.);
    float water=sdEll(p-vec3(.05,0.,0),vec3(.95,.03,.6)); water+=sin(length(p.xz)*20.)*.004; if(water<r.x) r=vec2(water,17.);
    float spl=1e9; for(int i=0;i<6;i++){float fi=float(i); vec3 c=vec3(-.35+fi*.13,.08+h2(vec2(fi,1.))*.18,.15-h2(vec2(fi,3.))*.3); spl=min(spl,length(p-c)-.04-h2(vec2(fi,5.))*.035);} if(spl<r.x) r=vec2(spl,17.);
  } else if(OBJ>8.5){ // 大道上的棕櫚（3D 大道的看板用；底部就是樹根）
    float tr=1e9; vec3 a=vec3(0.,-.05,0.);
    for(int i=1;i<=8;i++){float s=float(i)/8.; vec3 b=vec3(.42*s*s,2.45*s,.04*s); tr=min(tr,sdCapT(p,a,b,.13-.05*s+.01*sin(s*90.),.125-.05*s)); a=b;}
    r=vec2(tr,20.);
    vec3 top=vec3(.42,2.5,.04); float al;
    for(int i=0;i<14;i++){float fi=float(i); float d=frond(p,top,fi*.449+.2+.12*sin(fi*3.1),1.25+.3*sin(fi*2.3),.35*sin(fi*1.9+1.)-.05,al); if(d<r.x) r=vec2(d*.7,21.+al*.9);}
    float nut=min(min(length(p-(top+vec3(.08,-.16,.1)))-.1,length(p-(top+vec3(-.08,-.14,-.06)))-.095),length(p-(top+vec3(.02,-.2,-.1)))-.09); if(nut<r.x) r=vec2(nut,2.);
  } else { // 小島
    float sand=sdEll(p-vec3(0,-.05,0),vec3(.95,.3,.72)); sand+=(fbm3(p*6.)-.5)*.02; r=vec2(sand,19.);
    float water=sdEll(p-vec3(0,.02,0),vec3(1.55,.025,1.15)); if(water<r.x) r=vec2(water,18.);
    // 樹幹：一節一節、往右彎
    float tr=1e9; vec3 a=vec3(-.05,.15,0.);
    for(int i=1;i<=6;i++){float s=float(i)/6.; vec3 b=vec3(-.05+.32*s*s,.15+1.45*s,.05*s); tr=min(tr,sdCapT(p,a,b,.085-.03*s+.008*sin(s*60.),.08-.03*s)); a=b;}
    if(tr<r.x) r=vec2(tr,20.);
    vec3 top=vec3(.27,1.6,.05); float al;
    for(int i=0;i<8;i++){float fi=float(i); float d=frond(p,top,fi*.785+.3,.9+.15*sin(fi*2.3),.1*sin(fi*1.7),al); if(d<r.x) r=vec2(d*.7,21.+al*.9);}
    float nut=min(length(p-(top+vec3(.06,-.12,.08)))-.08,length(p-(top+vec3(-.06,-.1,-.05)))-.075); if(nut<r.x) r=vec2(nut,2.);
  }
  return r;
}
vec3 nrm(vec3 p){vec2 e=vec2(.0015,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shadow(vec3 ro,vec3 rd){float res=1.,t=.02;for(int i=0;i<48;i++){float h=map(ro+rd*t).x;res=min(res,10.*h/t);t+=clamp(h,.01,.2);if(res<.002||t>6.)break;}return clamp(res,0.,1.);}
float ao(vec3 p,vec3 n){float o=0.,s=1.;for(int i=1;i<=5;i++){float h=.04*float(i);o+=(h-map(p+n*h).x)*s;s*=.7;}return clamp(1.-o*2.2,0.,1.);}
vec3 env(vec3 d){ // 天空：上藍、地平線暖、加一塊柔光箱當高光
  vec3 c=mix(vec3(.95,.82,.7),vec3(.45,.62,.92),smoothstep(-.1,.6,d.y));
  c=mix(c,vec3(.55,.45,.42),smoothstep(0.,-.4,d.y));
  c+=vec3(1.,.95,.88)*2.5*smoothstep(.82,.95,dot(d,normalize(vec3(-.45,.75,.5))));
  return c;
}
const vec3 LD=vec3(-.32,1.,.62);
// 材質：顏色、粗糙度、金屬、透光
void mat(float id,vec3 p,vec3 n,out vec3 alb,out float rough,out float metal,out float sss,out vec3 emi){
  alb=vec3(.8);rough=.5;metal=0.;sss=0.;emi=vec3(0);
  if(id<1.5){ vec3 q=p-vec3(0,.92,0); q.xz=rot(.5)*q.xz; float a=atan(q.z,q.x); float seg=floor((a+PI)/(PI/3.));
    vec3 cols=mod(seg,2.)<.5?(seg<1.?vec3(.9,.06,.25):seg<3.?vec3(.0,.5,.62):vec3(1.,.6,.02)):vec3(.92,.91,.87);
    alb=cols; if(abs(q.y)>.86) alb=vec3(.95,.94,.9); rough=.18; }
  else if(id<2.5){ float f=fbm3(vec3(atan(p.z,p.x)*8.,p.y*30.,length(p.xz)*4.)); alb=mix(vec3(.13,.065,.03),vec3(.32,.18,.09),f); rough=.8; }
  else if(id<3.5){ alb=vec3(.97,.94,.86); rough=.35; sss=.5; }
  else if(id<4.5){ float st=step(.5,fract(p.y*5.)); alb=mix(vec3(.95,.2,.45),vec3(.98,.95,.95),st); rough=.25; }
  else if(id<5.5){ alb=vec3(1.,.55,.15); rough=.6; sss=.6; }
  else if(id<6.5){ float g=fbm3(vec3(p.x*3.,p.y*40.,p.z*3.)); alb=mix(vec3(.72,.52,.3),vec3(.88,.7,.48),g); rough=.7; }
  else if(id<7.5){ float g=fbm3(p*7.)*.55+fbm3(p*30.)*.45; float limb=pow(max(dot(n,normalize(vec3(sin(.0),0.,1.))),0.),.4); emi=mix(vec3(1.,.38,.04),vec3(1.,.82,.3),smoothstep(.3,.72,g)*.75+limb*.25)*(.72+limb*.45); alb=vec3(0); }
  else if(id<8.5){ vec3 c=p-vec3(0,1.55,0); float a=atan(c.z,c.x); float st=step(.5,fract((a+PI)/(PI/4.))); alb=mix(vec3(.78,.08,.24),vec3(.96,.94,.9),st); rough=.75; sss=.7; }
  else if(id<9.5){ alb=vec3(.92,.9,.86); rough=.3; metal=.2; }
  else if(id<10.5){ float y=p.y-1.15; alb=mix(vec3(1.,.62,.1),vec3(.86,.18,.42),smoothstep(-.05,.08,y)); rough=.55+.25*fbm3(p*30.); sss=.8; }
  else if(id<11.5){ float y=p.y-.55; alb=mix(vec3(1.,.55,.25),vec3(.18,.08,.3),smoothstep(-.2,.2,y))*.35; rough=.04; metal=.0; }
  else if(id<12.5){ alb=vec3(1.,.78,.36); rough=.22; metal=1.; }
  else if(id<13.5){ alb=vec3(.97,.2,.5); rough=.14; sss=.5; }
  else if(id<14.5){ float tipk=smoothstep(.05,.2,p.x-1.05); alb=mix(vec3(.98,.95,.9),vec3(.08,.06,.08),tipk); rough=.3; }
  else if(id<15.5){ alb=vec3(.02); rough=.1; }
  else if(id<16.5){ vec3 q=p-vec3(0,.98,0); q.xy=rot(-.38)*q.xy; float st=step(abs(q.y-.12),.08)*1.+step(abs(q.y+.08),.05)*2.;
    alb=st>1.5?vec3(.08,.66,.7):st>.5?vec3(.92,.2,.4):vec3(.97,.96,.93); if(abs(q.x)<.012) alb=vec3(.55,.42,.28); rough=.15; }
  else if(id<17.5){ alb=vec3(.35,.78,.85); rough=.06; sss=.4; }
  else if(id<18.5){ alb=mix(vec3(.2,.75,.82),vec3(.9,.98,1.),smoothstep(1.0,1.12,length(p.xz/vec2(1.35,1.)))); rough=.07; sss=.4; }
  else if(id<19.5){ alb=mix(vec3(.93,.8,.58),vec3(.8,.64,.42),fbm3(p*14.)); if(p.y<.04) alb=mix(alb,vec3(.6,.55,.45),.5); rough=.9; }
  else if(id<20.5){ float ring=step(.6,fract(p.y*9.)); alb=mix(vec3(.42,.32,.24),vec3(.26,.19,.14),ring)*(.8+.4*fbm3(p*25.)); rough=.85; }
  else { float al=id-21.; alb=mix(vec3(.03,.15,.04),vec3(.15,.34,.07),al)*(.75+.5*fbm3(p*20.)); rough=.7; sss=.7; }
}
vec4 shade(vec3 ro,vec3 rd){
  float t=0.; vec2 h; bool hit=false;
  for(int i=0;i<160;i++){ h=map(ro+rd*t); if(h.x<.0008*t){hit=true;break;} t+=h.x*.85; if(t>14.)break; }
  vec3 L=normalize(LD);
  if(!hit){
    // 地面（y=0）只留落影
    float tg=-ro.y/rd.y;
    if(rd.y<0.&&tg>0.&&OBJ!=2.&&OBJ<8.5){ vec3 g=ro+rd*tg; float s=shadow(g+vec3(0,.002,0),L); float o=ao(g,vec3(0,1,0)); float sh=(1.-s)*.42+(1.-o)*.35; float fade=1.-smoothstep(.8,2.,length(g.xz)); return vec4(vec3(.16,.08,.2),clamp(sh*fade,0.,.6)); }
    return vec4(0.);
  }
  vec3 p=ro+rd*t; vec3 n=nrm(p);
  vec3 alb,emi; float rough,metal,sss; mat(h.y,p,n,alb,rough,metal,sss,emi);
  if(h.y>1.5&&h.y<2.5){ n=normalize(n+(vec3(fbm3(p*40.),fbm3(p*40.+3.),fbm3(p*40.+7.))-.5)*.35); }   // 椰殼纖維
  if(h.y>18.5&&h.y<19.5){ n=normalize(n+(vec3(fbm3(p*60.),0.,fbm3(p*60.+5.))-.5)*.25); }
  if(h.y>17.5&&h.y<18.5||h.y>16.5&&h.y<17.5){ n=normalize(n+vec3(sin(p.x*30.+p.z*8.),0.,cos(p.z*26.-p.x*6.))*.06); }
  vec3 V=-rd; vec3 H=normalize(L+V);
  float NL=max(dot(n,L),0.); float NV=max(dot(n,V),.001); float NH=max(dot(n,H),0.);
  float sh=shadow(p+n*.004,L); float o=ao(p,n);
  float a2=max(rough*rough,.002); a2*=a2; float D=a2/(PI*pow(NH*NH*(a2-1.)+1.,2.));
  vec3 F0=mix(vec3(.04),alb,metal); vec3 F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.);
  float k=(rough+1.)*(rough+1.)/8.; float G=NL/(NL*(1.-k)+k)*NV/(NV*(1.-k)+k);
  vec3 spec=D*F*G/(4.*NL*NV+.001);
  vec3 sun=vec3(1.,.93,.82)*3.;
  vec3 dif=alb*(1.-metal);
  vec3 col=(dif/PI*3.1+spec)*sun*NL*sh;
  // 透光：光從背面透過來（冰棒、泳圈、布、葉子）
  col+=alb*sss*pow(max(dot(V,-L),0.)*.5+.5,3.)*.35*sun*(1.-NL)*.4;
  col+=dif*mix(vec3(.55,.45,.4),vec3(.62,.72,.95),n.y*.5+.5)*.55*o;   // 天空環境光
  vec3 rf=reflect(rd,n); vec3 Fe=F0+(1.-F0)*pow(1.-NV,5.);
  col+=env(rf)*Fe*(1.-rough*.85)*o*.9;
  col+=emi;
  return vec4(col,1.);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;
  float dist=CAM.x, elev=CAM.y, yaw=CAM.z, fl=CAM.w;
  vec3 ro=TGT+dist*vec3(sin(yaw)*cos(elev),sin(elev),cos(yaw)*cos(elev));
  vec3 fw=normalize(TGT-ro),rt=normalize(cross(fw,vec3(0,1,0))),up=cross(rt,fw);
  vec3 rd=normalize(fw*fl+rt*uv.x+up*uv.y);
  vec4 c=shade(ro,rd);
  if(OBJ>1.5&&OBJ<2.5){ // 太陽的光暈（背景也會亮）
    vec3 cc=TGT; float d=length(cross(rd,cc-ro)); float glow=exp(-max(d-.6,0.)*4.)*(1.-c.a)*smoothstep(.5,.36,length(uv));
    c.rgb+=vec3(1.,.62,.25)*glow*1.2; c.a=max(c.a,clamp(glow*.9,0.,1.));
  }
  vec3 col=c.rgb*.78; col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.08); col=max(col,0.);
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  gl_FragColor=vec4(col*c.a,c.a);
}`;
  const OBJS = { ball: 0, drink: 1, sun: 2, umbrella: 3, pop: 4, shades: 5, flamingo: 6, surf: 7, island: 8, palm: 9 };
  // 相機：距離、仰角、方位、焦距；看的點
  const CAMS = {
    ball: [[7.6, 0.32, 0.25, 3.2], [0, 0.82, 0]], drink: [[7.2, 0.3, 0.3, 3.1], [0, 1.0, 0]], sun: [[6, 0, 0, 3.2], [0, 0, 0]],
    umbrella: [[5.8, 0.3, 0.5, 3.1], [0, 1.0, 0]], pop: [[6.4, 0.28, 0.45, 3.2], [0, 0.95, 0]], shades: [[6.6, 0.25, 0.3, 3.2], [0, 0.55, 0]],
    flamingo: [[7.4, 0.38, 0.5, 3.1], [0.1, 0.8, 0]], surf: [[6.9, 0.3, 0.5, 3.2], [0, 0.95, 0]], island: [[7.6, 0.35, 0.4, 3.1], [0.05, 0.8, 0]],
    palm: [[10.2, 0.04, 0.3, 3], [0.3, 1.66, 0]],
  };
  let gl = null; let cv = null; let U = null;
  function init(size) {
    cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['R', 'OBJ', 'CAM', 'TGT'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
  }
  function render(name, size) {
    const big = size * 2;
    if (!gl || cv.width !== big) init(big);
    const [c, t] = CAMS[name];
    gl.viewport(0, 0, big, big); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.R, big, big); gl.uniform1f(U.OBJ, OBJS[name]); gl.uniform4f(U.CAM, c[0], c[1], c[2], c[3]); gl.uniform3f(U.TGT, t[0], t[1], t[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const o = document.createElement('canvas'); o.width = size; o.height = size;
    const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, size, size);
    return o;
  }
  window.RealSDF = { render, names: Object.keys(OBJS).filter((k) => k !== 'palm') };
})();
