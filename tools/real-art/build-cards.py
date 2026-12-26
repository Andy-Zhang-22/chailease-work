#!/usr/bin/env python3
"""行事曆行程小卡的六張照片（版本 669；使用者 2026/12/26「我想要向你做的熱氣球等這樣的物件在拜訪圖裡」）。
   熱氣球、帆船、棕櫚沙洲、跑車、樹下看海、遠方的城市：背景從三格大道那套分層圖取景，物件放大擺在正中間，一眼看得出是什麼。
   熱氣球、帆船、海鷗原本的圖很小（大道上遠遠經過用的），這裡照 build-life.py 同一套畫法先畫成三倍大再用。
   白天、黃昏、夜晚各一張，不會動。
   python3 tools/real-art/build-cards.py → assets/img/real/card/<物件>-<時段>.webp"""
import os, tempfile
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, '..', '..', 'assets', 'img', 'real'); P = os.path.join(R, 'pano'); OUT = os.path.join(R, 'card')
HI = tempfile.mkdtemp(prefix='life-hi-')
def life_hi():
    """把 build-life.py 照三倍大小再畫一次（只換倍率、輸出大小、輸出資料夾）"""
    src = open(os.path.join(HERE, 'build-life.py'), encoding='utf8').read()
    for a, b in (("S = 4  # 先畫 4 倍再縮", "S = 12"), ("OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'pano')", f"OUT = {HI!r}"),
                 ("(96, 96))", "(288, 288))"), ("(200, 80))", "(600, 240))"), ("(64, 96))", "(192, 288))"), ("GaussianBlur(S * .35)", "GaussianBlur(S * .12)")):
        assert a in src, a; src = src.replace(a, b)
    exec(compile(src, 'build-life.py', 'exec'), {'__file__': os.path.join(HERE, 'build-life.py'), '__name__': 'life'})
W,H=420,252; HOR=208
TINT={'day':(1,1,1),'dusk':(1,.9,.86),'night':(.52,.56,.86)}
def L(n,d=P): return Image.open(f'{d}/{n}.webp').convert('RGBA')
def tint(im,t):
    r=np.asarray(im,np.float32).copy(); r[...,:3]*=np.array(TINT[t],np.float32); return Image.fromarray(np.clip(r,0,255).astype(np.uint8),'RGBA')
def lum_x(back,y0=150,y1=215):
    g=np.asarray(back.convert('L'),np.float32)[y0:y1].max(0); return int(np.argmax(np.convolve(g,np.ones(41)/41,'same')))
def view(back,cx,hor_at,ch):
    cw=ch*W/H; y0=max(0,min(back.height-ch,HOR-ch*hor_at)); x0=max(0,min(back.width-cw,cx-cw/2))
    return back.crop((int(x0),int(y0),int(x0+cw),int(y0+ch))).resize((W,H),Image.LANCZOS)
def put(base,spr,cx,by,h,flip=False):
    w=max(1,round(spr.width*h/spr.height)); s=spr.resize((w,round(h)),Image.LANCZOS)
    if flip: s=s.transpose(Image.FLIP_LEFT_RIGHT)
    base.alpha_composite(s,(int(cx-w/2),int(by-h)))
def build(t):
    back=L(f'{t}-back'); sunx=lum_x(back) if t!='night' else lum_x(back,300,398)
    boat,balloon,gulls=(tint(L('life-'+n,HI),t) for n in ('boat','balloon','gulls')); car=tint(L('car'),t); hero=L(f'{t}-hero'); o={}
    im=view(back,1440,.86,230); put(im,balloon,W*.5,H*.80,190); put(im,gulls,W*.2,H*.32,34); o['balloon']=im
    im=view(back,sunx+70,.50,210); put(im,boat,W*.42,H*.50+62,200); put(im,gulls,W*.78,H*.26,30); o['boat']=im
    im=view(back,420 if t!='night' else 2900,.26,230); put(im,L(f'isle-b-{t}',R),W*.5,H*.98,230); o['isle']=im
    im=view(back,sunx-160,.50,400); sc=H/400
    for nm,dx in ((f'{t}-mid',260),(f'{t}-near',0)):
        l=L(nm); l=l.resize((round(l.width*sc),H),Image.LANCZOS); x=-dx
        while x<W: im.alpha_composite(l,(x,0)); x+=l.width
    im=im.resize((round(W*1.7),round(H*1.7)),Image.LANCZOS).crop((round(W*.35),round(H*.7),round(W*1.35),round(H*1.7)))
    put(im,car,W*.5,H*.93,96); o['car']=im
    im=view(back,sunx,.70,230); put(im,hero,W*.30,H*1.42,430); put(im,gulls,W*.72,H*.3,34); o['palm']=im
    im=view(back,1440,.66,120).filter(ImageFilter.UnsharpMask(2,70,2)); put(im,gulls,W*.3,H*.3,36); put(im,boat,W*.8,H*.66+16,60); o['city']=im
    return o
if __name__ == '__main__':
    life_hi(); os.makedirs(OUT, exist_ok=True); n = 0
    for t in ('day', 'dusk', 'night'):
        for k, im in build(t).items():
            f = os.path.join(OUT, f'{k}-{t}.webp'); im.convert('RGB').save(f, 'WEBP', quality=84, method=6); n += os.path.getsize(f)
    print('共', n // 1024, 'KB')
