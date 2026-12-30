"""一張真的照片 → 會動的影片（沒有實拍影片的區用；版本 755 起）。
天空換成真的縮時影片（雲真的在動），河面有波紋、照著天空，鏡頭像空拍機一樣慢慢晃，夜裡窗戶亮燈。
python live.py 區 day|dusk|night 0|1 輸出.mp4   （多給一個檔名＝只存一格）   設定在 AREA；照片 PH、天空影片 SK 資料夾"""
import cv2, numpy as np, os, subprocess, sys
RM = lambda a, x, y, *k, **kw: cv2.remap(a.astype(np.float32), x.astype(np.float32), y.astype(np.float32), *k, **kw)
PH, SK = os.environ.get('PH', '/tmp/cg/wm/'), os.environ.get('SK', '/tmp/cg/px/')
K, TOD, WET, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; W, H, N = 1600, 900, 240
# 照片、裁切（左、上、寬，佔照片寬的比例；高照 16:9）、地平線、河面多邊形（佔畫面）、天空門檻、白天加亮、關掉亮窗的下緣
AREA = {   # ridge＝手畫的稜線（霧裡的山、天空跟雲分不開時用）；mist＝天邊的霧多厚；sky＝用哪一段天空
    'xinzhuang': dict(ph='xz', c=(.02, .0, .96), hz=.50, win=(.28, .62), mist=.04, sky=(0, 0, 0), roads=[[(.180, .65), (.368, .98)], [(.80, .63), (.53, .98)]]),
    'luzhou': dict(ph='loo', c=(.03, .0, .2525), hz=.68, water=[(0, .715), (1, .73), (1, 1), (0, 1)], win=(.35, .69), mist=.05, sky=(1, 1, 2)),
    'bali': dict(ph='bl', c=(.0, .10, 1.0), hz=.80, water=[(0, .855), (1, .845), (1, 1), (0, 1)], win=(.40, .82), mist=.08, wl=34, sky=(1, 1, 2), ridge=[(0, .45), (.05, .425), (.085, .402), (.10, .398), (.14, .356), (.17, .34), (.20, .362), (.23, .38), (.27, .37), (.295, .392), (.315, .394), (.34, .372), (.395, .36), (.435, .392), (.47, .38), (.52, .36), (.55, .325), (.58, .298), (.60, .315), (.63, .352), (.665, .357), (.70, .383), (.75, .435), (.80, .468), (.90, .50), (.96, .515), (1, .54)]),
    'wugu': dict(ph='wg', c=(.0, .0, 1.0), hz=.215, win=(.20, .80), mist=.05, sky=(0, 1, 1), ridge=[(0, .137), (.06, .145), (.10, .155), (.155, .157), (.19, .174), (.213, .165), (.25, .175), (.29, .19), (.35, .213), (.40, .21), (.43, .215), (.55, .213), (.66, .21), (.68, .19), (.70, .20), (.75, .213), (1, .213)]),
    'tamsui': dict(ph='ts', c=(.06, .214, .75), hz=.64, water=[(0, .676), (1, .676), (1, 1), (0, 1)], win=(.32, .632), mist=.07, sky=(1, 2, 0), keep=1, ridge=[(0, .47), (.05, .482), (.11, .447), (.18, .428), (.30, .411), (.337, .411), (.339, .406), (.35, .401), (.415, .397), (.423, .405), (.425, .411), (.52, .413), (.62, .43), (.678, .425), (.680, .345), (.707, .335), (.72, .312), (.757, .312), (.764, .345), (.768, .39), (.85, .362), (.915, .348), (.945, .336), (.948, .29), (1, .27)]),
    'linkou': dict(ph='lk', c=(.0, .14, 1.0), hz=.62, win=(.40, .66), gain=1.35, mist=.03, sky=(0, 1, 2)),
    'shulin': dict(ph='sl', c=(.0, .0, 1.0), hz=.13, win=(.12, .95), mist=.05, sky=(1, 0, 0), roads=[[(.51, .985), (.60, .85), (.70, .755), (.79, .715), (.88, .69), (.903, .65), (.916, .565), (.906, .477), (.888, .42)]], ridge=[(0, .125), (.10, .115), (.20, .10), (.33, .093), (.40, .09), (.43, .102), (.46, .087), (.55, .086), (.59, .098), (.64, .092), (.70, .095), (.75, .105), (.85, .12), (1, .125)]),
    'taishan': dict(ph='tn', c=(.0, .06, .86), hz=.46, win=(.30, .60), mist=.09, own=1, sky=(0, 2, 1), ridge=[(0.000,0.407), (0.099,0.395), (0.105,0.314), (0.151,0.314), (0.159,0.310), (0.207,0.310), (0.209,0.372), (0.252,0.372), (0.253,0.340), (0.291,0.340), (0.293,0.372), (0.331,0.349), (0.334,0.316), (0.387,0.314), (0.395,0.305), (0.424,0.305), (0.430,0.316), (0.471,0.316), (0.486,0.305), (0.502,0.308), (0.549,0.323), (0.552,0.349), (0.570,0.349), (0.572,0.314), (0.593,0.299), (0.645,0.299), (0.667,0.312), (0.671,0.337), (0.685,0.337), (0.686,0.312), (0.709,0.294), (0.745,0.294), (0.767,0.310), (0.771,0.349), (0.907,0.349), (1.000,0.355)]),
}
if K == 'taishan' and TOD == 'night': AREA[K] = dict(ph='tnn', c=(.0, .10, 1.0), hz=.30, real=1, flow=[(0, 1.0), (.93, .37)], win=(0, 0), mist=.01, sky=(0, 0, 0))   # 真的夜景：中山高泰山段的車流
SKY = {   # 影片、開始秒、快慢、用影片的上面多少、橫的用多少、左右翻
    'day': [('12945953', 0, .88, .98, 1, 0), ('12945953', 0, .88, .98, .8, 1), ('5487609', 0, .5, .80, 1, 0), ('5200486', .5, 1, .62, 1, 1)],
    'dusk': [('6049394', 0, .7, .78, 1, 0), ('5963242', 25, 1, .74, 1, 1), ('8669846', 0, 1, .38, .62, 0)],
    'night': [('28405639', 19, .4, .29, .45, 0), ('6049394', 11, .5, .77, 1, 1), ('28405639', 19, .4, .29, .55, 1)], 'rain': [('5487609', 1, 1, .95, 1, 0)],
}
A = AREA[K]; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); bl = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
im = cv2.imread(PH + A['ph'] + '.jpg').astype(np.float32); h0, w0 = im.shape[:2]; x, y, w = A['c']; x0, y0, cw = int(x * w0), int(y * w0), int(w * w0); ch = int(cw * 9 / 16)
MX = 1.06; W2, H2 = int(W * MX), int(H * MX)   # 多留 6% 給鏡頭晃
im = im[y0:y0 + ch, x0:x0 + cw]; im = cv2.resize(im, (W2, H2), interpolation=cv2.INTER_AREA if cw > W2 else cv2.INTER_CUBIC); yy, xx = np.mgrid[0:H2, 0:W2].astype(np.float32); v = yy / H2; G_ = lambda s: s @ np.array([.114, .587, .299], np.float32)
# ── 天空遮罩：從上緣連過來、跟那一列的天空顏色差不多、比較平的地方；再照原圖的邊修細 ──
hz = A['hz']; g = G_(im); RG = np.interp(np.arange(W2) / W2, *zip(*A['ridge'])).astype(np.float32) * H2 if 'ridge' in A else None; grad = np.abs(bl(g, .8) - bl(g, 4)); sk = (v < hz * .25)
for it in range(6):
    m = np.repeat((sk.sum(1) > 40)[:, None], 1, 1); rows = np.where(m[:, 0])[0]; ref = np.zeros((H2, 3), np.float32)
    for r in rows: ref[r] = np.median(im[r][sk[r]], 0)
    for c in range(3): ref[:, c] = np.interp(np.arange(H2), rows, ref[rows, c])
    ref = cv2.GaussianBlur(ref, (1, 0), 0, sigmaY=9) if False else ref; loc = bl(im * sk[..., None], 25) / np.maximum(bl(sk.astype(np.float32), 25), .02)[..., None]; have = (bl(sk.astype(np.float32), 25) > .05)[..., None]
    d = np.abs(im - np.where(have, loc, ref[:, None])).max(2); ok = ((d < A.get('th', 34)) & (grad < 13) & (v < hz + .03)).astype(np.uint8); ok = cv2.morphologyEx(ok, cv2.MORPH_CLOSE, np.ones((3, 3))); n, lab = cv2.connectedComponents(ok); keep = np.unique(lab[: max(3, int(H2 * .02))]); sk = np.isin(lab, keep[keep > 0])
