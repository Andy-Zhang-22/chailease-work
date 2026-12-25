/*
 * 3D 大道（版本 637；使用者 2026/12/25「我想把 fable 所有的用量用在系統的特效和視覺效果上」「我想要你設計出來我能大吃一驚的」→ 對提案說「好」）。
 * 名單頁最上面三格海報的後面，換成一扇看得進去的窗：即時算出來的天空、雲、夕陽與海面波光，海邊大道、棕櫚、對岸的城市，
 * 一台超跑沿著大道開過去，濕的路面映著車與天色；滑鼠一動或手機一傾斜，視角跟著轉（前後景深的位移是真的）。
 * 天色跟著真實時間走：白天、黃昏、入夜（城市的窗戶一扇一扇亮、星星、月亮；不是黑底，是深藍紫的夜空）。
 *
 * 只畫在三格那一塊；捲出畫面、捲動中、詳細頁打開、分頁在背景時完全不畫。解析度自己降（最多 1.25 倍），每秒最多 30 格；
 * 一格畫太久就再降，還是太慢就停在最後一格不動。沒有 WebGL、著色器編不過、自動化瀏覽器、減少動態效果 → 什麼都不做，三格照舊是寫實圖。
 * 不用任何函式庫：一支片段著色器（光線求交：地面、海、六棟樓、看板式的棕櫚與超跑），貼圖用 real-data.js 已經有的寫實圖。
 */
