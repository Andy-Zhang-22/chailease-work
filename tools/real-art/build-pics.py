#!/usr/bin/env python3
"""把「我的照片」融進最下面場景用的三樣東西（版本 675；使用者 2026/12/26 選「照片融進風景裡」）：
   熱氣球（照片是球皮）、帆船（照片是帆）、路邊看板（純 CSS，不用圖）。
   照片本身只在使用者的裝置，這裡只畫「罩在照片上面」的那一層：明暗、布的接縫、繩子、吊籃、船身、桅杆、倒影，
   以及熱氣球球皮的形狀（當遮罩）。都是不會動的圖。
   python3 tools/real-art/build-pics.py → assets/img/real/pic/{balloon-mask,balloon-plain,balloon-top,boat-top}.webp"""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'real', 'pic')
os.makedirs(OUT, exist_ok=True)
S = 2
def save(im, name, size):
    im = im.resize(size, Image.LANCZOS); im.save(os.path.join(OUT, name + '.webp'), quality=92, method=6); print(name, im.size)

# ── 熱氣球：240×336。球皮＝橢球（下半拉長），遮罩是白色不透明；上層是受光／背光、直的接縫、下緣一圈、繩子、吊籃
W, H = 240 * S, 336 * S
cx, cy, r = W * .5, H * .355, W * .46
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dx = (xx - cx) / r; dy = (yy - cy) / (r * np.where(yy < cy, 1.0, 1.32))
inside = dx * dx + dy * dy <= 1
z = np.sqrt(np.clip(1 - dx * dx - dy * dy, 0, 1))
lit = np.clip(-.5 * dx - .45 * dy + .74 * z, 0, 1)
mask = np.zeros((H, W, 4), np.uint8); mask[..., :3] = 255; mask[..., 3] = inside * 255
save(Image.fromarray(mask, 'RGBA').filter(ImageFilter.GaussianBlur(S * .6)), 'balloon-mask', (240, 336))
# 沒放照片時的球皮：紅白直條（跟遠方那幾顆同一個樣子），一樣由上層罩明暗
ang0 = np.arctan2(dx, np.maximum(z, 1e-3)); stripe = (np.floor((ang0 + math.pi) / (math.pi / 6)) % 2).astype(bool)
plain = np.zeros((H, W, 4), np.uint8); plain[..., :3] = np.where(stripe[..., None], (232, 98, 88), (250, 228, 176)); plain[..., 3] = inside * 255
save(Image.fromarray(plain, 'RGBA'), 'balloon-plain', (240, 336))
top = np.zeros((H, W, 4), np.float32)
dark = np.clip(.5 - lit, 0, 1) * .95          # 背光面壓暗
hi = np.clip(lit - .78, 0, 1) * 2.4 + lit ** 9 * .5   # 受光面提亮
a_d = np.clip(dark, 0, .4); a_h = np.clip(hi, 0, .55)
top[..., 0] = np.where(a_h > a_d, 255, 30); top[..., 1] = np.where(a_h > a_d, 250, 20); top[..., 2] = np.where(a_h > a_d, 235, 45)
top[..., 3] = np.where(inside, np.maximum(a_d, a_h) * 255, 0)
# 接縫：經線（球面上的直線），越靠邊越密
ang = np.arctan2(dx, np.maximum(z, 1e-3)); seam = (np.abs(((ang + math.pi) / (math.pi / 6)) % 1 - .5) > .485) & (np.abs(ang) > .2)   # 版本 699：正中間那條不畫（照片是人像時會劃過臉）
edge = (dx * dx + dy * dy > .93) & inside
top[seam & inside] = (40, 26, 50, 40); top[edge, 3] = np.maximum(top[edge, 3], 90); top[edge, :3] = (40, 26, 50)
im = Image.fromarray(np.clip(top, 0, 255).astype(np.uint8), 'RGBA'); d = ImageDraw.Draw(im)
by = H * .885; mouth_y = cy + r * 1.3
d.ellipse([cx - W * .13, mouth_y - 5 * S, cx + W * .13, mouth_y + 4 * S], fill=(58, 40, 46, 235))
for sx in (-.12, -.04, .04, .12): d.line([(cx + sx * W, mouth_y), (cx + sx * W * .62, by)], fill=(66, 54, 56, 235), width=S)
d.rounded_rectangle([cx - W * .085, by, cx + W * .085, by + H * .075], radius=2 * S, fill=(134, 94, 62, 255))
for k in range(1, 4): d.line([(cx - W * .085, by + H * .075 * k / 4), (cx + W * .085, by + H * .075 * k / 4)], fill=(96, 64, 40, 255), width=1)
d.rectangle([cx - W * .09, by - S, cx + W * .09, by + 2 * S], fill=(92, 62, 42, 255))
save(im.filter(ImageFilter.GaussianBlur(S * .35)), 'balloon-top', (240, 336))

