#!/usr/bin/env python3
"""
本月旅程「煙火之夜」那一站疊的煙火（版本 685）。

  python3 tools/real-art/build-trip.py   →  assets/img/real/trip-fw.webp（透明底、960×320）

煙火是一朵朵往外散的光絲（頭亮尾淡、微微下墜）＋一層柔光；網站把同一張疊兩層交替亮（只動 opacity）。
"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'trip-fw.webp')
W, H, S = 960, 320, 3
rnd = random.Random(5)
im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
COLS = [(255, 214, 120), (255, 140, 170), (150, 220, 255), (255, 246, 230), (206, 170, 255), (255, 180, 90)]
N = 6
for k in range(N):
    cx = (k + .5) / N * W * S + rnd.uniform(-.03, .03) * W * S
    cy = rnd.uniform(.24, .46) * H * S
    r = rnd.uniform(.2, .34) * H * S
    c = COLS[k % len(COLS)]
    m = rnd.randint(34, 46)
    for ring in (1.0, .6):
        for i in range(m):
            a = i / m * 6.283 + rnd.uniform(-.06, .06)
            r1 = r * ring * rnd.uniform(.8, 1.05)
            prev = None
            for t in range(22):
                f = t / 21
                x = cx + math.cos(a) * r1 * f
                y = cy + math.sin(a) * r1 * f + f * f * r * .2
                if prev and f > .25:
                    d.line((prev[0], prev[1], x, y), fill=c + (int(235 * ((f - .25) / .75) ** 1.3),), width=int(S * (.7 + 1.1 * f)))
                prev = (x, y)
            d.ellipse((prev[0] - 1.6 * S, prev[1] - 1.6 * S, prev[0] + 1.6 * S, prev[1] + 1.6 * S), fill=(255, 255, 250, 255))
    d.ellipse((cx - r * .5, cy - r * .5, cx + r * .5, cy + r * .5), fill=c + (26,))
glow = im.resize((W // 2, H // 2)).filter(ImageFilter.GaussianBlur(4)).resize((W * S, H * S))
out = Image.alpha_composite(glow, im).resize((W, H), Image.LANCZOS)
out.save(OUT, 'WEBP', quality=82, method=6)
print(os.path.getsize(OUT))
