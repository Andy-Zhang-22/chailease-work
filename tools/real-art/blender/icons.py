"""
文字裡的小圖示（📞🚗⚠…）：一個一個做成立體的小東西，光線追蹤算好，再由 icon_font.py 包成一個彩色字型檔。
OUT=資料夾 ONLY=1f697,26a0 SPP=48 SIZE=192 python icons.py
X 往右、Z 往上、-Y 朝鏡頭；每個圖示大約在 ±1 的方框裡。實際顯示只有 14～20 點高，所以形狀要大、要少、顏色分明。
"""
import bpy, os, math, sys, time
from mathutils import Vector, Euler
E = os.environ.get
S = bpy.context.scene; pi = math.pi
RED, ORG, YEL, GRN, TEAL, BLU, SKY, PUR, PNK = '#e02a3c', '#ff7a1c', '#ffbe1e', '#22a455', '#12a79a', '#1f62d8', '#59b7f2', '#7a3fd0', '#f2478f'
WHT, INK, GRY, SIL, BRN, WOOD, SKIN, GOLD, CRM, NAVY = '#f7f5f0', '#241a3a', '#8b90a0', '#c9ced8', '#7a4524', '#b9793c', '#f3bd8e', '#f0b030', '#fff0cf', '#263a78'
_m = {}


def lin(h): return tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))


def M(c, ro=.32, metal=0., em=0., glass=0.):
    k = (c, ro, metal, em, glass)
    if k not in _m:
        m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = metal
        b.inputs['Coat Weight'].default_value = 0 if metal else .5; b.inputs['Coat Roughness'].default_value = .12; b.inputs['Transmission Weight'].default_value = glass
        if em: b.inputs['Emission Color'].default_value = (*lin(c), 1); b.inputs['Emission Strength'].default_value = em
        _m[k] = m
    return _m[k]


def fin(o, c, bev=0, **k):
    o.data.materials.append(c if not isinstance(c, str) else M(c, **k))
    if o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True
        if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 5; q.limit_method = 'ANGLE'; q.angle_limit = .7; q.harden_normals = True
    return o


def box(x, y, z, a, b, c, col, bev=.06, rot=0, rx=0, rz=0, **k):   # 中心、全寬
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(rx, rot, rz)); o = bpy.context.object; o.scale = (a, b, c); bpy.ops.object.transform_apply(location=False, rotation=False); return fin(o, col, min(bev, min(a, b, c) * .48), **k)


def cyl(x, y, z, r, h, col, ax='y', bev=.04, r2=None, n=48, rot=0, **k):
    e = {'y': (pi / 2, 0, 0), 'z': (0, 0, 0), 'x': (0, pi / 2, 0)}[ax]; bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z), rotation=(e[0], e[1] + rot, e[2])); return fin(bpy.context.object, col, bev, **k)


def ball(x, y, z, r, col, s=(1, 1, 1), rot=0, **k): bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, z), rotation=(0, rot, 0)); o = bpy.context.object; o.scale = s; return fin(o, col, **k)


def ring(x, y, z, R, r, col, ax='y', rot=0, **k): bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=64, minor_segments=20, location=(x, y, z), rotation={'y': (pi / 2, rot, 0), 'z': (0, 0, 0), 'x': (0, pi / 2, rot)}[ax]); return fin(bpy.context.object, col, **k)


def tube(P, r, col, close=False, smooth=True, **k):   # 沿著點走的圓管，P 是 (x, z) 或 (x, y, z)
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True; s = c.splines.new('BEZIER' if smooth else 'POLY'); P = [(p[0], 0, p[1]) if len(p) == 2 else p for p in P]
    if smooth:
        s.bezier_points.add(len(P) - 1)
        for b, p in zip(s.bezier_points, P): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    else:
        s.points.add(len(P) - 1)
        for b, p in zip(s.points, P): b.co = (*p, 1)
    s.use_cyclic_u = close; o = bpy.data.objects.new('t', c); S.collection.objects.link(o); fin(o, col, **k)
    for p in ([] if close else (P[0], P[-1])): ball(*p, r, col, **k)
    return o


def poly(P, col, d=.3, y=0, bev=.05, holes=(), smooth=False, **k):   # 正面看的形狀往後拉出厚度
    c = bpy.data.curves.new('p', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max(.001, d / 2 - bev); c.bevel_depth = bev; c.bevel_resolution = 4; c.resolution_u = 16
    for Q in (P, *holes):
        s = c.splines.new('BEZIER' if smooth else 'POLY'); s.use_cyclic_u = True
        if smooth:
            s.bezier_points.add(len(Q) - 1)
            for b, p in zip(s.bezier_points, Q): b.co = (*p, 0); b.handle_left_type = b.handle_right_type = 'AUTO'
        else:
            s.points.add(len(Q) - 1)
            for b, p in zip(s.points, Q): b.co = (*p, 0, 1)
    c.offset = -bev; o = bpy.data.objects.new('p', c); S.collection.objects.link(o); o.rotation_euler = (pi / 2, 0, 0); o.location = (0, y, 0); return fin(o, col, **k)


def disc(x, z, r, n=40, a0=0, a1=2 * pi): return [(x + r * math.cos(a0 + (a1 - a0) * i / n), z + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + (a1 - a0 < 6.2))]


def rrect(x, z, w, h, r=.12, n=6): return [(x + sx * (w / 2 - r) + r * math.cos(a0 + pi / 2 * i / n), z + sz * (h / 2 - r) + r * math.sin(a0 + pi / 2 * i / n)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 1.5 * pi)) for i in range(n + 1)]


def star(x, z, R, r, n=5, a=pi / 2): return [(x + q * math.cos(a + pi * i / n), z + q * math.sin(a + pi * i / n)) for i in range(2 * n) for q in ((R if i % 2 == 0 else r),)]


def text(s, x, z, h, col, y=-.2, d=.06, **k):
    c = bpy.data.curves.new('x', 'FONT'); c.body = s; c.size = h; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = d / 2; c.bevel_depth = .012; c.offset = .02; o = bpy.data.objects.new('x', c); S.collection.objects.link(o); o.rotation_euler = (pi / 2, 0, 0); o.location = (x, y, z); return fin(o, col, **k)


