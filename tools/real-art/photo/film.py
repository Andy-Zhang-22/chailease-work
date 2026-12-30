"""跨年白天、黃昏的真實影片：底圖是真的淡水河空拍（Bob Tan，CC BY 4.0；base.py 先換掉招牌），雲、水、車、塔吊、氣球會動。
python film.py <m|d|w> <day|dusk> <0|1 下雨> OUT [單格]"""
import cv2,numpy as np,sys,os,math,glob
FMT,TOD,WET,OUT=sys.argv[1],sys.argv[2],int(sys.argv[3]),sys.argv[4]; DUSK=TOD=='dusk'; N=192; os.makedirs(OUT,exist_ok=True)
# 構圖：讀到照片第幾欄、裁哪一塊、輸出多大、數字放哪
W,(CX0,CX1,CY0,CY1),(OW,OH),(NX,NY,NS)={'d':(1560,(0,1560,0,769),(1400,690),(410,222,.86)),'m':(1000,(180,990,0,769),(972,922),(585,215,.70)),'w':(2700,(0,2700,118,590),(2160,378),(1690,292,.66))}[FMT]
A=np.load('work/base.npy')[:,:W].astype(np.float32); H=A.shape[0]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); Z=lambda x,y:(560+x*.4,480+y*.4)
sm=lambda e0,e1,x:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1)); bl=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
SP={}
def cut(k,cx,cy,w,h,dx,dy):
    global A
    x,y=map(int,map(round,Z(cx,cy))); w,h=int(w*.4),int(h*.4); s=A[y-h:y+h,x-w:x+w].copy(); bgd=np.roll(A,(-int(dy*.4),-int(dx*.4)),(0,1)); r=bgd[y-h:y+h,x-w:x+w]
    e=np.sqrt((((np.arange(2*w)-w+.5)/w)[None]**2)**2+(((np.arange(2*h)-h+.5)/h)[:,None]**2)**2); f=1-sm(.80,1.0,e); a=np.clip((np.abs(bl(s,.5)-bl(r,3)).max(2)-14)/26,0,1)*f; a=cv2.morphologyEx(a.astype(np.float32),cv2.MORPH_CLOSE,np.ones((5,5))); SP[k]=(s,a,cy)
    m=np.zeros((H,W),np.float32); m[y-h:y+h,x-w:x+w]=f; m=np.clip(bl(m,1)*1.3,0,1)[...,None]; A=A*(1-m)+bgd*m
