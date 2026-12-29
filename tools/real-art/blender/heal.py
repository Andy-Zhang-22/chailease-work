""" 空拍短片的海面接縫：海浪那片的遠邊會露出一條直線，把波紋從那條線往近處慢慢長出來、兩邊顏色接起來。
python heal.py <fly-*.mp4> <cam-*.json> <輸出.mp4>；cam 是 intro.py 寫的每一格鏡頭 """
import sys, os, json, subprocess
import numpy as np
from scipy.ndimage import gaussian_filter as gauss, map_coordinates as warp, maximum_filter as big
EDGE = {'palms': 151, 'road': 193, 'isles': 158}; SKIP = ('drive',); NEAR, UP = 6, 4   # 遠邊的位置（世界座標）；海岸公路那邊的浪在水面下，沒有這條線
SRC, CAM, DST = sys.argv[1:4]; K = os.path.basename(SRC)[4:-4].split('-'); SC, F = K[0], K[2]; ye = EDGE.get(SC, 174); FG = SC in EDGE or bool(set(K[3:]) - {'newyear', 'rain'}); J = json.load(open(CAM))['cam']
W, H = [int(v) for v in subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', SRC]).decode().strip().split(',')]
A = np.frombuffer(subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), 'u1').reshape(-1, H, W, 3); assert len(A) == len(J), (len(A), len(J))
S3 = lambda t: t * t * (3 - 2 * t)

air = lambda: S3(np.clip((FN - 19) / 6, 0, 1))   # 還在雲裡的時候不要碰，雲才不會被抹到


def fix(im, o, R, tn):   # 開闊的海：把近處的波紋照透視搬到那條線後面接下去，往遠處慢慢淡掉；兩邊的底色各讓一半
    k = S3(np.clip((o[2] - 3.5) / 10, 0, 1)) * air(); R = np.array(R); o = np.array(o); a = (2 * (np.arange(W) + .5) / W - 1) * tn
    if k <= .01: return im
    r0 = _row(R, o, a, ye); mid = r0[W // 2]; D = max(3, float(np.median(_row(R, o, a, ye - NEAR) - r0)))
    if not (12 < mid < H - 24): return im
    x = im.astype('f4'); r = np.arange(H)[:, None]; ln = r0 + D; below = (r >= ln[None]); m = below.astype('f4')[..., None]
    G = lambda v, sy, sx: gauss(v, (sy, sx, 0)); near = G(x * m, 7, 40) / np.maximum(G(m, 7, 40), 1e-3); fm = (r < (r0 - UP)[None]).astype('f4')[..., None]; far = G(x * fm, 3, 24) / np.maximum(G(fm, 3, 24), 1e-3)
    det = np.where(below[..., None], x - near, 0); dv = np.abs(det).max(2); fg = np.clip((big(gauss(dv, 1.2), 9) - 34) / 22, 0, 1) if FG else 0 * dv; src = np.maximum(fg, gauss(big(np.clip((np.abs(gauss(det, (5, 5, 0))).max(2) - 9) / 8, 0, 1), 35), 6)) if FG else fg; det = np.clip(det, -40, 40) * (1 - src)[..., None]; pick = lambda A, y: np.take_along_axis(A, np.clip(np.round(y), 0, H - 1).astype(int)[None, :, None].repeat(3, 2), 0)[0]
    st = np.clip(gauss(pick(far, r0 - UP - 1) - pick(near, ln + 1), (30, 0)), -130, 130)   # 遠的減近的
    B = (1 - 2 * (r + .5) / H) * tn * H / W; d = [R[i, 0] * a + R[i, 1] * B - R[i, 2] for i in range(3)]; t = -o[2] / np.minimum(d[2], -1e-5); X, Y = o[0] + t * d[0], o[1] + t * d[1]; yl = ye - NEAR
    Yb = np.nanmin(np.where(below, Y, 1e9), axis=0); span = np.clip((yl - Yb) * .8, 8, 110)
    P = [X - o[0], Y - span[None] - o[1], -o[2] * np.ones_like(X)]; v = [sum(R[i, j] * P[i] for i in range(3)) for j in range(3)]; q = -v[2]; sc = (v[0] / q / tn + 1) / 2 * W - .5; sr = (1 - v[1] / q / (tn * H / W)) / 2 * H - .5
    up = ~below & (d[2] < -1e-3) & (Y - yl < span[None]) & (q > 0); fade = 1 - S3(np.clip((Y - yl) / span[None], 0, 1)); out = x.copy()
    mir = np.stack([warp(gauss(det[..., c], (.6, .4)), [sr, sc], order=1, mode='mirror') for c in range(3)], 2)
    farc = np.where((r < (r0 - UP)[None])[..., None], x, pick(far, r0 - UP - 1)[None]); half = .5
    out = np.where(up[..., None], farc + (mir - st[None] * half) * fade[..., None], out)
    g = 1 - S3(np.clip((yl - Y) / np.maximum(span, 40)[None], 0, 1)); j = below * (1 - S3(np.clip((yl - Y) / (span[None] * .22), 0, 1))) * (q > 0); out = np.where(below[..., None], x + st[None] * half * g[..., None] + (mir - det) * j[..., None], out)   # 接縫兩邊的波紋互相淡入
    if FG:   # 前景的樹、燈桿、沙灘、節慶的船和天燈不要動
        lum = np.abs(x - np.where(below[..., None], near, farc)).max(2); fg = np.maximum(fg, np.clip((big(gauss(lum, 1.2), 7) - 34) / 22, 0, 1) * (Y - yl < span[None])); k = k * (1 - fg)[..., None]
    return np.clip(x + (out - x) * k + .5, 0, 255).astype('u1')


def _row(R, o, a, yw):   # 世界座標 y＝yw、z＝0 那條線，在每一欄落在第幾列：b 滿足 o.y+t·d.y＝yw、o.z+t·d.z＝0
    q = (yw - o[1]) / -o[2]; n = R[1, 0] * a - R[1, 2] - q * (R[2, 0] * a - R[2, 2]); m = q * R[2, 1] - R[1, 1]; b = n / m; return (1 - b / (np.tan(0) + TN * H / W)) / 2 * H



P = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22.5', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', DST], stdin=subprocess.PIPE)
for i in range(6 if SC == 'palms' and F == 'd' else 0, len(A)):   # 電腦版海灘最前面四分之一秒，畫面最底下會露出一截沙灘，不要
    FN = i; o, R, TN = J[i]; P.stdin.write((A[i] if SC in SKIP else fix(A[i], o, R, TN)).tobytes())
P.stdin.close(); P.wait(); print(os.path.basename(DST), os.path.getsize(DST))
