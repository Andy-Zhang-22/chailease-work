#!/usr/bin/env python3
"""各分頁最下面那張圖的幾種場景（使用者 2026/12/26「不要都同一個場景」「每個分頁都隨機換一下」）。
   全部從三格大道那套精算好的分層圖（assets/img/real/pano/）重新取景、擺上帆船／熱氣球／海鷗／沙洲／棕櫚／跑車，
   每個場景白天、黃昏、夜晚各一張，不會動（零重畫成本）。
   python3 tools/real-art/build-footers.py → assets/img/real/foot/<場景>-<時段>.webp"""
import json
import os
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
R = os.path.join(ROOT, 'assets', 'img', 'real')
S = int(os.environ.get('S', '1'))   # S=2：電腦用的兩倍解析度那一套（版本 699）→ foot2x/，來源是 pano2x/；下面的座標都還是 1500×300 的單位，貼的時候才乘 S
P = os.path.join(R, 'pano2x' if S == 2 else 'pano')
OUT = os.path.join(R, 'foot2x' if S == 2 else 'foot')
W, H = 1500, 300
HOR = 208                     # 大圖的地平線（400 高的 52%）
TINT = {'day': (1, 1, 1), 'dusk': (1, .88, .84), 'night': (.5, .55, .86)}
def L(n, d=P):
    f = os.path.join(d, n + '.webp')
    if not os.path.exists(f): f = os.path.join(R, 'pano', n + '.webp')   # 小圖（船、熱氣球、海鷗、車）只有一套，貼的時候會照 S 縮放
    return Image.open(f).convert('RGBA')
def tint(im, t, a=1.0):
    r = np.asarray(im, np.float32).copy(); r[..., :3] *= np.array(TINT[t], np.float32); r[..., 3] *= a
    return Image.fromarray(np.clip(r, 0, 255).astype(np.uint8), 'RGBA')
def lum_x(back, y0=150, y1=215):
    """太陽／月亮倒影最亮的那一欄"""
    g = np.asarray(back.convert('L'), np.float32)[y0 * S:y1 * S].max(0)
    k = np.ones(41 * S) / (41 * S); return int(np.argmax(np.convolve(g, k, 'same'))) // S
def view(back, cx, hor_at, ch):
    """從天空海那張裁一塊：中心欄 cx、高 ch（原圖像素）、地平線放在成品高度的 hor_at（0～1）→ W×H"""
    cx *= S; ch *= S
    cw = ch * W / H; y0 = HOR * S - ch * hor_at
    y0 = max(0, min(back.height - ch, y0)); x0 = max(0, min(back.width - cw, cx - cw / 2))
    im = back.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W * S, H * S), Image.LANCZOS); ch //= S
    if ch < 220: im = im.filter(ImageFilter.UnsharpMask(2, 60, 2))
    return im, (H / ch), x0, y0      # 倍率與原點，給貼東西換算位置
def put(base, spr, cx, by, h, flip=False):
    """把小圖貼上去：底邊中心在 (cx, by)，高 h"""
    cx *= S; by *= S; h *= S
    w = max(1, round(spr.width * h / spr.height)); s = spr.resize((w, max(1, round(h))), Image.LANCZOS)
    if flip: s = s.transpose(Image.FLIP_LEFT_RIGHT)
    base.alpha_composite(s, (int(cx - w / 2), int(by - h)))
def reflect(base, spr, cx, by, h, a=.28):
    cx *= S; by *= S; h *= S
    w = max(1, round(spr.width * h / spr.height)); s = spr.resize((w, max(1, round(h))), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM)
    s = s.resize((w, max(1, round(h * .55)))).filter(ImageFilter.GaussianBlur(1.6 * S))
    r = np.asarray(s, np.float32).copy(); r[..., 3] *= a * np.linspace(1, 0, s.height)[:, None]
    base.alpha_composite(Image.fromarray(r.astype(np.uint8), 'RGBA'), (int(cx - w / 2), int(by)))
def hazed(spr, base, cx, hy_, a):
    """版本 703：越遠越淡越偏藍——把小圖的顏色往「它後面地平線那一帶的顏色」拉 a（0～1）"""
    if a <= 0: return spr
    x = int(max(20, min(W - 20, cx)) * S); y = int(hy_ * S)
    col = np.asarray(base.convert('RGB'), np.float32)[max(0, y - 6 * S):y + 2 * S, x - 20 * S:x + 20 * S].reshape(-1, 3).mean(0)
    r = np.asarray(spr, np.float32).copy(); r[..., :3] = r[..., :3] * (1 - a) + col * a
    return Image.fromarray(np.clip(r, 0, 255).astype(np.uint8), 'RGBA')
