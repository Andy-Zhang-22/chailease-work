#!/usr/bin/env python3
"""兩段真的實拍合成一段：臺北 101 的底 + 真的煙火（在樓後面）或真的彩帶（在前面）。
compose.py fire|paper 底.mp4 底開始秒 底速度 素材.mp4 素材開始秒 輸出.mp4 寬 高 秒數 [鍵=值 …]
cx、cy 底的裁切中心｜z 底放大｜land＝有雲的夜空怎麼認地面｜cloud＝夜裡的雲留幾成亮｜drone＝無人機排字｜loop=1 頭尾疊接｜rain=濃度｜grade=ffmpeg 調色（最後套）｜fire：spots=中心x,中心y,寬,晚幾秒,左右翻;…（都是畫面比例）"""
import sys, subprocess, cv2, numpy as np
mode, src, t0, sp, fx, f0, out, W, H, sec = sys.argv[1:11]; t0, sp, f0, sec = map(float, (t0, sp, f0, sec)); W, H = int(W), int(H)
o = dict(a.split('=', 1) for a in sys.argv[11:]); cx = float(o.get('cx', .5)); Z = float(o.get('z', 1)); loop = o.get('loop') == '1'; rain = float(o.get('rain', 0)); LP = 24 if loop else 0; N = int(round(sec * 24)) + LP
class V:   # 一個時間點的畫面，中間用前後兩格調和，放慢也不會一頓一頓
    def __init__(s, p): s.c = cv2.VideoCapture(p); s.f = s.c.get(5); s.i = -1; s.a = s.b = None
    def at(s, t):
        q = t * s.f; k = int(q)
        if s.i < 0 or k > s.i + 90: s.c.set(1, k); s.i = k - 1; s.b = None
        while s.i < k + 1:
            ok, x = s.c.read()
            if not ok: break
            s.a, s.b, s.i = s.b, x, s.i + 1
            if s.a is None: s.a = x
        return cv2.addWeighted(s.a, 1 - (q - k), s.b, q - k, 0) if q - k > .02 else s.a
P = V(src)
def plate(t):
    x = P.at(t); h, w = x.shape[:2]; s = min(w / W, h / H) / Z; cw, ch = int(W * s), int(H * s); x0 = int((w - cw) * cx); y0 = int((h - ch) * float(o.get('cy', .5)))
    return cv2.resize(x[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_AREA if s >= 1 else cv2.INTER_CUBIC).astype(np.float32) / 255
if mode == 'fire':   # 天空的範圍：從每一欄最上面往下，碰到樓就停；煙火只出現在天空裡（樓後面）
    m = np.median([plate(t0 + k * sec * sp / 5) for k in range(5)], 0); g = cv2.GaussianBlur(m, (0, 0), 2 * W / 1280); 
    blue = (g[..., 0] > g[..., 2] * 1.35) & (g.max(2) < .62); e = np.abs(cv2.Laplacian(m.mean(2), cv2.CV_32F, ksize=3)); blue &= cv2.blur(e, (7, 7)) < .06
    sky = np.cumprod(blue, 0).astype(np.float32); lim = np.cumsum(np.ones_like(sky), 0) < H * float(o.get('sky', .86)); sky *= lim
    if o.get('land'):   # 有雲的夜空：地面＝很暗的山、樓，或細節很多的燈火；land=暗的門檻,細節門檻,最低到畫面多高
        dk, ed, low = map(float, o['land'].split(',')); lum = g.mean(2); land = (lum < dk) | (cv2.blur(e, (5, 5)) > ed); land[int(H * low):] = True
        land = cv2.morphologyEx(land.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))); n, lab, st, _ = cv2.connectedComponentsWithStats(land); keep = np.isin(lab, [k for k in range(1, n) if st[k, 1] + st[k, 3] >= int(H * low) - 2]); sky = 1 - cv2.dilate(keep.astype(np.float32), np.ones((5, 5)))   # 只留接到地面的那一塊，雲裡的暗處不算
    sky = cv2.morphologyEx(sky, cv2.MORPH_OPEN, np.ones((5, 5))); sky = cv2.GaussianBlur(cv2.erode(sky, np.ones((3, 3))), (0, 0), 1.2)[..., None]
    SKW = cv2.GaussianBlur(sky if sky.ndim == 2 else sky[..., 0], (0, 0), 9)[..., None]
    spots = [tuple(map(float, s.split(','))) for s in o['spots'].split(';')]; Fs = [V(fx) for _ in spots]