# ── 帆船：300×330。帆是一片直立的四邊形（照片用 clip-path 裁成同一個形狀，座標見下面 SAIL），
#    上層＝帆面的明暗與橫的帆骨、桅杆、帆桁、船身、水面倒影
W, H = 300 * S, 330 * S
SAIL = [(.30, .045), (.74, .10), (.80, .715), (.22, .715)]   # 佔整張圖的比例；real.css 的 clip-path 要跟這裡一致
im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
pts = [(x * W, y * H) for x, y in SAIL]
grad = np.zeros((H, W, 4), np.float32); t = np.mgrid[0:H, 0:W][1] / W
g = (t - .22) / .58                                  # 左亮右暗（跟場景的光同一邊）
grad[..., :3] = np.where(g[..., None] < .35, 255, 26); grad[..., 3] = np.where(g < .35, (.35 - g) * 150, (g - .35) * 105)
gm = Image.new('L', (W, H), 0); ImageDraw.Draw(gm).polygon(pts, fill=255)
gi = Image.fromarray(np.clip(grad, 0, 255).astype(np.uint8), 'RGBA'); gi.putalpha(Image.composite(gi.split()[3], Image.new('L', (W, H), 0), gm))
im.alpha_composite(gi); d = ImageDraw.Draw(im)
for k in range(1, 5):                                 # 帆骨
    f = k / 5; a = (pts[0][0] + (pts[3][0] - pts[0][0]) * f, pts[0][1] + (pts[3][1] - pts[0][1]) * f); b = (pts[1][0] + (pts[2][0] - pts[1][0]) * f, pts[1][1] + (pts[2][1] - pts[1][1]) * f)
    d.line([a, b], fill=(50, 40, 44, 90), width=S)
d.line(pts + [pts[0]], fill=(70, 58, 52, 230), width=S + 1)
mx = W * .255; d.line([(mx, H * .02), (mx, H * .80)], fill=(74, 58, 48, 255), width=3 * S)             # 桅杆
d.line([(W * .2, H * .722), (W * .83, H * .722)], fill=(92, 70, 54, 255), width=2 * S + 1)              # 帆桁
wl = H * .86
d.polygon([(W * .06, wl - 20 * S), (W * .95, wl - 20 * S), (W * .86, wl), (W * .14, wl)], fill=(246, 242, 234, 255))
d.polygon([(W * .06, wl - 20 * S), (W * .95, wl - 20 * S), (W * .94, wl - 14 * S), (W * .07, wl - 14 * S)], fill=(52, 70, 108, 255))
d.polygon([(W * .50, wl - 12 * S), (W * .93, wl - 14 * S), (W * .86, wl), (W * .5, wl)], fill=(214, 208, 200, 255))   # 船身背光那半
im = im.filter(ImageFilter.GaussianBlur(S * .3))
ref = im.crop((0, int(wl - 20 * S), W, int(wl))).transpose(Image.FLIP_TOP_BOTTOM).resize((W, int(22 * S))).filter(ImageFilter.GaussianBlur(S * 2.2))
ra = np.asarray(ref, np.float32).copy(); ra[..., 3] *= .4 * np.linspace(1, 0, ref.height)[:, None]
im.alpha_composite(Image.fromarray(ra.astype(np.uint8), 'RGBA'), (0, int(wl)))
save(im, 'boat-top', (300, 330))
