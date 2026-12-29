""" 影片的雨絲：三層，近的長、遠的短；每一格重新撒，連起來就是快速落下。intro_post.py、deal.py、clip.py 用 """
import math
import numpy as np
from PIL import Image, ImageFilter


def drops(im, f, k=1., tod='day'):
    if k <= 0: return im
    W, H = im.size; g = np.random.default_rng(900 + f); a = np.zeros((H, W), 'f4'); s = max(H / 1388, .35) if H > W else max(H / 720, .35)
    for n, ln, wd, am in ((W * H // 2600, 34, 1, .30), (W * H // 7000, 66, 1, .42), (W * H // 30000, 120, 2, .38)):
        L = max(5, int(ln * s)); x = g.uniform(-20, W + 20, n); y = g.uniform(-L, H, n); b = g.uniform(.35, 1, n) * am
        for i in range(L):
            xi, yi = (x - i * .10).astype(int), (y + i).astype(int); v = b * math.sin(math.pi * (i + .5) / L) ** .8
            for w in range(wd): ok = (xi + w >= 0) & (xi + w < W) & (yi >= 0) & (yi < H); np.maximum.at(a, (yi[ok], xi[ok] + w), v[ok])
    a = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(.55)), 'f4') / 255 * k; c = np.array({'day': (234, 240, 248), 'dusk': (244, 218, 204), 'night': (178, 186, 222)}[tod], 'f4'); x = np.asarray(im, 'f4')
    return Image.fromarray((x + (c - x) * (a * .62)[..., None] + .5).clip(0, 255).astype('u1'))
