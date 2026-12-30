#!/usr/bin/env python3
"""真的雲海空拍 → 開場（穿進雲裡，雲散開就是首頁）與收工（倒過來：從雲裡升上來，停在雲海上）。
flight.py 來源.mp4 開始秒 day|dusk|night d|m 0|1(下雨) 輸出資料夾 [橫向裁切中心 0～1] [直向裁切中心 0～1]
輸出 fly-real-<時段>-<d|m>[-rain].mp4、rise-real-….mp4，各 3 秒、24 格。"""
import sys, subprocess, cv2, numpy as np
src, t0, tod, f, wet, out = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5] == '1', sys.argv[6]
cx = float(sys.argv[7]) if len(sys.argv) > 7 else .5; cy = float(sys.argv[8]) if len(sys.argv) > 8 else .5
W, H = (1280, 720) if f == 'd' else (640, 1388); N = 72
c = cv2.VideoCapture(src); fps = c.get(5); c.set(0, t0 * 1000)
fr = []
while len(fr) < int(fps * 7):
    ok, x = c.read()
    if not ok: break
    h, w = x.shape[:2]; s = min(w / W, h / H); cw, ch = int(W * s), int(H * s); x0 = int((w - cw) * cx); y0 = int((h - ch) * cy)
    fr.append(cv2.resize(x[y0:y0 + ch, x0:x0 + cw], (int(W * 1.25), int(H * 1.25)), interpolation=cv2.INTER_AREA if s > 1.25 else cv2.INTER_CUBIC))
def grade(x):
    g = x.mean(2, keepdims=True); 
    if tod == 'night': x = np.clip(x, 0, 1) ** .72 * (1 if not wet else .8); return np.clip((x if not wet else x.mean(2, keepdims=True) * .35 + x * .65) + np.array([.075, .035, .016]), 0, 1)   # 本來就是晚上拍的，只提亮一點
    if tod == 'cloudnight': x = g + (x - g) * .25; k = np.clip(x, 0, 1) ** 1.5; x = k * np.array([.62, .43, .33]) + np.array([.045, .022, .015])
    elif tod == 'dusk':
        if g.mean() > 0: x = g + (x - g) * 1.12; x = x ** 1.12 * np.array([.94, .955, 1.08])
    else: x = np.clip(g + (x - g) * .80, 0, 1) ** (1.0 if wet else 1.25); x = x * np.array([.98, .985, 1.03])
    if wet: g = x.mean(2, keepdims=True); x = (g + (x - g) * .28) * (.72 if tod == 'day' else .74 if tod == 'dusk' else 1.2) * np.array([1.05, 1, .95])
    return np.clip(x, 0, 1)
rng = np.random.default_rng(7)
def cloud(seed):   # 一團一團的霧：真的雲穿過鏡頭前時就是大塊、沒有細節
    r = np.random.default_rng(seed); a = np.zeros((H, W), np.float32)
    for k, amp in ((3, 1), (6, .5), (12, .25), (24, .12)): a += amp * cv2.resize(r.random((max(2, int(k * H / W) + 2), k + 2)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
    a -= a.min(); return a / a.max()
C1, C2 = cloud(3), cloud(9)
rain = cv2.VideoCapture('/tmp/cg/px/rain.mkv') if wet else None
enc = {}
for n in ('fly', 'rise'):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-maxrate', '2400k', '-bufsize', '4800k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{out}/{n}-real-{tod}-{f}{"-rain" if wet else ""}.mp4'], stdin=subprocess.PIPE); enc[n] = p
frames = []
for i in range(N):
    u = i / (N - 1); p = .55 * u + .45 * u ** 3          # 越飛越快
    q = p * (len(fr) - 2); a = int(q); x = cv2.addWeighted(fr[a], 1 - (q - a), fr[a + 1], q - a, 0)
    z = 1 + 1.15 * u ** 2.6; h, w = x.shape[:2]; cw, ch = w / z / 1.0, h / z; hx, hy = w / 2, h * (.5 + .13 * u ** 1.6)   # 往下鑽：鏡頭慢慢壓低、推近
    M = np.float32([[W / cw, 0, W / 2 - hx * W / cw], [0, H / ch, H / 2 - hy * H / ch]]); x = cv2.warpAffine(x, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    x = grade(x.astype(np.float32) / 255)
    m = np.clip((u - .50) / .34, 0, 1); m = m * m * (3 - 2 * m)
    if m > 0:                                             # 進雲：大塊的霧從鏡頭前掠過、越來越濃
        s = 1 + 2.2 * (u - .5); A = cv2.warpAffine(C1, np.float32([[s, 0, W / 2 * (1 - s)], [0, s, H / 2 * (1 - s) - 260 * (u - .5)]]), (W, H), borderMode=cv2.BORDER_REFLECT)
        s = 1 + 4 * (u - .5); B = cv2.warpAffine(C2, np.float32([[s, 0, W / 2 * (1 - s)], [0, s, H / 2 * (1 - s) - 520 * (u - .5)]]), (W, H), borderMode=cv2.BORDER_REFLECT)
        d = np.clip(m * 1.9 - (1 - (.55 * A + .45 * B)) * .9, 0, 1)[..., None]
        col = np.percentile(x.reshape(-1, 3), 72, axis=0); lum = (.90 + .16 * B)[..., None]
        if tod == 'night': col = np.array([.36, .25, .19]); lum = (.7 + .6 * B)[..., None]   # 夜裡的霧：深藍灰，不用城市的燈光色
        x = x * (1 - d) + np.clip(col * lum, 0, 1) * d
        k = int(m * 10) * 2 + 1
        if k > 1: x = cv2.GaussianBlur(x, (k, k), 0)
    if wet:
        ok, r = rain.read(); r = cv2.resize(r, (max(W, int(H * 16 / 9)), H))[:, :W].astype(np.float32) / 255 * .4 * min(1, u * 2.2); x = 1 - (1 - x) * (1 - r)
    x = np.clip(x + rng.normal(0, .006, (H, W, 1)), 0, 1); frames.append((x * 255 + .5).astype(np.uint8))
for x in frames: enc['fly'].stdin.write(x.tobytes())
for x in frames[::-1]: enc['rise'].stdin.write(x.tobytes())
for p in enc.values(): p.stdin.close(); p.wait()
