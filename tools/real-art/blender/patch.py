"""
只重算的那幾條（scene.py PATCH=原本的 info.json）貼回原本的圖：python patch.py <算圖資料夾> <重算的資料夾> [哪一張…]
邊緣漸層接起來，原本的圖先留一份在 out.bak/。做完再跑一次 build_web.py。
"""
import sys, os, json, shutil
import numpy as np
from PIL import Image
SRC, PT = sys.argv[1:3]
for k in sys.argv[3:] or sorted(os.listdir(PT)):
    d, p = os.path.join(SRC, 'out', k), os.path.join(PT, k); bak = os.path.join(SRC, 'out.bak', k); b = json.load(open(os.path.join(p, 'patch.json'))); c = json.load(open(os.path.join(d, 'info.json')))['city']
    if not os.path.isdir(bak): shutil.copytree(d, bak)
    for n in ('base', 'city1', 'city2', 'city3'):
        f = os.path.join(p, n + '.png')
        if not os.path.exists(f): continue
        im = Image.open(os.path.join(bak, n + '.png')).convert('RGB'); w, h = im.size; q = b if n == 'base' else [max(b[0], c[0]), c[1], min(b[2], c[2]), c[3]]; x0, x1 = int(np.ceil(q[0] * w)) + 1, int(q[2] * w) - 1; y0, y1 = int(np.ceil(q[1] * h)) + (n != 'base'), int(q[3] * h) - (n != 'base'); e = round(w * .022)
        x = np.arange(w); a = np.clip(np.minimum((x - x0) / e if b[0] > 0 else 1, (x1 - x) / e if b[2] < 1 else 1), 0, 1) * ((x >= x0) & (x <= x1)); m = np.zeros((h, w)); m[y0:y1] = a; im.paste(Image.open(f).convert('RGB'), (0, 0), Image.fromarray((m * 255).astype('u1'))); im.save(os.path.join(d, n + '.png'))
