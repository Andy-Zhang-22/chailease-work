"""
把算好的圖調色、裁好、壓成網站用的：python build_web.py <算圖資料夾> <網站的 assets/img/real/cg> [只做哪些，例如 palms-dusk]
  算圖資料夾裡：out/<場景>-<時段>-<構圖>/（scene.py）、fg/<場景>-<構圖>.png|json（scene.py ONLY=fg）、obj/（objects.py）
每個場景出：底圖、-c1..3 城市長高的那一塊、-b 停著的船（透明底）；每個構圖共用：-k 遮罩（紅＝水、綠＝會飄的天空、藍＝樹葉，外圍漸強）、
-f 前景剪影（透明＝前景）、.json 位置（海平線、窗、樓頂燈、船、車道、路燈、看板）。
"""
import sys, os, json, glob
import numpy as np
from PIL import Image, ImageFilter, ImageChops, ImageDraw
from post import tone, lift
SRC, DST = sys.argv[1:3]; ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
os.makedirs(DST, exist_ok=True); D = lambda n: os.path.join(DST, n); R3 = lambda v: round(float(v), 4)
fresh = lambda out, *src: os.path.exists(out) and all(os.path.getmtime(out) >= os.path.getmtime(s) for s in src)


def tops(v, n):   # 樓頂紅燈：高的樓先，太近的只留一顆，遠遠看才不會糊成一片紅
    o = []
    for p in sorted(v, key=lambda q: q[1]):
        if len(o) < n and all(abs(p[0] - q[0]) > .012 for q in o): o.append(p[:2])
    return o


def fill(v, clear, n=90):   # 矮城市看得到的窗不到 90 扇：在同一棟相鄰兩扇的中間補，今天打幾通就亮得到幾扇
    v = [list(p[:2]) for p in clear(v)[:n]]
    for r in range(4):
        if len(v) >= n: break
        near = [(a, b) for i, a in enumerate(v) for b in v[:i] if .0015 < abs(a[0] - b[0]) + abs(a[1] - b[1]) < .014 * (1 + r * .4)]
        v += clear([[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] for a, b in near])
    return v[:n]


def px(b, w, h): return [int(b[0] * w), int(b[1] * h), int(np.ceil(b[2] * w)), int(np.ceil(b[3] * h))]


