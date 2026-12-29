"""
新北其他 20 區（九區在 areas.py）。同一條規矩：看得出是那一區的地形、街屋、橋、海岸；不畫神像、不寫店名。
"""
AREAS.update({'板橋': 'banqiao', '中和': 'zhonghe', '永和': 'yonghe', '土城': 'tucheng', '新店': 'xindian', '汐止': 'xizhi', '瑞芳': 'ruifang', '鶯歌': 'yingge', '三峽': 'sanxia', '深坑': 'shenkeng', '石碇': 'shiding', '坪林': 'pinglin', '烏來': 'wulai', '三芝': 'sanzhi', '石門': 'shimen', '金山': 'jinshan', '萬里': 'wanli', '貢寮': 'gongliao', '雙溪': 'shuangxi', '平溪': 'pingxi'})
GRN = (.085, .16, .06) if DAY else (.05, .075, .045); FARG = (.11, .18, .10) if DAY else (.068, .088, .07)
def bank(y1=12, z=.1, y0=9, dn=.9): return lawn(lambda x, y: z + .1 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - y0) * dn, y1)
def lamps(m, d, w, y=6.2): [lamp(x, y, .1, pick(4.7, 4.3, 3)) for x in pick(m, d, w)]
def ytrees(m, d, w, sd=3): trees(pick(m, d, w), sd)
def slope(f, y1=200, w=260, m=None): return land(f, -w, w, -8, y1, 300, 200, m or grassmat())
def turbine(x, y, z, h, a0=0, m=None):   # 風車
    m = m or steel('turb', (.86, .87, .87), .4); tube([[(x, y, z), (x, y, z + h)]], (h * .030, h * .016), m, 14); boxes([(x, y + h * .02, h * .035, h * .10, z + h - h * .015, z + h + h * .03)], m); vs, fs = [], []
    for q in range(3):
        a = a0 + q * 2.0944; c, s = math.cos(a), math.sin(a); L = h * .56; j = len(vs)
        for u, w in ((.02, .018), (.12, .038), (.5, .022), (1, .005)): vs += [(x + c * L * u - s * h * w * .4, y - h * .035, z + h + s * L * u + c * h * w * .4), (x + c * L * u + s * h * w, y - h * .042, z + h + s * L * u - c * h * w)]
        fs += [(j + 2 * i, j + 2 * i + 1, j + 2 * i + 3, j + 2 * i + 2) for i in range(3)]
    mesh('blade', vs, fs, m)
    if not DAY or WET: bpy.ops.mesh.primitive_uv_sphere_add(radius=h * .012, location=(x, y, z + h * 1.04)); bpy.context.object.data.materials.append(led('tl', (1, .12, .08), 12))
def coast(edge, h=None, y1=60, m=None): bh = h or (lambda x, y: (edge(x) - y) * .075 + .10 * noise.noise(Vector((x * .35, y * .35, 0))) + .05); land(bh, -70, 70, -6, y1, 420, 240, m or sandmat()); return bh
def lighthouse(x, y, z, h, m=None):
    m = m or steel('lh', (.88, .87, .84), .5); vs, fs = [], []; prism(x, y, h * .13, h * .13, z, z + h * .78, vs, fs, n=28, top=.72); prism(x, y, h * .125, h * .125, z + h * .78, z + h * .81, vs, fs, n=28); mesh('lh', vs, fs, m); vs, fs = [], []; prism(x, y, h * .07, h * .07, z + h * .81, z + h * .93, vs, fs, n=16); mesh('lhg', vs, fs, led('lhg', (1, .82, .5), 1 if DAY else 14)); vs, fs = [], []; prism(x, y, h * .085, h * .085, z + h * .93, z + h * 1.02, vs, fs, n=20, top=.15); mesh('lhr', vs, fs, solidm('lhr', (.55, .06, .04), (.25, .03, .02), .4)); tube([[(x + h * .12 * math.cos(a), y + h * .12 * math.sin(a), z + h * .86) for a in [2 * math.pi * i / 20 for i in range(21)]]], h * .006, m, 5)


# ── 板橋：車站前的高樓群，中間是大廣場 ──
def sc_banqiao():
    k, y = pick((.84, 330), (1, 330), (1, 420)); X = pick(6, 34, 90); L = [(X, y, 40, 40, 168 * k, 2), (X - 66, y + 20, 27, 24, 106 * k, 3), (X + 62, y + 10, 27, 24, 118 * k, 1), (X - 112, y - 10, 26, 22, 84 * k, 0), (X + 116, y + 26, 28, 22, 96 * k, 3), (X - 160, y + 16, 28, 22, 98 * k, 1), (X + 168, y, 26, 22, 78 * k, 0), (X - 212, y, 28, 22, 80 * k, 3), (X + 226, y, 26, 22, 90 * k, 1), (X - 270, y + 10, 28, 22, 74 * k, 0), (X - 330, y, 28, 22, 92 * k, 1), (X - 390, y, 28, 22, 70 * k, 3), (X + 290, y, 26, 22, 72 * k, 0)]; towers(L, None, 1.0, 'bq'); st = cmat('stn', 2, (.66, .63, .57) if DAY else (.17, .155, .13), 1); boxes([(X, y - 90, 190, 40, 0, 20), (X, y - 90, 80, 44, 20, 28)], st); boxes([(X, y - 111, 200, 6, 18, 20.5)], solidm('can', (.74, .73, .70), (.30, .29, .27)))
    skyline(0, pick(500, 900, 1700), 560, pick(20, 34, 60), 30, 74, 8); lawn(y1=190, w=300); boxes([(X * .3, 60, 300, 96, -1, .28)], wet(solidm('path', (.46, .43, .39), (.21, .195, .18)), .6)); boxes([(0, y_, 300, .10, .28, .292) for y_ in range(14, 106, 6)] + [(x * 6, 60, .10, 96, .28, .292) for x in range(-25, 26)], solidm('ln2', (.33, .30, .27), (.15, .135, .12))); wm = pond(oval(X * .3 + pick(0, 2, 6), 32, pick(7, 11, 18), 6, wob=0), .36, .22); fm = steel('ftn', (.90, .93, .95), .3) if DAY else led('ftn', (.75, .86, 1), 1.6); C = X * .3 + pick(0, 2, 6); R = random.Random(4); P = []
    for i in range(16):
        a = 6.283 * i / 16; r = pick(4, 6, 9)
        for _ in range(170): t = R.random(); P.append((C + r * math.cos(a) * (1 - t * .8) + R.gauss(0, .05 + .12 * t), 32 + r * .55 * math.sin(a) * (1 - t * .8), .4 + 4.4 * 4 * t * (1 - t * .92) * .55, R.uniform(.02, .055)))
    o = drops_(P, fm); trees([(s * x, y_, .2, h) for s in (-1, 1) for x, y_, h in pick(((8.5, 20, 5), (12, 34, 6), (18, 52, 7)), ((17, 18, 6), (20, 32, 6.4), (30, 48, 7)), ((34, 16, 4.6), (44, 28, 6), (56, 44, 7), (24, 60, 7)))], 5); lamps([-4.4], [-7.5, 10], [-17, 0, 18], 11); posts(row((16, 28, 50), 22, .28) + row((26, 42, 76), 52, .28), .8, 2.4); uplit([(s * x, y_ - 2, 1.2) for s in (-1, 1) for x, y_ in pick(((8.5, 20), (12, 34)), ((17, 18), (20, 32)), ((34, 16), (44, 28)))]); warm([(C, 28, 2)], 5, (.8, .88, 1)); end(((0, -5, 2.4), 32, 7.6), ((0, -5, 2.4), 23, 5.8), ((0, -5, 2.4), 15, 4.4))
def drops_(P, m):
    vs, fs = [], []
    for x, y, z, r in P: i = len(vs); vs += [(x - r, y, z), (x + r, y, z), (x, y - r, z), (x, y + r, z), (x, y, z - r), (x, y, z + r)]; fs += [(i + a, i + b, i + c) for a, b, c in ((0, 2, 5), (2, 1, 5), (1, 3, 5), (3, 0, 5), (2, 0, 4), (1, 2, 4), (3, 1, 4), (0, 3, 4))]
    return mesh('spl', vs, fs, m)


# ── 中和：高架的黃線捷運從公寓群中間穿過去，後面是南勢角的山 ──
def sc_zhonghe():
    slope(lambda x, y: .05 + .1 * noise.noise(Vector((x * .13, y * .13, 8))) + max(0, y - 90) * .05); con = solidm('con', (.68, .67, .64), (.29, .275, .26)); A, Z = pick((48, 8.6), (46, 7.8), (46, 6.8)); C_ = [(-240 + i * 5, A - .0018 * (-240 + i * 5) ** 2 * .6 + .16 * (-240 + i * 5) * .3) for i in range(97)]; viaduct(C_, 9, Z, con, 27, 2, 1.6, .35); f = lambda x: A - .00108 * x * x + .048 * x - 1.6; train(lambda s: (-42 + s, f(-42 + s)), Z - .2, (.84, .85, .84), (.90, .56, .03), pick(3, 4, 5), 17, 2.7, 3.4, .5)
    if not DAY or WET: tube([[(x, y - 4.62, Z + .1) for x, y in C_]], .08, led('bled', (1, .78, .30), 5 if NIGHT else 2), 5)
    hills(*pick((-520, 420), (-900, 760), (-1500, 1400)), 420, pick(190, 165, 120), 18.3, GRN, 620, .003); blocks(*pick((0, 170), (0, 300), (0, 580)), 105, pick(10, 18, 34), 1.1, 61, 0, (13, 26)); blocks(*pick((0, 240), (0, 420), (0, 800)), 190, pick(12, 20, 38), 1.5, 62, 2, (18, 34)); pv = asphalt(); flat(.22, -160, 160, 6, 17, pv, 'rd'); boxes([(i * 5, 11.5, 2.6, .12, .22, .235) for i in range(-30, 31)] + [(0, y, 300, .12, .22, .235) for y in (6.5, 16.5)], plain('paint', (.80, .80, .77), (.55, .52, .48), .6)); pave(17, 20, .4); pave(3, 6, .4); trees([(x, 19, .3, R_) for x, R_ in pick([(-9, 4.6), (3.6, 4.2), (10, 4.8)], [(-21, 5), (-10, 4.6), (4, 4.4), (15, 5)], [(-46, 5), (-32, 4.6), (-18, 5), (-4, 4.6), (12, 5), (28, 4.6), (44, 5)])], 10); [lamp(x, 17.8, .4, pick(5.8, 5.6, 4.8)) for x in pick([-3.2], [-4], [-11, 20])]; end(((0, -5, 2.4), 32, 6.6), ((0, -5, 2.4), 23, 4.4), ((0, -5, 2.4), 16, 3.2))


