"""
節慶版的擺設（使用者 2026/12/28：「把所有台灣的節慶都算成影片給我」「並且前後一週都保留那個風格」）。scene.py、intro.py 在場景擺好之後讀進來，
FEST=lunar|yuanxiao|mazu|duanwu|qixi|zhongyuan|zhongqiu|guoqing|xmas|newyear。每個節慶固定一個場景、一個時段（FESTS）。只加東西，不動原本的鏡位，所以網站上的位置資料可以共用。
神明不畫出來（媽祖只有繞境的船隊、燈籠、旗），中元只有水燈；旗只用國旗。
"""
Q = random.Random(20270205); TALL = FMT == 'm' or H > W


def glow(name, c, e, base=(0, 0, 0), **k):   # 會發光的材質（在遮罩裡算「擋住天空的東西」，網站上的雲和水不會去扭它）
    m = bpy.data.materials.get(name)
    if m: return m
    m = mat(name, base, k.pop('rough', .5), (0, 0, 1), **k); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e; return m


def solid(name, c, rough=.5, **k): return bpy.data.materials.get(name) or mat(name, c, rough, (0, 0, 1), **k)


def lathe(name, prof, m, n=28, rib=0, ribs=16):   # 繞一圈做出來的；rib＝一條一條的骨架
    vs = [(r * (1 - rib * (.5 + .5 * math.cos(ribs * 2 * math.pi * k / n)) ** 6) * math.cos(2 * math.pi * k / n), r * (1 - rib * (.5 + .5 * math.cos(ribs * 2 * math.pi * k / n)) ** 6) * math.sin(2 * math.pi * k / n), z) for r, z in prof for k in range(n)]
    return mesh(name, vs, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)], m, True)


def group(obs):   # 做好一個，其他都是它的分身
    for o in obs: o.hide_render = True; o.location = (0, 0, -500)
    return [(o.data, o.matrix_world.copy()) for o in obs]


def put(g, x, y, z, s=1, rz=0, tilt=0, ry=0):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Scale(s, 4)
    for d, _ in g: o = bpy.data.objects.new('fe', d); S.collection.objects.link(o); o.matrix_world = T


def light(x, y, z, e, c, r=.3, glossy=True):
    l = bpy.data.lights.new('fl', 'POINT'); l.energy = e; l.color = c; l.shadow_soft_size = r; o = bpy.data.objects.new('fl', l); S.collection.objects.link(o); o.location = (x, y, z); o.visible_glossy = glossy; o.visible_camera = False; return o


def tubes(name, runs, r, m, n=6):   # 繩子、電線：runs＝好幾條，每條一串點
    vs, fs = [], []
    for P in runs:
        b = len(vs)
        for i, p in enumerate(P):
            d = (Vector(P[min(len(P) - 1, i + 1)]) - Vector(P[max(0, i - 1)])).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
            for k in range(n): a = 2 * math.pi * k / n; vs.append(tuple(Vector(p) + (u * math.cos(a) + w * math.sin(a)) * r))
        for i in range(len(P) - 1):
            for k in range(n): fs.append((b + i * n + k, b + i * n + (k + 1) % n, b + (i + 1) * n + (k + 1) % n, b + (i + 1) * n + k))
    return mesh(name, vs, fs, m, True)


def lantern(name, c, hot, e, squash=.78, tassel=True):   # 圓燈籠，半徑 .5：一條一條的骨架、金蓋、流蘇；裡面的光中間亮、上下暗
    m = glow(name, hot, e, c, rough=.55); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]
    if not b.inputs['Emission Strength'].links: m.node_tree.links.new(t.rng(t.M('ABSOLUTE', z), .40, 0, e * .16, e), b.inputs['Emission Strength'])
    gold = solid('fgold', (.83, .56, .18), .25, Metallic=1.0); P = [(.5 * math.cos(a), .5 * squash * math.sin(a)) for a in [(-1.25 + 2.5 * i / 22) for i in range(23)]]
    o = [lathe(name, P, m, 96, .045, 16)]
    for s in (-1, 1): o.append(lathe('cap', [(0, s * .5 * squash * .97 + s * .07), (.17, s * .5 * squash * .97 + s * .07), (.18, s * .5 * squash * .97), (.17, s * .5 * squash * .9)], gold, 24))
    if tassel: o.append(lathe('tas', [(.03, -.47), (.05, -.52), (.035, -.56), (.075, -.62), (.085, -1.02), (0, -1.02)], solid('ftas', (.80, .40, .06) if name == 'lred' else c, .6, Subsurface_Weight=.2), 14))
    return group(o)


def sagline(a, b, sag, n=24): return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n - sag * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]


def wave_z(pts):   # 這幾個位置的海面有多高（船、水燈要浮在浪上）
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); O = [o for o in bpy.data.objects if o.type == 'MESH' and any(q.type == 'OCEAN' for q in o.modifiers)]; r = []
    for x, y in pts:
        z = 0
        for o in O:
            e = o.evaluated_get(dg); I = e.matrix_world.inverted(); ok, p, _, _ = e.ray_cast(I @ Vector((x, y, 40)), (I.to_3x3() @ Vector((0, 0, -1))).normalized())
            if ok: z = (e.matrix_world @ p).z
        r.append(z)
    return r