for k,cx,cy,w,h,dx,dy in [('w0',406,483,34,28,46,38),('b0',550,597,36,28,-52,-42),('b1',707,725,40,34,-62,-52),('b2',880,718,40,32,70,50),('b3',443,402,28,24,46,42),('w1',628,470,30,22,58,46),('b4',670,465,32,22,46,32),('b5',553,385,24,18,40,32),('b6',477,322,24,16,30,26),('w2',455,306,16,12,60,50),('w3',423,282,22,14,90,75),('y1',402,262,16,14,110,92)]: cut(k,cx,cy,w,h,dx,dy)
A=A[:769]; H=769; yy,xx=yy[:769],xx[:769]
YH=-262.; LA={'L':[(120,235),(250,350),(406,483),(550,597),(707,725),(890,870),(1180,1100)],'D':[(300,265),(443,402),(560,505),(880,718),(1180,920),(1430,1100)],'M':[(255,275),(400,402),(520,508),(690,640),(840,755),(1090,940),(1310,1100)],'a':[(400,262),(500,350),(628,470),(790,590),(1000,745),(1370,965),(1600,1100)],'b':[(418,262),(553,385),(670,465),(880,605),(1130,755),(1400,915),(1710,1100)]}
FL=[('L',1,[('b1',.08),('w0',.42),('b0',.78)]),('D',1,[('b2',.18),('b3',.62)]),('M',1,[('b1',.40),('w0',.86)]),('a',-1,[('w1',.25),('b4',.55),('w1',.88)]),('b',-1,[('b4',.05),('w1',.42),('b5',.70)])]
PM=np.zeros((H,W),np.uint8)
for x,y0,y1 in [(601,590,745),(732,690,800),(931,665,850),(1241,935,1100),(599,440,580),(465,380,452),(379,262,385),(559,545,640),(446,480,570),(361,410,480),(290,365,415)]: a,b=Z(x,y0),Z(x,y1); cv2.line(PM,(round(a[0]),round(a[1])),(round(b[0]),round(b[1])),255,2)
PM=(bl(PM.astype(np.float32)/255,.5))[...,None]; BASE=A.copy()
def cars(im,t,LT):
    keep=im.copy()
    for ln,dr,cs in FL:
        P=np.array(LA[ln],float); u0,u1=1/(P[0,1]-YH),1/(P[-1,1]-YH); L=[]
        for k,p in cs: q=(p+dr*t)%1; y=YH+1/(u0+(u1-u0)*q); L.append((y,k))
        for y,k in sorted(L):
            x=np.interp(y,P[:,1],P[:,0]); s,a,cy=SP[k]; sc=(y-YH)/(cy-YH); fa=min(1,(y-P[0,1])/45); h,w=a.shape; X,Y=Z(x,y); M=np.float32([[sc,0,X-sc*w/2],[0,sc,Y-sc*h/2]]); x0,y0,x1,y1=[int(v) for v in (max(0,X-sc*w/2-2),max(0,Y-sc*h/2-2),min(W,X+sc*w/2+3),min(H,Y+sc*h/2+3))]
            if x1<=x0 or y1<=y0: continue
            M[0,2]-=x0; M[1,2]-=y0; S_=cv2.warpAffine(s,M,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); a_=cv2.warpAffine(a.astype(np.float32),M,(x1-x0,y1-y0))[...,None]*fa; im[y0:y1,x0:x1]=im[y0:y1,x0:x1]*(1-a_)+S_*a_
            if DUSK or WET:   # 車燈：往鏡頭開的白、往遠方開的紅，兩顆
                r=sc*4.6; LT+= [(X+(r if dr>0 else -r)*.75+e*r*.55,Y+(r*.55 if dr>0 else -r*.10)-e*r*.28,max(.55,sc*.95),dr,fa) for e in (-1,1)]
    return im*(1-PM)+keep*PM
# ── 天空 ──
SKM=cv2.imread('work/m0.png',0)[270:270+769,:W]; _n,_l,_s,_c=cv2.connectedComponentsWithStats((SKM<128).astype(np.uint8)); _g=np.isin(_l,[k for k in range(1,_n) if _s[k,4]>9000]); SKM=np.where(_g,0,255).astype(np.uint8); HARD=SKM.copy(); SKM=cv2.erode(SKM,np.ones((3,3),np.uint8)); SKM=bl(SKM.astype(np.float32)/255,.8)
dist=cv2.distanceTransform((HARD>0).astype(np.uint8),cv2.DIST_L2,5); alt=1.25-.6*np.clip(yy/360,0,1); FM=sm(3,70,dist)
def flow(I,vx,vy,mask,t,cyc):
    o=0
    for h in (0,.5): p=(t*cyc+h)%1; o=o+cv2.remap(I,(xx-vx*(p-.5)*mask).astype(np.float32),(yy-vy*(p-.5)*mask).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)*(1-abs(2*p-1))
    return o
def his(k): return cv2.imread(glob.glob(os.environ.get('SKYDIR','sky/')+k+'*')[0]).astype(np.float32)
def fit(s,wd,bot):   # 把一片天空鋪成 wd 寬，底邊落在 bot 列；不夠寬就左右翻接
    k=wd/s.shape[1]; wd=W if FMT=='w' else wd; s=cv2.resize(s,(wd,int(s.shape[0]*k)),interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC); X=np.abs((np.arange(W)+wd)%(2*wd)-wd).clip(0,wd-1); Y=(np.arange(H)-bot+s.shape[0]); Y=np.where(Y>=s.shape[0],2*s.shape[0]-1-Y,Y); Y=np.clip(Y,0,s.shape[0]-1); return s[Y][:,X]
