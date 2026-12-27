/*
 * 3D 大道（版本 637；使用者 2026/12/25「我想把 fable 所有的用量用在系統的特效和視覺效果上」「我想要你設計出來我能大吃一驚的」→ 對提案說「好」）。
 * 名單頁最上面三格海報的後面，換成一扇看得進去的窗：即時算出來的天空、雲、夕陽與海面波光，海邊大道、棕櫚、對岸的城市，
 * 一台超跑沿著大道開過去，濕的路面映著車與天色；滑鼠一動或手機一傾斜，視角跟著轉（前後景深的位移是真的）。
 * 天色跟著真實時間走：白天、黃昏、入夜（城市的窗戶一扇一扇亮、星星、月亮；不是黑底，是深藍紫的夜空）。
 *
 * 只畫在三格那一塊；捲出畫面、捲動中、詳細頁打開、分頁在背景時完全不畫。解析度自己降（版本 639 起最多 2 倍、總共不超過 40 萬點），每秒最多 30 格；
 * 一格畫太久就再降，還是太慢就停在最後一格不動。沒有 WebGL、著色器編不過、自動化瀏覽器、減少動態效果 → 什麼都不做，三格照舊是寫實圖。
 * 不用任何函式庫：一支片段著色器（光線求交：地面、海、六棟樓、看板式的棕櫚與超跑），貼圖用 real-data.js 已經有的寫實圖。
 */