sk = sk | ((cv2.dilate(sk.astype(np.uint8), np.ones((9, 9))) > 0) & (d < A.get('th', 34) * .55))   # 樓邊那一圈補回來
if RG is not None: sk = yy < RG
hole = (~sk).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(hole); big = np.isin(lab, [k for k in range(1, n) if st[k, 4] > 2600 or st[k, 1] + st[k, 3] > hz * H2]); sk = ~big   # 飛鳥、小雲這種小洞補起來
def guided(I, p, r, e):
    b = lambda q: cv2.blur(q, (r, r)); mi, mp = b(I), b(p); a = (b(I * p) - mi * mp) / (b(I * I) - mi * mi + e); return b(a) * I + b(mp - a * mi)
AL = np.clip(guided(g / 255, sk.astype(np.float32), 9, 1e-4) * 1.25 - .12, 0, 1); AL = AL if RG is None else np.clip((RG - yy) / 3 + .5, 0, 1); AL = np.where(cv2.erode(sk.astype(np.uint8), np.ones((9, 9))) > 0, 1, np.where(cv2.dilate(sk.astype(np.uint8), np.ones((9, 9))) > 0, AL, 0)).astype(np.float32)
# 地面靠天空那一圈把天空的亮邊洗掉：從裡面的顏色推出來
inn = (cv2.dilate((AL > .04).astype(np.uint8), np.ones((3, 3))) == 0).astype(np.float32); ex = bl(im * inn[..., None], 2.2) / np.maximum(bl(inn, 2.2), .01)[..., None]; hv = np.clip(bl(inn, 2.2) * 12, 0, 1)[..., None]; GR = np.where(inn[..., None] > 0, im, np.minimum(im, ex * hv + im * (1 - hv)))
# ── 真的天空：讀一段縮時，頭尾疊接成 10 秒 ──
nm, at, sp, top, wd, flip = SKY['rain'][0] if WET else SKY[TOD][A['sky'][['day', 'dusk', 'night'].index(TOD)]]; SH = int((hz + .06) * H2)
def sky():
    q = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at), '-t', str(11 * sp + .5), '-i', f'{SK}{nm}.mp4', '-vf', f'setpts=(PTS-STARTPTS)/{sp},fps=24,crop=iw*{wd}:ih*{top}:iw*(1-{wd})/2:0,scale={W2}:-2', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f'{SK}{nm}.mp4'], capture_output=True, text=True).stdout.strip().split(',')
    hh = int(int(r[1]) * top * W2 / int(r[0]) / wd / 2 + .5) * 2
    for c in range(hh - 8, hh + 9, 2):
        if len(q) % (c * W2 * 3) == 0: hh = c; break
    f = np.frombuffer(q, np.uint8).reshape(-1, hh, W2, 3); f = np.concatenate([f, np.repeat(f[-1:], max(0, 264 - len(f)), 0)])
    if hh > SH: f = f[:, hh - SH:]
    return f[:, :, ::-1] if flip else f