def lines(x, z, w, n, dz=.24, col=GRY, y=-.1, h=.07):
    for i in range(n): box(x - (w * .18 if i == n - 1 else 0), y, z - i * dz, w * (.64 if i == n - 1 else 1), .04, h, col, .02)


def sheet(w=1.25, h=1.65, col=WHT, x=0, z=0, y=0, fold=True):   # 白紙：後面墊一圈藍灰邊，放在白底上才看得出來
    a, b, f = w / 2, h / 2, .34; P = lambda g: [(x - a - g, z - b - g), (x + a + g, z - b - g), (x + a + g, z + b - f + g * .4), (x + a - f + g * .4, z + b + g), (x - a - g, z + b + g)] if fold else rrect(x, z, w + 2 * g, h + 2 * g, .1)
    poly(P(.07), '#7f9bd0', .1, y + .05, .03); poly(P(0), col, .1, y, .025)
    if fold: poly([(x + a - f, z + b - f), (x + a - .01, z + b - f), (x + a - f, z + b - .01)], '#a9bfe8', .1, y - .06, .02)


def warn(): poly([(-1, -.8), (1, -.8), (0, .95)], YEL, .42, 0, .14); poly([(-.13, .42), (.13, .42), (.08, -.2), (-.08, -.2)], INK, .1, -.24, .03); ball(0, -.25, -.45, .13, INK, (1, .5, 1))
def handset(c=RED): tube([(-.62, .55), (-.6, -.05), (-.1, -.6), (.55, -.62)], .2, c); box(-.42, 0, .66, .86, .5, .46, c, .18, -.95); box(.66, 0, -.42, .86, .5, .46, c, .18, -.62); [cyl(x, 0, z, .3, .16, '#7d1020', 'z', .05, rot=.785) for x, z in ((-.22, .48), (.48, -.22))]
def phone(): handset(RED)
def carsym(c=RED, taxi=0):
    poly([(-1, -.35), (-.95, .02), (-.62, .14), (-.36, .52), (.36, .52), (.68, .12), (.97, .02), (1, -.35)], c, .9, 0, .1); poly([(-.5, .13), (-.3, .41), (-.05, .41), (-.05, .13)], '#23345c', .1, -.45, .02, ro=.08); poly([(.05, .13), (.05, .41), (.3, .41), (.52, .13)], '#23345c', .1, -.45, .02, ro=.08)
    for x in (-.55, .55): cyl(x, -.42, -.38, .27, .2, '#1c1a22', bev=.06); cyl(x, -.53, -.38, .13, .06, SIL, metal=.9, ro=.25)
    ball(-.95, -.3, -.1, .09, CRM, em=.6)
    if taxi: box(0, 0, .66, .5, .3, .22, CRM, .05)
def bus(): box(0, 0, .08, 1.9, .8, 1.2, TEAL, .16); [box(x, -.41, .28, .44, .06, .42, '#23345c', .05, ro=.08) for x in (-.6, -.05, .5)]; box(0, -.41, -.12, 1.86, .05, .1, WHT, .02); [cyl(x, -.36, -.55, .24, .2, '#1c1a22', bev=.05) for x in (-.55, .55)]
def truck(): box(-.35, 0, .15, 1.25, .8, 1.05, ORG, .08); box(.62, 0, -.02, .62, .78, .72, WHT, .14); box(.72, -.38, .1, .34, .08, .28, '#23345c', .04, ro=.08); [cyl(x, -.36, -.5, .25, .2, '#1c1a22', bev=.05) for x in (-.5, .55)]
def cake():
    cyl(0, 0, -.42, .85, .72, '#f7b2c6', 'z', .1); cyl(0, 0, .02, .87, .22, WHT, 'z', .1); [ball(.8 * math.cos(a), .8 * math.sin(a), -.06, .13, WHT, (1, 1, 1.5)) for a in [i * pi / 7 for i in range(14)]]
    for x, c in ((-.42, SKY), (0, YEL), (.42, PUR)): cyl(x, -.2, .4, .075, .56, c, 'z', .02); ball(x, -.2, .8, .11, ORG, (1, 1, 1.6), em=1.5)
def pin(): ball(0, 0, .32, .6, RED); cyl(0, 0, -.42, .02, 1.05, RED, 'z', 0, r2=.53); ball(0, -.42, .38, .25, WHT)
def push(): cyl(.25, 0, .5, .42, .16, RED, 'z', .06, rot=.6); cyl(.08, 0, .22, .22, .5, RED, 'z', .05, r2=.3, rot=.6); cyl(-.06, 0, 0, .46, .14, RED, 'z', .05, rot=.6); tube([(-.1, -.08), (-.62, -.85)], .05, SIL, smooth=False, metal=.9)
def bag(): ball(0, 0, -.25, .78, '#c98a3e', (1, .8, .88)); cyl(0, 0, .5, .26, .3, '#c98a3e', 'z', .06, r2=.42); ring(0, 0, .4, .27, .075, RED, 'z'); text('$', 0, -.28, 1.05, CRM, -.66, .12)
def clip(): box(0, .05, -.05, 1.4, .14, 1.75, WOOD, .08); sheet(1.14, 1.42, WHT, 0, -.12, -.06, False); box(0, -.12, .78, .62, .2, .26, SIL, .07, metal=.8); lines(0, .3, .78, 4, .26, NAVY, -.13, .085)
def memo(): sheet(1.3, 1.7, WHT, -.12, 0, 0, False); lines(-.12, .5, .85, 4, .27, NAVY, -.07, .08); pencil(.42, -.1, .62)
def pencil(x=0, z=0, k=1.):
    t = -.6; d = Vector((math.sin(t + pi) , 0, math.cos(t + pi))); q = lambda s: (x - d.x * s * k, -.28, z - d.z * s * k)
    for s, h, r1, r2, c in ((0, 1.3, .17, .17, YEL), (.78, .26, .17, .17, PNK), (-.82, .34, .17, .03, SKIN)): p = q(s); cyl(*p, r1 * k, h * k, c, 'z', .02, n=24, r2=r2 * k, rot=t if s >= 0 else t + pi)
    p = q(-.95); ball(*p, .065 * k, INK)
