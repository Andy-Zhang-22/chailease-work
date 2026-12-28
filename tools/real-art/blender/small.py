"""
小張的圖（行事曆照片小卡、詳細頁右下角、貼紙、掛照片的船與熱氣球、頁首天空），都從同一批算圖裁出來：
  python small.py <算圖資料夾> <網站的 assets/img/real>      素材還沒算好的先跳過，算好再跑一次
"""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from post import tone, lift
SRC, DST = sys.argv[1:3]; O = lambda *a: os.path.join(SRC, *a); D = lambda *a: os.path.join(DST, *a); TOD = ('day', 'dusk', 'night')
for d in ('card', 'pic', 'cg'): os.makedirs(D(d), exist_ok=True)
miss = []


def need(*f):
    ok = all(os.path.exists(x) for x in f)
    if not ok: miss.append(os.path.basename(os.path.dirname(f[0])) + '/' + os.path.basename(f[0]))
    return ok


def rgba(im, glow=0, k=''): a = im.getchannel('A'); g = tone(im.convert('RGB'), glow=glow, lift=lift(k)); g.putalpha(a); return g
def full(d, im): c = json.load(open(d + '/info.json'))['city']; w, h = im.size; u = [int(c[0] * w), int(c[1] * h) + 3, int(c[2] * w), int(c[3] * h) - 3]; im.paste(Image.open(d + '/city3.png').convert('RGB').crop(u), u[:2]); return im   # 長滿的城市貼回去（上下各縮 3 點：算圖範圍的邊是黑的，貼進去會變一條線）
def cover(im, w, h, x=.5, y=.5): s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); l = round((im.width - w) * x); t = round((im.height - h) * y); return im.crop((l, t, l + w, t + h))


for t in TOD:
    # 行事曆照片小卡與本月旅程：物件的三張是專門算的，另外四張從大場景裁
    for n, c in (('balloon', 'cballoon'), ('boat', 'cboat'), ('car', 'ccar')):
        f = O('obj', f'{c}-{t}.png')
        if need(f): tone(Image.open(f).convert('RGB'), lift=lift(f'{c}-{t}')).save(D('card', f'{n}-{t}.webp'), quality=84, method=6)
    for n, s, x in (('isle', 'isles', .30), ('palm', 'palms', .12), ('city', 'city', .62), ('hills', 'hills', .55)):
        f = O('out', f'{s}-{t}-d', 'city3.png' if n == 'city' else 'base.png'); b = O('out', f'{s}-{t}-d', 'base.png')
        if not need(b, f): continue
        im = Image.open(b).convert('RGB')
        if n == 'city': im = full(O('out', f'{s}-{t}-d'), im)
        cover(tone(im, lift=lift(f'{s}-{t}')), 840, 504, x).save(D('card', f'{n}-{t}.webp'), quality=84, method=6)
    # 詳細頁右下角的椰影
    f = O('obj', f'corner-{t}.png')
    if need(f): rgba(Image.open(f).convert('RGBA'), k=f'corner-{t}').resize((440, 400), Image.LANCZOS).save(D(f'drawer-{t}.webp'), quality=82, method=6)
    # 頁首：同一個城市，只留天空、遠方的天際線和一點海；多雲、下雨另外算
    for wx in ('', '-cloud', '-rain'):
        f = O('out', f'sky-{t}{wx}' if wx else f'city-{t}-w', 'base.png')
        if not need(f): continue
        im = Image.open(f).convert('RGB')
        if not wx: im = full(O('out', f'city-{t}-w'), im)
        im = tone(im, lift=lift(f'sky-{t}')); w, h = im.size; im.crop((0, int(h * .02), w, int(h * .665))).save(D('cg', f'sky-{t}{wx}.webp'), quality=84, method=6)
# 掛照片的熱氣球與帆船（照片只在使用者的裝置）：這裡出球皮的形狀，和罩在照片上面的明暗、接縫、繩子、吊籃、船身、倒影
def shade(im, area):   # 白布上的明暗 → 比中間暗的變半透明的黑、亮的變半透明的白；area 以外（吊籃、船身）照原樣
    a = np.asarray(im).astype('f4'); l = a[..., :3] @ np.array([.3, .59, .11], 'f4'); m = np.percentile(l[area], 72); o = a.copy(); d = l < m
    o[..., :3][area] = np.where(d[..., None], np.array([24, 18, 34], 'f4'), 255.)[area]; o[..., 3][area] = (np.where(d, np.clip(1 - l / m, 0, .62), np.clip((l - m) / (255 - m) * .8, 0, .7)) * a[..., 3])[area]; return Image.fromarray(o.astype('u1'))


