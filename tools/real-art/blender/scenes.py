# 七個場景的擺設（scene.py 讀進去）。每景三種構圖：m 手機（直一點、字在下面三分之一）、d 電腦三格（2:1）、w 長條（其他分頁開頭與最下面，字在左邊）
def cam3(m, d, w): camera(*pick(m, d, w))
FLY = False   # 空拍開場（intro.py）打開：鏡頭後面和兩側看得到的地方也鋪滿
def pick(m, d, w): return {'m': m, 'd': d, 'w': w, 'h': w}[FMT]
BR = {   # 停的帆船（本週拜訪幾場就幾艘）：（畫面上的左右、多遠）；彼此不重疊，網站才能一艘一艘加
    'm': [(-.03, 70), (.13, 100), (-.19, 95), (.24, 130), (-.32, 75), (-.42, 120), (.33, 90)],
    'd': [(-.04, 60), (.16, 80), (-.24, 75), (.34, 100), (-.40, 110), (-.55, 80), (.47, 130)],
    'w': [(-.06, 75), (.14, 95), (-.26, 90), (.33, 110), (-.42, 80), (.48, 90), (-.58, 110)],
    'palms-m': [(-.03, 75), (.10, 110), (-.17, 120), (-.29, 90), (.19, 150), (-.41, 130), (-.52, 90)],
    'isles-m': [(-.48, 60), (.55, 75), (-.085, 110), (-.59, 95), (.62, 120), (-.42, 150), (.49, 150)],
    'isles-d': [(-.04, 60), (.09, 90), (-.14, 95), (-.55, 70), (-.66, 100), (.70, 80), (.02, 150)],
    'isles-w': [(.12, 75), (.25, 95), (-.28, 90), (-.42, 75), (-.55, 100), (-.68, 80), (.19, 150)],
}


def boats():
    for i, (r, y) in enumerate(BR.get(SC + '-' + FMT) or BR.get(FMT, [])): boat(r * (y + 5), y, 1, (-14, 24, 6, -26, 14, 30, 0)[i])