# ── 過年：海岸公路，兩排椰子樹中間一串一串的紅燈籠，路燈下掛鞭炮 ──
def fest_lunar():
    cv = lambda y: .0022 * max(0, y - 14) ** 1.75; k = pick(1, .88, .7); L = lantern('lred', (.82, .010, .012), (1, .035, .012), .80); wire = solid('fwire', (.10, .06, .04), .6); runs = []; Y = [pick(5.5, 6, 7) + i * 8.5 + i * i * .4 + 1 for i in range(10)] + ([-23 - i * 9.5 for i in range(17)] if FLY else [])
    for q, y in enumerate(Y):
        h = 6.1 * k; a, b = (cv(y) - 6.2, y - .6, h), (cv(y) + 6.3, y + .8, h); P = sagline(a, b, .95 * k); runs.append(P); n = pick(5, 6, 6)
        for i in range(n):
            x, yy, z = P[round((i + .5) / n * 24)]; s = (1.55 if i % 2 == 0 else 1.2) * pick(1, .95, .74); put(L, x, yy, z - .47 * s, s, Q.uniform(0, 6), 0, Q.uniform(-.05, .05))
            if q < 4 and i % 2 == 0: light(x, yy - .1, z - 1.2 * s, 26 if DAY else 60, (1, .22, .06), .4)
    tubes('fwire', runs, .012, wire)
    # 鞭炮：一串兩百多顆，紅紙筒金頭，掛在路燈桿靠路的那一側
    red = solid('cracker', (.62, .015, .012), .45); gold = solid('fgold', (.83, .56, .18), .25, Metallic=1.0); A, B = ([], []), ([], [])
    def cyl(p, d, r, l, V, G, n=8):
        u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u); b = len(V)
        for e in (0, l): V.extend(tuple(p + d * e + (u * math.cos(2 * math.pi * j / n) + w * math.sin(2 * math.pi * j / n)) * r) for j in range(n))
        G.extend((b + j, b + (j + 1) % n, b + n + (j + 1) % n, b + n + j) for j in range(n)); G.append(tuple(b + n + j for j in range(n)))
    for i in range(54):
        z = -.35 - i * .042
        for j in range(5): a = j * 1.2566 + i * .63; d = Vector((math.cos(a), math.sin(a), -.75)).normalized(); cyl(Vector((0, 0, z)), d, .024, .15, *A); cyl(Vector((0, 0, z)) + d * .15, d, .0245, .018, *B)
    C = [mesh('cr', *A, red), mesh('cg', *B, gold), lathe('ck', [(0, 0), (.10, -.02), (.13, -.12), (.10, -.26), (0, -.33)], gold, 20), lathe('ct', [(.02, -2.6), (.07, -2.68), (.08, -3.0), (0, -3.0)], solid('ftas', (.80, .40, .06), .6), 14)]; C = group(C)
    for i in range(-6 if FLY else 0, 6): y = 11 + i * 17; [put(C, cv(y) + s * 4.75, y - .1, (5.0 if s > 0 else 4.8) * k, 1.35 * k, i) for s in (1, -1)]
    tubes('fwire2', [[(cv(11 + i * 17) - 6.4, 11 + i * 17, 4.62 * k), (cv(11 + i * 17) - 4.75, 11 + i * 17 - .1, 4.4 * k)] for i in range(-6 if FLY else 0, 6)], .02, wire)


# ── 元宵：山海之間放天燈 ──
def fest_yuanxiao():
    m = glow('sky', (1, .42, .10), 1, (.8, .45, .2), rough=.7); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]; n = t.noise(t.nd('ShaderNodeTexCoord').outputs['Object'], 3.2, 4, .6); m.node_tree.links.new(t.M('MULTIPLY', t.rng(z, 1.0, -.62, .30, 1.7), t.rng(n, .3, .7, .75, 1.2)), b.inputs['Emission Strength']); m.node_tree.links.new(t.MX(t.rng(z, -.7, .6), (1, .62, .22), (1, .30, .07)), b.inputs['Emission Color'])
    prof = [(.40, -.80), (.44, -.55), (.52, -.10), (.60, .35), (.60, .62), (.50, .86), (.28, .99), (0, 1.03)]; o = [lathe('skl', prof, m, 48, .05, 8), lathe('ring', [(.40, -.80), (.415, -.84), (.38, -.84), (.38, -.80)], solid('bam', (.35, .24, .12), .6), 32)]
    f = glow('flame', (1, .72, .34), 30); o.append(lathe('fl', [(0, -.92), (.07, -.86), (.05, -.74), (0, -.62)], f, 12)); L = group(o)
    near = pick([(-2.9, 13, 5.4), (2.5, 17, 9.6), (-5.4, 24, 12.5), (6.6, 27, 6.4), (.4, 30, 15.5)], [(-7.4, 14, 5.0), (6.4, 17, 7.6), (-2.6, 25, 9.8), (12.4, 26, 5.6), (-14.5, 27, 9.5), (2.4, 34, 6.4)], [(-13, 17, 4.6), (9.5, 16, 4.9), (20, 24, 6.3), (-5, 27, 7.4), (4, 34, 5.0), (-27, 30, 7.2)])
    for x, y, h in near: put(L, x, y, h, 1.25, Q.uniform(0, 6), Q.uniform(-.08, .08), Q.uniform(-.1, .1))
    a = pick(.50, .95, 1.25)
    for i in range(170): y = 36 * (1 + 30 * Q.random() ** 1.7); put(L, y * a * Q.uniform(-1, 1), y, 3 + y * pick(.62, .30, .13) * Q.random() ** 1.25, 1.3 * (1 + y / 420), Q.uniform(0, 6), Q.uniform(-.1, .1), Q.uniform(-.12, .12))


# ── 船身：一片一片的剖面接起來 ──
def hull(name, L, B, D, sheer, m, z0=-.35, full=2.2, stern=.72, n=34):
    vs, fs = [], []; K = 9
    for i in range(n + 1):
        u = i / n; x = -L / 2 + L * u; w = B / 2 * (stern + (1 - stern) * min(1, u * 3.2) if u < .32 else 1 - max(0, (u - .45) / .55) ** full); top = D + sheer(u)
        R_ = [(x + (.5 * D * max(0, u - .75) / .25) * (k / (K - 1)), max(.01, w) * (.45 + .55 * (k / (K - 1)) ** .55), z0 + (top - z0) * k / (K - 1)) for k in range(K)]; vs += R_ + [(a, -b, c) for a, b, c in R_[::-1]]
    N2 = 2 * K; fs = [(i * N2 + j, i * N2 + j + 1, (i + 1) * N2 + j + 1, (i + 1) * N2 + j) for i in range(n) for j in range(N2 - 1)] + [tuple(range(N2))]
    return mesh(name, vs, fs, m, True), lambda u: (-L / 2 + L * u, max(.01, B / 2 * (stern + (1 - stern) * min(1, u * 3.2) if u < .32 else 1 - max(0, (u - .45) / .55) ** full)), D + sheer(u))


def pennant(P, cols, h=.42):   # 一條繩子上的三角旗
    for c, m in enumerate(cols):
        vs, fs = [], []
        for i in range(c, len(P) - 1, len(cols)): a, b = Vector(P[i]), Vector(P[i + 1]); d = (b - a) * .08; s = len(vs); vs += [tuple(a + d), tuple(b - d), tuple((a + b) / 2 - Vector((0, 0, h)) + Vector((0, .12 * math.sin(i * 2.1), 0)))]; fs.append((s, s + 1, s + 2))
        if vs: mesh('pen', vs, fs, m)