# ── 永和：新店溪邊，兩座白色圓弧的人行橋 ──
def sc_yonghe():
    sea(11.5, scale=.18, wind=5, z=-1.2); wh = steel('brw', (.88, .88, .86), .4); X, D, k = pick((2, 96, .82), (6, 110, 1), (20, 140, 1)); zd = 8 * k; boxes([(X, D, 900, 9 * k, zd - 1.4 * k, zd)], wh); [rail3([(-280, D + s * 4.2 * k, zd), (280, D + s * 4.2 * k, zd)], 1.1 * k, wh, 2.4 * k, .05 * k) for s in (-1, 1)]; C, W2 = [], 44 * k
    for c in (-1, 0, 1):
        cx = X + c * 2 * W2 * 1.03; N = 40; A = [[(cx + W2 * math.cos(math.pi * i / N), D + s * 4.6 * k, zd - 1 + 17 * k * math.sin(math.pi * i / N)) for i in range(N + 1)] for s in (-1, 1)]; tube(A, .8 * k, wh, 12); C += [[a[i], (a[i][0], a[i][1], zd)] for a in A for i in range(4, 37, 3)]; boxes([(cx + s * W2 * 1.03, D, 4 * k, 8.4 * k, -4, zd - 1.2) for s in ((-1, 1) if c < 0 else (1,))], solidm('con', (.60, .59, .56), (.25, .24, .23)))
        if not DAY or WET: tube([[(x, y - .85 * k, z) for x, y, z in A[0]]], .2 * k, led('al%d' % c, (1, .70, .40) if c else (.60, .78, 1), 6 if NIGHT else 2.4), 6); glow(cx, D - 8, 10, 1600 if NIGHT else 400, (1, .75, .5), 1)
    tube(C, .12 * k, wh, 5); skyline(0, pick(420, 760, 1400), 330, pick(30, 50, 90), 22, 50, 22, .7); hills(-2000, 2000, 2000, 230, 7.4, FARG, 900, .002); bank(); pave(2.6, 5, .24, (.44, .16, .10), (.17, .07, .05), 'track'); ytrees([(4, 7.6, 0, 4.4)], [(11.6, 7.4, 0, 5), (-13.6, 7.6, 0, 4.2)], [(27, 7.4, 0, 3.6), (-30, 7.4, 0, 3.4)]); lamps([-1.6], [-7.4], [-13, 13]); end(((0, -5, 2.2), 32, 5.4), ((0, -5, 2.2), 23, 3.0), ((0, -5, 2.1), 17, 2.2))


# ── 土城：滿山白色的油桐花 ──
def tung(pts, seed=4):   # 開滿白花的樹：葉子外面一層小白花
    trees(pts, seed); R = random.Random(seed + 9); P = []
    for x, y, z, h in pts:
        for _ in range(int(900 / (1 + y * .012))): a = R.uniform(0, 6.283); e = R.uniform(-.35, 1.25); q = h * .43 * R.uniform(.86, 1.08); P.append((x + q * math.cos(a) * math.cos(e), y + q * math.sin(a) * math.cos(e), z + h * .60 + q * .82 * math.sin(e), h * R.uniform(.010, .020) * (1 + y * .006)))
    drops_(P, mat('tung', (.90, .87, .84) if DAY else (.50, .47, .46), .8, (0, 1, 0)))
def sc_tucheng():
    f = lambda x, y: .08 + max(0, y - 16) * .16 + .5 * noise.noise(Vector((x * .06, y * .06, 4))) * min(1, max(0, (y - 8) / 12)); slope(f, 120, 170); R = random.Random(3); P = [((i / 25 * 2 - 1) * pick(28, 48, 88) + R.uniform(-2, 2), 22 + R.uniform(0, 34)) for i in range(26)]; tung([(x, y, f(x, y), R.uniform(6, 9)) for x, y in P if abs(x - 1) > 3.4]); n = 40; st = solidm('stone', (.46, .43, .38), (.21, .195, .175)); X = 1; boxes([(X + 1.6 * math.sin(i * .16), 9 + i * 1.1, 2.6, 1.1, -1, f(X, 9 + i * 1.1) + .16) for i in range(n)], st, 'stair'); drops_([(R.uniform(-1, 1) * pick(9, 16, 30), y, .16 + f(0, y), R.uniform(.03, .06)) for y in [R.uniform(4, 24) for _ in range(900)]], bpy.data.materials['tung']); xs = pick([(-4.9, 9.5, 6)], [(-11.6, 8.6, 6.6), (12.6, 9.6, 6.2)], [(-25, 8.4, 4), (27, 8.8, 4.2)]); tung([(x, y, f(x, y), h) for x, y, h in xs], 7); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 260, pick(170, 150, 105), 16.2, GRN, 620, .003); wd = solidm('woodr', (.40, .27, .17), (.17, .12, .08)); [rail3([(X + s * 2 + 1.6 * math.sin(i * .16), 9 + i * 1.1, f(X, 9 + i * 1.1) + .1) for i in range(0, n, 3)], .9, wd, 2.2, .045) for s in (-1, 1)]; pave(3, 6, .2); lamps([4.2], [6.2], [-13, 13], 7); uplit([(x, y - 2.6, f(x, y) + 1) for x, y in P if abs(x - 1) > 3.4][::2] + [(x, y - 2, 1) for x, y, h in xs], .8); posts([(X + s_ * 2.3 + 1.6 * math.sin(i * .16), 9 + i * 1.1, f(X, 9 + i * 1.1)) for i in range(0, n, 5) for s_ in (-1, 1)]); end(((0, -5, 2.4), 32, 6.4), ((0, -5, 2.4), 23, 4.2), ((0, -5, 2.4), 16, 3))


# ── 新店：碧潭的吊橋、小艇、岩壁 ──
def cliffs(L, col=(.42, .39, .33), dk=(.19, .175, .15), name='cliff'):   # 岩壁：上面長樹
    m = mat(name, col if DAY else dk, .9, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; px, py, pz = t.xyz(t.pos())[:3]; n = t.noise(t.pos(), .16, 10, .7, .8); C = col if DAY else dk; g = (.09, .17, .05) if DAY else (.045, .07, .03); rk = t.MX(t.rng(n, .3, .7), tuple(v * .5 for v in C), tuple(v * 1.25 for v in C)); gz = t.xyz(t.nd('ShaderNodeNewGeometry').outputs['Normal'])[2]; m.node_tree.links.new(t.MX(t.rng(t.M('ADD', gz, t.M('MULTIPLY', t.M('SUBTRACT', n, .5), .9)), .35, .6), rk, g), b.inputs['Base Color']); m.node_tree.links.new(t.bump(t.noise(t.pos(), .9, 9, .75, .5), 1, .7), b.inputs['Normal'])
    for cx, cy, w, d, h, sd in L:
        def f(x, y): u, v = (x - cx) / w, (y - cy) / d; e = max(0, 1 - (abs(u) ** 2.6 + abs(v) ** 2.6)); n_ = noise.fractal(Vector((x * .045, y * .045, sd)), 1, 2.1, 6); return h * min(1, e * 3.4) ** .8 * (.74 + .34 * n_) - 1.6
        land(f, cx - w * 1.05, cx + w * 1.05, cy - d * 1.05, cy + d * 1.05, 260, 110, m, 'cliff')
def sc_xindian():
    sea(10, scale=.10, wind=3, z=-.8); b = bpy.data.materials['water'].node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = {'day': (.01, .13, .11, 1), 'dusk': (.008, .05, .05, 1), 'night': (.008, .03, .045, 1)}[TOD]; D = pick(88, 92, 120); X = pick(3, 10, 30); W2 = pick(44, 62, 80); H_ = 24; zd = 9; red = solidm('twr', (.70, .66, .58), (.30, .28, .24)); wd = solidm('dk', (.50, .20, .12), (.22, .10, .065)); st = steel('cab', (.60, .62, .62) if DAY else (.30, .30, .31), .4); U = [i / 60 * 2 - 1 for i in range(61)]
    for s in (-1, 1): boxes([(X + s * W2, D + q * 2.6, 2.2, 1.8, -4, H_) for q in (-1, 1)] + [(X + s * W2, D, 1.9, 3.8, z, z + 1.5) for z in (H_ - 1.9, H_ * .72)], red)
    zc = lambda u: zd + 2.4 + (H_ - zd - 2.6) * u * u; zf = lambda u: zd + 1.1 * (1 - u * u); tube([[(X + W2 * u, D + s * 2.5, zc(u)) for u in U] for s in (-1, 1)] + [[(X + q * W2, D + s * 2.5, H_ - .1), (X + q * (W2 + 46), D + s * 2.5, 6)] for q in (-1, 1) for s in (-1, 1)], .22, st, 7); tube([[(X + W2 * u, D + s * 2.5, zc(u)), (X + W2 * u, D + s * 2.5, zf(u))] for u in U[1:-1] for s in (-1, 1)], .06, st, 4); vs = [(X + W2 * u, D + y, zf(u) + z) for u in U for y, z in ((-2.4, 0), (2.4, 0), (2.4, -.5), (-2.4, -.5))]; mesh('deck', vs, [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(60) for j in range(4)], wd); [rail3([(X + W2 * u, D + s * 2.4, zf(u)) for u in U], 1.1, st, 2.4, .05) for s in (-1, 1)]
    if not DAY or WET: tube([[(X + W2 * u, D - 2.75, zc(u)) for u in U]], .16, led('bl1', (1, .76, .40), 6 if NIGHT else 2.4), 5); tube([[(X + W2 * u, D - 2.55, zf(u) - .3) for u in U]], .14, led('bl2', (.45, .62, 1) if NIGHT else (1, .7, .45), 6 if NIGHT else 2.4), 5); [glow(X + W2 * q, D - 6, 6, 1400 if NIGHT else 300, (.75, .8, 1), 1) for q in (-.5, 0, .5)]
    cliffs(pick([(-66, 130, 42, 26, 40, 2), (72, 150, 44, 30, 34, 5)], [(-104, 134, 60, 28, 44, 2), (118, 150, 66, 30, 34, 5)], [(-150, 170, 100, 30, 46, 2), (190, 180, 110, 30, 38, 5)])); land(lambda x, y: -1.4 + 2.4 * min(1, max(0, (y - 172) / 8)), -500, 500, 168, 330, 120, 40, grassmat()); R = random.Random(5); trees([(R.uniform(-1, 1) * pick(90, 150, 260), 184 + R.uniform(0, 40), 1, R.uniform(7, 13)) for _ in range(46)], 6); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 340, pick(220, 190, 130), 5.6, GRN, 620, .003); skyline(pick(30, 60, 120), pick(90, 150, 260), 250, pick(4, 6, 9), 26, 52, 33)
    C = [(.86, .84, .78), (.80, .12, .08), (.95, .62, .08), (.05, .42, .50)]; P = pick([(-2.6, 20, 0), (2.2, 27, 1), (-6, 34, 2)], [(-7, 20, 0), (-1.4, 25, 1), (6.6, 22, 2), (-13, 34, 3)], [(-15, 19, 0), (-7, 24, 1), (4, 20, 2), (13, 26, 3), (22, 20, 0)])   # 腳踏小艇
    for i, (x, y, q) in enumerate(P): m = steel('pd%d' % q, C[q], .3); vs, fs = [], []; [prism(x + s * .62, y, .30, 1.5, -.9, -.35, vs, fs, n=18) for s in (-1, 1)]; box(x, y, 1.5, 1.9, -.40, -.2, vs, fs); box(x, y + .5, 1.3, .2, -.2, .35, vs, fs); mesh('pdl', vs, fs, m); boxes([(x, y, 1.7, 2.1, .95, 1.03)], steel('cnp', (.88, .87, .84), .5)); tube([[(x + a * .75, y + c * .9, -.2), (x + a * .75, y + c * .9, .95)] for a in (-1, 1) for c in (-1, 1)], .03, st, 5)
    bank(11, .1, 8); pave(2.6, 5, .24); rail3([(-90, 7.8, .1), (90, 7.8, .1)], 1, st, 2.2); lamps([-3.8], [-9.4, 11.5], [-19, 18]); end(((0, -5, 2.4), 32, 6.0), ((0, -5, 2.4), 23, 3.8), ((0, -5, 2.3), 16, 2.8))


