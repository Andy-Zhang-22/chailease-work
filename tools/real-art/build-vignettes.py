#!/usr/bin/env python3
"""卡片角落、分頁列、休假日、貼紙簿用的九張小圖（版本 661；使用者 2026/12/25「怎麼卡片旁邊的圖還是卡通圖？」「所有特效跟圖都要換成寫實的」）。
   原本是 sdf.js 算的圓滾滾 3D 玩具（海灘球、紅鶴、冰棒…），他看起來還是卡通、而且有方形底色。
   改成「小風景」：直接從三格大道那套分層圖（黃昏）取景——棕櫚沙洲、海上夕陽、帆船、遠方城市、熱氣球、路燈、遠山、海鷗、月夜的海——
   四周羽化到透明，融進卡片、沒有方框。名字沿用（island、sun、umbrella…），所以所有用到貼紙的地方一次換掉。
   python3 tools/real-art/build-vignettes.py → 改寫 assets/js/real-data.js 的 stickers。"""
import base64, io, json, os
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = os.path.join(ROOT, 'assets', 'img', 'real', 'pano')
S = 192
def L(n): return Image.open(os.path.join(P, n + '.webp')).convert('RGBA')
back, mid, hero, night = L('dusk-back'), L('dusk-mid'), L('dusk-hero'), L('night-back')
day = L('day-back')
def feather(im, rx=.5, ry=.5, soft=.42, cy=.5):
    w, h = im.size; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((x / w - .5) / rx) ** 2 + ((y / h - cy) / ry) ** 2)
    a = np.clip((1 - d) / soft, 0, 1); a = a * a * (3 - 2 * a)
    al = np.asarray(im.split()[3], np.float32) / 255 * a
    im.putalpha(Image.fromarray((al * 255).astype(np.uint8))); return im
def crop(src, cx, cy, hgt):
    """以 (cx, cy)（原圖像素）為中心裁一個正方形，邊長 hgt，縮成 S。"""
    b = (int(cx - hgt / 2), int(cy - hgt / 2), int(cx + hgt / 2), int(cy + hgt / 2))
    return src.crop(b).resize((S, S), Image.LANCZOS)
def paste(base, spr, x, y, w):
    spr = spr.resize((w, int(spr.height * w / spr.width)), Image.LANCZOS); base.alpha_composite(spr, (x, y)); return base
sunx = int(np.argmax(np.asarray(back.convert('L'), np.float32)[150:215].max(0)))   # 夕陽在哪一欄
out = {}
# 棕櫚沙洲（跳島那張）
isle = Image.open(os.path.join(ROOT, 'assets', 'img', 'real', 'isle-b-dusk.webp')).convert('RGBA').resize((S, S), Image.LANCZOS)
bg = crop(back, sunx - 420, 196, 150); bg.alpha_composite(isle); out['island'] = feather(bg, soft=.38)
out['sun'] = feather(crop(back, sunx, 196, 150), soft=.4)                                   # 海上夕陽
b = crop(back, sunx + 260, 200, 130); paste(b, L('life-boat'), 58, 48, 84); out['umbrella'] = feather(b, soft=.4)    # 帆船
out['ball'] = feather(crop(back, 1740, 190, 120), soft=.4)                                  # 遠方的城市
b = crop(back, sunx - 700, 120, 190); paste(b, L('life-balloon'), 66, 34, 58); out['drink'] = feather(b, soft=.4)    # 熱氣球
b = crop(back, sunx - 200, 190, 320); b.alpha_composite(crop(mid, 600, 190, 320)); out['pop'] = feather(b, soft=.36)  # 路燈與棕櫚
out['shades'] = feather(crop(back, 2330, 196, 130), soft=.4)                                # 遠山
b = crop(back, sunx + 600, 150, 170); paste(b, L('life-gulls'), 30, 40, 130); out['flamingo'] = feather(b, soft=.4)  # 海鷗
b = crop(day, 2600, 200, 130); paste(b, L('life-boat'), 54, 50, 90); out['surf'] = feather(b, soft=.4)               # 白天的帆船（吉祥物沒放照片時、跳島的出發點）
f = os.path.join(ROOT, 'assets', 'js', 'real-data.js'); s = open(f, encoding='utf8').read()
i, j = s.index('{'), s.rindex('}') + 1; data = json.loads(s[i:j])
for k, im in out.items():
    assert k in data['stickers'], k
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=88); data['stickers'][k] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    im.save(f'/tmp/vg-{k}.png')
open(f, 'w', encoding='utf8').write(s[:i] + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + s[j:])
print('real-data.js', os.path.getsize(f) // 1024, 'KB')
