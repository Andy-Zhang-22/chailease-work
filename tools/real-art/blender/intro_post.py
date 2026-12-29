"""空拍開場的後製：算一層真的有厚度的雲（鏡頭從雲上面穿下來）、疊上去、調色。python intro_post.py <算圖資料夾> <輸出資料夾> [day|dusk|night]，再用 ffmpeg 接成短片"""
import sys, os, glob, json, math
import numpy as np, numba as nb
from PIL import Image, ImageFilter
from post import tone, lift
SRC, DST = sys.argv[1:3]; TOD = sys.argv[3] if len(sys.argv) > 3 else 'day'; os.makedirs(DST, exist_ok=True)
SUN, AMB, HAZE = {'day': ((1.0, .97, .91), (.50, .60, .76), (.86, .90, .95)), 'dusk': ((1.0, .62, .36), (.42, .34, .48), (.93, .70, .58)), 'night': ((.42, .42, .56), (.10, .12, .24), (.34, .36, .56))}[TOD]
WET = os.environ.get('WX') == 'rain'
if WET: SUN, AMB, HAZE = {'day': ((.66, .68, .72), (.47, .50, .56), (.76, .79, .83)), 'dusk': ((.86, .56, .44), (.37, .34, .43), (.72, .58, .56)), 'night': ((.27, .29, .42), (.09, .11, .20), (.26, .28, .44))}[TOD]   # 下雨：灰的雨層雲，蓋得比較滿
COV = .43 if WET else .50
Z0, Z1, CELL = 175., 330., 190.; M = 64; G = np.random.default_rng(12).random((M, M, M)).astype('f4')


@nb.njit(fastmath=True, cache=True)
def ns(G, x, y, z):
    i, j, k = math.floor(x), math.floor(y), math.floor(z); f, g, h = x - i, y - j, z - k; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h); a, b, c, d, e, q = i & 63, (i + 1) & 63, j & 63, (j + 1) & 63, k & 63, (k + 1) & 63
    return ((G[a, c, e] * (1 - f) + G[b, c, e] * f) * (1 - g) + (G[a, d, e] * (1 - f) + G[b, d, e] * f) * g) * (1 - h) + ((G[a, c, q] * (1 - f) + G[b, c, q] * f) * (1 - g) + (G[a, d, q] * (1 - f) + G[b, d, q] * f) * g) * h


@nb.njit(fastmath=True, cache=not WET)
def dens(G, x, y, z, Z0, Z1, C, n):   # 積雲：底平、頂圓，邊緣用細的紋路咬掉
    if z < Z0 or z > Z1: return 0.
    v = (z - Z0) / (Z1 - Z0); b = ns(G, x / C, y / C, z / C * .8) * .68 + ns(G, x / C * 2.1 + 9, y / C * 2.1, z / C * 1.9) * .32; s = min(1., v * 7) * (1 - v ** 2.2); d = b * (.55 + .45 * s) - COV + .10 * s
    if d < -.12: return 0.
    a = .22; q = 5.3
    for i in range(n): d += (ns(G, x / C * q + 3 * i, y / C * q, z / C * q) - .5) * a; a *= .52; q *= 2.13
    return max(0., d * s)


@nb.njit(parallel=True, fastmath=True, cache=not WET)
def march(G, W, H, o, R, tn, sd, Z0, Z1, C, sun, amb, haze):
    out = np.zeros((H, W, 4), np.float32); FAR = 3200.
    for j in nb.prange(H):
        for i in range(W):
            a = (2 * (i + .5) / W - 1) * tn; b = (1 - 2 * (j + .5) / H) * tn * H / W; d = R[:, 0] * a + R[:, 1] * b - R[:, 2]; d = d / math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
            if abs(d[2]) < 1e-4: d[2] = 1e-4
            t0, t1 = (Z0 - o[2]) / d[2], (Z1 - o[2]) / d[2]
            if t0 > t1: t0, t1 = t1, t0
            t0 = max(t0, 0.); t1 = min(t1, FAR)
            if t1 <= t0: continue
            c = d[0] * sd[0] + d[1] * sd[1] + d[2] * sd[2]; ph = .55 + .55 * max(0., c) ** 6 + .25; T = 1.; L0 = L1 = L2 = 0.; jt = G[i & 63, j & 63, (i * 7 + j * 13) & 63]; t = t0 + jt * (5. + t0 * .02)
            while t < t1 and T > .012:
                st = 5. + t * .012; x, y, z = o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t; q = dens(G, x, y, z, Z0, Z1, C, 4 if t < 500 else 2)
                if q > .002:
                    q *= min(1., (FAR - t) / 1600); s = 0.
                    for k in range(5): u = 7. * 1.7 ** k; s += dens(G, x + sd[0] * u, y + sd[1] * u, z + sd[2] * u, Z0, Z1, C, 1) * u * .9
                    e = q * .34 * st; l = .10 + (math.exp(-s * .20) * .72 + math.exp(-s * .03) * .36) * ph * (1 - .35 * math.exp(-q * 22)); v = .82 + .18 * (z - Z0) / (Z1 - Z0); w = T * (1 - math.exp(-e)); hz = 1 - math.exp(-t / 1500); L0 += w * ((sun[0] * l * 1.05 + amb[0] * v * .98) * (1 - hz) + haze[0] * hz); L1 += w * ((sun[1] * l * 1.05 + amb[1] * v * .98) * (1 - hz) + haze[1] * hz); L2 += w * ((sun[2] * l * 1.05 + amb[2] * v * .98) * (1 - hz) + haze[2] * hz); T *= math.exp(-e)
                t += st if q > .002 else st * 1.6
            if o[2] < Z0 + 50:   # 快穿出雲底：雲從下面往上散開，不然遠山、遠方的樓會被雲底切成一直線
                g = min(1., (Z0 + 50 - o[2]) / 42); g = g * g * (3 - 2 * g); v = min(1., max(0., (d[2] + .10) / .42)); g = 1 - g * (1 - v * v * (3 - 2 * v)); L0 *= g; L1 *= g; L2 *= g; T = 1 - (1 - T) * g
            out[j, i, 0] = L0; out[j, i, 1] = L1; out[j, i, 2] = L2; out[j, i, 3] = 1 - T
    return out