# ── 汐止：河谷裡的高樓、兩層的高速公路、山 ──
def sc_xizhi():
    sea(11.5, scale=.14, wind=4, z=-1.2); con = solidm('con', (.64, .63, .60), (.27, .26, .24)); far = 76; land(lambda x, y: -1.8 + 3.2 * min(1, max(0, (y - far) / 7)) + max(0, y - 120) * .10, -600, 600, far - 4, 330, 200, 60, grassmat()); C_ = [(-460 + i * 14, 118 + .0010 * (-460 + i * 14) ** 2 * .5) for i in range(66)]; viaduct(C_, 15, 17, con, 34, 2.8, 2, .9); viaduct([(x, y - 22) for x, y in C_], 13, 10, con, 34, 2.4, 2, .9)
    if not DAY or WET: [tube([[(x, y + o, z) for x, y in C_]], .15, led('bled', (1, .70, .38), 6 if NIGHT else 2.4), 5) for o, z in ((-7.6, 18.1), (-28.6, 11.1))]
    R = random.Random(12); cs = [(.13, .32, .55), (.75, .10, .06), (.80, .78, .74), (.85, .55, .06)]; ms = [steel('cg%d' % i, c, .35) for i, c in enumerate(cs)]; gl = solidm('cgl', (.03, .04, .05), rough=.1)   # 路上的貨車與巴士
    for i in range(pick(7, 10, 18)): x = (i + R.uniform(.2, .8)) / pick(7, 10, 18) * pick(130, 230, 420) - pick(65, 115, 210); y = 118 + .0005 * x * x - 26; L_ = R.choice((4.4, 9, 12)); boxes([(x, y + 1, L_, 2.4, 10.6, 10.6 + (1.5 if L_ < 5 else 3.2))], ms[i % 4]); boxes([(x, y + 1, L_ * .8, 2.5, 11.4 if L_ < 5 else 12.2, 11.9 if L_ < 5 else 13.2)], gl)
    skyline(pick(-10, -20, -40), pick(260, 440, 840), 185, pick(17, 28, 52), 38, 84, 41, .85, .55); hills(*pick((-560, 560), (-1000, 1000), (-1600, 1600)), 400, pick(260, 230, 160), 21.4, GRN, 620, .0028); trees([(R.uniform(-1, 1) * pick(60, 100, 180), far + 8 + R.uniform(0, 8), 1, R.uniform(4, 7)) for _ in range(34)], 3); bank(); pave(2.6, 5, .24, (.44, .16, .10), (.17, .07, .05), 'track'); rail3([(-90, 8.4, .1), (90, 8.4, .1)], 1, steel('rl', (.72, .72, .70) if DAY else (.42, .40, .38)), 2.2); ytrees([(-4.2, 7.4, 0, 4.4)], [(-12, 7.2, 0, 5)], [(-28, 7.2, 0, 3.6), (29, 7.2, 0, 3.4)]); lamps([3.8], [8.6], [-12, 12]); end(((0, -5, 2.3), 32, 7.4), ((0, -5, 2.3), 23, 5.0), ((0, -5, 2.2), 15, 3.8))


# ── 瑞芳：九份的山城，一階一階的房子、紅燈籠、遠遠看到海 ──
def hillhouses(f, x0, x1, y0, y1, n, seed, k=1.0, cols=None):   # 山坡上一間一間的房子
    R = random.Random(seed); C = cols or [(.66, .62, .55), (.50, .47, .43), (.60, .42, .32), (.34, .42, .46)]; ms = [solidm('hh%d%d' % (seed, i), c, tuple(v * .34 for v in c)) for i, c in enumerate(C)]; rf = [solidm('hf%d' % i, c, tuple(v * .4 for v in c), .7) for i, c in enumerate(((.08, .08, .085), (.40, .15, .10), (.24, .26, .28)))]; lit = LIT('hlit'); B, F_, G = [[] for _ in C], [[] for _ in rf], []; pts = []
    for i in range(n * 6):
        if len(pts) >= n: break
        x, y = R.uniform(x0, x1), y0 + (y1 - y0) * R.random(); w, d, h = R.uniform(5, 9) * k, 5.5 * k, R.uniform(3.2, 7.4) * k
        if any(abs(x - a) < (w + b) * .52 and abs(y - c) < 6.2 * k for a, c, b in pts): continue
        pts.append((x, y, w)); z = f(x, y); q = R.randrange(len(C)); B[q].append((x, y, w, d, z - 5 * k, z + h)); F_[R.randrange(3)].append((x, y - .2 * k, w + .8 * k, d + 1.1 * k, z + h, z + h + .34 * k))
        for r in range(int(h / (2.9 * k))):
            for c in range(int(w / (1.9 * k))):
                if R.random() < .82: G.append((x + (c - (int(w / (1.9 * k)) - 1) / 2) * 1.8 * k, y - d / 2 - .03, 1.0 * k, .08, z + (.9 + r * 2.9) * k, z + (2.2 + r * 2.9) * k))
    [boxes(b, m, 'hh') for b, m in zip(B, ms)]; [boxes(b, m, 'hf') for b, m in zip(F_, rf)]; boxes(G, lit if not DAY or WET else solidm('hgl', (.10, .13, .15), rough=.1), 'win'); return pts
def sc_ruifang():
    X = pick(3, 9, 20); f = lambda x, y: -3 + 40 * min(1, max(0, (x - X + 24 + (y - 20) * .22) / pick(42, 62, 100))) ** 1.15 * min(1, max(0, (y - 30) / 60)) + 1.4 * noise.noise(Vector((x * .05, y * .05, 2))) - max(0, (y - 160)) * .1; sea(16, scale=.35, wind=6, z=-3.4); land(f, X - 40, 260, 9, 170, 300, 160, grassmat()); P = hillhouses(f, X - 8, pick(44, 78, 130), 48, 150, pick(80, 130, 190), 5, .86); lantern_([(x + R_, y - 3.6, f(x, y) + 2.9) for x, y, w in P for R_ in (-1.6, 0, 1.6) if y < 120], .34)
    if not DAY or WET: [glow(x, y - 4.4, f(x, y) + 2.8, 130 if NIGHT else 50, (1, .34, .14), .4) for x, y, w in P[:pick(26, 40, 56)]]
    hills(*pick((-900, -90), (-1500, -170), (-2400, -300)), 900, pick(330, 290, 220), 12.4, FARG, 900, .002); hills(*pick((40, 700), (90, 1200), (160, 2000)), 330, pick(260, 230, 170), 3.4, GRN, 620, .003); boats(); boxes([(0, 1.5, 200, 13, -1, .1)], wet(solidm('path', (.40, .375, .34), (.19, .175, .16)), .6)); rail3([(-90, 7.6, .1), (90, 7.6, .1)], 1.05, steel('rl', (.30, .30, .31), .5), 1.8, .045); boxes([(0, 7.6, 200, .5, -3, .32)], solidm('stone', (.42, .40, .36), (.20, .185, .17))); x = pick(-4.6, -11.5, -25); lantern_([(x + i * pick(1.15, 1.9, 3.6), 6.8, 3.7 - .5 * math.sin(math.pi * i / 8)) for i in range(9)], .24); tube([[(x + i * pick(1.15, 1.9, 3.6), 6.8, 4.0 - .5 * math.sin(math.pi * i / 8)) for i in range(9)]] + [[(x + q * pick(9.2, 15.2, 28.8), 6.8, 0), (x + q * pick(9.2, 15.2, 28.8), 6.8, 4.1)] for q in (0, 1)], .035, solidm('wire', (.06, .05, .05)), 6); warm([(x + pick(4.6, 7.6, 14), 5.6, 3.2)], 2.4, (1, .36, .16)); end(((0, -5, 2.6), 32, 7.4), ((0, -5, 2.6), 23, 5.4), ((0, -5, 2.5), 15, 4.4))