G_=lambda s:s@np.array([.114,.587,.299],np.float32)
if DUSK and not WET: SKY=fit(his('ae756613')[230:1322,285:1925],1560,392); SKY=SKY*np.array([1.02,1.03,1.04],np.float32)+6
elif WET:   # 陰天：真的雲抽掉顏色、壓低反差，下面比較亮、比較霧
    s=his('ff832f42')[0:1000,0:900]; l=G_(s); l=bl(l,2.2); l=(l-bl(l,170)); l=fit(np.repeat(l[...,None],3,2),1500,400)[...,0]; b=np.interp(yy,[0,200,385,769],[150,172,196,196] if not DUSK else [92,112,140,140]); q=b+l*(.62 if not DUSK else .5)*np.interp(yy,[0,250,390],[1,.8,.25]); SKY=q[...,None]*(np.array([1.03,1.0,.965],np.float32) if not DUSK else np.array([1.09,1.0,.95],np.float32))
else: SKY=None
# ── 河面 ──
WP=np.zeros((H,W),np.uint8); cv2.fillPoly(WP,[np.array([(0,499),(120,501),(240,503),(300,535),(400,596),(505,668),(590,740),(618,769),(0,769)],np.int32)],255); WM=bl(WP.astype(np.float32)/255,1.5); WI=sm(0,14,cv2.distanceTransform(WP,cv2.DIST_L2,5)); pw=np.clip((yy-395)/380,.05,1)
Gn=lambda s,seed:(lambda q:q/q.std())(bl(np.tile(np.random.RandomState(seed).randn(256,256).astype(np.float32),(3,3)),s)[256:512,256:512]); n1,n2=Gn(2.2,1),Gn(4.5,2)
def rip(t):
    a=xx/pw*.16; b=1/pw*150; c=lambda n,kx,ky,ph:cv2.remap(n,np.mod(a*kx+ph,256).astype(np.float32),np.mod(b*ky,256).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP); return c(n1,.9,2.6,256*t)*.55+c(n2,.8,3.2,-256*t)*.5+c(n1,2.1,5.0,-256*t+90)*.35
R=lambda p:(lambda q:(q[...,:3].astype(np.float32),q[...,3:].astype(np.float32)/255))(cv2.imread(p,cv2.IMREAD_UNCHANGED)); D='work/'; have=lambda d:[d+'/'+f for f in sorted(os.listdir(d)) if f.endswith('png')]
pre=lambda q:np.concatenate([q[0]*q[1],q[1]*255],2); NUM,FLG,CRN=[[pre(R(f)) for f in have(d)] for d in (D+'num',D+'flag','work/crane')]; BAL=[pre(R(D+'bal%d.png'%i)) for i in range(6)]
if DUSK or WET:   # 金色跟旗子在黃昏、陰天還是要亮
    if WET: NUM=[np.concatenate([np.clip((q[...,:3]-.46*q[...,3:])*1.6+.45*q[...,3:],0,q[...,3:]),q[...,3:]],2) for q in NUM]
    g_=np.array([.92,1.30,1.62] if not WET else [1.0,1.22,1.34] if not DUSK else [1.05,1.45,1.75],np.float32); NUM=[np.concatenate([np.minimum(q[...,:3]*g_,q[...,3:]),q[...,3:]],2) for q in NUM]; f_=1.25 if not (DUSK and WET) else 1.4; FLG,BAL=[[np.concatenate([np.minimum(q[...,:3]*f_,q[...,3:]),q[...,3:]],2) for q in L] for L in (FLG,BAL)]
