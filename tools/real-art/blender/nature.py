"""
更像真的近景（使用者 2026/12/30 看三重那張說「圖看起來有點假」）：一片一片葉子的樹、一根一根的草、河邊的芒草、石頭、柏油步道、橋上的車。
全部能動：WINDY 放「會搖的東西」，每一格由 wind(t) 照同一陣風去斜；t 走完 0～1 剛好回到原樣，影片才接得起來。
"""
WINDY = []   # (物件, 原本的位置矩陣, 擺多大, 相位)
MOVING = []  # (物件, 起點 x, y, z, 一輪走多遠)


def leafy(name, c0, c1, tr=.45, rough=.5):   # 葉子、草：每一叢顏色差一點，陽光會透過去
    m = mat(name, c0, rough, (0, 1, 0)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; oi = t.nd('ShaderNodeObjectInfo'); g = t.nd('ShaderNodeNewGeometry')
    f = t.M('ADD', t.M('MULTIPLY', oi.outputs['Random'], .55), t.M('MULTIPLY', g.outputs['Random Per Island'], .45)); c = t.MX(f, c0, c1); t.t.links.new(c, b.inputs['Base Color'])
    tl = t.nd('ShaderNodeBsdfTranslucent'); t.t.links.new(t.MX(1.0, c, (1.5, 1.6, .7), 'MULTIPLY'), tl.inputs[0]); ms = t.nd('ShaderNodeMixShader'); ms.inputs[0].default_value = tr; t.t.links.new(b.outputs[0], ms.inputs[1]); t.t.links.new(tl.outputs[0], ms.inputs[2]); t.t.links.new(ms.outputs[0], m.node_tree.nodes['Material Output'].inputs[0]); return m


def inst(me, M, amp=0, ph=0, name='nat'):
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); o.matrix_world = M
    if amp: WINDY.append((o, M.copy(), amp, ph))
    return o


def wind(t):
    w = 2 * math.pi * t
    for o, M, a, ph in WINDY:
        x, y = M.translation.x, M.translation.y; p = x * .22 + y * .13
        k = a * (.55 + .5 * math.sin(w - p) + .30 * math.sin(3 * w - p * 2.3 + ph) + .16 * math.sin(7 * w - p * 3 + ph * 2)); q = a * .35 * math.sin(4 * w + ph * 3)
        H_ = Matrix.Identity(4); H_[0][2] = k; H_[1][2] = q; H_[2][2] = 1 - .3 * k * k; R3 = M.to_3x3().to_4x4(); o.matrix_world = Matrix.Translation(M.translation) @ H_ @ R3   # 沿著風斜過去，根部不動
    for o, x, y, z, L in MOVING: o.location = (x + L * t, y, z)


def leafclump(seed, n, r, L):   # 一小叢葉子：葉子沿著細枝往外長
    R = random.Random(seed); vs, fs = [], []
    for i in range(n):
        d = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.15, .8))).normalized(); c = d * r * R.random() ** .45; a = (d + Vector((R.gauss(0, .6), R.gauss(0, .6), R.gauss(-.35, .5)))).normalized(); s = a.cross(Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1)))).normalized(); u = a.cross(s); l = L * R.uniform(.7, 1.2); w = l * .27; k = len(vs)
        vs += [tuple(c), tuple(c + a * l * .35 + s * w + u * l * .05), tuple(c + a * l * .35 - s * w + u * l * .05), tuple(c + a * l * .72 + s * w * .7), tuple(c + a * l * .72 - s * w * .7), tuple(c + a * l - u * l * .12)]; fs += [(k, k + 1, k + 2), (k + 1, k + 3, k + 4, k + 2), (k + 3, k + 5, k + 4)]
    return vs, fs


_nat = {}


