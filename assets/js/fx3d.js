/*
 * 特效的即時光影（版本 638；使用者 2026/12/25 看了 3D 大道說「所有特效都已這樣的規格去走」）。
 * 字卡、儀式、達標、被拒絕的海浪……原本是 SVG 畫的光束與光斑（real-art.js 的 fxLayer），這支改成一支 WebGL 片段著色器即時算：
 *   gold：從左上打進來的體積光（光束會隨雜訊流動）、真實鏡頭的橫向光條、鏡頭鬼影、帶色差的散景光斑、景深裡飄的金粉。
 *   sea ：水底的焦散光紋（光透過水面折射出的網）、從中間擴散的一圈水波、往上浮的氣泡散景；次要的（被拒絕的海浪）是一道真的浪從底下湧上來又退回去。
 *   night：深藍紫的夜空（不是黑底）、會閃的星、四發立體煙火（炸開、往下掉、拖尾、慢慢熄）。
 *   dawn ：海平線上的日出：太陽從海裡升起、天邊暈開、海面一條碎金光路。dusk 是收工那張的夕陽。
 *   fw  ：只有煙火（達標那天頁首的晚間煙火）。
 * 畫布蓋在原本那一層裡（position:absolute），只在特效播的那幾秒畫，播完就停、拿掉；同一種用途共用一個 WebGL（不重編著色器）。
 * 解析度是畫面的 0.6 倍（光本來就是柔的）、每秒 30 格；一格太慢就放棄、退回原本的 SVG 光影。
 * 沒有 WebGL、自動化瀏覽器、減少動態效果 → 不畫，照舊用原本的。不用函式庫、不下載東西。
 */
