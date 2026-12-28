"""小圖示字型：python icon_font.py <PNG 資料夾（檔名＝字碼，例如 1f697.png）> <輸出 .woff2>
sbix 點陣彩色字型（iPhone、Mac 的彩色圖示就是這種；Chrome、Edge 也讀得懂）。"""
import sys, os, io, glob
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import newTable
from fontTools.ttLib.tables.sbixStrike import Strike
from fontTools.ttLib.tables.sbixGlyph import Glyph
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image
SRC, OUT = sys.argv[1:3]; UPM, ADV, ASC, DSC, PPEM = 1000, 1230, 950, -250, 128
files = {int(os.path.basename(p)[:-4], 16): p for p in sorted(glob.glob(SRC + '/*.png'))}
order = ['.notdef', 'vs16'] + ['u%x' % c for c in files]; cmap = {0xFE0F: 'vs16', **{c: 'u%x' % c for c in files}}
def box(w):
    p = TTGlyphPen(None); p.moveTo((0, 0)); p.lineTo((0, ASC)); p.lineTo((w, ASC)); p.lineTo((w, 0));   # 左下角一定要在原點：有的瀏覽器從外框左下角算位置
    p.closePath(); return p.glyph()
fb = FontBuilder(UPM, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap, uvs=[(c, 0xFE0F, None) for c in files])
fb.setupGlyf({g: TTGlyphPen(None).glyph() if g in ('vs16', '.notdef') else box(ADV) for g in order}); fb.setupHorizontalMetrics({g: (0, 0) if g == 'vs16' else (ADV, 0) for g in order}); fb.setupHorizontalHeader(ascent=ASC, descent=DSC); fb.setupOS2(sTypoAscender=ASC, sTypoDescender=DSC, usWinAscent=ASC, usWinDescent=-DSC); fb.setupNameTable({'familyName': 'Icon3D', 'styleName': 'Regular'}); fb.setupPost()
t = newTable('sbix'); t.version = 1; t.flags = 1; t.numStrikes = 1; s = Strike(ppem=PPEM, resolution=72)
for g in order: s.glyphs[g] = Glyph(glyphName=g)
for c, p in files.items():
    im = Image.open(p).convert('RGBA'); n = round(PPEM * 1.16); im = im.resize((n, n), Image.LANCZOS); b = io.BytesIO(); q = im.quantize(128, method=Image.Quantize.FASTOCTREE, dither=1); q.save(b, 'PNG', optimize=True)
    s.glyphs['u%x' % c] = Glyph(glyphName='u%x' % c, graphicType='png ', imageData=b.getvalue(), originOffsetX=round((ADV / UPM * PPEM - n) / 2), originOffsetY=round(DSC / UPM * PPEM * .8))
t.strikes = {PPEM: s}; fb.font['sbix'] = t; fb.font.flavor = 'woff2'; fb.font.save(OUT); print(len(files), '個', os.path.getsize(OUT))