def tree2(x, y, z, h, seed, spread=1.0, lean=0):   # 樹：主幹分岔再分岔，枝頭才長葉子，樹冠是一團一團、看得到縫的
    if 'bark' not in _nat:
        b = mat('bark3', (.13, .10, .075), .95); t = NT(b.node_tree); n = t.noise(t.pos(), 7, 8, .7); t.t.links.new(t.MX(t.rng(n, .3, .7), (.055, .042, .032), (.21, .175, .14)), b.node_tree.nodes['Principled BSDF'].inputs['Base Color']); t.t.links.new(t.bump(n, .8, .05), b.node_tree.nodes['Principled BSDF'].inputs['Normal'])
        lm = leafy('leaf3', (.055, .115, .018), (.17, .25, .045), .55); _nat['bark'] = b; _nat['cl'] = []
        for i in range(5): me = bpy.data.meshes.new('cl'); v, f = leafclump(40 + i, 210, .46, .078); me.from_pydata(v, [], f); me.materials.append(lm); _nat['cl'].append(me)
    R = random.Random(seed); tips = []; runs = {0: [], 1: [], 2: [], 3: []}
    def grow(p, d, L, lv, r):
        P = [p.copy()]
        for i in range(5): d = (d + Vector((R.gauss(0, .06), R.gauss(0, .06), R.gauss(.03, .05))) * (1 + lv)).normalized(); p = p + d * L / 5; P.append(p.copy())
        tube([P], (r, r * .62), _nat['bark'], 9 if lv < 2 else 5, 'trunk')
        if lv >= 1: tips.extend([(q, lv) for q in P[2 if lv > 1 else 4:]])
        if lv < 3:
            m = [7, 5, 3][lv]; a0 = R.uniform(0, 6.28)
            for i in range(m):   # 主枝繞一圈平均分，外面的平、裡面的直，樹冠才圓得自然
                a = a0 + i * 2.4 + R.uniform(-.25, .25); f = i / max(1, m - 1); el = [.35 + .85 * f + R.uniform(-.1, .1), R.uniform(.0, .7), R.uniform(-.25, .5)][lv]; s = Vector((math.cos(a) * math.cos(el) * spread, math.sin(a) * math.cos(el) * spread, math.sin(el))); q = P[min(5, 3 + (i * 3) // m)] if lv == 0 else P[R.choice((2, 3, 4, 5))]; grow(q, (d * (.15, .55, .4)[lv] + s).normalized(), L * (R.uniform(.72, .92) if lv == 0 else R.uniform(.52, .72)), lv + 1, r * .5)
    grow(Vector((x, y, z - .15)), Vector((lean, 0, 1)).normalized(), h * .36, 0, h * .026)
    for q, lv in tips:
        if lv == 1 and R.random() < .5 or q.z < z + h * .30: continue
        s = h / 5 * R.uniform(.75, 1.25); M = Matrix.Translation(q + Vector((R.gauss(0, .1), R.gauss(0, .1), R.gauss(0, .06)))) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(R.gauss(0, .4), 4, 'X') @ Matrix.Scale(s, 4); inst(_nat['cl'][R.randrange(5)], M, .10, R.uniform(0, 6.28))


def turf(h, x0, x1, y0, y1, keep=lambda x, y: 1, tall=.085, seed=1, step=.8, flowers=.0):   # 草皮：一塊一塊的草，每塊幾百根，長短、彎的方向都不一樣
    gm = leafy('blade', (.045, .085, .012), (.17, .20, .050), .4, .55); dry = leafy('bladedry', (.20, .16, .065), (.30, .25, .11), .3, .7); wm = mat('petal', (.80, .80, .76), .6, (0, 1, 0)); ym = mat('pistil', (.75, .45, .03), .6, (0, 1, 0)); P = []
    for q in range(5):
        R = random.Random(seed * 100 + q); vs, fs, mi = [], [], []
        def blade(x, y, l, w, m, seg=3):
            a = R.uniform(0, 6.28); b = R.uniform(.1, .75) * l; f = R.uniform(0, 6.28); sx, sy = math.cos(f) * w, math.sin(f) * w; k = len(vs)
            for s in range(seg):
                u = s / seg; vs.extend([(x + math.cos(a) * b * u * u - sx * (1 - u * .7), y + math.sin(a) * b * u * u - sy * (1 - u * .7), l * u * (1 - .18 * u)), (x + math.cos(a) * b * u * u + sx * (1 - u * .7), y + math.sin(a) * b * u * u + sy * (1 - u * .7), l * u * (1 - .18 * u))])
            vs.append((x + math.cos(a) * b, y + math.sin(a) * b, l * .82)); fs.extend([(k + 2 * s, k + 2 * s + 1, k + 2 * s + 3, k + 2 * s + 2) for s in range(seg - 1)]); fs.append((k + 2 * seg - 2, k + 2 * seg - 1, k + 2 * seg)); mi.extend([m] * seg)
        for i in range(1500): x, y = R.uniform(-.55, .55) * step * 1.1, R.uniform(-.55, .55) * step * 1.1; g = .5 + .5 * noise.noise(Vector((x * 2.6, y * 2.6, q * 9))); blade(x, y, tall * R.uniform(.45, 1.25) * (.6 + 1.0 * g), .0032 * R.uniform(.7, 1.4), 1 if R.random() < .11 else 0)
        if q < 2 and flowers:   # 咸豐草：河邊到處都有的小白花
            for i in range(int(flowers * 9)):
                x, y = R.gauss(0, .16), R.gauss(0, .16); l = tall * R.uniform(1.7, 3.2); blade(x, y, l, .0022, 0); c = Vector(vs[-1])
                for j in range(6): a = j * 1.047 + .2; b = a + .42; e = a - .42; k = len(vs); r = .017; vs.extend([tuple(c), tuple(c + Vector((math.cos(e) * r, math.sin(e) * r, .003))), tuple(c + Vector((math.cos(b) * r, math.sin(b) * r, .003)))]); fs.append((k, k + 1, k + 2)); mi.append(2)
                k = len(vs); vs.extend([tuple(c + Vector((math.cos(j * 1.257) * .006, math.sin(j * 1.257) * .006, .006))) for j in range(5)]); fs.append(tuple(range(k, k + 5))); mi.append(3)
        me = bpy.data.meshes.new('turf'); me.from_pydata(vs, [], fs); [me.materials.append(m) for m in (gm, dry, wm, ym)]; me.polygons.foreach_set('material_index', mi); P.append(me)
    R = random.Random(seed); y = y0; n = 0
    while y < y1:
        x = x0
        while x < x1:
            u, v = x + R.uniform(-.2, .2) * step, y + R.uniform(-.2, .2) * step
            if keep(u, v) and abs(u) < (v + 6.5) * 1.05 + 1: f = noise.noise(Vector((u * .35, v * .35, 4))); s = 1 + .45 * noise.noise(Vector((u * .8, v * .8, 8))); i = R.randrange(2) if f > .18 and flowers else R.randrange(2, 5); n += 1; inst(P[i], Matrix.Translation((u, v, h(u, v) - .006)) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Diagonal((1, 1, s, 1)), .16, R.uniform(0, 6.28))
            x += step
        y += step
    print('TURF', n)


def reeds(pts, seed=9):   # 甜根子草、芒草：河岸最常見，細長的葉子加上白白的花穗；pts＝(x, y, z, 高)
    lm = leafy('reed', (.07, .10, .022), (.21, .20, .065), .4, .6); pm = leafy('plume', (.52, .46, .38), (.80, .75, .66), .55, .9); K = []
    for q in range(4):
        R = random.Random(seed * 10 + q); vs, fs, mi = [], [], []
        def strip(p, a, l, b, w, m, seg=7, up=1.0):
            dx, dy = math.cos(a), math.sin(a); k = len(vs)
            for s in range(seg + 1): u = s / seg; c = p + Vector((dx * b * u * u, dy * b * u * u, up * l * (u - .30 * (b / l) * u ** 3))); ww = w * (1 - u) ** .6 * (.5 + min(1, u * 6) * .5) + .0006; vs.extend([tuple(c + Vector((-dy, dx, 0)) * ww), tuple(c - Vector((-dy, dx, 0)) * ww)])
            fs.extend([(k + 2 * s, k + 2 * s + 1, k + 2 * s + 3, k + 2 * s + 2) for s in range(seg)]); mi.extend([m] * seg); return Vector(vs[-1])
        for i in range(150): p = Vector((R.gauss(0, .10), R.gauss(0, .10), 0)); strip(p, R.uniform(0, 6.28), R.uniform(.45, .85), R.uniform(.12, .75), .007, 0)
        for i in range(9):   # 花穗
            p = Vector((R.gauss(0, .08), R.gauss(0, .08), 0)); a = R.uniform(-.9, .9); l = R.uniform(.85, 1.12); b = R.uniform(.10, .28); strip(p, a, l, b, .0032, 0); dx, dy = math.cos(a), math.sin(a)
            for j in range(120): u = R.uniform(.72, 1.0); c = p + Vector((dx * b * u * u, dy * b * u * u, l * (u - .30 * (b / l) * u ** 3))); strip(c, a + R.gauss(0, 1.1), .055 * R.uniform(.5, 1.2) * (1.35 - u), .045 * R.uniform(.4, 1.2), .0013, 1, 2, .8)
        me = bpy.data.meshes.new('reed'); me.from_pydata(vs, [], fs); [me.materials.append(m) for m in (lm, pm)]; me.polygons.foreach_set('material_index', mi); K.append(me)
    R = random.Random(seed)
    for x, y, z, h in pts: inst(K[R.randrange(4)], Matrix.Translation((x, y, z)) @ Matrix.Rotation(R.uniform(-.5, .5), 4, 'Z') @ Matrix.Diagonal((h, h, h, 1)), .14, R.uniform(0, 6.28))


def stones(pts, seed=4):   # 護岸的石頭：大小不一、靠水的地方深色
    m = mat('stone', (.3, .29, .27), .9); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; p = t.pos(); n = t.noise(p, 3.2, 9, .7); z = t.xyz(p)[2]; oi = t.nd('ShaderNodeObjectInfo'); c = t.MX(t.rng(n, .3, .7), (.13, .125, .11), (.40, .385, .35)); c = t.MX(t.M('MULTIPLY', oi.outputs['Random'], .5), c, (.20, .18, .14)); t.t.links.new(t.MX(t.rng(z, -1.15, -.85), (.035, .037, .03), c), b.inputs['Base Color']); t.t.links.new(t.bump(n, .7, .08), b.inputs['Normal']); K = []
    for q in range(5):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1); o = bpy.context.object; me = o.data
        for v in me.vertices: d = v.co.normalized(); v.co = d * (1 + .38 * noise.noise(d * 1.1 + Vector((q * 5, 0, 0))) + .16 * noise.noise(d * 3 + Vector((q, 3, 0)))); v.co.z *= .66
        me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); K.append(me); bpy.data.objects.remove(o)
    R = random.Random(seed)
    for x, y, z, r in pts: inst(K[R.randrange(5)], Matrix.Translation((x, y, z)) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(R.gauss(0, .3), 4, 'X') @ Matrix.Scale(r, 4), name='stone')