def bars(): box(0, .1, -.84, 1.9, .5, .12, SIL, .04); [box(x, 0, -.78 + h / 2, .44, .44, h, c, .06) for x, h, c in ((-.6, .8, GRN), (0, 1.55, RED), (.6, 1.15, BLU))]
def rise(): sheet(1.8, 1.6, WHT, 0, 0, .1, False); [box(0, .04, z, 1.5, .03, .04, '#c4d3ee', .01) for z in (-.4, 0, .4)]; tube([(-.7, -.12, -.5), (-.28, -.12, -.02), (.08, -.12, -.22), (.5, -.12, .34)], .1, RED, smooth=False); poly([(.76, .66), (.22, .5), (.62, .06)], RED, .2, -.12, .03)
def idcard(): box(0, 0, 0, 1.9, .12, 1.3, SKY, .09); box(0, -.05, .53, 1.9, .06, .24, BLU, .03); cyl(-.48, -.1, .12, .2, .1, SKIN, bev=.04); poly(disc(-.48, -.45, .34, 20, 0, pi), NAVY, .1, -.1, .03); lines(.42, .12, .74, 3, .25, NAVY, -.08, .09)
def cal(c=RED, t='17'): box(0, 0, -.08, 1.65, .3, 1.6, WHT, .1); box(0, -.02, .6, 1.68, .32, .46, c, .1); text(t, 0, -.28, 1.05, INK, -.17); [cyl(x, -.05, .86, .07, .34, SIL, 'z', .03, metal=.9) for x in (-.45, .45)]
def cal2(): cal(BLU, '31')
def alarm(): cyl(0, 0, -.05, .78, .36, RED, bev=.08); cyl(0, -.17, -.05, .62, .06, WHT, bev=.02); tube([(0, -.24, -.05), (0, -.24, .36)], .05, INK, smooth=False); tube([(0, -.24, -.05), (.3, -.24, -.17)], .05, INK, smooth=False); [ball(x, 0, .72, .29, GOLD, (1, .8, .75), x * .9, metal=.8) for x in (-.52, .52)]; [tube([(x * .8, -.65), (x, -.92)], .09, INK, smooth=False) for x in (-.6, .6)]
def tower(c=SKY, w=1.05, h=1.8): box(0, 0, 0, w, .8, h, c, .05); [box(x * w, -.4, z, w * .2, .05, .2, CRM, .02, em=.35) for x in (-.28, 0, .28) for z in (.62, .27, -.08, -.43)]; box(0, -.4, -.78, .28, .06, .26, INK, .02)
def bldg(): tower('#4b86cf'); box(.72, .1, -.35, .5, .7, 1.1, '#8fb3dd', .05); [box(.76, -.27, z, .24, .05, .14, CRM, .02, em=.3) for z in (-.02, -.36)]
def factory(): poly([(-1, -.8), (1, -.8), (1, -.05), (.5, .3), (.5, -.05), (0, .3), (0, -.05), (-.48, .3), (-.48, -.8 + .75), (-1, -.05)], '#c2553f', .8, 0, .04); cyl(-.74, 0, .3, .17, .95, GRY, 'z', .03, r2=.14); box(-.74, 0, .6, .36, .36, .14, RED, .03); [box(x, -.4, -.42, .26, .05, .26, CRM, .02, em=.4) for x in (-.45, .05, .55)]; ball(-.5, 0, .9, .2, WHT); ball(-.25, 0, .98, .13, WHT)
def bank(): poly([(-1, .32), (1, .32), (0, .95)], '#d99a4a', .7, 0, .04); [cyl(x, -.1, -.2, .12, .9, CRM, 'z', .03) for x in (-.66, -.22, .22, .66)]; box(0, 0, -.76, 1.95, .8, .2, '#d8c49a', .04); box(0, 0, .24, 1.85, .72, .14, '#d8c49a', .03)
def city(): [box(x, 0, -.8 + h / 2, w, .5, h, c, .04) for x, w, h, c in ((-.68, .5, 1.0, PUR), (-.12, .52, 1.6, NAVY), (.5, .56, 1.2, '#a04a8a'))]; [box(x, -.26, z, .1, .04, .12, YEL, .01, em=.9) for x in (-.8, -.56, -.24, 0, .4, .6) for z in (-.5, -.2, .05)]; ball(.62, .3, .62, .34, ORG, em=.8)
def eye(): P = [(-1, 0), (-.55, .5), (0, .68), (.55, .5), (1, 0), (.55, -.5), (0, -.68), (-.55, -.5)]; poly([(x * 1.2, z * 1.26) for x, z in P], NAVY, .26, .1, .08, smooth=True); poly(P, WHT, .3, 0, .08, smooth=True); ball(0, -.12, 0, .42, BLU, (1, .5, 1)); ball(0, -.3, 0, .22, INK, (1, .4, 1)); ball(-.12, -.38, .13, .08, WHT, em=.8)
def glassy(): [cyl(0, 0, z, .72, .2, WOOD, 'z', .06) for z in (-.85, .85)]; [cyl(0, 0, s * .4, a, .72, '#bfe3f5', 'z', .02, r2=b, ro=.1) for s, a, b in ((1, .1, .58), (-1, .58, .1))]; cyl(0, -.04, .28, .08, .4, ORG, 'z', .02, r2=.42); ball(0, -.16, -.52, .47, ORG, (1, .9, .5)); [tube([(x, 0, -.8), (x, 0, .8)], .06, WOOD, smooth=False) for x in (-.62, .62)]
def shake(): box(-.72, 0, -.05, .5, .5, .62, NAVY, .1, -.25); box(.72, 0, -.05, .5, .5, .62, RED, .1, .25); box(-.16, 0, .02, .86, .42, .44, SKIN, .18, .12); box(.2, -.1, -.04, .8, .4, .4, '#d9935f', .17, -.12); [ball(-.2 + i * .19, -.26, -.24 - i * .012, .12, SKIN, (.8, 1, 1.25)) for i in range(4)]; ball(.02, -.2, .26, .14, SKIN, (1.6, 1, 1))
def cycle(c=BLU):
    for a in (0, pi): P = [(.62 * math.cos(a + t), .62 * math.sin(a + t)) for t in [.35 + 2.1 * i / 14 for i in range(15)]]; tube(P, .13, c); t = .35 + 2.1; e = Vector((.62 * math.cos(a + t), .62 * math.sin(a + t))); u = Vector((-math.sin(a + t), math.cos(a + t))); n = Vector((u.y, -u.x)); poly([tuple(e + u * .5), tuple(e + n * .34 - u * .02), tuple(e - n * .34 - u * .02)], c, .28, 0, .05)
