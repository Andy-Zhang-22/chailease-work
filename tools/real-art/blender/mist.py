""" 清晨薄霧的兩層霧、一束斜射的光：python mist.py <網站根目錄>。霧左右可以無縫接（網頁上慢慢平移） """
import sys, os
import numpy as np
from PIL import Image
ROOT = sys.argv[1]; D = lambda n: os.path.join(ROOT, 'assets/img/real/cg', n)


def noise(w, h, nx, ny, seed):   # 左右會接的平滑雜訊
    g = np.random.default_rng(seed).random((ny + 2, nx)); x = np.arange(w) / w * nx; y = np.arange(h) / h * ny; ix, iy = x.astype(int), y.astype(int); s = lambda t: t * t * (3 - 2 * t); fx, fy = s(x - ix), s(y - iy)[:, None]
    a = lambda j, i: g[np.ix_(iy + j, (ix + i) % nx)]; return (a(0, 0) * (1 - fx) + a(0, 1) * fx) * (1 - fy) + (a(1, 0) * (1 - fx) + a(1, 1) * fx) * fy


def mist(name, seed, w=1600, h=240, dense=1.0, c=.62):
    n = sum(noise(w, h, 5 * 2 ** i, 2 * 2 ** i, seed + i) * .55 ** i for i in range(6)) / sum(.55 ** i for i in range(6)); n = (n - n.min()) / (n.max() - n.min())
    y = np.linspace(0, 1, h)[:, None]; edge = c + .26 * (noise(w, 1, 9, 1, seed + 40) - .5); up = np.clip((y - edge + .5) / .5, 0, 1); dn = np.clip((1 - y) / (1 - c), 0, 1); e = (up ** 2 * (3 - 2 * up)) * (dn ** 2 * (3 - 2 * dn))
    a = np.clip((n - .22) * 1.5, 0, 1) * e * dense; rgb = np.ones((h, w, 3)) * np.array([255, 243, 226]); rgb -= (y[..., None] * np.array([6, 14, 20])); Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).astype('u1')).save(D(name), quality=70, alpha_quality=80, method=6)


def beam(w=600, h=466):   # 太陽在右上角外面，光從雲縫斜斜照下來
    yy, xx = np.mgrid[0:h, 0:w].astype('f4'); sx, sy = w * .93, -h * .16; ang = np.arctan2(yy - sy, sx - xx); r = np.hypot(yy - sy, sx - xx) / h; v = np.zeros_like(ang)
    for c, s, k in zip((.62, .78, .90, 1.02, 1.17, 1.33), (.050, .075, .045, .085, .055, .065), (.7, 1, .55, .9, .6, .45)): v += k * np.exp(-((ang - c) / s) ** 2)
    v += .30 * np.exp(-((ang - .98) / .42) ** 2); a = v * np.clip(1.5 - r, 0, 1) ** 1.35 * np.clip(r / .35, 0, 1) * .42
    rgb = np.ones((h, w, 3)) * np.array([255, 226, 172]); Image.fromarray(np.dstack([rgb, np.clip(a, 0, 1) * 255]).astype('u1')).save(D('beam.webp'), quality=72, alpha_quality=80, method=6)


if __name__ == '__main__': mist('mist-1.webp', 3, dense=1.15); mist('mist-2.webp', 21, dense=1.0, c=.55); beam()
