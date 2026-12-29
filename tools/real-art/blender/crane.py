"""
蓋樓的工地＋兩支塔吊（使用者 2026/12/29「趕快做塔吊」）：動臂式塔吊的造型照他拍的照片學，照片本身不進 repo。
全部程式建模。本月每多一場拜訪，樓就多一層（0～18 層，18＝月目標），塔吊跟著往上爬；一層一張去背的圖，網站疊在城市前面。
  TOD=day|dusk|night  LV=0,1,2…（逗號分開）  OUT=資料夾  SPP=取樣  SCALE=大小
輸出：<TOD>-<層>.png（去背）、site.json（吊鉤、警示燈、泛光在圖上的位置，三個時段共用）
"""
import bpy, os, math, random, json, time
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
E = os.environ.get
TOD = E('TOD', 'day'); LVS = [int(v) for v in E('LV', '9').split(',')]; OUT = E('OUT', '/tmp/cg/site'); SPP = int(E('SPP', '96')); SCALE = float(E('SCALE', '1'))
DAY, NIGHT = TOD == 'day', TOD == 'night'
W, H = int(640 * SCALE), int(700 * SCALE); FW = 114.0   # 畫面寬幾公尺
FH, TOPLV = 3.3, 18
os.makedirs(OUT, exist_ok=True)


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.denoising_prefilter = 'ACCURATE'; S.cycles.max_bounces = 5
    S.render.resolution_x = W; S.render.resolution_y = H; S.render.film_transparent = True; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = {'day': .1, 'dusk': .15, 'night': .6}[TOD]
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; g = t.nodes.new('ShaderNodeTexCoord'); x = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Generated'], x.inputs[0]); r = t.nodes.new('ShaderNodeValToRGB'); t.links.new(x.outputs[2], r.inputs[0]); a, b = r.color_ramp.elements
    a.color, b.color = {'day': ((.62, .74, .88, 1), (.10, .26, .62, 1)), 'dusk': ((.95, .50, .24, 1), (.20, .20, .34, 1)), 'night': ((.16, .13, .26, 1), (.01, .025, .10, 1))}[TOD]; b.position = .7
    t.links.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = {'day': .55, 'dusk': .42, 'night': .22}[TOD]
    l = bpy.data.lights.new('sun', 'SUN'); o = bpy.data.objects.new('sun', l); S.collection.objects.link(o)
    az, el, l.energy, l.color, l.angle = {'day': (-128, 40, 4.2, (1, .93, .82), .01), 'dusk': (58, 7, 3.0, (1, .50, .20), .02), 'night': (38, 24, .35, (1, .80, .55), .05)}[TOD]; az, el = math.radians(az), math.radians(el)
    o.rotation_euler = (-Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; D = 520; c.sensor_width = 36; c.lens = 36 * D / FW; c.clip_end = 5000; o.location = (0, -D, 4); o.rotation_euler = (math.radians(90), 0, 0)
    c.shift_y = (H / W) * .5 - (4 + 5.5) / FW   # 水線在圖底往上一點點
    bpy.context.view_layer.update(); return S


M = {}


def mat(n, col, rough=.55, metal=0, em=0, emc=None):
    if n in M: return M[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if em: b.inputs['Emission Color'].default_value = (*(emc or col), 1); b.inputs['Emission Strength'].default_value = em
    M[n] = m; return m


ROT = [0, 5, 9]   # 大樓跟塔吊斜一個角度，看得到兩面才立體；碼頭、圍籬不轉


def tf(p):
    a = math.radians(ROT[0]); x, y = p[0] - ROT[1], p[1] - ROT[2]; return (ROT[1] + x * math.cos(a) - y * math.sin(a), ROT[2] + x * math.sin(a) + y * math.cos(a), p[2])


class Mesh:   # 同一種材質的東西湊成一個
    all = {}
    def __init__(s, m): s.v, s.f, s.m = [], [], m
    @classmethod
    def of(c, m): return c.all.setdefault(m.name, c(m))


def box(m, x, y, z, w, d, h):   # 中心 x、y，底 z
    q = Mesh.of(m); i = len(q.v); a, b, c, e = x - w / 2, x + w / 2, y - d / 2, y + d / 2
    q.v += [tf(v) for v in ((a, c, z), (b, c, z), (b, e, z), (a, e, z), (a, c, z + h), (b, c, z + h), (b, e, z + h), (a, e, z + h))]; q.f += [tuple(i + k for k in f) for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0))]


