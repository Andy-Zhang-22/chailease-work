"""白天、黃昏的跨年裝飾：deco.py 算好的去背圖縮到跟底圖一樣大 → assets/img/real/cg/<場景>-<時段>-<構圖>-ny.webp。用法：deco_pack.py <算圖資料夾>"""
import glob, os, sys
from PIL import Image
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'assets/img/real/cg')
for f in sorted(glob.glob(sys.argv[1] + '/*/deco.png')):
    k = os.path.basename(os.path.dirname(f)); base = Image.open(f'{WEB}/{k}.webp').size; im = Image.open(f).convert('RGBA')
    im = im.convert('RGBa').resize(base, Image.LANCZOS).convert('RGBA') if im.size != base else im
    im.save(f'{WEB}/{k}-ny.webp', quality=84, alpha_quality=90, method=6); print(k, base, os.path.getsize(f'{WEB}/{k}-ny.webp') // 1024, 'KB')