def lerp(L,t): x=(t%1)*len(L); i=int(x); f=x-i; return L[i%len(L)]*(1-f)+L[(i+1)%len(L)]*f
def put(im,vis,s,x,y,sc,rot=0,hz=0,e=1.,mask=None):
    h,w=s.shape[:2]; c,n=math.cos(rot)*sc,math.sin(rot)*sc; r=math.hypot(w,h)*sc/2+4; x0,y0,x1,y1=int(max(0,x-r)),int(max(0,y-r)),int(min(W,x+r)),int(min(H,y+r))
    if x1<=x0 or y1<=y0: return im,vis
    M=np.float32([[c,-n,x-x0-c*w/2+n*h/2],[n,c,y-y0-n*w/2-c*h/2]]); q=cv2.warpAffine(s if sc>.5 else cv2.GaussianBlur(s,(0,0),.42/sc),M,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR); a=q[...,3:]/255; a2=np.clip((a-.10)/.90,0,1); c_=q[...,:3]*np.where(a>0,a2/np.maximum(a,1e-3),0); c_=c_*(1-hz)+np.array([215,200,185],np.float32)*hz*a2
    if mask is not None: k=mask[y0:y1,x0:x1,None]; a2,c_=a2*k,c_*k
    im[y0:y1,x0:x1]=im[y0:y1,x0:x1]*(1-a2*e)+c_*e; vis[y0:y1,x0:x1]*=1-a2*e; return im,vis
RIS={'d':[(0,.0,1080,.17,.10,1),(3,.35,1235,.12,.22,1),(2,.62,960,.10,.25,1),(1,.15,55,.20,.08,1),(4,.8,1390,.15,.15,1),(5,.5,700,.085,.3,1)],'m':[(0,.0,930,.16,.10,1),(3,.35,250,.13,.18,1),(2,.62,700,.09,.25,1),(4,.8,860,.11,.2,1),(1,.2,330,.08,.3,1)],
 'w':[(0,.0,1080,.15,.10,1),(3,.35,2250,.12,.2,1),(2,.62,960,.09,.25,1),(1,.15,455,.16,.08,1),(4,.8,2060,.15,.15,1),(5,.5,700,.085,.3,1),(3,.1,2420,.09,.3,1),(0,.55,1390,.08,.3,1)]}[FMT]
# ── 調光：day＝照原本；其他把陽光的明暗壓掉，換成黃昏或陰天的光 ──
hzk=np.clip(np.interp(yy,[0,372,400,440,520,769],[.0,.62,.50,.30,.12,.02]),0,1)*(HARD==0); hzk=bl(hzk.astype(np.float32),1.2)
near=np.zeros((H,W),np.float32)   # 近的高樓不蓋霧
for x0,y0,x1 in [(1035,300,1112),(1295,410,1500),(2300,320,2430)]: near[y0:,x0:x1]=1
hzk=(hzk*(1-.65*bl(near,2)))[...,None]
def G(im):
    if not DUSK and not WET: return im
    x=np.clip(im/255,0,1); l=G_(x)[...,None]
    if WET:
        x=l+(x-l)*(.72 if not DUSK else .60); l2=np.where(l>.42,.42+(l-.42)*.50,l); x=x*l2/np.maximum(l,.02); x=x**1.06*(.92 if not DUSK else .62)*(np.array([1.04,1.0,.955],np.float32) if not DUSK else np.array([1.15,1.0,.94],np.float32)); hc=np.array([.735,.72,.70],np.float32) if not DUSK else np.array([.60,.50,.46],np.float32); x=x*(1-hzk*.85)+hc*hzk*.85
    else:
        x=l+(x-l)*.80; hi=sm(.45,.95,l); x=x**1.22*(np.array([.72,.60,.60],np.float32)*(1-hi)+np.array([.62,.70,.86],np.float32)*hi); x=x*(1-hzk*.55)+np.array([.36,.44,.66],np.float32)*hzk*.55
    return x*255
