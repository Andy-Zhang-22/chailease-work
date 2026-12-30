"""
天氣與節慶版：python season.py <算圖資料夾> <網站根目錄>
  fw/<場景>-<構圖>/fw0..2.png（scene.py ONLY=fw）→ <場景>-<構圖>-fw.webp（三張灰階疊成一長條），位置寫進 assets/js/season.js 的 POS
  out/<場景>-<時段>-<構圖>-rain/（scene.py WX=rain CWX=cloud）→ 底圖、城市、船（跟 build_web.py 同一套）＋ <場景>-<構圖>-wet.webp（哪裡有積水）
"""
import sys, os, json, glob, re
from PIL import Image, ImageFilter, ImageChops
from post import tone, lift
from build_web import px
import numpy as np
SRC, ROOT = sys.argv[1:3]; D = lambda n: os.path.join(ROOT, 'assets/img/real/cg', n)


def fw():
    P = {}
    for d in sorted(glob.glob(SRC + '/fw/*')):
        k = os.path.basename(d); s, f = k.split('-')
        if not os.path.exists(d + '/fw.json'): continue
        P.setdefault(s, {})[f] = [[round(v, 4) for v in p] for p in json.load(open(d + '/fw.json'))]; L = [Image.open(f'{d}/fw{i}.png').convert('L') for i in range(3)]; w, h = L[0].size; o = Image.new('L', (w, h * 3))
        for i, im in enumerate(L): o.paste(im, (0, i * h))
        if not os.path.exists(D(k + '-fw.webp')): o.save(D(k + '-fw.webp'), quality=72, method=6)
    p = os.path.join(ROOT, 'assets/js/season.js'); s = open(p, encoding='utf8').read(); s = re.sub(r'const POS = \{.*\};', lambda m: 'const POS = ' + json.dumps(P, separators=(',', ':')) + ';', s); open(p, 'w', encoding='utf8').write(s)