def person(c=BLU): ball(0, 0, .45, .42, SKIN); ball(0, .06, .56, .43, BRN, (1.02, 1, .85)); poly([*disc(0, -.9, .84, 30, 0, pi)], c, .7, 0, .08)
def tie(): person(NAVY); poly([(-.1, -.1), (.1, -.1), (.13, -.6), (0, -.75), (-.13, -.6)], RED, .1, -.4, .02)
def crane(): box(-.3, 0, -.05, .24, .24, 1.6, YEL, .03); box(.1, 0, .72, 1.75, .22, .2, YEL, .04); box(-.66, 0, .5, .34, .34, .3, GRY, .04); tube([(.75, 0, .65), (.75, 0, .05)], .035, INK, smooth=False); box(.75, 0, -.12, .42, .4, .32, RED, .05); box(-.3, 0, -.86, .9, .6, .16, GRY, .04)
def bubble(c=SKY): poly(rrect(0, .15, 1.9, 1.25, .42), c, .4, 0, .12); poly([(-.55, -.35), (-.1, -.38), (-.62, -.88)], c, .34, 0, .06); [ball(x, -.22, .17, .14, WHT, (1, .6, 1)) for x in (-.48, 0, .48)]
def scale(): cyl(0, 0, .05, .07, 1.6, GOLD, 'z', .02, metal=.8); box(0, 0, .72, 1.6, .12, .12, GOLD, .05, metal=.8); ball(0, 0, .86, .13, GOLD, metal=.8); cyl(0, 0, -.82, .48, .16, GOLD, 'z', .05, metal=.8); [(tube([(s * .74 - .28, 0, -.1), (s * .74, 0, .68), (s * .74 + .28, 0, -.1)], .025, BRN, smooth=False), ball(s * .74, 0, -.12, .34, GOLD, (1, 1, .42), metal=.8)) for s in (-1, 1)]
def speak(): poly([(-.85, -.85), (-.85, .1), (-.55, .75), (-.02, .85), (.25, .5), (.26, .2), (.42, -.02), (.22, -.12), (.2, -.45), (-.12, -.5), (-.15, -.85)], NAVY, .5, 0, .1); [tube([(.55 * math.cos(a) * k + .28, .55 * math.sin(a) * k - .12) for a in (-.6, 0, .6)], .075, ORG) for k in (.55, 1., 1.42)]
def lens(): ring(-.18, 0, .2, .56, .13, NAVY, metal=.3); cyl(-.18, .02, .2, .52, .06, '#bfe6fb', ro=.08); tube([(.26, -.24), (.82, -.8)], .15, ORG, smooth=False); tube([(-.45, -.1, .35), (-.25, -.1, .52)], .04, WHT, smooth=False, em=.6)
def globe(): ball(0, 0, .02, .86, '#2f86e0'); [ball(x, y, z, r, GRN, s, a) for x, y, z, r, s, a in ((-.32, -.6, .32, .42, (1, .5, .75), .4), (.3, -.68, -.12, .38, (.7, .5, 1.1), -.3), (.42, -.5, .5, .24, (1.2, .5, .6), .3), (-.35, -.66, -.42, .24, (1, .5, .8), 0))]
def web(): ball(0, 0, 0, .84, '#2f86e0'); ring(0, 0, 0, .84, .045, WHT, 'z'); [ring(0, 0, z, .84 * math.cos(math.asin(z / .84)), .04, WHT, 'z') for z in (.45, -.45)]; [ring(0, 0, 0, .84, .045, WHT, 'x', a) for a in (0, 1.05, -1.05)]
def tag(): poly([(-.9, .1), (-.1, .9), (.75, .9), (.9, .75), (.9, -.1), (.1, -.9)], ORG, .26, 0, .07, holes=(disc(.55, .55, .15, 20)[::-1],)); ring(.55, -.13, .55, .17, .045, GOLD, metal=.8); tube([(-.42, -.18, .1), (.12, -.18, -.44)], .06, WHT, smooth=False)
def bell(): cyl(0, 0, .02, .66, 1.0, GOLD, 'z', .06, r2=.36, metal=.55); ball(0, 0, .5, .37, GOLD, metal=.55); cyl(0, 0, -.52, .82, .2, GOLD, 'z', .08, metal=.55); ball(0, 0, -.7, .2, ORG); ring(0, 0, .92, .11, .045, GOLD, metal=.55)
def desk(): cyl(0, 0, -.62, .92, .2, WOOD, 'z', .06); ball(0, 0, -.45, .78, GOLD, (1, 1, .95), metal=.7); cyl(0, 0, .38, .1, .22, GOLD, 'z', .03, metal=.7)
def cup(): cyl(0, 0, .36, .34, .95, GOLD, 'z', .05, r2=.64, metal=.6); [ring(s * .68, 0, .42, .28, .075, GOLD, metal=.6) for s in (-1, 1)]; cyl(0, 0, -.28, .11, .4, GOLD, 'z', .02, metal=.6); cyl(0, 0, -.52, .38, .14, GOLD, 'z', .04, metal=.6); box(0, 0, -.76, .95, .7, .34, NAVY, .05); poly(star(0, .42, .26, .11), WHT, .1, -.62, .02)
def cone(): box(0, .1, .1, 2, .24, .62, YEL, .06); [poly([(x - .22, -.2), (x + .02, -.2), (x + .3, .4), (x + .06, .4)], INK, .06, -.05, .015) for x in (-.68, -.1, .48)]; [box(x, .1, -.45, .16, .2, .9, GRY, .04) for x in (-.62, .62)]; [ball(x, .1, .58, .15, RED, em=.6) for x in (-.62, .62)]
def magnet(): tube([(-.52, .1), (-.5, -.2), (-.36, -.5), (0, -.68), (.36, -.5), (.5, -.2), (.52, .1)], .24, RED); [cyl(x, 0, .42, .245, .62, RED, 'z', .02) for x in (-.52, .52)]; [cyl(x, 0, .72, .25, .3, SIL, 'z', .04, metal=.7) for x in (-.52, .52)]
def book(c=BLU): poly([(-1, -.55), (-.02, -.72), (-.02, .55), (-1, .72)], c, .3, .12, .04); poly([(.02, -.72), (1, -.55), (1, .72), (.02, .55)], c, .3, .12, .04); poly([(-.9, -.42), (-.03, -.6), (-.03, .56), (-.9, .72)], WHT, .2, -.05, .03); poly([(.03, -.6), (.9, -.42), (.9, .72), (.03, .56)], WHT, .2, -.05, .03); [tube([(s * .2, -.17, z - .04), (s * .74, -.17, z + .07)], .035, GRY, smooth=False) for s in (-1, 1) for z in (.3, .05, -.2)]
def mail(): box(0, .06, 0, 1.98, .2, 1.38, '#7f9bd0', .08); box(0, 0, 0, 1.9, .24, 1.3, WHT, .08); poly([(-.93, .6), (.93, .6), (0, -.12)], '#dbe4f4', .1, -.13, .03); tube([(-.9, -.17, .58), (0, -.2, -.12), (.9, -.17, .58)], .045, RED, smooth=False)
def mic(): ball(.3, 0, .42, .42, SIL, metal=.7, ro=.45); ring(.18, 0, .27, .36, .07, INK, 'z'); cyl(-.25, 0, -.24, .13, 1.15, NAVY, 'z', .04, r2=.3, rot=.72); ball(-.62, 0, -.68, .13, NAVY)
def receipt(): poly([(-.62, .9), (.62, .9), (.62, -.75), (.41, -.92), (.2, -.75), (0, -.92), (-.2, -.75), (-.41, -.92), (-.62, -.75)], '#e3ecfb', .12, 0, .03); lines(0, .6, .8, 3, .26, GRY, -.08, .08); text('$', 0, -.38, .72, GRN, -.1)
def new(): box(0, 0, 0, 1.9, .4, 1.35, RED, .22); text('NEW', 0, -.02, .78, WHT, -.22)
def dividers(): box(0, .12, -.1, 1.8, .3, 1.35, GOLD, .08); [(box(x, .02 - i * .1, .1 - i * .22, 1.6, .08, 1.0, c, .05), box(x - .5 + i * .45, .02 - i * .1, .66 - i * .22, .42, .08, .22, c, .04)) for i, (x, c) in enumerate(((0, SKY), (0, PNK), (0, GRN)))]; box(0, -.28, -.45, 1.85, .2, .72, '#ffca4f', .08)
def folder(): box(-.45, .1, .42, .9, .3, .62, '#e79a16', .1); box(0, .1, -.05, 1.85, .28, 1.16, '#e79a16', .1); box(.05, -.02, .02, 1.6, .1, 1.1, WHT, .04); box(0, -.14, -.17, 1.9, .2, 1.04, '#ffc43a', .1)
def cards(): folder()
def paper(): sheet(1.7, 1.5, WHT, 0, 0, 0, False); box(0, -.08, .52, 1.4, .05, .22, INK, .02); box(-.36, -.08, -.08, .66, .05, .62, SKY, .03); lines(.42, .18, .6, 4, .22, GRY, -.08, .08)
def scroll(): box(0, 0, 0, 1.2, .12, 1.3, '#ffe3a6', .03); [cyl(0, -.04, z, .17, 1.5, '#e8c98e', 'x', .04) for z in (.68, -.68)]; lines(0, .32, .8, 3, .28, BRN, -.09, .08)
def umb(c=PUR, drops=True):
    ball(0, 0, .12, .92, c, (1, 1, .8)); bpy.ops.mesh.primitive_cube_add(size=4, location=(0, 0, -1.95)); k = bpy.context.object; k.hide_render = True; o = [q for q in S.objects if q.type == 'MESH' and q is not k][-1]; m = o.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = k
    tube([(0, .1), (0, -.62), (.12, -.82), (.32, -.72)], .055, WOOD); ball(0, 0, .88, .07, WOOD)
    if drops: [ball(x, -.2, z, .09, SKY, (1, 1, 1.5)) for x, z in ((-.7, -.35), (-.35, -.62), (.62, -.3))]