else: C = V(fx)
rn = V('/tmp/cg/px/rain.mkv') if rain else None
DR = None
if 'drone' in o:   # 無人機排字：drone=字,中心x,中心y,字高（畫面比例）。一顆一顆的燈，各自微微晃、閃
    txt, dx, dy, dh = o['drone'].split(','); dx, dy, dh = float(dx), float(dy), float(dh); n = float(o.get('dots', 12)); rs = np.random.RandomState(4)
    arc = lambda cx, cy, rx, ry, a0, a1: [(cx + rx * np.cos(np.radians(a)), cy + ry * np.sin(np.radians(a))) for a in np.linspace(a0, a1, 40)]   # 字高 1、字寬 .6，y 往下
    GL = {'2': arc(.3, .29, .28, .29, 180, 395) + [(.02, 1), (.6, 1)], '0': arc(.3, .5, .28, .5, -90, 270), '7': [(.02, 0), (.6, 0), (.24, 1)], '1': [(.12, .2), (.34, 0), (.34, 1)], '8': arc(.3, .26, .24, .26, 90, 450) + arc(.3, .74, .28, .26, -90, 270), '9': arc(.3, .3, .28, .3, 0, 360) + [(.58, .3), (.5, 1)], '3': arc(.3, .26, .26, .26, 200, 450) + arc(.3, .74, .28, .26, -90, 160), '4': [(.46, 1), (.46, 0), (0, .68), (.6, .68)], '5': [(.56, 0), (.08, 0), (.04, .44)] + arc(.3, .68, .29, .32, -130, 150), '6': [(.5, 0), (.06, .6)] + arc(.3, .7, .27, .3, 180, 540)}
    pts = []
    for i, ch in enumerate(txt):
        p = np.array(GL[ch], np.float32); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; m = max(2, int(round(d[-1] * n))); q = np.linspace(0, d[-1], m, endpoint=not np.allclose(p[0], p[-1])); pts += [(np.interp(v, d, p[:, 0]) + i * .82 - (len(txt) * .82 - .22) / 2, np.interp(v, d, p[:, 1]) - .5) for v in q]
    pts = np.array(pts) * dh * H + [dx * W, dy * H]; DR = (pts, rs.rand(len(pts), 4), max(1.0, dh * H / 50))
def drones(t):
    pts, r, rad = DR; L = np.zeros((H, W), np.float32); u = t / sec * 2 * np.pi
    for (px, py), (a, b, c, d) in zip(pts, r):
        qx = px + rad * .55 * np.sin(u * (1 + int(a * 3)) + b * 6.3); qy = py + rad * .55 * np.cos(u * (1 + int(c * 3)) + d * 6.3); v = .78 + .22 * np.sin(u * (2 + int(b * 5)) + a * 6.3)
        cv2.circle(L, (int(qx * 16), int(qy * 16)), int(rad * 16), float(v), -1, cv2.LINE_AA, 4)
    core = cv2.GaussianBlur(L, (0, 0), rad * .45); glow = cv2.GaussianBlur(L, (0, 0), rad * 2.6); far = cv2.GaussianBlur(L, (0, 0), rad * 9)
    return np.clip(core[..., None] * np.array([.86, .96, 1.0], np.float32) * 1.25 + glow[..., None] * np.array([.35, .62, 1.0], np.float32) * .9 + far[..., None] * np.array([.25, .45, .8], np.float32) * .5, 0, 1)
