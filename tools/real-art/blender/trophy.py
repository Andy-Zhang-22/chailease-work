"""
每月一座獎盃與展示櫃（使用者 2026/12/28 選「做」）。
  WHAT=cup TIER=crystal|gold|silver|bronze TURN=24 FROM=0 SPP=48 SIZE=480x640 OUT=資料夾 python trophy.py  → <TIER>-00.png…（轉一圈，透明底）
  WHAT=case SIZE=1200x900 OUT=資料夾 python trophy.py  → case.png（空的展示櫃，三層四格）＋ case.json（每一格的位置）
牌子上的月份由網頁疊字（跟著角度一起轉）。
"""
import os, sys, math, random, json, time
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'icons.py'), encoding='utf8').read().split('def studio(n):')[0])
CONC, STEEL, DIRT, ASPH, ROOF = '#b9b4ab', '#8f98a3', '#a98660', '#5c5e66', '#6f7f92'
_k = {}


def P(c, ro=.8, metal=0., bump=0., scale=8., rib=0., em=0., vary=.25):   # 建材：深淺不勻、顆粒、浪板的直紋
    k = (c, ro, metal, bump, scale, rib, em, vary)
    if k in _k: return _k[k]
    m = bpy.data.materials.new('p'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = metal; tc = t.nodes.new('ShaderNodeTexCoord').outputs['Object']; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .65; t.links.new(tc, n.inputs['Vector'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - vary; r.inputs[4].default_value = 1 + vary * .6; t.links.new(n.outputs[0], r.inputs[0]); x = t.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs[0].default_value = lin(c); t.links.new(r.outputs[0], x.inputs['Scale']); t.links.new(x.outputs[0], b.inputs['Base Color'])
    if bump or rib:
        h = n.outputs[0]
        if rib: s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(tc, s.inputs[0]); a = t.nodes.new('ShaderNodeMath'); a.operation = 'ADD'; t.links.new(s.outputs[0], a.inputs[0]); t.links.new(s.outputs[1], a.inputs[1]); q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = rib; t.links.new(a.outputs[0], q.inputs[0]); w = t.nodes.new('ShaderNodeMath'); w.operation = 'SINE'; t.links.new(q.outputs[0], w.inputs[0]); h = w.outputs[0]
        u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .5 if rib else bump; u.inputs['Distance'].default_value = .012 if rib else .03; t.links.new(h, u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    if em: b.inputs['Emission Color'].default_value = (*lin(c), 1); b.inputs['Emission Strength'].default_value = em
    _k[k] = m; return m


def shape(vs, fs, m):
    me = bpy.data.meshes.new('q'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('q', me); S.collection.objects.link(o); me.materials.append(m); return o


TIER = E('TIER', 'gold'); W, H = [int(v) for v in E('SIZE', '480x640').split('x')]
MET = {'gold': ('#ffc65a', .15), 'silver': ('#e4e8ee', .14), 'bronze': ('#c9763f', .22), 'crystal': ('#ffc65a', .15)}


def metal(c, ro, brush=0.):
    m = M(c, ro, 1.); 
    if brush and not m.node_tree.nodes.get('br'):
        t = m.node_tree; b = t.nodes['Principled BSDF']; n = t.nodes.new('ShaderNodeTexNoise'); n.name = 'br'; n.inputs['Scale'].default_value = 34; n.inputs['Detail'].default_value = 6; r = t.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value = ro * .7; r.inputs[4].default_value = ro * 1.5; t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Roughness'])
    return m


def lathe(P, m, n=128, sub=6, flute=0, f0=0, f1=9):   # 車出來的：P 是 (半徑, 高度)；flute＝杯身一條一條的凹槽
    Q = []
    for i in range(len(P) - 1):   # Catmull-Rom
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for s in range(sub):
            t = s / sub; Q.append(tuple(.5 * ((2 * b[k]) + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    Q.append(P[-1]); vs, fs = [], []
    for r, z in Q:
        e = max(0, min(1, (z - f0) * 7, (f1 - z) * 7)) if flute else 0
        for j in range(n): a = 2 * pi * j / n; k = 1 - e * .045 * (.5 + .5 * math.cos(a * flute)) if flute else 1; vs.append((max(1e-4, r) * k * math.cos(a), max(1e-4, r) * k * math.sin(a), z))
    for i in range(len(Q) - 1):
        for j in range(n): fs.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    o = shape(vs, fs, m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o


def marble():
    m = P('#3a2a55', .12, vary=0); t = m.node_tree; b = t.nodes['Principled BSDF']
    if t.nodes.get('vein'): return m
    tc = t.nodes.new('ShaderNodeTexCoord'); w = t.nodes.new('ShaderNodeTexNoise'); w.name = 'vein'; w.inputs['Scale'].default_value = 1.1; w.inputs['Detail'].default_value = 5; w.inputs['Roughness'].default_value = .5; w.inputs['Distortion'].default_value = 1.1; t.links.new(tc.outputs['Object'], w.inputs['Vector']); r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .492; e[0].color = (*lin('#33234f'), 1); e[1].position = .508; e[1].color = (*lin('#2a1c44'), 1); q = e.new(.5); q.color = (*lin('#c9a878'), 1); t.links.new(w.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color']); b.inputs['Coat Weight'].default_value = 1; return m


def cup():
    c, ro = MET[TIER]; g = metal(c, ro, 1); g2 = metal(c, ro * 1.9)
    st = marble(); box(0, 0, .13, 1.30, 1.30, .26, st, .05); box(0, 0, .30, 1.12, 1.12, .10, st, .04); box(0, 0, .36, .98, .98, .03, g2, .01)
    box(0, -.655, .135, .74, .02, .15, g2, .012); [ball(x, -.668, .135, .012, g) for x in (-.34, .34)]   # 前面的牌子，月份疊在這裡
    lathe([(.0, .37), (.40, .37), (.42, .40), (.36, .45), (.22, .50), (.12, .58), (.085, .68), (.10, .76), (.16, .80), (.17, .83), (.10, .87), (.085, .94), (.14, 1.0), (.0, 1.02)], g)
    bowl = [(.05, .99), (.18, 1.0), (.34, 1.07), (.47, 1.22), (.53, 1.42), (.545, 1.62), (.57, 1.80), (.63, 1.93), (.655, 1.95), (.64, 1.965), (.60, 1.94), (.54, 1.80), (.51, 1.62), (.49, 1.42), (.42, 1.24), (.28, 1.12), (.0, 1.08)]
    if TIER == 'crystal':
        m = M('#dff4ff', .02, glass=1.); m.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.5; lathe(bowl, m, 48, 6, 24, 1.05, 1.80); ring(0, 0, 1.955, .645, .018, g2, 'z')
    else: lathe(bowl, g, 192, 6, 24, 1.03, 1.52)
    ring(0, 0, 1.56, .552, .022, g2, 'z'); ring(0, 0, 1.76, .568, .014, g2, 'z')
    for s in (-1, 1):   # 兩邊的把手：往外捲
        tube([(s * .50, 0, 1.24), (s * .66, 0, 1.22), (s * .86, 0, 1.36), (s * .92, 0, 1.60), (s * .82, 0, 1.80), (s * .68, 0, 1.82), (s * .60, 0, 1.76)], .040, g); tube([(s * .86, 0, 1.38), (s * .98, 0, 1.33), (s * 1.0, 0, 1.44), (s * .94, 0, 1.46)], .022, g)
    # 杯身正面：太陽從海面升起的浮雕（跟系統同一個意象）
    R0 = .565; q = lambda x, z, d=0.: ((R0 + d) * math.sin(x / R0), -(R0 + d) * math.cos(x / R0), z)
    vs = [q(0, 1.655)] ; N = 40; sun = [q(.085 * math.cos(pi * i / N), 1.625 + .085 * math.sin(pi * i / N), .012) for i in range(N + 1)]; shape([q(0, 1.625, .03)] + sun, [(0, i + 1, i + 2) for i in range(N)], g2)
    for i in range(9): a = pi * (i + .5) / 9; tube([q(.108 * math.cos(a), 1.625 + .108 * math.sin(a), .008), q(.16 * math.cos(a), 1.625 + .125 * math.sin(a), .008)], .006, g2, smooth=False)
    for k in range(2): tube([q(-.24 + i * .02, 1.605 - k * .026 + .007 * math.sin(i * 1.3 + k), .008) for i in range(25)], .006, g2)


def studio(strength=1.):
    S.render.engine = 'CYCLES'; S.cycles.samples = int(E('SPP', '48')); S.cycles.use_denoising = True; S.cycles.max_bounces = 10; S.render.resolution_x, S.render.resolution_y = W, H; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
    wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; t = wd.node_tree; b = t.nodes['Background']; tc = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .30; e[0].color = (.52, .36, .30, 1); e[1].position = .85; e[1].color = (.55, .62, .85, 1); q = e.new(.52); q.color = (.95, .66, .50, 1); mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; t.links.new(tc.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs[2], mr.inputs[0]); t.links.new(mr.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = .55 * strength
    def area(p, to, sz, e_, c): l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = sz; l.energy = e_ * strength; l.color = c; o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    area((-1.0, -5.5, 5.0), (0, 0, 1.2), (3.6, 2.4), 260, (1, .97, .94)); area((-3.2, -3.0, 3.6), (0, 0, 1), (1.2, 3.4), 330, (1, .95, .88)); area((3.4, -1.6, 2.2), (0, 0, 1.1), (.7, 3.2), 200, (1, .80, .62)); area((.4, 3.2, 3.6), (0, 0, 1.2), (3.2, 1.0), 260, (.80, .86, 1)); area((0, -4.4, .5), (0, 0, 1), (3.4, .5), 60, (1, .9, .8))


def cam(loc, to, lens): c = bpy.data.cameras.new('c'); c.lens = lens; c.sensor_fit = 'VERTICAL'; c.sensor_height = 24; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


CW, CH, CD, COLS, ROWS = 7.6, 8.4, 2.0, 4, 3


def case():   # 展示櫃：胡桃木框、暖白內裡、玻璃層板、每層上緣一條燈；三層四格＝十二個月
    global S
    wood = P('#7a4a2c', .34, bump=.12, scale=5., vary=.5); inn = P('#f1dccb', .75, vary=.08); br = metal('#ffc65a', .22); gl = M('#eaf7ff', .03, glass=1.)
    X, Z, T = CW / 2, CH, .22
    box(0, CD / 2 + .06, Z / 2, CW, .10, Z, inn, .01)
    for s in (-1, 1): box(s * (X + T / 2), 0, Z / 2, T, CD + .2, Z + 2 * T, wood, .04); box(s * (X - .012), -CD / 2 - .02, Z / 2, .03, .05, Z, br, .008)
    box(0, 0, Z + T / 2, CW + 2 * T + .16, CD + .36, T, wood, .05); box(0, 0, -T / 2, CW + 2 * T + .16, CD + .36, T, wood, .05); box(0, 0, -T - .10, CW + 2 * T, CD + .16, .16, wood, .04); box(0, 0, .02, CW, CD, .04, inn, .01); box(0, -CD / 2 - .02, Z - .02, CW, .05, .03, br, .008)
    h = Z / ROWS; pos = []
    for r in range(ROWS):
        z0 = r * h
        if r: box(0, .02, z0, CW - .02, CD - .10, .07, gl, .012); box(0, -CD / 2 + .02, z0, CW, .03, .09, br, .01)
        l = bpy.data.lights.new('s', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = CW * .94, .10; l.energy = 95; l.color = (1, .86, .70); o = bpy.data.objects.new('s', l); S.collection.objects.link(o); o.location = (0, -CD / 2 + .35, z0 + h - .10); o.rotation_euler = (-.35, 0, 0)
        box(0, -CD / 2 + .30, z0 + h - .06, CW * .96, .12, .05, br, .01)
        for c in range(COLS): pos.append((-X + CW / COLS * (c + .5), 0, z0 + .04))
    return pos


if __name__ == '__main__':
    OUT = E('OUT', '/tmp/tr'); os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); _k.clear(); S = bpy.context.scene
    if E('WHAT', 'cup') == 'cup':
        cup(); root = bpy.data.objects.new('r', None); S.collection.objects.link(root)
        for o in list(S.objects):
            if o is not root: o.parent = root
        studio(); S.render.film_transparent = True; cam((0, -8.2, 2.3), (0, 0, .99), 72); N = int(E('TURN', '24'))
        from bpy_extras.object_utils import world_to_camera_view as w2c
        bpy.context.view_layer.update(); J = []   # 牌子四個角每一格落在畫面哪裡，網頁照著把月份貼上去
        for i in range(N):
            a = 2 * pi * i / N; J.append([[round(q.x, 4), round(1 - q.y, 4)] for q in (w2c(S, S.camera, Vector((x * math.cos(a) + .667 * math.sin(a), x * math.sin(a) - .667 * math.cos(a), z))) for x, z in ((-.31, .2), (.31, .2), (.31, .07), (-.31, .07)))])
        json.dump(J, open(os.path.join(OUT, 'plate.json'), 'w'))
        for i in range(int(E('FROM', '0')), N, int(E('STEP', '1'))):
            f = os.path.join(OUT, '%s-%02d.png' % (TIER, i))
            if os.path.exists(f): continue
            root.rotation_euler.z = 2 * pi * i / N; S.render.filepath = f; t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', TIER, i, round(time.time() - t0, 1), flush=True)
    else:
        pos = case(); studio(.8); S.render.film_transparent = True
        from bpy_extras.object_utils import world_to_camera_view as w2c
        c = cam((0, -30, CH * .55), (0, 0, CH / 2 - .06), 24 / (CH + 1.15) * 29); bpy.context.view_layer.update()
        px = lambda p: [round(v, 4) for v in (lambda q: (q.x, 1 - q.y))(w2c(S, c, Vector(p)))]
        json.dump({'slot': [px(p) for p in pos], 'unit': round(px((1, 0, 0))[0] - px((0, 0, 0))[0], 5)}, open(os.path.join(OUT, 'case.json'), 'w'))
        S.render.filepath = os.path.join(OUT, 'case.png'); t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER case', round(time.time() - t0, 1), flush=True)
