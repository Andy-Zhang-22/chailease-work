"""
臺北 12 區（使用者 2026/12/29「北北桃做吧」）。做法跟 areas.py 一樣：看得出是那一區的地形、橋、街屋、宮殿；不畫神像、不畫政治符號、不寫店名。
"""
AREAS.update({'中正': 'zhongzheng', '大同': 'datong', '中山': 'zhongshan', '松山': 'songshan', '大安': 'daan', '萬華': 'wanhua', '信義': 'xinyi', '士林': 'shilin', '北投': 'beitou', '內湖': 'neihu', '南港': 'nangang', '文山': 'wenshan'})
LIT = lambda n='wlit', c=(1, .62, .30): led(n, c, 0 if DAY and not WET else 2.6 if NIGHT else 1.6)
def boxes(L, m, name='bx'):   # 一堆方塊合成一個物件：(x, y, 寬, 深, 底, 頂)
    vs, fs = [], []; [box(*b, vs, fs) for b in L]; return mesh(name, vs, fs, m) if vs else None
def lawn(f=None, y1=60, w=140): return land(f or (lambda x, y: .05 + .10 * noise.noise(Vector((x * .13, y * .13, 5)))), -w, w, -8, y1, 260, 120, grassmat())
def pave(y0, y1, z=.2, c=(.40, .375, .335), dk=(.24, .22, .20), name='path', w=300, wetk=.5): return boxes([(0, (y0 + y1) / 2, w, y1 - y0, -1, z)], wet(solidm(name, c, dk), wetk), name)
def pond(P, z=.05, rim=None, rip=.07):   # 平靜的水池：P 是岸邊一圈
    m = bpy.data.materials.get('water')
    if not m: m = mat('water', WATER, .02, (1, 0, 0), IOR=1.333); t = NT(m.node_tree); m.node_tree.links.new(t.bump(t.noise(t.pos(), 1.6, 5, .55), .12, rip), m.node_tree.nodes['Principled BSDF'].inputs['Normal'])
    mesh('pond', [(x, y, z) for x, y in P], [tuple(range(len(P)))], m)
    n = len(P); mesh('pside', [(x, y, q) for q in (z + .01, -1) for x, y in P], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], bpy.data.materials.get('stone') or solidm('stone', (.50, .47, .42), (.23, .21, .19)))
    if rim: tube([[(x, y, z + .05) for x, y in list(P) + [P[0]]]], rim, bpy.data.materials.get('stone') or solidm('stone', (.50, .47, .42), (.23, .21, .19)), 8)
def oval(cx, cy, rx, ry, n=72, wob=.12, sd=3): return [(cx + rx * math.cos(a) * (1 + wob * noise.noise(Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, sd)))), cy + ry * math.sin(a) * (1 + wob * noise.noise(Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, sd + 5))))) for a in [2 * math.pi * i / n for i in range(n)]]
def end(m, d, w, f=.8, e=1): fog(FOGD * f); dusklight(); [setattr(l, 'energy', l.energy * (3 if NIGHT else 2.2) * e) for l in bpy.data.lights if not DAY and l.name.startswith('fill')]; cam3(m, d, w)
def posts(P, h=.55, e=1.0, c=(1, .72, .40)):   # 矮矮的步道燈：晚上沿著水邊、田邊一盞一盞
    pm = solidm('bpost', (.10, .10, .11)); tube([[(x, y, z - .3), (x, y, z + h)] for x, y, z in P], .05, pm, 8); m = led('bplit', c, 14 if NIGHT else 5) if not DAY or WET else solidm('bpl', (.80, .78, .72))
    for x, y, z in P: bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.13, location=(x, y, z + h + .08)); bpy.context.object.data.materials.append(m); (glow(x, y - .1, z + h + .5, (90 if NIGHT else 25) * e, c, .15) if not DAY or WET else None)
def uplit(P, e=1.0, c=(1, .78, .46)):   # 樹下往上打的燈
    if not DAY or WET: [glow(x, y, z, (520 if NIGHT else 130) * e, c, .5) for x, y, z in P]
def row(w, y, z=.1, n=(4, 6, 10)): k = pick(*n); return [((i / (k - 1) * 2 - 1) * pick(*w), y, z) for i in range(k)]
def warm(P, e=1.0, c=(1, .66, .36)):
    if not DAY or WET: [glow(x, y, z, (130 if NIGHT else 45) * e, c) for x, y, z in P]
def lantern_(P, r=.3):   # 一排紅燈籠
    m = led('rl', (1, .16, .05), 0 if DAY and not WET else 5 if NIGHT else 2.4) if not DAY or WET else solidm('rl', (.72, .05, .03), rough=.5)
    for x, y, z in P: bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=9, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale.z = .84; o.data.materials.append(m); bpy.ops.object.shade_smooth()
def towers(L, cols=None, k=.8, name='tw'):   # 大樓：(x, y, 寬, 深, 高, 種類)；種類 0 方、1 圓、2 往上收、3 斜頂
    C = cols or ([(.34, .44, .52), (.60, .60, .58), (.46, .40, .35)] if DAY else [(.08, .11, .145), (.13, .13, .14), (.125, .105, .09)]); ms = [cmat(name + str(q), q, c, k) for q, c in enumerate(C)]; V = [([], []) for _ in C]
    for i, (x, y, w, d, h, t) in enumerate(L):
        v = V[i % len(C)]; box(x, y - 1, w * 1.25, d * 1.2, -3, min(9, h * .2), *v)
        if t == 1: prism(x, y, w * .55, d * .55, -3, h, *v, n=28)
        elif t == 2: box(x, y, w, d, -3, h * .6, *v); box(x, y, w * .78, d * .8, h * .6, h * .85, *v); box(x, y, w * .52, d * .55, h * .85, h, *v)
        elif t == 3: j = len(v[0]); box(x, y, w, d, -3, h, *v); v[0][j + 4] = (*v[0][j + 4][:2], h * .88); v[0][j + 7] = (*v[0][j + 7][:2], h * .88)
        else: box(x, y, w, d, -3, h, *v); box(x, y, w * .5, d * .5, h, h + 4, *v)
    for v, m in zip(V, ms):
        if v[0]: mesh(name, *v, m)
def skyline(cx, wid, y, n, lo, hi, seed, k=.8, pk=.45): R = random.Random(seed); towers([(cx + wid * ((i + R.random()) / n - .5), y + R.uniform(-40, 50), R.uniform(13, 24), 15, (lo + (hi - lo) * math.exp(-(((i + .5) / n - pk) / .22) ** 2) * R.uniform(.55, 1)), R.randrange(4)) for i in range(n)], k=k, name='sk%d' % seed)