# ── 鶯歌：燒陶的方煙囪、陶甕 ──
def pots(P, seed=3):   # 陶甕：幾種釉色
    R = random.Random(seed); C = [(.36, .12, .06), (.06, .20, .26), (.62, .52, .36), (.10, .11, .10), (.24, .30, .16)]; ms = [mat('pot%d' % i, c if DAY else tuple(v * .5 for v in c), .16, (0, 0, 1), Coat_Weight=.6) for i, c in enumerate(C)]
    for i, (x, y, z, s) in enumerate(P):
        k = i % 3; pf = [[(0, .28), (.12, .42), (.35, .52), (.6, .48), (.8, .30), (.9, .24), (1, .28)], [(0, .30), (.2, .50), (.5, .56), (.72, .50), (.8, .44), (.86, .46), (.88, .42)], [(0, .20), (.15, .30), (.4, .36), (.65, .26), (.9, .15), (1.15, .13), (1.25, .20)]][k]; n = 28; vs = [(x + r * s * math.cos(2 * math.pi * j / n), y + r * s * math.sin(2 * math.pi * j / n), z + h * s) for h, r in pf for j in range(n)] + [(x + r * s * .85 * math.cos(2 * math.pi * j / n), y + r * s * .85 * math.sin(2 * math.pi * j / n), z + h * s - .1 * s) for h, r in pf[-1:] for j in range(n)]; m = len(pf); mesh('pot', vs, [(a * n + j, a * n + (j + 1) % n, (a + 1) * n + (j + 1) % n, (a + 1) * n + j) for a in range(m) for j in range(n)], ms[R.randrange(5)], True)