# 亮著的窗：在真的窗戶位置（建築上小塊的暗處）挑一些點亮
WIN=None
if DUSK:
    g=G_(A); d=bl(g,7)-bl(g,.8); k=((d>13)&(HARD==0)&(yy>300)).astype(np.uint8); k[WP>0]=0; hs=cv2.cvtColor(np.clip(A,0,255).astype(np.uint8),cv2.COLOR_BGR2HSV); k[(hs[...,0]>32)&(hs[...,0]<90)&(hs[...,1]>45)]=0
    rd=np.zeros((H,W),np.uint8); cv2.fillPoly(rd,[np.array([(240,440),(300,425),(460,425),(640,480),(800,570),(1000,690),(1130,769),(560,769),(520,650),(330,520),(240,500)],np.int32)],1); k[rd>0]=0; k[(yy<470)&(xx<560)&(yy>425)]=0; k[(xx<560)&(yy>470)]=0; k[(xx<640)&(yy<368)]=0; k[(hs[...,1]>120)]=0; k[(xx>800)&(xx<995)&(yy>495)&(yy<620)]=0
    n,lab,st,ct=cv2.connectedComponentsWithStats(k,connectivity=4); RS=np.random.RandomState(8); WIN=np.zeros((H,W,3),np.float32); ok=(st[:,4]>=3)&(st[:,4]<44)&(st[:,2]<11)&(st[:,3]<9); lit=ok&(RS.rand(n)<(.24 if not WET else .30)); lit[0]=False; col=np.array([[70,150,235],[95,175,245],[150,205,250],[215,225,235]],np.float32)[RS.randint(0,4,n)]*(RS.uniform(.45,1.,n)[:,None]); WIN=col[lab]*lit[lab][...,None]; WIN=bl(WIN,.55)*1.05+bl(WIN,3.2)*.35
    print('windows',int(lit.sum()))
# ── 雨絲：往下捲整數圈，接得起來 ──
def rainlayer(seed,n,ln,wd,al):
    rs=np.random.RandomState(seed); T_=np.zeros((512,W+200),np.float32)
    for _ in range(int(n*(W+200)/1000)):
        x,y=rs.uniform(0,W+200),rs.uniform(0,512); v=rs.uniform(.4,1)*al
        for o in (-512,0,512): cv2.line(T_,(int(x*8),int((y+o)*8)),(int((x-ln*.16)*8),int((y+o+ln)*8)),float(v),wd,cv2.LINE_AA,3)
    return bl(T_,.6)
RL=[(rainlayer(1,620,20,1,.26),7*2),(rainlayer(2,330,34,1,.36),11*2),(rainlayer(3,34,58,1,.42),15*2)] if WET else []
DP=np.random.RandomState(5).rand(900,4)
def rain(im,i):
    s=0
    for T_,c in RL:
        o=int(round(512*c*i/N))%512; k=np.roll(T_,o,0); k=np.tile(k,(2,1))[:H]; sh=int(round(o*.16)); s=s+k[:,100-min(100,sh):][:,:W]
    s=np.clip(s,0,.5)[...,None]; im=im*(1-s)+(im*.55+np.array([225,215,205],np.float32)*(.62 if not DUSK else .42))*s
    if FMT!='w':   # 雨打在河面：一圈一圈
        L=np.zeros((H,W),np.float32)
        for a,b,c,d in DP:
            y=505+264*a**.8; x=b*620; p=(c+3*i/N)%1; r=(1+9*p)*np.interp(y,[500,769],[.25,1]); X,Y=int(x),int(y)
            if Y<H and X<W and WP[Y,X]: cv2.ellipse(L,(int(x*8),int(y*8)),(int(r*8),int(r*3)),0,0,360,float((1-p)*.5),1,cv2.LINE_AA,3)
        im=im+L[...,None]*46*(1 if not DUSK else .7)
    return im
def refl(im,s,x,y,sc,r,k):
    f=cv2.flip(s,0); f=cv2.GaussianBlur(f,(0,0),sigmaX=5,sigmaY=9); h,w=f.shape[:2]; q=cv2.warpAffine(f,np.float32([[sc,0,x-sc*w/2],[0,sc*1.1,y-sc*1.1*h/2]]),(W,H)); q=cv2.remap(q,xx+r*12*pw,yy+r*5*pw,cv2.INTER_LINEAR); br=np.clip(.60+.55*r,0,1)[...,None]*(WM*sm(499,540,yy))[...,None]; a=q[...,3:]/255*br*k; return im*(1-a)+np.where(q[...,3:]>1,q[...,:3]/np.maximum(q[...,3:]/255,1e-3),0)*a*1.02
