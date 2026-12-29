"""工地圖收尾：照時段蒙一層遠景的霧、壓一點飽和，存成網頁用的 webp（crane.py 算好之後跑）。python crane_pack.py <算圖資料夾> <輸出資料夾>"""
import sys, os, json
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1:3]
HAZE = {'day': ((.70, .78, .86), .13, .80), 'dusk': ((.80, .50, .30), .20, .85), 'night': ((.20, .17, .32), .10, .88)}
for t, (c, k, sat) in HAZE.items():
    for lv in range(19):
        a = np.asarray(Image.open(os.path.join(SRC, f'{t}-{lv}.png')).convert('RGBA'), np.float32) / 255; rgb, al = a[..., :3], a[..., 3:]
        g = rgb @ np.array([.3, .59, .11], np.float32); rgb = g[..., None] + (rgb - g[..., None]) * sat; y = np.linspace(0, 1, a.shape[0])[:, None, None]; q = k * (.55 + .75 * y ** 2); lum = g[..., None]
        q = q * np.clip(1.25 - lum, .35, 1); rgb = rgb * (1 - q) + np.array(c, np.float32) * q
        Image.fromarray((np.clip(np.concatenate([rgb, al], 2), 0, 1) * 255).astype(np.uint8)).save(os.path.join(DST, f'site-{t}-{lv}.webp'), quality=82, method=6, alpha_quality=90)
J = json.load(open(os.path.join(SRC, 'site.json'))); json.dump({'w': 640, 'h': 700, 'base': J['0']['base'], 'lv': [{'hook': J[str(i)]['hook'], 'bcn': J[str(i)]['bcn']} for i in range(19)]}, open(os.path.join(DST, 'site.json'), 'w'), separators=(',', ':'))