def brickmat(n='brk', c=(.42, .145, .085)):
    m = mat(n, c if DAY else tuple(v * .48 for v in c), .85, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; bt = t.nd('ShaderNodeTexBrick'); uv = t.nd('ShaderNodeCombineXYZ'); px, py, pz = t.xyz(t.pos())[:3]; m.node_tree.links.new(t.M('ADD', px, py), uv.inputs[0]); m.node_tree.links.new(pz, uv.inputs[1]); m.node_tree.links.new(uv.outputs[0], bt.inputs['Vector']); bt.inputs['Scale'].default_value = 2.6; q = 1 if DAY else .48
    for i, v in enumerate((c, tuple(a * .75 for a in c), (.56, .48, .40))): bt.inputs[i + 1].default_value = (*(a * q for a in v), 1)
    bt.inputs['Mortar Size'].default_value = .012; m.node_tree.links.new(bt.outputs[0], b.inputs['Base Color']); return m
def sc_yingge():
    bk = brickmat(); lawn(y1=130, w=200); boxes([(0, 8, 300, 26, -1, .12)], wet(solidm('path', (.44, .36, .29), (.20, .165, .135)), .6)); rf = solidm('hroof', (.20, .19, .19), (.10, .095, .095), .7); n = pick(4, 6, 10); w = pick(9, 11, 12); lit = LIT(); Y = 27; W_, G_ = [], []
    for i in range(n):   # 鋸齒屋頂的窯廠
        x = (i - (n - 1) / 2) * w; vs = [(x - w / 2, Y, 0), (x + w / 2, Y, 0), (x + w / 2, Y, 5.2), (x - w / 2, Y, 5.2 + 3.0), (x - w / 2, Y + 16, 0), (x + w / 2, Y + 16, 0), (x + w / 2, Y + 16, 5.2), (x - w / 2, Y + 16, 8.2)]; mesh('kf', vs, [(0, 1, 2, 3), (5, 4, 7, 6), (4, 0, 3, 7), (1, 5, 6, 2)], bk); mesh('kr', [(x - w / 2 - .1, Y - .6, 8.5), (x + w / 2, Y - .6, 5.4), (x + w / 2, Y + 16, 5.4), (x - w / 2 - .1, Y + 16, 8.5)], [(0, 1, 2, 3), (3, 2, 1, 0)], rf); P = [(x - 1.6 * math.cos(a), Y - .05, 1.5 + 1.6 * math.sin(a)) for a in [math.pi * j / 16 for j in range(17)]] + [(x + 1.6, Y - .05, .1), (x - 1.6, Y - .05, .1)]; mesh('kd', P, [tuple(range(len(P)))], lit if not DAY or WET else solidm('dark', (.05, .045, .04))); tube([P[:17]], .14, solidm('stone', (.55, .50, .43), (.25, .22, .19)), 6); warm([(x, Y - 1.6, 2)], 1, (1, .45, .18))
    for x, y, h in pick(((-5.5, 45, 24), (8, 52, 28)), ((-13, 46, 24), (8.5, 48, 28), (26, 58, 26)), ((-46, 50, 16), (-16, 48, 18), (22, 50, 19.5), (52, 56, 17))): vs, fs = [], []; prism(x, y, 2.0, 2.0, 0, h, vs, fs, n=4, top=.62); mesh('chm', vs, fs, bk); boxes([(x, y, 2.1, 2.1, h - 1, h), (x, y, 2.4, 2.4, h - 4, h - 3.4)], bk); tube([[(x + a * 1.2, y + b * 1.2, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for z in (h * .3, h * .5, h * .7)], .07, solidm('band', (.15, .14, .14)), 5)
    steam([(pick(-5.5, -13, -16), pick(45, 46, 48), pick(24, 24, 18), 2.6, 12)]) if not WET else None; R = random.Random(2); pots([(x + R.uniform(-.2, .2), 16 + R.uniform(-1.6, 2.6), .12, R.uniform(.8, 1.7)) for x in [(i / pick(9, 15, 27) * 2 - 1) * pick(9, 17, 32) for i in range(pick(10, 16, 28))] if abs(x) > 1.4], 6); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 320, pick(130, 120, 90), 2.9, GRN, 620, .003); lamps([-3.4], [-7.2, 9.5], [-17, 0, 17], 11); end(((0, -5, 2.4), 32, 6.6), ((0, -5, 2.4), 23, 4.8), ((0, -5, 2.4), 15, 4.6))


# ── 三峽：紅磚拱廊的老街，往裡面看進去 ──
def streetrow(side, X, y0, n, uw, h, seed, cols, wall=None):   # 街屋沿著 y 方向排：正面朝向街道（x = side*X）
    objs0 = set(bpy.data.objects); oldrow(0, n, uw, 0, h, cols, seed); bpy.context.view_layer.update(); T = Matrix.Translation((side * X, y0 + (n * uw if side < 0 else 0), 0)) @ Matrix.Rotation(-math.pi / 2 if side < 0 else math.pi / 2, 4, 'Z') if False else (Matrix.Translation((X, y0 + n * uw, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') if side > 0 else Matrix.Translation((-X, y0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    for o in set(bpy.data.objects) - objs0: o.matrix_world = T @ o.matrix_world
def sc_sanxia():
    boxes([(0, 60, 60, 150, -1, .05)], wet(solidm('path', (.44, .38, .32), (.20, .175, .15), .75), .6)); boxes([(0, y, 60, .06, .05, .062) for y in range(-4, 120, 3)] + [(x, 60, .06, 150, .05, .062) for x in (-3, -1.5, 0, 1.5, 3)], solidm('ln2', (.31, .26, .22), (.14, .12, .105))); X = pick(5.2, 7.5, 11.5); C = [(.42, .14, .085), (.46, .165, .10), (.38, .125, .075)]; y0 = pick(2, 3, 6); [streetrow(s, X, y0, 15, 5, 7.6, 3 + s, C) for s in (-1, 1)]; [lantern_([(s * (X - .7), y0 + i * 5, 3.5) for i in range(1, 13)], .27) for s in (-1, 1)]; hills(-300, 300, 220, 110, 2.6, GRN, 400, .004); warm([(s * X * .5, y, 3.4) for s in (-1, 1) for y in (6, 16, 28, 42)], 1.6); [lamp(s * X * .62, y, .05, 4.6) for s, y in ((1, 17), (-1, 32))]; end(((0, -5, 2.5), 26, 7.0), ((0, -5, 2.5), 21, 4.6), ((0, -5, 2.5), 16, 3.4))


# ── 深坑：溪邊老街、石拱橋、大榕樹 ──
def archbridge(X, D, w, h, n, m, wd=5, k=1):   # 一孔一孔的拱橋
    aw = w / n; vs, fs = [], []; P = [(-w / 2 - 6, -3), (-w / 2 - 6, h)]; top = [(-w / 2 - 6, h), (w / 2 + 6, h)]; bot = []
    for i in range(n):
        cx = -w / 2 + aw * (i + .5); r = aw * .41; bot += [(cx - r, -3)] + [(cx - r * math.cos(a), h * .16 + min(h * .66, r) * math.sin(a)) for a in [math.pi * j / 18 for j in range(19)]] + [(cx + r, -3)]
    poly = [(-w / 2 - 6, -3)] + bot + [(w / 2 + 6, -3), (w / 2 + 6, h), (-w / 2 - 6, h)]; N = len(poly); vs = [(X + a, D + s * wd / 2, b) for s in (-1, 1) for a, b in poly]; mesh('ab', vs, [tuple(range(N)), tuple(range(2 * N - 1, N - 1, -1))] + [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)], m); return aw
def sc_shenkeng():
    sea(9.8, scale=.10, wind=3, z=-1.2); st = brickmat('stbr', (.46, .43, .38)); X, D = pick((2, 44), (6, 44), (18, 56)); w = pick(38, 48, 56); archbridge(X, D, w, 4.4, 3, st); boxes([(X, D + s * 2.4, w + 13, .4, 4.4, 5.2) for s in (-1, 1)] + [(X + (i - 6) * w / 12, D + s * 2.4, .6, .6, 4.4, 5.7) for i in range(13) for s in (-1, 1)], st); far = 60; land(lambda x, y: -1.8 + 8.4 * min(1, max(0, (y - far) / 7)) + max(0, y - 90) * .08, -400, 400, far - 4, 230, 160, 40, grassmat()); [land(lambda x, y, s=s: -2 + 6.4 * min(1, max(0, (s * (x - X) - w / 2 - 1) / 7)) * min(1, max(0, (y - D + 6) / 4)), X + (w / 2 if s > 0 else -w / 2 - 90), X + (w / 2 + 90 if s > 0 else -w / 2), D - 7, far + 6, 90, 60, bpy.data.materials['lawn2']) for s in (-1, 1)]; o0 = set(bpy.data.objects); n = pick(12, 20, 36); oldrow(-n * 5 / 2 + X, n, 5, 0, 8, [(.45, .16, .10), (.52, .40, .30), (.42, .15, .09), (.56, .50, .42)], 8); bpy.context.view_layer.update(); T = Matrix.Translation((0, 74, 6.6))
    for o in set(bpy.data.objects) - o0: o.matrix_world = T @ o.matrix_world
    hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 260, pick(190, 165, 115), 14.7, GRN, 620, .003); trees(pick([(-11, 68, 6.4, 9)], [(-24, 68, 6.4, 9), (31, 69, 6.4, 8)], [(-50, 70, 6.4, 9), (50, 70, 6.4, 9)]), 5)
    if not DAY or WET: [glow(X + (i - 1) * w / 3, D, 1.4, 900 if NIGHT else 240, (1, .66, .34), .6) for i in range(3)]
    bank(11, .1, 8); pave(2.6, 5, .24); rail3([(-90, 7.8, .1), (90, 7.8, .1)], .95, solidm('woodr', (.40, .27, .17), (.17, .12, .08)), 2, .05); ytrees([(-4.6, 7, 0, 5.2)], [(-11.8, 6.8, 0, 6)], [(-27, 7, 0, 4), (32, 7, 0, 3.8)]); lamps([3.6], [9.4], [-13, 14]); end(((0, -5, 2.5), 32, 5.8), ((0, -5, 2.5), 23, 3.8), ((0, -5, 2.4), 17, 2.6))


# ── 石碇：千島湖，碧綠湖水裡一座一座的小山頭 ──
def sc_shiding():
    sea(20, scale=.06, wind=2, z=0); b = bpy.data.materials['water'].node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = {'day': (.012, .20, .17, 1), 'dusk': (.010, .07, .065, 1), 'night': (.010, .04, .055, 1)}[TOD]; m = mat('isl', GRN, .9, (0, 0, 1)); t = NT(m.node_tree); q = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.pos())[2]; n = t.noise(t.pos(), .25, 9, .7); g = t.MX(t.rng(n, .35, .65), tuple(v * .55 for v in GRN), tuple(v * 1.3 for v in GRN)); m.node_tree.links.new(t.MX(t.rng(z, .8, 1.7), (.42, .33, .22) if DAY else (.17, .135, .095), g), q.inputs['Base Color']); m.node_tree.links.new(t.bump(n, 1, .8), q.inputs['Normal']); I = pick([(-16, 84, 15, 9), (17, 100, 17, 12), (-34, 130, 22, 15), (2, 150, 20, 11), (36, 165, 26, 18), (-10, 205, 34, 20)], [(-34, 84, 19, 10), (26, 92, 20, 13), (-72, 126, 30, 17), (-4, 132, 22, 11), (66, 140, 34, 19), (24, 190, 34, 16), (-52, 200, 44, 24)], [(-70, 92, 28, 10), (34, 96, 26, 12), (-130, 140, 40, 17), (-14, 140, 28, 11), (110, 146, 46, 18), (64, 200, 44, 16), (-76, 210, 54, 22), (190, 190, 60, 22)])
    I = [(a * 1.12, c + 40, r * .86, h * .92) for a, c, r, h in I]; H = lambda x, y: max(-3 + (h + 3) * math.exp(-(((x - a) / r) ** 2 + ((y - c) / (r * .62)) ** 2) ** .95) * (1 + .34 * noise.noise(Vector((x * .07, y * .07, a)))) for a, c, r, h in I); land(H, -300, 300, 90, 330, 520, 220, m); R = random.Random(4); T_ = []
    while len(T_) < pick(110, 170, 240):
        a, c, r, h = R.choice(I); x, y = a + r * R.gauss(0, .55), c + r * .6 * R.gauss(0, .5); z_ = H(x, y)
        if z_ > 1.6: T_.append((x, y, z_, R.uniform(2.2, 4)))
    bushes(T_, 3); hills(*pick((-560, 560), (-1000, 1000), (-1700, 1700)), 330, pick(190, 165, 120), 25.1, GRN, 620, .003); hills(-2400, 2400, 1500, 470, 6.6, FARG, 900, .002); f = lambda x, y: 21.5 + .3 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - 9) * 1.1; lawn(f, 18); teahill(lambda x, y: 21.2, -90, 90, 7.2, 9.6, 2.3); posts([(x, y, z - .1) for x, y, z in row((4, 8, 15), 6.3, 21.5)], .6, 1.2); [boxes([(x, y, 3.4, 1.4, -.2, .5), (x + .3, y, 1.8, 1.2, .5, 1.7)], solidm('fbw', (.86, .85, .81), (.42, .41, .39), .4)) for x, y in (pick(((2, 104),), ((4, 108), (-22, 104)), ((8, 110), (-34, 104), (60, 112))))]; [glow(x, y - 3, 3, 1600 if NIGHT else 300) for x, y in (pick(((2, 104),), ((4, 108), (-22, 104)), ((8, 110), (-34, 104), (60, 112)))) if not DAY or WET]; uplit([(a, c - r * .8, 5) for a, c, r, h in I], 14, (.80, .86, 1)); end(((0, -5, 24.8), 30, .6), ((0, -5, 24.8), 23, -.9), ((0, -5, 24.6), 21, -1.3))


# ── 坪林：一層一層的茶園梯田 ──
def sc_pinglin():
    g = lambda x, y: max(0, y - 20) * .30 + 6 * noise.noise(Vector((x * .013, y * .013, 6.2))) * min(1, max(0, (y - 14) / 26)) + 2; st = 2.3
    def f(x, y): v = g(x, y) / st; k = math.floor(v); u = v - k; return st * (k + max(0, (u - .72) / .28) ** 1.5) * min(1, max(0, (y - 11) / 7)) + .05
    m = mat('terr', (.26, .19, .11) if DAY else (.11, .085, .055), .95, (0, 0, 1)); land(f, -170, 170, -8, 118, 420, 420, m); L = {}; tm = None
    lv = []; Rr = random.Random(5)
    for k in range(1, 15):   # 沿著每一階的邊種一到兩排茶
        for off in (.16, .50):
            run = []
            for i in range(171):
                x = -170 + 2 * i; y = None; lo, hi = 14, 116
                if g(x, lo) / st > k + off or g(x, hi) / st < k + off: 
                    if len(run) > 3: lv.append(run)
                    run = []; continue
                for _ in range(18): md = (lo + hi) / 2; lo, hi = (md, hi) if g(x, md) / st < k + off else (lo, md)
                run.append((x, lo, f(x, lo) + .22))
            if len(run) > 3: lv.append(run)
    teahill(lambda x, y: max(.1, f(x, y)), -90, 90, 7.4, 25, 2.1); tube(lv, .78, bpy.data.materials['tea'], 9, 'tea'); lawn(lambda x, y: .06, 13); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 260, pick(260, 225, 150), 17.6, GRN, 620, .003); R = random.Random(8); trees([(R.uniform(-1, 1) * 150, 112 + R.uniform(0, 5), f(0, 112), R.uniform(7, 11)) for _ in range(40)], 4); X = pick(4, 12, 24); o0 = set(bpy.data.objects); hut(X, 0, 9, 5, 3.2); bpy.context.view_layer.update(); T = Matrix.Translation((0, 48, f(X, 48) + .1))
    for o in set(bpy.data.objects) - o0: o.matrix_world = T @ o.matrix_world
    pave(2.6, 5, .2); lamps([-3.6], [-8], [-14, 13]); posts([(x, y, f(x, y) + .3) for y in (15, 25, 38, 55, 78, 100) for x, _, _ in row((6 + y * .5, 10 + y * .7, 18 + y * 1.2), y, 0, (4, 6, 9))], .9, 3.2); end(((0, -5, 2.6), 32, 7.4), ((0, -5, 2.6), 23, 5.2), ((0, -5, 2.6), 21, 3.0))