# ── 媽祖：黃昏的海上，掛滿燈籠和旗的漁船隊伍（只有船隊，不畫神像） ──
def fest_mazu():
    L = lantern('lred', (.82, .010, .012), (1, .035, .012), .95); white = solid('fbw', (.72, .70, .66), .4); teal = solid('fbt', (.03, .20, .24), .45); redm = solid('fbr', (.55, .03, .02), .5); wood = solid('fbd', (.30, .19, .10), .7); gold = solid('fgold', (.83, .56, .18), .25, Metallic=1.0); win = glow('fbwin', (1, .60, .24), 1.1)
    cols = [solid('p%d' % i, c, .7, Subsurface_Weight=.15) for i, c in enumerate(((.78, .03, .02), (.90, .55, .05), (.05, .35, .20), (.85, .80, .70), (.80, .20, .30)))]; ln = solid('fwire', (.10, .06, .04), .6)
    def ship(lead):
        n0 = set(bpy.data.objects); sheer = lambda u: .55 * (2 * u - .7) ** 2 + 1.1 * max(0, u - .72) ** 1.4 * 3; h, at = hull('fh', 12, 3.6, 1.15, sheer, teal if not lead else redm)
        for off, mm, k in ((.0, white, .10), (-.32, gold if lead else white, .035)): tubes('gun', [[(at(i / 30)[0] + .45 * max(0, i / 30 - .75) * 4 * .5, s * at(i / 30)[1] * 1.01, at(i / 30)[2] + off) for i in range(31)] for s in (1, -1)], k, mm)
        vs, fs = [], []; box(-.2, 0, 11, 2.9, .75, .85, vs, fs); mesh('dk', vs, fs, wood)
        vs, fs = [], []; box(-2.1, 0, 3.4, 2.1, .8, 3.0, vs, fs); box(-2.2, 0, 2.2, 1.7, 3.15, 4.5, vs, fs); box(-2.0, 0, 4.0, 2.5, 3.0, 3.15, vs, fs); box(-2.1, 0, 2.7, 2.1, 4.5, 4.62, vs, fs); mesh('cb', vs, fs, white); vs, fs = [], []
        for x in (-3.2, -2.1, -1.0): box(x, 0, .72, 2.14, 1.75, 2.45, vs, fs)
        for x in (-2.8, -1.7): box(x, 0, .8, 1.74, 3.55, 4.15, vs, fs)
        mesh('cw', vs, fs, win); tubes('mast', [[(-2.6, 0, 4.6), (-2.6, 0, 8.4)], [(3.4, 0, .8), (3.4, 0, 5.6)]], .07, white, 10)
        lines = [[(-2.6, 0, 8.3), (6.3, 0, 2.9)], [(-2.6, 0, 8.3), (-6.0, 0, 2.4)]] + [[(-2.6, 0, 8.3), (3.4, 0, 5.5)]]; tubes('rp', [sagline(a, b, .35, 26) for a, b in lines], .012, ln); [pennant(sagline(a, b, .35, 26), cols) for a, b in lines]
        for s in (1, -1):   # 船舷一排燈籠
            P = sagline((-3.4, s * 1.45, 3.0), (4.6, s * 1.1, 3.0), .25, 24); tubes('rp', [P, [(4.6, s * 1.1, 1.4), (4.6, s * 1.1, 3.05)]], .014, ln)
            for i in range(9): x, y, z = P[1 + i * 2 + i // 2]; put(L, x, y, z - .33, .62)
        for i, x in enumerate((-5.6, 5.0)):   # 船頭船尾立的大旗
            tubes('fp', [[(x, 0, 1.3), (x, 0, 5.4 - i * .7)]], .035, gold, 8); g = lambda u, v: (x - .05 - 1.9 * u, .18 * math.sin(u * 5 + i) * u, 5.3 - i * .7 - 1.5 * v * (1 - .55 * u) - .3 * u); vs = [g(a / 14, b / 8) for b in range(9) for a in range(15)]; mesh('fg', vs, [(b * 15 + a, b * 15 + a + 1, b * 15 + a + 16, b * 15 + a + 15) for b in range(8) for a in range(14)], cols[i], True)
        if lead:   # 帶頭的船：前面一座紅頂金邊的亭子，裡面透著暖光
            vs, fs = [], []
            for a in (-1, 1):
                for b_ in (-1, 1): box(2.0 + a * .85, b_ * .85, .10, .10, .85, 2.75, vs, fs)
            mesh('pv', vs, fs, gold); vs = []; N = 16   # 屋頂四角往上翹
            for j in range(N + 1):
                for i in range(N + 1): u, v = 2 * i / N - 1, 2 * j / N - 1; q = max(abs(u), abs(v)); vs.append((2.0 + u * 1.45, v * 1.45, 2.75 + 1.0 * (1 - q) ** .8 + .38 * (abs(u * v)) ** 3))
            mesh('rf', vs, [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(N) for i in range(N)], solid('rfm', (.60, .05, .02), .4), True); tubes('re', [[(2 + 1.45 * a, 1.45 * b_, 2.75 + .38 * abs(a * b_) ** 3) for a, b_ in [(-1 + i / 8, -1) for i in range(17)] + [(1, -1 + i / 8) for i in range(1, 17)] + [(1 - i / 8, 1) for i in range(1, 17)] + [(-1, 1 - i / 8) for i in range(1, 17)]]], .06, gold); lathe('kn', [(0, 4.25), (.16, 4.05), (.10, 3.85), (.2, 3.7)], gold, 16).location.x = 2
            vs, fs = [], []; box(2.0, 0, 1.3, 1.3, .85, 2.3, vs, fs); mesh('in', vs, fs, glow('fin', (1, .40, .10), .7))
        bpy.context.view_layer.update(); g = [o for o in set(bpy.data.objects) - n0]; return g
    A = group_keep(ship(True)); B = group_keep(ship(False)); T = pick([(1.6, 27, 1), (-7.5, 44, 0), (9, 58, 0), (-3, 80, 0), (17, 96, 0), (-19, 104, 0)], [(3.5, 25, 1), (-13, 35, 0), (18, 44, 0), (-3, 62, 0), (34, 74, 0), (-34, 78, 0), (12, 104, 0)], [(6, 24, 1), (-15, 32, 0), (27, 38, 0), (-36, 50, 0), (48, 58, 0), (8, 66, 0), (-9, 92, 0)])
    Z = wave_z([(x, y) for x, y, _ in T])
    for (x, y, l), z in zip(T, Z): place(A if l else B, x, y, z * .5 - .05, 1, math.radians(180 + Q.uniform(12, 28)), Q.uniform(-.04, .04))
    for (x, y, l), z in list(zip(T, Z))[:3]: light(x, y - 1.6, 2.2, 60, (1, .34, .11), .8)


def group_keep(obs):   # 一整艘船：記住每個零件的位置
    g = [(o.data, o.matrix_world.copy()) for o in obs if o.type == 'MESH' and not o.hide_render]
    for o in obs: o.hide_render = True; o.location.z -= 500
    return g


def place(g, x, y, z, s, rz, roll=0):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Scale(s, 4)
    for d, w in g: o = bpy.data.objects.new('fe', d); S.collection.objects.link(o); o.matrix_world = T @ w


# ── 端午：白天的海灣，三艘龍舟在比 ──
def ball(p, r, m, sc=(1, 1, 1), name='bl'): bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=r, location=p); o = bpy.context.object; o.name = name; o.scale = sc; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o


