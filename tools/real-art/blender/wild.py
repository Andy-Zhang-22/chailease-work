"""
風景裡偶爾出現的驚喜（使用者 2026/12/29「2、3、4做」）：鯨魚躍出海面、海豚成群跳過。一格一格去背算好，wild_pack.py 併成一張，網站照格子播。
KIND=whale｜dolphin TOD=時段 OUT=資料夾 [FR=起:迄:間隔] SIZE=寬x高 SPP=取樣 python wild.py
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.environ.setdefault('SC', 'obj')
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0]); exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read())
KIND = E('KIND', 'whale'); W, H = [int(v) for v in E('SIZE', '400x330').split('x')]; S.render.resolution_x, S.render.resolution_y = W, H; S.render.film_transparent = True; world(); FPS = 12
if 'moon' in bpy.data.materials: [setattr(o, 'visible_camera', False) for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'moon']


def lerp(P, u):
    for (a, p), (b, q) in zip(P, P[1:]):
        if u <= b: k = (u - a) / (b - a); k = k * k * (3 - 2 * k); return p + (q - p) * k
    return P[-1][1]


def skin(name, top, belly, line, rough=.16, pleat=False):   # 背深肚白、濕亮；鯨魚喉嚨到肚子一條一條的溝
    m = mat(name, top, rough, Coat_Weight=.8); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; p = t.nd('ShaderNodeTexCoord').outputs['Object']; x, y, z = t.xyz(p)[:3]; n = t.noise(p, 1.1, 6, .65); f = t.rng(t.M('ADD', z, t.M('MULTIPLY', t.M('SUBTRACT', n, .5), .9 if pleat else .12)), line - .12, line + .12); m.node_tree.links.new(t.MX(f, belly, top), b.inputs['Base Color'])
    if pleat: g = t.M('SINE', t.M('MULTIPLY', t.M('ARCTAN2', y, z), 26)); m.node_tree.links.new(t.bump(t.M('MULTIPLY', g, t.M('MULTIPLY', t.M('LESS_THAN', z, -.1), t.M('GREATER_THAN', x, -.5))), .9, .12), b.inputs['Normal'])
    return m


def body(L, wid, hgt, axis, sk):   # 一節一節的橢圓連起來；axis(u)＝身體中線的上下彎
    n, k = 70, 36; vs, fs = [], []
    for i in range(n + 1):
        u = i / n
        for j in range(k): a = 2 * math.pi * j / k; vs.append((L * (u - .5), wid(u) * math.cos(a), axis(u) + hgt(u) * math.sin(a) * (1 if math.sin(a) > 0 else .92)))
    fs = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n) for j in range(k)] + [tuple(range(k)), tuple(n * k + j for j in range(k))]; return mesh('body', vs, fs, sk, True)


def fin(P, th, m):   # 鰭：P＝輪廓（根部到尖端再回來），中間厚邊緣薄
    c = sum((Vector(p) for p in P), Vector()) / len(P); n = (Vector(P[1]) - Vector(P[0])).cross(Vector(P[len(P) // 2]) - Vector(P[0])).normalized(); k = len(P); vs = [tuple(p) for p in P] + [tuple(c + n * th), tuple(c - n * th)]; fs = [(i, (i + 1) % k, k) for i in range(k)] + [((i + 1) % k, i, k + 1) for i in range(k)]
    o = mesh('fin', vs, fs, m, True); s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; return o


def flukes(L, s, z, m, sp):
    for q in (-1, 1): fin([(-L / 2 + .12 * s, 0, z), (-L / 2 - .10 * s, q * .5 * sp, z), (-L / 2 - .52 * s, q * sp, z + .04 * s), (-L / 2 - .60 * s, q * .62 * sp, z), (-L / 2 - .34 * s, 0, z)], .05 * s, m)


def whale():
    L = 13; sk = skin('wsk', (.030, .036, .045) if DAY else (.05, .055, .065), (.62, .62, .60), -.45, .24, True); wd = lambda u: lerp([(0, .10), (.12, .30), (.35, 1.05), (.6, 1.62), (.8, 1.42), (.93, .95), (.985, .62), (1, .2)], u); hg = lambda u: lerp([(0, .16), (.12, .42), (.35, 1.15), (.6, 1.70), (.8, 1.38), (.93, .78), (.985, .46), (1, .14)], u); ax = lambda u: .55 * (1 - u) ** 2 - .15 * u
    body(L, wd, hg, ax, sk); flukes(L, 2.2, .55, sk, 2.3); wt = mat('pec', (.55, .56, .56), .3, Coat_Weight=.5)
    for q in (-1, 1): fin([(2.2, q * 1.35, -.5), (2.9, q * 1.4, -.6), (2.3, q * 2.7, -1.0), (1.0, q * 4.6, -1.6), (.55, q * 4.7, -1.75), (.9, q * 3.2, -1.3)], .16, wt)
    fin([(-2.4, 0, 1.45), (-1.4, 0, 1.62), (-2.5, 0, 2.15), (-3.0, 0, 1.35)], .08, sk)


def dolphin():
    L = 2.6; sk = skin('dsk', (.15, .185, .225), (.62, .62, .61), -.12, .14); wd = lambda u: lerp([(0, .02), (.15, .07), (.45, .24), (.66, .27), (.82, .20), (.89, .11), (.93, .055), (1, .025)], u); hg = lambda u: lerp([(0, .035), (.15, .10), (.45, .27), (.66, .29), (.82, .21), (.89, .115), (.93, .045), (1, .022)], u); ax = lambda u: -.62 * (u - .55) ** 2 + (.0 if u < .86 else -.10 * (u - .86) / .14)
    body(L, wd, hg, ax, sk); flukes(L, .42, ax(0), sk, .36); fin([(-.18, 0, .22), (.22, 0, .25), (-.12, 0, .56), (-.30, 0, .60), (-.24, 0, .38)], .03, sk)
    for q in (-1, 1): fin([(.42, q * .20, -.12), (.66, q * .20, -.12), (.44, q * .44, -.30), (.26, q * .56, -.40), (.34, q * .36, -.24)], .025, sk)


def drops(P):   # 水花：每顆一個小八面體，合成一個網格
    vs, fs = [], []
    for x, y, z, r in P: i = len(vs); vs += [(x - r, y, z), (x + r, y, z), (x, y - r, z), (x, y + r, z), (x, y, z - r), (x, y, z + r)]; fs += [(i + a, i + b, i + c) for a, b, c in ((0, 2, 5), (2, 1, 5), (1, 3, 5), (3, 0, 5), (2, 0, 4), (1, 2, 4), (3, 1, 4), (0, 3, 4))]
    return mesh('spl', vs, fs, bpy.data.materials.get('spray') or spraymat())


def spraymat(): return mat('spray', (.80, .86, .90) if not NIGHT else (.50, .56, .75), .6, Emission_Color=({'day': (.80, .88, .95), 'dusk': (1, .66, .48), 'night': (.45, .52, .85)}[TOD] + (1,)), Emission_Strength={'day': .10, 'dusk': .14, 'night': .10}[TOD])


def burst(R, t0, x0, n, v, sp, rad, sz, dx=0):   # 一次水花：什麼時候、哪裡、幾顆、多快、往外多開
    o = []
    for _ in range(n): a = R.uniform(0, 6.283); q = R.random() ** .6; o.append((t0 + R.random() * .22, x0 + rad * math.cos(a) * q, rad * .5 * math.sin(a) * q, dx + sp * math.cos(a) * R.random(), sp * .5 * math.sin(a) * R.random(), v * (1 - .78 * q) * R.random() ** .9 + .5, sz * R.uniform(.22, 1) ** 1.4 * (1.7 if R.random() < .03 else 1)))
    return o


def spray(B, t):
    P = []
    for t0, x, y, vx, vy, vz, r in B:
        d = t - t0
        if d <= 0: continue
        z = vz * d - 4.9 * d * d
        if z > -.1: P.append((x + vx * d * (1 - .12 * d), y + vy * d, z, r * (1 + .5 * d)))
        elif d < vz / 4.9 + 1.0: P.append((x + vx * vz / 4.9, y + vy * vz / 4.9, .02, r * 1.5 * max(.1, 1 - (d - vz / 4.9))))   # 落回水面的白沫
    return P


n0 = set(bpy.data.objects); globals()[KIND](); part = [o for o in bpy.data.objects if o not in n0]; R = random.Random(5); hold = bpy.data.materials.new('hold'); hold.use_nodes = True; nt = hold.node_tree; h_ = nt.nodes.new('ShaderNodeHoldout'); nt.links.new(h_.outputs[0], nt.nodes['Material Output'].inputs[0]); bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -20 + 26, -.02)); w_ = bpy.context.object; w_.scale = (300, 120, 1); w_.data.materials.append(hold); w_.visible_shadow = w_.visible_diffuse = w_.visible_glossy = False   # 水面以下看不到
if KIND == 'whale':
    N = 48; ACT = [part]; T0 = [0]; V, Z0 = 15.4, -9.6
    def pose(i, t): k = min(1, max(0, (t - .3) / 2.7)); return -3.2 + 2.1 * t, Z0 + V * t - 4.9 * t * t, 74 - 66 * k ** 1.5, -20 - 105 * k ** 1.2
    B = burst(R, .42, -2.6, 1800, 8, 2.6, 2.2, .085) + burst(R, .95, -1.6, 1500, 6, 2.6, 2.4, .08) + burst(R, 2.42, 3.0, 9000, 10.5, 5.8, 5.4, .09, .6) + burst(R, 2.62, 4.0, 6000, 8, 6.5, 6.4, .09, .8); camera((2.6, -60, 3.2), 36 * 60 / 24, 2.6)
else:
    N = 40; T0 = [0, .42, .95]; OFF = [(0, 0), (-1.3, 1.6), (.8, -1.2)]; ACT = [part]
    for _ in range(2):
        c = []
        for o in part: q = o.copy(); S.collection.objects.link(q); c.append(q)
        ACT.append(c)
    V, Z0 = 6.4, -.75
    def pose(i, t): t = t - T0[i]; v = V * (1 - .08 * i); return -5.2 + OFF[i][0] + 4.4 * t, Z0 + v * t - 4.9 * t * t if 0 < t < 1.6 else -5, math.degrees(math.atan2(v - 9.8 * t, 5.2)), 0
    B = []
    for i in range(3): v = V * (1 - .08 * i); B += [(a, b, c + OFF[i][1], d, e_, f, g) for a, b, c, d, e_, f, g in burst(R, T0[i] + .10, -4.6 + OFF[i][0], 500, 3.2, .9, .35, .03, 1.0) + burst(R, T0[i] + v / 4.9 - .16, -5.2 + OFF[i][0] + 4.4 * (v / 4.9 - .1), 1000, 4.2, 1.5, .55, .032, 1.0)]
    camera((-.4, -30, 1.5), 36 * 30 / 12.5, .2)
for rx, e in ((60, {'day': 1.5, 'dusk': .55, 'night': .5}[TOD]), (125, {'day': 1.3, 'dusk': .40, 'night': .35}[TOD])):   # 海面反上來的光、天空從鏡頭這邊來的光：肚子才看得出是白的
    l = bpy.data.lights.new('fl', 'SUN'); l.energy = e; l.angle = 1.2; l.specular_factor = .08; l.color = {'day': (.80, .92, 1), 'dusk': (1, .74, .60), 'night': (.62, .70, 1)}[TOD]; o = bpy.data.objects.new('fl', l); S.collection.objects.link(o); o.rotation_euler = (math.radians(rx), 0, math.radians(-15))
bpy.context.view_layer.update(); BASE = {o: o.matrix_world.copy() for c in ACT for o in c}; OUT = E('OUT', '/tmp/cg/wild'); os.makedirs(OUT, exist_ok=True); a, b, st = [int(v) for v in E('FR', '0:%d:1' % N).split(':')]; S.render.image_settings.color_mode = 'RGBA'; t9 = time.time()
for f in range(a, min(b, N), st):
    t = f / FPS
    for i, c in enumerate(ACT):
        x, z, p, r = pose(i, t); M_ = Matrix.Translation((x, OFF[i][1] if KIND != 'whale' else 0, z)) @ Matrix.Rotation(-math.radians(p), 4, 'Y') @ Matrix.Rotation(math.radians(r), 4, 'X')
        for o in c: o.matrix_world = M_ @ BASE[o]
    P = spray(B, t); s = drops(P) if P else None; S.render.filepath = os.path.join(OUT, '%03d.png' % f); bpy.ops.render.render(write_still=True)
    if s: bpy.data.objects.remove(s)
print('RENDER', KIND, TOD, round(time.time() - t9, 1))