def bar(m, p, q_, r):   # 兩點之間一根方管
    p, q_ = Vector(p), Vector(q_); d = (q_ - p); 
    if d.length < 1e-4: return
    d.normalize(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((0, 1, 0))).normalized() * r; w = d.cross(u).normalized() * r; q = Mesh.of(m); i = len(q.v)
    for e in (p, q_): q.v += [tf(e + u + w), tf(e - u + w), tf(e - u - w), tf(e + u - w)]
    q.f += [tuple(i + k for k in f) for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7))]


def lattice(m, p, q_, a, b, n, rc, rl, up):   # 桁架：四根主弦＋斜撐；a、b＝頭尾寬度
    p, q_, up = Vector(p), Vector(q_), Vector(up); d = (q_ - p).normalized(); u = d.cross(up).normalized(); w = u.cross(d).normalized()
    at = lambda k, s, t: p + (q_ - p) * k + (u * s + w * t) * (a + (b - a) * k) / 2
    for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1)): bar(m, at(0, s, t), at(1, s, t), rc)
    for i in range(n):
        k0, k1 = i / n, (i + 1) / n
        for (s, t), (s1, t1) in (((1, 1), (-1, 1)), ((-1, 1), (-1, -1)), ((-1, -1), (1, -1)), ((1, -1), (1, 1))):
            bar(m, at(k0, s, t), at(k1, s1, t1), rl) if i % 2 == 0 else bar(m, at(k0, s1, t1), at(k1, s, t), rl); bar(m, at(k1, s, t), at(k1, s1, t1), rl)


def crane(x, y, z0, zt, jib, ang, turn, main, cwm, info):
    """動臂式：格子塔身 → 迴轉平台 → A 字架、配重；吊臂斜斜往上，鋼索從 A 字架頂拉到臂頭"""
    dk = mat('steel', (.10, .10, .11), .5, .4); rl = mat('rail', (.62, .62, .60), .5); st = mat('cable', (.05, .05, .055), .5); y2 = mat('hook', (.95, .56, .05), .5)
    lattice(main, (x, y, z0), (x, y, zt), 3.0, 3.0, max(3, round((zt - z0) / 3.1)), .26, .13, (0, 1, 0))
    t = math.radians(turn - ROT[0]); f = Vector((math.cos(t), math.sin(t), 0)); s = Vector((-f.y, f.x, 0)); o = Vector((x, y, zt)); U = Vector((0, 0, 1)); P = lambda a, b, c: o + f * a + s * b + U * c
    box(main, x, y, zt, 4.2, 4.2, 1.0); box(rl, x, y, zt + .2, 5.6, 5.6, .16); lattice(rl, P(-2.8, -2.8, 1.2), P(2.8, -2.8, 1.2), .12, .12, 2, .05, .04, U)
    for a in range(-9, 4): bar(main, P(a, -1.5, 1.8), P(a + 1, -1.5, 1.8), .55); bar(main, P(a, 1.5, 1.8), P(a + 1, 1.5, 1.8), .55)   # 平台兩根大樑
    for a in range(-9, 4, 2): bar(rl, P(a, -2.3, 2.2), P(a, -2.3, 3.5), .05); bar(rl, P(a, -2.3, 3.5), P(min(a + 2, 4), -2.3, 3.5), .05)
    for b in (-1.5, 1.5):   # 配重
        for k in range(3): bar(cwm, P(-9.6 + k * 1.15, b - .9, 2.0), P(-9.6 + k * 1.15, b + .9, 2.0), 1.05 if k < 2 else .8)
    bar(dk, P(-5.6, 0, 3.2), P(-3.4, 0, 3.2), 1.0); bar(dk, P(-2.6, -1.1, 3.1), P(-1.6, 1.1, 3.1), .7)   # 捲揚機
    bar(mat('cab', (.75, .78, .78), .25), P(2.0, -2.6, 2.6), P(3.6, -2.6, 2.6), 1.0); bar(mat('cabg', (.03, .05, .07), .08), P(3.5, -2.6, 2.8), P(3.75, -2.6, 2.8), .8)
    top = P(-3.4, 0, 14.0)   # A 字架
    for b in (-1.4, 1.4):
        bar(main, P(2.4, b, 2.2), top + s * b * .5, .30); bar(main, P(-7.0, b, 2.2), top + s * b * .5, .26)
        for k in range(1, 6): bar(main, P(2.4, b, 2.2).lerp(top + s * b * .5, k / 6), P(-7.0, b, 2.2).lerp(top + s * b * .5, k / 6), .10)
    for k in range(1, 6): bar(main, P(2.4, -1.4, 2.2).lerp(top - s * .7, k / 6), P(2.4, 1.4, 2.2).lerp(top + s * .7, k / 6), .10)
    box(rl, top.x, top.y, top.z, 2.6, 2.6, .2); [bar(rl, top + Vector((a, -1.2, 0)), top + Vector((a, -1.2, 1.3)), .06) for a in (-1.2, 0, 1.2)]; bar(rl, top + Vector((-1.2, -1.2, 1.3)), top + Vector((1.2, -1.2, 1.3)), .06)
    a = math.radians(ang); root = P(2.8, 0, 2.4); tip = root + (f * math.cos(a) + U * math.sin(a)) * jib; up = (U * math.cos(a) - f * math.sin(a))
    k1, k2 = root.lerp(tip, .12), root.lerp(tip, .9); lattice(main, root, k1, .9, 2.2, 2, .18, .09, up); lattice(main, k1, k2, 2.2, 2.2, round(jib * .78 / 2.3), .19, .095, up); lattice(main, k2, tip, 2.2, .8, 2, .18, .09, up); bar(dk, tip - f * .6, tip + f * .7, .55)
    for b in (-.5, .5): bar(st, top + s * b, tip + up * .9 + s * b * .8, .085); bar(st, top + s * b, P(-7.4, b, 2.4), .08)
    mid = top.lerp(tip + up * .9, .32); bar(y2, mid - (tip - top).normalized() * .7, mid + (tip - top).normalized() * .7, .42)
    if not DAY: 
        for p in (tip + U * .9, top + U * 1.6): ball(mat('red', (.5, .02, .01), .4, 0, 2.2, (1, .02, .008)), p, .42)
        if NIGHT:   # 臂上一串工作燈
            for k in range(1, 7): ball(mat('bulb', (1, .8, .5), .4, 0, 5, (1, .62, .26)), root.lerp(tip, k / 7.5) - up * 1.3, .22)
    h = tip + f * .55; info['hook'].append(uv(h)); info['bcn'] += [uv(tip + U * .9), uv(top + U * 1.6)]


