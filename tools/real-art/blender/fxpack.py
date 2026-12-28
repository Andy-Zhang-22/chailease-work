"""特效零件整理成網頁用的圖：python fxpack.py <fx.py 的輸出> <煙火格子> <火焰格子> <清空海報資料夾> <icons.py 的輸出> <assets/img/real/cg/fx>"""
import sys, os, glob
from PIL import Image, ImageEnhance, ImageChops
FX, BURST, FLAME, CLEAR, ICON, OUT = sys.argv[1:7]; os.makedirs(OUT, exist_ok=True)


def put(im, name, q=86): im.save(f'{OUT}/{name}.webp', quality=q, alpha_quality=92, method=6); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def one(n, f=1): im = Image.open(f'{FX}/{n}.png').convert('RGBA'); a = im.getchannel('A'); im = ImageEnhance.Brightness(im.convert('RGB')).enhance(f).convert('RGBA'); im.putalpha(a); return im
def sheet(L, cols):
    w, h = L[0].size; S = Image.new(L[0].mode, (w * cols, h * -(-len(L) // cols)))
    for i, m in enumerate(L): S.paste(m, (i % cols * w, i // cols * h))
    return S
def glow(p, tint=None):   # 黑底的光：亮度當透明度
    im = Image.open(p).convert('RGB'); r, g, b = im.split(); a = ImageChops.lighter(ImageChops.lighter(r, g), b); base = Image.new('RGB', im.size, tint) if tint else Image.merge('RGB', [Image.composite(c.point(lambda v: v), c, a) for c in (r, g, b)])
    if not tint:
        import numpy as np; q = np.asarray(im, dtype=np.uint16); m = np.maximum(q.max(2, keepdims=True), 1); base = Image.fromarray(np.minimum(q * 255 // m, 255).astype('uint8'))
    base = base.convert('RGBA'); base.putalpha(a); return base


for n in ('plate-call', 'plate-visit', 'plate-win', 'medal-gold', 'medal-silver', 'medal-sea', 'season-xmas', 'season-newyear', 'season-lunar', 'clock', 'needle', 'thumb', 'shades', 'flag-pink', 'flag-teal', 'flag-gold', 'flag-purple', 'flag-white'): put(one(n), n)
put(sheet([one(f'ribbon-{c}-{i}', b) for c, b in (('gold', 1.12), ('rose', 1.2), ('ivory', 1.28)) for i in range(8)], 8), 'ribbon')
put(sheet([one(f'star-{i}', 1.06) for i in range(8)], 8), 'star')
put(sheet([glow(p, (255, 255, 255)) for p in sorted(glob.glob(BURST + '/*.png'))[:16]], 4), 'burst', 70)
F = [Image.open(p).convert('RGB') for p in sorted(glob.glob(FLAME + '/*.png'))[:16]]   # 十六格，最後四格跟開頭交叉，接成循環
L = [Image.blend(F[12 + i], F[i], i / 4) if i < 4 else F[i] for i in range(12)]; T = [f'/tmp/_fl{i}.png' for i in range(12)]
for m, p in zip(L, T): m.save(p)
def fire(p):   # 裁掉四周、芯改成金黃（放在白底的小牌子上才看得到）
    im = glow(p).crop((36, 36, 140, 169)); r, g, b, a = im.split(); return Image.merge('RGBA', (r, g.point(lambda v: int(v * .9)), b.point(lambda v: int(v * .3)), a.point(lambda v: min(255, int(v * 1.5)))))
put(sheet([fire(p) for p in T], 12), 'flame')
for t in ('day', 'dusk', 'night'): put(Image.open(f'{CLEAR}/{t}.png').convert('RGB').resize((1200, 400), Image.LANCZOS), 'clear-' + t, 80)
for n, c in (('folder', '1f4c1'), ('idcard', '1faaa'), ('star-1', '2b50')): put(Image.open(f'{ICON}/{c}.png').convert('RGBA').resize((96, 96), Image.LANCZOS), n)