def asphalt(name='asph'):   # 走舊的柏油：粗細不一、補過、邊緣有土
    m = mat(name, (.16, .16, .16), .9); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; p = t.pos(); g, s, k = t.noise(p, 90, 3, .7), t.noise(p, .55, 6, .6, .5), t.noise(p, 3.5, 7, .7); c = t.MX(t.rng(s, .3, .7), (.115, .115, .112), (.205, .20, .19)); c = t.MX(1.0, c, t.MX(t.rng(g, .3, .7), (.72, .72, .72), (1.3, 1.29, 1.26)), 'MULTIPLY')
    t.t.links.new(t.MX(t.rng(k, .60, .72, 0, .5), c, (.17, .135, .09)), b.inputs['Base Color']); t.t.links.new(t.bump(g, .5, .012), b.inputs['Normal']); return m


def concrete(name, c, dk=.62, sc=.05):   # 水泥：雨水留下的直條水痕、深淺不均
    m = mat(name, c, .8, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; q = t.nd('ShaderNodeVectorMath', operation='MULTIPLY'); t.t.links.new(t.pos(), q.inputs[0]); q.inputs[1].default_value = (1, 1, .08); a = t.noise(q.outputs[0], sc * 8, 7, .7); d = t.noise(t.pos(), sc, 7, .65); f = t.M('MULTIPLY', t.rng(a, .3, .68), t.rng(d, .25, .6, .55, 1)); t.t.links.new(t.MX(f, tuple(v * dk for v in c), c), b.inputs['Base Color']); return m


def traffic(x0, x1, y, z, L, n, sgn, seed, k=1.0):   # 橋上的車：一輪剛好往前走 L 公尺，每 L 公尺重複，影片頭尾才接得上
    R = random.Random(seed); C = [(.75, .75, .74), (.62, .63, .65), (.05, .05, .055), (.20, .21, .23), (.42, .03, .025), (.03, .07, .20), (.72, .60, .10)]; gl = bpy.data.materials.get('cgl') or mat('cgl', (.02, .025, .03), .08, (0, 0, 1)); tr = bpy.data.materials.get('ctr') or mat('ctr', (.02, .02, .02), .8, (0, 0, 1)); xs = []; q = 0
    for i in range(n): xs.append((i + R.uniform(.12, .75)) * L / n)
    for x in xs:
        kind = R.choices(('car', 'suv', 'van', 'bus', 'truck'), (6, 4, 2, 1, 1))[0]; ln, wd, ht = {'car': (4.6, 1.85, 1.45), 'suv': (4.7, 1.95, 1.75), 'van': (5.1, 1.95, 2.1), 'bus': (11.5, 2.5, 3.3), 'truck': (7.4, 2.3, 3.0)}[kind]; c = R.choice(C); cm = bpy.data.materials.get('car%s' % (c,)) or mat('car%s' % (c,), c, .25, (0, 0, 1), Coat_Weight=.6)
        def prof(P, w, m): vs = [(sgn * a * k, s * w / 2 * k, b * k) for s in (-1, 1) for a, b in P]; n_ = len(P); return vs, [tuple(range(n_)), tuple(range(2 * n_ - 1, n_ - 1, -1))] + [(i, (i + 1) % n_, n_ + (i + 1) % n_, n_ + i) for i in range(n_)], m
        h2 = ln / 2; top = {'car': [(-h2 * .62, .95), (-h2 * .36, ht), (h2 * .22, ht), (h2 * .52, .95)], 'suv': [(-h2 * .93, 1.0), (-h2 * .84, ht), (h2 * .20, ht), (h2 * .50, 1.0)], 'van': [(-h2 * .97, 1.0), (-h2 * .94, ht), (h2 * .45, ht), (h2 * .75, 1.05)], 'bus': [(-h2 * .98, 1.35), (-h2 * .98, 2.75), (h2 * .98, 2.75), (h2, 1.35)], 'truck': [(h2 * .50, 1.4), (h2 * .50, 2.3), (h2 * .86, 2.3), (h2 * .97, 1.4)]}[kind]
        body = [(-h2, .35), (-h2, .92 if kind != 'bus' else ht), (h2 * .55, .95 if kind != 'bus' else ht), (h2, .72 if kind != 'bus' else ht - .1), (h2, .35)]; parts = [prof(body, wd, cm), prof(top, wd * (1.01 if kind == 'bus' else .9), gl)]
        if kind != 'bus': r = [(a * .9, ht - .12) for a in (top[1][0], top[2][0])]; parts.append(prof([(top[1][0], ht - .10), (top[1][0], ht + .02), (top[2][0], ht + .02), (top[2][0], ht - .10)], wd * .88, cm))
        if kind == 'truck': parts.append(prof([(-h2, .9), (-h2, ht), (h2 * .42, ht), (h2 * .42, .9)], wd, mat('cbox', (.68, .69, .70), .6, (0, 0, 1))))
        for w in (-.62, .62): parts.append(prof([(w * h2 + .34 * math.cos(a * .785), .34 + .34 * math.sin(a * .785)) for a in range(8)], wd * 1.01, tr))
        vs, fs, mi, ms = [], [], [], []
        for v, f, m in parts:
            if m not in ms: ms.append(m)
            b = len(vs); vs += v; fs += [tuple(i + b for i in g) for g in f]; mi += [ms.index(m)] * len(f)
        me = bpy.data.meshes.new('veh'); me.from_pydata(vs, [], fs); [me.materials.append(m) for m in ms]; me.polygons.foreach_set('material_index', mi); a = x0 - L
        while a < x1 + L: o = bpy.data.objects.new('veh', me); S.collection.objects.link(o); xx = a + x; o.location = (xx, y, z); MOVING.append((o, xx, y, z, sgn * L)); a += L


def skyline(x0, x1, y, seed, k=1.0, z=-2, tall=.10):   # 對岸的街市：貼磚的公寓、玻璃大樓、頂樓水塔和鐵皮，高低寬窄都不一樣
    R = random.Random(seed); C = [(.66, .64, .59), (.55, .50, .43), (.47, .49, .50), (.60, .45, .36), (.72, .71, .68), (.36, .42, .47), (.42, .30, .24)]; ms = [cmat('sky%d' % i, (0, 0, 2, 0, 2, 1, 0)[i], c, (.50, .56, .50, .60, .52, .5, .55)[i]) for i, c in enumerate(C)]; V = [([], []) for _ in C]; T = ([], []); G = ([], [])
    for row in range(5):
        x = x0; yy = y + row * 65 * k
        while x < x1:
            w = R.uniform(9, 30) * k; big = R.random() < tall; h = (R.uniform(58, 105) if big else R.choice((14, 17, 20, 24, 24, 36, 42, 48)) * R.uniform(.9, 1.15)) * k * (1 + .10 * row) * (.8 + .5 * noise.noise(Vector((x * .004, row * 3, seed)))); w = w * (.95 if big else 1.2); v = V[R.randrange(len(C))]; d = R.uniform(14, 30) * k; yq = yy + R.uniform(-22, 22) * k; box(x + w / 2, yq, w, d, z, z + h, *v)
            if big: box(x + w / 2, yq, w * .62, d * .6, z + h, z + h + 7 * k, *v); box(x + w * .5, yq, .5 * k, .5 * k, z + h, z + h + 20 * k, *T)
            else:
                for j in range(R.randrange(1, 4)): box(x + w * R.uniform(.12, .88), yq - d * .2, R.uniform(1.6, 5) * k, 3 * k, z + h, z + h + R.uniform(2, 4.5) * k, *(T if R.random() < .3 else v))
            x += w * (1.0 if R.random() < .7 else 1.25)
    for v, m in zip(V, ms): mesh('skyl', *v, m)
    mesh('skyt', *T, mat('tank', (.55, .57, .58), .3, (0, 0, 1), Metallic=.7))


def farwood(x0, x1, y, z, n, r, seed):   # 對岸堤邊的樹帶
    R = random.Random(seed); bushes([(R.uniform(x0, x1), y + R.uniform(-9, 9), z + R.uniform(0, .5) * r, r * R.uniform(.6, 1.35)) for _ in range(n)], seed)


# ── 掃描的真東西（Poly Haven，CC0）：SCAN＝放素材的資料夾，一種一個子資料夾 ──
SCAN = os.environ.get('SCAN', '/tmp/cg/ph3')


def scan(asset, *names):   # 讀進指定的物件，只拿網格（材質、貼圖一起進來）
    with bpy.data.libraries.load('%s/%s/%s.blend' % (SCAN, asset, asset)) as (f, t): t.objects = [n for n in f.objects if n in names]
    return [o.data for o in sorted((o for o in t.objects if o), key=lambda o: names.index(o.name))]


def stree(asset, x, y, z, h, h0, rot=0, amp=.004, name=None):   # 掃描的樹：h＝要多高，h0＝素材原本多高
    k = (asset, name); _nat.setdefault('scan', {}); D_ = _nat['scan']
    if k not in D_: D_[k] = scan(asset, name or asset + '_LOD1')[0]
    inst(D_[k], Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(h / h0, 4), amp, x)


def sturf(h, x0, x1, y0, y1, keep, dens=60, seed=1, cam=(0, -5), hsv=(.0, 1.0, 1.0)):   # 掃描的草：一叢一叢種，遠的稀一點、大一點
    L = [scan('grass_medium_01', *['grass_medium_01_%s_LOD%d' % (n, l) for n in ('mid_a', 'mid_b', 'mid_c', 'large_a', 'large_b', 'large_c', 'small_a', 'small_b', 'tall_a', 'tall_b', 'tall_c')]) for l in (0, 2)]; W = scan('weed_plant_02', *['weed_plant_02_%s_LOD2' % c for c in 'abcde']) + scan('dandelion_01', *['dandelion_01_%s_LOD0' % c for c in 'abcdef'])
    R = random.Random(seed); n = 0; y = y0
    while y < y1:
        d = max(1.5, y - cam[1]); dn = dens * min(1, (9 / d) ** 1.1); sy = .25; k = 1 / math.sqrt(min(1, (9 / d) ** 1.1)); m = int((x1 - x0) * sy * dn)
        for _ in range(m):
            x, v = R.uniform(x0, x1), y + R.random() * sy
            if not keep(x, v) or abs(x - cam[0]) > d * 1.0 + 1: continue
            f = noise.noise(Vector((x * .4, v * .4, 4))); g = noise.noise(Vector((x * 1.3, v * 1.3, 9))); P = L[0] if d < 9 else L[1]
            me = P[R.randrange(8, 11)] if R.random() < .10 + .25 * max(0, f) else P[R.randrange(8)]
            if W and R.random() < .018: me = R.choice(W)
            s = k * R.uniform(.7, 1.15) * (1 + .5 * g); n += 1; inst(me, Matrix.Translation((x, v, h(x, v) - .01)) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Diagonal((s, s, s * R.uniform(.8, 1.1), 1)), .05 if d < 16 else 0, R.uniform(0, 6.28))
        y += sy
    for me in L[0] + L[1]:   # 掃描的草偏暗，調成臺灣河濱的亮綠
        for m_ in me.materials:
            if m_ and not m_.get('lit'):
                m_['lit'] = 1; t = m_.node_tree
                for b in [q for q in t.nodes if q.type == 'BSDF_PRINCIPLED']:
                    c = b.inputs['Base Color']
                    if c.links: f = c.links[0].from_socket; h_ = t.nodes.new('ShaderNodeHueSaturation'); h_.inputs['Value'].default_value = 2.8; h_.inputs['Saturation'].default_value = 1.05; h_.inputs['Hue'].default_value = .515; t.links.new(f, h_.inputs['Color']); t.links.new(h_.outputs[0], c)
    print('STURF', n)


def pbr(name, asset, size, tint=(1, 1, 1), rot=0):   # 掃描的地面、牆面：照世界座標鋪，size＝一張圖幾公尺
    import glob
    m = mat(name, (.5, .5, .5), .9); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; p = t.nd('ShaderNodeMapping'); t.t.links.new(t.pos(), p.inputs[0]); p.inputs['Scale'].default_value = (1 / size,) * 3; p.inputs['Rotation'].default_value = (0, 0, rot)
    def tx(k, cs):
        f = [q for q in glob.glob('%s/%s/textures/*' % (SCAN, asset)) if '_%s_' % k in q]
        if not f: return None
        i = t.nd('ShaderNodeTexImage'); i.image = bpy.data.images.load(f[0]); i.image.colorspace_settings.name = cs; t.t.links.new(p.outputs[0], i.inputs[0]); return i
    c = tx('diff', 'sRGB'); s = t.noise(t.pos(), .3, 5, .6); t.t.links.new(t.MX(1.0, t.MX(1.0, c.outputs[0], tint, 'MULTIPLY'), t.MX(t.rng(s, .3, .7), (.8, .8, .8), (1.15, 1.15, 1.15)), 'MULTIPLY'), b.inputs['Base Color'])
    r = tx('rough', 'Non-Color'); r and t.t.links.new(r.outputs[0], b.inputs['Roughness']); g = tx('nor_gl', 'Non-Color')
    if g: q = t.nd('ShaderNodeNormalMap'); t.t.links.new(g.outputs[0], q.inputs['Color']); t.t.links.new(q.outputs[0], b.inputs['Normal'])
    return m
