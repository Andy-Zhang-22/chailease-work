# 各區白天封面圖的天際線在多高（0＝最上面），頁首那一條照這個裁。印出來的表貼進 street-film.js 的 SKYLINE。
# 用法：python3 tools/real-art/footage/skyline.py
import glob, json, os
import numpy as np
from PIL import Image
out = {}
for f in sorted(glob.glob('assets/img/real/cg/r-*-day.webp')):
    k = os.path.basename(f)[2:-9]
    if k.startswith('f-'): continue
    a = np.asarray(Image.open(f).convert('RGB').resize((160, 90))).astype(float)
    sky = (a.mean(2) > 150) | (a[:, :, 2] - a[:, :, 0] > 25)   # 亮或偏藍＝天空
    sm = np.convolve(sky.mean(1), np.ones(5) / 5, 'same'); r = None
    for y in range(6, 70):
        if sm[y] < 0.45 and sm[:y].mean() > 0.6: r = y; break
    if r is None: r = int(np.argmin(np.gradient(sm)[6:70])) + 6
    out[k] = round(r / 90, 2)
print(json.dumps(out, separators=(',', ':')).replace('"', ''))