def palace(cx, y, w, dp, h, tiers, tile, wall, pil, base=1.2, n=7):   # 宮殿：石臺、紅柱、一層一層往上縮的中式屋頂
    st = bpy.data.materials.get('stone') or solidm('stone', (.62, .59, .53), (.27, .25, .22)); rd = solidm('ridge', tuple(v * 1.2 for v in tile[0]), tuple(v * 1.2 for v in tile[1]), .5); tl = solidm('tile', *tile, .5); wl = solidm('pw', *wall); pl = solidm('pil', *pil, .4); lit = LIT(); boxes([(cx, y, w + 5, dp + 5, -1, base * .5), (cx, y, w + 3, dp + 3, 0, base)], st); z = base
    for t in range(tiers):
        f = 1 - .17 * t; W_, D_ = w * f, dp * f; boxes([(cx, y, W_ - 2, D_ - 2, z, z + h)], wl); tube([[(cx + W_ * (i / (n - 1) - .5) * .96, y - D_ / 2 + .2, z), (cx + W_ * (i / (n - 1) - .5) * .96, y - D_ / 2 + .2, z + h)] for i in range(n)], .035 * h + .1, pl, 10); g = W_ * .96 / (n - 1)
        boxes([(cx + W_ * .96 * ((i + .5) / (n - 1) - .5), y - D_ / 2 + .95, g * .62, .1, z + h * .14, z + h * .80) for i in range(n - 1)], lit, 'win'); boxes([(cx + W_ * .96 * ((i + .5) / (n - 1) - .5) + g * .62 * q, y - D_ / 2 + .88, .07 * h * .3, .08, z + h * .14, z + h * .80) for i in range(n - 1) for q in (-.5, -.17, .17, .5)], pl, 'win'); boxes([(cx, y - D_ / 2 + .2, W_, .3, z + h * .84, z + h * .97)], solidm('beam', (.08, .26, .24), (.035, .10, .095)), 'beam')
        roofC(cx, y, W_ + 3.2, D_ + 3.4, z + h - .1, h * (.62 if t == tiers - 1 else .36), tl, rd, end=.9 + h * .14); z += h * 1.28
    warm([(cx + w * q, y - dp / 2 - 3, base + h * .8) for q in (-.4, -.13, .13, .4)], h * h * .16)


def oldrow(x0, n, uw, y, h, cols, seed, brick=True):   # 老街屋：騎樓拱門、二樓三扇窗、上面一片有弧度的山牆
    R = random.Random(seed); M_ = [mat('fac%d%d' % (seed, i), c if DAY else tuple(v * .42 for v in c), .8, (0, 0, 1)) for i, c in enumerate(cols)]; trim = solidm('trim', (.80, .76, .68), (.34, .31, .27)); dark = solidm('dark', (.05, .045, .04), (.02, .018, .016)); lit = LIT(); T_, W_, D_, G_ = [], [], [], [[] for _ in cols]; gab = []
    for i in range(n):
        x = x0 + uw * (i + .5); q = i % len(cols); hh = h * R.uniform(.94, 1.08); z1 = hh * .42; w = uw * .97; aw = w * .74; vs, fs = [], []; P = [(-w / 2, 0), (-aw / 2, 0)] + [(-aw / 2 * math.cos(a), z1 * .58 + z1 * .34 * math.sin(a)) for a in [math.pi * k / 14 for k in range(15)]] + [(aw / 2, 0), (w / 2, 0), (w / 2, hh), (-w / 2, hh)]
        for yy in (y, y + .5): vs += [(x + a, yy, b) for a, b in P]
        m_ = len(P); fs = [tuple(range(m_))] + [(k, (k + 1) % m_, m_ + (k + 1) % m_, m_ + k) for k in range(m_)]; mesh('fac', vs, fs, M_[q])
        D_.append((x, y + 3.6, w, .1, 0, z1)); W_.append((x + R.uniform(-.1, .1) * w, y + 3.5, w * .6, .1, .3, z1 * .72)); T_ += [(x, y - .12, w, .3, z1 * 1.02, z1 * 1.09), (x, y - .15, w * 1.02, .4, hh * .97, hh * 1.02)] + [(x + s * w * .48, y - .1, w * .06, .26, 0, hh) for s in (-1, 1)]
        for s in (-1, 0, 1): cx = x + s * w * .27; W_.append((cx, y - .02, w * .15, .06, hh * .54, hh * .82)); T_ += [(cx, y - .06, w * .20, .14, hh * .51, hh * .54), (cx, y - .06, w * .20, .14, hh * .82, hh * .855)] + [(cx + v * w * .088, y - .06, w * .02, .12, hh * .54, hh * .82) for v in (-1, 0, 1)]
        k = R.randrange(3); gh = hh * R.uniform(.15, .24); gp = [(-w / 2, 0)] + [(w * .5 * t_, gh * (max(0, math.cos(t_ * math.pi / 2)) ** (.6 if k == 0 else 1.6) if k < 2 else (1 if abs(t_) < .32 else .5))) for t_ in [j / 12 for j in range(-12, 13)]] + [(w / 2, 0)]; j = len(gp); mesh('gab', [(x + a, yy, hh + b) for yy in (y, y + .4) for a, b in gp], [tuple(range(j)), tuple(range(2 * j - 1, j - 1, -1))] + [(a, (a + 1) % j, j + (a + 1) % j, j + a) for a in range(j)], M_[q]); T_.append((x, y - .08, w * .16, .2, hh + gh * .25, hh + gh * .62)); gab.append([(x + a, y - .02, hh + b) for a, b in gp[1:-1]])
        G_[q].append((x, y + 6, w, 8, z1, hh * .96))
    boxes(T_, trim, 'trim'); boxes(D_, dark, 'dark'); boxes(W_, lit if not DAY or WET else solidm('gl', (.10, .13, .15), rough=.1), 'win'); tube(gab, .10, trim, 6); [boxes(g, m, 'bk') for g, m in zip(G_, M_)]; warm([(x0 + uw * (i + .5), y + 1.6, h * .30) for i in range(0, n, 2)], .55)


