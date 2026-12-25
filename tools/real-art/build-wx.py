#!/usr/bin/env python3
"""頁首天氣圖疊上去的雲與雨（版本 659）：多雲＝有受光面與陰影底的積雲，下雨＝壓低的雨層雲＋地平線一道雨幕，各有白天／黃昏／夜晚三種光；
   雨絲是一張可以接起來的小圖（長短、粗細、亮度都不一樣）。python3 tools/real-art/build-wx.py → assets/img/real/pano/wx-*.webp"""
import os
import numpy as np
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'pano')
W, H = 1280, 320
rng = np.random.default_rng(11)
def noise(w, h, cells):
    g = rng.random((cells * h // w + 2, cells + 2)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((w + 2 * w // cells, h + 2 * w // cells), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32)[:h, :w] / 255
def fbm(w, h, base, octs=6):
    s = np.zeros((h, w), np.float32); a = .5; t = 0
    for i in range(octs): s += a * noise(w, h, base * 2 ** i); t += a; a *= .5
    return s / t
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
TONE = {  # 受光面、陰影底、雨天的整片灰
    'day': ((250, 251, 253), (168, 178, 200), (150, 160, 182)),
    'dusk': ((255, 214, 178), (128, 104, 150), (126, 108, 142)),
    'night': ((118, 124, 164), (44, 48, 84), (52, 56, 92)),
}
def clouds(kind, tod):
    lit, base, veil = [np.array(c, np.float32) for c in TONE[tod]]
    n = fbm(W, H, 5); n2 = fbm(W, H, 9)
    if kind == 'cloud':
        d = sm(.47, .68, n * .8 + n2 * .2 + (0.16 - y * .28))          # 上面多、往地平線變少
        thick = sm(.5, .85, n)                                         # 厚的地方底下比較暗
        shade = np.clip(.25 + .75 * (1 - thick) + .35 * (np.roll(n, 6, 0) - n) * 6, 0, 1)
        a = d * .93 * sm(.80, .58, y)
    else:
        d = sm(.30, .58, n * .7 + n2 * .3 + (0.30 - y * .30))
        shade = np.clip(.12 + .5 * (1 - sm(.4, .8, n)) + .25 * (np.roll(n, 6, 0) - n) * 6, 0, .8)
        a = np.maximum(d * .92 * sm(.86, .60, y), .34 * sm(.95, .3, y))    # 整片灰蒙蒙，但地平線附近留一點亮
        curtain = sm(.50, .72, y) * sm(.86, .72, y) * (.35 + .65 * sm(.35, .7, fbm(W, H, 3, 3)))   # 遠方的雨幕
    col = base[None, None, :] * (1 - shade[..., None]) + lit[None, None, :] * shade[..., None]
    if kind == 'rain':
        col = col * .78 + veil[None, None, :] * .22
        c2 = np.clip(a + curtain * .3, 0, 1); col = (col * a[..., None] + veil[None, None, :] * 1.15 * (c2 - a)[..., None]) / np.maximum(c2, 1e-3)[..., None]; a = c2
    out = np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(os.path.join(OUT, f'wx-{kind}-{tod}.webp'), quality=82)
for k in ('cloud', 'rain'):
    for t in TONE: clouds(k, t)
# 雨絲：256×256 可接；每一條短短的、斜 14 度
T = 256; im = np.zeros((T, T), np.float32)
for _ in range(120):
    x0, y0 = rng.integers(0, T, 2); L = int(rng.integers(14, 44)); al = float(rng.uniform(.18, .6))
    for i in range(L):
        xx = int(x0 - i * .25) % T; yy = (y0 + i) % T; im[yy, xx] = max(im[yy, xx], al * np.sin(np.pi * i / L))
rain = Image.fromarray((im * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.45))
Image.merge('RGBA', [Image.new('L', (T, T), v) for v in (232, 240, 255)] + [rain]).save(os.path.join(OUT, 'wx-streak.webp'), quality=90)
print([f for f in sorted(os.listdir(OUT)) if f.startswith('wx-')], sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.startswith('wx-')) // 1024, 'KB')
