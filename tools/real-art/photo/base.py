"""底圖整理：招牌換成自己寫的「2027 新年快樂」，電話、店名都拿掉。輸出 base.npy（照片 270 列起、0～2700 欄）"""
import cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont
A=cv2.imread('work/pano.jpg').astype(np.float32); RS=np.random.RandomState(3)
FT='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
def sign(q,bg,items=(),w=None,h=None,shade=.10,soft=.55,keep=.0):
    """q：四角（左上、右上、右下、左下，照片座標）；items：(字, 中心x, 中心y, 字高, 顏色 BGR, 直排)"""
    global A
    q=np.float32(q); w=w or 400; h=h or 400; im=Image.new('RGB',(w,h),tuple(int(v) for v in bg[::-1])); d=ImageDraw.Draw(im)
    for t,cx,cy,s,c,v in items:
        f=ImageFont.truetype(FT,int(s*h)); c=tuple(int(x) for x in c[::-1])
        if v:
            y=cy*h-len(t)*s*h*1.12/2
            for ch in t: b=d.textbbox((0,0),ch,font=f); d.text((cx*w-(b[0]+b[2])/2,y),ch,font=f,fill=c,stroke_width=max(1,int(s*h*.025)),stroke_fill=c); y+=s*h*1.12
        else: b=d.textbbox((0,0),t,font=f); d.text((cx*w-(b[0]+b[2])/2,cy*h-(b[1]+b[3])/2),t,font=f,fill=c,stroke_width=max(1,int(s*h*.03)),stroke_fill=c)
    p=np.asarray(im)[...,::-1].astype(np.float32)
    n=cv2.resize(RS.randn(6,4).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC); p=p*(1+n*shade*.35)[...,None]*(1+shade*(.5-np.linspace(0,1,h)))[:,None,None]
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),q); x0,y0=np.floor(q.min(0)).astype(int)-3; x1,y1=np.ceil(q.max(0)).astype(int)+3; S=4
    T=np.float32([[S,0,-x0*S],[0,S,-y0*S],[0,0,1]]); W_,H_=(x1-x0),(y1-y0); r=cv2.resize(cv2.warpPerspective(p,T@M,(W_*S,H_*S),borderMode=cv2.BORDER_REPLICATE),(W_,H_),interpolation=cv2.INTER_AREA); m=cv2.resize(cv2.warpPerspective(np.ones((h,w),np.float32),T@M,(W_*S,H_*S)),(W_,H_),interpolation=cv2.INTER_AREA)[...,None]
    r=cv2.GaussianBlur(r,(0,0),soft)+RS.randn(H_,W_,1)*2; o=A[y0:y1,x0:x1]
    if keep: L=cv2.GaussianBlur(o.mean(2),(0,0),7); r=r*(1-keep+keep*(L/max(1,np.median(L))))[...,None]
    A[y0:y1,x0:x1]=o*(1-m)+np.clip(r,0,255)*m
def wipe(q,s=5):   # 小店招：字抹掉、顏色留著
    global A
    q=np.int32(q); m=np.zeros(A.shape[:2],np.float32); cv2.fillPoly(m,[q],1); x0,y0=q.min(0)-20; x1,y1=q.max(0)+20; a=A[y0:y1,x0:x1]; k=m[y0:y1,x0:x1]; g=np.percentile(a[k>0],62,0); kb=cv2.GaussianBlur(k,(0,0),.7)[...,None]
    num=cv2.GaussianBlur(a*k[...,None],(0,0),s); den=cv2.GaussianBlur(k,(0,0),s)[...,None]; b=num/np.maximum(den,1e-3)*.45+g*.55+RS.randn(*k.shape,1)*2.5; A[y0:y1,x0:x1]=a*(1-kb)+b*kb
W3=(238,240,240); RED=(48,48,206); YE=(60,215,240)
sign([(674,739),(688,739),(688,759),(674,759)],(95,212,232),[('2027',.5,.5,.42,(60,60,60),0)])
sign([(674,759),(688,759),(688,800),(674,803)],(205,212,216),shade=.06)
sign([(764,757),(776.5,757),(776.5,828),(763,828)],(214,208,176),[('新年快樂',.5,.42,.13,(150,95,40),1)],200,900)
sign([(807,809),(831,809),(829,872),(805,872)],(45,222,238),[('新年快樂',.5,.5,.185,(45,45,170),1)],300,800)
sign([(804.5,872),(828.5,872),(827.5,889),(804,888)],(214,208,222),[('2027',.5,.5,.55,(70,60,190),0)],300,220)
sign([(898,787),(918,787),(917,823),(897.5,823)],(216,212,208),shade=.05)
sign([(923,765),(949,765),(949,776),(923,776)],(222,224,222),shade=.04)
sign([(922.5,776),(949,776),(946.5,840),(922,839)],(88,198,160),[('2027',.42,.13,.13,W3,0),('新年快樂',.45,.60,.165,W3,1)],400,900)
sign([(953.5,789),(992,789),(991.5,824),(953.5,824)],(52,52,212),[('2027',.5,.30,.36,W3,0),('新年快樂',.5,.72,.24,(110,225,250),0)],440,400)
sign([(1997,845),(2133,857),(2132,916),(1998,903)],(110,46,20),[('2027',.24,.5,.42,(120,215,250),0),('新年快樂',.71,.5,.30,W3,0)],900,390,.16)
sign([(1964,915.5),(2026.5,942.5),(2026.5,1100),(1964.5,1086)],(150,62,34),[('2027',.5,.13,.13,(120,215,250),0),('新年快樂',.5,.58,.145,W3,1)],420,1000,.25)
sign([(1894.5,876),(1912,876),(1912,913),(1894.5,909)],(170,140,70),shade=.1)
for q in [[(880,904),(901,904),(901,912),(880,912)],[(907,909),(923,909),(923,917),(907,917)],[(907,924),(923,924),(923,931),(907,931)],[(927,948),(957,951),(957,960),(927,957)],[(970,917),(978,917),(978,957),(970,957)],
 [(989,994),(997,994),(997,1016),(989,1016)],[(1007,995),(1014,995),(1014,1016),(1007,1016)],[(1007,1016),(1014,1016),(1014,1026),(1007,1026)],[(1047,967),(1056,967),(1056,1015),(1047,1015)],[(1061,1020),(1068,1020),(1068,1052),(1060,1052)],
 [(1151,979),(1175,979),(1175,992),(1151,992)],[(1134,1059),(1142,1059),(1141,1086),(1133,1086)],[(1183,1062),(1190,1062),(1190,1080),(1183,1080)],[(1144,1082),(1178,1080),(1178,1087),(1144,1090)],
 [(2110,944),(2222,938),(2222,952),(2110,957)],[(2322,824),(2352,824),(2352,848),(2322,846)],[(2322,846),(2352,848),(2351,876),(2322,884)]]: wipe(q)
for x0,y0,x1,y1 in [(1300,722,1332,746),(1418,725,1446,748)]: A[y0:y1,x0:x1]=np.median(A[y0:y1,x0:x1].reshape(-1,3),0)*.8+RS.randn(y1-y0,x1-x0,1)*3
np.save('work/base.npy',A[270:1187,:2700]); A=np.clip(A,0,255).astype(np.uint8)
z=lambda a,s:cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
cv2.imwrite('work/z1.jpg',z(A[720:915,650:1010],4)); cv2.imwrite('work/z3.jpg',np.vstack([z(A[820:1100,1880:2380],3)[:, :1500],z(A[850:1110,860:1360],3)]))