# ── 中正：荷花池，後面是老樹與大樓 ──
def lotus(P, seed, big=1):   # 荷葉、荷花
    R = random.Random(seed); lf = mat('pad', (.10, .24, .07) if DAY else (.05, .085, .04), .45, (0, 0, 1)); pk = mat('petal', (.85, .34, .48) if DAY else (.50, .20, .30), .5, (0, 0, 1)); st = solidm('stem', (.12, .22, .06), (.05, .08, .03)); vs, fs, S_ = [], [], []; pv, pf = [], []
    for x, y in P:
        r = big * R.uniform(.28, .62); up = R.random(); z = .23 + (up > .5) * R.uniform(.15, .75) * big; k = len(vs); t = R.uniform(0, 6.28); ti = R.uniform(-.22, .22); vs.append((x, y, z - .06 * (up > .5))); vs += [(x + r * math.cos(t + a), y + r * math.sin(a + t), z + .05 * math.sin(a * 5) * (up > .5) + ti * r * math.cos(a)) for a in [5.9 * i / 18 for i in range(19)]]; fs += [(k, k + i + 1, k + i + 2) for i in range(18)]
        if up > .5: S_.append([(x, y, -.2), (x, y, z - .06)])
        if R.random() < .16:
            z = R.uniform(.55, 1.15) * big; S_.append([(x + .2, y, -.2), (x + .2, y, z)])
            for ring, (o, h_, n_) in enumerate(((.8, .5, 8), (.45, .85, 6))):
                for q in range(n_): a = 6.283 * q / n_ + ring * .4; c, s = math.cos(a), math.sin(a); g = .30 * big; j = len(pv); pv += [(x + .2, y, z), (x + .2 + g * (o * .6 * c - .30 * s), y + g * (o * .6 * s + .30 * c), z + g * h_ * .5), (x + .2 + g * o * c, y + g * o * s, z + g * h_ * 1.15), (x + .2 + g * (o * .6 * c + .30 * s), y + g * (o * .6 * s - .30 * c), z + g * h_ * .5)]; pf += [(j, j + 1, j + 2), (j, j + 2, j + 3)]
    mesh('pad', vs, fs, lf); tube(S_, .014, st, 4); mesh('petal', pv, pf, pk)


def pavilion(x, y, r, h, tile, z=0, n=6):   # 涼亭：柱子、翹起來的攢尖頂
    pl = solidm('pil', (.55, .07, .04), (.25, .035, .022), .4); tl = solidm('ptile', *tile, .5); st = bpy.data.materials.get('stone') or solidm('stone', (.62, .59, .53), (.27, .25, .22)); A = [2 * math.pi * (i + .5) / n for i in range(n)]; vs, fs = [], []; prism(x, y, r * 1.25, r * 1.25, z - 1, z + .35, vs, fs, n=n * 4); mesh('pb', vs, fs, st); tube([[(x + r * math.cos(a), y + r * math.sin(a), z + .3), (x + r * math.cos(a), y + r * math.sin(a), z + h)] for a in A], .05 * h, pl, 10); tube([[(x + r * math.cos(a), y + r * math.sin(a), z + q) for a in A + A[:1]] for q in (h * .28, h * .93)], .03 * h, pl, 6); N, K = n * 8, 10; vs = []
    for j in range(K + 1):
        t = j / K
        for i in range(N): a = 2 * math.pi * i / N + math.pi / n; c = abs(((i / 8 + .5) % 1) - .5) * 2; vs.append((x + (r * 1.6 * t * (1 - .06 * (1 - c)) + .04) * math.cos(a), y + (r * 1.6 * t * (1 - .06 * (1 - c)) + .04) * math.sin(a), z + h + r * .95 * (1 - t) ** 1.7 + .30 * r * max(0, c - .55) * t ** 3))
    mesh('proof', vs, [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(K) for i in range(N)], tl, True); bpy.ops.mesh.primitive_uv_sphere_add(radius=.14 * r, location=(x, y, z + h + r * 1.0)); bpy.context.object.data.materials.append(tl); warm([(x, y, z + h * .85)], h * .35)


def sc_zhongzheng():
    lawn(y1=90); rx = pick(11, 20, 34); pond(oval(0, 17, rx, 11.5), .20, .22); R = random.Random(4); P = []
    while len(P) < pick(300, 460, 640):
        a, q = R.uniform(0, 6.283), R.random() ** .5; x, y = rx * .93 * q * math.cos(a), 17 + 10.5 * q * math.sin(a)
        if noise.noise(Vector((x * .16, y * .2, 7))) > -.06 - .12 * (y < 12): P.append((x, y))
    lotus(P, 5); x = pick(2.6, 5.5, 11); pavilion(x, 31, 2.7, 3.6, ((.10, .30, .20), (.05, .12, .09)), .1); trees([(x_, 34 + R.uniform(-2, 16), 0, R.uniform(7, 11)) for x_ in [(-1 + 2 * i / 15) * pick(22, 34, 58) + R.uniform(-2, 2) for i in range(16)] if abs(x_ - x) > 5], 7); skyline(0, pick(240, 420, 800), 250, pick(14, 22, 40), 30, 66, 5); [lamp(x_, 5.4, .1, pick(4.6, 4.2, 3)) for x_ in pick([-3.4], [-7.6], [-12, 13])]
    posts([(x, y, .2) for x, y in oval(0, 17, rx * 1.05, 12.1)[::pick(6, 5, 3)]]); uplit(row((17, 28, 50), 31, 1.4)); warm([(x, 27, 2.4)], 4); end(((0, -5, 2.6), 32, 4.8), ((0, -5, 2.6), 23, 3.0), ((0, -5, 2.6), 17, 1.9))


# ── 大同：洋樓老街，一間接一間的騎樓 ──
def sc_datong():
    pv = wet(solidm('path', (.42, .37, .32), (.20, .175, .15), .75), .6); boxes([(0, 8, 300, 40, -1, .05)], pv, 'path'); lines = []; [lines.append((0, y, 200, .06, .05, .062)) for y in (3, 6, 9, 12)]; boxes(lines, solidm('ln2', (.30, .26, .22), (.13, .115, .10)), 'ln'); n = pick(7, 11, 17); uw = 5.2
    oldrow(-n * uw / 2, n, uw, 19, 9.4, [(.56, .22, .15), (.72, .60, .46), (.62, .30, .20), (.66, .66, .60), (.50, .19, .13)], 3); lantern_([(-n * uw / 2 + uw * i, 18.4, 4.3) for i in range(n + 1)], .30); skyline(0, pick(200, 340, 640), 190, pick(9, 15, 28), 26, 44, 9); [lamp(x, 11, .05, pick(5.2, 5, 3.6)) for x in pick([-4.6], [-9.5, 9.5], [-17, 0, 17])]; [bike(x, 16.6, .05, .1, c) for x, c in pick([(2.4, (.65, .08, .05))], [(4.2, (.65, .08, .05)), (6.6, (.04, .35, .40))], [(8, (.65, .08, .05)), (10.5, (.04, .35, .40))])]; warm([(x, 14, 4) for x in pick((-6, 0, 6), (-18, -6, 6, 18), (-36, -20, -6, 6, 20, 36))], .9)
    end(((0, -5, 2.2), 32, 5.8), ((0, -5, 2.2), 24, 4.4), ((0, -5, 2.2), 15, 3.6))