(function () {
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__force3d && !window.__forceFilm;
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = window.RealData;
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float T; uniform vec3 RO; uniform vec2 ANG; uniform float LIT; uniform float FW; uniform float TOD; uniform float WET; uniform vec4 CARA; uniform vec4 CARB; uniform vec4 BOAT; uniform vec4 SKY1; uniform vec4 SKY2; uniform float P3D;
uniform sampler2D PALM; uniform sampler2D PALM2; uniform sampler2D CAR; uniform sampler2D PHOTO; uniform float PH; uniform sampler2D SIGN; uniform float SIGNN; uniform float LAMP;
const float PI=3.14159265;
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
float fbm3(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
// 天色：TOD 0＝白天、.5＝黃昏、1＝入夜
vec3 sunDir(){float e=mix(.55,-.02,smoothstep(0.,.62,TOD));e=mix(e,-.25,smoothstep(.62,1.,TOD));return normalize(vec3(.35,e,-1.));}
vec3 skyBase(vec3 rd){
  float y=max(rd.y,0.);
  vec3 dz=vec3(.08,.32,.9),dh=vec3(.66,.84,1.);
  vec3 sz=vec3(.16,.09,.38),sh=vec3(1.15,.42,.2);
  vec3 nz=vec3(.12,.14,.4),nh=vec3(.45,.28,.58);
  float a=smoothstep(0.,.55,TOD),b=smoothstep(.55,1.,TOD);
  vec3 z=mix(mix(dz,sz,a),nz,b),h=mix(mix(dh,sh,a),nh,b);
  return mix(h,z,pow(y,.55));
}
// 煙火（約到拜訪那一下）：FW＝放了幾秒；三發，金、粉、青，炸開、往下掉、慢慢熄
vec3 fireworks(vec3 rd){
  if(FW<0.||FW>7.) return vec3(0);
  vec3 c=vec3(0);
  for(int i=0;i<3;i++){
    float fi=float(i); float t=FW-fi*.75; if(t<0.||t>3.4) continue;
    vec3 ce=normalize(vec3(-.32+fi*.34+h1(fi)*.08,.2+h1(fi+4.)*.1,-1.));
    vec3 ax=normalize(cross(ce,vec3(0,1,0))),ay=cross(ax,ce);
    vec2 q=vec2(dot(rd,ax),dot(rd,ay))/max(dot(rd,ce),.01);
    q.y+=t*t*.006;
    float rad=.13*(1.-exp(-t*2.6));
    float a=atan(q.y,q.x); float seg=floor(a/6.2832*36.+18.); float ac=(seg+.5)/36.*6.2832-3.1416;
    float rr=rad*(.75+.25*h1(seg+fi*9.));
    vec2 sp=vec2(cos(ac),sin(ac))*rr;
    float d=length(q-sp); float trail=length(q-sp*.8);
    float fade=exp(-t*1.2)*smoothstep(0.,.08,t);
    vec3 col=i==0?vec3(1.,.7,.2):i==1?vec3(1.,.25,.6):vec3(.3,.85,1.);
    c+=col*(exp(-d*d*1.2e4)*14.+exp(-trail*trail*4e3)*3.)*fade*(.7+.3*sin(T*40.+seg));
    c+=col*exp(-dot(q,q)*60.)*.25*exp(-t*3.);
  }
  return c;
}
// 天上的小劇情：飛機拉出一條雲（SKY1.xy）、流星（SKY2.zw）
vec3 skyEvents(vec3 rd){
  vec3 c=vec3(0);
  if(SKY1.y>.5){
    float k=SKY1.x; vec3 a=normalize(vec3(mix(-1.4,1.4,k),.34+.06*k,-1.)); vec3 b=normalize(vec3(mix(-1.4,1.4,max(k-.45,0.)),.34+.06*max(k-.45,0.),-1.));
    vec3 ba=b-a; float h=clamp(dot(rd-a,ba)/dot(ba,ba),0.,1.); float d=length(rd-a-ba*h);
    float w=.0012+h*.004; float trail=exp(-d*d/(w*w))*(1.-h)*.9*smoothstep(0.,.08,k)*(1.-smoothstep(.85,1.,k));
    c+=mix(vec3(1.),vec3(1.,.8,.65),smoothstep(.2,.6,TOD))*trail*.8;
    float pd=length(rd-a); c+=vec3(1.)*exp(-pd*pd*4e5)*1.5;
    c+=vec3(1.,.2,.2)*exp(-pd*pd*1.5e6)*step(.5,fract(T*1.6))*2.;
  }
  if(SKY2.w>.5){
    float k=SKY2.z; vec3 a=normalize(vec3(.2-k*.7,.42-k*.18,-1.)); vec3 b=normalize(vec3(.2-k*.7+.16,.42-k*.18+.05,-1.));
    vec3 ba=b-a; float h=clamp(dot(rd-a,ba)/dot(ba,ba),0.,1.); float d=length(rd-a-ba*h);
    c+=vec3(.85,.9,1.)*exp(-d*d*2e6)*(1.-h)*sin(k*3.1416)*2.5*smoothstep(.6,1.,TOD);
  }
  return c;
}
vec3 sky(vec3 rd,bool cl){
  vec3 s=sunDir(); vec3 c=skyBase(rd);
  float d=max(dot(rd,s),0.);
  float dusk=smoothstep(.2,.55,TOD)*(1.-smoothstep(.75,.95,TOD));
  c+=vec3(1.,.55,.25)*pow(d,5.)*(.3+dusk*1.1)+vec3(1.,.8,.5)*pow(d,40.)*(1.+dusk)+vec3(1.,.9,.7)*pow(d,400.)*2.;
  c+=vec3(1.,.95,.8)*smoothstep(.9986,.9992,d)*(1.-smoothstep(.85,1.,TOD))*4.;
  float night=smoothstep(.7,1.,TOD);
  if(rd.y>0.){
    if(night>0.){vec2 g=floor(rd.xz/(rd.y+.15)*220.);float st=step(.9965,h2(g))*(.5+.5*sin(T*2.+h2(g+3.)*30.));c+=st*night*vec3(1.,.95,.9)*smoothstep(0.,.08,rd.y);
      vec3 mo=normalize(vec3(-.55,.32,-1.));float md=dot(rd,mo);c+=vec3(1.,.96,.86)*smoothstep(.9994,.9997,md)*night*1.4+vec3(.5,.5,.8)*pow(max(md,0.),40.)*.25*night;}
    if(cl){
      vec2 p=rd.xz/(rd.y+.035)*.9+vec2(T*.012,0.);
      float n=fbm(p*.9);float n2=fbm(p*.9+s.xz*.08);
      float a=smoothstep(.42,.72,n)*smoothstep(.0,.06,rd.y);
      vec3 lit=mix(vec3(1.),vec3(1.,.62,.42),dusk); lit=mix(lit,vec3(.42,.38,.62),night);
      vec3 shd=mix(vec3(.62,.66,.78),vec3(.5,.28,.45),dusk); shd=mix(shd,vec3(.18,.16,.36),night);
      vec3 cc=mix(shd,lit,clamp(.5+(n-n2)*6.,0.,1.));
      cc+=vec3(1.,.7,.45)*pow(d,8.)*a*(.6+dusk);
      c=mix(c,cc,a*.92);
    }
    c+=fireworks(rd)+skyEvents(rd);
  }
  return c;
}
// 六棟樓（左邊的城市；x 越左越遠）
vec2 boxHit(vec3 ro,vec3 rd,vec3 lo,vec3 hi){vec3 i=1./rd;vec3 t0=(lo-ro)*i,t1=(hi-ro)*i;vec3 a=min(t0,t1),b=max(t0,t1);float tn=max(max(a.x,a.y),a.z),tf=min(min(b.x,b.y),b.z);return vec2(tn,tf);}
vec4 city(vec3 ro,vec3 rd,out vec3 nrm,out vec3 hp,out float id){
  float best=1e9;id=-1.;nrm=vec3(0);hp=vec3(0);
  for(int k=0;k<7;k++){
    float fk=float(k);
    vec3 lo=vec3(-16.-fk*9.-h1(fk)*4.,0.,-34.-h1(fk+9.)*30.);
    vec3 hi=lo+vec3(5.+h1(fk+3.)*4.,10.+h1(fk+5.)*22.,5.+h1(fk+7.)*5.);
    vec2 t=boxHit(ro,rd,lo,hi);
    if(t.x>0.&&t.x<t.y&&t.x<best){best=t.x;id=fk;hp=ro+rd*t.x;vec3 c=(lo+hi)*.5,e=(hi-lo)*.5;vec3 q=(hp-c)/e;vec3 aq=abs(q);nrm=aq.x>aq.y&&aq.x>aq.z?vec3(sign(q.x),0,0):aq.y>aq.z?vec3(0,sign(q.y),0):vec3(0,0,sign(q.z));}
  }
  return vec4(best);
}
float shoreZ(float x){return -13.+sin(x*.23+1.)*.7+sin(x*.07)*1.2;}
float waveH(vec2 p){return sin(p.x*.6+T*1.1)*.05+sin(p.y*1.3-T*1.6+p.x*.4)*.035+sin((p.x+p.y)*2.7+T*2.4)*.012+(vn(p*vec2(.9,2.2)+vec2(T*.25,-T*.4))-.5)*.06;}
vec3 waterN(vec2 p,float dist){float e=.05;float s=1./(1.+dist*.03);float h=waveH(p);return normalize(vec3(-(waveH(p+vec2(e,0))-h)/e*s,1.,-(waveH(p+vec2(0,e))-h)/e*s));}
// 看板：在 z=pz 的垂直平面，中心 x、底 y=0、寬 w、高 h；回傳顏色與 alpha
vec4 board(vec3 ro,vec3 rd,float pz,float x,float w,float h,float flip,float sway,int which,out float t){
  t=(pz-ro.z)/rd.z; if(t<=0.) return vec4(0);
  vec3 p=ro+rd*t; vec2 uv=vec2((p.x-(x-w*.5))/w,1.-p.y/h);
  uv.x+=sway*(1.-uv.y)*(1.-uv.y)*.06;
  // 先取樣再判斷在不在圖裡（版本 640）：以前在圖外面就提早 return，圖邊上的像素算不出縮圖層級、取到最小那層的平均色，
  // 天空裡就多出一條條細細的直線（手機上最明顯）
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  vec2 su=clamp(uv,0.,1.); if(flip>.5) su.x=1.-su.x;
  vec4 c=which==0?texture2D(PALM,su):which==1?texture2D(PALM2,su):texture2D(CAR,su);
  c.a*=smoothstep(.03,.12,c.a)*inside;
  return c;
}
vec3 carTint(vec3 c,float k);
vec3 light(){return mix(mix(vec3(1.),vec3(1.,.72,.6),smoothstep(.2,.6,TOD)),vec3(.36,.36,.58),smoothstep(.65,1.,TOD));}
vec3 scene(vec3 ro,vec3 rd,out float tHit){
  vec3 col; tHit=1e9;
  vec3 n,hp; float id; float tb=city(ro,rd,n,hp,id).x;
  float tg=rd.y<0.?-ro.y/rd.y:1e9;
  float night=smoothstep(.62,1.,TOD);
  if(tb<tg&&tb<1e8){
    tHit=tb; vec3 s=sunDir(); float df=max(dot(n,s),0.);
    // 版本 640：大樓改成真的帷幕牆／水泥樓——玻璃反射天空（越斜越亮）、細窗框、每層樓的樓板、底部比較暗；
    // 遠的窗格小於一個像素時淡成平均色（不再像方格紙），越遠越霧
    float style=step(.45,h1(id+11.));                                   // 0 玻璃帷幕、1 水泥樓
    vec2 f=n.x!=0.?hp.zy:hp.xy; vec2 cell=style<.5?vec2(1.1,.9):vec2(1.5,1.05);
    vec2 g=floor(f*cell); vec2 fr=fract(f*cell);
    float pxs=tb/(R.y*1.6);                                              // 一個像素在牆上多寬
    float detail=clamp(1.5-pxs*cell.x*2.5,0.,1.);
    float mx=style<.5?.07:.2, my=style<.5?.16:.26;
    float wx=smoothstep(mx-.03,mx+.03,fr.x)*smoothstep(1.-mx+.03,1.-mx-.03,fr.x);
    float wy=smoothstep(my-.03,my+.03,fr.y)*smoothstep(1.-.08+.03,1.-.08-.03,fr.y);
    float win=mix((1.-2.*mx)*(1.-my-.08),wx*wy,detail)*step(n.y,.5);
    vec3 rf=reflect(rd,n); float fres=.1+.9*pow(1.-max(dot(-rd,n),0.),4.);
    vec3 glass=mix(vec3(.07,.12,.19),skyBase(rf)*(style<.5?1.:.8),.3+fres*.6);
    glass*=.86+.28*h2(vec2(g.y*3.1+id,floor(g.x/4.)));                  // 每層、每幾片玻璃反光不太一樣
    glass+=vec3(1.,.85,.6)*pow(max(dot(rf,s),0.),24.)*(1.-night)*.6;     // 太陽在玻璃上的反光
    vec3 frame=(style<.5?vec3(.52,.58,.68):mix(vec3(.82,.76,.68),vec3(.7,.66,.64),h1(id+4.)))*(.32+.68*df)*light()+skyBase(vec3(0,1,0))*.1;
    if(n.y>.5) frame=vec3(.5,.48,.52)*light();
    float lit=step(1.-night*.42-.04,h2(g+id*7.));   // 入夜約四成的窗亮著
    // 本週拜訪達標／收工：整條街的窗都亮起來（版本 645）
    float on=max(lit*night,LAMP*step(.3,h2(g+id*3.1)));
    // 今天打一通，就有一扇窗亮成金色（白天也看得到）；剛打的那扇亮最亮
    float rk=h2(g*1.37+id*13.1); float call=step(rk*50.,LIT); float fresh=smoothstep(1.,0.,LIT-rk*50.);
    vec3 warm=mix(vec3(1.25,.8,.42),vec3(.95,.97,1.05),step(.7,h2(g+id*5.3)))*(.55+.6*h2(g*1.7+id));   // 暖黃的住家、偏白的辦公室，亮度不一
    vec3 wc=mix(glass*(1.-night*.6),warm*1.3,max(on,call)*mix(.5,1.,detail));
    wc+=vec3(1.,.72,.32)*call*(1.6+fresh*3.)*(1.-night*.4);
    col=mix(frame,wc,win);
    col*=.62+.38*smoothstep(0.,7.,hp.y);                                 // 靠地面比較暗
    col=mix(col,skyBase(vec3(rd.x,.02,rd.z)),1.-exp(-tb*.012));
  } else if(tg<1e8){
    tHit=tg; vec3 p=ro+rd*tg; float sz=shoreZ(p.x)-smoothstep(-8.,-17.,p.x)*70.;   // 海岸線往城市那邊彎進去（不再一條直線切開）
    bool sea=p.z<sz;
    if(sea){
      vec3 wn=waterN(p.xz,tg); vec3 rf=reflect(rd,wn);
      float fr=.04+.96*pow(1.-max(dot(-rd,wn),0.),5.);
      vec3 deep=mix(vec3(.03,.36,.48),vec3(.08,.12,.34),night);
      vec3 sk=sky(rf,false);
      col=mix(deep*light(),sk,fr);
      float sd=max(dot(rf,sunDir()),0.);float sg=(pow(sd,90.)*4.+pow(sd,900.)*20.)*(1.-smoothstep(.8,1.,TOD));
      col+=vec3(1.,.8,.5)*sg;
      // 對岸城市的燈倒影（入夜）
      col+=vec3(1.,.7,.4)*night*step(.985,h2(floor(vec2(p.x*.5,p.z*3.+T*.6))))*smoothstep(-200.,-60.,p.z)*.8;
      float foam=smoothstep(1.4,0.,sz-p.z)*smoothstep(.45,.75,fbm3(vec2(p.x*1.4,p.z*3.)+vec2(0.,T*.5)));
      col=mix(col,vec3(1.)*light()*.95,foam*.85);
      // 海和沙灘的交界柔化（不再一階一階）
      float pz=tg/(R.y*1.6)/max(-rd.y,.02)*1.5; float sandK=smoothstep(pz,0.,sz-p.z);
      if(sandK>0.){ vec3 sand=mix(vec3(.93,.8,.6),vec3(.78,.62,.45),fbm3(p.xz*3.))*(.55+.45*max(sunDir().y+.3,0.))*light(); col=mix(col,mix(sand,col,.6),sandK*.8); }
      col=mix(col,skyBase(vec3(rd.x,.01,rd.z)),1.-exp(-tg*.0035));
    } else if(p.z<-8.6){
      // 沙灘（靠海那邊濕、會反光）
      float wet=smoothstep(1.6,0.,p.z-sz);
      vec3 sand=mix(vec3(.93,.8,.6),vec3(.78,.62,.45),fbm3(p.xz*3.))*(.55+.45*max(sunDir().y+.3,0.))*light();
      sand=mix(sand,vec3(.55,.52,.58)*light()*(.8+.2*fbm3(p.xz)),smoothstep(-11.,-18.,p.x));
      vec3 rf=reflect(rd,vec3(0,1,0)); col=mix(sand,sky(rf,false)*.8,wet*.35);
      col=mix(col,skyBase(vec3(rd.x,.01,rd.z)),1.-exp(-tg*.008));
    } else if(p.z<-7.6){
      col=vec3(.82,.76,.74)*light()*(.85+.15*step(.5,fract(p.x*.8)));
    } else if(p.z<-3.2){
      // 大道：柏油顆粒、中線虛線、路邊白線、濕的時候反光
      // 版本 645（細緻度）：大塊補丁、輪胎磨亮的兩條、細裂縫、磨舊的標線；遠的地方細節淡掉，不會閃
      float dd=length(p-ro); float near=1.-smoothstep(6.,26.,dd);
      float n1=vn(p.xz*28.); float n2=vn(p.xz*vec2(.7,2.1)+3.); float n3=vn(p.xz*90.);
      vec3 asp=vec3(.24,.22,.28)*(.8+.4*mix(.5,n1,near))*(.88+.24*n2)*(1.+(n3-.5)*.18*near)*light();
      float wear=exp(-pow((p.z+4.4)*3.,2.))+exp(-pow((p.z+6.4)*3.,2.)); asp*=1.-.1*wear;
      float crack=smoothstep(.02,.0,abs(vn(p.xz*vec2(1.3,3.7)+9.)-.5))*step(.62,vn(p.xz*.6+2.))*near; asp*=1.-.35*crack;
      float lane=step(abs(p.z+5.4),.07)*step(.45,fract(p.x/3.2));
      float edge=step(abs(p.z+3.45),.06)+step(abs(p.z+7.35),.06);
      float paint=.6+.4*smoothstep(.3,.6,vn(p.xz*vec2(6.,14.)));
      asp=mix(asp,vec3(.95,.86,.55)*light(),lane*.85*paint); asp=mix(asp,vec3(.9)*light(),edge*.8*paint);
      vec3 rf=reflect(rd,normalize(vec3(n1*.03-.015,1.,0.)));
      float fr=.06+.94*pow(1.-max(-rd.y,0.),5.);
      vec3 refl=sky(rf,false);
      // 車的倒影
      float tc; vec4 cr=board(p,rf,CARA.y,CARA.x,4.6,1.84,step(CARA.z,0.),0.,2,tc); refl=mix(refl,carTint(cr.rgb,CARA.w)*light(),cr.a*step(-40.,CARA.x));
      col=mix(asp,refl,clamp(fr*(.25+WET*.75),0.,1.));
      // 路燈照在路面上的光（入夜，或達標／收工時整條街點亮）
      float lampOn=max(smoothstep(.62,.9,TOD),LAMP);
      if(lampOn>0.){ float lx=mod(p.x+30.5,7.)-3.5; col+=vec3(1.,.72,.38)*exp(-lx*lx*.35-(p.z+7.2)*(p.z+7.2)*.5)*lampOn*.55; }
    } else {
      // 這邊的人行道
      vec2 tl=fract(p.xz*vec2(1.,1.4)); float jt=step(.95,tl.x)+step(.94,tl.y);
      col=mix(vec3(.74,.7,.72),vec3(.55,.5,.56),jt)*light();
    }
  } else { col=sky(rd,true); }
  return col;
}
// 車身換色：黃色車漆的地方換成別的顏色（亮暗照舊）
vec3 carTint(vec3 c,float k){
  if(k<.5) return c;
  float y=clamp(((c.r+c.g)*.5-c.b)*2.2,0.,1.)*smoothstep(.05,.25,c.r-c.b*.6);
  float l=dot(c,vec3(.3,.55,.15));
  vec3 tc=k<1.5?vec3(.9,.08,.07):k<2.5?vec3(.92,.92,.95):k<3.5?vec3(.1,.3,.95):k<4.5?vec3(.13,.13,.15):vec3(.1,.62,.4);
  float gain=k<1.5?2.1:k<2.5?1.35:k<3.5?2.3:k<4.5?1.:2.2;
  return mix(c,tc*l*gain,y);
}
// 路燈（版本 645）：步道上一排，入夜自己亮；本週拜訪達標、收工時整條街提早點亮
vec3 lamps(vec3 ro,vec3 rd,float tH,vec3 col){
  float on=max(smoothstep(.62,.9,TOD),LAMP);
  float z=-7.75; float t=(z-ro.z)/rd.z; if(t<=0.) return col;
  vec3 p=ro+rd*t;
  float lx=mod(p.x+30.5,7.)-3.5;
  if(t<tH&&abs(lx)<.05&&p.y>0.&&p.y<4.1) col=mix(col,vec3(.18,.17,.22)*light()+vec3(.05),.95);
  if(t<tH&&p.y>3.98&&p.y<4.08&&lx>-.05&&lx<.55) col=mix(col,vec3(.2,.19,.24)*light(),.95);
  if(on>0.){
    vec3 c=vec3(0);
    for(int i=0;i<11;i++){ vec3 lp=vec3(-27.+float(i)*7.+.5,3.95,z); vec3 v=lp-ro; float tt=dot(v,rd); if(tt<=0.) continue; float d=length(v-rd*tt)/tt; c+=vec3(1.,.78,.45)*(exp(-d*d*9e4)*2.2+exp(-d*d*2.5e3)*.35); }
    col+=c*on;
  }
  return col;
}
// 約到拜訪的客戶開在路邊的小店（版本 645）：今天約到的（最多三家）各一間，招牌上是公司名，晚上招牌與櫥窗會亮
vec3 shops(vec3 ro,vec3 rd,inout float tH,vec3 col){
  if(SIGNN<.5) return col;
  float mb=smoothstep(2.6,4.6,R.x/R.y); float night=smoothstep(.55,1.,TOD);
  for(int i=0;i<3;i++){
    float fi=float(i); if(fi>=SIGNN) break;
    float x=mix(-4.3,-8.5,mb)+fi*mix(3.3,7.2,mb); float hw=mix(1.25,1.5,mb);
    vec3 lo=vec3(x-hw,0.,-9.6),hi=vec3(x+hw,2.,-8.7);
    vec2 tb=boxHit(ro,rd,lo,hi);
    if(tb.x>0.&&tb.x<tb.y&&tb.x<tH){
      vec3 hp=ro+rd*tb.x; vec3 c=(lo+hi)*.5,e=(hi-lo)*.5; vec3 q=(hp-c)/e; vec3 aq=abs(q);
      vec3 n=aq.x>aq.y&&aq.x>aq.z?vec3(sign(q.x),0,0):aq.y>aq.z?vec3(0,sign(q.y),0):vec3(0,0,sign(q.z));
      float df=.35+.65*max(dot(n,sunDir()),0.);
      vec3 wall=vec3(.95,.9,.84)*df*light();
      if(n.z>.5){
        float u=(hp.x-lo.x)/(2.*hw), v=hp.y/2.;
        float glass=step(.08,u)*step(u,.62)*step(.12,v)*step(v,.72); float door=step(.7,u)*step(u,.9)*step(v,.72);
        vec3 inside=mix(vec3(.25,.3,.38)+sky(reflect(rd,n),false)*.35,vec3(1.2,.86,.5),.25+night*.75);
        wall=mix(wall,inside,glass); wall=mix(wall,vec3(.35,.24,.2)*light(),door);
        float aw=step(.76,v)*step(v,.9); wall=mix(wall,mix(vec3(.95,.3,.45),vec3(.98,.96,.94),step(.5,fract(u*7.)))*df*light(),aw);
      }
      col=wall; tH=tb.x;
    }
    // 招牌（屋頂上，名字在 SIGN 貼圖的第 i 列）
    float t=(-8.66-ro.z)/rd.z;
    if(t>0.&&t<tH){
      vec3 p=ro+rd*t; float u=(p.x-(x-hw*1.05))/(2.*hw*1.05), v=(p.y-2.02)/.78;
      if(u>0.&&u<1.&&v>0.&&v<1.){
        vec4 tx=texture2D(SIGN,vec2(u,(fi+1.-v)/3.));
        vec3 bd=vec3(.11,.09,.16)*(1.+light()*.3);
        float edge=step(u,.02)+step(.98,u)+step(v,.05)+step(.95,v);
        vec3 c=mix(bd,vec3(1.,.82,.45)*(1.+night*1.6),tx.a);
        c=mix(c,vec3(1.,.4,.65)*(1.2+night*1.8),min(edge,1.));
        col=c; tH=t;
      }
      // 晚上招牌的光暈
      vec3 cp=vec3(x,2.4,-8.6)-ro; float tt=dot(cp,rd); if(tt>0.){ float d=length(cp-rd*tt)/tt; col+=vec3(1.,.6,.5)*exp(-d*d*900.)*.5*night; }
    }
  }
  return col;
}
vec3 car(vec3 ro,vec3 rd,float tH,vec3 col,vec4 C){
  if(C.x<-40.) return col;
  float nightL=smoothstep(.62,1.,TOD); float fl=step(C.z,0.); float dir=C.z<0.?-1.:1.;
  float t; vec4 c=board(ro,rd,C.y,C.x,4.6,1.84,fl,0.,2,t);
  if(c.a>0.&&t<tH){ vec3 cc=carTint(c.rgb,C.w)*light(); cc+=sky(reflect(rd,vec3(0,1,0)),false)*.18*c.a*smoothstep(.75,.35,(ro+rd*t).y/1.84); col=mix(col,cc,c.a); }
  vec3 hl=vec3(C.x+2.25*dir,.62,C.y); vec3 v=hl-ro; float pr=dot(v,rd); float dd=length(v-rd*pr);
  col+=vec3(1.,.95,.8)*exp(-dd*dd*30.)*(.35+nightL*1.6);
  vec3 tl=vec3(C.x-2.26*dir,.75,C.y); v=tl-ro; pr=dot(v,rd); dd=length(v-rd*pr); col+=vec3(1.,.15,.1)*exp(-dd*dd*90.)*(.3+nightL)*(1.+step(abs(C.z),.05)*1.5);
  return col;
}
// 帆船：白帆、深色船身，船身下方一條淡淡的倒影；夜裡桅杆頂一盞燈
// 帆船／遊艇（版本 640 重畫；使用者 2026/12/25「船的圖做的不好，怎麼疊在樹幹上」）：
// 船身有弧度（船頭尖、船尾翹）、吃水線的深色帶、桅杆與主帆＋前帆（布面接縫、逆光時透光）；邊緣照像素寬度柔化；
// 水面上有倒影（會跟著波紋晃）與船尾的白浪。在棕櫚、看板、車子之前畫，近處的東西會擋住它。
float sdTri(vec2 p,vec2 a,vec2 b,vec2 c){vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c;
  vec2 pq0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.,1.),pq1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.,1.),pq2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.,1.);
  float s=sign(e0.x*e2.y-e0.y*e2.x);vec2 d=min(min(vec2(dot(pq0,pq0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(pq1,pq1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(pq2,pq2),s*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y);}
vec4 boatShape(vec2 q,float pw,float kind,float dir){
  q.x*=dir;   // 船頭朝前進的方向
  float nightL=smoothstep(.62,1.,TOD); float dusk=smoothstep(.3,.55,TOD)*(1.-smoothstep(.8,1.,TOD));
  vec3 L=light(); vec4 o=vec4(0);
  // 船身：甲板線微微翹、船底兩頭收起來
  float u=q.x/1.75; float top=.46+.07*u*u+.04*step(0.,u)*u; float bot=-.04+.22*u*u;
  float hw=mix(1.25,1.78,clamp((q.y+.04)/.5,0.,1.)); if(q.x>0.) hw=mix(1.05,1.9,clamp((q.y+.04)/.5,0.,1.));
  float hull=max(max(q.y-top,bot-q.y),abs(q.x)-hw);
  float ah=1.-smoothstep(-pw,pw,hull);
  if(ah>0.){
    vec3 hc=kind<.5?vec3(.93,.93,.95):vec3(.96,.96,.98);
    hc=mix(hc,vec3(.07,.12,.26),step(q.y,.1+u*u*.05));            // 吃水線的深藍帶
    hc=mix(hc,vec3(.75,.6,.32),step(abs(q.y-(top-.07)),.018));     // 一條金色飾條
    float sh=.72+.28*clamp((q.y-bot)/(top-bot),0.,1.);             // 上亮下暗（船身是圓的）
    hc*=sh*L; hc+=sky(reflect(vec3(0,0,-1),normalize(vec3(0,.3,1))),false)*.08;
    o=vec4(hc,ah);
  }
  if(kind<.5){
    // 桅杆、橫桿
    float mast=max(abs(q.x+.12)-.028-pw*.5,max(top-.02-q.y,q.y-4.7));
    float boom=max(abs(q.y-.78)-.025-pw*.5,max(q.x+1.55,-q.x-.14));
    // 主帆（桅杆往後）與前帆（桅杆往前），布有一點弧度
    vec2 qs=q; qs.x-=sin(clamp((q.y-.8)/3.7,0.,1.)*3.1416)*.12;
    float main=sdTri(qs,vec2(-.1,.82),vec2(-.1,4.55),vec2(-1.5,.82));
    float jib=sdTri(qs,vec2(-.06,4.2),vec2(1.62,.62),vec2(-.06,.62));
    float am=1.-smoothstep(-pw,pw,main), aj=1.-smoothstep(-pw,pw,jib);
    if(am+aj>0.){
      float isMain=step(.001,am);
      float across=isMain>.5?clamp((-.1-q.x)/1.4,0.,1.):clamp((q.x+.06)/1.6,0.,1.);
      vec3 sc=vec3(.99,.97,.93)*(.78+.22*(1.-across))*L;
      sc*=1.-.07*step(.9,fract(q.y*2.2));                              // 布的接縫
      sc+=vec3(1.,.62,.32)*dusk*(.25+.35*across);                      // 夕陽從後面透過來
      sc=mix(sc,sc*vec3(.55,.55,.75),nightL*.5);
      o=mix(o,vec4(sc,1.),max(am,aj));
    }
    float ak=max(1.-smoothstep(-pw,pw,mast),1.-smoothstep(-pw,pw,boom));
    o=mix(o,vec4(vec3(.28,.27,.3)*L,1.),ak);
    // 晚上桅頂的燈
    vec2 d=q-vec2(-.12,4.75); o.rgb+=vec3(1.,.85,.55)*exp(-dot(d,d)*40.)*nightL*2.; o.a=max(o.a,exp(-dot(d,d)*40.)*nightL);
  } else {
    // 遊艇：兩層白色船艙、深色的窗帶
    float c1=max(abs(q.x+.15)-1.05+(q.y-top)*.9,max(top-.01-q.y,q.y-(top+.34)));
    float c2=max(abs(q.x+.3)-.6+(q.y-top-.34)*1.1,max(top+.33-q.y,q.y-(top+.6)));
    float ac=max(1.-smoothstep(-pw,pw,c1),1.-smoothstep(-pw,pw,c2));
    if(ac>0.){
      vec3 cc=vec3(.97,.97,.99)*L*(.85+.15*step(top+.2,q.y));
      float win=step(abs(q.y-(top+.17)),.06)*step(c1,-.04)+step(abs(q.y-(top+.47)),.05)*step(c2,-.04);
      cc=mix(cc,mix(vec3(.08,.12,.2)+sky(vec3(0,.2,1),false)*.25,vec3(1.,.8,.45)*1.4,nightL),win);
      o=mix(o,vec4(cc,1.),ac);
    }
  }
  return o;
}
vec3 boat(vec3 ro,vec3 rd,float tH,vec3 col){
  if(BOAT.z<.5) return col;
  float t=(BOAT.y-ro.z)/rd.z; if(t<=0.||t>tH+1.) return col;
  vec3 p=ro+rd*t; float sc=BOAT.y/-50.*2.3; vec2 q=vec2(p.x-BOAT.x,p.y)/sc;
  float pw=t/(R.y*1.6)/sc*1.2;   // 一個像素在船上有多寬：拿來柔化邊緣
  float dir=fract(BOAT.w)>.25?-1.:1.;   // BOAT.w：整數是種類，多 .5 是往左開
  float kind=floor(BOAT.w+.01);
  if(q.y<-.04){
    // 倒影：上下顛倒、跟著波紋晃、比較暗
    vec2 m=vec2(q.x+sin(q.y*38.+T*3.)*.05,-q.y-.08);
    vec4 r=boatShape(m,pw*2.,kind,dir);
    col=mix(col,r.rgb*.55+col*.25,r.a*.45*smoothstep(-1.6,-.1,q.y));
    // 船尾的白浪
    float wake=exp(-pow((q.y+.07)/.05,2.))*smoothstep(-3.5,-1.2,-q.x*dir*-1.)*smoothstep(-1.9,-1.4,q.x*dir)*(1.-smoothstep(-1.4,-4.,q.x*dir));
    col=mix(col,vec3(1.)*light(),clamp(wake,0.,1.)*.5);
    return col;
  }
  vec4 b=boatShape(q,pw,kind,dir);
  return mix(col,b.rgb,b.a);
}
// 一群海鷗：V 形、翅膀上下拍
vec3 birds(vec3 ro,vec3 rd,float tH,vec3 col){
  if(SKY1.w<.5) return col;
  float t=(-14.-ro.z)/rd.z; if(t<=0.||t>tH) return col;
  vec3 p=ro+rd*t; vec3 c=col;
  for(int i=0;i<5;i++){
    float fi=float(i); vec2 b=vec2(mix(-26.,26.,SKY1.z)-fi*1.3-h1(fi)*.8,4.6+fi*.35+sin(T*.7+fi)*.2+h1(fi+3.)*.6);
    vec2 q=(p.xy-b)/.5; float fl=sin(T*9.+fi*1.3)*.45;
    q.x=abs(q.x); float wing=abs(q.y-q.x*fl-q.x*q.x*.25)-.06*(1.-q.x*.8); wing=max(wing,q.x-1.);
    if(wing<0.) c=mix(c,vec3(.2,.2,.26)*light()+vec3(.5)*(1.-smoothstep(.6,1.,TOD))*.3,.9);
  }
  return c;
}
// 熱氣球：遠遠地在海上慢慢飄
vec3 balloon(vec3 ro,vec3 rd,float tH,vec3 col){
  if(SKY2.y<.5) return col;
  float z=-60.; float t=(z-ro.z)/rd.z; if(t<=0.||t>tH+5.) return col;
  vec3 p=ro+rd*t; vec2 c0=vec2(mix(18.,-6.,SKY2.x),10.+SKY2.x*4.);
  vec2 q=(p.xy-c0)/1.6; vec2 e=q*vec2(1.,.88);
  float env=length(e-vec2(0,.1))-1.; env=min(env,max(abs(q.x)-(.55-(q.y+1.1)*.5),max(q.y+.8,-q.y-1.25)));
  float bask=max(abs(q.x)-.18,abs(q.y+1.55)-.12);
  vec3 c=col;
  if(env<0.){ float st=step(.5,fract(atan(q.x,.6)*2.2+.5)); vec3 al=mix(vec3(.95,.25,.2),vec3(1.,.82,.25),st); float sh=.55+.45*clamp(-q.x*.6+q.y*.4+.5,0.,1.); c=al*sh*light()*1.15; }
  if(bask<0.) c=vec3(.35,.24,.15)*light();
  if(abs(q.y+1.32)<.12&&abs(abs(q.x)-.2)<.015) c=vec3(.2)*light();
  return c;
}
// 路邊的大看板（版本 639）：放使用者自己選的照片（只在他的裝置）；還沒選時是一張夕陽海報。白天受光、晚上背光會亮、上緣兩盞投射燈
vec3 billboard(vec3 ro,vec3 rd,float tH,vec3 col){
  float z=-9.2; float t=(z-ro.z)/rd.z; if(t<=0.||t>tH) return col;
  vec3 p=ro+rd*t; float mb=smoothstep(2.6,4.6,R.x/R.y); float BX=mix(4.5,11.5,mb), W=mix(2.3,3.3,mb), H=mix(3.05,4.4,mb), Y0=mix(1.25,2.1,mb);
  float u=(p.x-(BX-W*.5))/W, v=(p.y-Y0)/H;
  float nightL=smoothstep(.62,1.,TOD);
  // 兩根柱子
  float post=min(abs(p.x-(BX-W*.28)),abs(p.x-(BX+W*.28)));
  if(p.y<Y0&&p.y>0.&&post<.09){ return vec3(.32,.3,.34)*light()*(.7+.3*step(0.,p.x-(BX-W*.28))); }
  if(u<-.03||u>1.03||v<-.03||v>1.03) return col;
  if(u<0.||u>1.||v<0.||v>1.){ return vec3(.16,.14,.18)*light()+vec3(.9,.75,.45)*.05; }   // 外框
  float m=.035; vec2 q=vec2((u-m)/(1.-2.*m),(v-m*.75)/(1.-1.5*m));
  vec3 img;
  if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) img=vec3(.95,.92,.86);   // 白色的襯邊
  else if(PH>.5) img=texture2D(PHOTO,vec2(q.x,1.-q.y)).rgb;
  else { img=mix(vec3(1.,.55,.3),vec3(.35,.2,.55),q.y); img=mix(img,vec3(1.,.9,.6),exp(-length((q-vec2(.5,.38))*vec2(1.,1.4))*7.)); img=mix(img,vec3(.1,.35,.5),step(q.y,.3)*.8); }
  vec3 lit=img*light()*(.85+.15*v);
  vec3 glow=img*(.95+.25*exp(-pow((v-1.)*4.,2.)));                 // 晚上從後面打光
  vec3 c=mix(lit,glow,nightL*.85);
  c+=vec3(1.,.9,.7)*exp(-pow((v-.98)*9.,2.))*exp(-pow((u-.3)*5.,2.)+0.)*.35*(.3+nightL);   // 投射燈打在上緣
  c+=vec3(1.,.9,.7)*exp(-pow((v-.98)*9.,2.))*exp(-pow((u-.7)*5.,2.))*.35*(.3+nightL);
  c+=sky(reflect(rd,vec3(0,0,1)),false)*.06;                     // 表面的一點反光
  return c;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;
  vec3 ro=RO;
  float yaw=ANG.x, pitch=ANG.y;
  vec3 fw=normalize(vec3(sin(yaw),pitch,-cos(yaw)));
  vec3 rt=normalize(cross(fw,vec3(0,1,0))),up=cross(rt,fw);
  float asp=R.x/R.y; float fl=asp<4.5?clamp(asp*.72,1.55,2.4):1.55;
  vec3 rd=normalize(fw*fl+rt*uv.x+up*(uv.y-(fl-1.55)*.16));
  float tH; vec3 col=scene(ro,rd,tH);
  float nightL=smoothstep(.62,1.,TOD);
  // 遠的先畫：海上的船、熱氣球、海鷗，再來才是看板、路燈、棕櫚、車（近的擋住遠的）
  col=boat(ro,rd,tH,col);
  col=balloon(ro,rd,tH,col);
  col=birds(ro,rd,tH,col);
  col=billboard(ro,rd,tH,col);
  col=shops(ro,rd,tH,col);
  col=lamps(ro,rd,tH,col);
  // 棕櫚（海邊步道一排）
  for(int i=0;i<13;i++){
    float fi=float(i); float x=-34.+fi*6.+h1(fi)*1.4; float t;
    float ph=4.8+h1(fi+6.)*1.4; vec4 b=board(ro,rd,-8.1-h1(fi+2.)*.5,x,P3D>.5?ph:3.4+h1(fi+4.)*.8,ph,step(.5,h1(fi+8.)),sin(T*.9+fi*1.7),0,t);
    if(b.a>0.&&t<tH){ if(P3D>.5) b.rgb=mix(vec3(dot(b.rgb,vec3(.3,.59,.11))),b.rgb,.82); b.rgb*=P3D>.5?light()*1.02:mix(vec3(1.),vec3(.55,.55,.8),nightL); col=mix(col,b.rgb,b.a); }
  }
  // 超跑（沿著大道開過去）＋車燈
  // 海上的帆船／遊艇（BOAT）、飛過的海鷗、熱氣球（SKY1.zw、SKY2.xy）
  // 車：遠的車道先畫（往左開）、近的後畫
  if(CARB.y<CARA.y){ col=car(ro,rd,tH,col,CARB); col=car(ro,rd,tH,col,CARA); } else { col=car(ro,rd,tH,col,CARA); col=car(ro,rd,tH,col,CARB); }
  // 前景左邊一棵大棕櫚（框住畫面）
  { float t; vec4 b=board(ro,rd,1.5,-9.6,P3D>.5?8.:5.2,8.,0.,sin(T*.7),1,t); if(b.a>0.&&t<tH){ b.rgb*=P3D>.5?light()*.95:mix(vec3(1.),vec3(.5,.5,.75),nightL); col=mix(col,b.rgb,b.a);} }
  // 放煙火時天色稍微壓暗一點，煙火才跳得出來
  if(FW>=0.) col*=1.-.24*smoothstep(0.,.6,FW)*(1.-smoothstep(5.,7.,FW));
  // 調色：ACES、暗角、一點顆粒
  col*=.92; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.3); col=clamp(col,0.,1.); col=mix(col,col*col*(3.-2.*col),.45);
  vec2 q=gl_FragCoord.xy/R; col*=.86+.14*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y),.18);
  col+=(h2(gl_FragCoord.xy+fract(T)*91.)-.5)*.02;
  gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.95)),1.);
}`;

  /*
   * 版本 645（使用者 2026/12/25「全部都換成3D規格」）：同一個場景可以開好幾個「鏡頭」（view）——
   *   street：三格後面（原本那個，有劇情、看板、窗、小店、一鏡到底）
   *   sky：頁首（從沙灘往上看天空與海平線）　beach：詳細頁上緣、行事曆上方（沙灘看海）
   * 每個鏡頭各一個 WebGL、各自看不到就不畫；次要鏡頭解析度與格數比較低。
   */
  let main = null;
  const HD = Math.max(window.innerWidth || 0, (window.screen && window.screen.width) || 0) >= 1100;   // 版本 699：電腦用高畫質
  const VIEW = { street: { px: 400000, fps: 30 }, sky: { px: 140000, fps: 20 }, beach: { px: 60000, fps: 20, still: true }, cove: { px: 60000, fps: 20 }, shore: { px: 160000, fps: 20 } };
  function start(bar, view) {
    view = view || 'street';
    const V = VIEW[view] || VIEW.street; const isMain = view === 'street';
    let st;
    if (AUTO || !D || !D.scenes) return null;
    const cv = document.createElement('canvas'); cv.className = 'street3d'; cv.setAttribute('aria-hidden', 'true');
    let gl = null;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('3D 大道', gl.getShaderInfoLog(s)); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, VS); const fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['R', 'T', 'RO', 'ANG', 'LIT', 'FW', 'TOD', 'WET', 'CARA', 'CARB', 'BOAT', 'SKY1', 'SKY2', 'P3D', 'PALM', 'PALM2', 'CAR', 'PHOTO', 'PH', 'SIGN', 'SIGNN', 'LAMP'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
    let pending = 3;
    const tex = (unit, src, name) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(U[name], unit);
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        // 2 的次方大小的圖做多層縮圖：棕櫚的細葉縮小時才不會變成一格一格的
        if (!(im.width & (im.width - 1)) && !(im.height & (im.height - 1))) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        pending -= 1; draw(true); };
      im.onerror = () => { pending -= 1; };
      im.src = src;
    };
    const L = D.scenes.sunset.layers;
    const mid = L.find((l) => l.cls === 'fx-sway' && /392/.test(l.org)) || L[1]; const near = L.filter((l) => l.cls === 'fx-sway').pop() || mid;
    const P3 = D.palm3d || '';   // 版本 639：3D 算的高解析棕櫚（沒有就用原本的寫實圖）
    tex(0, P3 || near.src, 'PALM'); tex(1, P3 || near.src, 'PALM2'); tex(2, D.cars.car, 'CAR');

    st = { view, lamp: 0, lampT: 0, crane: null, closed: false, signs: 0, lit: 0, litT: 0, shot: null, cv, gl, U, scale: Math.min(2, window.devicePixelRatio || 1), slow: 0, visible: true, scrolling: 0, look: [0, 0], lookT: [0, 0], t0: performance.now(), last: 0, raf: 0, dead: false };
    const fit = () => {
      const r = cv.getBoundingClientRect(); const k = Math.min(st.scale, Math.sqrt(V.px * (HD ? 4 : 1) / Math.max(1, r.width * r.height)));   // 版本 699：電腦點數上限放寬四倍（街景 160 萬點），畫不動時下面照舊自己降   // 版本 639：最多 2 倍、總共不超過 40 萬點（手機才不會糊）
      const w = Math.max(2, Math.round(r.width * k)); const h = Math.max(2, Math.round(r.height * k));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    };
    st.fit = fit;
    // 天色：照真實時間（16:30～18:30 黃昏、19:00 起入夜、6:00 天亮）；__tod 可以指定（預覽、錄動圖用）
    const tod = () => {
      if (typeof window.__tod === 'number') return window.__tod;
      const d = new Date(); const hh = d.getHours() + d.getMinutes() / 60;
      if (hh >= 19 || hh < 5) return 1; if (hh >= 18.5) return 0.62 + (hh - 18.5) * 0.76; if (hh >= 16) return ((hh - 16) / 2.5) * 0.62;
      if (hh < 6.5) return 1 - (hh - 5) / 1.5; return 0;
    };
    const wet = () => (/rain|storm/.test(document.documentElement.dataset.weather || '') ? 1 : 0);
    /*
     * 約到拜訪的一鏡到底（6.5 秒）：鏡頭從平常的位置往前推、壓低到車旁，跟著超跑沿大道跑一段，
     * 再升起來轉向海面，夕陽前放三發煙火，最後慢慢回到原位。只動鏡頭，畫面裡的東西都是同一個場景。
     */
    const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const lerp = (a, b, k) => a + (b - a) * k;
    function shotAt(now) {
      const S = st.shot; if (!S) return null;
      if (S.t0 == null) { if (now - S.asked > 90000) { st.shot = null; return null; } S.t0 = now; }
      const k = typeof window.__shot === 'number' ? window.__shot : (now - S.t0) / 6500;
      if (k >= 1) { st.shot = null; return null; }
      const a = ease(k / 0.2), b = ease((k - 0.2) / 0.25), c = ease((k - 0.45) / 0.2), d = ease((k - 0.85) / 0.15);
      const run = k * 24 - 6;                          // 車子在鏡頭前面開
      let x = lerp(0, run + 1.5, a), y = lerp(2.1, 1.05, a), z = lerp(6.5, 1.4, a);
      let yaw = lerp(0.035, -0.22, a), pitch = lerp(0.035, -0.03, a);
      x = lerp(x, run - 1.2, b); yaw = lerp(yaw, 0.2, b);
      y = lerp(y, 3.4, c); z = lerp(z, 5.2, c); yaw = lerp(yaw, 0.3, c); pitch = lerp(pitch, 0.24, c);
      x = lerp(x, 0, d); y = lerp(y, 2.1, d); z = lerp(z, 6.5, d); yaw = lerp(yaw, 0.035, d); pitch = lerp(pitch, 0.035, d);
      const carx = k < 0.85 ? run : run + (k - 0.85) * 40;   // 鏡頭回去時車子開走
      return { ro: [x, y, z], ang: [yaw, pitch], carx, fw: k > 0.5 ? (k - 0.5) * 6.5 * 1.15 : -1 };
    }
    // 收工的鏡頭：0＝平常、1＝高處；st.crane＝開始升的時間（約 7 秒升上去），st.closed＝今天已收工就停在高處
    function craneAt(now) {
      if (typeof window.__crane === 'number') return ease(window.__crane);
      if (st.crane != null) { const k = (now - st.crane) / 7000; if (k >= 1) { st.crane = null; st.closed = true; return 1; } return ease(k); }
      return st.closed ? 1 : 0;
    }
    /*
     * 隨機的小劇情（版本 639；使用者 2026/12/25「我想要他有隨機的故事性別一直在同個片段」）：
     * 兩條車道各自隨機來車（顏色、快慢不同，偶爾停在路邊一下再開走），海上偶爾有帆船或遊艇慢慢駛過，
     * 白天傍晚有飛機拉出一條雲、海鷗成群飛過、熱氣球在海上飄，晚上有流星。每次打開、每隔一陣子都不一樣。
     */
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const COLORS = [0, 0, 1, 2, 3, 4, 5];   // 0 原本的黃、1 紅、2 白、3 藍、4 黑、5 綠
    const S = { cars: [null, null], nextCar: [0, rnd(3, 9)], ev: {}, next: 0, last: null };
    const newCar = (lane) => {
      const dir = lane === 0 ? 1 : -1;
      return { lane, dir, x: dir > 0 ? -34 : 34, v: rnd(2.6, 6.5) * dir, col: pick(COLORS), stop: lane === 0 && Math.random() < 0.3 ? rnd(-6, 10) : null, wait: rnd(3, 6) };
    };
    function story(t) {
      const dt = S.last == null ? 0 : Math.max(0, Math.min(0.2, t - S.last)); S.last = t;
      for (let i = 0; i < 2; i += 1) {
        let c = S.cars[i];
        if (!c && t >= S.nextCar[i]) c = S.cars[i] = newCar(i);
        if (c) {
          if (c.stop != null && Math.abs(c.x - c.stop) < 0.25 && c.wait > 0) { c.wait -= dt; c.parked = true; }
          else { c.parked = false; const slow = c.stop != null && c.wait > 0 ? Math.min(1, Math.max(0.15, Math.abs(c.stop - c.x) / 6)) : 1; c.x += c.v * slow * dt; }
          if (Math.abs(c.x) > 36) { S.cars[i] = null; S.nextCar[i] = t + rnd(1.5, i === 0 ? 7 : 14); }
        }
      }
      const night = tod() > 0.75; const E = S.ev;
      if (t >= S.next) {
        const pool = ['boat', 'boat', 'birds', 'birds'].concat(night ? ['shoot', 'shoot', 'shoot'] : ['plane', 'plane', 'balloon']).filter((k) => !E[k]);
        if (pool.length) {
          const k = pick(pool);
          const dur = { boat: rnd(45, 70), birds: rnd(12, 18), plane: rnd(20, 28), balloon: rnd(50, 80), shoot: 1.4 }[k];
          E[k] = { t0: t, dur, z: rnd(-70, -42), kind: Math.random() < 0.65 ? 0 : 1, dir: Math.random() < 0.5 ? 1 : -1 };
        }
        S.next = t + (S.next === 0 ? rnd(1, 3) : rnd(7, 20));
      }
      Object.keys(E).forEach((k) => { if (t - E[k].t0 > E[k].dur) delete E[k]; });
      const kOf = (k) => (E[k] ? (t - E[k].t0) / E[k].dur : 0);
      const car = (c, z) => (c ? [c.x, z, c.parked ? 0.01 * Math.sign(c.v) : c.dir, c.col] : [-99, z, 1, 0]);
      const b = E.boat;
      return {
        a: car(S.cars[0], -4.6), b: car(S.cars[1], -6.5),
        boat: b ? [(b.dir > 0 ? -55 : 55) + kOf('boat') * 110 * b.dir, b.z, 1, b.kind + (b.dir < 0 ? 0.5 : 0)] : [0, -50, 0, 0],
        sky1: [kOf('plane'), E.plane ? 1 : 0, kOf('birds'), E.birds ? 1 : 0],
        sky2: [kOf('balloon'), E.balloon ? 1 : 0, kOf('shoot'), E.shoot ? 1 : 0],
      };
    }
    st.story = S;
    function draw(force) {
      if (st.dead) return;
      const now = performance.now();
      const t = typeof window.__t3d === 'number' ? window.__t3d : (now - st.t0) / 1000;
      st.look[0] += (st.lookT[0] - st.look[0]) * 0.08; st.look[1] += (st.lookT[1] - st.look[1]) * 0.08;
      const drift = Math.sin(t * 0.11) * 0.35;
      fit();
      gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, t);
      const cx = st.look[0] * 1.6 + drift, cy = st.look[1];
      let ro = [cx, 2.1 + cy * 0.3, 6.5], ang = [cx * 0.035 + st.look[0] * 0.05, 0.035 + cy * 0.03], fw = -1;
      const sc = story(t); let carA = sc.a; const carB = sc.b;
      if (view === 'sky') { ro = [cx * 0.6, 1.5 + cy * 0.2, 7]; ang = [0.04 + st.look[0] * 0.03, 0.15 + cy * 0.02]; }
      else if (view === 'beach') { ro = [cx * 1.3 - 2, 3.2 + cy * 0.3, 9.5]; ang = [0.05 + st.look[0] * 0.04, -0.03 + cy * 0.02]; }
      else if (view === 'cove') { ro = [cx * 1.3 + 6, 2.6 + cy * 0.3, 7.5]; ang = [-0.1 + st.look[0] * 0.04, 0.0 + cy * 0.02]; }
      else if (view === 'shore') { ro = [cx * 1.5 - 5, 1.5 + cy * 0.2, 3.5]; ang = [0.12 + st.look[0] * 0.04, 0.05 + cy * 0.02]; }
      // 收工：鏡頭慢慢升高，俯看今天點亮的整條街；那天之後就停在高處（版本 640）
      const cr = isMain ? craneAt(now) : 0;
      if (cr > 0) { const hi = [0.6, 6.2, 12], ha = [0.03, -0.17]; ro = ro.map((v, i) => lerp(v, hi[i] + (i === 0 ? cx * 0.5 : 0), cr)); ang = ang.map((v, i) => lerp(v, ha[i], cr)); }
      st.lamp += (st.lampT - st.lamp) * 0.03; if (Math.abs(st.lampT - st.lamp) < 0.005) st.lamp = st.lampT;
      st.lit += (st.litT - st.lit) * 0.06; if (Math.abs(st.litT - st.lit) < 0.01) st.lit = st.litT;
      const sh = shotAt(now);
      if (sh) { ro = sh.ro; ang = sh.ang; carA = [sh.carx, -4.6, 1, carA[3]]; fw = sh.fw; }
      gl.uniform3f(U.RO, ro[0], ro[1], ro[2]); gl.uniform2f(U.ANG, ang[0], ang[1]);
      gl.uniform1f(U.LIT, st.lit); gl.uniform1f(U.FW, fw);
      gl.uniform1f(U.TOD, tod()); gl.uniform1f(U.WET, Math.max(wet(), 0.25));
      gl.uniform4f(U.CARA, carA[0], carA[1], carA[2], carA[3]); gl.uniform4f(U.CARB, carB[0], carB[1], carB[2], carB[3]);
      gl.uniform4f(U.BOAT, ...sc.boat); gl.uniform4f(U.SKY1, ...sc.sky1); gl.uniform4f(U.SKY2, ...sc.sky2); gl.uniform1f(U.P3D, P3 ? 1 : 0); gl.uniform1f(U.PH, st.photo ? 1 : 0); gl.uniform1f(U.SIGNN, st.signs); gl.uniform1f(U.LAMP, isMain ? st.lamp : (main && !main.dead ? main.lamp : 0));
      const a = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!force) {
        // 太慢就降解析度；降到 0.5 還是慢就停在這一格
        const dt = performance.now() - a;
        st.slow = dt > 24 ? st.slow + 1 : Math.max(0, st.slow - 1);
        if (st.slow > 20) { st.slow = 0; if (st.scale > 0.55) st.scale *= 0.75; else { st.dead = true; } }
      }
    }
    const loop = (now) => {
      st.raf = 0;
      if (!running()) return;
      // 版本 705：上面量的只是「交給顯示卡」的時間，真的畫多久量不到——慢的機器一格要好幾秒也不會降，整頁跟著卡住。
      // 改看兩格之間隔多久：連兩格都超過四分之一秒就一次降到位（只慢一格多半是第一次準備畫面，好的電腦不降），降到底還是慢就停
      const gap = st.beat ? now - st.beat : 0; st.beat = now;
      st.lag = gap > 250 ? (st.lag || 0) + 1 : 0;
      if (st.lag > 1) { st.lag = 0; if (st.scale > 0.2) st.scale = Math.max(0.2, Math.min(st.scale, cv.width / Math.max(1, cv.clientWidth)) * Math.sqrt(80 / gap)); else if (gap > 1500) { st.dead = true; return; } }
      if (now - st.last >= 1000 / V.fps - 1) { st.last = now; draw(false); }
      st.raf = requestAnimationFrame(loop);
    };
    const running = () => st.visible && !st.scrolling && !document.hidden && (V.still || !document.documentElement.classList.contains('is-still')) && !st.dead && !RM;
    st.kick = () => { if (!st.raf && running()) { st.beat = 0; st.raf = requestAnimationFrame(loop); } };
    st.draw = draw;
    // 滑鼠、手機傾斜 → 視角
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { st.lookT = [(e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * -2]; } }, { passive: true });
    const tilt = (e) => { if (e.gamma == null) return; st.lookT = [Math.max(-1, Math.min(1, e.gamma / 25)), Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / -25))]; };
    const askTilt = () => {
      const DO = window.DeviceOrientationEvent;
      if (DO && typeof DO.requestPermission === 'function') DO.requestPermission().then((r) => { if (r === 'granted') window.addEventListener('deviceorientation', tilt, { passive: true }); }).catch(() => {});
      window.removeEventListener('touchend', askTilt);
    };
    if (window.DeviceOrientationEvent) { if (typeof window.DeviceOrientationEvent.requestPermission === 'function') window.addEventListener('touchend', askTilt, { passive: true }); else window.addEventListener('deviceorientation', tilt, { passive: true }); }
    // 捲動中先不畫（捲動要順），停下來 160 毫秒再畫
    let sc = 0; window.addEventListener('scroll', () => { st.scrolling = 1; clearTimeout(sc); sc = setTimeout(() => { st.scrolling = 0; st.kick(); }, 160); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => st.kick());
    new MutationObserver(() => st.kick()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((en) => { st.visible = en.isIntersecting; st.kick(); })).observe(cv);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); st.dead = true; cv.remove(); if (isMain) document.documentElement.classList.remove('has-3d'); else document.documentElement.classList.remove(`has-3d-${view}`); });
    document.documentElement.classList.add(isMain ? 'has-3d' : `has-3d-${view}`);
    if (!isMain) cv.classList.add('street3d-view', `is-${view}`);
    return st;
  }
  let tried = false;
  // renderHud 每次清空重畫三格，畫布要放回去（同一張，不重開 WebGL）
  // 版本 657：三格後面平常是預先精算的高畫質分層圖（street-film.js）；即時 3D 只在約到拜訪的一鏡到底那幾秒開
  const FILM = () => window.StreetFilm && window.StreetFilm.want() && !window.__force3d;
  let filmBar = null;
  function attach(bar) {
    if (!bar) return;
    if (FILM() && window.StreetFilm.mount(bar)) { filmBar = bar; window.StreetFilm.photo(lastPhoto); if (main && main.cv.classList.contains('is-shot') && main.cv.parentNode !== bar) bar.prepend(main.cv); return; }
    live(bar);
  }
  function live(bar) {
    if (!bar) return;
    if (!main && !tried) { tried = true; main = start(bar, 'street'); }
    if (!main) return;
    if (main.dead) return;
    if (main.cv.parentNode !== bar) bar.prepend(main.cv);
    main.fit(); main.draw(true); main.kick();
  }
  // 使用者自己選的照片 → 路邊大看板（app.js 畫三格時給；空字串＝拿掉，看板換回夕陽海報）
  let lastPhoto = '';
  function photo(url) {
    lastPhoto = url || '';
    if (filmBar) window.StreetFilm.photo(url || '');
    if (!main || main.dead) return;
    const u = url || '';
    if (u === (main.photoSrc || '')) return;
    main.photoSrc = u;
    if (!u) { main.photo = false; main.draw(true); return; }
    const im = new Image();
    im.onload = () => {
      if (main.photoSrc !== u || main.dead) return;
      const gl = main.gl; gl.activeTexture(gl.TEXTURE3);
      if (!main.photoTex) main.photoTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, main.photoTex);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.uniform1i(main.U.PHOTO, 3);
      main.photo = true; main.draw(true);
    };
    im.src = u;
  }
  // 今天打了幾通 → 亮幾扇金色的窗（app.js 畫三格時給）
  function stats(o) {
    if (!main || main.dead || !o) return;
    const n = Math.max(0, Math.min(90, Number(o.calls) || 0));
    if (main.litT === n) return;
    if (!main.seen) main.lit = n;   // 第一次直接亮好，之後是一扇一扇亮起來
    main.seen = true; main.litT = n; main.kick(); if (!main.raf) main.draw(true);
  }
  // 約到拜訪：三格看得到就馬上演，看不到就等下次回到畫面（90 秒內）
  function shot() {
    if (filmBar && !RM && window.StreetFilm.shot(filmBar)) return true;   // 版本 706：放光線追蹤算好的那段運鏡；影片播不了才用下面的即時 3D
    if (filmBar && !RM) {
      // 平常是分層圖：一鏡到底那幾秒才開即時 3D，蓋在上面、播完淡出拿掉
      if (!main && !tried) { tried = true; main = start(filmBar, 'street'); if (main) { main.cv.classList.add('is-shot'); if (lastPhoto) { main.photoSrc = ''; photo(lastPhoto); } } }
      if (!main || main.dead) return false;
      if (main.cv.parentNode !== filmBar) filmBar.prepend(main.cv);
      main.fit(); main.cv.classList.add('is-shot');
      requestAnimationFrame(() => main.cv.classList.add('is-in'));
      clearTimeout(main.shotOut); main.shotOut = setTimeout(() => { main.cv.classList.remove('is-in'); const rm = () => {
          // 版本 699：鏡頭照時鐘算有沒有跑完，不等下一格畫出來才知道（慢的機器一格要好幾秒，或畫不動停掉了，畫布就一直留著）；最晚按下去 10 秒一定收
          const S = main.shot; const now = performance.now();
          if (!S || main.dead || S.t0 == null || now - S.t0 > 6600 || now - S.asked > 10000) { main.shot = null; main.cv.remove(); } else setTimeout(rm, 300);
        }; setTimeout(rm, 700); }, 7400);   // 版本 694：第一格畫得慢（畫布變高、機器慢）時鏡頭還沒跑完，等它跑完再拿掉，不留一張看不見的畫布
    }
    if (!main || main.dead || RM) return false;
    main.shot = { asked: performance.now(), t0: null }; main.kick();
    return true;
  }
  /*
   * 今天約到的客戶 → 路邊各開一間小店，招牌寫公司名（最多三家；名字只畫在這台裝置的畫面上）。
   * 名字畫在一張 1024×384 的透明圖上，一列一家，著色器照列取。
   */
  function signs(names) {
    if (filmBar) window.StreetFilm.signs(names);
    if (!main || main.dead) return;
    const list = (names || []).filter(Boolean).slice(0, 3).map((x) => String(x).slice(0, 14));
    const key = list.join('|');
    if (key === (main.signKey || '')) return;
    main.signKey = key;
    if (!list.length) { main.signs = 0; main.draw(true); return; }
    const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    list.forEach((n, i) => {
      let fs = 92; const font = (z) => `700 ${z}px "Noto Serif TC","Noto Sans TC",serif`;
      g.font = font(fs); while (g.measureText(n).width > 940 && fs > 30) { fs -= 4; g.font = font(fs); }
      g.fillText(n, 512, i * 128 + 66);
    });
    const gl = main.gl; gl.activeTexture(gl.TEXTURE4);
    if (!main.signTex) main.signTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, main.signTex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.uniform1i(main.U.SIGN, 4);
    main.signs = list.length; main.kick(); if (!main.raf) main.draw(true);
  }
  // 本週拜訪達標／今天收工了 → 整條街點燈（窗全亮、路燈提早亮）
  function lights(on) {
    if (filmBar) window.StreetFilm.lights(on);
    if (!main || main.dead) return;
    const v = on ? 1 : 0; if (main.lampT === v) return;
    if (!main.seenLamp) main.lamp = v;
    main.seenLamp = true; main.lampT = v; main.kick(); if (!main.raf) main.draw(true);
  }
  // 收工：鏡頭升高俯看整條街（animate＝這一次要演升上去；不然直接停在高處）
  function crane(animate) {
    if (!main || main.dead) return false;
    if (animate && !RM) { main.crane = performance.now(); main.closed = false; } else if (main.crane == null) main.closed = true;
    main.kick(); if (!main.raf) main.draw(true);
    return true;
  }
  // 其他畫面的鏡頭（頁首 sky、詳細頁與行事曆 beach）：同一個鏡頭共用一張畫布，換到哪就搬到哪
  const views = {}; const failed = {};
  function view(host, name) {
    if (!host || !VIEW[name] || name === 'street' || failed[name]) return false;
    if (FILM() && window.StreetFilm.still && window.StreetFilm.still(host, name)) return true;   // 版本 657：其他鏡頭也用精算好的圖
    let v = views[name];
    if (!v) { v = start(host, name); if (!v) { failed[name] = true; return false; } views[name] = v; }
    if (v.dead) return false;
    if (v.cv.parentNode !== host) { host.prepend(v.cv); if (name === 'sky' && !host.querySelector(':scope > .s3d-veil')) { const veil = document.createElement('i'); veil.className = 's3d-veil'; v.cv.after(veil); } }
    host.classList.add('has-view');
    v.fit(); v.draw(true); v.kick();
    return true;
  }
  window.Street3D = { attach, __live: (bar) => { filmBar = null; live(bar); }, stats, shot, photo, signs, lights, crane, view, views: () => Object.keys(views).filter((k) => !views[k].dead), get lamp() { return main ? main.lampT : 0; }, get signsOn() { return main ? main.signs : 0; }, get closed() { return !!(main && (main.closed || main.crane != null)); }, get hasPhoto() { return !!(main && main.photo); }, get on() { return !!main && !main.dead; }, get lit() { return main ? main.litT : 0; }, get shooting() { return !!(main && main.shot); }, get story() { return main ? main.story : null; } };
})();