F = sky(); fh = F.shape[1]
def skyat(i):
    a = F[24 + i].astype(np.float32)
    if i >= N - 24: t = (i - N + 24) / 24; a = a * (1 - t) + F[i - N + 24].astype(np.float32) * t
    if fh < SH: a = cv2.resize(a, (W2, SH), interpolation=cv2.INTER_CUBIC)
    o = np.empty((H2, W2, 3), np.float32); o[:SH] = a[:SH]; o[SH:] = a[SH - 1]
    if WET: l = G_(o)[..., None]; b = {'day': 158, 'dusk': 104, 'night': 48}[TOD]; o = (b + (l - l.mean()) * {'day': .34, 'dusk': .28, 'night': .12}[TOD]) * np.array({'day': [1.03, 1, .97], 'dusk': [1.08, .98, .96], 'night': [1.35, 1, .92]}[TOD], np.float32)
    elif TOD == 'night': l = G_(o)[..., None]; o = (l + (o - l) * .8) * np.array([.78, .62, .60], np.float32) + np.array([14, 6, 6], np.float32)
    if TOD == 'night' and not WET: e = np.exp(-np.clip(hz - v, 0, None) / .17)[..., None]; o = o * 1.12 + e * np.array([34, 44, 62], np.float32)   # 城市的光把天邊映亮
    return o
