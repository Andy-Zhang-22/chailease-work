"""把 wild.py 的一格一格併成一張（橫 8 格）：python wild_pack.py 資料夾 輸出.webp"""
import sys, glob
import numpy as np
from PIL import Image, ImageFilter


def mist(im):   # 水花縮小後太細看不到：周圍補一層水霧
    a = np.asarray(im).astype('f4') / 255; pre = a.copy(); pre[..., :3] *= a[..., 3:]; L = pre[..., :3].mean(2) / np.maximum(a[..., 3], .01); pre *= (np.clip((L - .45) / .15, 0, 1))[..., None]
    g = lambda r: np.stack([np.asarray(Image.fromarray((pre[..., i] * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype('f4') / 255 for i in range(4)], -1); m = np.clip(g(2.2) * 1.5 + g(7) * .8, 0, 1); al = np.minimum(m[..., 3], .86); c = m[..., :3] / np.maximum(m[..., 3:], .01)
    o = a[..., 3] + al * (1 - a[..., 3]); rgb = (a[..., :3] * a[..., 3:] + c * 1.12 * (al * (1 - a[..., 3]))[..., None]) / np.maximum(o, .004)[..., None]
    return Image.fromarray((np.clip(np.dstack([rgb, o]), 0, 1) * 255).astype('u1'))


F = sorted(glob.glob(sys.argv[1] + '/*.png')); I = [mist(Image.open(f).convert('RGBA')) for f in F]; w, h = I[0].size; o = Image.new('RGBA', (w * 8, h * -(-len(I) // 8)))
for i, m in enumerate(I): o.paste(m, (i % 8 * w, i // 8 * h))
o.save(sys.argv[2], quality=62, alpha_quality=80, method=6); print(o.size, len(I))
