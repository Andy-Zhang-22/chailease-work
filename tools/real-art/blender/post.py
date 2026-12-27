"""調色：亮部光暈、飽和、對比、最亮處帶暖、極細的底片顆粒。每張都過這一道，整套才是同一支片子。python post.py 進 出"""
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageChops


def lift(name): return {'sea-day': .68}.get('-'.join(name.split('-')[:2]), .84 if '-day' in name else 1)   # 白天要亮：中間調往上提


def tone(im, glow=.6, lift=1):
    w, h = im.size; x = np.asarray(im).astype('f4') / 255
    if glow:   # 光暈：亮部在四分之一尺寸模糊再加回去
        a = np.asarray(im.resize((w // 4, h // 4), Image.LANCZOS)).astype('f4') / 255; g = Image.fromarray((np.clip((a - .86) * 7, 0, 1) * 255).astype('u1')); r = h // 4
        gl = ImageChops.add(g.filter(ImageFilter.GaussianBlur(r * .02)).point(lambda v: v * .35), g.filter(ImageFilter.GaussianBlur(r * .11)).point(lambda v: v * .75)).resize((w, h), Image.BICUBIC)
        x = 1 - (1 - x) * (1 - np.asarray(gl).astype('f4') / 255 * np.array([1, .72, .42], 'f4') * glow)
    l = x @ np.array([.3, .59, .11], 'f4'); x = l[..., None] + (x - l[..., None]) * 1.32; x = np.clip(x + np.array([.02, 0, -.012], 'f4') * l[..., None], 0, 1); x = x * x * (3 - 2 * x) * .28 + x * .72
    if lift != 1: x = np.clip(x, 0, 1) ** lift
    x = x * (1 - np.clip((x.min(2) - .80) / .2, 0, 1)[..., None] * np.array([0, .055, .20], 'f4')); x += np.random.default_rng(1).normal(0, .0055, (h, w, 1)).astype('f4')
    return Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1'))


if __name__ == '__main__': tone(Image.open(sys.argv[1]).convert('RGB')).save(sys.argv[2], quality=86)