# ── 烏來：瀑布、溪谷、森林小火車 ──
def waterfall(X, y, w, z0, z1, seed=2, at=None):
    m = mat('wfall', (.86, .90, .92) if DAY else (.44, .48, .56), .5, (1, 0, 0)); t = NT(m.node_tree); mp = t.nd('ShaderNodeMapping'); t.t.links.new(t.pos(), mp.inputs[0]); mp.inputs['Scale'].default_value = (2.2, 1, .16); n = t.noise(mp.outputs[0], 1.6, 8, .7, .3); px = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[0]; e = t.rng(t.M('ABSOLUTE', t.M('SUBTRACT', px, X)), w * .30, w * .5, 0, .5); m.node_tree.links.new(t.M('MULTIPLY', t.M('SUBTRACT', t.M('SUBTRACT', n, e), .33), 5, clamp=True), m.node_tree.nodes['Principled BSDF'].inputs['Alpha']); vs, fs = [], []; N, K = 16, 30
    for l in range(3):
        b = len(vs)
        for j in range(K + 1):
            v = j / K; z = z1 + (z0 - z1) * v; yy = (at(z) if at else y)
            for i in range(N + 1): u = i / N - .5; vs.append((X + u * w * (1 + .25 * v) + l * .13, yy - l * .35 - (1.2 if at else 2.2 * min(1, v * 5) ** .5) - .4 * noise.noise(Vector((u * 5, v * 6, l + seed))), z))
        fs += [(b + j * (N + 1) + i, b + j * (N + 1) + i + 1, b + (j + 1) * (N + 1) + i + 1, b + (j + 1) * (N + 1) + i) for j in range(K) for i in range(N)]
    mesh('wfall', vs, fs, m, True)
def sc_wulai():
    X = pick(-3, -12, -26); sea(9.5, scale=.12, wind=3, z=-1.6); b = bpy.data.materials['water'].node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = {'day': (.015, .18, .17, 1), 'dusk': (.012, .065, .065, 1), 'night': (.010, .04, .055, 1)}[TOD]; H = pick(48, 46, 34); w = pick(60, 100, 170); f = lambda x, y: -3 + H * (min(1, max(0, (y - 74 - 5 * noise.noise(Vector((x * .06, 3, 0))) - 5 * math.exp(-((x - X) / 8) ** 2)) / 11)) ** .8) * (.86 + .3 * noise.fractal(Vector((x * .035, y * .035, 4)), 1, 2.1, 5) - .10 * math.exp(-((x - X) / 6) ** 2)) + max(0, y - 90) * .35
    cliffs([], (.34, .33, .29), (.16, .15, .135)); land(f, -w * 3, w * 3, 58, 190, 460, 200, bpy.data.materials['cliff'], 'cliff'); yw = 74 - 6; z1 = f(X, pick(91, 91, 98)) - 1; at = lambda z: min([60 + i * .25 for i in range(160) if f(X, 60 + i * .25) >= z] or [91]) - .6; waterfall(X, 79, pick(7, 9, 9), -1.6, z1, 2, at); steam([(X, 71, -1.6, pick(7, 9, 9), 8)]); R = random.Random(6); T_ = []
    for _ in range(pick(150, 260, 420)): x, y = R.uniform(-1, 1) * w * 1.3, R.uniform(86, 150); T_.append((x, y, f(x, y) - .5, R.uniform(2.6, 5))) if abs(x - X) > 5 else None
    bushes(T_, 4); bushes([(x, 70 + R.uniform(-2, 3), -1, R.uniform(1.6, 3.2)) for x in [R.uniform(-1, 1) * w for _ in range(80)] if abs(x - X) > 8], 5); rocks([(R.uniform(-1, 1) * w * .8, R.uniform(18, 66), -1.6, R.uniform(.8, 2.4), .6) for _ in range(pick(18, 26, 40))]); bank(11, .1, 8)
    rl = steel('rail', (.45, .43, .41), .3); tube([[(-90, y, .34), (90, y, .34)] for y in (4.7, 5.5)], .04, rl, 6); boxes([(i * .6, 5.1, .2, 1.4, .1, .24) for i in range(-150, 151)], solidm('slp', (.28, .20, .14), (.13, .095, .07))); C = [(.72, .06, .04), (.05, .32, .16), (.86, .58, .06)]; x0 = pick(-1.2, 2, 6)   # 台車：一節一節開放的小車廂
    for c in range(3): x = x0 + c * 2.9; m = steel('trl%d' % c, C[c], .35); boxes([(x, 5.1, 2.4, 1.3, .55, 1.15), (x, 5.1, 2.6, 1.5, 2.35, 2.47)], m); tube([[(x + a * 1.1, 5.1 + e * .6, 1.1), (x + a * 1.1, 5.1 + e * .6, 2.4)] for a in (-1, 0, 1) for e in (-1, 1)], .035, m, 6); boxes([(x + a * .55, 5.1, .1, 1.1, 1.1, 1.6) for a in (-1, 1)], m)
    rail3([(-90, 7.6, .1), (90, 7.6, .1)], .95, solidm('woodr', (.40, .27, .17), (.17, .12, .08)), 2, .05); lamps([-3.9], [-7.6], [-15, 17], 6.8); uplit([(X + q, 62, 2) for q in (-3, 3)], 10, (.70, .84, 1)); uplit(row((22, 40, 74), 62, 2), 4); end(((0, -5, 2.6), 32, 9.0), ((0, -5, 2.6), 23, 6.6), ((0, -5, 2.6), 15, 5.6))