EDGE = 178.   # 有海浪的那一片到這裡為止（世界座標的遠近），再過去是平的


def sea(im, o, R, tn, keep):   # 從高處看會露的兩個餡：海浪那片的遠邊像一條線、右邊反光被去雜訊抹成一塊灰
    k = min(1., max(0., (o[2] - 5) / 15))
    if k <= 0 or not keep: return im
    W, H = im.size; a = (2 * (np.arange(W) + .5) / W - 1)[None, :] * tn; b = (1 - 2 * (np.arange(H) + .5) / H)[:, None] * tn * H / W; dx, dy, dz = [R[i, 0] * a + R[i, 1] * b - R[i, 2] for i in range(3)]
    with np.errstate(divide='ignore', invalid='ignore'): t = np.where(dz < -1e-3, -o[2] / dz, np.inf); x, y = o[0] + dx * t, o[1] + dy * t
    a = np.asarray(im, 'f4'); ok = np.isfinite(t); x = np.where(ok, x, 0); y = np.where(ok, y, 1e6)
    w = np.clip((y - EDGE + 85) / 85, 0, 1) * (y < EDGE + 40); w = w * w * (3 - 2 * w); w = np.asarray(Image.fromarray((w * 255).astype('u1')).filter(ImageFilter.GaussianBlur(5)), 'f4') / 255; soft = np.asarray(im.filter(ImageFilter.GaussianBlur(9)), 'f4'); a = a + (soft - a) * (w * k * .92)[..., None]
    out = ok & (y < EDGE - 20)
    for cx, cy, r in keep: out &= np.hypot(x - cx, y - cy) > r * 1.12
    if out.sum() < 500: return Image.fromarray(np.clip(a, 0, 255).astype('u1'))
    ref = np.zeros((H, 3), 'f4'); last = None
    for j in np.where(out.any(1))[0]: last = np.percentile(a[j][out[j]], 35, axis=0); ref[j] = last
    m = np.clip((a[..., 0] - ref[:, None, 0] - 14) / 30, 0, 1) * out; m = np.asarray(Image.fromarray((m * 255).astype('u1')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(4)), 'f4') / 255 * out
    fine = a - np.asarray(Image.fromarray(np.clip(a, 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(4)), 'f4'); flat = ref[:, None] + (a - ref[:, None]) * .10 + np.clip(fine, -8, 200) * 1.1
    return Image.fromarray(np.clip(a + (flat - a) * (m * k)[..., None], 0, 255).astype('u1'))


from rain import drops
ISLES = json.loads(os.environ.get('KEEP', '[]'))   # 沙洲的位置與半徑（世界座標），反光修正避開
CS = float(os.environ.get('CS', '1')); J = json.load(open(SRC + '/cam.json')); V = lambda v: np.array(v, 'f8')
for p in sorted(glob.glob(SRC + '/*.png')):
    f = int(os.path.basename(p)[:4]); q = os.path.join(DST, os.path.basename(p)); im = tone(Image.open(p).convert('RGB'), lift=(.74 if TOD == 'day' else .86) if WET else lift(os.environ.get('SC', 'isles') + '-' + TOD)); (o, R, tn) = J['cam'][f]; W, H = im.size; im = sea(im, V(o), V(R), tn, ISLES)
    o = [v / CS for v in o]   # 雲跟著鏡頭的高度等比縮小
    if o[2] > Z0 - 60:
        k = 3 if W > 400 else 1; w, h = W // k, H // k; c = march(G, w, h, V(o), V(R), tn, V(J['sun']), Z0, Z1, CELL, V(SUN), V(AMB), V(HAZE)); fade = min(1., max(0., (o[2] - (Z0 - 60)) / 75)); up = lambda a: np.asarray(Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype('u1')).resize((W, H), Image.BICUBIC), 'f4') / 255
        # 最亮的地方收住，雲才有層次
        a = np.clip(up(c[..., 3]), 0, 1)[..., None] * fade; rgb = c[..., :3] / np.maximum(c[..., 3:], 1e-3); rgb = up(1.06 * (1 - np.exp(-1.75 * rgb ** 1.35))); x = np.asarray(im, 'f4') / 255; im = Image.fromarray((np.clip(x * (1 - a) + rgb * a, 0, 1) * 255 + .5).astype('u1'))
    if WET: im = Image.blend(im, Image.new('RGB', im.size, tuple(int(c * 200) for c in HAZE)), .13 * min(1., o[2] / 60))   # 雨天的空氣：從高處看下去蒙一層
    if WET: im = drops(im, f, min(1., max(0., (Z0 + 10 - o[2]) / 110)), TOD)   # 雲上面沒有雨，穿出雲底才開始
    im.save(q, compress_level=1)
