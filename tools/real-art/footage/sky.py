# 頁首那一條天空與大樓：真的全景照片裁成長條。sky.py 白天.jpg 晚上.jpg 輸出資料夾
# 白天、黃昏、陰雨：Loochow District Banner（Taiwankengo，CC BY-SA 4.0）；晚上：Taipei panorama（品璉 江，CC BY 2.0），都在 Wikimedia Commons。
import sys
import numpy as np
from PIL import Image
day, night, out = sys.argv[1:4]; W = 2560
def strip(f, y0, h):
    m = Image.open(f).convert('RGB'); m = m.resize((W, round(m.height * W / m.width)), Image.LANCZOS)
    return np.asarray(m.crop((0, y0, W, y0 + h))).astype(np.float32) / 255
def save(a, n): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{n}.webp', quality=82, method=6)
gray = lambda a: a @ np.float32([.3, .59, .11])
def tone(a, sat, gain, gam, tint): g = gray(a)[..., None]; return np.clip((g + (a - g) * sat) * gain * np.float32(tint), 0, 1) ** gam
d = strip(day, 40, 284); h = d.shape[0]; v = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
skyish = np.clip((d[..., 2:] - .52) / .16, 0, 1) * np.clip((.74 - v) / .05, 0, 1)   # 天空：亮而且偏藍，水面以上
save(tone(d, 1.12, 1.03, .96, [1, 1, 1]), 'sky-r-day')
save(d * 0 + tone(d, .55, .98, .98, [.99, 1, 1.02]) * (1 - skyish * .35) + skyish * .35 * .80, 'sky-r-day-cloud')
save(tone(d, .38, .78, 1.05, [.96, 1, 1.05]) * (1 - skyish * .3) + skyish * .3 * .56, 'sky-r-day-rain')
glow = np.float32([.42, .40, .58]) * (1 - v / .62).clip(0, 1) + np.float32([1.0, .60, .34]) * (v / .62).clip(0, 1)
dk = tone(d, .9, .72, 1.12, [1.12, .92, .86])
save(dk * (1 - skyish * .78) + glow * (gray(d)[..., None] * .55 + .52) * skyish * .78, 'sky-r-dusk')
gl2 = glow * .55 + .45 * glow.mean(axis=2, keepdims=True)
save(tone(d, .4, .66, 1.12, [1.06, .96, .95]) * (1 - skyish * .7) + gl2 * .86 * skyish * .7, 'sky-r-dusk-cloud')
save(tone(d, .4, .50, 1.1, [.98, .98, 1.06]) * (1 - skyish * .5) + skyish * .5 * np.float32([.40, .39, .45]), 'sky-r-dusk-rain')
n = strip(night, 84, 400)
save(np.clip(n * 1.12, 0, 1) ** .88, 'sky-r-night'); save(tone(n, .7, 1.1, .86, [1, 1, 1]) + .02, 'sky-r-night-cloud'); save(tone(n, .6, .95, .9, [1, 1, 1.02]) + .02, 'sky-r-night-rain')