def limb(P, R_, m, n=10):   # 粗細會變的管子（手、身體、龍脖子）
    vs, fs = [], []
    for i, p in enumerate(P):
        d = (Vector(P[min(len(P) - 1, i + 1)]) - Vector(P[max(0, i - 1)])).normalized(); u = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u); vs += [tuple(Vector(p) + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * R_[i]) for k in range(n)]
    fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(P) - 1) for k in range(n)] + [tuple(range(n))[::-1], tuple((len(P) - 1) * n + k for k in range(n))]; return mesh('lm', vs, fs, m, True)


def fest_duanwu():
    wood = solid('dw', (.36, .22, .11), .6); skin = solid('sk', (.50, .30, .20), .6); hair = solid('hr', (.03, .025, .02), .7); white = solid('fbw', (.80, .78, .74), .4); gold = solid('fgold', (.83, .56, .18), .25, Metallic=1.0)
    def boat_(c, c2, vest, ph):
        n0 = set(bpy.data.objects); body = solid('db%d' % ph, c, .3, Coat_Weight=.5); trim = solid('dt%d' % ph, c2, .4); vm = solid('dv%d' % ph, vest, .7); sheer = lambda u: .30 * (2 * u - 1) ** 4; hu, at = hull('dh', 13, 1.25, .52, sheer, body, -.18, 1.7, .25); tubes('dg', [[(at(i / 40)[0], s * at(i / 40)[1], at(i / 40)[2]) for i in range(41)] for s in (1, -1)], .045, trim)
        for s in (1, -1):   # 船身的鱗片紋
            vs, fs = [], []
            for i in range(44):
                u = .10 + .80 * i / 44; x, y, z = at(u); a = len(vs); y = s * (y * .985 + .015); vs += [(x, y, z - .10), (x + .14, y, z - .22), (x, y * .97, z - .36), (x - .14, y, z - .22)]; fs.append((a, a + 1, a + 2, a + 3))
            mesh('sc', vs, fs, trim)
        X = 6.3   # 龍頭：脖子、長吻、下巴、角、鬃毛、眼、鬚
        limb([(X - .9, 0, .55), (X - .3, 0, .95), (X + .05, 0, 1.45), (X + .15, 0, 1.75)], [.26, .25, .23, .24], body); limb([(X - .05, 0, 1.82), (X + .35, 0, 1.92), (X + .75, 0, 1.78), (X + 1.1, 0, 1.74), (X + 1.2, 0, 1.74)], [.24, .29, .22, .19, .10], body); limb([(X + .15, 0, 1.62), (X + .55, 0, 1.46), (X + .95, 0, 1.44)], [.15, .12, .07], solid('dj', (.70, .08, .05), .5))
        for s in (1, -1):
            ball((X + .48, s * .20, 2.08), .10, white); ball((X + .54, s * .245, 2.09), .055, hair); ball((X + 1.12, s * .09, 1.86), .07, body); tubes('hn', [[(X + .12, s * .13, 2.08), (X - .15, s * .24, 2.42), (X - .55, s * .30, 2.62), (X - .75, s * .26, 2.86)], [(X - .30, s * .27, 2.50), (X - .28, s * .36, 2.78)], ], .045, gold, 8); tubes('wh', [[(X + 1.05, s * .14, 1.74), (X + 1.35, s * .34, 1.86), (X + 1.45, s * .48, 1.62), (X + 1.3, s * .60, 1.42)]], .018, gold, 6)
            for i in range(4): ball((X + .55 + i * .15, s * .13, 1.63), .032, white, (1, 1, 1.7))
        for i in range(11): a = i / 10; p = Vector((X + .12 - 1.0 * a, 0, 2.12 - 1.32 * a)); [limb([p + Vector((0, s * .06, 0)), p + Vector((-.22, s * .13, .16)), p + Vector((-.40, s * .16, .10))], [.07, .05, .005], trim, 6) for s in (1, -1)]
        limb([(-6.2, 0, .6), (-6.8, 0, 1.0), (-7.0, 0, 1.6), (-6.8, 0, 2.0)], [.16, .13, .10, .03], body); [limb([(-6.9, 0, 1.3 + i * .16), (-7.3 - i * .05, 0, 1.5 + i * .2)], [.08, .005], trim, 6) for i in range(4)]
        def man(x, y, lean, tp, pad):   # 划手：身體往前傾，兩手抓槳
            sh = Vector((x + math.sin(lean) * .50, y, .55 + math.cos(lean) * .52)); hip = Vector((x, y, .50)); limb([hip, hip.lerp(sh, .5), sh, sh + Vector((.01, 0, .07))], [.155, .165, .17, .08], tp); h = sh + Vector((math.sin(lean) * .14 + .03, 0, .20)); ball(h, .105, skin, (1, .92, 1.15)); ball(h + Vector((-.015, 0, .045)), .112, hair if Q.random() < .5 else white, (1.02, .98, .80))
            limb([(x, y, .48), (x + .42, y, .52)], [.10, .08], hair); s = 1 if y > 0 else -1
            if pad is None: [limb([sh + Vector((0, k * .15, -.03)), sh + Vector((.18, k * .22, -.16 + .2 * (k > 0))), sh + Vector((.42, k * .10, -.12 + .34 * (k > 0)))], [.05, .045, .04], skin, 8) for k in (1, -1)]; return
            top = Vector((sh.x + .36 + .10 * pad, y + s * .06, sh.z + .10)); low = Vector((sh.x + .34 + .34 * pad, y + s * .44, -.10 + .24 * abs(pad - .5))); d = (low - top).normalized(); tubes('pd', [[tuple(top), tuple(low)]], .018, wood, 6); q = low + d * .42; e = Vector((-.02, 0, 0)); g = Vector((0, .085, 0)); vs = [tuple(v) for v in (low - g * .5 + e, low + g * .5 + e, q + g + e, q - g + e, low - g * .5 - e, low + g * .5 - e, q + g - e, q - g - e)]; mesh('bl', vs, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], wood)
            for hand in (top, top.lerp(low, .62)): k = sh + Vector((.03, s * .15, -.04)); limb([k, k.lerp(hand, .5) + Vector((-.02, s * .05, -.09)), hand], [.052, .044, .036], skin, 8)
        for i in range(10): [man(-4.3 + i * .88, s * .30, .52 + .05 * Q.uniform(-1, 1), vm, .45 + .25 * math.sin(ph * 2 + Q.uniform(-.2, .2))) for s in (1, -1)]
        man(4.95, 0, -.05, trim, None); lathe('drum', [(0, 1.02), (.27, 1.02), (.30, .95), (.32, .75), (.30, .55), (.27, .5)], solid('drm', (.62, .05, .03), .4), 24).location.x = 5.45; lathe('dtop', [(0, 1.03), (.265, 1.03), (.27, 1.0)], white, 24).location.x = 5.45
        limb([(-5.2, 0, .45), (-5.12, 0, 1.0), (-5.05, 0, 1.28)], [.13, .16, .15], trim); ball((-5.02, 0, 1.50), .105, skin, (1, .92, 1.15)); ball((-5.04, 0, 1.55), .112, hair, (1, 1, .8)); tubes('st', [[(-4.8, .25, 1.2), (-6.9, .55, -.15)]], .035, wood, 8)
        tubes('fpl', [[(-5.9, 0, .7), (-6.05, 0, 3.1)]], .025, gold, 8); g = lambda u, v: (-6.05 - 1.25 * u, .14 * math.sin(u * 6 + ph) * u, 3.05 - .8 * v * (1 - .3 * u) - .12 * u); vs = [g(a / 12, b / 6) for b in range(7) for a in range(13)]; mesh('fgg', vs, [(b * 13 + a, b * 13 + a + 1, b * 13 + a + 14, b * 13 + a + 13) for b in range(6) for a in range(12)], trim, True)
        if not DAY:   # 黃昏、晚上：船上拉一串小燈籠，才看得到人和龍
            P = sagline((5.9, 0, 2.75), (-6.05, 0, 3.0), .55); tubes('dwr', [P], .012, solid('dwr', (.10, .06, .04), .6)); L = lantern('ldw', (.80, .10, .05), (1, .42, .12), .9 if NIGHT else .5); [put(L, P[i][0], 0, P[i][2] - .22, .40) for i in range(2, 23, 3)]
        bpy.context.view_layer.update(); return group_keep(list(set(bpy.data.objects) - n0))
    G = [boat_((.62, .03, .025), (.90, .58, .08), (.85, .22, .04), 0), boat_((.02, .28, .26), (.88, .80, .30), (.90, .70, .10), 1), boat_((.03, .10, .42), (.90, .86, .80), (.75, .06, .10), 2)]
    T = pick([(-.3, 16.5, 0, .8), (3.0, 25, 1, .9), (-5.2, 33, 2, .95)], [(1.6, 17.5, 0, 1), (-5.8, 25, 1, 1), (9.0, 33, 2, 1)], [(3.5, 18, 0, 1), (-12, 24, 1, 1), (17, 30, 2, 1)]); Z = wave_z([(x, y) for x, y, _, _ in T])
    if not DAY: [light(x + dx * k, y - 1.6, 2.6, (52 if NIGHT else 46) * k, (1, .60, .28), .7, False) for x, y, _, k in T for dx in (-3.6, 0, 3.6)]
    fm = solid('spl', (.92, .94, .95), .6)
    for (x, y, i, s), z in zip(T, Z):
        a = math.radians(pick(158, 168, 170) + i * 3); place(G[i], x, y, z * .4 + .02, s, a, .02 * (i - 1)); T_ = Matrix.Translation((x, y, z * .4)) @ Matrix.Rotation(a, 4, 'Z'); vs, fs = [], []   # 船頭破浪、槳打起來的水花
        for q in range(900):
            r = Q.random(); u = -5 + 10.4 * Q.random() if r < .6 else 6.0 - 7 * Q.random() ** 1.4; v = (1 if Q.random() < .5 else -1) * ((.85 + abs(Q.gauss(0, .16))) if r < .6 else .25 + (6.0 - u) * .16 + abs(Q.gauss(0, .10))); h = abs(Q.gauss(0, .10 if r < .6 else .07)) * s; k = Q.uniform(.008, .030); p = T_ @ Vector((u * s, v * s, h)); b = len(vs); vs += [tuple(p + Vector(w) * k) for w in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]; fs += [tuple(b + e for e in f) for f in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        mesh('spl', vs, fs, fm)


# ── 七夕：銀河橫過天空（world 裡加的），沙洲的椰子樹上纏著小燈 ──
def bulbs(name, pts, r, m):   # 一堆小燈泡併成一個
    vs, fs = [], []
    for p in pts: b = len(vs); vs += [tuple(Vector(p) + Vector(w) * r) for w in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]; fs += [tuple(b + e for e in f) for f in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
    return mesh(name, vs, fs, m)


def wrap(x, y, h, lean, seed, z0, step=.085, r=.24):   # 沿著椰子樹幹繞上去的小燈（樹幹的彎法跟 palm() 一樣）
    R = random.Random(seed); ang = R.uniform(-.5, .5); o = []; n = int(h * .93 / step * 2.6)
    for i in range(n): t = .04 + .90 * i / n; a = i * .62; q = r * (1 - .42 * t); o.append((x + lean * t * t + .25 * math.sin(t * 3 + seed) + q * math.cos(a), y + .3 * math.sin(ang + t * 2) + q * math.sin(a), z0 - .2 + h * t))
    return o


def fest_qixi():
    I = pick([(3.6, 17, 4.6, 2.4), (-9.5, 34, 5, 2.5), (17, 46, 6, 3)], [(9.5, 19, 5.6, 2.6), (-13.5, 34, 5, 2.4), (27, 48, 7, 3)], [(16, 20, 6.4, 2.8), (-4, 44, 5, 2.4), (38, 38, 8, 3.2), (62, 66, 8, 3)]); m = glow('fairy', (1, .56, .20), 9); B = []
    for q, (cx, cy, rx, ry) in enumerate(I): B += wrap(cx - rx * .18, cy, 5.2 + q % 2, -1.4 if q % 2 == 0 else 1.2, 21 + q * 3, .5) + wrap(cx + rx * .22, cy + .4, 4.3 + .6 * (q % 3), 1.1 if q % 2 == 0 else -.8, 22 + q * 3, .5); light(cx, cy - 1.2, 2.2, 90, (1, .62, .30), .6)
    bulbs('fb', B, .032, m); L = lantern('lpink', (.80, .30, .34), (1, .26, .18), .8); cx, cy, rx, ry = I[0]; a, b = (cx - rx * .18 - .55, cy, 3.9), (cx + rx * .22 + .45, cy + .4, 3.6); P = sagline(a, b, .55); tubes('fwire', [P], .010, solid('fwire', (.10, .06, .04), .6))
    for i in range(3): x, y, z = P[5 + i * 7]; put(L, x, y, z - .30, .58)
    if NIGHT: return
    M = [solid('hrt%d' % i, c, .34, Coat_Weight=.15, Coat_Roughness=.1, Emission_Color=(*c, 1), Emission_Strength=.22) for i, c in enumerate(((.80, .03, .10), (.95, .14, .22), (1, .42, .42)))]; hb = []   # 白天、黃昏燈不亮：愛心氣球，一串綁在島上，幾顆往天上飄
    for m_ in M:
        vs, fs = [], []; NU, NV = 40, 10
        for a_ in range(NU):
            t = 2 * math.pi * a_ / NU; x, z = .0625 * 16 * math.sin(t) ** 3, .0625 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
            for b_ in range(NV + 1): q = math.pi * b_ / NV; r_ = math.sin(q) ** .7; vs.append((x * r_, -.42 * math.cos(q), z * r_ + .12 * (1 - r_)))
        fs = [(a_ * (NV + 1) + b_, ((a_ + 1) % NU) * (NV + 1) + b_, ((a_ + 1) % NU) * (NV + 1) + b_ + 1, a_ * (NV + 1) + b_ + 1) for a_ in range(NU) for b_ in range(NV)]; hb.append(group([mesh('hrt', vs, fs, m_, True)]))
    ax, ay = cx - rx * .62, cy - 1.7; R_ = []; cd = solid('hcd', (.75, .70, .66), .7)
    for i, (dx, dz, s_) in enumerate(((0, 3.9, .62), (-.85, 3.3, .52), (.80, 3.2, .50), (-.40, 2.65, .44), (.45, 2.55, .42), (-1.25, 2.4, .36), (1.15, 2.3, .34))): dx = dx * 1.15 - 1.2; s_ *= 1.3; x, z = ax + dx, .7 + dz * 1.1; put(hb[i % 3], x, ay - .12 * i, z, s_, .25 * math.sin(i * 2.1), 0, .18 * dx); R_.append([(ax, ay, .55), (ax + dx * .35, ay, 1.4 + dz * .2), (x, ay - .12 * i, z - s_ * .95)])
    tubes('hcd', R_, .009, cd, 5); D_ = pick([(-1.6, 15, 5.6, .5), (-3.0, 24, 8.6, .7), (1.2, 30, 11.5, .8), (4.6, 26, 9.6, .6), (-5.5, 40, 9.0, .9)], [(-6.5, 20, 6.0, .55), (-2.2, 26, 8.4, .7), (3.0, 34, 9.6, .8), (-14, 38, 9.2, .8), (8.6, 40, 13.0, .9), (15.5, 30, 9.6, .7)], [(-24, 26, 6.0, .6), (-13, 34, 8.6, .75), (-2, 30, 7.2, .6), (8, 44, 9.8, .9), (27, 30, 7.6, .7), (46, 44, 9.4, .9)])
    for i, (x, y, z, s_) in enumerate(D_): put(hb[(i * 2 + 1) % 3], x, y, z, s_, .4 * math.sin(i * 1.7), 0, .22 * math.cos(i * 2.3)); tubes('hcd', [[(x, y, z - s_ * .95), (x + .10, y, z - s_ * .95 - .7), (x - .05, y, z - s_ * .95 - 1.5)]], .010, cd, 5)


# ── 中元：海面上一盞一盞水燈往外漂 ──
def fest_zhongyuan():
    pet = glow('lotus', (1, .24, .20), .34, (.80, .26, .30), rough=.6); wh = glow('lotusw', (1, .52, .24), .40, (.85, .74, .60), rough=.6); core = glow('wick', (1, .66, .28), 26)
    def lotus(m):   # 兩層花瓣，中間一點燭光
        vs, fs = [], []
        for ring, (n, r, el, l) in enumerate(((9, .10, .35, .36), (8, .08, .85, .33), (6, .05, 1.2, .26))):
            for k in range(n):
                a = 2 * math.pi * (k + .5 * ring) / n; d = Vector((math.cos(a), math.sin(a), 0)); s_ = Vector((-d.y, d.x, 0)); b = len(vs); K = 6
                for i in range(K + 1): t = i / K; w = .105 * math.sin(math.pi * (.12 + .86 * t)) ** .8; e = el + .7 * t; p = d * (r + l * t * math.cos(el + .35 * t)) + Vector((0, 0, .03 + l * t * math.sin(el + .35 * t))); vs += [tuple(p - s_ * w), tuple(p - Vector((0, 0, .02)) * math.sin(math.pi * t)), tuple(p + s_ * w)]
                for i in range(K): c = b + i * 3; fs += [(c, c + 1, c + 4, c + 3), (c + 1, c + 2, c + 5, c + 4)]
        return group([mesh('lt', vs, fs, m, True), lathe('wk', [(0, .10), (.03, .13), (.022, .20), (0, .27)], core, 10)])
    pm = glow('house', (1, .42, .11), .62, (.85, .62, .40), rough=.7); rf = solid('hroof', (.50, .05, .04), .6); vs, fs = [], []; box(0, 0, .42, .42, .04, .50, vs, fs); h = mesh('hs', vs, fs, pm); vs, fs = [], []
    for a in (-1, 1):
        for b_ in (-1, 1): box(a * .21, b_ * .21, .025, .025, .02, .52, vs, fs)
    for z in (.04, .27, .50): box(0, 0, .445, .445, z - .012, z + .012, vs, fs)
    fr = mesh('hf', vs, fs, solid('hfr', (.25, .06, .04), .6)); rfo = mesh('hr', [(-.29, -.29, .50), (.29, -.29, .50), (.29, .29, .50), (-.29, .29, .50), (-.12, 0, .74), (.12, 0, .74)], [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)], rf); G = [lotus(pet), lotus(wh), group([h, fr, rfo])]
    P = []; a = pick(.45, .85, 1.15)
    for i in range(130): y = 4.6 + 150 * Q.random() ** 2.0; P.append((y * a * Q.uniform(-1, 1) + 1.0 * math.sin(y * .1), y))
    P = [p for i, p in enumerate(P) if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > (.9 + p[1] * .015) ** 2 for q in P[:i])]
    for i, ((x, y), z) in enumerate(zip(P, wave_z(P))):
        k = i % 3; put(G[k], x, y, z - .02, (1.25 if k < 2 else 1.15) * (1 + y * .006), Q.uniform(0, 6), Q.uniform(-.08, .08), Q.uniform(-.08, .08))
        if y < 16: light(x, y - .1, z + .45, 5, (1, .55, .24), .12)