f = O('obj', 'bplain-day.png')
if need(f):
    im = rgba(Image.open(f).convert('RGBA')); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 24)).getbbox()); w, h = im.size; al = np.asarray(im.getchannel('A')); yy = np.mgrid[0:h, 0:w][0]; e = (al > 128) & (yy < h * .775)
    shade(im, e).save(D('pic', 'balloon-top.webp'), quality=88, method=6); k = np.zeros((h, w, 4), 'u1'); k[..., :3] = 255; k[..., 3] = np.where(yy < h * .775, al, 0); Image.fromarray(k).save(D('pic', 'balloon-mask.webp'), quality=70, method=6)
f = O('obj', 'pboat-day.png')
if need(f):
    import math; im = Image.open(f).convert('RGBA'); w, h = im.size; a = np.asarray(im).copy(); y0 = int(h * .7795)   # 水線以下是倒影：往下淡掉、左右晃碎
    for y in range(y0, h): z = (y - y0) / (h - y0); a[y] = np.roll(a[y], int(round(3.2 * z * math.sin(y * .9) + 2 * math.sin(y * .37))), 0); a[y, :, 3] = (a[y, :, 3] * max(0, .55 * (1 - z * 1.7))).astype('u1')
    im = rgba(Image.fromarray(a)); pts = [(268, 241), (455, 226), (474, 530), (250, 530)]; from PIL import ImageDraw; g = Image.new('L', (w, h)); ImageDraw.Draw(g).polygon(pts, fill=255); bx = (210, 198, 500, 740)
    shade(im, np.asarray(g) > 0).crop(bx).save(D('pic', 'boat-top.webp'), quality=88, method=6); W, H = bx[2] - bx[0], bx[3] - bx[1]; print('帆的 clip-path', W, H, ', '.join('%.1f%% %.1f%%' % ((x - bx[0]) / W * 100, (y - bx[1]) / H * 100) for x, y in pts))
# 換頁那道浪；本月旅程終點的煙火（黑底 → 透明：亮度當透明度，顏色除回來）
f = O('obj', 'tide.png')
if need(f): im = rgba(Image.open(f).convert('RGBA')); im.crop((0, int(im.height * .20), im.width, im.height)).save(D('cg', 'tide.webp'), quality=82, method=6)
f = O('obj', 'fw.png')
if need(f):
    x = np.asarray(Image.open(f).convert('RGB').filter(ImageFilter.GaussianBlur(.6))).astype('f4'); g = lambda r: np.asarray(Image.open(f).convert('RGB').filter(ImageFilter.GaussianBlur(r))).astype('f4'); x = np.clip(x * 1.1 + g(6) * .9 + g(22) * .9, 0, 255); a = x.max(2); a[-40:] *= np.linspace(1, 0, 40)[:, None]
    Image.fromarray(np.dstack([np.clip(x / np.maximum(a, 1)[..., None] * 255, 0, 255), a]).astype('u1')).save(D('trip-fw.webp'), quality=84, method=6)
# 貼紙簿
for n, s in (('ball', 'ball'), ('drink', 'drink'), ('sun', 'sun'), ('umbrella', 'parasol'), ('pop', 'pop'), ('shades', 'shades'), ('flamingo', 'flamingo'), ('surf', 'surf'), ('island', 'island'), ('boat', 'boat'), ('balloon', 'balloon'), ('super', 'super')):
    f = O('obj', f'st-{s}.png')
    if not need(f): continue
    im = Image.open(f).convert('RGBA'); a = np.asarray(im).copy(); h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; e = np.clip(np.minimum.reduce([xx, w - 1 - xx, yy, h - 1 - yy]) / (w * .24), 0, 1) ** 1.5; a[..., 3] = np.where(a[..., 3] < 235, a[..., 3] * e, a[..., 3]); im = Image.fromarray(a); b = im.getchannel('A').point(lambda v: 255 * (v > 6)).getbbox(); im = im.crop(b); m = max(im.size); q = Image.new('RGBA', (m, m)); q.paste(im, ((m - im.width) // 2, (m - im.height) // 2))
    rgba(q).resize((256, 256), Image.LANCZOS).save(D('cg', f'st-{n}.webp'), quality=84, method=6)
print('還沒算好：', ' '.join(sorted(set(miss))) or '沒有')
