"""
天空：使用者自己拍的照片裡的雲（只取天空那一塊，樓、招牌、欄杆都裁掉），攤成 scene.py 用的天空圖。原始照片不進 repo。
make(照片資料夾, 代號, 構圖) → (高, 寬, 3) 線性亮度，左右各 80 度、上下 0～62 度，跟 clouds.py 同一個格式
"""
import os, numpy as np
from PIL import Image, ImageFilter
# 代號：檔案、裁切（左、上、右、下＝地平線，佔整張的比例）、左右翻、飽和、亮度
PH = {
    'cum': ('cum.png', (.0, .0, 1, .595), False, 1.12, 1.0), 'cumf': ('cum.png', (.0, .0, 1, .595), True, 1.12, 1.0),
    'fire': ('2008.png', (.155, .065, .975, .528), False, 1.32, 1.0), 'fire2': ('2009.png', (.215, .065, .985, .528), True, 1.32, 1.0),
    'gold': ('3268.png', (.0, .0, .49, .40), False, 1.38, .95), 'ray': ('3415.png', (.12, .10, 1, .565), False, 1.5, 1.35),
    'mack': ('6150.png', (.235, .0, .86, .685), False, 1.12, .80), 'mack2': ('6149.png', (.17, .30, .80, .70), False, 1.12, .80), 'puff': ('7504.png', (.0, .0, .765, .335), False, 1.22, .95), 'puff2': ('7504.png', (.0, .0, .765, .335), True, 1.22, .95), 'wisp': ('7006.png', (0, .1, 1, 1), False, 1.0, 1.0),
}


def make(folder, key, fmt, W=3200):
    f, (a, b, c, d), flip, sat, gain = PH[key]; im = Image.open(os.path.join(folder, f)).convert('RGB'); w, h = im.size; im = im.crop((int(a * w), int(b * h), int(c * w), int(d * h)))
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    az = {'m': 74, 'd': 84, 'w': 88, 'h': 88}[fmt]; el = {'m': 41, 'd': 27, 'w': 15, 'h': 15}[fmt]   # 照片攤開後蓋住的角度
    H = W * 31 // 80; tw, th = int(W * az / 160), int(H * el / 62); im = im.resize((tw, th), Image.LANCZOS)
    if tw > im.size[0] * 1.2: im = im.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    p = np.asarray(im).astype(np.float32) / 255; p = np.where(p <= .04045, p / 12.92, ((p + .055) / 1.055) ** 2.4)
    l = (p @ np.array([.2126, .7152, .0722], np.float32))[..., None]; p = np.clip(l + (p - l) * sat, 0, None); p = p * (1 + 1.7 * l ** 2) * gain
    p = p[::-1]   # 由下往上
    x = np.abs((np.arange(W) - (W - tw) // 2)); ix = np.mod(np.arange(W) - (W - tw) // 2, 2 * tw); ix = np.where(ix >= tw, 2 * tw - 1 - ix, ix)
    iy = np.mod(np.arange(H), 2 * th); iy = np.where(iy >= th, 2 * th - 1 - iy, iy)
    return p[iy][:, ix]