def umb2(): umb(PNK, False)
def compass(): cyl(0, 0, 0, .9, .3, GOLD, bev=.08, metal=.6); cyl(0, -.14, 0, .72, .06, WHT, bev=.02); poly([(.38, .5), (-.12, .1), (.12, -.1)], RED, .08, -.22, .015); poly([(-.38, -.5), (.12, -.1), (-.12, .1)], NAVY, .08, -.22, .015)
def case(): box(0, 0, -.1, 1.7, .6, 1.25, '#c8783a', .14); [box(x, -.02, -.1, .16, .62, 1.27, BRN, .03) for x in (-.5, .5)]; tube([(-.28, .52), (-.26, .76), (.26, .76), (.28, .52)], .075, BRN)
def robot(): box(0, 0, -.02, 1.5, .9, 1.2, SKY, .24); box(0, -.42, .02, 1.14, .1, .66, NAVY, .1); [ball(x, -.5, .08, .15, '#7ff3ff', (1, .5, 1), em=1.2) for x in (-.3, .3)]; tube([(0, .55), (0, .82)], .05, GRY, smooth=False); ball(0, 0, .88, .13, RED); [box(x, 0, 0, .18, .4, .44, GRY, .06) for x in (-.82, .82)]
def maps(): [poly([(x - .31, -.62 + d), (x + .31, -.62 - d), (x + .31, .62 - d), (x - .31, .62 + d)], c, .1, 0, .02) for x, d, c in ((-.62, .1, '#a9dba0'), (0, -.1, '#ffe7a8'), (.62, .1, '#a9d8f2'))]; tube([(-.7, -.1, -.3), (-.2, -.1, .05), (.25, -.1, -.15)], .05, ORG); ball(.45, -.2, .42, .24, RED); cyl(.45, -.2, .14, .02, .4, RED, 'z', 0, r2=.2)
def stop(): cyl(0, 0, 0, .88, .3, RED, bev=.08); box(0, -.16, 0, 1.15, .1, .3, WHT, .04)
def cross(): [box(0, 0, 0, 2.0, .34 + i * .03, .42, RED, .12, a) for i, a in enumerate((pi / 4, -pi / 4))]
def check(): box(0, .05, 0, 1.75, .3, 1.75, GRN, .3); tube([(-.45, -.2, 0), (-.12, -.2, -.36), (.5, -.2, .4)], .13, WHT, smooth=False)
def wrench(): poly([(-.95, -.62), (-.62, -.95), (.18, -.15), (.42, -.22), (.72, -.1), (.95, .2), (.98, .5), (.66, .22), (.36, .3), (.28, .64), (.56, .96), (.24, .94), (-.06, .72), (-.2, .42), (-.14, .18)], '#8fa3c4', .3, 0, .07, metal=.55); cyl(-.68, -.13, -.68, .12, .1, NAVY, bev=.02)
def micro(): box(0, 0, -.82, 1.3, .7, .2, NAVY, .06); tube([(.28, 0, -.75), (.62, 0, -.3), (.55, 0, .25), (.2, 0, .5)], .12, NAVY); cyl(0, 0, .3, .2, 1.05, WHT, 'z', .04, rot=-.5); cyl(-.3, 0, .85, .15, .22, INK, 'z', .03, rot=-.5); box(-.02, 0, -.35, .8, .5, .1, GRY, .03)
def lock(): box(0, 0, -.3, 1.3, .5, 1.05, GOLD, .14, metal=.35); tube([(-.4, .1), (-.4, .5), (-.22, .78), (.22, .78), (.4, .5), (.4, .1)], .12, SIL, metal=.8); cyl(0, -.26, -.22, .14, .06, INK, bev=.02); box(0, -.26, -.42, .1, .06, .3, INK, .02)
def parcel(): box(0, 0, -.05, 1.6, 1.1, 1.35, '#cf9553', .06); box(0, 0, -.05, .32, 1.12, 1.37, '#f1cf96', .02); box(.42, -.56, -.36, .4, .04, .3, WHT, .02)
def abacus(): box(0, 0, 0, 1.7, .3, 1.9, WHT, .16); box(0, -.13, .56, 1.3, .08, .42, '#9fd6b5', .05); [box(x, -.15, z, .32, .14, .26, ORG if x > .3 and z < -.4 else NAVY, .06) for x in (-.44, 0, .44) for z in (.1, -.26, -.62)]
def cash(): [box(0, 0, z, 1.85, .95, .2, '#4fae6b', .03) for z in (-.5, -.26, -.02)]; box(0, 0, -.2, .42, .97, .74, CRM, .02); cyl(.0, -.3, .45, .42, .16, GOLD, bev=.05, metal=.5); text('$', 0, .44, .6, WHT, -.4)
def sun(c=YEL): ball(0, 0, 0, .52, c, em=.35); [poly([(.66 * math.cos(a - .17), .66 * math.sin(a - .17)), (.98 * math.cos(a), .98 * math.sin(a)), (.66 * math.cos(a + .17), .66 * math.sin(a + .17))], ORG, .2, 0, .04, em=.15) for a in [i * pi / 4 for i in range(8)]]
def cloud(c=WHT, z=0): [ball(x, y, q + z, r, c, ro=.6) for x, y, q, r in ((-.5, 0, -.1, .42), (.05, 0, .16, .56), (.55, 0, -.08, .42), (0, -.1, -.2, .42))]
def cloudy(): cloud('#d3e2f7')
def rain(): cloud('#b9c6da', .25); [ball(x, -.1, z, .12, BLU, (.9, .9, 1.6), .25) for x, z in ((-.5, -.55), (0, -.68), (.5, -.55))]
def storm(): cloud('#8d95ad', .3); poly([(.12, .02), (-.36, -.5), (-.04, -.48), (-.2, -.98), (.36, -.32), (.04, -.34), (.3, .02)], YEL, .2, -.35, .03, em=.4)
def isle(): ball(0, 0, -.72, .9, '#f0cd8c', (1, .8, .3)); tube([(-.1, -.6), (0, -.1), (.12, .4)], .1, BRN); [tube([(.12, 0, .42), (.12 + .5 * math.cos(a), .1 * math.sin(a), .55 + .16 * math.sin(a * 2)), (.12 + .85 * math.cos(a), -.2 * math.sin(a), .22 + .3 * abs(math.sin(a)))], .1, GRN) for a in (.1, .8, 1.6, 2.4, 3.05)]
def flame(): poly([(0, .98), (.18, .5), (.62, .05), (.62, -.5), (.3, -.88), (-.3, -.88), (-.62, -.5), (-.55, .02), (-.3, .3), (-.2, .1)], ORG, .5, 0, .16, smooth=True, em=.35); poly([(.02, .2), (.32, -.25), (.26, -.66), (-.26, -.66), (-.32, -.3)], YEL, .3, -.2, .08, smooth=True, em=.7)
def goldstar(): poly(star(0, -.04, 1.0, .46), '#ffc02e', .42, 0, .14, metal=.1, ro=.2)
def pop(): cyl(-.4, 0, -.45, .06, 1.1, PUR, 'z', .03, r2=.5, rot=.75); [box(x, -.1, z, .2, .08, .2, c, .03, a) for x, z, c, a in ((.2, .75, RED, .3), (.75, .3, YEL, .8), (.68, .82, SKY, .2), (.3, .32, GRN, .6), (.9, -.15, PNK, .4), (-.15, .85, ORG, 1))]; tube([(.05, .1), (.3, .1), (.35, -.2), (.62, -.25)], .05, TEAL)
def chain():
    for x, z in ((-.36, -.36), (.36, .36)):
        u = [(x + a * .7071 - b * .7071, (0 if x < 0 else -.02), z + a * .7071 + b * .7071) for a, b in [(.32 + .24 * math.cos(t), .24 * math.sin(t)) for t in (-1.2, 0, 1.2)] + [(-.32 + .24 * math.cos(t), .24 * math.sin(t)) for t in (1.94, pi, 4.34)]]; tube(u, .12, SIL if x < 0 else SKY, True, metal=.6)