# ── 中山：河邊山上的紅柱金瓦大飯店 ──
def sc_zhongshan():
    sea(12, scale=.2, wind=5, z=-1.2); X, k = pick((0, .80), (18, 1), (60, .74)); D = 175; m = grassmat('hillg'); land(lambda x, y: -2 + 19 * k * math.exp(-(((x - X) / (95 * k)) ** 2) ** 1.5) * min(1, max(0, (y - 128) / 34)), X - 300, X + 300, 122, 330, 160, 70, m); palace(X, D, 74 * k, 22 * k, 8.4 * k, 4, ((.80, .42, .06), (.34, .17, .03)), ((.62, .16, .09), (.28, .075, .045)), ((.66, .07, .04), (.32, .04, .025)), 17 * k, 13); R = random.Random(3); bushes([(X + R.uniform(-190, 190) * k, R.uniform(131, 160), 1.5 + R.random() * 8 * k, R.uniform(3.5, 7)) for _ in range(150)], 5)
    hills(-1800, 1800, 1500, 330, 4.4, (.10, .18, .08) if DAY else (.065, .085, .06), 900, .0022); con = solidm('con', (.66, .65, .62), (.28, .27, .25)); viaduct([(-600 + i * 40, 112) for i in range(31)], 12, 9, con, 44, 2.4, 1.6, .8)
    if not DAY or WET: tube([[(-600, 105.9, 9.9), (600, 105.9, 9.9)]], .16, led('bled', (1, .68, .36), 5 if NIGHT else 2.2), 5); warm([(X + q * k, D - 26, 24 * k) for q in (-30, -10, 10, 30)], 14)
    lawn(lambda x, y: .1 + .1 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - 9) * .9, 12); pave(2.7, 5, .24); rail3([(-90, 8.4, .1), (90, 8.4, .1)], 1, steel('rl', (.72, .72, .70) if DAY else (.42, .40, .38)), 2.2); trees(pick([(4.2, 7.2, 0, 4.6)], [(-11.6, 7, 0, 5), (13.6, 7.4, 0, 4.4)], [(-27, 7.2, 0, 3.6), (30, 7.2, 0, 3.5)])); [lamp(x, 6.4, .1, pick(4.8, 4.3, 3)) for x in pick([-4], [-6.6], [-12, 12])]; end(((0, -5, 2.2), 32, 6.0), ((0, -5, 2.2), 23, 3.6), ((0, -5, 2.1), 15, 2.8))


# ── 松山：夜裡會發光的 S 形紅色人行橋 ──
def sc_songshan():
    sea(11.5, scale=.18, wind=5, z=-1.2); red = steel('redst', (.72, .035, .045), .3); wh = steel('brw', (.86, .86, .84)); D, X, k = pick((62, 4, .74), (66, 12, 1), (104, 40, 1)); L_ = 70 * k; U = [i / 60 * 2 - 1 for i in range(61)]; yc = lambda u: D + 11 * k * math.sin(u * math.pi); zd = lambda u: (4.6 + 3.2 * (1 - u * u)) * k; vs = []
    for u in U:
        for dy, dz in ((-2, 0), (2, 0), (1.2, -.8), (-1.2, -.8)): vs.append((X + L_ * u, yc(u) + dy * k, zd(u) + dz * k))
    mesh('deck', vs, [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(60) for j in range(4)], wh); [rail3([(X + L_ * u, yc(u) + s * 1.9 * k, zd(u)) for u in U], 1.1 * k, wh, 2 * k, .045 * k) for s in (-1, 1)]; A = {}
    for s in (-1, 1): A[s] = [Vector((X + L_ * .86 * u, yc(u * .86) + s * (2.6 + 5.4 * (1 - u * u)) * k, (1 + 20 * (1 - u * u)) * k)) for u in U]; tube([A[s]], .62 * k, red, 12)
    tube([[A[s][i], (X + L_ * .86 * U[i], yc(U[i] * .86) + s * 2 * k, zd(U[i] * .86))] for s in (-1, 1) for i in range(6, 56, 3)], .07 * k, red, 5); tube([[A[-1][i], A[1][i]] for i in range(16, 46, 5)], .20 * k, red, 7); boxes([(X + L_ * u, yc(u), 4 * k, 5 * k, -3, zd(u) - .6 * k) for u in (-.97, .97)], solidm('con', (.55, .54, .51), (.22, .21, .20)))
    if not DAY or WET:
        e = 7 if NIGHT else 2.6; H = [(1, .10, .12), (1, .40, .06), (1, .85, .10), (.15, .95, .30), (.12, .50, 1), (.55, .20, 1)]; N = len(H)
        for q, c in enumerate(H): a, b = 60 * q // N, 60 * (q + 1) // N; tube([[(X + L_ * u, yc(u) - 2.1 * k, zd(u) - .12 * k) for u in U[a:b + 1]]], .15 * k, led('rb%d' % q, c, e), 6); u = U[(a + b) // 2]; glow(X + L_ * u, yc(u) - 4 * k, zd(u) - 1, (1500 if NIGHT else 400) * k, c, 1)
    skyline(0, pick(360, 620, 1200), 330, pick(18, 28, 50), 30, 84, 12); hills(-1800, 1800, 1700, 200, 2.4, (.11, .19, .10) if DAY else (.07, .09, .075), 900, .002)
    lawn(lambda x, y: .1 + .1 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - 9) * .9, 12); pave(2.6, 5, .24, (.44, .16, .10), (.17, .07, .05), 'track'); trees(pick([(-4, 7.8, 0, 4.4)], [(-12, 7.4, 0, 5)], [(-28, 7.2, 0, 3.6), (31, 7.4, 0, 3.4)])); [lamp(x, 6.4, .1, pick(4.8, 4.3, 3)) for x in pick([-1.4], [-7.4], [-13, 14])]; end(((0, -5, 2.2), 32, 5.6), ((0, -5, 2.2), 23, 3.2), ((0, -5, 2.1), 15, 2.4))


# ── 大安：大樹包圍的公園水池 ──
def sc_daan():
    lawn(lambda x, y: .05 + .5 * noise.noise(Vector((x * .04, y * .04, 5))) * min(1, max(0, (y - 30) / 10)), 120); rx = pick(10, 17, 30); pond(oval(pick(1, 5, 8), 19, rx, 9, wob=.3), .10, .16); R = random.Random(6); trees([((i / 27 * 2 - 1) * pick(28, 46, 84) + R.uniform(-2, 2), 33 + R.uniform(0, 30), 0, R.uniform(8, 14)) for i in range(28)], 9); skyline(pick(0, 10, 0), pick(230, 400, 760), 210, pick(12, 20, 38), 40, 82, 7, .8, .6); pave(3, 5.4, .16); xs = pick([(-5.4, 9.5)], [(-12.4, 8.6), (13.6, 9)], [(-25, 8.4), (27, 8.6)]); trees([(x, y, 0, pick(6.4, 6.6, 4)) for x, y in xs], 11)
    wt = mat('egret', (.92, .92, .90) if DAY else (.55, .52, .50), .7); wd = solidm('bench', (.38, .24, .14), (.16, .105, .07))
    for x in pick([2.6], [4.4], [-8, 9]): boxes([(x, 7.2, 1.7, .10, .50, .55), (x, 7.4, 1.7, .10, .50, .55), (x, 7.62, 1.7, .05, .68, .95)], wd, 'bench'); tube([[(x + s * .7, 7.2, 0), (x + s * .7, 7.2, .5), (x + s * .7, 7.65, .55), (x + s * .7, 7.68, .95)] for s in (-1, 1)], .03, steel('leg2', (.08, .08, .09)), 6)
    for x, y, s in pick([(3, 15, 1)], [(5, 15, 1), (7, 16.4, .9)], [(-6, 14, 1), (12, 15, .9)]): tube([[(x - .34 * s, y, .72 * s), (x - .1 * s, y, .84 * s), (x + .14 * s, y, .82 * s)]], (.05 * s, .13 * s), wt, 8); tube([[(x + .12 * s, y, .84 * s), (x + .26 * s, y, 1.0 * s), (x + .18 * s, y, 1.16 * s), (x + .27 * s, y, 1.30 * s)]], .032 * s, wt, 7); tube([[(x, y, .76 * s), (x, y, 0)]], .012 * s, solidm('leg', (.10, .09, .05)), 5)
    [lamp(x, 6, .1, pick(4.8, 4.4, 3)) for x in pick([-1.8], [-4.4, 11], [-15, 1, 17])]; posts([(x, y, .1) for x, y in oval(pick(1, 5, 8), 19, rx * 1.06, 9.6, wob=.3)[::pick(6, 5, 3)]]); uplit(row((20, 34, 64), 31, 1.4)); end(((0, -5, 2.4), 32, 5.6), ((0, -5, 2.4), 23, 3.4), ((0, -5, 2.4), 16, 2.4))