(function () {
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__force3d;
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = window.RealData;
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float T; uniform vec3 RO; uniform vec2 ANG; uniform float LIT; uniform float FW; uniform float TOD; uniform float WET; uniform float CARX;
uniform sampler2D PALM; uniform sampler2D PALM2; uniform sampler2D CAR;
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
  vec3 dz=vec3(.12,.36,.85),dh=vec3(.62,.8,.96);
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
    c+=fireworks(rd);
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
float waveH(vec2 p){return sin(p.x*.6+T*1.1)*.05+sin(p.y*1.3-T*1.6+p.x*.4)*.035+sin((p.x+p.y)*2.7+T*2.4)*.012;}
vec3 waterN(vec2 p,float dist){float e=.05;float s=1./(1.+dist*.03);float h=waveH(p);return normalize(vec3(-(waveH(p+vec2(e,0))-h)/e*s,1.,-(waveH(p+vec2(0,e))-h)/e*s));}
// 看板：在 z=pz 的垂直平面，中心 x、底 y=0、寬 w、高 h；回傳顏色與 alpha
vec4 board(vec3 ro,vec3 rd,float pz,float x,float w,float h,float flip,float sway,int which,out float t){
  t=(pz-ro.z)/rd.z; if(t<=0.) return vec4(0);
  vec3 p=ro+rd*t; vec2 uv=vec2((p.x-(x-w*.5))/w,1.-p.y/h);
  uv.x+=sway*(1.-uv.y)*(1.-uv.y)*.06;
  if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec4(0);
  if(flip>.5) uv.x=1.-uv.x;
  if(which==0) return texture2D(PALM,uv); if(which==1) return texture2D(PALM2,uv); return texture2D(CAR,uv);
}
vec3 light(){return mix(mix(vec3(1.),vec3(1.,.72,.6),smoothstep(.2,.6,TOD)),vec3(.36,.36,.58),smoothstep(.65,1.,TOD));}
vec3 scene(vec3 ro,vec3 rd,out float tHit){
  vec3 col; tHit=1e9;
  vec3 n,hp; float id; float tb=city(ro,rd,n,hp,id).x;
  float tg=rd.y<0.?-ro.y/rd.y:1e9;
  float night=smoothstep(.62,1.,TOD);
  if(tb<tg&&tb<1e8){
    tHit=tb; vec3 s=sunDir(); float df=max(dot(n,s),0.);
    vec3 base=mix(vec3(.26,.22,.36),vec3(.36,.28,.38),h1(id))*(.3+.7*df)*light()+skyBase(vec3(0,1,0))*.12;
    vec2 f=n.x!=0.?hp.zy:hp.xy; vec2 g=floor(f*vec2(1.6,1.2)); vec2 fr=fract(f*vec2(1.6,1.2));
    float win=step(.18,fr.x)*step(fr.x,.78)*step(.22,fr.y)*step(fr.y,.8)*step(n.y,.5);
    float lit=step(1.-night*.75-.06,h2(g+id*7.));
    // 今天打一通，就有一扇窗亮成金色（白天也看得到）；剛打的那扇亮最亮
    float rk=h2(g*1.37+id*13.1); float call=step(rk*50.,LIT); float fresh=smoothstep(1.,0.,LIT-rk*50.);
    vec3 wc=mix(vec3(.22,.26,.4)+skyBase(reflect(rd,n))*.45,vec3(1.3,.82,.4)*1.8,max(lit*night,call));
    wc+=vec3(1.,.72,.32)*call*(1.6+fresh*3.)*(1.-night*.4);
    col=mix(base,wc,win*.9);
    col=mix(col,skyBase(vec3(rd.x,.02,rd.z)),1.-exp(-tb*.006));
  } else if(tg<1e8){
    tHit=tg; vec3 p=ro+rd*tg; float sz=shoreZ(p.x);
    bool sea=p.z<sz&&p.x>-12.5;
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
      col=mix(col,skyBase(vec3(rd.x,.01,rd.z)),1.-exp(-tg*.0035));
    } else if(p.z<-8.6){
      // 沙灘（靠海那邊濕、會反光）
      float wet=smoothstep(1.6,0.,p.z-sz);
      vec3 sand=mix(vec3(.93,.8,.6),vec3(.78,.62,.45),fbm3(p.xz*3.))*(.55+.45*max(sunDir().y+.3,0.))*light();
      if(p.x<-12.5) sand=vec3(.55,.52,.58)*light()*(.8+.2*fbm3(p.xz));
      vec3 rf=reflect(rd,vec3(0,1,0)); col=mix(sand,sky(rf,false)*.8,wet*.35);
      col=mix(col,skyBase(vec3(rd.x,.01,rd.z)),1.-exp(-tg*.008));
    } else if(p.z<-7.6){
      col=vec3(.82,.76,.74)*light()*(.85+.15*step(.5,fract(p.x*.8)));
    } else if(p.z<-3.2){
      // 大道：柏油顆粒、中線虛線、路邊白線、濕的時候反光
      float n1=vn(p.xz*28.);
      vec3 asp=vec3(.24,.22,.28)*(.8+.4*n1)*light();
      float lane=step(abs(p.z+5.4),.07)*step(.45,fract(p.x/3.2));
      float edge=step(abs(p.z+3.45),.06)+step(abs(p.z+7.35),.06);
      asp=mix(asp,vec3(.95,.86,.55)*light(),lane*.85); asp=mix(asp,vec3(.9)*light(),edge*.8);
      vec3 rf=reflect(rd,normalize(vec3(n1*.03-.015,1.,0.)));
      float fr=.06+.94*pow(1.-max(-rd.y,0.),5.);
      vec3 refl=sky(rf,false);
      // 車的倒影
      float tc; vec4 cr=board(p,rf,-5.2,CARX,4.6,1.84,0.,0.,2,tc); refl=mix(refl,cr.rgb*light(),cr.a);
      col=mix(asp,refl,clamp(fr*(.25+WET*.75),0.,1.));
    } else {
      // 這邊的人行道
      vec2 tl=fract(p.xz*vec2(1.,1.4)); float jt=step(.95,tl.x)+step(.94,tl.y);
      col=mix(vec3(.74,.7,.72),vec3(.55,.5,.56),jt)*light();
    }
  } else { col=sky(rd,true); }
  return col;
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
  // 棕櫚（海邊步道一排）
  for(int i=0;i<13;i++){
    float fi=float(i); float x=-34.+fi*6.+h1(fi)*1.4; float t;
    vec4 b=board(ro,rd,-8.1-h1(fi+2.)*.5,x,3.4+h1(fi+4.)*.8,4.8+h1(fi+6.)*1.4,step(.5,h1(fi+8.)),sin(T*.9+fi*1.7),0,t);
    if(b.a>0.&&t<tH){ b.rgb*=mix(vec3(1.),vec3(.55,.55,.8),nightL); col=mix(col,b.rgb,b.a); }
  }
  // 超跑（沿著大道開過去）＋車燈
  { float t; vec4 c=board(ro,rd,-5.2,CARX,4.6,1.84,0.,0.,2,t);
    if(c.a>0.&&t<tH){ vec3 cc=c.rgb*light(); cc+=sky(reflect(rd,vec3(0,1,0)),false)*.18*c.a*smoothstep(.75,.35,(ro+rd*t).y/1.84); col=mix(col,cc,c.a); }
    vec3 hl=vec3(CARX+2.25,.62,-5.2); vec3 v=hl-ro; float pr=dot(v,rd); float dd=length(v-rd*pr);
    col+=vec3(1.,.95,.8)*exp(-dd*dd*30.)*(.35+nightL*1.6);
    vec3 tl=vec3(CARX-2.26,.75,-5.2); v=tl-ro; pr=dot(v,rd); dd=length(v-rd*pr); col+=vec3(1.,.15,.1)*exp(-dd*dd*90.)*(.3+nightL);
  }
  // 前景左邊一棵大棕櫚（框住畫面）
  { float t; vec4 b=board(ro,rd,1.5,-9.6,5.2,8.,0.,sin(T*.7),1,t); if(b.a>0.&&t<tH){ b.rgb*=mix(vec3(1.),vec3(.5,.5,.75),nightL); col=mix(col,b.rgb,b.a);} }
  // 放煙火時天色稍微壓暗一點，煙火才跳得出來
  if(FW>=0.) col*=1.-.24*smoothstep(0.,.6,FW)*(1.-smoothstep(5.,7.,FW));
  // 調色：ACES、暗角、一點顆粒
  col*=.92; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.3); col=clamp(col,0.,1.); col=mix(col,col*col*(3.-2.*col),.45);
  vec2 q=gl_FragCoord.xy/R; col*=.86+.14*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y),.18);
  col+=(h2(gl_FragCoord.xy+fract(T)*91.)-.5)*.02;
  gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.95)),1.);
}`;

  let st = null;
  function start(bar) {
    if (st || AUTO || !D || !D.scenes) return false;
    const cv = document.createElement('canvas'); cv.className = 'street3d'; cv.setAttribute('aria-hidden', 'true');
    let gl = null;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('3D 大道', gl.getShaderInfoLog(s)); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, VS); const fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['R', 'T', 'RO', 'ANG', 'LIT', 'FW', 'TOD', 'WET', 'CARX', 'PALM', 'PALM2', 'CAR'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
    let pending = 3;
    const tex = (unit, src, name) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(U[name], unit);
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); pending -= 1; draw(true); };
      im.onerror = () => { pending -= 1; };
      im.src = src;
    };
    const L = D.scenes.sunset.layers;
    const mid = L.find((l) => l.cls === 'fx-sway' && /392/.test(l.org)) || L[1]; const near = L.filter((l) => l.cls === 'fx-sway').pop() || mid;
    tex(0, near.src, 'PALM'); tex(1, near.src, 'PALM2'); tex(2, D.cars.car, 'CAR');

    st = { lit: 0, litT: 0, shot: null, cv, gl, U, scale: Math.min(1.25, window.devicePixelRatio || 1), slow: 0, visible: true, scrolling: 0, look: [0, 0], lookT: [0, 0], t0: performance.now(), last: 0, raf: 0, dead: false };
    const fit = () => {
      const r = cv.getBoundingClientRect(); const w = Math.max(2, Math.round(r.width * st.scale)); const h = Math.max(2, Math.round(r.height * st.scale));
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
      const carx = k < 0.85 ? run : lerp(run, ((now - st.t0) / 1000 * 3.2) % 70 - 30, d);
      return { ro: [x, y, z], ang: [yaw, pitch], carx, fw: k > 0.5 ? (k - 0.5) * 6.5 * 1.15 : -1 };
    }
    function draw(force) {
      if (st.dead) return;
      const now = performance.now();
      const t = typeof window.__t3d === 'number' ? window.__t3d : (now - st.t0) / 1000;
      st.look[0] += (st.lookT[0] - st.look[0]) * 0.08; st.look[1] += (st.lookT[1] - st.look[1]) * 0.08;
      const drift = Math.sin(t * 0.11) * 0.35;
      fit();
      gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, t);
      const cx = st.look[0] * 1.6 + drift, cy = st.look[1];
      let ro = [cx, 2.1 + cy * 0.3, 6.5], ang = [cx * 0.035 + st.look[0] * 0.05, 0.035 + cy * 0.03], carx = ((t * 3.2) % 70) - 30, fw = -1;
      st.lit += (st.litT - st.lit) * 0.06; if (Math.abs(st.litT - st.lit) < 0.01) st.lit = st.litT;
      const sh = shotAt(now);
      if (sh) { ro = sh.ro; ang = sh.ang; carx = sh.carx; fw = sh.fw; }
      gl.uniform3f(U.RO, ro[0], ro[1], ro[2]); gl.uniform2f(U.ANG, ang[0], ang[1]);
      gl.uniform1f(U.LIT, st.lit); gl.uniform1f(U.FW, fw);
      gl.uniform1f(U.TOD, tod()); gl.uniform1f(U.WET, Math.max(wet(), 0.25));
      gl.uniform1f(U.CARX, carx);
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
      if (now - st.last >= 33) { st.last = now; draw(false); }
      st.raf = requestAnimationFrame(loop);
    };
    const running = () => st.visible && !st.scrolling && !document.hidden && !document.documentElement.classList.contains('is-still') && !st.dead && !RM;
    st.kick = () => { if (!st.raf && running()) st.raf = requestAnimationFrame(loop); };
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
    let sc = 0; window.addEventListener('scroll', () => { st.scrolling = 1; clearTimeout(sc); sc = setTimeout(() => { st.scrolling = 0; st.kick(); }, 160); }, { passive: true });
    document.addEventListener('visibilitychange', () => st.kick());
    new MutationObserver(() => st.kick()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((en) => { st.visible = en.isIntersecting; st.kick(); })).observe(cv);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); st.dead = true; cv.remove(); document.documentElement.classList.remove('has-3d'); });
    document.documentElement.classList.add('has-3d');
    return true;
  }
  // renderHud 每次清空重畫三格，畫布要放回去（同一張，不重開 WebGL）
  function attach(bar) {
    if (!bar) return;
    if (!st && !start(bar)) return;
    if (st.dead) return;
    if (st.cv.parentNode !== bar) bar.prepend(st.cv);
    st.fit(); st.draw(true); st.kick();
  }
  // 今天打了幾通 → 亮幾扇金色的窗（app.js 畫三格時給）
  function stats(o) {
    if (!st || st.dead || !o) return;
    const n = Math.max(0, Math.min(90, Number(o.calls) || 0));
    if (st.litT === n) return;
    if (!st.seen) st.lit = n;   // 第一次直接亮好，之後是一扇一扇亮起來
    st.seen = true; st.litT = n; st.kick(); if (!st.raf) st.draw(true);
  }
  // 約到拜訪：三格看得到就馬上演，看不到就等下次回到畫面（90 秒內）
  function shot() {
    if (!st || st.dead || RM) return false;
    st.shot = { asked: performance.now(), t0: null }; st.kick();
    return true;
  }
  window.Street3D = { attach, stats, shot, get on() { return !!st && !st.dead; }, get lit() { return st ? st.litT : 0; }, get shooting() { return !!(st && st.shot); } };
})();