def scene(folder):
    k = os.path.basename(folder); s, t, f = k.split('-'); J = json.load(open(folder + '/info.json')); w, h = J['w'], J['h']; base = Image.open(folder + '/base.png').convert('RGB')
    P = f'{s}-{f}.json'; q = 88
    if fresh(D(k + '.webp'), folder + '/info.json') and os.path.exists(D(P)): return
    L = lift(k); B = tone(base, lift=L); B.save(D(k + '.webp'), quality=q, method=6); out = {'w': w, 'h': h, 'hor': R3(J['hor'])}
    if J['city']:
        c = px(J['city'], w, h); out['cb'] = [c[0] / w, c[1] / h, c[2] / w, c[3] / h]; out['city'] = 1
        for i in (1, 2, 3):
            m = base.copy(); m.paste(Image.open(f'{folder}/city{i}.png').convert('RGB').crop(c), c[:2]); g = tone(m, lift=L).crop(c); W, H = g.size
            a = np.zeros((H, W), 'f4'); e = 10; yy, xx = np.mgrid[0:H, 0:W]; d = np.minimum.reduce([xx if c[0] > 0 else xx + e, W - 1 - xx if c[2] < w else W - 1 - xx + e, yy, H - 1 - yy]); a = np.clip(d / e, 0, 1); g.putalpha(Image.fromarray((a * 255).astype('u1'))); g.save(D(f'{k}-c{i}.webp'), quality=q, method=6)
    if J['boats']:   # 只留跟沒有船那張不一樣的地方（船、倒影），底下城市長多高都疊得上去
        b = J['boats']; u = px([max(0, min(v[0] for v in b)), max(0, min(v[1] for v in b)), min(1, max(v[2] for v in b)), min(1, max(v[3] for v in b))], w, h); m = base.copy(); r = Image.open(folder + '/boats.png').convert('RGB'); m.paste(r.crop(u), u[:2]); g = tone(m, lift=L).crop(u)
        d = np.asarray(ImageChops.difference(r.crop(u), base.crop(u)).filter(ImageFilter.GaussianBlur(.8))).max(2).astype('f4').copy(); d[:4] = d[-4:] = 0; d[:, :4] = d[:, -4:] = 0;   # 算圖範圍的邊是黑的，不要算進去
        a = Image.fromarray((np.clip((d - 9) / 16, 0, 1) * 255).astype('u1')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.7)); g.putalpha(a); g.save(D(k + '-b.webp'), quality=q, method=6)
        out['bb'] = [R3(u[0] / w), R3(u[1] / h), R3(u[2] / w), R3(u[3] / h)]; out['boats'] = [[R3(max(0, x)) for x in v] for v in b]
    if os.path.exists(D(P)): return
    # 遮罩（半尺寸、無失真）與前景剪影
    fg = Image.open(f'{SRC}/fg/{s}-{f}.png').convert('L').resize((w, h)); M = np.asarray(Image.open(folder + '/maskb.png').convert('RGB')).astype('f4') / 255; C = np.asarray(Image.open(folder + '/mask.png').convert('RGB')).astype('f4') / 255; F = np.asarray(fg).astype('f4') / 255
    leaf = Image.fromarray((C[..., 1] * 255).astype('u1')); sway = np.asarray(leaf.resize((w // 4, h // 4), Image.BOX).filter(ImageFilter.GaussianBlur(w * .011)).resize((w, h), Image.BICUBIC)).astype('f4') / 255; sway = np.clip(sway * 1.5, 0, 1)
    solid = Image.fromarray((np.clip(F + C[..., 2] + M[..., 0], 0, 1) * 255).astype('u1')).filter(ImageFilter.MaxFilter(5)); yy = (np.arange(h) / h)[:, None]; xx = np.arange(w)[None, :] / w; sky = (1 - np.asarray(solid).astype('f4') / 255) * (yy < J['hor'] - .004)
    for tt in ('dusk', 'night'):   # 遮罩三個時段共用：太陽、月亮在的地方雲不飄，不然會疊出兩個月亮
        q = f'{SRC}/out/{s}-{tt}-{f}/info.json'; c = json.load(open(q)).get('sun') if os.path.exists(q) else None
        if c: sky *= np.clip(np.hypot((xx - c[0]) * w, (yy - c[1]) * h) / (h * .16) - .55, 0, 1)
    K = np.stack([M[..., 0], sky, sway], 2); Image.fromarray((np.round(K * 7) / 7 * 255).astype('u1')).resize((w // 2, h // 2), Image.BOX).quantize(200).convert('RGB').save(D(f'{s}-{f}-k.webp'), lossless=True, method=6)
    G = json.load(open(f'{SRC}/fg/{s}-{f}.json'))
    if s not in ('city', 'sea', 'hills'):   # 城市、海、遠山前面沒有東西；北北基桃各區（areas*.py）都有前景
        z = Image.new('RGBA', (w, h)); z.putalpha(ImageChops.invert(fg)); z.resize((w * 2 // 3, h * 2 // 3), Image.LANCZOS).save(D(f'{s}-{f}-f.webp'), quality=20, alpha_quality=55, method=6)
    near = np.asarray(fg.filter(ImageFilter.MaxFilter(7))); clear = lambda v: [p for p in v if near[min(h - 1, max(0, int(p[1] * h))), min(w - 1, max(0, int(p[0] * w)))] < 60]   # 被前面的樹擋住的窗、紅燈不畫
    out['win'] = [[[R3(a) for a in p] for p in fill(v, clear)] for v in J['win']]; out['bcn'] = [[[R3(a) for a in p] for p in tops(clear(v), 14 if s == 'city' else 8)] for v in J['bcn']]
    if G['lamps']: out['lamps'] = [[R3(p[0]), R3(p[1])] for p in G['lamps'] if -.02 < p[0] < 1.02 and p[1] > -.02]
    if G['lanes']: out['lanes'] = G['lanes']
    if 'board' in G: out['board'] = G['board']
    json.dump(out, open(D(P), 'w'), separators=(',', ':'))


def soft(im, v):
    """車：輪拱上緣透空的小縫補成暗的（側面）；地上的影子到圖的邊緣要淡掉，不能是一條直線；整張圖很淡的一層拿掉（夜晚看得到方框）"""
    w, h = im.size; a = np.asarray(im).astype('f4').copy(); a[..., 3] = np.clip((a[..., 3] - 36) * 255 / 219, 0, 255)
    if v == 'side':
        q = (w // 2, h // 2); H = Image.new('L', (q[0] + 2, q[1] + 2), 255); H.paste(im.getchannel('A').resize(q, Image.BOX).point(lambda k: 0 if k > 200 else 255), (1, 1)); ImageDraw.floodfill(H, (0, 0), 128)
        hole = np.asarray(H.crop((1, 1, q[0] + 1, q[1] + 1)).point(lambda k: 255 * (k == 255)).filter(ImageFilter.MaxFilter(3)).resize((w, h), Image.BILINEAR)).astype('f4')[..., None] / 255; hole[:int(h * .42)] = 0   # 尾翼底下本來就看得穿
        a = a * (1 - hole) + np.array([9, 9, 11, 255], 'f4') * hole
    y = np.arange(h)[:, None] / h; x = np.arange(w)[None, :] / w; ease = lambda k: np.clip(k, 0, 1) ** 2 * (3 - 2 * np.clip(k, 0, 1))
    if v == 'side': a[..., 3] *= np.maximum(ease(np.minimum(x, 1 - x) / .13), ease((.86 - y) / .03) * ease((a[..., 3] - 190) / 45)) * ease((1 - y) / .065)
    else: solid = ease((a[..., 3] - 215) / 30); a[..., 3] *= np.maximum(solid * (y < .93), ease(np.minimum(x, 1 - x) / .2) * ease((1 - y) / .16))
    return Image.fromarray(np.clip(a, 0, 255).astype('u1'))


def objs():
    """物件：同一種角度全部裁成一樣大，把車身寬、輪子高量出來（street-film.js 的 OBJ）"""
    O = lambda n: Image.open(f'{SRC}/obj/{n}.png').convert('RGBA'); info = {}
    names = [os.path.basename(p)[:-4] for p in glob.glob(SRC + '/obj/*.png')]
    def put(n, im, w, name=None): im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); a = im.getchannel('A'); g = tone(im.convert('RGB'), glow=0, lift=lift(name or n)); g.putalpha(a); g.save(D(f'o-{name or n}.webp'), quality=82, method=6)
    for v, W in (('side', 720), ('away', 300), ('come', 300)):
        L = [n for n in names if n.endswith('-' + v)]
        if not L: continue
        U = np.zeros((O(L[0]).height, O(L[0]).width), 'f4'); hard = []
        for n in L: a = np.asarray(O(n).getchannel('A')).astype('f4'); U = np.maximum(U, a); hard.append(Image.fromarray(((a > 235) * 255).astype('u1')).getbbox())
        ys, xs = np.where(U > 6); bx = [xs.min(), ys.min(), xs.max() + 1, ys.max() + 1]; hb = [np.median([h_[i] for h_ in hard]) for i in range(4)]
        info[v] = {'ar': R3((bx[3] - bx[1]) / (bx[2] - bx[0])), 'len': R3((hb[2] - hb[0]) / (bx[2] - bx[0])), 'base': R3((hb[3] - bx[1]) / (bx[3] - bx[1]))}
        for n in L: im = O(n).crop(bx); put(n, soft(im, v), W)
    for n, W in (('boat', 330), ('balloon', 300)):
        L = [f'{n}-{t}' for t in ('dusk', 'day', 'night') if f'{n}-{t}' in names]
        if not L: continue
        bx = O(L[0]).getchannel('A').point(lambda v: 255 * (v > 8)).getbbox()
        for m in L:
            im = O(m)
            if n == 'boat':   # 倒影往下淡掉、左右晃碎
                a = np.asarray(im).copy(); y0 = int(im.height * WL); H = im.height - y0
                for y in range(y0, im.height): z = (y - y0) / H; a[y] = np.roll(a[y], int(round(3.2 * z * np.sin(y * .9) + 2 * np.sin(y * .37))), 0); a[y, :, 3] = (a[y, :, 3] * max(0, .55 * (1 - z * 1.9))).astype('u1')
                im = Image.fromarray(a)
            im = im.crop(bx); info[n] = {'ar': R3(im.width / im.height), 'base': R3((WL * O(m).height - bx[1]) / (bx[3] - bx[1])) if n == 'boat' else 1}; put(m, im, W)
    for t in ('dusk', 'day', 'night'):
        if f'board-{t}' in names: put(f'board-{t}', O(f'board-{t}'), 420)
        L = [O(f'gulls-{t}-{i}') for i in range(12) if f'gulls-{t}-{i}' in names]
        if len(L) == 12:
            w, h = 400, round(400 * L[0].height / L[0].width); sh = Image.new('RGBA', (w * 12, h)); [sh.paste(im.resize((w, h), Image.LANCZOS), (i * w, 0)) for i, im in enumerate(L)]; put(f'gulls-{t}', sh, w * 12); info['gulls'] = {'ar': R3(h / w)}
    print('OBJ', json.dumps(info))


WL = .741   # 帆船那張圖的水線高度
if __name__ == '__main__':
    if ONLY == 'obj': objs(); sys.exit()
    for p in sorted(glob.glob(SRC + '/out/*')):
        k = os.path.basename(p)
        if ONLY and not k.startswith(ONLY): continue
        if os.path.exists(p + '/info.json'): scene(p)
