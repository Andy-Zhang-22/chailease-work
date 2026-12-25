#!/usr/bin/env python3
"""三格大道上偶爾經過的小東西（版本 659）：帆船、一群海鷗、熱氣球。都很遠、很小，畫成有明暗的柔邊剪影。
   python3 tools/real-art/build-life.py → assets/img/real/pano/life-{boat,gulls,balloon}.webp"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'pano')
S = 4  # 先畫 4 倍再縮
def done(im, name, size):
    im = im.filter(ImageFilter.GaussianBlur(S * .35)).resize(size, Image.LANCZOS)
    im.save(os.path.join(OUT, f'life-{name}.webp'), quality=90); print(name, im.size)
# 帆船：船身、兩片帆（受光面亮、背光面灰）、水面倒影
w, h = 96 * S, 96 * S; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
wl = int(h * .70)
d.polygon([(w * .2, wl - 5 * S), (w * .84, wl - 5 * S), (w * .76, wl), (w * .27, wl)], fill=(246, 243, 236, 255))
d.polygon([(w * .2, wl - 5 * S), (w * .84, wl - 5 * S), (w * .83, wl - 3.6 * S), (w * .21, wl - 3.6 * S)], fill=(60, 78, 112, 255))
d.line([(w * .5, wl - 5 * S), (w * .5, h * .1)], fill=(70, 62, 60, 255), width=S)
for y in range(int(h * .12), wl - 6 * S):   # 主帆：由左（亮）到右（暗）漸層
    k = (y - h * .12) / (wl - 6 * S - h * .12); x0 = w * .5 + S; x1 = x0 + k * w * .3
    for x in range(int(x0), int(x1)):
        t = (x - x0) / max(1, x1 - x0); c = int(255 - 34 * t); d.point((x, y), (c, c - 4, c - 12, 255))
    xa = w * .5 - S - k * w * .2
    for x in range(int(xa), int(w * .5 - S)):
        t = (x - xa) / max(1, w * .5 - S - xa); c = int(222 + 26 * t); d.point((x, y), (c, c - 6, c - 16, 255))
ref = im.crop((0, int(h * .1), w, wl)).transpose(Image.FLIP_TOP_BOTTOM).resize((w, int((wl - h * .1) * .42)))
ref = ref.filter(ImageFilter.GaussianBlur(S * 1.6)); a = ref.split()[3].point(lambda v: int(v * .32)); ref.putalpha(a)
im.alpha_composite(ref, (0, wl)); done(im, 'boat', (96, 96))
# 海鷗：七隻，M 形的翅膀，大小不一
random.seed(7); w, h = 200 * S, 80 * S; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
for i in range(7):
    cx = (.1 + .8 * ((i * .37 + .13) % 1)) * w; cy = (.2 + .6 * ((i * .61 + .29) % 1)) * h; r = (5 + 4 * random.random()) * S; up = .25 + .5 * random.random()
    for sgn in (-1, 1):
        pts = [(cx + sgn * r * t, cy - math.sin(t * math.pi * .9) * r * up + t * t * r * .25) for t in [k / 10 for k in range(11)]]
        d.line(pts, fill=(52, 50, 66, 235), width=max(2, int(S * .9)), joint='curve')
    d.ellipse([cx - S * .9, cy - S * .7, cx + S * .9, cy + S * .9], fill=(52, 50, 66, 240))
done(im, 'gulls', (200, 80))
# 熱氣球：球體有受光漸層與直條紋、吊籃
w, h = 64 * S, 96 * S; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); px = im.load(); cx, cy, r = w * .5, h * .36, w * .44
for y in range(h):
    for x in range(w):
        dx = (x - cx) / r; dy = (y - cy) / (r * (1.0 if y < cy else 1.28))
        if dx * dx + dy * dy <= 1:
            z = math.sqrt(max(0, 1 - dx * dx - dy * dy)); lit = max(0, -.5 * dx - .45 * dy + .74 * z); g = .5 + .5 * lit
            ang = math.atan2(dx, z); stripe = int((ang + math.pi) / (math.pi / 5)) % 2
            base = (236, 96, 86) if stripe else (250, 226, 170)
            px[x, y] = tuple(int(min(255, c * g + 60 * lit ** 6)) for c in base) + (255,)
d = ImageDraw.Draw(im); by = h * .86
for sx in (-.16, .16): d.line([(cx + sx * w * 1.2, cy + r * 1.2), (cx + sx * w * .6, by)], fill=(70, 60, 60, 220), width=max(1, S // 2))
d.rounded_rectangle([cx - w * .1, by, cx + w * .1, by + h * .07], radius=S, fill=(120, 84, 58, 255))
done(im, 'balloon', (64, 96))