# ── 調光 ──
HOR = np.percentile(skyat(0)[max(0, SH - 60):SH].reshape(-1, 3), 78, axis=0); HOR = np.minimum(HOR, 215) * (1 if TOD == 'day' else .94); near = np.clip((v - hz) / (1 - hz), 0, 1)
def grade(q):
    q = q * (A.get('gain', 1) if TOD == 'day' or not WET else 1); x = np.clip(q / 255, 0, 1); l = G_(x)[..., None]
    if TOD == 'day' and not WET: return np.clip(((x - .5) * 1.06 + .5) * np.array([.98, 1.0, 1.03], np.float32), 0, 1) * 255
    if TOD == 'day': x = l + (x - l) * .62; x = x ** 1.08 * .84 * np.array([1.03, 1, .97], np.float32); k = .42
    elif TOD == 'dusk' and not WET: x = l + (x - l) * .78; x = x ** 1.2 * np.array([.64, .68, .88], np.float32); k = .26
    elif TOD == 'dusk': x = l + (x - l) * .5; x = x ** 1.15 * .52 * np.array([1.1, 1, .95], np.float32); k = .36
    else: x = l + (x - l) * .45; x = x ** 1.05 / (1 + 1.3 * x) * .56 * np.array([1.40, 1.04, .94], np.float32); k = .17
    f = (k * np.exp(-near * 5))[..., None]; return (x * (1 - f) + HOR / 255 * f) * 255
GD = grade(GR) if not A.get('real') else (im + np.clip(1 - bl(g, 2) / 70, 0, 1)[..., None] * np.array([34, 17, 12], np.float32)) * (1 if not WET else .92)
if A.get('real'): AL[:] = 0
if A.get('own'): HOR = np.median(grade(im)[(yy > RG - .05 * H2) & (yy < RG)], 0)   # 本來就霧茫茫的：天邊用照片自己的霧
TOPY = (AL > .5).sum(0).astype(np.float32); TOPY = cv2.blur(TOPY[None], (W2 // 6 * 2 + 1, 1))[0] if RG is None else cv2.blur(TOPY[None], (261, 1), borderType=cv2.BORDER_REPLICATE)[0]; MIST = (np.exp(-np.clip(TOPY - yy, 0, None) / (A['mist'] * H2)) * (1 if A.get('own') else .75 if TOD == 'day' else .45))[..., None]   # 天邊的霧，山跟天才接得起來
# ── 亮著的窗：真的窗戶位置（建築上小塊的暗處）挑一些點亮 ──
WIN = np.zeros((H2, W2, 3), np.float32)
if TOD != 'day':
    y1, y2 = A['win']; d = bl(g, 6) - bl(g, .7); hs = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); green = (hs[..., 0] > 30) & (hs[..., 0] < 92) & (hs[..., 1] > 40); green = bl(green.astype(np.float32), 5) > .34
    k = ((d > 7) & (bl(g, 6) > A.get('wl', 78)) & (AL < .02) & (v > y1) & (v < y2) & ~green & ((v < min(b for _, b in A['water']) - .012) if 'water' in A else True)).astype(np.uint8); n, lab, st, ct = cv2.connectedComponentsWithStats(k, connectivity=4); R = np.random.RandomState(8); far = np.clip((ct[:, 1] / H2 - hz) / (1 - hz), 0, 1)
    ok = (st[:, 4] >= 2) & (st[:, 4] < 70) & (st[:, 2] < 14) & (st[:, 3] < 14); lit = ok & (R.rand(n) < (.24 if TOD == 'dusk' else .56)); lit[0] = False
    col = np.array([[100, 178, 255], [132, 200, 255], [185, 228, 255], [240, 240, 235], [85, 160, 255]], np.float32)[R.choice(5, n, p=[.34, .26, .2, .1, .1])] * (R.uniform(.35, 1.0, n) ** 1.4)[:, None] * (1 if TOD == 'night' else .9); col[~lit] = 0; WIN = col[lab]
    GLOW = (bl(WIN, 9) * 1.7 + bl(WIN, 38) * 2.4) * np.array([.62, .86, 1.12], np.float32) * (GR / 255 * .9 + .06) if TOD == 'night' else bl(WIN, 20) * (GR / 255) * .8; GLOW = GLOW * (1 - AL[..., None])
    ph = R.rand(n) * 2 * np.pi; tw = (R.rand(n) < .10) & lit; TWI = np.where(tw, 1, 0)[lab].astype(np.float32); PHA = ph[lab].astype(np.float32); WIN = bl(WIN, .55) * 1.15; WIN = WIN + bl(WIN, 3) * .55 + bl(WIN, 14) * (1.0 if TOD == 'night' else .4) + GLOW
# ── 河面 ──
WM = np.zeros((H2, W2), np.float32)
if 'water' in A:
    p = np.zeros((H2, W2), np.uint8); cv2.fillPoly(p, [np.array([(a * W2, b * H2) for a, b in A['water']], np.int32)], 255); wy = min(b for _, b in A['water']) * H2
    hs = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); gr = ((hs[..., 0] > 24) & (hs[..., 0] < 88) & (hs[..., 1] > 62)) | (bl(g, 1.5) < 62); gr = cv2.morphologyEx(gr.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))); gr = cv2.dilate(cv2.morphologyEx(gr, cv2.MORPH_CLOSE, np.ones((25, 25))), np.ones((5, 5))); WM = bl((p > 0) * (1. - gr), 1.3).astype(np.float32); pw = np.clip((yy - wy) / (H2 - wy), .03, 1)
    Gn = lambda s, e: (lambda q: q / q.std())(bl(np.tile(np.random.RandomState(e).randn(256, 256).astype(np.float32), (3, 3)), s)[256:512, 256:512]); n1, n2 = Gn(2.2, 1), Gn(4.5, 2)
    def rip(t):
        a, b = xx / pw * .15, 110 / pw; c = lambda n, kx, ky, e: RM(n, np.mod(a * kx + e, 256).astype(np.float32), np.mod(b * ky, 256).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); return c(n1, .9, 2.6, 256 * t) * .55 + c(n2, .8, 3.2, -256 * t) * .5 + c(n1, 2.1, 5.0, -256 * t + 90) * .3