def snow(): [box(0, 0, 0, 1.9, .2, .17, '#8fd4fb', .07, a) for a in (0, pi / 3, -pi / 3)]; [box(.62 * math.cos(a) , 0, .62 * math.sin(a), .5, .2, .13, '#8fd4fb', .05, -a + pi / 2) for a in [i * pi / 3 for i in range(6)]]
def door(): box(0, .1, 0, 1.3, .3, 1.9, WHT, .05); box(0, -.05, -.03, 1.05, .16, 1.72, '#a8602f', .05); [box(0, -.14, z, .7, .05, .55, '#8a4a22', .04) for z in (.38, -.42)]; ball(.38, -.2, -.02, .1, GOLD, metal=.8)
def brain(): [ball(x, y, z, r, '#f08fa8', (1, .9, 1)) for x, y, z, r in ((-.4, 0, .2, .46), (.1, 0, .38, .48), (.52, 0, .1, .42), (-.55, 0, -.2, .36), (0, -.12, -.08, .48), (.42, 0, -.34, .34))]; [tube(P, .045, '#c44f70') for P in ([(-.6, -.42, .2), (-.3, -.48, .32), (-.12, -.5, .1)], [(.05, -.54, .42), (.3, -.5, .25), (.6, -.38, .3)], [(-.4, -.44, -.2), (0, -.6, -.22), (.3, -.5, -.1)])]
def cell(): box(0, 0, 0, 1.05, .2, 1.95, INK, .16); box(0, -.09, 0, .88, .05, 1.68, SKY, .08, em=.15); [box(x, -.13, z, .2, .04, .2, c, .05) for x, z, c in ((-.24, .5, RED), (.02, .5, YEL), (.28, .5, GRN), (-.24, .2, WHT), (.02, .2, PUR))]
def halt(): box(0, 0, 0, 1.75, .3, 1.75, BLU, .3); box(0, -.16, 0, .75, .1, .75, WHT, .08)
def rolo(): box(0, .1, -.62, 1.7, .8, .5, NAVY, .1); [box(0, .15 - i * .14, .2 - i * .1, 1.35, .05, 1.0, c, .06) for i, c in enumerate(('#d8e2f2', CRM, WHT))]; lines(0, .28, .85, 3, .22, NAVY, -.18, .08)
def fax(): box(0, 0, -.4, 1.8, .9, .75, SIL, .12); sheet(1.0, .95, WHT, 0, .4, .15, False); [box(.3 + i * .2, -.44, -.35 + j * .2, .12, .06, .12, NAVY, .02) for i in range(3) for j in range(2)]; box(-.55, -.3, -.02, .4, .5, .2, INK, .08)
def ship(): poly([(-1, -.2), (1, -.2), (.72, -.72), (-.78, -.72)], NAVY, .7, 0, .06); box(-.05, 0, -.02, 1.35, .55, .32, WHT, .06); box(-.1, 0, .26, .95, .45, .24, WHT, .05); [cyl(x, 0, .56, .13, .42, RED, 'z', .03) for x in (-.3, .15)]; [box(-.5 + i * .3, -.28, -.02, .14, .04, .12, BLU, .02) for i in range(4)]; ball(0, 0, -.85, .9, SKY, (1.1, .5, .16))
def bulb(): ball(0, 0, .25, .66, YEL, em=.6); cyl(0, 0, -.42, .3, .3, YEL, 'z', .05, r2=.46, em=.4); cyl(0, 0, -.7, .3, .32, SIL, 'z', .06, metal=.8)
def bento(): box(0, 0, -.3, 1.85, .9, .62, '#1f1a24', .1); box(0, 0, -.02, 1.75, .85, .1, RED, .04); ball(-.45, -.05, .1, .36, WHT, (1.1, 1, .7)); ball(-.45, -.2, .32, .1, RED); [ball(.25 + (i % 2) * .4, -.1, .12, .2, c) for i, c in enumerate((GRN, ORG))]; ball(.45, -.2, .32, .16, YEL)
def rocket():
    t = .7; u, n = Vector((math.sin(t), math.cos(t))), Vector((math.cos(t), -math.sin(t))); [poly([tuple(u * a + n * b * s) for a, b in ((-.02, .2), (-.38, .72), (-.78, .78), (-.55, .2))], RED, .16, .05, .04) for s in (-1, 1)]
    cyl(0, 0, 0, .34, 1.0, WHT, 'z', .05, rot=t); cyl(.515, 0, .612, .34, .6, RED, 'z', .02, r2=.03, rot=t); ball(.12, -.3, .14, .17, BLU); ball(-.52, 0, -.62, .24, ORG, (1, 1, 1.5), t, em=1)