# ── 萬華：廟前的廣場，重簷的屋頂、紅燈籠 ──
def sc_wanhua():
    boxes([(0, 12, 400, 60, -1, .05)], wet(solidm('path', (.46, .40, .34), (.22, .19, .16), .75), .6), 'path'); boxes([(0, y, 200, .06, .05, .062) for y in range(-2, 18, 2)] + [(x * 2.4, 8, .05, 26, .05, .062) for x in range(-30, 31)], solidm('ln2', (.33, .28, .23), (.15, .13, .11)), 'ln'); T_ = ((.50, .13, .06), (.24, .068, .036)); Wl = ((.52, .30, .20), (.24, .14, .10)); Pl = ((.42, .39, .35), (.20, .185, .165))
    palace(0, 27, 20, 8, 4.1, 2, T_, Wl, Pl, .7, 7); [palace(s * 18.5, 28.5, 12, 7, 3.5, 1, T_, Wl, Pl, .6, 5) for s in (-1, 1)]; lantern_([((i - 5.5) * 1.75, 21.8, 3.7) for i in range(12)], .33); tube([[((i - 6) * 1.75, 21.8, 4.15) for i in range(13)]], .02, solidm('wire', (.05, .04, .04)), 4); lantern_([(s * (13.4 + i * 1.8), 23.8, 3.3) for s in (-1, 1) for i in range(6)], .28); skyline(0, pick(200, 330, 640), 170, pick(10, 16, 30), 26, 48, 14)
    P = pick([(-6.2, 13), (6.2, 13)], [(-13, 12), (13, 12)], [(-27, 12), (27, 12), (-44, 14), (44, 14)]); trees([(x, y, 0, 6) for x, y in P], 8); st = bpy.data.materials['stone']; [boxes([(x, y, 2.4, 2.4, 0, .6)], st) for x, y in P]; warm([(x, 17, 4) for x in pick((-6, 0, 6), (-15, -5, 5, 15), (-34, -16, 0, 16, 34))], 1.2); end(((0, -5, 2.5), 32, 6.4), ((0, -5, 2.5), 24, 4.6), ((0, -5, 2.5), 14, 5.6))


# ── 信義：一節一節往上疊的超高大樓 ──
def sc_xinyi():
    X, D, k = pick((14, 560, .66), (90, 560, .72), (96, 440, .27)); gl = cmat('hi', 2, (.16, .34, .33) if DAY else (.05, .10, .105), 1.2 * k); ed = led('hie', (.55, .95, .90), 0 if DAY and not WET else 5 if NIGHT else 2) if not DAY or WET else steel('hie', (.62, .70, .68)); vs, fs = [], []; z = 0; box(X, D, 62 * k, 62 * k, 0, 24 * k, vs, fs); z = 24 * k; j = len(vs); box(X, D, 52 * k, 52 * k, z, 100 * k, vs, fs)
    for q in range(4): vs[j + q] = (X + (vs[j + q][0] - X) * 1.12, D + (vs[j + q][1] - D) * 1.12, vs[j + q][2]); vs[j + 4 + q] = (X + (vs[j + 4 + q][0] - X) * .74, D + (vs[j + 4 + q][1] - D) * .74, vs[j + 4 + q][2])
    z = 100 * k; E_ = []
    for i in range(8):   # 八節，每節往外張開
        j = len(vs); box(X, D, 36 * k, 36 * k, z, z + 29 * k, vs, fs)
        for q in range(4): vs[j + 4 + q] = (X + (vs[j + 4 + q][0] - X) * 1.26, D + (vs[j + 4 + q][1] - D) * 1.26, vs[j + 4 + q][2])
        z += 30 * k; w = 23.4 * k; E_.append([(X - w, D - w, z - k), (X + w, D - w, z - k), (X + w, D + w, z - k), (X - w, D + w, z - k), (X - w, D - w, z - k)])
    box(X, D, 24 * k, 24 * k, z, z + 16 * k, vs, fs); box(X, D, 13 * k, 13 * k, z + 16 * k, z + 32 * k, vs, fs); mesh('hi', vs, fs, gl); tube(E_, .55 * k, ed, 5); tube([[(X, D, z + 32 * k), (X, D, z + 74 * k)]], (2 * k, .5 * k), steel('mast', (.7, .72, .72)), 8)
    skyline(0, pick(420, 760, 1400), 500, pick(20, 32, 54), pick(44, 44, 34), pick(120, 120, 72), 15, 1, .6); lawn(y1=200, w=300); R = random.Random(2); trees([(R.uniform(-1, 1) * pick(50, 90, 160), R.uniform(34, 90), 0, R.uniform(5, 9)) for _ in range(pick(26, 44, 70))], 9); pv = asphalt(); flat(.22, -160, 160, 9, 22, pv, 'rd'); w = plain('paint', (.80, .80, .77), (.55, .52, .48), .6); boxes([(i * 5, 15.5, 2.6, .12, .22, .235) for i in range(-30, 31)] + [(pick(-3, -7, -14) + i * 1.0, 11.6, .55, 3.6, .22, .236) for i in range(9)], w, 'pt'); pave(5.8, 9, .38); trees([(x, 7.6, .3, pick(5, 5, 3.6)) for x in pick([-5.6], [-13.5, 14.5], [-28, 24])], 4); [lamp(x, 8, .4, pick(5.6, 5.2, 3.6)) for x in pick([4.4], [-5.5, 9.4], [-14, 9])]; end(((0, -5, 2.4), 32, 10.5), ((0, -5, 2.4), 23, 8.0), ((0, -5, 2.4), 15, 4.0))