def frame(i):
    t = i / 24; x = plate(t0 + t * sp)
    if mode == 'fire':
        L = np.zeros_like(x)
        for F, (px, py, pw, dt, fl) in zip(Fs, spots):
            y = F.at(f0 + dt + t).astype(np.float32) / 255; h, w = y.shape[:2]; y = y[:int(h * .82), int(w * .16):int(w * .84)]      # 只要煙火，岸邊的燈和招牌不要
            y = np.clip((y - .055) / .945, 0, 1); hh, ww = y.shape[:2]; q = cv2.resize(cv2.GaussianBlur(cv2.resize(y, (ww // 8, hh // 8), interpolation=cv2.INTER_AREA), (0, 0), ww / 8 / 22), (ww, hh)); gy = y.max(2, keepdims=True); y = np.clip(y * np.clip((gy - q.max(2, keepdims=True) * .55) / np.maximum(gy, .02), 0, 1) * 1.25, 0, 1); a = np.linspace(0, 1, ww); b = np.linspace(0, 1, hh); s = lambda v: v * v * (3 - 2 * v)
            wo = (y.min(2) > .8).astype(np.float32); wo = cv2.resize(cv2.GaussianBlur(cv2.resize(wo, (ww // 8, hh // 8), interpolation=cv2.INTER_AREA), (0, 0), ww / 8 / 26), (ww, hh)); y *= (1 - .85 * np.clip((wo - .18) / .4, 0, 1))[..., None]   # 地面齊放那一下白成一片的壓下來
            y *= (s(np.clip(np.minimum(a, 1 - a) / .14, 0, 1))[None] * s(np.clip(np.minimum(b / .22, (1 - b) / .42), 0, 1))[:, None])[..., None]
            if fl: y = y[:, ::-1]   # 煙的底光拿掉（不然看得到方框），下面再照煙火自己散開
            k = pw * W / ww; M = np.float32([[k, 0, px * W - ww * k / 2], [0, k, py * H - hh * k / 2]]); y = cv2.warpAffine(y, M, (W, H), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); g = y.mean(2, keepdims=True); L = 1 - (1 - L) * (1 - np.clip(g + (y - g) * 1.35, 0, 1) * np.array([.92, .97, 1.0], np.float32))
        glow = cv2.resize(cv2.GaussianBlur(cv2.resize(L.astype(np.float32), (W // 8, H // 8), interpolation=cv2.INTER_AREA), (0, 0), W / 220), (W, H)); far = cv2.resize(cv2.GaussianBlur(cv2.resize(L.astype(np.float32), (W // 16, H // 16), interpolation=cv2.INTER_AREA), (0, 0), W / 130), (W, H))
        if 'cloud' in o: lu = cv2.GaussianBlur(x.mean(2), (0, 0), 3)[..., None]; k = float(o['cloud']); c = SKW * np.clip((lu - .14) / .4, 0, 1); x = x * (1 - c * (1 - k)) * (1 + c * np.array([.16, 0, -.12], np.float32))   # 被城市照亮的雲壓暗，煙火才看得到；邊界放得很寬，不留一圈
        x = x * float(o.get('dim', .78)); amb = L.mean((0, 1)); x = x * (1 + 2.2 * amb * (1 - sky)); x = 1 - (1 - x) * (1 - np.clip(L + glow * .55 + far * .5, 0, 1) * sky)
    else:
        y = C.at(f0 + t).astype(np.float32) / 255; h, w = y.shape[:2]; s = min(w / W, h / H) / float(o.get('pz', 1.8)); cw, ch = int(W * s), int(H * s); y = cv2.resize(y[(h - ch) // 2:(h - ch) // 2 + ch, (w - cw) // 2:(w - cw) // 2 + cw], (W, H), interpolation=cv2.INTER_AREA if s > 1 else cv2.INTER_CUBIC)
        v = np.clip(y.max(2, keepdims=True), 0, 1); a = np.clip((v - .10) / .32, 0, 1); a = a * a * (3 - 2 * a); col = y / np.maximum(v, .05) * (.42 + .58 * np.clip(v, 0, 1)); x = x * (1 - a) + col * a      # 白天要看得到紙片本身的顏色，不是發亮
    if DR is not None: x = 1 - (1 - x) * (1 - drones(t) * (sky if mode == 'fire' else 1))
    if rn: r = rn.at((i / 24) % 9).astype(np.float32) / 255; r = cv2.resize(r, (max(W, int(H * 16 / 9)), H))[:, :W] * rain; x = 1 - (1 - x) * (1 - r)
    return np.clip(x * 255 + .5, 0, 255).astype(np.uint8)
crf = o.get('crf', '26'); mx = int(o.get('max', 2600)); vf = o.get('grade', 'null') + ',format=yuv420p'
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-vf', vf, '-an', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', crf, '-maxrate', f'{mx}k', '-bufsize', f'{2 * mx}k', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
head = [];
for i in range(N):
    x = frame(i)
    if i < LP: head.append(x); continue
    k = i - (N - LP)
    if LP and k >= 0: x = cv2.addWeighted(x, 1 - (k + 1) / LP, head[k], (k + 1) / LP, 0)
    p.stdin.write(x.tobytes())
p.stdin.close(); p.wait()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', o.get('still', '0' if loop else '3'), '-i', out, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', out[:-4] + '.webp'])