def moon(): poly([(.35 + .9 * math.cos(a) - .28, .9 * math.sin(a)) for a in [.95 + (2 * pi - 1.9) * i / 30 for i in range(31)]] + [(.62 + .66 * math.cos(a) - .28 + .1, .66 * math.sin(a)) for a in [2 * pi - 1.35 - (2 * pi - 2.7) * i / 26 for i in range(27)]], YEL, .4, 0, .08, em=.25)
def ticket(): poly([(-1, -.52), (1, -.52), (1, -.16), *disc(1, 0, .16, 10, -pi / 2, -1.5 * pi), (1, .16), (1, .52), (-1, .52), (-1, .16), *disc(-1, 0, .16, 10, pi / 2, -pi / 2), (-1, -.16)], GOLD, .2, 0, .04); poly(star(-.22, 0, .34, .15), WHT, .1, -.12, .02); [box(.5, -.12, z, .05, .05, .13, WHT, .01) for z in (-.33, -.11, .11, .33)]
def camera(): box(0, 0, -.08, 1.85, .6, 1.2, INK, .16); box(-.05, 0, .58, .7, .5, .26, INK, .08); cyl(0, -.36, -.08, .46, .24, SIL, bev=.05, metal=.7); cyl(0, -.5, -.08, .33, .06, '#2b56b0', bev=.02, ro=.08); ball(-.12, -.52, .04, .07, WHT, em=.6); ball(.68, -.3, .32, .1, RED)
def write(): pencil(.1, .08, 1.15); tube([(-.85, 0, -.85), (-.45, 0, -.78), (-.1, 0, -.88), (.4, 0, -.8)], .06, BLU)
def dish(): sheet(1.3, 1.7); lines(0, .32, .85, 4, .26, NAVY, -.08, .085)