# ── 士林：山腳下綠瓦黃牆的宮殿 ──
def sc_shilin():
    lawn(lambda x, y: .05 + .09 * max(0, y - 22) * min(1, max(0, (abs(x) - 9) / 10) + .4), 130); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 260, pick(170, 150, 110), 6.2, (.085, .16, .06) if DAY else (.05, .075, .045), 620, .003); T_ = ((.035, .26, .22), (.018, .105, .095)); Wl = ((.72, .60, .34), (.31, .25, .15)); Pl = ((.70, .66, .56), (.30, .28, .24)); y = pick(74, 74, 88); palace(0, y, 44, 14, 7, 2, T_, Wl, Pl, 6, 9); [palace(s * 39, y + 4, 22, 11, 5.6, 1, T_, Wl, Pl, 5, 6) for s in (-1, 1)]; st = bpy.data.materials['stone']; boxes([(0, 20 + i * 1.5, 13, 1.5, -1, .14 + i * .19) for i in range(30)], st, 'stair'); boxes([(s * 7, 20 + i * 1.5, .7, 1.5, -1, .9 + i * .19) for i in range(30) for s in (-1, 1)], st, 'stair'); pave(-8, 20, .1, (.46, .43, .38), (.22, .205, .18)); boxes([(0, y_, 200, .06, .1, .112) for y_ in range(-4, 20, 2)], solidm('ln2', (.33, .30, .26), (.15, .135, .12)), 'ln')
    trees([(s * x, y_, .4, h) for s in (-1, 1) for x, y_, h in ((13, 24, 6), (17, 33, 7), (22, 25, 6.4), (27, 36, 7), (33, 27, 6.6), (42, 33, 7), (52, 30, 7))], 6); [lamp(s * pick(5.2, 10, 11), y_, .1, pick(5, 5, 3.6)) for s in (-1, 1) for y_ in pick((17,), (13,), (13,))]; warm([(s * 9, 30, 6) for s in (-1, 1)], 2); end(((0, -5, 2.6), 32, 6.6), ((0, -5, 2.6), 24, 4.8), ((0, -5, 2.6), 15, 4.4))


# ── 北投：冒著熱氣的溫泉谷、木造湯屋 ──
def steam(L):   # 熱氣：一團一團往上飄、上面散開
    for i, (x, y, z, r, h) in enumerate(L):
        bpy.ops.mesh.primitive_cube_add(size=2, location=(x, y, z + h / 2)); o = bpy.context.object; o.scale = (r * 1.7, r, h / 2); bpy.ops.object.transform_apply(scale=True); m = bpy.data.materials.new('steam%d' % i); m.use_nodes = True; m.node_tree.nodes.clear(); t = NT(m.node_tree); L_ = m.node_tree.links; g = t.nd('ShaderNodeTexCoord').outputs['Object']; px, py, pz = t.xyz(g)[:3]; u = t.rng(pz, -h / 2, h / 2); n = t.noise(t.pos(), 1.1 / max(.6, r * .45), 6, .6, .6); rr = t.M('SQRT', t.M('ADD', t.M('POWER', t.M('DIVIDE', px, r * 1.7), 2), t.M('POWER', t.M('DIVIDE', py, r), 2))); d = t.M('MULTIPLY', t.M('SUBTRACT', t.M('MULTIPLY', n, 1.9), t.M('ADD', .62, t.M('MULTIPLY', rr, .55))), t.M('MULTIPLY', t.M('SUBTRACT', 1.0, u), 1.0), clamp=True); d = t.M('MULTIPLY', d, t.rng(rr, .75, 1, 1, 0)); v = t.nd('ShaderNodeVolumePrincipled'); v.inputs['Color'].default_value = (.95, .96, .98, 1); v.inputs['Anisotropy'].default_value = .3; L_.new(t.M('MULTIPLY', d, 1.1 / r), v.inputs['Density']); out = t.nd('ShaderNodeOutputMaterial'); L_.new(v.outputs[0], out.inputs['Volume']); o.data.materials.append(m); o.visible_shadow = False
def rocks(P, c=(.34, .32, .29), dk=(.15, .14, .13), seed=2, name='rock'):   # 石頭
    m = mat(name, c if DAY else dk, .85, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; n = t.noise(t.pos(), 2.2, 9, .7); C = c if DAY else dk; m.node_tree.links.new(t.MX(t.rng(n, .3, .7), tuple(v * .5 for v in C), tuple(v * 1.25 for v in C)), b.inputs['Base Color']); m.node_tree.links.new(t.bump(t.noise(t.pos(), 5, 9, .75), .8, .10), b.inputs['Normal'])
    for i, (x, y, z, r, sz) in enumerate(P):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=r, location=(x, y, z)); o = bpy.context.object; s = Vector((i * 3.1 + seed, i * 1.7, 0)); o.scale.z = sz
        for v in o.data.vertices: p = v.co.normalized(); v.co *= 1 + .30 * noise.noise(p * 1.3 + s) + .12 * noise.noise(p * 3.7 + s)
        o.data.materials.append(m); bpy.ops.object.shade_smooth()
def hut(x, y, w, d, h, rz=0, roof=(.10, .10, .11), wall=(.34, .20, .11)):   # 木造房子：格子拉門、大屋頂
    wl = solidm('hwall', wall, tuple(v * .42 for v in wall)); rf = solidm('hroof', roof, tuple(v * .5 for v in roof), .6); lit = LIT(); wd = solidm('hwood', (.16, .09, .05), (.07, .042, .026)); boxes([(x, y, w, d, 0, h), ], wl); f = y - d / 2; n = max(3, int(w / 1.5)); boxes([(x + w * ((i + .5) / n - .5), f - .03, w / n * .86, .08, .45, h * .82) for i in range(n)], lit if not DAY or WET else solidm('paper', (.80, .76, .66)), 'win'); boxes([(x + w * (i / (n * 3) - .5), f - .08, .07, .08, .35, h * .86) for i in range(n * 3 + 1)] + [(x, f - .08, w, .08, z, z + .07) for z in (.42, h * .42, h * .62, h * .82)] + [(x, f - .9, w + 1, 1.8, .2, .36)], wd, 'lat'); e = 1.3; ov = 1.2; H_ = d * .42; vs = [(x - w / 2 - ov, y - d / 2 - e, h - .1), (x + w / 2 + ov, y - d / 2 - e, h - .1), (x + w / 2 + ov, y + d / 2 + e, h - .1), (x - w / 2 - ov, y + d / 2 + e, h - .1), (x - w * .36, y, h + H_), (x + w * .36, y, h + H_)]; mesh('hr', vs, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)], rf); tube([[vs[4], vs[5]]] + [[vs[a], vs[b]] for a, b in ((0, 4), (3, 4), (1, 5), (2, 5))], .10, rf, 6); warm([(x + w * q, f - 1.4, h * .7) for q in (-.3, .3)], .5)