# ── 中秋：大月亮（scene.py 放大），椰子樹間掛紙燈籠 ──
def fest_zhongqiu():
    c = [((.85, .55, .25), (1, .55, .18)), ((.80, .30, .34), (1, .34, .20)), ((.85, .80, .66), (1, .70, .40)), ((.40, .62, .60), (.75, .85, .55))]; G = [lantern('paper%d' % i, a, b, .62, .84 if i % 2 else .98) for i, (a, b) in enumerate(c)]; T = pick([(4.3, 8.2, 7.4, -.9), (7.0, 10.0, 6.6, -1.2)], [(11.6, 11.8, 5.6, -1.5), (15.2, 14.6, 6.2, -1.3)], [(14.2, 11, 4.4, -1.7), (19, 12, 5.0, -1.2), (23.5, 12, 4.4, 1.0)]); runs = []; wire = solid('fwire', (.10, .06, .04), .6); q = 0
    for (x0, y0, h0, l0), (x1, y1, h1, l1) in zip(T, T[1:]): runs.append(sagline((x0 + l0 * .5, y0 - .2, h0 * .70), (x1 + l1 * .5, y1 - .2, h1 * .72), .5))
    x0, y0, h0, l0 = T[0]; pole = pick((.95, 6.2), (6.4, 7.4), (8.6, 8.0)); ph = pick(4.3, 3.6, 2.9); edge0 = pick(3.2, 1.2, 1.0); tubes('bpole', [[(pole[0], pole[1], -.6), (pole[0] + .06, pole[1], ph)]], .045, solid('bam', (.35, .24, .12), .6), 10); runs.append(sagline((pole[0] + .06, pole[1], ph - .05), (x0 + l0 * .5, y0 - .2, h0 * .70), .75, 24)); tubes('fwire', runs, .011, wire)
    for P in runs:
        n = 5 if P is runs[-1] else 2
        for i in range(n): x, y, z = P[round((i + .6) / (n + .2) * 24)]; s = pick(.62, .58, .5); put(G[q % 4], x, y, z - .5 * s, s, Q.uniform(0, 6), 0, Q.uniform(-.06, .06)); light(x, y - .4, z - .5 * s, 16, c[q % 4][1], .25); q += 1


