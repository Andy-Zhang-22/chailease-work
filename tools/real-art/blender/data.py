"""
內嵌的小圖（貼紙、迷你車、備用的三格海報與頁尾）換成 Blender 算的：python data.py <算圖資料夾> <網站根目錄>，改寫 assets/js/real-data.js。
SVG 當背景圖時不能再讀別的檔，所以貼紙要用 data URI 放在裡面。要先跑過 build_web.py 與 small.py。
"""
import sys, os, json, base64, io, hashlib
from PIL import Image
from post import tone
SRC, ROOT = sys.argv[1:3]; P = os.path.join(ROOT, 'assets/js/real-data.js'); G = lambda f: os.path.join(ROOT, 'assets/img/real', f)
raw = open(P, encoding='utf8').read(); D = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])


def uri(im, q=80): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
def ver(f): return f'assets/img/real/{f}?v={hashlib.md5(open(G(f), "rb").read()).hexdigest()[:8]}'
def obj(n): im = Image.open(os.path.join(SRC, 'obj', n + '.png')).convert('RGBA'); a = im.getchannel('A'); g = tone(im.convert('RGB'), glow=0); g.putalpha(a); return g.crop(a.point(lambda v: 255 * (v > 24)).getbbox())
def fit(im, w): return im.resize((w, max(1, round(im.height * w / im.width))), Image.LANCZOS)
def band(f, w, h, y):   # 從長條的場景裁一條；y＝裁切的上緣（佔剩下高度的比例）
    im = Image.open(G(f)).convert('RGB'); H = round(im.width * h / w); t = round((im.height - H) * y); return im.crop((0, t, im.width, t + H)).resize((w * 2, h * 2), Image.LANCZOS)


D['stickers'] = {k: uri(Image.open(G(f'cg/st-{k}.webp')).convert('RGBA').resize((192, 192), Image.LANCZOS)) for k in D['stickers']}
car = obj('super-red-day-side'); D['cars']['car'] = uri(fit(car, 360)); D['cars']['body'] = uri(fit(car, 360)); D['cars']['wheel'] = uri(Image.new('RGBA', (4, 4)))
gull = obj('gulls-day-3'); boat = obj('boat-day'); D['top'].update(palms=[], gulls={**D['top']['gulls'], 'src': uri(fit(gull, 134)), 'h': round(67 * gull.height / gull.width)})
sail = lambda x, y, w, c: {'cls': c, 'org': '', 'src': uri(fit(boat, w * 3)), 'x': x, 'y': y, 'w': w, 'h': round(w * boat.height / boat.width)}
D['strip'].update(bg=uri(band('cg/sea-day-w.webp', 360, 48, .55), 84), layers=[sail(206, 13, 14, 'a-sail2')])
D['footer'].update(bg=uri(band('cg/isles-dusk-w.webp', 1120, 120, .75), 80), layers=[sail(700, 22, 30, 'a-sail')])
for k, f in (('sunset', 'palms-dusk'), ('night', 'city-night'), ('beach', 'isles-day')): band(f'cg/{f}-d.webp', 440, 220, .5).save(G(f'cg/back-{k}.webp'), quality=72, method=6); D['scenes'][k].update(bg=ver(f'cg/back-{k}.webp'), layers=[])   # 備用圖不用大：手機開頁時三格各載一張
open(P, 'w', encoding='utf8').write('/* 自動產生，不要手改：tools/real-art/blender/data.py（版本 706 起是 Blender 光線追蹤算的）。小圖直接內嵌，三格海報備用的圖在 assets/img/real/cg/。 */\nwindow.RealData = ' + json.dumps(D, ensure_ascii=False, separators=(',', ':')) + ';\n'); print(os.path.getsize(P))
