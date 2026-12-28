"""獎盃的圖壓成網站用的：python trophy_pack.py <trophy.py 的輸出資料夾> → assets/img/real/cg/trophy/
   <種類>.webp（正面）、<種類>-turn.webp（6×6 格轉一圈）、case.webp、plate.json"""
import os, sys, shutil
from PIL import Image
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../assets/img/real/cg/trophy'); os.makedirs(OUT, exist_ok=True)
for k in ('gold', 'silver', 'bronze'):
    p = lambda i: os.path.join(SRC, '%s-%02d.png' % (k, i))
    if os.path.exists(p(0)): Image.open(p(0)).resize((360, 480), Image.LANCZOS).save(os.path.join(OUT, k + '.webp'), quality=86, alpha_quality=90, method=6)
    if all(os.path.exists(p(i)) for i in range(36)):
        w, h = Image.open(p(0)).size; s = Image.new('RGBA', (w * 6, h * 6))
        for i in range(36): s.paste(Image.open(p(i)), (i % 6 * w, i // 6 * h))
        s.save(os.path.join(OUT, k + '-turn.webp'), quality=80, alpha_quality=85, method=4)
if os.path.exists(os.path.join(SRC, 'case.png')): Image.open(os.path.join(SRC, 'case.png')).save(os.path.join(OUT, 'case.webp'), quality=84, alpha_quality=90, method=6)
shutil.copy(os.path.join(SRC, 'plate.json'), OUT)