# ── 國慶：海濱大道的路燈和欄杆掛國旗，煙火由網站即時放 ──
def flagmat():   # 國旗：照國徽國旗法的比例畫（長三寬二；青天佔四分之一，白日十二道光芒）
    m = bpy.data.materials.get('roc')
    if m: return m
    w, h = 1200, 800; k = 3; W2, H2 = w * k, h * k; from PIL import Image, ImageDraw; im = Image.new('RGB', (W2, H2), (214, 0, 28)); d = ImageDraw.Draw(im); d.rectangle((0, 0, W2 // 2, H2 // 2), fill=(0, 41, 149)); cx, cy = W2 / 4, H2 / 4; R1 = W2 / 2 / 8   # 白日的半徑＝青天長邊的八分之一；光芒頂點到圓心＝兩倍；青圈寬＝半徑的十五分之二
    for i in range(12): a = math.pi / 6 * i; t = math.radians(15); d.polygon([(cx + 2 * R1 * math.sin(a), cy - 2 * R1 * math.cos(a)), (cx + R1 * 1.132 * math.sin(a + t), cy - R1 * 1.132 * math.cos(a + t)), (cx, cy), (cx + R1 * 1.132 * math.sin(a - t), cy - R1 * 1.132 * math.cos(a - t))], fill=(255, 255, 255))
    r = R1 * 17 / 15; d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(0, 41, 149)); d.ellipse((cx - R1, cy - R1, cx + R1, cy + R1), fill=(255, 255, 255)); im = im.resize((w, h), Image.LANCZOS)
    i = bpy.data.images.new('roc', w, h); a = np.ones((h, w, 4), 'f4'); a[..., :3] = np.asarray(im)[::-1].astype('f4') / 255 * (.55 if WET and NIGHT else 1); i.pixels.foreach_set(a.ravel()); i.update(); m = solid('roc', (1, 1, 1), .65); t = NT(m.node_tree); x = t.nd('ShaderNodeTexImage'); x.image = i; m.node_tree.links.new(t.nd('ShaderNodeTexCoord').outputs['UV'], x.inputs[0]); b = m.node_tree.nodes['Principled BSDF']; m.node_tree.links.new(x.outputs[0], b.inputs['Base Color']); m.node_tree.links.new(x.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .16 if NIGHT else 0; return m


def flag(x, y, z, L, ph, s=1, pole=True):   # 掛在桿子上，往 s 那一側飄
    n = 26; k = 14; P = lambda u, v: (x + s * L * u * .97, y - .16 * L * math.sin(u * 6.2 + ph) * u ** .7, z - L * 2 / 3 * v - .10 * L * u ** 1.6 + .03 * L * math.sin(u * 7 + ph + v)); vs = [P(i / n, j / k) for j in range(k + 1) for i in range(n + 1)]; o = mesh('roc', vs, [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(k) for i in range(n)], flagmat(), True); uv = o.data.uv_layers.new()
    for l in o.data.loops: i, j = l.vertex_index % (n + 1), l.vertex_index // (n + 1); uv.data[l.index].uv = (i / n, 1 - j / k)
    if pole: tubes('fpole', [[(x, y, z - L * 2 / 3 - pole), (x, y, z + .12)]], .028, solid('fbw', (.72, .70, .66), .4), 10)


def fest_guoqing():   # 國旗從正面看青天要在左上：一律往右飄
    X = pick([.2, -15, 15], [1.2, -16.5, 17.5], [-17, -3.2, 17, 31]); h = pick(6.2, 5.2, 3.25)
    for i, x in enumerate(X): flag(x + .12, 6.92, .15 + h * .70, pick(1.7, 1.5, 1.0), i * 1.7, 1, 0)
    st = pick(2.6, 3.0, 2.4)
    for i in range(-9, 10): flag(i * st + .8, 10.62, 3.15 if FMT != 'w' else 2.55, pick(1.25, 1.2, .95), i * 1.3, 1, pick(1.2, 1.2, .8))


# ── 聖誕：沙灘上一棵聖誕樹，椰子樹幹繞滿小燈 ──
def fest_xmas():
    x, y, h = pick((1.55, 5.6, 4.3), (6.4, 8.2, 3.9), (8.2, 9.4, 2.9)); edge = pick(lambda x: 3.2 + 1.5 * math.sin(x * .16) + x * .30, lambda x: 1.2 + .7 * math.sin(x * .3) + 15 * max(0, (x - 5.2) / 7) ** 1.15, lambda x: 1.0 + .6 * math.sin(x * .3) + 13 * max(0, (x - 8) / 8) ** 1.15); y = min(y, edge(x) - .6) if FMT == 'm' else y; z0 = max(.02, (edge(x) - y) * .075) if FMT == 'm' else .5; gz = lambda a, c: max(0, (edge(a) - c) * .075)
    if FMT != 'm':   # 電腦版的沙灘太靠邊：樹放在一塊小沙洲上
        gz = lambda a, c: .56 * (1 - ((a - x) / 3.4) ** 2 - ((c - y) / 2.3) ** 2) * (1 if ((a - x) / 3.4) ** 2 + ((c - y) / 2.3) ** 2 < 1 else .5) + .07 * noise.noise(Vector((a * .7, c * .7, 2))); land(gz, x - 5.1, x + 5.1, y - 3.7, y + 3.7, 120, 70, sandmat())
    nm = solid('needle', (.018, .060, .026), .7); vs, fs = [], []; tips = []
    for i in range(1150):   # 枝條：一圈一圈往下長、往外垂，針葉用一片一片的細片
        t = (i / 1150) ** .62; a = i * 2.39996; R_ = .06 + 1.42 * t * h / 4.3; zz = z0 + h * (1 - t * .91); d = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-d.y, d.x, 0)); L_ = R_ * Q.uniform(.82, 1.05); K = max(3, int(L_ * 13))
        for q in range(K):
            u = q / K; p = Vector((x, y, zz)) + d * L_ * u + Vector((0, 0, -.30 * L_ * u ** 1.5 + .07 * u))
            for s in (-1, 1, -.35, .35):
                e = (d * .75 + sd * s + Vector((0, 0, Q.uniform(-.15, .30)))).normalized() * .125 * (1.1 - .45 * u); w = e.cross(Vector((0, 0, 1))).normalized() * .011; b = len(vs); vs += [tuple(p - w), tuple(p + w), tuple(p + e)]; fs.append((b, b + 1, b + 2))
        if i % 3 == 0 and t > .05: tips.append(tuple(Vector((x, y, zz)) + d * L_ * .97 + Vector((0, 0, -.25 * L_))))
    mesh('xt', vs, fs, nm); lathe('xtr', [(.11, z0 - .2), (.09, z0 + .6)], solid('bam', (.35, .24, .12), .6), 12).location = (x, y, 0); C = [(1, .60, .24), (1, .16, .08), (1, .72, .36), (.30, .62, 1)]
    for c, col in enumerate(C): bulbs('xb%d' % c, tips[c::4], .034, glow('xg%d' % c, col, 16))
    gd = solid('fgold', (.83, .56, .18), .25, Metallic=1.0); rd = solid('xred', (.60, .015, .02), .12, Coat_Weight=1.0)
    for i in range(64): p = tips[(i * 53) % len(tips)]; ball((p[0], p[1], p[2] - .10), .055 + .02 * (i % 3), gd if i % 2 else rd)
    sm = glow('xstar', (1, .68, .26), 9); P = [(math.sin(math.pi * k / 5) * (.27 if k % 2 == 0 else .115), math.cos(math.pi * k / 5) * (.27 if k % 2 == 0 else .115)) for k in range(10)]; zt = z0 + h + .18; mesh('xs', [(x + a, y, zt + b) for a, b in P] + [(x, y - .07, zt), (x, y + .07, zt)], [(k, (k + 1) % 10, 10) for k in range(10)] + [((k + 1) % 10, k, 11) for k in range(10)], sm); light(x, y - .5, zt, 40, (1, .70, .32), .2); light(x, y - 1.7, z0 + h * .35, 70, (1, .60, .30), .6)
    for i, (dx, dy, w, hh, c, c2) in enumerate(((-.95, -.75, .55, .38, (.60, .015, .02), gd), (.80, -.95, .46, .46, (.02, .20, .22), gd), (-.25, -1.25, .40, .26, (.78, .56, .22), rd), (1.35, -.35, .38, .30, (.75, .70, .62), rd))):   # 禮物
        dx, dy, w, hh = [v * h / 4.3 for v in (dx, dy, w, hh)]; zz = gz(x + dx, y + dy) + .01; vs, fs = [], []; box(x + dx, y + dy, w, w, zz, zz + hh, vs, fs); mesh('gift', vs, fs, solid('gf%d' % i, c, .45)); vs, fs = [], []; box(x + dx, y + dy, .07, w + .012, zz, zz + hh + .006, vs, fs); box(x + dx, y + dy, w + .012, .07, zz, zz + hh + .006, vs, fs); mesh('rb', vs, fs, c2); [ball((x + dx + s * .075, y + dy, zz + hh + .05), .06, c2, (1.2, .5, .7)) for s in (1, -1)]
    T = pick([(4.3, 8.2, 7.4, -.9, 1), (7.0, 10.0, 6.6, -1.2, 4)], [(11.6, 11.8, 5.6, -1.5, 1), (15.2, 14.6, 6.2, -1.3, 4)], [(14.2, 11, 4.4, -1.7, 1), (19, 12, 5.0, -1.2, 4), (23.5, 12, 4.4, 1.0, 6)]); B = [p for a in T for p in wrap(*a, 0)]; bulbs('fb', B, .034, glow('fairy', (1, .62, .28), 14)); [light(a[0] - .6, a[1] - .8, 2.4, 60, (1, .62, .30), .6) for a in T]


def fest_newyear(): pass   # 跨年：景不變，煙火在空拍的路上放（intro.py），落地後由網站即時接著放


globals()['fest_' + FEST]()