# ── 路上的車燈與路燈（roads＝一條一條的路）：路面照亮，燈順著路走 ──
def lights(t):
    L = np.zeros((H2, W2, 3), np.float32)
    for j, P in enumerate(A['roads']):
        P = np.array(P, np.float32) * [W2, H2]; sg = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = int(sg[-1] / 46); R = np.random.RandomState(j + 3); of = R.uniform(-.3, .3, n)
        for e in (-1, 1):
            for q in range(n):
                u = ((q + of[q]) / n + e * t * 2 / n * max(1, n // 9)) % 1 * sg[-1]; a, b = np.interp(u, sg, P[:, 0]), np.interp(u, sg, P[:, 1]); sc = .35 + 2.4 * max(0, b / H2 - hz) ; dx, dy = np.interp(u + 6, sg, P[:, 0]) - np.interp(u - 6, sg, P[:, 0]), np.interp(u + 6, sg, P[:, 1]) - np.interp(u - 6, sg, P[:, 1]); d = max(1, np.hypot(dx, dy)); o = e * (4.5 * sc + 1)
                f = min(1, u / 60, (sg[-1] - u) / 60); cv2.circle(L, (int((a - dy / d * o) * 16), int((b + dx / d * o) * 16)), int(max(.8, 1.7 * sc) * 16), tuple(float(c) * f for c in ((190, 225, 255) if e > 0 else (40, 50, 235))), -1, cv2.LINE_AA, 4)
    return L * 1.1 + bl(L, 3) * 1.2 + bl(L, 11) * 1.6
LAMP = 0
if 'roads' in A and TOD != 'day':
    p = np.zeros((H2, W2), np.float32)
    for P in A['roads']: cv2.polylines(p, [np.array([(a * W2, b * H2) for a, b in P], np.int32)], False, 1., 26, cv2.LINE_AA)
    LAMP = bl(p, 16)[..., None] * np.array([.55, .95, 1.35], np.float32) * (GR * (.62 if TOD == 'night' else .22))
RAIN = None
if WET: RAIN = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', SK + 'rain.mkv', '-f', 'rawvideo', '-pix_fmt', 'gray', '-vf', f'scale={W}:{H}', '-'], stdout=subprocess.PIPE)
dep = (.25 + .95 * near ** 1.1).astype(np.float32); ox, oy = (W2 - W) / 2, (H2 - H) / 2; Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
def frame(i):
    t = i / N; S = skyat(i); S = S * (1 - MIST) + HOR * MIST; q = GD
    if A.get('keep') and TOD == 'day' and not WET:   # 照片自己的天空：雲慢慢飄
        S = 0
        for e in (0, .5): p = (t + e) % 1; S = S + RM(im, xx - 46 * (p - .5), yy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT) * (1 - abs(2 * p - 1))
    if A.get('real'):   # 真的夜景：車流的光順著路走
        f = np.array(A['flow'], np.float32) * [W2, H2]; e = (f[1] - f[0]) / np.hypot(*(f[1] - f[0])); u = ((xx - f[0][0]) * e[0] + (yy - f[0][1]) * e[1]) / np.hypot(*(f[1] - f[0])); side = (xx - f[0][0]) * -e[1] + (yy - f[0][1]) * e[0]; k = (1 / (1.12 - np.clip(u, 0, 1))); m = sm(120, 215, bl(g, 1.2)) * sm(.95, .55, u); w_ = np.sin(2 * np.pi * (k * 3 - np.where(side < 0, -1, 1) * t * 6)) * .6 + np.sin(2 * np.pi * (k * 7 - np.where(side < 0, -1, 1) * t * 10 + .3)) * .4; q = q * (1 + (bl(m, 1) * .10 * w_)[..., None])
    if 'roads' in A and TOD != 'day': q = q + LAMP + lights(t) * (1 if TOD == 'night' else .7)
    if TOD != 'day': q = q + WIN * (1 - TWI * (.35 + .35 * np.sin(2 * np.pi * t * 3 + PHA)))[..., None]
    if 'water' in A:
        r = rip(t); my = np.clip(2 * wy - yy + r * 15 * pw, 0, H2 - 1); a = AL[..., None]; comp = q * (1 - a) + S * a; rf = RM(bl(comp, 2.2), xx + r * 10 * pw, my.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        sh = RM(q, xx + r * 3.4 * pw, yy + r * 1.6 * pw, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); k = {'day': .30, 'dusk': .62, 'night': .70}[TOD]; wt = (sh * (1 - k) + rf * k * (.92 if TOD != 'night' else .85)) * (1 + .10 * r)[..., None]; q = q * (1 - WM[..., None]) + wt * WM[..., None]
    q = q * (1 - AL[..., None]) + S * AL[..., None]; s, c = np.sin(2 * np.pi * t), (1 - np.cos(2 * np.pi * t)) / 2   # 鏡頭：左右飄一點、往前推一點，近的動得多
    z = 1 - .022 * c; ux, uy = (X - W / 2) * z + W / 2 + ox, (Y - H * hz) * z + H * hz + oy; dp = RM(dep, ux, uy, cv2.INTER_LINEAR); o = RM(q, ux + 13 * s * dp, uy - 5 * c * dp, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if WET:
        b = RAIN.stdout.read(W * H); m = np.frombuffer(b, np.uint8).reshape(H, W, 1).astype(np.float32) * {'day': .55, 'dusk': .42, 'night': .34}[TOD] if len(b) == W * H else 0; hc = np.array({'day': [176, 170, 162], 'dusk': [118, 108, 102], 'night': [48, 38, 34]}[TOD], np.float32); o = bl(o, .6); o = o * .87 + hc * .13; o = 255 - (255 - o) * (255 - m) / 255
    return np.clip(o + (o - bl(o, 1.2)) * .22, 0, 255).astype(np.uint8)
if len(sys.argv) > 5: cv2.imwrite(sys.argv[5], frame(60)); cv2.imwrite(sys.argv[5] + '.m.png', (AL * 255).astype(np.uint8)) if os.environ.get('MASK') else None; sys.exit()
e = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '28', '-maxrate', '1150k', '-bufsize', '2300k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
for i in range(N): e.stdin.write(frame(i).tobytes())
e.stdin.close(); e.wait(); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', OUT, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', OUT[:-4] + '.webp'])