def tile(base, layer, scale, dy, dx=0):
    s = layer.resize((round(layer.width * scale), round(layer.height * scale)), Image.LANCZOS); x = -dx * S; dy *= S
    while x < W * S: base.alpha_composite(s, (int(x), int(dy))) if x + s.width > 0 else None; x += s.width

INFO = {}
def build(t):
    back = L(f'{t}-back'); sunx = lum_x(back) if t != 'night' else lum_x(back, 300, 398)
    boat, balloon, gulls, car = (tint(L(n), t) for n in ('life-boat', 'life-balloon', 'life-gulls', 'car'))
    hero = L(f'{t}-hero'); o = {}
    INFO[t] = {'pano': {'sun': round(sunx / back.width * S, 4), 'hor': HOR / 400}}
    def info(k, x0, y0, ch, hor):   # 這個場景是從大圖哪一塊裁的（給網站把海面閃光那兩張對上去）、太陽（月亮）在這張圖的哪裡（0～1，可能在圖外）
        cw = ch * W / H; INFO[t][k] = {'crop': [round(x0 / S / (back.width / S), 5), round(y0 / S / 400, 5), round(cw / (back.width / S), 5), round(ch / 400, 5)], 'sun': round((sunx - x0 / S) / cw, 4), 'hor': hor}
    hy = lambda hor_at: H * hor_at
    # 1 海上的夕陽／月光：帆船、海鷗
    im, k, x0, y0 = view(back, sunx, .46, 250)
    # 版本 703：畫在圖裡的帆船拿掉——海上停幾艘改由本週拜訪場數決定（street-film.js 的 moor），圖裡再畫兩艘數字就對不起來
    put(im, hazed(gulls, im, W * .5 - 330, hy(.46), .18), W * .5 - 330, hy(.46) - 40, 46)
    o['sea'] = im; info('sea', x0, y0, 250, .46)
    # 2 遠方的城市：拉近的天際線＋熱氣球
    # 版本 699：天際線用另外算好的兩倍大那張（pano/<時段>-city.webp，build-pano.js），不再從 400 高的遠景放大；
    # 寬螢幕上這張圖只露出中間三分之一高（上下被裁掉），熱氣球、海鷗都放在那一段裡，不會被上緣切到
    # 版本 703：天際線拆成獨立的圖層（citybase＋citysky0～3，城市會長高、亮窗燈），這裡的海鷗貼在「沒有天際線的底」上，網站再把天際線疊上去；
    # city-<時段>.webp 是合好的（長滿的樣子），給還沒拿到進度數字時用。原本畫在圖裡的兩顆熱氣球拿掉：天際線疊上去以後它們會被樓擋掉一半；會飄過去的熱氣球照舊（street-film.js）。
    cb = L(f'{t}-citybase').resize((W * S, H * S), Image.LANCZOS); sunv = (sunx - 1065) * 2
    put(cb, hazed(gulls, cb, W * .5 - 120, hy(.62), .25), W * .5 - 120, hy(.62) - 52, 26)
    o['citybase'] = cb.copy(); cb.alpha_composite(L(f'{t}-citysky3').resize((W * S, H * S), Image.LANCZOS))
    o['city'] = cb; INFO[t]['city'] = {'sun': round(sunv / W, 4), 'hor': .62}
    # 3 遠山：山影、歸帆
    im, k, x0, y0 = view(back, 2420, .58, 160)
    put(im, hazed(gulls, im, W * .5 + 200, hy(.58), .18), W * .5 + 200, hy(.58) - 70, 40)
    o['hills'] = im; info('hills', x0, y0, 160, .58)
    # 4 棕櫚沙洲：一串小島
    im, k, x0, y0 = view(back, 420 if t != 'night' else 2900, .30, 230)
    ia, ib = L(f'isle-a-{t}', R), L(f'isle-b-{t}', R)
    try:   # 版本 699：樹冠上面飄著的小碎葉（跟主體沒連在一起的小塊）拿掉
        from scipy import ndimage as nd
        def clean(sp):
            r = np.asarray(sp).copy(); lab, n = nd.label(r[..., 3] > 24)
            if n > 1:
                sz = nd.sum(r[..., 3] > 24, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, v in enumerate(sz) if v >= max(sz) * .02]); r[..., 3] = np.where(keep, r[..., 3], 0)
            return Image.fromarray(r, 'RGBA')
        ia, ib = clean(ia), clean(ib)
    except ImportError: pass
    if t == 'night':   # 版本 699：晚上的沙洲原本白得像盤子 → 亮的地方（沙）壓暗成夜色
        def dim(sp):
            r = np.asarray(sp, np.float32).copy(); l = r[..., :3].mean(-1, keepdims=True) / 255
            r[..., :3] *= 1 - .22 * np.clip((l - .45) / .3, 0, 1) * np.array([1, 1, .8], np.float32); return Image.fromarray(r.astype(np.uint8), 'RGBA')
        ia, ib = dim(ia), dim(ib)
    for cx, by, h, s, f in ((W * .5 - 400, 196, 120, ia, False), (W * .5 - 120, 262, 200, ib, False), (W * .5 + 200, 214, 150, ia, True), (W * .5 + 430, 176, 96, ib, True)):
        put(im, s, cx, by + h * .12, h, f)
    put(im, gulls, W * .5 + 60, 70, 38)
    o['isles'] = im; info('isles', x0, y0, 230, .30)
    # 5 逆光的棕櫚：從樹下看出去
    im, k, x0, y0 = view(back, sunx, .66, 240)
    # 版本 699：棕櫚重畫後樹冠變大，縮小一點、往下放，樹頂才不會被上緣切掉、兩棵不會疊成一團
    for cx, h, f in ((W * .5 - 500, 440, False), (W * .5 - 260, 340, True), (W * .5 + 290, 380, False), (W * .5 + 540, 470, True)):
        put(im, hero, cx, 56 + h * .98, h, f)
    put(im, gulls, W * .5 + 40, 90, 40)
    o['palms'] = im; info('palms', x0, y0, 240, .66)
    # 6 跑車開過海濱大道
    im, k, x0, y0 = view(back, sunx - 200, .52, 400); sc = H / 400
    tile(im, L(f'{t}-mid'), sc, 0, 230); tile(im, L(f'{t}-near'), sc, 0)
    put(im, car, W * .5 + 40, H * .985, 62)
    o['drive'] = im
    return o