def ball(m, p, r): bar(m, p - Vector((0, 0, r)), p + Vector((0, 0, r)), r)


def blob(m, p, r):
    q = Mesh.of(m); i = len(q.v); q.v += [(p[0] + r * math.cos(k * math.pi / 3) * e, p[1] + r * math.sin(k * math.pi / 3) * e, p[2] + z * r) for z, e in ((-.8, .5), (0, 1), (.8, .5)) for k in range(6)]
    for z in (0, 6): q.f += [(i + z + k, i + z + (k + 1) % 6, i + z + 6 + (k + 1) % 6, i + z + 6 + k) for k in range(6)]
    q.f.append(tuple(i + 12 + k for k in range(6)))


def uv(p):
    v = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, Vector(tf(p))); return [round(v.x, 4), round(1 - v.y, 4)]


def lamp(p, to, e, size=1.2, col=(1, .86, .66), ang=70):
    l = bpy.data.lights.new('l', 'SPOT'); l.energy = e; l.color = col; l.spot_size = math.radians(ang); l.spot_blend = 1; l.shadow_soft_size = size; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()


def build(lv):
    global M; M = {}; Mesh.all = {}; ROT[0] = 0; S = scene(); R = random.Random(4); info = {'hook': [], 'bcn': []}
    conc = mat('conc', (.42, .41, .39), .85); rust = mat('rust', (.27, .045, .028), .6); org = mat('orange', (.55, .14, .02), .6); slab = mat('slab', (.36, .36, .35), .8); green = mat('hoard', (.03, .16, .10), .5); net = mat('net', (.05, .26, .16), .9); yel = mat('yel', (.85, .55, .05), .6); wht = mat('wht', (.70, .70, .68), .6); dirt = mat('dirt', (.24, .19, .14), .95); rock = mat('rock', (.21, .20, .19), .9); leaf = mat('leaf', (.05, .13, .035), .8)
    glass = mat('glass', (.10, .22, .30), .06, .85); glass2 = mat('glass2', (.16, .30, .38), .10, .8); mull = mat('mull', (.55, .57, .58), .4, .5); lit = mat('lit', (.10, .06, .03), .3, 0, .42 if NIGHT else .5, (1, .47, .13)) if not DAY else glass2; lit2 = mat('lit2', (.10, .06, .03), .3, 0, .16 if NIGHT else .2, (1, .55, .22)) if not DAY else glass2
    # 碼頭：混凝土岸壁＋一圈消波石＋工地
    box(conc, 0, 6, -3, 104, 46, 4.2); box(dirt, 0, 6, 1.2, 101, 43, .25); box(mat('fend', (.03, .03, .03), .9), 0, -17.2, -.6, 104, .5, .7)
    for i in range(190): x = R.uniform(-54, 54); s = R.uniform(.8, 1.9); ed = max(0, abs(x) - 51); box(rock, x, -17.8 - R.uniform(0, 2.2), -2.2, s * 1.4, s * 1.3, 2.2 + R.uniform(-.2, 1.5) - ed * .3)
    z = 1.4
    for i in range(44): x = -48 + i * 2.2; box(green, x, -14.6, z, 2.12, .15, 3.0 + .06 * (i % 2))   # 綠色圍籬
    box(wht, 0, -14.75, z + 3.0, 97, .12, .18)
    for i in range(6): p = (-46 + i * 18.4, -14.8, z + 3.3); ball(mat('red', (.6, .03, .02), .4, 0, 0 if DAY else 2.2, (1, .02, .008)), Vector(p), .30); info['bcn'].append(uv(p)) if i % 2 else None
    for i, (x, c) in enumerate(((36, wht), (43, mat('blue', (.06, .18, .36), .6)), (36, mat('sand', (.55, .47, .33), .6)))): box(c, x, 2, z + (3 if i == 2 else 0), 6.4, 3, 2.9); box(mat('win', (.05, .06, .08), .2) if DAY else lit, x, .45, z + 1.1 + (3 if i == 2 else 0), 3.4, .1, 1.0)   # 工務所
    for i in range(7): bar(rust, (28 + i * .5, -8, z + .4), (28 + i * .5, 4, z + .4), .22)
    for i in range(3): box(org, -44 + i * .3, 0, z + i * .7, 9, 5, .5)   # 鋼材堆
    for x, s in ((-49, 1.1), (-46.5, .8), (48.5, 1.2), (46, .8)):
        bar(mat('trunk', (.12, .08, .05), .9), (x, 10, z), (x, 10, z + 3 * s), .2)
        for k in range(26): a, b = R.uniform(0, 6.3), R.uniform(0, 1.7) * s; blob(leaf, (x + b * math.cos(a), 10 + b * math.sin(a), z + 3.4 * s + R.uniform(-.8, 1.8) * s), .62 * s)
    # 大樓：柱距 7 公尺，寬五跨、深三跨；下面的樓層先包玻璃，上面三四層還是鋼構、掛網
    ROT[0] = -27
    cx, cy, nx, ny, g = 5, 9, 5, 3, 7.0; bw, bd = nx * g, ny * g; X = lambda i: cx - bw / 2 + i * g; Y = lambda j: cy - bd / 2 + j * g; top = z + lv * FH; done = lv >= TOPLV; gl = lv if done else max(0, lv - 4)
    box(conc, cx, cy, z, bw + 3, bd + 3, .5)
    for f in range(lv):
        z0 = z + f * FH; box(slab, cx, cy, z0 + FH - .35, bw + .7, bd + .7, .35)
        if f < gl:   # 玻璃帷幕
            for i in range(nx * 3):
                q = R.random(); m_ = lit if (not DAY and q < (.20 if NIGHT else .07)) else lit2 if (not DAY and q < (.36 if NIGHT else .14)) else glass if q < .8 else glass2; box(m_, X(0) + (i + .5) * g / 3, Y(0) - .5, z0 + .2, g / 3 - .16, .12, FH - .55); box(mull, X(0) + i * g / 3, Y(0) - .62, z0, .16, .2, FH)
            for j in range(ny * 3):
                for sx in (-1, 1): box(glass, cx + sx * (bw / 2 + .5), Y(0) + (j + .5) * g / 3, z0 + .2, .12, g / 3 - .16, FH - .55)
            box(mull, X(nx), Y(0) - .62, z0, .16, .2, FH); box(mull, cx, Y(0) - .66, z0 - .3, bw + 1.2, .3, .42)
        else:
            c = org if (f + lv) % 5 == 0 else rust
            for i in range(nx + 1):
                for j in range(ny + 1): box(rust, X(i), Y(j), z0, .85, .85, FH)
            for j in range(ny + 1): box(c, cx, Y(j), z0 + FH - 1.05, bw, .4, .72)
            for i in range(nx + 1): box(rust, X(i), cy, z0 + FH - 1.05, .4, bd, .72)
            box(conc, cx + 3, cy + 2, z0, 9, 7, FH)   # 核心筒
            for i in range(nx):   # 斜撐、護欄、安全網
                if (i + f) % 4 == 1: bar(rust, (X(i), Y(0), z0), (X(i + 1), Y(0), z0 + FH - .8), .16)
                if f < lv - 1 and R.random() < .42: box(net, X(i) + g / 2, Y(0) - .55, z0 + .1, g - .3, .06, FH * R.uniform(.45, .8))
            for k in (.6, 1.15): bar(yel, (X(0) - .4, Y(0) - .5, z0 + k), (X(nx) + .4, Y(0) - .5, z0 + k), .06)
            if not DAY: [ball(mat('bulb', (1, .8, .5), .4, 0, 5, (1, .62, .26)), Vector((X(i) + g / 2, Y(0) + 1.4, z0 + FH - 1.5)), .20) for i in range(nx) if (i + f) % 2 == 0]
    if not done:   # 最上面先立起來的柱子跟幾根樑
        for i in range(nx + 1):
            for j in range(ny + 1):
                q = R.random()
                if q < (.92 if lv else .55): box(rust if q > .2 else org, X(i), Y(j), top, .85, .85, FH * (1.35 if q < .5 else .9))
        box(rust, (X(1) + X(3)) / 2, Y(0), top + FH * .72, g * 2, .4, .7); box(conc, cx + 3, cy + 2, top, 9, 7, FH * (.9 if lv else .3))
    else:   # 完工：頂樓的機房、女兒牆、頂上一圈燈
        box(mull, cx, cy, top, bw + 1, bd + 1, .9); box(slab, cx + 3, cy + 2, top, 15, 10, 4.6); box(mull, cx + 3, cy + 2, top + 4.6, 16, 11, .4)
        if not DAY: box(mat('crown', (1, .8, .5), .4, 0, .8, (1, .50, .16)), cx, Y(0) - .75, top + .2, bw + 1, .1, .5)
    if lv > 1:   # 施工電梯
        ex = X(nx) + 2.6; lattice(yel, (ex, Y(0) + 2, z), (ex, Y(0) + 2, top + 2), 1.1, 1.1, max(2, lv * 2), .08, .05, (0, 1, 0)); box(org, ex + 1.4, Y(0) + 2, z + (lv * .55) * FH, 1.6, 2.4, 2.7); [bar(yel, (X(nx), Y(0) + 2, z + k * FH), (ex, Y(0) + 2, z + k * FH), .08) for k in range(2, lv, 3)]
    # 兩支塔吊：亮綠的站在樓旁邊，深藍的站在樓裡面往上爬
    gz = max(24, top - z + 14) + z; gm = mat('cgreen', (.02, .34, .06), .4); nm = mat('cnavy', (.045, .065, .14) if DAY else (.07, .09, .17), .4)
    crane(-22, 8, z, gz, 40, 60, 176, gm, gm, info)
    for k in range(4, lv, 5): bar(gm, (-20.5, 8, z + k * FH), (X(0), 8, z + k * FH), .2)   # 附牆
    bz = max(19, top - z + 9) + z; crane(15, 13, z if lv < 2 else top - FH, bz, 36, 38, 8, nm, mat('cw', (.80, .50, .07), .6), info)
    for m, q in Mesh.all.items():
        me = bpy.data.meshes.new(m); me.from_pydata(q.v, [], q.f); o = bpy.data.objects.new(m, me); S.collection.objects.link(o); me.materials.append(q.m)
    ROT[0] = 0
    if NIGHT:   # 泛光燈：地上打上去、塔吊平台打下來
        lamp((-34, -24, 5), (-20, 8, gz + 8), 0.9e5, ang=62); lamp((26, -24, 5), (14, 10, bz + 8), 0.8e5, ang=62); lamp((4, -46, 3), (5, 0, top * .8 + 4), 0.32e5, 3, ang=120); lamp((-22, -2, gz), (4, -4, top - 2), 2.5e4, ang=90); lamp((0, -60, 8), (0, -14, 2), 0.9e4, ang=130)
    elif not DAY: l = bpy.data.lights.new('f', 'SUN'); l.energy = .55; l.color = (.80, .62, .72); l.angle = 1; o = bpy.data.objects.new('f', l); S.collection.objects.link(o); o.visible_glossy = False; o.rotation_euler = (math.radians(62), 0, math.radians(-30))
    info['top'] = min(v[1] for v in info['bcn']); info['base'] = uv((0, -18, 0))[1]; info['pier'] = [uv((-53, -18, 0))[0], uv((53, -18, 0))[0]]
    return S, info


J = {}
for lv in LVS:
    t = time.time(); S, J[lv] = build(lv)
    if not E('INFO'): S.render.filepath = os.path.join(OUT, f'{TOD}-{lv}.png'); bpy.ops.render.render(write_still=True); print('RENDER', TOD, lv, round(time.time() - t, 1), flush=True)
if E('INFO'): json.dump(J, open(os.path.join(OUT, 'site.json'), 'w'))
