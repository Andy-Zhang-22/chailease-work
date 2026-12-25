#!/usr/bin/env python3
"""版本 661：還留著卡通畫法的兩樣換成算出來的寫實圖。
   1. 被拒絕時湧上來的浪（原本是平塗的波浪邊）→ 真的海水：取白天那張海面的紋理，上緣是不規則的浪花與薄薄的水膜。pano/tide.webp
   2. 下雨天吉祥物撐的傘（原本是粗框線的傘）→ 有受光與陰影的傘面（八片傘布的縫線、邊緣的弧）、金屬傘骨、木把手。pano/umbrella.webp
   python3 tools/real-art/build-props.py"""
import math, os
import numpy as np
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'pano')
rng = np.random.default_rng(3)
def noise(w, h, cells):
    g = rng.random((max(2, cells * h // w + 2), cells + 2)).astype(np.float32)
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
# ── 浪 ──
W, H = 1400, 620
sea = Image.open(os.path.join(OUT, 'day-back.webp')).convert('RGB')
tex = np.asarray(sea.crop((2300, 232, 3300, 392)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2)), np.float32)
y = np.arange(H, dtype=np.float32)[:, None]; x = np.arange(W, dtype=np.float32)[None, :]
edge = 70 + 26 * np.sin(x / 120) + 16 * np.sin(x / 47 + 1.3) + 40 * (noise(W, 1, 18) - .5) + 60 * (noise(W, H, 9) - .5) * .5   # 浪頭的高度
d = y - edge
alpha = sm(-6, 10, d) * (.86 + .14 * sm(0, 260, d))
foam = sm(46, 0, d) * sm(-8, 4, d) * (.55 + .45 * noise(W, H, 60)) + sm(.62, .8, noise(W, H, 34)) * sm(150, 20, d) * sm(0, 12, d) * .6
deep = np.array([26, 120, 150], np.float32)
col = tex * .62 + deep[None, None, :] * .38
col = col * (1 - .18 * sm(0, H, d))[..., None] + 255 * np.clip(foam, 0, 1)[..., None] * .92
out = np.dstack([np.clip(col, 0, 255), np.clip(alpha + foam * .3, 0, 1) * 255]).astype(np.uint8)
Image.fromarray(out, 'RGBA').save(os.path.join(OUT, 'tide.webp'), quality=80)
# ── 傘 ──
S = 4; w = h = 128 * S; im = np.zeros((h, w, 4), np.float32)
cx, top, rx, ry = w * .5, h * .10, w * .46, h * .40; base = top + ry
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
u = (xx - cx) / rx; v = (base - yy) / ry                                  # 傘面是半個橢球
inside = (u * u + v * v <= 1) & (v >= 0)
ang = np.arctan2(u, np.sqrt(np.clip(1 - u * u - v * v, 0, 1)) + 1e-4)      # 繞傘軸的角度
gore = (ang + math.pi / 2) / (math.pi / 8)
scal = .075 * np.abs(np.sin(gore * math.pi))                               # 每片傘布下緣往上彎一點
inside &= v >= scal * (1 - np.abs(u) * .2)
z = np.sqrt(np.clip(1 - u * u - v * v, 0, 1)); lit = np.clip(-.45 * u + .62 * v + .64 * z, 0, 1)
seam = 1 - .22 * np.exp(-((gore - np.round(gore)) * 9) ** 2)               # 縫線稍暗
cloth = np.array([46, 62, 110], np.float32)                                # 深藍傘布
c = cloth[None, None, :] * (.38 + .95 * lit[..., None]) * seam[..., None] + 255 * (np.clip(lit, 0, 1) ** 14)[..., None] * .35
im[..., :3] = np.where(inside[..., None], c, 0); im[..., 3] = inside * 255
img = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8), 'RGBA')
from PIL import ImageDraw
d2 = ImageDraw.Draw(img)
d2.line([(cx, top - 4 * S), (cx, top + 2 * S)], fill=(180, 186, 200, 255), width=2 * S)                       # 傘尖
sh = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d3 = ImageDraw.Draw(sh)
d3.line([(cx, base - 2 * S), (cx, h * .84)], fill=(150, 156, 172, 255), width=int(1.6 * S))                   # 傘骨
d3.arc([cx - 13 * S, h * .76, cx, h * .92], 0, 180, fill=(120, 78, 46, 255), width=int(3.4 * S))              # 木把手
d3.line([(cx, h * .80), (cx, h * .845)], fill=(120, 78, 46, 255), width=int(3.4 * S))
sh.alpha_composite(img); img = sh.filter(ImageFilter.GaussianBlur(S * .3)).resize((128, 128), Image.LANCZOS)
img.save(os.path.join(OUT, 'umbrella.webp'), quality=90)
print({f: os.path.getsize(os.path.join(OUT, f)) // 1024 for f in ('tide.webp', 'umbrella.webp')})