# ── 三芝：淺水灣的沙灘與風車 ──
def sc_sanzhi():
    e = pick(lambda x: 6.5 + .35 * x, lambda x: 7 + 1.6 * math.sin(x * .12) + .20 * x, lambda x: 6.4 + 1.2 * math.sin(x * .1) + .06 * x); bh = coast(e); sea(-24, scale=.5, wind=7); foam(e, bh, -1.1, 1.5, .012, 2.3, .95, -60, 60); foam(e, bh, .9, 1.3, .03, 7.7, .7, -60, 60); f = lambda x, y: -2 + 26 * min(1, max(0, (x - pick(16, 40, 90) + (y - 150) * .10) / 110)) * min(1, max(0, (y - 90) / 50)); land(f, 0, 520, 86, 420, 160, 100, grassmat()); [turbine(x, y, f(x, y) - 1, h, a) for x, y, h, a in pick(((30, 170, 46, .3), (52, 210, 46, 1.2), (80, 260, 46, 2)), ((62, 170, 46, .3), (96, 200, 46, 1.2), (130, 250, 46, 2), (176, 290, 48, .8)), ((130, 190, 32, .3), (180, 210, 32, 1.2), (236, 250, 34, 2), (300, 290, 36, .8)))]; hills(*pick((40, 1500), (160, 2600), (300, 3600)), 1500, 420, 2.2, FARG, 900, .002)
    wd = solidm('woodr', (.52, .36, .22), (.22, .155, .10)); L = pick([(-3.6, 5.6, (.86, .20, .12))], [(-8.4, 4.8, (.86, .20, .12)), (-4.4, 5.4, (.05, .42, .50))], [(-17, 4.6, (.86, .20, .12)), (-11, 5, (.05, .42, .50)), (12, 5, (.92, .62, .10))])   # 陽傘、躺椅
    for i, (x, y, c) in enumerate(L):
        z = bh(x, y); tube([[(x, y, z - .2), (x + .15, y, z + 2.3)]], .035, wd, 7); n = 24; cm = mat('umb%d' % i, c if DAY else tuple(v * .5 for v in c), .7, (0, 0, 1)); cw = bpy.data.materials.get('umbw') or solidm('umbw', (.88, .86, .80), (.42, .40, .37)); vs = [(x + .15, y, z + 2.55)] + [(x + .15 + 1.5 * math.cos(6.283 * j / n), y + 1.5 * math.sin(6.283 * j / n), z + 2.0) for j in range(n)]; [mesh('umb', vs, [(0, j + 1, (j + 1) % n + 1) for j in range(n) if (j // 3) % 2 == q], m_) for q, m_ in ((0, cm), (1, cw))]; bx = x + 1.3; mesh('chair', [(bx - .3, y - .9, z + .32), (bx + .3, y - .9, z + .32), (bx + .3, y + .2, z + .36), (bx - .3, y + .2, z + .36), (bx + .3, y + .85, z + .85), (bx - .3, y + .85, z + .85)], [(0, 1, 2, 3), (3, 2, 4, 5)], cw); tube([[(bx + a * .3, y + b, z - .1), (bx + a * .3, y + b, z + .34)] for a in (-1, 1) for b in (-.8, .2)], .025, wd, 5)
    boats(); warm([(pick(-3, -7, -14), 4, 3)], 1.6); end(((0, -5, 2.6), 32, 5.6), ((0, -5, 2.6), 23, 3.2), ((0, -5, 2.6), 15, 3.4))


# ── 石門：老梅的綠石槽 ──
def sc_shimen():
    m = mat('algae', (.10, .30, .035) if DAY else (.05, .10, .03), .75, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.pos())[2]; n = t.noise(t.pos(), 3, 9, .7); g = t.MX(t.rng(n, .3, .7), (.05, .19, .015) if DAY else (.022, .06, .015), (.20, .46, .06) if DAY else (.085, .155, .045)); m.node_tree.links.new(t.MX(t.rng(t.M('ADD', z, t.M('MULTIPLY', t.M('SUBTRACT', n, .5), .5)), -.05, .22), (.10, .085, .065) if DAY else (.045, .04, .032), g), b.inputs['Base Color']); m.node_tree.links.new(t.bump(n, 1, .12), b.inputs['Normal'])
    def f(x, y): w = x + 1.3 * noise.noise(Vector((x * .12, y * .10, 3))) + (y - 6) * .16; p = 2.6; u = (w / p) % 1; k = math.floor(w / p); ln = 26 + 13 * noise.noise(Vector((k * 1.7, 0, 0))); r = min(1, max(0, (.34 - abs(u - .5)) / .12)); r = r * r * (3 - 2 * r); return -.55 + (.95 + .22 * noise.noise(Vector((x * .5, y * .35, k)))) * r * min(1, max(0, (ln - y) / 6)) * min(1, max(0, (y + 6) / 3)) + .06 * noise.noise(Vector((x * 1.5, y * 1.5, 1)))
    land(f, -48, 48, -7, 46, 900, 300, m); sea(-29, scale=.30, wind=6, z=-.12); X = pick(20, 52, 110); h = lambda x, y: -3 + 26 * min(1, max(0, (x - X) / 60)) ** .8 * min(1, max(0, 1 - ((y - 170) / 70) ** 2)); cliffs([]); land(h, X - 6, X + 420, 100, 240, 200, 70, bpy.data.materials['cliff'], 'cliff'); lighthouse(X + 40, 168, h(X + 40, 168) - .5, 17); [turbine(X + q, 190, h(X + q, 190) - 1, 34, q) for q in (74, 104, 140)]; R = random.Random(3); P = [(R.uniform(-1, 1) * pick(9, 17, 32), R.uniform(24, 36), -.1, R.uniform(.2, .6), .5) for _ in range(20)]; rocks(P); boats(); warm([(0, 4, 5), (pick(-4, -9, -18), 12, 5), (pick(4, 9, 18), 12, 5)], 3.4, (.8, .88, 1)); end(((0, -5, 2.9), 32, 3.4), ((0, -5, 2.9), 23, 1.6), ((0, -5, 2.8), 15, 2.6))


# ── 金山：海上並排的兩座岩柱 ──
def sc_jinshan():
    e = pick(lambda x: 5.6 - .25 * x, lambda x: 6 + 1.4 * math.sin(x * .13) - .16 * x, lambda x: 5.6 + 1.1 * math.sin(x * .1) - .05 * x); bh = coast(e); sea(-24, scale=.55, wind=7); foam(e, bh, -1.1, 1.5, .012, 2.3, .95, -60, 60); foam(e, bh, .9, 1.3, .03, 7.7, .7, -60, 60); X, D, k = pick((8, 300, 1), (44, 300, 1.05), (120, 420, 1.0)); cliffs([]); m = bpy.data.materials['cliff']; H = 58 * k
    for i, (dx, hh, w) in enumerate(((-11, 1, 11.5), (13, .90, 12.5))):
        vs, n, K = [], 60, 46
        for j in range(K + 1):
            t = j / K; r = w * k * ((1 - .55 * t ** 1.4) if t < .9 else (1 - .55 * .863) * math.sqrt(max(0, 1 - ((t - .9) / .1) ** 2)) + .01); r *= 1 + .35 * max(0, 1 - t * 9)
            for a in range(n): q = 6.283 * a / n; p = Vector((math.cos(q) * 1.4, math.sin(q) * 1.4, t * 5 + i * 9)); d = r * (1 + .22 * noise.fractal(p, 1, 2, 5)); vs.append((X + dx * k + d * math.cos(q), D + d * .8 * math.sin(q), -3 + H * hh * t))
        mesh('candle', vs, [(j * n + a, j * n + (a + 1) % n, (j + 1) * n + (a + 1) % n, (j + 1) * n + a) for j in range(K) for a in range(n)], m, True)
    rocks([(X + q, D - 12, -1, r, .5) for q, r in ((-26, 5), (-17, 3), (1, 4), (27, 6), (36, 3.4))], seed=4); cliffs(pick([(-110, 330, 80, 46, 44, 3)], [(-230, 340, 130, 50, 46, 3)], [(-420, 460, 230, 60, 46, 3)]), name='cliff2'); hills(*pick((-1500, -160), (-2600, -300), (-3800, -500)), 1500, 420, 9.2, FARG, 900, .002); rocks([(x, y, bh(x, y), r, .6) for x, y, r in pick([(-3.8, 5, .7), (-4.8, 6, .5), (4, 3.4, .4)], [(-9.6, 5, .8), (-8, 6, .5), (11, 3.6, .6), (12.4, 4.6, .9)], [(-20, 5, .7), (-18, 6, .5), (22, 4.6, .6), (24, 5, .9)])], seed=9, name='rock2'); boats(); end(((0, -5, 2.7), 32, 5.6), ((0, -5, 2.7), 23, 3.6), ((0, -5, 2.6), 16, 2.4))


# ── 萬里：野柳的蕈狀岩 ──
def sc_wanli():
    m = mat('sandst', (.56, .39, .22) if DAY else (.24, .17, .105), .85, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; mp = t.nd('ShaderNodeMapping'); t.t.links.new(t.pos(), mp.inputs[0]); mp.inputs['Scale'].default_value = (.5, .5, 3.2); n = t.noise(mp.outputs[0], 1.3, 8, .65, .5); q = 1 if DAY else .43; m.node_tree.links.new(t.MX(t.rng(n, .3, .7), tuple(v * q for v in (.40, .24, .13)), tuple(v * q for v in (.72, .54, .33))), b.inputs['Base Color']); m.node_tree.links.new(t.bump(t.noise(t.pos(), 7, 9, .75), .9, .07), b.inputs['Normal']); e = pick(lambda x: 23 + .4 * x, lambda x: 24 + 3 * math.sin(x * .1) + .12 * x, lambda x: 23 + 2.4 * math.sin(x * .09)); f = lambda x, y: min(.9, (e(x) - y) * .16) + .22 * noise.fractal(Vector((x * .22, y * .22, 3)), 1, 2.1, 6) - .7; land(f, -70, 70, -8, 60, 520, 300, m); sea(-24, scale=.5, wind=7, z=-.55); L = pick([(-3.7, 11, 3.0, 0), (3.4, 13.5, 3.6, 1), (-.8, 19, 2.8, 2), (6.4, 21, 3.0, 3), (-7.4, 20, 3.2, 4)], [(-9.4, 11, 3.4, 0), (-4, 17, 3.0, 2), (4.4, 12.5, 3.9, 1), (9.6, 18, 3.2, 3), (-14.5, 20, 3.4, 4), (15, 12.6, 3.0, 5), (.4, 22, 2.8, 6)], [(-22, 11, 2.9, 0), (-14.5, 15, 2.7, 2), (-5.4, 13, 2.8, 1), (6.5, 12, 3.0, 3), (14, 16.4, 2.8, 4), (23, 12, 2.9, 5), (31, 17, 2.9, 6), (-30, 17, 3, 7)])
    for x, y, h, s in L:   # 細細的脖子、上面一顆大頭
        vs, N, K = [], 56, 50; z0 = f(x, y) - .3; lx = .25 * (1 if s % 2 else -1)
        for j in range(K + 1):
            u = j / K; r = .52 - .30 * math.sin(math.pi * min(1, u / .62)) if u < .60 else .30 + .62 * math.sin(math.pi * min(1, (u - .56) / .44)) ** .75 * (1 - .10 * (u - .6)); r = max(.02, r if u < 1 else .02)
            for a in range(N): g = 6.283 * a / N; p = Vector((math.cos(g) * 1.2, math.sin(g) * 1.2, u * 3 + s * 7)); d = h * .42 * r * (1 + .26 * noise.fractal(p, 1, 2, 4)); vs.append((x + d * math.cos(g) * 1.12 + lx * u * u * h * .5, y + d * math.sin(g), z0 + h * u))
        mesh('mush', vs, [(j * N + a, j * N + (a + 1) % N, (j + 1) * N + (a + 1) % N, (j + 1) * N + a) for j in range(K) for a in range(N)], m, True)
    cliffs(pick([(52, 210, 46, 40, 34, 7)], [(120, 210, 90, 44, 38, 7)], [(260, 260, 170, 50, 40, 7)])); hills(*pick((-1500, -100), (-2600, -200), (-3800, -300)), 1600, 400, 7.7, FARG, 900, .002); boats(); warm([(pick(-1, -2, -4), 6, 4)], 3.5); end(((0, -5, 2.7), 32, 4.8), ((0, -5, 2.7), 23, 2.8), ((0, -5, 2.6), 16, 2))


# ── 貢寮：山頂的白燈塔、海岸 ──
def sc_gongliao():
    X = pick(7, 16, 32); f = lambda x, y: -3 + (15 + 2 * noise.noise(Vector((x * .03, y * .03, 4)))) * min(1, max(0, (x - X + 22 - (y - 50) * .28 + 4 * noise.noise(Vector((y * .06, 1, 0)))) / 26)) ** .75 * min(1, max(0, (y - 22) / 56)) - max(0, y - 130) * .12; sea(9.5, scale=.5, wind=7, z=-1.6); cliffs([]); land(f, X - 40, 260, 12, 230, 320, 200, bpy.data.materials['cliff'], 'cliff'); bpy.data.materials['cliff']; x, y = X + pick(9, 14, 22), 84; lighthouse(x, y, f(x, y) - .4, 15); o0 = set(bpy.data.objects); wl = solidm('lime', (.86, .84, .79), (.38, .36, .33)); boxes([(x + 11, y + 1, 11, 6, f(x + 11, y) - 3, f(x + 11, y) + 3.4)], wl); boxes([(x + 11, y + 1, 12, 7, f(x + 11, y) + 3.4, f(x + 11, y) + 3.9)], solidm('lhr2', (.55, .10, .06), (.25, .05, .035))); boxes([(x + 8 + i * 2.8, y - 2.05, 1.2, .1, f(x + 11, y) + .9, f(x + 11, y) + 2.4) for i in range(3)], LIT() if not DAY or WET else solidm('gl', (.10, .13, .15), rough=.1)); warm([(x + 4, y - 6, f(x, y) + 6)], 7); R = random.Random(4); bushes([(a, b, f(a, b) - .2, R.uniform(.8, 1.7)) for a, b in [(R.uniform(X, X + 90), R.uniform(36, 120)) for _ in range(240)] if f(a, b) > 8], 6); rocks([(X - 14 + R.uniform(-9, 12), R.uniform(26, 90), -1.6, R.uniform(1, 3), .6) for _ in range(24)], seed=5); hills(*pick((-1400, -60), (-2400, -160), (-3600, -300)), 1500, 380, 3.9, FARG, 900, .002); boats(); bank(12, .1, 8.4); pave(2.6, 5, .24); rail3([(-90, 8, .1), (90, 8, .1)], 1, solidm('woodr', (.52, .40, .28), (.22, .17, .12)), 2, .05); lamps([-3.8], [-8.6], [-15, 12]); end(((0, -5, 2.5), 32, 6.8), ((0, -5, 2.5), 23, 4.6), ((0, -5, 2.5), 15, 3.6))


# ── 雙溪：田野、小溪、開花的水岸 ──
def paddies(y0, y1, w, seed, ripe=False):   # 水田：一塊一塊，田埂
    R = random.Random(seed); C = [(.16, .30, .05), (.24, .36, .07), (.12, .26, .045)] if not ripe else [(.52, .40, .10), (.44, .38, .10), (.34, .38, .09)]; ms = []
    for i, c in enumerate(C): m = mat('pad%d%d' % (seed, i), c if DAY else tuple(v * .36 for v in c), .9, (0, 0, 1)); t = NT(m.node_tree); mp = t.nd('ShaderNodeMapping'); t.t.links.new(t.pos(), mp.inputs[0]); mp.inputs['Scale'].default_value = (3.4, 1.1, 1); n = t.noise(mp.outputs[0], 1.2, 6, .7); k = 1 if DAY else .36; m.node_tree.links.new(t.MX(t.rng(n, .35, .65), tuple(v * .5 * k for v in c), tuple(v * 1.3 * k for v in c)), m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); m.node_tree.links.new(t.bump(n, 1, .35), m.node_tree.nodes['Principled BSDF'].inputs['Normal']); ms.append(m)
    B = [[] for _ in C]; y = y0; i = 0
    while y < y1:
        d = 7 + (y - y0) * .16; x = -w + R.uniform(0, 14)
        while x < w: l = R.uniform(18, 34); B[R.randrange(3)].append((x + l / 2, y + d / 2, l - .9, d - .9, -1, .42)); x += l
        y += d
    [boxes(b, m, 'paddy') for b, m in zip(B, ms)]
def flowers(P, cols, seed=2, h=.6):   # 花：一根莖、一小叢花瓣
    R = random.Random(seed); st = solidm('stem', (.12, .22, .06), (.05, .08, .03)); tube([[(x, y, z), (x + .05, y, z + h * .92)] for x, y, z in P], .012, st, 4); G = [[] for _ in cols]
    for x, y, z in P: q = R.randrange(len(cols)); [G[q].append((x + .05 + R.gauss(0, .055), y + R.gauss(0, .055), z + h * .95 + R.gauss(0, .035), R.uniform(.035, .06))) for _ in range(6)]
    [drops_(g, mat('fl%d%d' % (seed, i), c if DAY else tuple(v * .55 for v in c), .7, (0, 1, 0))) for i, (g, c) in enumerate(zip(G, cols)) if g]
def sc_shuangxi():
    lawn(lambda x, y: .05 + max(0, y - 120) * .05, 220, 300); paddies(33, 116, 190, 6); xs = lambda y: pick(1, 3, 6) + 9 * math.sin(y * .085 + .3); Y = [8.5 + i * 1.2 for i in range(20)]; pw = 0; V = [(-90 + i * 3, 21 + 2.4 * math.sin(i * .28)) for i in range(61)]; pond(V + [(x, y + 7) for x, y in reversed(V)], .24, None, .10); R = random.Random(7); rocks([(x + R.uniform(-1, 1), y + (7 if i % 2 else 0) + R.uniform(-.3, .3), .1, R.uniform(.25, .7), .65) for i, (x, y) in enumerate(V) for _ in range(2)]); P = [(R.uniform(-1, 1) * pick(11, 20, 38), R.uniform(12, 19.4), .1) for _ in range(pick(420, 720, 1100))]; flowers(P, [(.86, .20, .42), (.92, .84, .86), (.55, .20, .62), (.95, .66, .10)], 3); X = pick(2, 7, 16); wd = solidm('dk', (.44, .30, .19), (.19, .135, .09)); n = 26; boxes([(X, 17 + i * .6, 2.2, .5, .8 + 1.1 * math.sin(math.pi * i / n), .95 + 1.1 * math.sin(math.pi * i / n)) for i in range(n + 1)], wd); [rail3([(X + s * 1.05, 17 + i * .6, .9 + 1.1 * math.sin(math.pi * i / n)) for i in range(n + 1)], .9, wd, 1.4, .045) for s in (-1, 1)]; hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 240, pick(180, 155, 110), 27.2, GRN, 620, .003); blocks(*pick((-30, 60), (-70, 90), (-130, 160)), 128, pick(5, 7, 12), .7, 71, 0, (6, 11)); trees([(R.uniform(-1, 1) * pick(60, 100, 180), 122 + R.uniform(0, 30), 0, R.uniform(6, 10)) for _ in range(30)], 5); pave(3, 6, .2); ytrees([(-5, 9.4, 0, 5)], [(-11.8, 9, 0, 5.4), (13.6, 9.6, 0, 5)], [(-28, 9, 0, 3.8), (31, 9, 0, 3.6)]); lamps([4.4], [-6], [-14, 13], 8); posts(row((9, 16, 30), 20, .1) + row((16, 28, 52), 31, .3), .6, 1.8); uplit([(X, 24, 1)], 1.2); uplit(row((40, 70, 130), 112, 3), 6); end(((0, -5, 2.6), 32, 4.8), ((0, -5, 2.6), 23, 2.8), ((0, -5, 2.6), 21, 1.5))


# ── 平溪：鐵道旁的小鎮、升起的天燈 ──
def skylanterns(P):
    m = mat('sky', (.80, .30, .10), .7, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]; b.inputs['Emission Color'].default_value = (1, .36, .10, 1); m.node_tree.links.new(t.rng(z, -.7, .8, (.5 if DAY else 5), (.05 if DAY else .7)), b.inputs['Emission Strength']); C = [m]
    for i, (x, y, z_, s) in enumerate(P):
        n, K = 32, 12; vs = []
        for j in range(K + 1):
            t_ = j / K; r = .40 + .22 * math.sin(math.pi * min(1, t_ * .72 + .10)) if t_ < .86 else .575 * math.sqrt(max(0, 1 - ((t_ - .86) / .14) ** 2)) * .98
            for a in range(n): g = 6.283 * a / n; sq = 1 / max(abs(math.cos(g)), abs(math.sin(g))) ** .55; vs.append((r * sq * math.cos(g), r * sq * math.sin(g), -.8 + 1.65 * t_))
        o = mesh('skyl', vs, [(j * n + a, j * n + (a + 1) % n, (j + 1) * n + (a + 1) % n, (j + 1) * n + a) for j in range(K) for a in range(n)], m, True); o.location = (x, y, z_); o.scale = (s, s, s); o.rotation_euler = (.06 * math.sin(i * 2.1), .07 * math.cos(i * 1.3), i)
def sc_pingxi():
    lawn(lambda x, y: .05 + max(0, y - 60) * .10, 160, 220); X = pick(1.2, 3, 6); rl = steel('rail', (.45, .43, .41), .25); cv = lambda y: X + .0035 * max(0, y - 10) ** 2 * -1; Y = [-7 + i * 1.5 for i in range(82)]; vs = []; bal = mat('bal', (.34, .31, .28) if DAY else (.15, .14, .13), .95, (0, 0, 1)); t = NT(bal.node_tree); bal.node_tree.links.new(t.bump(t.noise(t.pos(), 14, 4, .8), 1, .12), bal.node_tree.nodes['Principled BSDF'].inputs['Normal'])
    for y in Y: vs += [(cv(y) - 2.2, y, .02), (cv(y) - 1.5, y, .26), (cv(y) + 1.5, y, .26), (cv(y) + 2.2, y, .02)]
    mesh('bal', vs, [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(81) for j in range(3)], bal); tube([[(cv(y) + o, y, .46) for y in Y] for o in (-.55, .55)], .05, rl, 6); boxes([(cv(y), y, 2, .22, .24, .38) for y in [-7 + i * .62 for i in range(190)]], solidm('slp', (.30, .21, .15), (.135, .10, .075))); f = lambda x, y: .1 + max(0, y - 60) * .10; o = pick(6.8, 9.5, 15); [streetrow(s, o if s > 0 else o - X * 1.2, pick(1.5, 1.5, 3.5), 13, 5.4, 6, 20 + s, [(.52, .42, .32), (.46, .18, .11), (.58, .54, .46)]) for s in (-1, 1)]; [lantern_([((o - 1 if s > 0 else -o + X * 1.2 + 1), pick(9, 9, 12) + i * 3, 3.2) for i in range(18)], .24) for s in (-1, 1)]
    hills(*pick((-420, 420), (-700, 700), (-1200, 1200)), 170, pick(150, 130, 95), 30.4, GRN, 520, .004); R = random.Random(9); P = pick([(-2.4, 14, 6.2, 1.1), (2.4, 19, 9.6, 1.1), (-5.5, 28, 13.5, 1.2), (5.6, 34, 17, 1.2)], [(-7.4, 15, 6.4, 1.2), (-1.4, 21, 8.8, 1.2), (6, 17, 7.6, 1.2), (-12, 30, 13, 1.3), (11, 34, 15.4, 1.3), (1.4, 40, 17.5, 1.3)], [(-18, 15, 5, 1.0), (-8, 20, 5.8, 1), (6, 17, 5.4, 1), (17, 21, 6.4, 1), (-26, 28, 8.4, 1.1), (27, 30, 8.4, 1.1), (0, 32, 9.4, 1.1)]); skylanterns(P + [(R.uniform(-1, 1) * pick(24, 46, 90), R.uniform(60, 130), R.uniform(20, 44) * pick(1, .8, .6), 1.4) for _ in range(pick(10, 14, 20))])
    if not DAY or WET: [glow(x, y, z - 1.6, 160 if NIGHT else 60, (1, .42, .15), .4) for x, y, z, s in P]
    warm([(cv(y), y, 3.6) for y in (4, 16, 30)], 1.6); end(((0, -5, 2.5), 28, 8.0), ((0, -5, 2.5), 22, 5.4), ((0, -5, 2.5), 21, 3.2))
