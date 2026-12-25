"""
版本 658：詳細頁右下角的背圖（原本 hud-art.js 的 drawer 卡通畫）改用三格大道的高畫質分層圖裁一角。
從 assets/img/real/pano/ 的天空海、中景、近景疊起來，裁一段有棕櫚、海灣天際線、欄杆的海邊，
往左上淡出成透明，輸出 assets/img/real/drawer-{day,dusk,night}.webp（440×400，畫面上顯示 220×200）。
用法：python3 tools/real-art/build-drawer.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = os.path.join(ROOT, 'assets', 'img', 'real', 'pano')
OUT = os.path.join(ROOT, 'assets', 'img', 'real')
X0, CW, CH = 1210, 330, 300      # 從一段中景裁的位置與大小（一段寬 2104、高 400）
W, H = 440, 400

for tod in ('day', 'dusk', 'night'):
    mid = Image.open(os.path.join(P, f'{tod}-mid.webp')).convert('RGBA')
    b = Image.open(os.path.join(P, f'{tod}-back.webp')).convert('RGBA').crop((0, 0, mid.width, mid.height))
    b.alpha_composite(mid)
    b.alpha_composite(Image.open(os.path.join(P, f'{tod}-near.webp')).convert('RGBA'))
    c = b.crop((X0, 0, X0 + CW, CH)).resize((W, H), Image.LANCZOS)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((0.8 * W - xx) / (0.8 * W)) ** 2 * 0.8 + ((0.8 * H - yy) / (0.8 * H)) ** 2 * 1.0)
    al = np.clip((1.0 - d) / 0.55, 0, 1) ** 1.2        # 右下角最濃，往左上淡成透明
    edge = np.clip((W - xx) / 70, 0, 1) * np.clip((H - yy) / 60, 0, 1) * np.clip(xx / 90, 0, 1) * np.clip(yy / 90, 0, 1)   # 四邊都淡掉，看不到方框
    al = al * (edge * edge * (3 - 2 * edge))
    a = np.asarray(c).copy()
    a[..., 3] = (255 * al).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(OUT, f'drawer-{tod}.webp'), 'WEBP', quality=82, method=6)
    print(tod, os.path.getsize(os.path.join(OUT, f'drawer-{tod}.webp')))