def scissors():
    for q in (-1, 1): ring(q * .42, 0, -.62, .3, .1, RED); poly([(q * .3, -.4), (q * .12, -.36), (-q * .5, .95), (-q * .36, 1.0)], SIL, .1, -.05 * q, .03, metal=.7, ro=.2)
    cyl(0, -.12, .1, .09, .12, NAVY, bev=.02)
def arrow(): poly([(-.9, .26), (.12, .26), (.12, .68), (.95, 0), (.12, -.68), (.12, -.26), (-.9, -.26)], BLU, .3, 0, .08)


def bird():
    ball(0, 0, -.12, .62, SKY, (1.15, .8, .78), .25); ball(.55, 0, .3, .4, SKY); ball(.1, -.12, -.3, .46, WHT, (1.1, .9, .62), .25)
    poly([(-.45, .1), (-1.05, .32), (-.98, -.02), (-1.1, -.3), (-.5, -.3)], BLU, .26, 0, .06)
    poly([(.28, .02), (.1, .55), (-.28, 1.0), (-.62, .98), (-.6, .5), (-.42, .05), (-.1, -.16)], BLU, .24, -.5, .09, smooth=True)
    cyl(1.0, 0, .26, .15, .34, ORG, 'x', .02, r2=.02); ball(.66, -.33, .4, .085, INK)


ICON = {0x1f426: bird, 0x2702: scissors, 0x27a1: arrow, 0x26a0: warn, 0x1f4de: phone, 0x1f697: carsym, 0x1f382: cake, 0x1f4cd: pin, 0x1f4b0: bag, 0x1f4cb: clip, 0x1f4dd: memo, 0x1f4ca: bars, 0x1faaa: idcard, 0x1f4c5: cal, 0x23f0: alarm, 0x1f3e2: bldg, 0x1f441: eye, 0x1f5d3: cal2, 0x23f3: glassy, 0x1f91d: shake, 0x1f501: cycle, 0x1f464: person, 0x1f4cc: push, 0x1f3d7: crane, 0x1f4ac: bubble, 0x1f3ed: factory, 0x2696: scale, 0x1f5e3: speak, 0x1f50e: lens, 0x1f50d: lens, 0x1f30f: globe, 0x1f310: web, 0x1f3f7: tag, 0x1f514: bell, 0x1f3c6: cup, 0x1f4c8: rise, 0x1f6a7: cone, 0x1f9f2: magnet, 0x1f4d6: book, 0x1f4c4: dish, 0x2709: mail, 0x1f3a4: mic, 0x1f9fe: receipt, 0x1f195: new, 0x1f5c2: dividers, 0x1f4c1: folder, 0x1f4c2: folder, 0x1f4f0: paper, 0x1f4dc: scroll, 0x2614: umb, 0x1f302: umb2, 0x1f9ed: compass, 0x1f9f3: case, 0x1f916: robot, 0x1f5fa: maps, 0x26d4: stop, 0x274c: cross, 0x2705: check, 0x1f527: wrench, 0x1f9d1: tie, 0x1f52c: micro, 0x1f307: city, 0x1f512: lock, 0x1f4e6: parcel, 0x1f9ee: abacus, 0x1f3db: bank, 0x1f4b5: cash, 0x2600: sun, 0x2601: cloudy, 0x1f327: rain, 0x26c8: storm, 0x1f3dd: isle, 0x1f525: flame, 0x2b50: goldstar, 0x1f389: pop, 0x1f517: chain, 0x2744: snow, 0x1f6aa: door, 0x1f6ce: desk, 0x1f9e0: brain, 0x1f4f1: cell, 0x23f9: halt, 0x1f4c7: rolo, 0x1f4e0: fax, 0x1f6f3: ship, 0x1f4a1: bulb, 0x1f69a: truck, 0x1f68c: bus, 0x1f695: lambda: carsym(YEL, 1), 0x1f371: bento, 0x1f680: rocket, 0x1f319: moon, 0x1f3ab: ticket, 0x1f4f7: camera, 0x270d: write}


def studio(n):
    S.render.engine = 'CYCLES'; S.cycles.samples = int(E('SPP', '40')); S.cycles.use_denoising = True; S.cycles.max_bounces = 5; S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = n; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'Standard'; S.render.use_persistent_data = False
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.86, .88, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .62
    for p, e, s, c in (((-3, -4, 5), 330, 2.6, (1, .95, .86)), ((4, -4, 1.5), 90, 3, (1, .82, .86)), ((1, 4, 4), 260, 2, (.86, .9, 1))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; l.color = c; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = p; o.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; d = Vector((.30, -1, .26)).normalized(); o.location = d * 12; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); return c, o


def fit(cam, o):   # 照實際看到的大小把鏡頭對滿
    dg = bpy.context.evaluated_depsgraph_get(); inv = o.matrix_world.inverted(); X, Z = [], []
    for q in S.objects:
        if q.type in ('MESH', 'CURVE', 'FONT') and not q.hide_render: e = q.evaluated_get(dg); m = e.to_mesh(); W = inv @ q.matrix_world; v = [W @ k.co for k in m.vertices]; X += [k.x for k in v]; Z += [k.y for k in v]; e.to_mesh_clear()
    cam.ortho_scale = max(max(X) - min(X), max(Z) - min(Z)) * 1.05; o.location += o.matrix_world.to_3x3() @ Vector(((max(X) + min(X)) / 2, (max(Z) + min(Z)) / 2, 0))


def main():
    n = int(E('SIZE', '192')); out = E('OUT'); os.makedirs(out, exist_ok=True); want = [int(v, 16) for v in E('ONLY', '').split(',') if v] or list(ICON); a, b = int(E('FROM', '0')), int(E('STEP', '1'))
    for c in want[a::b]:
        p = f'{out}/{c:x}.png'
        if os.path.exists(p) and not E('FORCE'): continue
        bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); globals()['S'] = bpy.context.scene; ICON[c](); cam, o = studio(n); bpy.context.view_layer.update(); fit(cam, o); S.render.filepath = p; bpy.ops.render.render(write_still=True)


if __name__ == "__main__": main()
