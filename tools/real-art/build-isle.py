"""
版本 659：本月跳島改成一整條寫實海景。
  海：從三格大道的天空海那張（assets/img/real/pano/*-back.webp）裁地平線上下一條 → isle-sea-{day,dusk,night}.webp
  島：沙洲（程式算的沙丘明暗、濕沙邊、浪花圈、水裡的倒影）＋大道那棵精算的棕櫚（*-hero.webp）縮小種上去
      → isle-a（一棵）、isle-b（兩棵）各三個時段，透明底。
用法：python3 tools/real-art/build-isle.py
"""
import os
import numpy as np
from PIL import ImageEnhance
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = os.path.join(ROOT, 'assets', 'img', 'real', 'pano')
OUT = os.path.join(ROOT, 'assets', 'img', 'real')
S = 176                      # 島的圖（畫面上顯示 88px 以內）
SAND = {'day': ((236, 214, 170), (176, 150, 112)), 'dusk': ((232, 186, 150), (150, 110, 104)), 'night': ((120, 124, 168), (62, 64, 104))}
FOAM = {'day': (255, 255, 255), 'dusk': (255, 236, 226), 'night': (190, 200, 240)}


def noise(h, w, seed, k=3):
    r = np.random.RandomState(seed)
    a = r.rand(h // k + 2, w // k + 2).astype(np.float32)
    im = Image.fromarray((a * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255


def island(tod, two):
    hero = Image.open(os.path.join(P, f'{tod}-hero.webp')).convert('RGBA')
    bb = hero.getbbox()
    hero = hero.crop(bb)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    cx, base = S * 0.5, S * 0.80           # 沙洲中心、水面的高度
    rx, ry = S * 0.40, S * 0.085
    # 沙丘：上半個扁橢圓鼓起來
    hx = (xx - cx) / rx
    dome = np.clip(1 - hx * hx, 0, 1) ** 0.5 * (S * 0.10)
    top = base - dome
    inside = (np.abs(hx) < 1) & (yy >= top) & (yy <= base + ry * np.sqrt(np.clip(1 - hx * hx, 0, 1)) * 0.55)
    lit, dark = SAND[tod]
    t = np.clip((yy - top) / (S * 0.13), 0, 1)          # 上亮下暗
    side = np.clip(0.5 + hx * 0.35, 0, 1)                # 右邊受光
    n = noise(S, S, 7, 2) * 0.16 - 0.08
    sh = np.clip(1 - t * 0.75 + (side - 0.5) * 0.3 + n, 0, 1)
    rgb = np.zeros((S, S, 3), np.float32)
    for c in range(3):
        rgb[..., c] = dark[c] + (lit[c] - dark[c]) * sh
    wet = np.clip((yy - (base - S * 0.012)) / (S * 0.03), 0, 1)   # 貼水那一圈是濕沙，暗一點
    rgb *= (1 - wet[..., None] * 0.28)
    a = inside.astype(np.float32)
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9)), dtype=np.float32) / 255
    out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), 'RGBA')
    # 浪花圈＋水裡的倒影（畫在島的下面）
    under = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = np.sqrt(((xx - cx) / (rx * 1.12)) ** 2 + ((yy - (base + ry * 0.35)) / (ry * 1.25)) ** 2)
    ring = np.exp(-((d - 1.0) / 0.10) ** 2) * (0.55 + 0.45 * noise(S, S, 3, 4)) * (yy > base - ry * 0.6)
    f = FOAM[tod]
    foam = np.dstack([np.full((S, S), f[0]), np.full((S, S), f[1]), np.full((S, S), f[2]), np.clip(ring, 0, 1) * 150]).astype(np.uint8)
    under.alpha_composite(Image.fromarray(foam, 'RGBA'))
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # 棕櫚
    palms = [(0.50, 0.70, False)] if not two else [(0.40, 0.72, False), (0.63, 0.56, True)]
    trees = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    for px, ph, flip in palms:
        hgt = int(S * ph)
        wid = int(hero.width * hgt / hero.height)
        im = hero.resize((wid, hgt), Image.LANCZOS)
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        trees.alpha_composite(im, (int(S * px - wid / 2), int(base - S * 0.075 - hgt)))
    # 倒影：島＋樹上下翻、壓扁、淡掉、橫向抖一點
    top_im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    top_im.alpha_composite(trees)
    top_im.alpha_composite(out)
    refl = top_im.crop((0, 0, S, int(base))).transpose(Image.FLIP_TOP_BOTTOM).resize((S, int(base * 0.42)), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.6))
    ra = np.asarray(refl).copy().astype(np.float32)
    fade = np.linspace(0.42, 0, ra.shape[0])[:, None]
    ra[..., 3] *= fade
    ra[..., :3] *= 0.72
    rl = Image.fromarray(ra.astype(np.uint8), 'RGBA')
    canvas.alpha_composite(rl, (0, int(base + 1)))
    canvas.alpha_composite(under)
    canvas.alpha_composite(trees)
    canvas.alpha_composite(out)
    return canvas


def sea(tod):
    b = Image.open(os.path.join(P, f'{tod}-back.webp')).convert('RGB')
    h = b.height
    hor = int(h * 0.52)
    # 天空 44%、海 56%；遠處大樓那段不取（取左邊開闊的海）
    c = b.crop((0, hor - 70, 1500, hor + 90)).resize((1500, 184), Image.LANCZOS)
    return c


for tod in ('day', 'dusk', 'night'):
    # 版本 661：夜晚那組在手機上太暗、島像剪影 → 海提亮兩成、島提亮四成五
    up = (lambda im, k: ImageEnhance.Brightness(im).enhance(k)) if tod == 'night' else (lambda im, k: im)
    (up(sea(tod), 1.2).filter(ImageFilter.GaussianBlur(.7)) if tod == 'night' else sea(tod)).save(os.path.join(OUT, f'isle-sea-{tod}.webp'), 'WEBP', quality=80, method=6)
    for name, two in (('a', False), ('b', True)):
        up(island(tod, two), 1.45).save(os.path.join(OUT, f'isle-{name}-{tod}.webp'), 'WEBP', quality=88, method=6)
print(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.startswith('isle-')))