def sc_beitou():
    lawn(lambda x, y: .05 + max(0, y - 30) * .12 + .2 * noise.noise(Vector((x * .1, y * .1, 5))), 120); rx = pick(9, 16, 28); jade = pond(oval(pick(1.5, 3, 4), 15.5, rx, 7.6, wob=.35), .28); b = bpy.data.materials['water'].node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = {'day': (.10, .42, .38, 1), 'dusk': (.06, .20, .18, 1), 'night': (.035, .12, .13, 1)}[TOD]; R = random.Random(8); rocks([(x + R.uniform(-.3, .3), y + R.uniform(-.3, .3), .05, R.uniform(.35, .95), .7) for x, y in oval(pick(1.5, 3, 4), 15.5, rx, 7.6, 56, .35)]); X = pick(3.4, 9, 17); hut(X, 27, 12, 5, 3.4); hut(X - 15.5, 30, 9, 5, 3.2); hut(X + 17, 31, 11, 5, 3.2); trees([(x, 36 + R.uniform(0, 26), 1, R.uniform(8, 13)) for x in [(i / 21 * 2 - 1) * pick(28, 46, 84) for i in range(22)]], 6); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 330, pick(230, 200, 140), 11.2, (.085, .15, .07) if DAY else (.05, .07, .05), 620, .003)
    uplit(row((18, 32, 60), 34, 2)); steam([(pick(-2.5, -5, -11), 15, 0, 2.4, 7), (pick(3.4, 6, 9), 17, 0, 2.8, 8.5), (pick(-6, -12, -22), 18, 0, 2.2, 6), (pick(8, 15, 24), 15, 0, 2, 6)]); lantern_([(X + i * 3 - 4.5, 23, 2.9) for i in range(4)], .24); pave(2.6, 4.8, .16, (.38, .35, .31)); [lamp(x, 5.8, .1, pick(4.4, 4.2, 3)) for x in pick([-3.6], [-8], [-14, 14])]; end(((0, -5, 2.5), 32, 5.6), ((0, -5, 2.5), 23, 3.4), ((0, -5, 2.5), 21, 1.9))


# ── 內湖：湖上一座白色的拱橋，後面是山 ──
def moonbridge(X, D, w, h, wd, white, k=1):   # 圓拱橋：橋面、底下一個大半圓、欄杆
    n = 40; U = [i / n * 2 - 1 for i in range(n + 1)]; zt = lambda u: h * (1 - u * u) + .5; aw = .46; zb = lambda u: (h * .86) * math.sqrt(max(0, 1 - (u / aw) ** 2)) if abs(u) < aw else -1.2; vs = []
    for u in U:
        for y, z in ((D - wd / 2, zt(u)), (D + wd / 2, zt(u)), (D + wd / 2, zb(u)), (D - wd / 2, zb(u))): vs.append((X + w / 2 * u, y, z))
    mesh('mb', vs, [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(n) for j in range(4)], white); [rail3([(X + w / 2 * u, D + s * wd * .46, zt(u)) for u in U], .95 * k, white, 1.5 * k, .05 * k) for s in (-1, 1)]


def sc_neihu():
    sea(9.6, scale=.09, wind=3, z=-.5); white = steel('brw', (.88, .87, .84), .5); X, D, k = pick((2, 46, .8), (8, 46, 1), (26, 62, 1)); moonbridge(X, D, 34 * k, 6.2 * k, 3.4, white); far = 84; land(lambda x, y: -.9 + 1.5 * min(1, max(0, (y - far + 5 * noise.noise(Vector((x * .04, 2, 0)))) / 6)) + max(0, y - far - 10) * .08, -500, 500, far - 10, far + 170, 220, 50, grassmat()); [land(lambda x, y, s=s: -.7 + 1.3 * min(1, max(0, (s * (x - X) - 15.5 * k) / 3)) * min(1, max(0, 1 - abs(y - D) / 7) * 2.2), X + (15 if s > 0 else -80) * 1.0, X + (80 if s > 0 else -15), D - 9, D + 9, 90, 40, bpy.data.materials['lawn2']) for s in (-1, 1)]
    R = random.Random(5); trees([((i / 33 * 2 - 1) * pick(60, 100, 170), far + 7 + R.uniform(0, 18), .6, R.uniform(6, 11)) for i in range(34)], 5); trees([(X + s * (20 + i * 6) * k, D + 1, .4, R.uniform(4, 6)) for s in (-1, 1) for i in range(3)], 3); hills(*pick((-560, 520), (-1000, 900), (-1600, 1500)), 300, pick(170, 150, 110), 8.8, (.085, .16, .06) if DAY else (.05, .075, .045), 620, .0028); skyline(pick(-60, -160, -330), pick(120, 200, 420), 260, pick(6, 9, 16), 26, 56, 4)
    if not DAY or WET: tube([[(X + 17 * k * u, D - 1.75, 6.2 * k * (1 - u * u) + .42) for u in [i / 20 - 1 for i in range(41)]]], .09, led('bled', (1, .74, .45), 6 if NIGHT else 2.4), 5); [glow(X + q * k, D - 5, 3, 700 if NIGHT else 200) for q in (-9, 0, 9)]
    lawn(lambda x, y: .1 + .1 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - 8) * .6, 11); pave(2.6, 4.8, .24); rail3([(-90, 7.8, .1), (90, 7.8, .1)], .95, solidm('woodr', (.40, .27, .17), (.17, .12, .08)), 2.0, .05); trees(pick([(-4.2, 6.8, 0, 4.8)], [(-11.4, 6.6, 0, 5.2), (14, 6.8, 0, 4.4)], [(-26, 6.8, 0, 3.6), (31, 7, 0, 3.4)]), 9); [lamp(x, 5.8, .1, pick(4.6, 4.3, 3)) for x in pick([-1.2], [-6.4], [-13, 11])]; end(((0, -5, 2.4), 32, 5.0), ((0, -5, 2.4), 23, 3.0), ((0, -5, 2.3), 21, 1.6))