def detail():
    """版本 703：網站疊細節要用的位置（assets/img/real/pano/detail.json，數字都是佔整張圖的比例，兩套解析度共用）：
       scene＝各場景各時段的裁切位置與太陽位置；win＝城市每個長高階段可以亮的窗（順序固定，打一通亮下一扇）；bcn＝樓頂紅燈。
       窗與紅燈是從天際線那一層的形狀找的：樓身裡面隨機取點（離邊緣一點）、最高的幾棟樓頂。"""
    from scipy import ndimage as nd
    rng = np.random.RandomState(702); out = {'scene': INFO, 'win': {}, 'bcn': {}}
    for key, name, hor, n in (('pano', 'sky', HOR / 400, 90), ('city', 'citysky', .62, 90)):
        prev = []; wins = []; bcns = []
        for g in (3, 2, 1, 0):
            a = np.asarray(Image.open(os.path.join(R, 'pano', f'night-{name}{g}.webp')).convert('RGBA'))[..., 3]
            h, w = a.shape; body = a > 235; body[int(h * hor) - 1:] = False
            er = 1 if key == 'pano' else 3; core = nd.binary_erosion(body, iterations=er)
            pts = [p for p in prev if core[int(p[1] * h), int(p[0] * w)]]
            ys, xs = np.nonzero(core); order = rng.permutation(len(ys)); gap = (2.2 if key == 'pano' else 7) ; i = 0
            while len(pts) < n and i < len(order):
                x, y = xs[order[i]] / w, ys[order[i]] / h; i += 1
                if all(abs(x - p[0]) * w > gap or abs(y - p[1]) * h > gap for p in pts): pts.append((round(float(x), 5), round(float(y), 5)))
            if g == 3: prev = pts
            wins.insert(0, pts)
            # 樓頂紅燈：每一欄的樓頂高度 → 取區域最高、夠高的幾棟
            top = np.where(body.any(0), body.argmax(0), h); hgt = (int(h * hor) - top) * body.any(0)
            sm = nd.maximum_filter1d(hgt, int(w * (.012 if key == 'pano' else .03)))
            cand = [x for x in range(w) if hgt[x] > 0 and hgt[x] == sm[x] and hgt[x] >= np.percentile(hgt[hgt > 0], 55)]
            keep = []
            for x in sorted(cand, key=lambda x: -hgt[x]):
                if all(abs(x - k) > w * (.006 if key == 'pano' else .02) for k in keep): keep.append(x)
            bcns.insert(0, [(round(x / w, 5), round(float(top[x]) / h, 5)) for x in sorted(keep[:9])])
        out['win'][key] = wins; out['bcn'][key] = bcns
    with open(os.path.join(R, 'pano', 'detail.json'), 'w') as fh: fh.write(json.dumps(out, separators=(',', ':')) + '\n')
    print('detail.json', os.path.getsize(os.path.join(R, 'pano', 'detail.json')) // 1024, 'KB', [len(x) for x in out['win']['pano']], [len(x) for x in out['bcn']['city']])

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); n = 0
    for t in ('day', 'dusk', 'night'):
        for k, im in build(t).items():
            f = os.path.join(OUT, f'{k}-{t}.webp'); im.convert('RGB').save(f, 'WEBP', quality=82, method=6); n += os.path.getsize(f)
    print('共', n // 1024, 'KB')
    if S == 1: detail()