def sc_palms():   # 逆光棕櫚：沙灘、浪花、兩棵椰子
    edge = pick(lambda x: 3.2 + 1.5 * math.sin(x * .16) + x * .30, lambda x: 1.2 + .7 * math.sin(x * .3) + 15 * max(0, (x - 5.2) / 7) ** 1.15, lambda x: 1.0 + .6 * math.sin(x * .3) + 13 * max(0, (x - 8) / 8) ** 1.15)
    bh = lambda x, y: (edge(x) - y) * .075 + .10 * noise.noise(Vector((x * .35, y * .35, 0))) + .025 * noise.noise(Vector((x * 2, y * 2, 3))) + .05
    if FLY and FMT == 'm':   # 空拍：落地後看不到的那一段（左邊）沙灘岸線陡一點、平整一點，浪花浮在水面上，才不會被海浪蓋掉一截、沙灘上冒出水窪
        far = lambda x: min(1, max(0, (-4 - x) / 5)); bh0 = bh; up = lambda x: .30 * far(x)
        def bh(x, y): q = edge(x) - y; h = min(.28 * q, .45 + .07 * q) + .03 * noise.noise(Vector((x * 1.2, y * 1.2, 3))); return bh0(x, y) + (h - bh0(x, y)) * far(x)
    elif FLY and FMT == 'd':   # 電腦版：右邊往海裡伸出去的那段岸線幾乎跟鏡頭同方向，照離岸的距離算坡度，浪花另外沿著岸鋪
        up = 0; bh0 = bh; xe = lambda y: 5.2 + 7 * (max(0, y - 1.2) / 15) ** .87 + .5 * math.sin(y * .22) * min(1, max(0, (y - 14) / 10))
        hi = lambda y: min(1, max(0, (y - 28) / 12))   # 遠一點那段有一道比較高的浪，沙灘和浪花墊高
        def bh(x, y): f = min(1, max(0, (y - 9) / 8)); q = (x - xe(y)) / 1.08; h = min((.28 + .3 * hi(y)) * q, .45 + .5 * hi(y) + .07 * q) + .03 * noise.noise(Vector((x * 1.2, y * 1.2, 3))); return bh0(x, y) + (h - bh0(x, y)) * f
        for i, (o, w, a) in enumerate(((-1.15, 1.5, .95), (.9, 1.3, .7), (-1.15, 1.5, .95), (.9, 1.3, .7))):
            foam(lambda u: -xe(u), lambda u, v: bh(-v, u), o, w, .012 + i % 2 * .018, 60 + i, a, 13 + i // 2 * 43, 59 + i // 2 * 43, lambda u: .30 + .45 * hi(u)); next(b for b in reversed(bpy.context.scene.objects[:]) if b.name.startswith('foam') and b.data.materials[0].name.startswith('foam%d' % (60 + i))).rotation_euler[2] = math.pi / 2
    else: up = 0
    land(bh, -36, 40, -6, 44, 300, 240, sandmat()) if not GALE else land(lambda x, y: bh(x, y) - .6 * min(1, max(0, (y - 9) / 8)) * min(1, max(0, (edge(x) + 1.5 - y) / 3 + 1)), -36, 70, -6, 104, 400, 500, sandmat()); sea(-29)
    xr = 11.5 if FLY and FMT == 'd' else 34; foam(edge, bh, -1.15, 1.5, .012, 2.3, .95, -30, xr, up); foam(edge, bh, .9, 1.3, .03, 7.7, .7, -30, xr, up)
    if FLY:   # 沙灘往兩側、往後接著鋪，再過去是草地和椰子樹
        def low(x, y):
            q = min(1, max(0, max(-36 - x, x - 40, -6 - y, y - 44) / 30)); h = bh(x, y); n = noise.noise(Vector((x * .03, y * .03, 7))); c = 1.8 + .5 * n; h = h + (min(h, c) - h) * q
            return min(h, (105 + 30 * noise.noise(Vector((x * .013, 1, 4))) + 8 * noise.noise(Vector((x * .06, 2, 4))) - y - max(0, x - 60) * .25) * .06)   # 右邊的地到遠一點也有自己的岸線
        gr = plain('lawn', (.10, .17, .045), (.05, .075, .028), .95); t = NT(gr.node_tree); b = gr.node_tree.nodes['Principled BSDF']; g = t.noise(t.pos(), .25, 9, .7); gr.node_tree.links.new(t.MX(t.rng(g, .35, .65), (.06, .11, .03) if DAY else (.03, .045, .018), (.17, .23, .08) if DAY else (.07, .09, .034)), b.inputs['Base Color']); gr.node_tree.links.new(t.bump(t.noise(t.pos(), 9, 8, .75), 1, .12), b.inputs['Normal'])
        for a, c, d, e, i, j in ((-260, -36, -300, 60, 220, 360), (40, 420, -300, 200, 380, 500), (-36, 40, -300, -6, 80, 294), (-36, 40, 44, 200, 80, 156)): land(low, a, c, d, e, i, j, sandmat())
        lawn = lambda x, y: low(x, y) + min(.5, (edge(x) - y - 45 + 7 * noise.noise(Vector((x * .05, y * .05, 2)))) * .05); land(lawn, -260, 420, -300, 130, 560, 340, gr); R = random.Random(8); pts = []
        for x0 in range(-240, 250, 60):
            if x0 not in (-0, -60, 60) or x0 == -60: foam(edge, low, -1.15, 1.5, .012, 20 + x0 / 60, .95, x0, x0 + 60, .30 if FMT == 'm' and (x0 < 0 or x0 > 30) else 0)
            if x0 < 0 and FMT == 'm': foam(edge, low, .9, 1.3, .03, 40 + x0 / 60, .7, x0, x0 + 60, .30)
        for i in range(1500):
            x, y = R.uniform(-150, 200), R.uniform(-190, 60)
            if edge(x) - y > 55 and low(x, y) > 1: pts.append((x, y, low(x, y) + .3, R.uniform(.5, 1.6)))
        bushes(pts)
        for i in range(400):
            x, y = R.uniform(-90, 130), R.uniform(-130, 40); q = edge(x) - y
            if q > 40 and (y < -30 or x > 45) and i % 5 == 0: palm(x, y, R.uniform(5.5, 8), R.uniform(-1.3, 1.3), 200 + i % 6, low(x, y))
    for p in pick([(4.3, 8.2, 7.4, -.9, 1), (7.0, 10.0, 6.6, -1.2, 4)], [(11.6, 11.8, 5.6, -1.5, 1), (15.2, 14.6, 6.2, -1.3, 4)], [(14.2, 11, 4.4, -1.7, 1), (19, 12, 5.0, -1.2, 4), (23.5, 12, 4.4, 1.0, 6)]): palm(*p)
    city(*pick((-640, 1000, 1950), (-1000, 1450, 2500), (-900, 1500, 3000, 74, .8)))
    boats()
    fog(); cam3(((0, -4.2, 1.75), 27, 6.5), ((0, -5, 1.8), 23, 2.6), ((0, -5, 1.8), 21, 1.2))


def sc_sea():   # 開闊的海
    sea(-6, scale=.75, wind=8); city(*pick((-760, 620, 3200, 46, .9), (-1500, 1000, 3400, 52, 1), (-2300, 1300, 3600, 60, 1)))
    boats()
    fog(); cam3(((0, -4.2, 2.6), 29, 5.5), ((0, -5, 2.6), 24, 2.2), ((0, -5, 2.6), 21, 1.0))


def sc_city():   # 遠方的城市：城市是主角
    sea(-6, scale=.42, wind=6); city(*pick((-60, 1500, 1500, 96, 1.05), (0, 2600, 1700, 130, 1.1), (300, 4200, 1900, 190, 1.0)))
    boats()
    fog(FOGD * (.5 if DAY else .8), 60); cam3(((0, -4.2, 4.2), 27, 5.5), ((0, -5, 4.2), 23, 2.2), ((0, -5, 4.2), 21, 1.6))


def sc_hills():   # 遠山疊層
    sea(-6, scale=.5, wind=6); c1, c2, c3 = ((.10, .20, .09), (.13, .22, .14), (.18, .26, .22)) if DAY else ((.07, .09, .06), (.09, .11, .10), (.12, .14, .15))
    a = pick(1, 1.5, 2.6); q = pick(1, .8, .42); hills(-1900 * a, -40, 1500, 520 * q, 3.3, c1, 1000); hills(120, 2100 * a, 1900, 430 * q, 8.1, c1, 1000); hills(-1500 * a, 1700 * a, 3300, 780 * q, 14.7, c2, 1200, .0011); hills(-3300 * a, 3300 * a, 5200, 1250 * q, 23.9, c3, 1500, .0008)
    city(*pick((40, 300, 1420, 30, .45), (60, 420, 1420, 38, .5), (200, 620, 1420, 48, .5)))
    boats()
    fog(FOGD * .8); cam3(((0, -4.2, 3), 27, 6.5), ((0, -5, 3), 23, 2.6), ((0, -5, 3), 21, 1.6))


def sc_isles():   # 棕櫚沙洲：淺灘是綠松石色
    I = pick([(3.6, 17, 4.6, 2.4), (-9.5, 34, 5, 2.5), (17, 46, 6, 3)], [(9.5, 19, 5.6, 2.6), (-13.5, 34, 5, 2.4), (27, 48, 7, 3)], [(16, 20, 6.4, 2.8), (-4, 44, 5, 2.4), (38, 38, 8, 3.2), (62, 66, 8, 3)])
    def sh(t, b, x, y):
        s = None
        for cx, cy, rx, ry in I:
            d = t.M('SQRT', t.M('ADD', t.M('POWER', t.M('DIVIDE', t.M('SUBTRACT', x, cx), rx * 2.5), 2), t.M('POWER', t.M('DIVIDE', t.M('SUBTRACT', y, cy), ry * 3.4), 2))); v = t.rng(d, 1.0, .35); s = v if s is None else t.M('MAXIMUM', s, v)
        b.id_data.links.new(t.MX(s, WATER, {'day': (.05, .42, .40), 'dusk': (.03, .15, .16), 'night': (.02, .09, .17)}[TOD]), b.inputs['Base Color'])
    sea(-6, sh, wind=4, scale=.2); m = sandmat()
    for q, (cx, cy, rx, ry) in enumerate(I):
        land(lambda x, y: .62 * (1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2) * (1 if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 else .5) + .08 * noise.noise(Vector((x * .7, y * .7, q))), cx - rx * 1.5, cx + rx * 1.5, cy - ry * 1.6, cy + ry * 1.6, 120, 70, m)
        palm(cx - rx * .18, cy, 5.2 + q % 2, -1.4 if q % 2 == 0 else 1.2, 21 + q * 3, .5); palm(cx + rx * .22, cy + .4, 4.3 + .6 * (q % 3), 1.1 if q % 2 == 0 else -.8, 22 + q * 3, .5)
    city(*pick((-560, 700, 2900, 46, .9), (-60, 1100, 3400, 52, 1), (-1500, 1300, 3600, 60, 1)))
    boats()
    fog(FOGD * .8); cam3(((0, -4.2, 3.4), 27, 4.5), ((0, -5, 3.0), 23, 1.6), ((0, -5, 2.8), 21, .8))


def asphalt():   # 柏油：顆粒、修補過的深淺、輪胎壓亮的兩條、細裂縫
    m = mat('asphalt', (.05, .05, .055) if not DAY else (.12, .12, .125), .6); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; p = t.pos(); g = t.noise(p, 1.1, 8, .7); f = t.noise(p, 55, 4, .7); v = t.nd('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); w = t.nd('ShaderNodeVectorMath', operation='ADD'); n_ = t.nd('ShaderNodeTexNoise'); n_.inputs['Scale'].default_value = 2.5; m.node_tree.links.new(p, n_.inputs['Vector']); m.node_tree.links.new(p, w.inputs[0]); m.node_tree.links.new(n_.outputs[1], w.inputs[1]); m.node_tree.links.new(w.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = .32
    k = 1 if DAY else .45; c = t.MX(t.rng(g, .32, .68), tuple(q * k for q in (.075, .076, .082)), tuple(q * k for q in (.155, .152, .15))); c = t.MX(t.rng(f, .35, .7, 0, .55), c, tuple(q * k for q in (.26, .255, .25))); c = t.MX(t.M('MULTIPLY', t.M('LESS_THAN', v.outputs[0], .0018), .45), c, (.02, .02, .02)); m.node_tree.links.new(c, b.inputs['Base Color'])
    m.node_tree.links.new(t.rng(g, .3, .7, .30 if not DAY else .5, .72 if not DAY else .9), b.inputs['Roughness']); m.node_tree.links.new(t.bump(f, .6, .008), b.inputs['Normal']); return wet(m)


def plain(name, col, dk=None, rough=.75):
    return mat(name, col if DAY or dk is None else dk, rough)


def lamp(x, y, z=.15, h=6.2, twin=False):   # 路燈：直直的桿子，頂端往外彎的燈臂。單臂伸向 -x（公路用 lampx 轉到路上），twin 左右各一支（大道從正面看才不會像歪掉）
    pm = bpy.data.materials.get('pole') or mat('pole', (.05, .055, .07), .35, Metallic=.8); K = 14; vs, fs = [], []
    def pipe(P, r0, r1):   # P：一串 (x, z)，都在 y 這個平面上
        b = len(vs); n = len(P)
        for i, (a, c) in enumerate(P):
            q, u = P[min(n - 1, i + 1)], P[max(0, i - 1)]; dx, dz = q[0] - u[0], q[1] - u[1]; m = math.hypot(dx, dz) or 1; r = r0 + (r1 - r0) * i / (n - 1)
            for k in range(K): g = 2 * math.pi * k / K; vs.append((x + a + r * math.cos(g) * dz / m, y + r * math.sin(g), z + c - r * math.cos(g) * dx / m))
        for i in range(n - 1):
            for k in range(K): fs.append((b + i * K + k, b + i * K + (k + 1) % K, b + (i + 1) * K + (k + 1) % K, b + (i + 1) * K + k))
    R_, up = (1.05, .52) if twin else (1.55, .75); R_, up = R_ * h / 6, up * h / 6; top = h; k0 = top - up; pipe([(0, 0), (0, .5), (0, k0 * .5), (0, k0 + (.12 if twin else 0))], .095, .06); pipe([(0, 0), (0, .42)], .15, .13); ends = []
    for s in ((-1, 1) if twin else (-1,)): pipe([(s * R_ * (1 - math.cos(a)), k0 + up * math.sin(a)) for a in [math.pi / 2 * i / 12 for i in range(13)]], .05, .038); ends.append((x + s * (R_ + .22), z + top))
    mesh('pole', vs, fs, pm, True)
    for ex, ez in ends: vs, fs = [], []; box(ex, y, .72, .26, ez - .05, ez + .06, vs, fs); mesh('head', vs, fs, pm)
    if DAY and not WET: return
    em = bpy.data.materials.get('lampglow') or mat('lampglow', (0, 0, 0)); b = em.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .70, .38, 1); b.inputs['Emission Strength'].default_value = 22 if NIGHT else 16 if WET else 9
    for ex, ez in ends:
        vs, fs = [], []; box(ex, y, .58, .2, ez - .085, ez - .052, vs, fs); fs.append((0, 3, 2, 1)); mesh('bulb', vs, fs, em); w = 1 / len(ends)
        l = bpy.data.lights.new('l', 'SPOT'); l.energy = (1500 if NIGHT else 480 if WET else 260) * w; l.color = (1, .68, .36); l.spot_size = math.radians(120); l.spot_blend = .8; l.shadow_soft_size = .2; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = (ex, y, ez - .32)
        if NIGHT: q = bpy.data.lights.new('u', 'POINT'); q.energy = 420 * w; q.color = (1, .72, .40); q.shadow_soft_size = .25; o = bpy.data.objects.new('u', q); S.collection.objects.link(o); o.location = (ex, y - .5, ez - .5)   # 樹葉被路燈照亮


def sc_road():   # 海濱大道：隔著馬路看海，椰子樹一排、欄杆、路燈
    sea(13, scale=.5, z=-.45); vs, fs = [], []; box(0, 2.0, 400, 8.4, -1, 0, vs, fs); mesh('road', vs, fs, asphalt())
    w = plain('paint', (.75, .75, .72), (.62, .60, .56), .6); vs, fs = [], []
    for i in range(-40, 41): box(i * 5.2 + 1, 2.1, 2.4, .13, 0, .008, vs, fs)
    box(0, 5.75, 400, .12, 0, .008, vs, fs); box(0, -1.6, 400, .12, 0, .008, vs, fs); mesh('paint', vs, fs, w)
    pm = plain('pave', (.52, .46, .40), (.34, .28, .25), .8); t = NT(pm.node_tree); br = t.nd('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1; br.inputs['Mortar Size'].default_value = .006; br.inputs['Brick Width'].default_value = .4; br.inputs['Row Height'].default_value = .2; br.inputs['Bias'].default_value = 0; c = pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3]
    for i, k in (('Color1', 1), ('Color2', .70), ('Mortar', .5)): br.inputs[i].default_value = (*[v * k for v in c], 1)
    pm.node_tree.links.new(t.pos(), br.inputs['Vector']); g = t.noise(t.pos(), .5, 7, .65); pm.node_tree.links.new(t.bump(br.outputs[1], -.5, .01), pm.node_tree.nodes['Principled BSDF'].inputs['Normal']); pm.node_tree.links.new(t.MX(1.0, br.outputs[0], t.MX(t.rng(g, .3, .7), (.62, .62, .64), (1.08, 1.06, 1.02)), 'MULTIPLY'), pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    wet(pm, .55); vs, fs = [], []; box(0, 8.3, 400, 4.2, -1, .15, vs, fs); mesh('pave', vs, fs, pm); vs, fs = [], []; box(0, 6.12, 400, .2, -.5, .17, vs, fs); box(0, 10.6, 400, .4, -3, .32, vs, fs); mesh('curb', vs, fs, plain('curb', (.6, .57, .52), (.42, .37, .34)))
    vs, fs = [], []; box(0, -9.4, 400, 14.4, -1, .14, vs, fs); mesh('pave', vs, fs, pm)
    if FLY:   # 大道後面：草地、灌木和椰子樹
        gr = plain('lawn', (.10, .17, .045), (.05, .075, .028), .95); t = NT(gr.node_tree); b = gr.node_tree.nodes['Principled BSDF']; g = t.noise(t.pos(), .25, 9, .7); gr.node_tree.links.new(t.MX(t.rng(g, .35, .65), (.06, .11, .03) if DAY else (.03, .045, .018), (.17, .23, .08) if DAY else (.07, .09, .034)), b.inputs['Base Color']); gr.node_tree.links.new(t.bump(t.noise(t.pos(), 9, 8, .75), 1, .12), b.inputs['Normal'])
        land(lambda x, y: .1 + min(1.5, (-16.6 - y) * .06) + .3 * noise.noise(Vector((x * .06, y * .06, 5))), -200, 200, -300, -16.5, 200, 140, gr); R = random.Random(8); bushes([(x, y, .5, R.uniform(.5, 1.6)) for x, y in ((R.uniform(-150, 150), -21 - 150 * R.random() ** 1.3) for i in range(1500))])
        for i in range(26): palm(-110 + i * 8.8, -19.5 - (i * 5 % 3) * 3, 6 + (i * 7 % 4) * .5, .6 - (i % 3) * .5, 200 + i % 6, .3)
    vs, fs = [], []; box(0, -2.3, 400, .22, -.5, .17, vs, fs); mesh('curb', vs, fs, plain('curb', (.6, .57, .52), (.42, .37, .34)))
    edge = lambda x: 17.4 + .8 * math.sin(x * .2)
    if FLY:   # 空拍：岸線陡一點、平整一點，浪花浮在水面上，沙灘往兩側鋪遠，才不會有鋸齒、水窪和切齊的一邊
        bh = lambda x, y: -.45 + min(.28 * (edge(x) - y), .36 + .025 * (edge(x) - y)) + .025 * noise.noise(Vector((x * 1.2, y * 1.2, 3))); land(bh, -210, 210, 10.6, 24, 700, 60, sandmat())
        for i, x0 in enumerate(range(-210, 210, 60)): foam(edge, bh, -1.15, 1.5, .012, 5.5 + i, .95, x0, x0 + 60, -.15); foam(edge, bh, .9, 1.3, .03, 25.5 + i, .7, x0, x0 + 60, -.15)
    else: land(lambda x, y: .0 - (y - 10.8) * .055 + .06 * noise.noise(Vector((x * .5, y * .5, 1))), -90, 90, 10.6, 24, 300, 60, sandmat()); foam(edge, lambda x, y: -(y - 10.8) * .055, -.6, 1.6, .02, 5.5, .9, -60, 60, -.45)
    rm = mat('rail', (.75, .74, .72) if DAY else (.5, .46, .44), .35, Metallic=.3); vs, fs = [], []
    for z in (.62, .95, 1.28): box(0, 10.6, 400, .05, z - .025, z + .025, vs, fs)
    for i in range(-60, 61): box(i * 1.9, 10.6, .07, .07, .3, 1.32, vs, fs)
    mesh('rail', vs, fs, rm)
    for q, (x, y, h, l) in enumerate(pick([(-3.6, 9.0, 7.0, .7), (3.9, 8.8, 7.6, -.8), (8.6, 9.2, 6.6, .5), (-8.6, 9.2, 7.2, -.4)], [(-11.5, 9, 5.9, .6), (-5.2, 9.2, 5.4, -.5), (7.6, 8.9, 6.0, -.9), (13.2, 9.1, 5.5, .7), (-17.5, 9, 6, .3), (19, 9, 6, -.4)], [(-19, 9, 4.3, .6), (-11, 9.2, 4.0, -.5), (4.5, 8.9, 4.5, -.7), (11.5, 9.1, 4.1, .7), (19.5, 9, 4.4, -.6), (27, 9.2, 4.0, .5), (-27, 9.1, 4.4, .4)])): palm(x, y, h, l, 31 + q, .15, pick(.95, .9, .72))
    for x in pick([.2, -15, 15], [1.2, -16.5, 17.5], [-17, -3.2, 17, 31]): lamp(x, 7.0, .15, pick(6.2, 5.2, 3.25), True)
    city(*pick((-560, 760, 2300, 60, 1.05), (-900, 1300, 2600, 70, 1.1), (-1500, 1900, 3000, 80, 1)))
    fog(FOGD * .9); cam3(((0, -7.6, 1.75), 25, 7.5), ((0, -8.2, 1.7), 23, 3.2), ((0, -8.2, 1.6), 21, 1.6))


def sc_drive():   # 海岸公路：順著路往前看，路一路彎向海與城市
    cv = lambda y: .0022 * max(0, y - 14) ** 1.75; am = asphalt(); N = 160; ys = [-9 + 230 * (i / N) ** 1.6 for i in range(N + 1)]
    if FLY: ys = [-9 - 5 * i for i in range(60, 0, -1)] + ys; N += 60
    def strip(a, b, z, m, zf=None, name='s'):
        vs = [(cv(y) + o, y, z + (zf(y) if zf else 0)) for y in ys for o in (a, b)]; mesh(name, vs, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)], m)
    strip(-3.7, 3.7, 0, am); w = plain('paint', (.78, .78, .74), (.66, .63, .58), .6); strip(-3.45, -3.32, .012, w); strip(3.32, 3.45, .012, w); yl = plain('ypaint', (.80, .56, .10), (.66, .42, .10), .6)
    vs, fs = [], []
    for i in range(-60 if FLY else 0, 46):
        y = -8 + i * 4.6; a, b = cv(y), cv(y + 2.2); k = len(vs); vs += [(a - .07, y, .014), (a + .07, y, .014), (b + .07, y + 2.2, .014), (b - .07, y + 2.2, .014)]; fs.append((k, k + 1, k + 2, k + 3))
    mesh('dash', vs, fs, yl); pv = wet(plain('pave', (.55, .49, .42), (.34, .29, .26)), .55); strip(3.7, 5.6, .15, pv); strip(-5.6, -3.7, .15, pv)
    for s in (3.7, -3.7):
        vs = [(cv(y) + s, y, z) for y in ys for z in (-.1, .15)]; mesh('curb', vs, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)], pv)
    gm = mat('grass', (.10, .19, .045) if DAY else (.06, .085, .03), .95); t = NT(gm.node_tree); gm.node_tree.links.new(t.bump(t.noise(t.pos(), 9, 8, .75), 1, .12), gm.node_tree.nodes['Principled BSDF'].inputs['Normal'])
    # 左邊是沙灘與海，右邊是草坡與山
    land(lambda x, y: -.05 + (x + 5.5 - cv(y)) * .085 if x < cv(y) - 5.4 else -.4, -42, 6 + (22 if FLY else 0), -9, 226 if FLY else 150, 160, 160 + (80 if FLY else 0), sandmat())
    slope = lambda x, y: (.12 + max(0, x - cv(y) - 6.2) ** 1.25 * .10 + .5 * noise.noise(Vector((x * .13, y * .13, 4))) * min(1, max(0, x - cv(y) - 6) / 4)) if x > cv(y) + 5.5 else -3 if FLY and y > 130 else -.4
    g = t.noise(t.pos(), .7, 8, .7); gm.node_tree.links.new(t.MX(t.rng(g, .35, .65), (.05, .10, .025) if DAY else (.03, .045, .018), (.17, .24, .07) if DAY else (.075, .095, .035)), gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    land(slope, 2, 190, -9, 260, 260, 200, gm); R = random.Random(5); pts = []
    for i in range(900): y = -4 + 150 * R.random() ** 1.5; x = cv(y) + 8.6 + 60 * R.random() ** 1.6; pts.append((x, y, slope(x, y), R.uniform(.35, 1.1) * (1 + (x - cv(y) - 8) * .035)))
    if FLY:
        wave = lambda x, y: noise.noise(Vector((y * .06, 3, x * .02))) * min(1, max(0, (cv(y) - 8 - x) / 5)) * min(1, (-9 - y) / 30)
        land(lambda x, y: max(-3, -.05 + (x + 5.5 - cv(y)) * .085 + wave(x, y)) if x < cv(y) - 5.4 else -.4, -42, 6, -300, -9, 80, 240, sandmat()); land(slope, 2, 190, -300, -9, 180, 200, gm)
        for i in range(1100): y = -4 - 200 * R.random(); x = cv(y) + 8.6 + 90 * R.random() ** 1.4; pts.append((x, y, slope(x, y), R.uniform(.45, 1.1) * (1 + (x - cv(y) - 8) * .03)))
    bushes(pts)
    sea(-12, wind=6, scale=.4, z=-1.1); hills(70, 2600, 420, 330, 5.2, (.10, .18, .08) if DAY else (.06, .08, .055), 900, .003)
    k = pick(1, .88, .7)
    for i in range(9):
        y = pick(5.5, 6, 7) + i * 8.5 + i * i * .4; palm(cv(y) - 6.6, y, (6.6 + (i * 7 % 3) * .5) * k, .9, 51 + i, .0, .95 * k); palm(cv(y) + 6.7, y + 2, (6.4 + (i * 5 % 3) * .5) * k, -.8, 71 + i, .15, .95 * k)
    for i in range(18 if FLY else 0): y = -34 - i * 9.5; palm(-6.6, y, 6.2 + (i * 7 % 3) * .5, .9, 91 + i % 4, .0, .95); palm(6.7, y + 2, 6.0 + (i * 5 % 3) * .5, -.8, 95 + i % 4, .15, .95)
    for i in range(-6 if FLY else 0, 5):
        y = 11 + i * 17; lampx(cv(y) + 5.2, y, 5.6 * k)
    city(*pick((-40, 760, 2100, 64, 1.05), (-160, 1300, 2300, 74, 1.1), (-500, 1900, 2600, 84, 1)))
    fog(FOGD * .9); cam3(((.6, -8, 1.9), 25, 5.5), ((.4, -8, 1.8), 21, 2.4), ((.2, -8, 1.7), 20, 1.4))


def lampx(x, y, h):   # 公路用：燈臂伸向路中間
    n0 = set(bpy.data.objects); lamp(0, 0, .15, h); bpy.context.view_layer.update(); T = Matrix.Translation((x, y, 0))
    for o in set(bpy.data.objects) - n0: o.matrix_world = T @ o.matrix_world


def sc_sky():   # 頁首那條天空：只有天空，底下看得到一點海平線
    sea(-6, scale=.5, wind=6); fog(); camera((0, -5, 3), 26, 3.4)
