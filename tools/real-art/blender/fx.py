"""
特效用的小零件（跟 icons.py 同一套材質與燈光）：蓋章的琺瑯牌、月份獎章、金箔彩帶、星星、節日垂飾、旗子、時鐘、讚。
OUT=資料夾 ONLY=plate-call,medal-gold SPP=48 python fx.py          每張圖的大小寫在 PART
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import icons
from icons import *
ROSE, IVORY, FOIL = '#e98a72', '#fbeed3', {'gold': '#f2b63c', 'rose': '#ee8f7c', 'ivory': '#f8e7bf'}


def rim(P, r, col=GOLD, n=0, y=-.12, **k): icons.tube([(x, y, z) for x, z in P], r, col, True, False, metal=.85, ro=.22, **k)
def plate(c):   # 琺瑯牌：厚的金框、中間一層亮釉、四角鉚釘；字由網頁疊上去
    P = rrect(0, 0, 3.2, 1.06, .26, 10); poly(P, GOLD, .3, .06, .06, metal=.85, ro=.24); poly(rrect(0, 0, 2.98, .84, .18, 10), c, .16, -.12, .05, ro=.12); rim(rrect(0, 0, 2.99, .85, .19, 10), .035); [ball(s * 1.36, -.2, t * .29, .05, GOLD, metal=.85, ro=.2) for s in (-1, 1) for t in (-1, 1)]
def medal(c, e):   # 獎章：麻花邊、一圈小珠子，中間留淺色給字
    cyl(0, .05, 0, 1.0, .26, c, bev=.08, metal=.8, ro=.26, n=96); cyl(0, -.1, 0, .82, .08, IVORY, bev=.03, ro=.4, n=96); ring(0, -.13, 0, .82, .035, c, metal=.85, ro=.2); [ball(.91 * math.cos(a), -.12, .91 * math.sin(a), .042, e, metal=.7, ro=.2) for a in [i * pi / 24 for i in range(48)]]
def ribbon(col, i):   # 一片捲起來的金箔，繞著長邊轉八個角度
    a = i * pi / 4 + .25; vs, fs, n, m = [], [], 40, 8
    for j in range(n + 1):
        v = j / n; z = -1 + 2 * v; b = .35 * math.sin(v * 5.2 + i * .8); tw = a + .9 * (v - .5)
        for q in range(m + 1): u = (q / m - .5) * .62; d = .10 * (1 - (2 * q / m - 1) ** 2); vs.append((u * math.cos(tw) - d * math.sin(tw) + .10 * math.sin(v * 4 + i), u * math.sin(tw) + d * math.cos(tw) + b, z))
    for j in range(n):
        for q in range(m): k = j * (m + 1) + q; fs.append((k, k + 1, k + m + 2, k + m + 1))
    me = bpy.data.meshes.new('r'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('r', me); icons.S.collection.objects.link(o); fin(o, FOIL[col], metal=.75, ro=.2)
def spin(i):
    n0 = set(bpy.data.objects); goldstar()
    for o in set(bpy.data.objects) - n0: o.rotation_euler = (o.rotation_euler[0], 0, i * pi / 8 - .3)
def sag(x, top=1.18): return top - .62 * (1 - (2 * ((x % 6) / 6) - 1) ** 2)
def wire(c): tube([(x / 4, .1, sag(x / 4)) for x in range(-32, 81)], .055, c, smooth=False, ro=.5)
def rep(f): [f(x0) for x0 in (-12, 0, 12)]
def xmas():
    wire('#1d5a34'); C = (YEL, RED, '#35c46a', SKY)
    def one(x0):
        for i, x in enumerate((.8, 2.0, 3.3, 4.7, 7.3, 8.7, 10.0, 11.2)): z = sag(x); cyl(x0 + x, 0, z - .1, .13, .22, GOLD, 'z', .02, metal=.8); ball(x0 + x, 0, z - .48, .27, C[i % 4], (1, 1, 1.35), em=.55, ro=.1)
        o = goldstar_at(x0 + 6, sag(6) - .42, .6)
        o = ball(x0, 0, sag(0) - .72, .42, RED, ro=.12); cyl(x0, 0, sag(0) - .28, .1, .14, GOLD, 'z', .02, metal=.8)
    rep(one)
def goldstar_at(x, z, k): poly([(x + a * k, z + b * k) for a, b in star(0, 0, 1.0, .46)], '#ffc02e', .3, -.1, .09, metal=.1, ro=.2, em=.12)
def newyear():   # 三角旗
    wire(BRN); C = (RED, YEL, TEAL, ORG, PUR, SKY, PNK, GRN)
    def one(x0):
        for i in range(8): x = .75 + i * 1.5; a, b = sag(x - .52), sag(x + .52); poly([(x0 + x - .54, a), (x0 + x + .54, b), (x0 + x + .02, (a + b) / 2 - 1.18)], C[i], .1, 0, .03, ro=.5); poly(star(x0 + x, (a + b) / 2 - .40, .2, .09), WHT, .05, -.08, .01)
    rep(one)
def lunar():   # 紅燈籠
    wire(GOLD)
    def one(x0):
        for i, x in enumerate((1.5, 4.5, 7.5, 10.5)):
            z = sag(x) - .72; ball(x0 + x, 0, z, .62, RED, (1, 1, .74), em=.18, ro=.35); [tube([(x0 + x + .63 * math.cos(t) * math.sin(q), -.63 * math.cos(t) * math.cos(q), z + .47 * math.sin(t)) for t in [-1.4 + .35 * j for j in range(9)]], .022, GOLD, metal=.6) for q in (-1.0, -.35, .35, 1.0)]
            [cyl(x0 + x, 0, z + s * .46, .27, .12, GOLD, 'z', .03, metal=.7) for s in (-1, 1)]; cyl(x0 + x, 0, z - .72, .05, .42, '#ff5a3c', 'z', .01, r2=.13); ball(x0 + x, 0, z - .55, .08, GOLD, metal=.7)
        for x in (0, 6): ring(x0 + x, 0, sag(x) - .34, .24, .07, GOLD, metal=.6)
    rep(one)
def flag(c): cyl(-.62, 0, 0, .075, 2.0, NAVY, 'z', .03); ball(-.62, 0, 1.03, .11, GOLD, metal=.7); poly([(-.56, .92), (-.1, .98), (.35, .84), (.92, .9), (.62, .42), (.92, -.06), (.35, -.1), (-.1, .06), (-.56, -.02)], c, .16, 0, .05)
def clockface(): ring(0, 0, 0, .86, .12, GOLD, metal=.7); cyl(0, .02, 0, .84, .12, WHT, bev=.02); [cyl(.66 * math.sin(a), -.06, .66 * math.cos(a), .055 if i % 3 else .09, .06, RED if i % 3 == 0 else NAVY, bev=.02) for i, a in enumerate([k * pi / 6 for k in range(12)])]; cyl(0, 0, 1.04, .15, .2, GOLD, 'z', .04, metal=.7); cyl(.72, 0, .76, .1, .2, GOLD, 'z', .03, rot=.75, metal=.7)
def needle(): poly([(-.07, -.18), (.07, -.18), (.045, .92), (-.045, .92)], NAVY, .1, 0, .03); cyl(0, -.05, 0, .13, .14, RED, bev=.03)
def thumb(): box(-.66, 0, -.28, .42, .62, 1.0, PNK, .08); box(.12, 0, -.3, 1.15, .6, .96, SKIN, .2); [box(.55, -.06, .02 - i * .24, .62, .62, .23, SKIN, .1) for i in range(4)]; tube([(-.12, .1), (.02, .5), (.08, .82)], .22, SKIN)

def shades():   # 老闆墨鏡
    for s in (-1, 1): L = [(s * a, b) for a, b in ((.18, .62), (2.35, .62), (2.3, .1), (1.9, -.62), (.75, -.62), (.3, -.15))]; poly(L, '#231a45', .16, 0, .08, ro=.06); poly([(s * a, b) for a, b in ((.55, .38), (.95, .38), (.62, -.12), (.5, .05))], '#8f7fe0', .02, -.12, .01, ro=.1); rim(L, .06)
    tube([(-.25, -.02, .5), (0, -.05, .6), (.25, -.02, .5)], .09, GOLD, metal=.8, ro=.2)


# 名字: (做法, 寬, 高, 畫面寬度（公尺，None＝自動對滿）, 中心高)
PART = {'plate-call': (lambda: plate('#d2256e'), 660, 220, 3.3, 0), 'plate-visit': (lambda: plate('#0d8f86'), 660, 220, 3.3, 0), 'plate-win': (lambda: plate('#6a2fc4'), 660, 220, 3.3, 0),
        'medal-gold': (lambda: medal('#f3b53a', '#fff0c0'), 300, 300, 2.06, 0), 'medal-silver': (lambda: medal('#e07a8f', '#ffdfe2'), 300, 300, 2.06, 0), 'medal-sea': (lambda: medal('#3fa9b8', '#d6fbff'), 300, 300, 2.06, 0),
        'season-xmas': (xmas, 720, 168, 12, .2), 'season-newyear': (newyear, 720, 168, 12, .2), 'season-lunar': (lunar, 720, 168, 12, .2), 'shades': (shades, 256, 88, 4.9, 0), 'clock': (clockface, 160, 160, 2.36, .08), 'needle': (needle, 160, 160, 2.36, .08), 'thumb': (thumb, 160, 160, None, 0)}
for n_, c_ in (('pink', PNK), ('teal', TEAL), ('gold', YEL), ('purple', PUR), ('white', '#dfe4f2')): PART['flag-' + n_] = (lambda c=c_: flag(c), 96, 96, None, 0)
for c_ in FOIL:
    for i_ in range(8): PART[f'ribbon-{c_}-{i_}'] = (lambda c=c_, i=i_: ribbon(c, i), 64, 128, 1.05, 0)
for i_ in range(8): PART[f'star-{i_}'] = (lambda i=i_: spin(i), 96, 96, 2.12, 0)


def main():
    out = E('OUT'); os.makedirs(out, exist_ok=True); L = [v for v in E('ONLY', '').split(',') if v] or list(PART)
    for k in L[int(E('FROM', '0'))::int(E('STEP', '1'))]:
        p = f'{out}/{k}.png'; f, w, h, wide, cz = PART[k]
        if os.path.exists(p) and not E('FORCE'): continue
        bpy.ops.wm.read_factory_settings(use_empty=True); icons._m.clear(); icons.S = S = bpy.context.scene; f(); cam, o = studio(w)
        if not wide: bpy.context.view_layer.update(); fit(cam, o)
        else: o.location = (0, -20, cz); o.rotation_euler = (pi / 2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.ortho_scale = wide
        if k.startswith('season'):   # 一整段亮度要一樣，左右才接得起來：換成平行光
            o.location.x = 6; [setattr(q, 'hide_render', True) for q in S.objects if q.type == 'LIGHT']
            for d, e in (((.35, .7, -.75), 3.2), ((-.6, .8, -.1), .9)): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.angle = .3; q = bpy.data.objects.new('s', l); S.collection.objects.link(q); q.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
        S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = p; bpy.ops.render.render(write_still=True)


if __name__ == '__main__': main()