def frame(i):
    t=i/N; r=rip(t); im=flow(BASE,26*alt,0,FM,t,1) if SKY is None else BASE*(1-SKM[...,None])
    w=flow(BASE,-9*pw,1.2*pw,WI,t,4); w=cv2.remap(w,(xx+r*3.2*pw*WI).astype(np.float32),(yy+r*1.3*pw*WI).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); w=w*(1+.05*r*WI)[...,None]; im=im*(1-WM[...,None])+w*WM[...,None]
    s=lerp(NUM,t); by=5*math.sin(2*math.pi*t)
    if SKY is not None:   # 河面照著天空：把天空倒過來、揉碎疊上去
        sk=flow(SKY,22*alt,0,1,t,1); m_=np.clip(770-yy*1.0-20,0,380); q=cv2.remap(bl(sk,14),(xx+r*9*pw).astype(np.float32),(m_+r*16*pw).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); k_=(.56 if not WET else .45)
    LT=[]
    if FMT!='w' and not WET: im=refl(im,s,NX-110,640-by,NS*.86,r,.62)
    im=cars(im,t,LT); vis=np.ones((H,W,1),np.float32)
    if FMT!='m': im,vis=put(im,vis,lerp(CRN,t),1241,254,.62,0,.10,1.,(HARD>0).astype(np.float32)*0+sm(338,330,yy) if False else None)
    gone=vis.copy()
    for c,p,x,sc,hz,k in RIS:
        v=(p+t*k)%1; y=H*(1.0-1.35*v)+40; e=float(sm(0,.12,v))
        if y<-200: continue
        im,vis=put(im,vis,BAL[c],x+14*math.sin(2*math.pi*(t*2+p)),y,sc,.05*math.sin(2*math.pi*(t*2+p*3)),hz,e)
    im,vis=put(im,vis,s,NX,NY+by,NS,.012*math.sin(2*math.pi*t+1),.05)
    fy=84 if FMT!='w' else CY0+40; fw=(CX1-CX0) if FMT!='w' else 1400
    for j in range(1 if FMT!='w' else 2): im,vis=put(im,vis,lerp(FLG,t),(CX0+fw/2+j*(fw-50)),fy if FMT!='m' else 60,fw/1400,0,.06)
    if SKY is not None:
        S_=SKM[...,None]*vis; g=G(im/np.maximum(1-S_,.02))
        k=(WM*WI)[...,None]*k_*vis; g=g*(1-k)+(q*(np.array([.80,.80,.84]) if not WET else .86)*(1+.16*r[...,None]))*k
        im=g*(1-S_)+sk*S_
        if WIN is not None: im=im+WIN*vis*(1-SKM[...,None])
        if DUSK or WET:
            L=np.zeros((H,W,3),np.float32)
            for X,Y,z,dr,fa in LT: cv2.circle(L,(int(X*16),int(Y*16)),int(max(.7,z*.95)*16),tuple(float(v)*fa for v in ((205,232,255) if dr>0 else (30,34,235))),-1,cv2.LINE_AA,4)
            im=im+(L*.8+bl(L,2.6)*(1.1 if DUSK else .5)+bl(L,8)*(1.2 if DUSK else .4))*vis*(1-PM)
        if WET: im=rain(im,i)
    o=np.clip(im/255,0,1); o=np.clip(o+(o-.5)*.05+.012,0,1)[CY0:CY1,CX0:CX1]; o=cv2.resize(o.astype(np.float32),(OW,OH),interpolation=cv2.INTER_AREA if OW<CX1-CX0 else cv2.INTER_CUBIC); return np.clip(o+(o-bl(o,1.1))*.25,0,1)
if len(sys.argv)>5: cv2.imwrite(sys.argv[5] if len(sys.argv)>6 else OUT+'/one.png',(frame(int(sys.argv[-1]))*255).astype(np.uint8)); sys.exit()
for i in range(int(os.environ.get('I0',0)),N,int(os.environ.get('IS',1))): cv2.imwrite('%s/%04d.png'%(OUT,i),(np.clip(frame(i)+np.random.RandomState(i).randn(OH,OW,1)*.004,0,1)*255).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1])