# ── 南港：科技園區的玻璃帷幕與連接兩棟的空橋 ──
def sc_nangang():
    lawn(y1=160, w=300); R = random.Random(9); W_, y, k = pick((1, 150, .8), (1, 150, 1), (1, 170, 1)); L = []; 
    for i, x in enumerate(pick((-62, -22, 24, 66), (-128, -80, -30, 24, 76, 128), (-230, -170, -112, -54, 6, 62, 122, 182, 240))): L.append((x, y + R.uniform(-8, 26), R.uniform(30, 38), 22, R.uniform(44, 78) * k, (0, 3, 1, 0, 3)[i % 5]))
    towers(L, [(.20, .38, .48), (.34, .50, .54), (.56, .60, .62)] if DAY else [(.05, .10, .14), (.07, .12, .14), (.12, .13, .145)], 1.0, 'np'); br = cmat('skyb', 1, (.42, .52, .56) if DAY else (.10, .13, .15), .7); vs, fs = [], []; X = [a[0] for a in L]; [box((X[i] + X[i + 1]) / 2, y + 4, X[i + 1] - X[i] - 24, 7, 25 * k, 31 * k, vs, fs) for i in range(1, len(X) - 1, 2)]; mesh('skyb', vs, fs, br); con = solidm('con', (.70, .69, .66), (.29, .28, .26)); C_ = [(-300 + i * 10, 62 + .0006 * (-300 + i * 10) ** 2) for i in range(61)]; viaduct(C_, 9, 9, con, 27, 2, 1.6, .5); cv = lambda s: (-60 + s, 60.6 + .0006 * (s - 60) ** 2); train(lambda s: cv(s + pick(36, 14, 4)), 8.9, (.86, .87, .87), (.10, .26, .58), pick(3, 4, 5), 16, 2.6, 3.3, .5)
    if not DAY or WET: tube([[(x, y_ - 4.62, 9.1) for x, y_ in C_]], .09, led('bled', (.65, .82, 1), 5 if NIGHT else 2), 5)
    trees([(R.uniform(-1, 1) * pick(56, 92, 170), 72 + R.uniform(0, 40), 0, R.uniform(6, 10)) for _ in range(pick(22, 36, 60))], 4); hills(*pick((-520, 520), (-1000, 1000), (-1600, 1600)), 420, pick(150, 140, 100), 13.2, (.085, .16, .06) if DAY else (.05, .075, .045), 620, .0028); pave(3, 6, .2, (.46, .45, .43), (.22, .215, .21)); trees([(x, 9 + R.uniform(-.5, .5), 0, pick(4.6, 4.8, 3.4)) for x in pick([-5.4, 5.6], [-13, 14.4], [-29, 30])], 7); [lamp(x, 7.4, .1, pick(5, 4.8, 3.4)) for x in pick([-1.6], [-6, 6.8], [-15, 0, 15])]; end(((0, -5, 2.4), 32, 7.4), ((0, -5, 2.4), 23, 5.2), ((0, -5, 2.4), 16, 3.6))


# ── 文山：茶山上的纜車 ──
def teahill(f, x0, x1, y0, y1, gap=2.7, seed=3):   # 一排一排的茶樹：沿著等高線的圓條
    m = mat('tea', (.075, .19, .035) if DAY else (.045, .08, .03), .7, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; n = t.noise(t.pos(), 6, 5, .8); m.node_tree.links.new(t.MX(t.rng(n, .3, .7), (.035, .10, .018) if DAY else (.02, .042, .016), (.15, .30, .06) if DAY else (.075, .12, .045)), b.inputs['Base Color']); m.node_tree.links.new(t.bump(n, 1, .22), b.inputs['Normal']); L = []; y = y0
    while y < y1: L.append([(x, y + .8 * math.sin(x * .05 + y * .03), f(x, y + .8 * math.sin(x * .05 + y * .03)) + .20) for x in [x0 + (x1 - x0) * i / 120 for i in range(121)]]); y += gap * (1 + max(0, y - 30) * .008)
    tube(L, .80, m, 9, 'tea')
def gondola(x, y, z, c, s=1):
    b = steel('gd%d' % int(c[0] * 90), c, .25); g = mat('gg', (.03, .05, .06), .06, (0, 0, 1), Emission_Color=(1, .8, .5, 1), Emission_Strength=0 if DAY and not WET else 1.6); boxes([(x, y, 2.3 * s, 2 * s, z - 3.1 * s, z - 2.5 * s), (x, y, 2.3 * s, 2 * s, z - 1.15 * s, z - .85 * s)] + [(x + a * 1.08 * s, y + d * .92 * s, .16 * s, .16 * s, z - 2.6 * s, z - 1.1 * s) for a in (-1, 1) for d in (-1, 1)], b, 'gd'); boxes([(x, y, 2.16 * s, 1.86 * s, z - 2.55 * s, z - 1.1 * s)], g, 'gd'); tube([[(x, y, z - .9 * s), (x, y - .3 * s, z - .4 * s), (x, y, z)]], .06 * s, steel('gh', (.4, .4, .42)), 6)


def sc_wenshan():
    f = lambda x, y: .1 + max(0, y - 8) * .13 + 1.8 * noise.noise(Vector((x * .03, y * .03, 9))) * min(1, max(0, (y - 8) / 20)); land(f, -170, 170, -8, 150, 300, 200, grassmat()); teahill(f, -120, 120, 13, 92); hills(*pick((-520, 520), (-900, 900), (-1500, 1500)), 260, pick(215, 185, 125), 9.1, (.085, .16, .06) if DAY else (.05, .075, .045), 620, .003); hills(-2200, 2200, 1300, 420, 4.1, (.10, .17, .09) if DAY else (.065, .085, .06), 900, .002); st = steel('gt', (.55, .57, .58) if DAY else (.27, .27, .28), .4); A, B = pick(((-60, 118, 56), (34, 34, 13)), ((-110, 130, 62), (46, 40, 14)), ((-190, 160, 58), (80, 46, 14))); P = lambda t, s: (A[0] + (B[0] - A[0]) * t + s * 1.0, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t - 9 * math.sin(math.pi * ((t * 2) % 1)) * .6)
    tube([[P(i / 60, s) for i in range(61)] for s in (-3, 3)], .06, st, 5)
    for t in (.5, .998): x, y, z = P(t, 0); tube([[(x, y, f(x, y) - 1), (x, y, z + 1)]], (.75, .45), st, 12); boxes([(x, y, 7.6, .7, z + .4, z + 1.0)], st)
    [gondola(*P(t, s), c, 1.35) for t, s, c in ((.10, -3, (.80, .80, .78)), (.24, 3, (.12, .42, .44)), (.36, -3, (.78, .30, .08)), (.58, 3, (.80, .80, .78)), (.72, -3, (.12, .42, .44)), (.86, 3, (.78, .30, .08)))]; R = random.Random(3); trees([(R.uniform(-1, 1) * 120, 100 + R.uniform(0, 40), 13, R.uniform(7, 11)) for _ in range(40)], 5); pave(2.8, 5, .2); [lamp(x, 6.4, .1, pick(4.6, 4.2, 3)) for x in pick([-3.4], [-7.4], [-14, 13])]; trees(pick([(4.2, 8.4, 0, 4.4)], [(12.6, 8, 0, 5)], [(28, 8, 0, 3.8), (-29, 8, 0, 3.5)]), 3); posts([(x, y, f(x, y) + .3) for y in (14, 24, 38, 56, 78) for x, _, _ in row((8 + y * .5, 12 + y * .7, 20 + y * 1.2), y, 0, (4, 6, 9))], .9, 3.2); end(((0, -5, 2.6), 32, 7.8), ((0, -5, 2.6), 23, 5.4), ((0, -5, 2.6), 15, 5.8))
