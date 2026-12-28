""" 空拍短片的海面接縫：海浪那片的遠邊會露出一條直線，把波紋從那條線往近處慢慢長出來、兩邊顏色接起來。
python heal.py <fly-*.mp4> <cam-*.json> <輸出.mp4>；cam 是 intro.py 寫的每一格鏡頭 """
import sys, os, json, subprocess
import numpy as np
from scipy.ndimage import uniform_filter1d as box, gaussian_filter as gauss, median_filter as med
EDGE = {'palms': 151, 'road': 193, 'isles': 158}; SKIP = ('drive',)   # 遠邊的位置（世界座標）；海岸公路那邊的浪在水面下，沒有這條線
SRC, CAM, DST = sys.argv[1:4]; K = os.path.basename(SRC)[4:-4].split('-'); SC, F = K[0], K[2]; ye = EDGE.get(SC, 174); J = json.load(open(CAM))['cam']
W, H = [int(v) for v in subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', SRC]).decode().strip().split(',')]
A = np.frombuffer(subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), 'u1').reshape(-1, H, W, 3); assert len(A) == len(J), (len(A), len(J))
S3 = lambda t: t * t * (3 - 2 * t)


def fix(im, o, R, tn):
    k = S3(np.clip((o[2] - 3.5) / 10, 0, 1)) * S3(np.clip((190 - o[2] * (.3 if SC in ('palms', 'road', 'drive') else 1)) / 60, 0, 1))   # 落地前收掉（跟首頁那張圖要一樣）；還在雲裡的時候不用
    if k <= .01: return im
    R = np.array(R); o = np.array(o); a = (2 * (np.arange(W) + .5) / W - 1) * tn; c = lambda yw: _row(R, o, a, yw)
    r0, r1 = c(ye), c(ye - (120 if SC == 'sea' else 95 if o[2] < 60 else 80)); mid = r0[W // 2]
    if not (12 < mid < H - 30): return im
    U, D = (max(5, .016 * H), max(5, .012 * H))   # 浪有高度，那條線會落在算出來的位置上下這幾列之間：整段換成兩邊顏色的漸層
    if SC == 'sea': D = max(D, float(np.median(c(ye - 38) - r0)))   # 開闊的海浪比較高，那條線會近一點
    L = np.maximum(r1 - r0, 3 * D); lo = max(0, int(r0.min() - U) - 14); hi = min(H, int((r0 + L).max()) + 30); x = im[lo:hi].astype('f4'); n = hi - lo; y = np.arange(lo, hi)[:, None] - r0[None]; g = 1 - S3(np.clip((y - D) / (L[None] - D), 0, 1))
    wide = gauss(box(x, 45, axis=1), (1.5, 0, 0)); at = lambda a: np.take_along_axis(wide, np.clip(np.round(r0 + a - lo), 0, n - 1).astype(int)[None, :, None].repeat(3, 2), 0)[0]
    far, near = at(-U), sum(at(D + q) for q in (1, 4, 7)) / 3; st = np.clip(box(med(far - near, size=(61, 1)), 61, axis=0), -120, 120); low = wide + st[None] * (g[..., None] ** 1.5); m = np.clip((y + U) / (U + D), 0, 1)[..., None]; mid_ = far[None] * (1 - m) + (near + st)[None] * m
    seam = (y >= -U) & (y < D); low = np.where(seam[..., None], mid_, low); gain = np.where(y < D, 0, 1 - g ** 1.3)[..., None]; out = low + (x - wide) * gain; w = (y >= -U).astype('f4')[..., None] * k
    if SC == 'palms' and F == 'd': w = w * (1 - np.clip((o[0] + _wx(R, a, o, ye) - 26) / 16, 0, 1))[None, :, None]   # 右邊是沙灘，不要抹
    dev = np.abs(x - wide).max(2, keepdims=True); w = w * np.where(y[..., None] > 3 * D, np.clip(1 - (dev - 46) / 30, 0, 1), 1)   # 前景的樹、燈桿差很多，留著
    q = im.copy(); q[lo:hi] = np.clip(x + (out - x) * w + .5, 0, 255); return q

def _row(R, o, a, yw):   # 世界座標 y＝yw、z＝0 那條線，在每一欄落在第幾列：b 滿足 o.y+t·d.y＝yw、o.z+t·d.z＝0
    q = (yw - o[1]) / -o[2]; n = R[1, 0] * a - R[1, 2] - q * (R[2, 0] * a - R[2, 2]); m = q * R[2, 1] - R[1, 1]; b = n / m; return (1 - b / (np.tan(0) + TN * H / W)) / 2 * H


def _wx(R, a, o, yw):
    q = (yw - o[1]) / -o[2]; b = (R[1, 0] * a - R[1, 2] - q * (R[2, 0] * a - R[2, 2])) / (q * R[2, 1] - R[1, 1]); t = -o[2] / (R[2, 0] * a + R[2, 1] * b - R[2, 2]); return t * (R[0, 0] * a + R[0, 1] * b - R[0, 2])


P = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22.5', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', DST], stdin=subprocess.PIPE)
for i in range(len(A)):
    o, R, TN = J[i]; P.stdin.write((A[i] if SC in SKIP else fix(A[i], o, R, TN)).tobytes())
P.stdin.close(); P.wait(); print(os.path.basename(DST), os.path.getsize(DST))