def rain(folder):
    k = os.path.basename(folder); s, t, f, _ = k.split('-'); J = json.load(open(folder + '/info.json')); w, h = J['w'], J['h']; base = Image.open(folder + '/base.png').convert('RGB'); L = .74 if t == 'day' else .86   # 下雨天要亮一點，不要灰成一片
    if os.path.exists(D(k + '.webp')): return
    tone(base, lift=L).save(D(k + '.webp'), quality=86, method=6); G = json.load(open(D(f'{s}-{f}.json')))
    if J['city']:   # 範圍要跟晴天那一套一樣（位置資料共用）
        c = [round(v * q) for v, q in zip(G['cb'], (w, h, w, h))]
        for i in (1, 2, 3):
            m = base.copy(); m.paste(Image.open(f'{folder}/city{i}.png').convert('RGB').crop(c), c[:2]); g = tone(m, lift=L).crop(c); W, H = g.size; e = 10; yy, xx = np.mgrid[0:H, 0:W]
            a = np.clip(np.minimum.reduce([xx if c[0] > 0 else xx + e, W - 1 - xx if c[2] < w else W - 1 - xx + e, yy, H - 1 - yy]) / e, 0, 1); g.putalpha(Image.fromarray((a * 255).astype('u1'))); g.save(D(f'{k}-c{i}.webp'), quality=84, method=6)
    if J['boats'] and 'bb' in G:
        u = [round(v * q) for v, q in zip(G['bb'], (w, h, w, h))]; m = base.copy(); r = Image.open(folder + '/boats.png').convert('RGB'); m.paste(r.crop(u), u[:2]); g = tone(m, lift=L).crop(u); d = np.asarray(ImageChops.difference(r.crop(u), base.crop(u)).filter(ImageFilter.GaussianBlur(.8))).max(2).astype('f4').copy(); d[:4] = d[-4:] = 0; d[:, :4] = d[:, -4:] = 0
        g.putalpha(Image.fromarray((np.clip((d - 9) / 16, 0, 1) * 255).astype('u1')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.7))); g.save(D(k + '-b.webp'), quality=84, method=6)
    if not os.path.exists(D(f'{s}-{f}-wet.webp')): Image.open(folder + '/wet.png').convert('L').resize((w // 2, h // 2), Image.BOX).save(D(f'{s}-{f}-wet.webp'), quality=70, method=6)



def gale(folder):
    """ 颱風版（scene.py WX=gale，資料夾 <場景>-<時段>-<構圖>-gale）：底圖照下雨版；樹彎了，前景剪影 -f-gale、遮罩 -k-gale 另外一份（mask/<場景>-<構圖>/ 是 ONLY=mask、ONLY=fg 算的） """
    k = os.path.basename(folder); s, t, f, _ = k.split('-'); rain(folder); q = f'{SRC}/mask/{s}-{f}'
    if os.path.exists(D(f'{s}-{f}-k-gale.webp')) or not os.path.exists(q + '/mask.png'): return
    K = np.asarray(Image.open(D(f'{s}-{f}-k.webp')).convert('RGB')).astype('f4') / 255; h, w = K.shape[:2]; C = Image.open(q + '/mask.png').convert('RGB').resize((w, h), Image.BOX); fg = Image.open(q + '/fg.png').convert('L'); F = np.asarray(fg.resize((w, h), Image.BOX).filter(ImageFilter.MaxFilter(3))).astype('f4') / 255
    sway = np.clip(np.asarray(C.getchannel('G').resize((w // 2, h // 2), Image.BOX).filter(ImageFilter.GaussianBlur(w * .011)).resize((w, h), Image.BICUBIC)).astype('f4') / 255 * 1.5, 0, 1); hor = json.load(open(D(f'{s}-{f}.json')))['hor']; yy = (np.arange(h) / h)[:, None]
    K = np.stack([np.asarray(C.getchannel('R')).astype('f4') / 255, (yy < hor - .004) * (1 - F), sway], 2); Image.fromarray((np.round(K * 7) / 7 * 255).astype('u1')).quantize(200).convert('RGB').save(D(f'{s}-{f}-k-gale.webp'), lossless=True, method=6)
    if s in ('isles', 'palms', 'road', 'drive'): W, H = fg.size; z = Image.new('RGBA', fg.size); z.putalpha(ImageChops.invert(fg)); z.resize((W * 2 // 3, H * 2 // 3), Image.LANCZOS).save(D(f'{s}-{f}-f-gale.webp'), quality=20, alpha_quality=55, method=6)


FESTS = dict(lunar='dusk', yuanxiao='night', mazu='dusk', duanwu='day', qixi='night', zhongyuan='night', zhongqiu='night', guoqing='night', xmas='night')


def fest(folder):
    """ 節慶版（scene.py FEST=…，下雨再加 WX=rain，資料夾 <場景>-<時段>-<構圖>[-rain]-<節慶>）：底圖、城市、船照平常那一套的調色；水和雲的遮罩＝平常那張扣掉多出來的東西（天燈、船、水燈不會跟著水紋扭） """
    k = os.path.basename(folder); s, t, f, *R, n = k.split('-'); J = json.load(open(folder + '/info.json')); w, h = J['w'], J['h']; base = Image.open(folder + '/base.png').convert('RGB'); L = (.74 if t == 'day' else .86) if R else lift(f'{s}-{t}'); G = json.load(open(D(f'{s}-{f}.json'))); tone(base, lift=L).save(D(k + '.webp'), quality=86, method=6)
    c = [round(v * q) for v, q in zip(G['cb'], (w, h, w, h))]
    for i in (1, 2, 3):
        m = base.copy(); m.paste(Image.open(f'{folder}/city{i}.png').convert('RGB').crop(c), c[:2]); g = tone(m, lift=L).crop(c); W, H = g.size; e = 10; yy, xx = np.mgrid[0:H, 0:W]
        a = np.clip(np.minimum.reduce([xx if c[0] > 0 else xx + e, W - 1 - xx if c[2] < w else W - 1 - xx + e, yy, H - 1 - yy]) / e, 0, 1); g.putalpha(Image.fromarray((a * 255).astype('u1'))); g.save(D(f'{k}-c{i}.webp'), quality=84, method=6)
    if J['boats'] and 'bb' in G and n not in ('mazu', 'duanwu', 'zhongyuan'):   # 海上本來就有東西的，不再停帆船
        u = [round(v * q) for v, q in zip(G['bb'], (w, h, w, h))]; m = base.copy(); r = Image.open(folder + '/boats.png').convert('RGB'); m.paste(r.crop(u), u[:2]); g = tone(m, lift=L).crop(u); d = np.asarray(ImageChops.difference(r.crop(u), base.crop(u)).filter(ImageFilter.GaussianBlur(.8))).max(2).astype('f4').copy(); d[:4] = d[-4:] = 0; d[:, :4] = d[:, -4:] = 0
        g.putalpha(Image.fromarray((np.clip((d - 9) / 16, 0, 1) * 255).astype('u1')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.7))); g.save(D(k + '-b.webp'), quality=84, method=6)
    if os.path.exists(D(f'{s}-{f}-k-{n}.webp')) or t != FESTS[n] or R: return   # 遮罩每個時段共用，照原本那個時段的
    K = np.asarray(Image.open(D(f'{s}-{f}-k.webp')).convert('RGB')).astype('f4'); o = Image.open(folder + '/maskb.png').convert('RGB').getchannel('B').filter(ImageFilter.MaxFilter(5)).resize((K.shape[1], K.shape[0]), Image.BOX); o = np.asarray(o).astype('f4') / 255
    Image.fromarray((np.round(K * (1 - o)[..., None] / 255 * 7) / 7 * 255).astype('u1')).quantize(200).convert('RGB').save(D(f'{s}-{f}-k-{n}.webp'), lossless=True, method=6)


def head():
    """ 頁首的跨年版：哪裡是天空（煙火被大樓擋住）＋三朵小煙火（透明底，網頁上放大、變淡） """
    k = Image.open(D('city-w-k.webp')).convert('RGB'); w, h = k.size; g = k.crop((0, int(h * .02), w, int(h * .665))).split()[1].resize((1260, 142), Image.LANCZOS).point(lambda v: min(255, int(v * 1.6))); o = Image.new('RGBA', g.size, (255, 255, 255, 0)); o.putalpha(g); o.save(D('sky-fw.webp'), quality=70, method=6)
    rnd = np.random.default_rng(7); C = 480
    for n, (c1, c2) in enumerate((((255, 190, 80), (255, 90, 30)), ((255, 80, 140), (255, 180, 90)), ((90, 170, 255), (190, 235, 255)))):
        im = np.zeros((C, C, 3), 'f4'); N = 260; z = 1 - 2 * (np.arange(N) + .5) / N; a = np.arange(N) * 2.39996; r = np.sqrt(1 - z * z); X, Y = r * np.cos(a), z * .94 + r * np.sin(a) * .34; q = .88 + .2 * rnd.random(N)
        for t in np.linspace(.22, 1, 130):   # 每一點拖一條往外亮起來的尾巴
            e = 1 - np.exp(-3 * t); x = C / 2 + X * q * e * C * .44; y = C * .47 - Y * q * e * C * .44 + t * t * C * .035; f = ((t - .22) / .78) ** 1.4; col = np.array(c1) * (1 - f) + np.array(c2) * f if n != 0 else np.array(c1) * f + np.array(c2) * (1 - f)
            ix, iy = x.astype(int), y.astype(int); fx, fy = x - ix, y - iy
            for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): np.add.at(im, (np.clip(iy + dy, 0, C - 1), np.clip(ix + dx, 0, C - 1)), (wt * (.12 + .88 * f))[:, None] * col * .95)
        b = [np.asarray(Image.fromarray(np.clip(im[..., i], 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(7)), 'f4') for i in range(3)]; im = np.clip(im * 1.5 + np.stack(b, -1) * 1.5, 0, 255); al = im.max(2); rgb = np.where(al[..., None] > 0, im * 255 / np.maximum(al, 1)[..., None], 255)
        Image.fromarray(np.dstack([rgb, al]).astype('u1')).resize((240, 240), Image.LANCZOS).save(D(f'fw-{n + 1}.webp'), quality=82, method=6)


if __name__ == '__main__':
    [gale(p) for p in sorted(glob.glob(SRC + '/out/*-gale')) if os.path.exists(p + '/info.json')]
    if len(sys.argv) > 3 and sys.argv[3] == 'gale': sys.exit()
    fw(); head(); [rain(p) for p in sorted(glob.glob(SRC + '/out/*-rain')) if not os.path.basename(p).startswith('sky') and os.path.exists(p + '/info.json')]
