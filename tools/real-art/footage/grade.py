# 統一調色（版本 767）：量每支影片封面圖的亮度與飽和度，往同一時段（白天／黃昏／晚上 × 晴雨）的中間值靠一半，寫成 assets/js/film-grade.js。
# 新增或重算影片後跑一次：python3 tools/real-art/footage/grade.py
import glob, json, os, statistics as st
import numpy as np
from PIL import Image
rows = {}
for f in sorted(glob.glob('assets/img/real/cg/r-*.webp')) + sorted(glob.glob('assets/img/real/cg/ny-*.webp')):
    k = os.path.basename(f)[:-5]; a = np.asarray(Image.open(f).convert('RGB').resize((64, 36))).astype(float) / 255
    L = (0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]).mean(); mx = a.max(2); S = ((mx - a.min(2)) / (mx + 1e-6)).mean()
    g = ('night' if '-night' in k else 'dusk' if '-dusk' in k else 'day') + ('-rain' if k.endswith('-rain') else ''); rows[k] = (g, L, S)
tg = {g: (st.median([r[1] for r in rows.values() if r[0] == g]), st.median([r[2] for r in rows.values() if r[0] == g])) for g in {r[0] for r in rows.values()}}
out = {}
for k, (g, L, S) in rows.items():
    b = min(1.12, max(0.9, (tg[g][0] / L) ** 0.5)); s = min(1.18, max(0.86, (tg[g][1] / max(S, .02)) ** 0.5))   # 只靠一半、有上下限，拉滿會失真
    if abs(b - 1) >= 0.03 or abs(s - 1) >= 0.04: out[k] = [round(b, 2), round(s, 2)]
open('assets/js/film-grade.js', 'w', encoding='utf8').write('/* 版本 767：統一調色。每支實拍、照片影片的亮度與飽和度往同一時段的中間值靠一半（tools/real-art/footage/grade.py 量封面圖算的）：[亮度, 飽和度] */\nwindow.FilmGrade = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(len(out), '支')