(function () {
  const AUTO = () => typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__force3d;
  const RM = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const KIND = { gold: 0, sea: 1, night: 2, dawn: 3, dusk: 4, fw: 5 };
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R; uniform float T; uniform float D; uniform float K; uniform float M;
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 h22(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
// 柔邊的散景圓：邊緣稍亮、三色半徑錯開一點（色差）
vec3 bokeh(vec2 p,vec2 c,float r,vec3 col){
  float d=length(p-c);
  vec3 e=vec3(smoothstep(r,r*.86,d),smoothstep(r*.985,r*.85,d),smoothstep(r*.97,r*.84,d));
  float rim=smoothstep(r*.7,r*.97,d)*.6+.5;
  return col*e*rim;
}
// 一發煙火：c 中心、t 炸開後幾秒、col 顏色、sz 大小
vec3 burst(vec2 p,vec2 c,float t,vec3 col,float sz,float sd){
  if(t<0.) { float up=clamp(-t/.5,0.,1.); vec2 q=p-vec2(c.x,c.y-up*.35); return vec3(1.,.8,.5)*exp(-dot(q,q)*9000.)*(1.-up)*2.; }
  if(t>2.8) return vec3(0);
  vec2 q=p-c; q.y+=t*t*.035;
  float rad=sz*(1.-exp(-t*2.8));
  float a=atan(q.y,q.x); float N=34.;
  float seg=floor(a/6.2832*N+N*.5);
  vec3 o=vec3(0);
  for(int j=0;j<2;j++){
    float sg=seg+float(j); float ac=(sg+.5)/N*6.2832-3.1416;
    float rr=rad*(.72+.28*h1(sg+sd*13.));
    vec2 sp=vec2(cos(ac),sin(ac))*rr;
    float d=length(q-sp);
    // 拖尾：往中心那一段
    vec2 tq=q-sp*.82; float tr=length(tq-dot(tq,normalize(sp))*normalize(sp))+max(0.,-dot(tq,normalize(sp)))*.0;
    float along=dot(q,normalize(sp))/max(rr,.001);
    float trail=exp(-tr*tr*5e4)*smoothstep(.6,1.,along)*smoothstep(1.02,.98,along);
    float fl=.65+.35*sin(T*45.+sg*7.);
    o+=col*(exp(-d*d*2.4e4)*3.2*fl+trail*.9);
  }
  float fade=exp(-t*.75)*smoothstep(0.,.05,t);
  o+=col*exp(-dot(q,q)*40./max(sz*sz*40.,.001))*.35*exp(-t*3.);
  return o*fade;
}
// 焦散：兩層會動的格子，取到最近兩點距離差（光聚成網）
float caustic(vec2 p){
  float s=0.; p+=vec2(fbm(p*2.+T*.15),fbm(p*2.+7.-T*.12))*.35;
  for(int l=0;l<2;l++){
    vec2 q=p*(l==0?5.:8.3)+vec2(float(l)*3.7,0.);
    vec2 i=floor(q),f=fract(q); float f1=8.,f2=8.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 g=vec2(float(x),float(y)); vec2 o=h22(i+g); o=.5+.5*sin(T*(.9+float(l)*.4)+6.2832*o);
      float d=length(g+o-f); if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;
    }
    s+=pow(clamp(1.-(f2-f1)*2.6,0.,1.),4.)*(l==0?1.:.55);
  }
  return s;
}
void main(){
  vec2 uv=gl_FragCoord.xy/R; vec2 p=(gl_FragCoord.xy-.5*R)/R.y; float ar=R.x/R.y;
  float env=smoothstep(0.,.35,T)*(1.-smoothstep(D-.7,D,T));
  vec3 c=vec3(0); float a=0.;
  if(K<.5){
    // ── gold：體積光、光條、鬼影、散景、金粉 ──
    vec2 L=vec2(-ar*.32+sin(T*.4)*.03,.34);
    vec2 v=p-L; float dl=length(v); float an=atan(v.y,v.x);
    float rays=pow(vn(vec2(an*9.,T*.35)),2.2)*.9+pow(vn(vec2(an*23.+4.,T*.6)),3.)*.5;
    rays*=exp(-dl*1.25)*smoothstep(0.,.12,dl);
    float core=exp(-dl*dl*30.)*1.5+exp(-dl*3.2)*.45;
    vec3 warm=vec3(1.,.74,.38);
    c+=warm*(rays*(M>.5?.35:1.)+core);
    c+=vec3(1.,.82,.6)*exp(-abs(v.y)*70.)*exp(-abs(v.x)*1.1)*.75;   // 橫向光條
    c+=vec3(.55,.7,1.)*exp(-abs(v.y)*240.)*exp(-abs(v.x)*.7)*.35;
    for(int i=1;i<4;i++){ float k=float(i)*.55; vec2 gc=-L*k; c+=bokeh(p,gc,.035+float(i)*.022,vec3(.45,.75,.65)*(.22-float(i)*.04)); }
    for(int i=0;i<12;i++){
      float fi=float(i); vec2 bc=vec2((h1(fi)-.5)*ar*1.05,mod(h1(fi+3.)+T*(.02+h1(fi+5.)*.03),1.2)-.6);
      bc.x+=sin(T*.5+fi)*.02; float r=.02+h1(fi+7.)*.055;
      c+=bokeh(p,bc,r,mix(vec3(1.,.72,.35),vec3(1.,.9,.7),h1(fi+9.))*(.18+h1(fi+11.)*.2));
    }
    for(int i=0;i<26;i++){
      float fi=float(i); vec2 dc=vec2((h1(fi*1.3)-.5)*ar,mod(h1(fi*2.1)-T*(.03+h1(fi)*.04),1.1)-.55);
      dc.x+=sin(T*1.3+fi*2.)*.015; float dd=length(p-dc); float sz=.002+h1(fi*3.7)*.004;
      c+=vec3(1.,.85,.5)*exp(-dd*dd/(sz*sz))*(.6+.4*sin(T*6.+fi));
    }
    c*=env; a=clamp(max(c.r,max(c.g,c.b))*.55,0.,.9);
  } else if(K<1.5){
    // ── sea ──
    if(M>.5){
      // 被拒絕的海浪：一道浪從底下湧上來、停一下、退回去
      float rise=smoothstep(0.,1.,T/(D*.35))*(1.-smoothstep(D*.6,D,T));
      float top=-.5+rise*.36+sin(p.x*5.+T*1.6)*.018+sin(p.x*13.-T*2.4)*.008+(fbm(vec2(p.x*3.,T*.4))-.5)*.05;
      float depth=top-p.y;
      if(depth>-.02){
        float w=smoothstep(-.02,.01,depth);
        vec3 water=mix(vec3(.25,.82,.86),vec3(.05,.42,.6),clamp(depth*3.,0.,1.));
        float ca=caustic(p*vec2(1.,1.6)+vec2(0.,T*.05));
        water+=vec3(.75,1.,.95)*ca*.55*smoothstep(.0,.25,depth);
        float foam=smoothstep(.045,0.,depth)*smoothstep(.35,.7,fbm(vec2(p.x*22.,p.y*30.+T*1.5)))+smoothstep(.012,0.,abs(depth-.006))*.8;
        water=mix(water,vec3(1.),clamp(foam,0.,1.)*.9);
        c=water*w; a=w*mix(.42,.78,clamp(foam,0.,1.));
        c*=a; a*=env; c*=env;
      }
    } else {
      float ca=caustic(p*1.1+vec2(T*.02,T*.04));
      float band=smoothstep(.65,-.1,p.y+.1)*.6+.25;
      c+=vec3(.5,1.,.95)*ca*band*1.3;
      float rr=length(p*vec2(1.,1.15)); float rad=T*.45; float ring=exp(-pow((rr-rad)*28.,2.))*exp(-T*.7);
      c+=vec3(.6,1.,1.)*ring*.8;
      for(int i=0;i<10;i++){ float fi=float(i); vec2 bc=vec2((h1(fi+1.)-.5)*ar,mod(h1(fi+2.)+T*(.06+h1(fi+4.)*.07),1.3)-.65); bc.x+=sin(T*1.4+fi*3.)*.02; c+=bokeh(p,bc,.012+h1(fi+6.)*.03,vec3(.6,.95,1.)*.35); }
      c+=vec3(.2,.6,.7)*exp(-dot(p-vec2(0.,.5),p-vec2(0.,.5))*3.)*.25;
      c*=env; a=clamp(max(c.r,max(c.g,c.b))*.6,0.,.85);
    }
  } else if(K<2.5||K>4.5){
    // ── night／fw：夜空與立體煙火 ──
    if(K<2.5){
      vec3 sky=mix(vec3(.16,.12,.42),vec3(.42,.22,.55),smoothstep(.5,-.5,p.y));
      float stars=step(.995,h2(floor(gl_FragCoord.xy/1.5)))*(.5+.5*sin(T*3.+h2(floor(gl_FragCoord.xy))*40.));
      c=sky*.55+vec3(1.)*stars*.7; a=.42;
    }
    vec3 cols[4]; cols[0]=vec3(1.,.72,.25); cols[1]=vec3(1.,.3,.62); cols[2]=vec3(.35,.85,1.); cols[3]=vec3(.75,.55,1.);
    vec3 f=vec3(0);
    for(int i=0;i<4;i++){
      float fi=float(i); float t0=fi*(D*.18)+.2; float t=T-t0;
      vec2 cc=vec2((h1(fi*3.1)-.5)*ar*.8,.08+h1(fi*5.7)*.25);
      f+=burst(p,cc,t,cols[i],.24+h1(fi)*.1,fi);
    }
    c=c*a+f; a=clamp(a+max(f.r,max(f.g,f.b))*.5,0.,.95);
    c*=env; a*=env;
  } else {
    // ── dawn／dusk：海平線上的日出（收工是夕陽） ──
    bool dusk=K>3.5;
    float hz=-.14;
    float k=clamp(T/D,0.,1.);
    float sy=dusk? mix(hz+.16,hz-.02,k) : mix(hz-.05,hz+.17,smoothstep(0.,.85,k));
    vec2 sc=vec2(dusk?.18*ar:-.12*ar,sy);
    vec3 hor=dusk?vec3(1.,.42,.3):vec3(1.,.62,.32), hi=dusk?vec3(.48,.26,.62):vec3(.55,.62,.95);
    if(p.y>hz){
      float y=p.y-hz;
      vec3 sky=mix(hor,hi,smoothstep(0.,.45,y));
      float d=length(p-sc);
      sky+=vec3(1.,.75,.45)*exp(-d*4.)*.6+vec3(1.,.9,.7)*exp(-d*d*120.)*.8;
      float disc=smoothstep(.052,.046,d)*step(hz,p.y);
      sky=mix(sky,vec3(1.,.96,.82)*1.6,disc);
      float cl=smoothstep(.55,.75,fbm(vec2(p.x*2.2+T*.03,y*9.)))*smoothstep(.0,.06,y)*smoothstep(.4,.1,y);
      sky=mix(sky,mix(vec3(.9,.5,.5),vec3(1.,.8,.6),exp(-d*3.)),cl*.6);
      c=sky; a=smoothstep(.62,.02,y)*.82;
    } else {
      float y=hz-p.y;
      vec3 sea=mix(hor*.75,vec3(.08,.3,.45),smoothstep(0.,.3,y));
      float pathw=.02+y*.55; float dx=abs(p.x-sc.x);
      float gl=smoothstep(.54,.74,vn(vec2(p.x*34.,y*260.-T*2.)))*smoothstep(pathw,0.,dx)*smoothstep(-.02,.06,sc.y-hz+.06);
      sea+=vec3(1.,.85,.55)*gl*1.4+vec3(1.,.7,.4)*smoothstep(pathw*1.5,0.,dx)*.25;
      sea+=vec3(1.)*smoothstep(.985,1.,sin(y*160.-T*3.+sin(p.x*9.)*2.))*.06;
      c=sea; a=smoothstep(.5,.0,y)*.78+.04;
    }
    c*=a*env; a*=env;
  }
  c+=(h2(gl_FragCoord.xy+fract(T)*91.)-.5)*.012*a;
  gl_FragColor=vec4(clamp(c,0.,1.),clamp(a,0.,1.));
}`;

  // 一種用途一個播放器（字卡一個、開工收工那張一個、頁首煙火一個），共用編好的著色器
  const players = {};
  function player(slot) {
    if (players[slot] !== undefined) return players[slot];
    const cv = document.createElement('canvas'); cv.className = 'fx3d'; cv.setAttribute('aria-hidden', 'true');
    let gl = null;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) { players[slot] = null; return null; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('特效光影', gl.getShaderInfoLog(s)); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, VS); const fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) { players[slot] = null; return null; }
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { players[slot] = null; return null; }
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['R', 'T', 'D', 'K', 'M'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
    const pl = { cv, gl, U, raf: 0, run: null, slow: 0, dead: false };
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pl.dead = true; players[slot] = null; });
    players[slot] = pl;
    return pl;
  }

  /*
   * play(host, kind, { minor, ms, slot, onFail })：畫布放進 host 最前面、播 ms 毫秒、播完拿掉。成功開始回傳 true。
   * host 被拿掉（字卡收掉）就提早停。太慢（連續幾格超過 50 毫秒）就停、拿掉、叫 onFail（退回原本的 SVG 光影）。
   */
  function play(host, kind, o) {
    const opt = o || {};
    if (!host || AUTO() || RM() || !(kind in KIND)) return false;
    const pl = player(opt.slot || 'main');
    if (!pl || pl.dead) return false;
    if (pl.raf) cancelAnimationFrame(pl.raf);
    const { cv, gl, U } = pl;
    const ms = Math.max(800, opt.ms || 3000);
    // 版本 699（使用者 2026/12/27「畫質細膩度提升到4K水準，特效也是」）：電腦（螢幕寬 1100 以上）照螢幕的實際像素算（最多 2 倍、整張不超過 300 萬點）；
    // 連續畫不動就先退回原本的六成解析度，再不行才交給備用的圖。手機照舊。
    const low = Math.min(1, (window.devicePixelRatio || 1)) * (opt.scale || 0.6);
    let hi = Math.max(window.innerWidth || 0, (window.screen && window.screen.width) || 0) >= 1100;
    let scale = hi ? Math.max(low, Math.min(2, window.devicePixelRatio || 1)) : low;
    host.prepend(cv);
    const t0 = performance.now(); let last = 0; pl.slow = 0;
    const fit = () => { const r = cv.getBoundingClientRect(); const k = hi ? Math.max(low, Math.min(scale, Math.sqrt(3e6 / Math.max(1, r.width * r.height)))) : scale; const w = Math.max(2, Math.round(r.width * k)); const h = Math.max(2, Math.round(r.height * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } };
    const stop = (failed) => {
      if (pl.raf) cancelAnimationFrame(pl.raf); pl.raf = 0; pl.run = null;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (cv.parentNode) cv.remove();
      if (failed && opt.onFail) try { opt.onFail(); } catch (e) { /* 退回原本的就好 */ }
    };
    const frame = (now) => {
      pl.raf = 0;
      const el = typeof window.__fx3dT === 'number' ? window.__fx3dT * 1000 : now - t0;
      if (!host.isConnected || el > ms || pl.dead) { stop(false); return; }
      if (now - last >= 33 || typeof window.__fx3dT === 'number') {
        last = now; fit();
        gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, el / 1000); gl.uniform1f(U.D, ms / 1000);
        gl.uniform1f(U.K, KIND[kind]); gl.uniform1f(U.M, opt.minor ? 1 : 0);
        const a = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (performance.now() - a > 50) { pl.slow += 1; if (pl.slow > 4) { if (hi) { hi = false; scale = low; pl.slow = 0; fit(); } else { stop(true); return; } } } else pl.slow = 0;
      }
      pl.raf = requestAnimationFrame(frame);
    };
    pl.run = { kind, ms, t0 };
    pl.raf = requestAnimationFrame(frame);
    return true;
  }
  const playing = (slot) => !!(players[slot || 'main'] && players[slot || 'main'].run);
  window.FX3D = { play, playing, get ok() { const pl = player('main'); return !!pl && !pl.dead; } };
})();
