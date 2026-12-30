"""
他跑的九區，一區一個場景（使用者 2026/12/29：「2、3、4做，但4只有這些區域會做嗎？」→ 他負責的九區都做）。當天去哪一區拜訪，三格就換成哪一區。
照每一區看得出來的東西做，不照抄哪一張照片：淡水＝情人橋與觀音山、八里＝左岸自行車道與跨海的斜張橋、林口＝台地上的住宅大樓、三重＝河邊的斜張大橋、蘆洲＝紅瓦古厝與半月池、
新莊＝河上的弦月拱橋、樹林＝大同山下的電車、五股＝溼地與高架道路、泰山＝山邊的高架捷運。scene.py 讀進來；場景名稱用一個英文字（檔名用 - 分隔）。
"""
AREAS = {'淡水': 'tamsui', '八里': 'bali', '林口': 'linkou', '三重': 'sanchong', '蘆洲': 'luzhou', '新莊': 'xinzhuang', '樹林': 'shulin', '五股': 'wugu', '泰山': 'taishan'}


def tube(runs, r, m, n=8, name='tb'):   # 一串點接成的管子（鋼管、纜索、欄杆）；r 可以給 (頭, 尾)
    vs, fs = [], []; r0, r1 = r if isinstance(r, tuple) else (r, r)
    for P in runs:
        P = [Vector(p) for p in P]; b = len(vs); L_ = len(P)
        for i, p in enumerate(P):
            d = (P[min(L_ - 1, i + 1)] - P[max(0, i - 1)]).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .95 else Vector((1, 0, 0))).normalized(); w = d.cross(u); q = r0 + (r1 - r0) * i / max(1, L_ - 1)
            for k in range(n): a = 2 * math.pi * k / n; vs.append(tuple(p + (u * math.cos(a) + w * math.sin(a)) * q))
        for i in range(L_ - 1):
            for k in range(n): fs.append((b + i * n + k, b + i * n + (k + 1) % n, b + (i + 1) * n + (k + 1) % n, b + (i + 1) * n + k))
    return mesh(name, vs, fs, m, True)


def dusklight():   # 晚上近處的地面不要一片黑：鏡頭後上方一片很淡的光，水面上看不到它
    if DAY: return
    l = bpy.data.lights.new('fill', 'AREA'); l.energy = 6500 if NIGHT else 26000; l.size = 90; l.color = (.72, .78, 1) if NIGHT else (1, .82, .66); o = bpy.data.objects.new('fill', l); S.collection.objects.link(o); o.location = (0, -14, 26); o.rotation_euler = (math.radians(38), 0, 0); o.visible_camera = False; o.visible_glossy = False


def led(name, c, e): return mat(name, (0, 0, 0), .5, (0, 0, 1), Emission_Color=(*c, 1), Emission_Strength=e)
def steel(name, c, rough=.35): return mat(name, c, rough, (0, 0, 1), Metallic=.15)
def solidm(name, day, dk=None, rough=.7): return mat(name, day if DAY or dk is None else dk, rough, (0, 0, 1))


def grassmat(name='lawn2'):
    gr = mat(name, (.10, .17, .045), .95); t = NT(gr.node_tree); b = gr.node_tree.nodes['Principled BSDF']; g = t.noise(t.pos(), .35, 9, .7); f = t.noise(t.pos(), 14, 4, .7); c = t.MX(t.rng(g, .35, .65), (.07, .13, .03) if DAY else (.035, .055, .02), (.19, .26, .08) if DAY else (.08, .10, .036))
    gr.node_tree.links.new(t.MX(1.0, c, t.MX(t.rng(f, .3, .7), (.7, .7, .7), (1.2, 1.2, 1.15)), 'MULTIPLY'), b.inputs['Base Color']); gr.node_tree.links.new(t.bump(f, 1, .10), b.inputs['Normal']); return gr


def guan(cx, w, y, h, seed=5.2, dep=1100):   # 觀音山的輪廓：一長串高高低低的稜線，最高的在中間偏右，兩邊慢慢下去
    P = [(0, 0), (.08, .10), (.16, .20), (.24, .36), (.30, .33), (.37, .52), (.43, .60), (.47, .56), (.54, .86), (.59, 1), (.64, .88), (.70, .70), (.75, .64), (.82, .40), (.90, .18), (1, 0)]
    def prof(u):
        for (a, p), (b, q) in zip(P, P[1:]):
            if u <= b: k = (u - a) / (b - a); return p + (q - p) * k * k * (3 - 2 * k)
        return 0
    hills(cx - w / 2, cx + w / 2, y, h, seed, (.10, .18, .08) if DAY else (.065, .085, .055), dep, .0026, prof=prof)


def trees(pts, seed=3):   # 闊葉樹：樹幹＋幾叢葉子；pts＝(x, y, 地面, 高)
    R = random.Random(seed); bark = plain('bark2', (.16, .11, .07), (.07, .05, .035), .9); runs, B = [], []
    for x, y, z, h in pts:
        runs.append([(x, y, z - .3), (x + .04 * h * R.uniform(-1, 1), y, z + h * .35), (x + .06 * h * R.uniform(-1, 1), y, z + h * .7)])
        for i in range(9): a = R.uniform(0, 6.28); q = h * .30 * R.random() ** .5; B.append((x + q * math.cos(a), y + q * math.sin(a), z + h * R.uniform(.36, .72), h * R.uniform(.17, .25)))
    for q, P in enumerate(runs): h = pts[q][3]; tube([P], (.035 * h, .015 * h), bark, 7, 'trunk')
    bushes(B, seed)
    if DAY: bpy.data.materials['bush'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.11, .22, .05, 1)


def blocks(cx, wid, y, n, k, seed, z=0, hi=(14, 30), cols=None):   # 一般的街屋、公寓：一格一格的窗
    R = random.Random(seed); C = cols or ([(.62, .60, .55), (.56, .47, .40), (.48, .50, .52)] if DAY else [(.15, .14, .13), (.13, .11, .10), (.11, .12, .14)]); ms = [cmat('blk%d%d' % (seed, i), 0, c, .8 * k) for i, c in enumerate(C)]; V = [([], []) for _ in C]
    for i in range(n):
        u = (i + R.uniform(.1, .9)) / n; h = R.uniform(*hi) * k; w = wid / n * R.uniform(.7, 1.15); x = cx + wid * (u - .5); yy = y + R.uniform(-12, 12) * k; v = V[R.randrange(len(C))]; box(x, yy, w, 12 * k, z - 3, z + h, *v)
        if R.random() < .6: box(x + w * R.uniform(-.2, .2), yy, w * .3, 4 * k, z + h, z + h + 3 * k, *v)
    for v, m in zip(V, ms): mesh('blk', *v, m)


def rail3(P, h, m, step=1.8, r=.035):   # 欄杆：順著 P 走
    P = [Vector(p) for p in P]; tube([[p + Vector((0, 0, z)) for p in P] for z in (h, h * .66, h * .33)], r, m, 6); L_ = 0; posts = []
    for a, b in zip(P, P[1:]):
        d = (b - a).length; s = -L_ % step
        while s < d: q = a.lerp(b, s / d); posts.append([q, q + Vector((0, 0, h))]); s += step
        L_ += d
    tube(posts, r * 1.3, m, 6)


# ── 淡水：情人橋、觀音山、夕陽的河口 ──
def sc_tamsui():
    sea(-6, scale=.36, wind=6); D, X, k = pick((92, 6, 1), (92, 26, .92), (150, 62, .72)); white = steel('brw', (.86, .86, .84)); con = solidm('con', (.55, .54, .51), (.22, .21, .20)); guan(*pick((-420, 2300, 1900, 440), (-520, 3000, 2200, 440), (-500, 4200, 2700, 330)))
    zd = lambda u: k * (6.2 + 2.2 * (1 - u * u)); yb = lambda u: D + 9 * k * (1 - u * u); L_ = 62 * k; U = [i / 40 * 2 - 1 for i in range(41)]; vs, fs = [], []
    for u in U:
        for dy, dz in ((-2.2, 0), (2.2, 0), (1.4, -.9), (-1.4, -.9)): vs.append((X + L_ * u, yb(u) + dy * k, zd(u) + dz * k))
    fs = [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(40) for j in range(4)]; mesh('deck', vs, fs, white)
    for s in (-1, 1): rail3([(X + L_ * u, yb(u) + 2.0 * s * k, zd(u)) for u in U], 1.2 * k, white, 2.2 * k, .05 * k)
    um = -.30; bx = X + L_ * um; top = Vector((bx - 9 * k, yb(um), zd(um) + 33 * k)); T_ = []   # 斜斜往後仰的帆形橋塔：左右兩根弧形鋼管在頂端合起來
    for s in (-1, 1): T_.append([Vector((bx + 7 * k * math.sin(math.pi * t) * .8, yb(um) + s * 4.4 * k * (1 - t) ** .8, -2)).lerp(Vector((top.x, top.y, top.z)), t) + Vector((7 * k * math.sin(math.pi * t), s * 2.2 * k * math.sin(math.pi * t), 0)) for t in [i / 24 for i in range(25)]])
    tube(T_, (.95 * k, .35 * k), white, 14); tube([[T_[0][i], T_[1][i]] for i in range(9, 24, 2)], .16 * k, white); C = []
    for i in range(13): u = um + .16 + i * .078; [C.append([T_[q][23 - i // 2], (X + L_ * u, yb(u) + s * 2.1 * k, zd(u))]) for q, s in ((0, -1), (1, 1)) if u < 1]
    for i in range(7): u = um - .12 - i * .085; [C.append([T_[q][23 - i // 2], (X + L_ * u, yb(u) + s * 2.1 * k, zd(u))]) for q, s in ((0, -1), (1, 1)) if u > -1]
    tube(C, .055 * k, white, 5); vs, fs = [], []
    for u in (-.98, .98): box(X + L_ * u, yb(u), 5 * k, 6 * k, -3, zd(u) - .8 * k, vs, fs)
    mesh('pier', vs, fs, con)
    if not DAY or WET:   # 橋上的彩燈
        c, e = ((1, .28, .62), 5) if NIGHT else ((1, .45, .55), 2.2); m = led('tled', c, e); tube([[p + Vector((0, -.98 * k, 0)) for p in T_[0]]], .16 * k, m, 6); tube([[(X + L_ * u, yb(u) - 2.3 * k, zd(u) - .2 * k) for u in U]], .13 * k, led('tled2', (.40, .55, 1) if NIGHT else (1, .62, .35), e), 6)
        for i in range(5): u = -.8 + i * .4; l = bpy.data.lights.new('u', 'POINT'); l.energy = (2600 if NIGHT else 900) * k * k; l.color = c; l.shadow_soft_size = 1; o = bpy.data.objects.new('u', l); S.collection.objects.link(o); o.location = (X + L_ * u, yb(u) - 4 * k, zd(u) + 3 * k); o.visible_camera = False
    # 碼頭：右邊木棧道與繫著的小船
    wd = solidm('plank', (.42, .30, .20), (.17, .12, .09), .8); x0, y0 = pick((9, 7), (13, 7), (19, 8)); vs, fs = [], []
    for i in range(120): box(x0 + 14, y0 + i * .42, 28, .36, .9, 1.02, vs, fs)
    mesh('plk', vs, fs, wd); rail3([(x0, y0, 1), (x0, y0 + 50, 1)], 1.05, white, 1.9); tube([[(x0 + .3, y0 + i * 4, -2), (x0 + .3, y0 + i * 4, .95)] for i in range(13)], .16, wd); boats()
    fog(FOGD * .8); dusklight(); cam3(((0, -4.2, 3), 27, 6.2), ((0, -5, 3), 23, 2.6), ((0, -5, 3), 21, 1.6))


# ── 八里：左岸自行車道，對面是跨過河口的斜張橋 ──
def bike(x, y, z, rz, c, s=1):
    fr = steel('bk%s' % c[0], c); bk = solidm('tyre', (.03, .03, .035), rough=.6); T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(.12, 4, 'X') @ Matrix.Scale(s, 4); P = lambda *p: T @ Vector(p); ring = lambda cx, r: [P(cx + r * math.cos(a), 0, .34 + r * math.sin(a)) for a in [2 * math.pi * i / 28 for i in range(29)]]
    tube([ring(-.52, .33), ring(.52, .33)], .022, bk, 6); tube([[P(c_, 0, .34), P(c_ + .31 * math.cos(a), 0, .34 + .31 * math.sin(a))] for c_ in (-.52, .52) for a in [2 * math.pi * i / 12 for i in range(12)]], .003, bk, 3)
    tube([[P(-.52, 0, .34), P(-.14, 0, .80), P(.36, 0, .82), P(-.02, 0, .32), P(-.52, 0, .34)], [P(-.02, 0, .32), P(-.18, 0, .92)], [P(.52, 0, .34), P(.40, 0, .70), P(.33, 0, 1.02)], [P(.33, -.26, 1.03), P(.36, 0, 1.04), P(.33, .26, 1.03)]], .018, fr, 7); tube([[P(-.32, 0, .93), P(-.06, 0, .95)]], .05, bk, 8); vs, fs = [], []; box(0, 0, 1, 1, 0, 1, vs, fs); mesh('bskt', [tuple(P(.40 + (v[0]) * .26, v[1] * .30, .80 + v[2] * .22)) for v in vs], fs[:4], solidm('bskt', (.25, .25, .26)))


def sc_bali():
    sea(9.4, scale=.32, wind=6, z=-.9); con = solidm('con', (.72, .70, .66), (.30, .28, .26)); white = steel('brw', (.80, .80, .78)); D, X, k = pick((560, 70, .80), (620, 190, .98), (900, 470, .80)); zd = 22 * k; vs, fs = [], []
    box(X, D, 5200, 26 * k, zd - 3.5 * k, zd, vs, fs); [box(X + i * 210 * k, D, 9 * k, 18 * k, -5, zd - 3 * k, vs, fs) for i in range(-9, 11) if i not in (0, -1, 1, 2)]; mesh('dk', vs, fs, con)   # 橋面＋橋墩
    H_ = 205 * k; leg = lambda s: [Vector((X, D + s * (16 * k * (1 - t) ** 1.6 + 1.5 * k), -5 + H_ * t)) for t in [i / 16 for i in range(17)]]; tube([leg(-1), leg(1)], (7.5 * k, 2.6 * k), con, 14); C = []
    for i in range(17): z = -5 + H_ * (.98 - i * .026); C += [[(X, D - 2, z), (X - (40 + i_ * 25) * k, D - 11 * k, zd)] for i_ in (16 - i,)] + [[(X, D - 2, z), (X + (34 + i_ * 13) * k, D - 11 * k, zd)] for i_ in (16 - i,)]
    tube(C, .55 * k, white, 4)
    if not DAY or WET:
        e = 7 if NIGHT else 3; tube([[(X - 2600, D - 13.5 * k, zd + 1), (X + 2600, D - 13.5 * k, zd + 1)]], .9 * k, led('bled', (1, .66, .34), e * .7), 5); m = led('bled2', (1, .80, .56) if not NIGHT else (.80, .86, 1), e * .55); tube([[(X, D - 9.2 * k * (1 - t * .7) - 9 * k * (1 - t) ** 1.6, -5 + H_ * t) for t in (.14, .4, .7, .97)]], 1.5 * k, m, 6)
    hills(*pick((-1500, 1200), (-2600, 2200), (-3600, 3600)), 2600, pick(170, 160, 130), 8.4, (.13, .20, .12) if DAY else (.08, .10, .085), 900, .0022); blocks(*pick((-520, 700), (-560, 1300), (-900, 2600)), 1900, 46, 2.2, 7, 0, (10, 30))
    # 近處：草地、紅色鋪面的自行車道、白虛線、河邊欄杆、兩台單車、一棵樹
    gr = grassmat(); land(lambda x, y: .06 + .05 * noise.noise(Vector((x * .4, y * .4, 1))), -60, 60, -8, 9, 200, 60, gr); vs, fs = [], []; box(0, 3.6, 130, 3.4, -1, .16, vs, fs); pv = wet(solidm('track', (.44, .16, .10), (.17, .07, .05), .75), .5); mesh('tr', vs, fs, pv); w = plain('paint', (.80, .80, .77), (.55, .52, .48), .6); vs, fs = [], []; [box(i * 3.2, 3.6, 1.6, .10, .16, .168, vs, fs) for i in range(-20, 21)]; box(0, 2.05, 130, .08, .16, .168, vs, fs); box(0, 5.15, 130, .08, .16, .168, vs, fs); mesh('pt', vs, fs, w)
    vs, fs = [], []; box(0, 8.6, 130, .7, -3, .34, vs, fs); mesh('wall', vs, fs, solidm('cwall', (.55, .53, .49), (.24, .22, .20))); rail3([(-60, 8.6, .34), (60, 8.6, .34)], 1.0, steel('rl', (.70, .70, .68) if DAY else (.40, .38, .36)), 2.0)
    bx = pick((-1.5, .35), (-5.4, -3.1), (4.6, 7.2)); bike(bx[0], 6.4, .08, .12, (.75, .10, .06)); bike(bx[1], 6.6, .08, .05, (.04, .42, .46)); trees(pick([(5.4, 9 - 1.6, 0, 6.2)], [(-11.5, 7.2, 0, 5.6), (13.5, 7.4, 0, 5.2)], [(17, 7.4, 0, 3.4), (22, 7, 0, 3.7), (-25, 7.4, 0, 3.6)]))
    for x in pick([-4.4], [6.4], [-12, 12]): lamp(x, 7.6, .1, pick(5.2, 4.6, 3.1))
    boats(); fog(FOGD * .8); dusklight(); cam3(((0, -4.6, 1.9), 32, 5.5), ((0, -5, 1.9), 23, 3.0), ((0, -5, 1.8), 21, 1.6))


def flat(z, x0, x1, y0, y1, m, name='flat'): return mesh(name, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], m)


def glow(x, y, z, e, c=(1, .70, .42), r=.6):   # 看不見的點光（窗光、燈籠、站台）
    l = bpy.data.lights.new('u', 'POINT'); l.energy = e; l.color = c; l.shadow_soft_size = r; o = bpy.data.objects.new('u', l); S.collection.objects.link(o); o.location = (x, y, z); o.visible_camera = False


def viaduct(P, w, z, m, step, pw=2.2, d=1.6, par=1.0):   # 高架橋：P 是中線（x, y），橋面、護欄、T 形橋墩
    P = [Vector((*p, 0)) for p in P]; vs, fs = [], []; L_ = 0; N = []
    for i, p in enumerate(P): t = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]).normalized(); N.append(Vector((-t.y, t.x, 0)))
    pr = [(-w / 2, 0), (-w / 2, par), (-w / 2 + .3, par), (-w / 2 + .3, .1), (w / 2 - .3, .1), (w / 2 - .3, par), (w / 2, par), (w / 2, 0), (w * .26, -d), (-w * .26, -d)]; K = len(pr)
    for p, n in zip(P, N): vs += [tuple(p + n * a + Vector((0, 0, z + b))) for a, b in pr]
    for i in range(len(P) - 1): fs += [(i * K + j, i * K + (j + 1) % K, i * K + K + (j + 1) % K, i * K + K + j) for j in range(K)]
    for a, b in zip(P, P[1:]):
        dl = (b - a).length; s = -L_ % step
        while s < dl: q = a.lerp(b, s / dl); box(q.x, q.y, pw * .86, pw * .86, -2, z - d - .4, vs, fs); box(q.x, q.y, w * .62, pw, z - d - 1.3, z - d, vs, fs); s += step
        L_ += dl
    mesh('via', vs, fs, m)


def train(P, z, body, band, cars=4, L_=20, w=2.9, h=3.5, gap=.7):   # 電車：P(s) → (x, y) 沿線位置；白車身、窗帶、色帶、車門
    bm = steel('tb', body, .25); gl = mat('tg', (.02, .03, .04), .08, (0, 0, 1), Emission_Color=(1, .82, .58, 1), Emission_Strength=0 if DAY and not WET else 2.6 if NIGHT else 1.3); bn = steel('tn', band, .3); dk = solidm('tu', (.10, .10, .11)); V = [([], []) for _ in range(4)]
    for c in range(cars):
        a, b = Vector((*P(c * (L_ + gap)), z)), Vector((*P(c * (L_ + gap) + L_), z)); u = (b - a).normalized(); n = Vector((-u.y, u.x, 0)); U = (b - a).length
        def bx(s0, s1, o0, o1, z0, z1, q):
            i = len(V[q][0]); V[q][0].extend(tuple(a + u * s + n * o + Vector((0, 0, zz))) for zz in (z0, z1) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))); V[q][1].extend([(i, i + 1, i + 5, i + 4), (i + 1, i + 2, i + 6, i + 5), (i + 2, i + 3, i + 7, i + 6), (i + 3, i, i + 4, i + 7), (i + 4, i + 5, i + 6, i + 7)])
        bx(0, U, -w / 2, w / 2, .9, h, 0); bx(.15, U - .15, -w * .42, w * .42, h, h + .22, 0); bx(.8, U - .8, -w * .4, w * .4, .3, .9, 3); bx(0, U, -w / 2 - .012, w / 2 + .012, 1.12, 1.42, 2)
        for i in range(6): s = U * (.045 + i * .162); bx(s, s + U * .10, -w / 2 - .02, w / 2 + .02, 1.95, 2.85, 1)
        if c == 0: bx(-.03, 0, -w * .40, w * .40, 1.85, 3.0, 1)
        if c == cars - 1: bx(U, U + .03, -w * .40, w * .40, 1.85, 3.0, 1)
    for (vs, fs), m in zip(V, (bm, gl, bn, dk)): mesh('train', vs, fs, m)


# ── 三重：河濱公園，對岸是臺北，右邊一座斜斜往後仰的大斜張橋 ──
def sc_sanchong():
    sea(12.5, scale=.22, wind=5, z=-1.2); con = steel('con', (.86, .86, .84), .5); cab = steel('cab', (.92, .74, .30), .4); X, D, k = pick((20, 250, .82), (74, 270, .86), (150, 300, .66)); zd = 17 * k; vs, fs = [], []
    box(X - 40 * k, D, 1500, 22 * k, zd - 3 * k, zd, vs, fs); [box(X + i * 62 * k, D, 5 * k, 16 * k, -4, zd - 2 * k, vs, fs) for i in range(1, 9)]; [box(X - (150 + i * 62) * k, D, 5 * k, 16 * k, -4, zd - 2 * k, vs, fs) for i in range(0, 6)]; mesh('dk', vs, fs, con)
    # 拱形的塔往後仰，跨在橋面上；前後兩面扇形的纜索
    T_ = lambda t: Vector((X + 30 * k * math.sin(math.pi * t / 2) ** 1.2, D, -3 + 96 * k * math.sin(math.pi * t / 2))); arch = []
    for i in range(61): a = math.pi * i / 60; h = math.sin(a); arch.append((X + 26 * k * h, D - 15 * k * math.cos(a) * (1 - .15 * h), -3 + 94 * k * h ** .8))
    tube([arch], 3.0 * k, con, 14); C = []
    for i in range(15):
        a = math.pi * (.5 - .022 * i); h = math.sin(a); top = (X + 26 * k * h, D - 15 * k * math.cos(a) * (1 - .15 * h), -3 + 94 * k * h ** .8)
        for s in (-1, 1): C += [[top if s < 0 else (top[0], 2 * D - top[1], top[2]), (X - (26 + i * 8.6) * k, D + s * 10 * k, zd)], [top if s < 0 else (top[0], 2 * D - top[1], top[2]), (X + (36 + i * 4.4) * k, D + s * 10 * k, zd)]]
    tube(C, .26 * k, cab, 4)
    if not DAY or WET:
        e = 6 if NIGHT else 2.6; tube([[(X - 700, D - 11.2 * k, zd + .6), (X + 700, D - 11.2 * k, zd + .6)]], .5 * k, led('bled', (1, .68, .36), e), 5); tube([[(x, y - 3.1 * k, z) for x, y, z in arch[2:30]]], .4 * k, led('bled2', (.45, .62, 1) if NIGHT else (1, .75, .5), e * .8), 5)
    city(*pick((-60, 640), (-60, 1150), (60, 1900)), y=900, n=80, k=.52, z=-3); hills(-2600, 2600, 2700, 210, 6.4, (.12, .19, .12) if DAY else (.075, .095, .085), 900, .002)
    # 近處：河濱草地、步道、堤岸、樹、路燈
    gr = grassmat(); land(lambda x, y: .1 + .10 * noise.noise(Vector((x * .13, y * .13, 2))) - max(0, y - 10) * .9, -70, 70, -8, 13, 220, 70, gr); vs, fs = [], []; box(0, 4.4, 150, 1.9, -1, .24, vs, fs); mesh('path', vs, fs, wet(solidm('path', (.40, .375, .335), (.24, .22, .20)), .5))
    trees(pick([(-3.6, 8.2, 0, 4.6), (3.9, 8.6, 0, 3.4)], [(-9.6, 7.8, 0, 5.4), (-6.2, 9.0, 0, 3.8), (13.4, 8.2, 0, 5.0)], [(-24, 8, 0, 3.6), (-20, 8.8, 0, 3.2), (19, 8.2, 0, 3.4), (30, 8, 0, 3.7)])); [lamp(x, 6.4, .1, pick(4.8, 4.3, 3.0)) for x in pick([-1.0], [-1.6], [-9, 13])]
    boats(); fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.1), 32, 5.7), ((0, -5, 2.1), 23, 3.2), ((0, -5, 2.0), 21, 1.7))


# ── 新莊：河上一座白色的弦月拱橋，後面是副都心新蓋的大樓 ──
def sc_xinzhuang():
    sea(11.5, scale=.22, wind=5, z=-1.2); con = steel('con', (.88, .88, .86), .45); X, D, k = pick((4, 170, .74), (30, 190, .92), (70, 210, .72)); zd = 11 * k; H_, W2 = 42 * k, 74 * k; vs, fs = [], []; box(X, D, 1500, 19 * k, zd - 2.2 * k, zd, vs, fs); [box(X + s * (74 + i * 40) * k, D, 4 * k, 15 * k, -4, zd - 1.5 * k, vs, fs) for i in range(8) for s in (-1, 1)]; mesh('dk', vs, fs, con); C = []
    for s in (-1, 1):   # 兩片拱往內靠，在頂上接起來
        A = [Vector((X + W2 * math.cos(a), D + s * (9.5 - 6 * math.sin(a)) * k, zd - 2 * k + H_ * math.sin(a))) for a in [math.pi * i / 48 for i in range(49)]]; tube([A], 1.5 * k, con, 12)
        for i in range(4, 45, 2): C.append([A[i], (A[i].x, D + s * 9.5 * k, zd)])
        if s < 0 and (not DAY or WET): tube([[p + Vector((0, -1.6 * k, 0)) for p in A]], .30 * k, led('aled', (.55, .70, 1) if NIGHT else (1, .74, .48), 6 if NIGHT else 2.4), 6)
    tube(C, .16 * k, con, 4); tube([[(X + W2 * math.cos(a), D - 3.5 * k, zd - 2 * k + H_ * math.sin(a)), (X + W2 * math.cos(a), D + 3.5 * k, zd - 2 * k + H_ * math.sin(a))] for a in [math.pi * (.3 + .1 * i) for i in range(5)]], .7 * k, con)
    if not DAY or WET: tube([[(X - 700, D - 9.8 * k, zd + .5), (X + 700, D - 9.8 * k, zd + .5)]], .36 * k, led('bled', (1, .68, .36), 5 if NIGHT else 2.4), 5)
    # 副都心：一叢玻璃大樓
    R = random.Random(8); C_ = [(.30, .42, .50), (.62, .62, .60), (.42, .38, .34)] if DAY else [(.08, .11, .145), (.13, .13, .14), (.12, .10, .09)]; ms = [cmat('nz%d' % q, q, C_[q], .75) for q in range(3)]; V = [([], []) for _ in range(3)]; cx, wd = pick((-30, 330), (-150, 620), (-120, 1200))
    for i in range(34):
        u = (i + R.random()) / 34; hh = (34 + 74 * math.exp(-((u - .45) / .24) ** 2) * R.uniform(.55, 1.05)); q = R.randrange(3); x = cx + wd * (u - .5); y = 560 + R.uniform(-60, 80); w_ = R.uniform(15, 25)
        if R.random() < .35: prism(x, y, w_ * .55, 9, -3, hh, *V[q], top=.92, slant=hh * .05)
        else: box(x, y, w_, 16, -3, hh, *V[q]); box(x, y, w_ * .5, 8, hh, hh + 5, *V[q])
        box(x, y - 12, w_ * 1.3, 18, -3, 9, *V[(q + 1) % 3])
    for v, m in zip(V, ms): mesh('nz', *v, m)
    blocks(*pick((0, 700), (0, 1300), (0, 2300)), 480, 70, .8, 17, 0, (10, 24)); hills(-2600, 2600, 2600, 200, 3.1, (.12, .19, .11) if DAY else (.075, .095, .08), 900, .002)
    gr = grassmat(); land(lambda x, y: .1 + .10 * noise.noise(Vector((x * .13, y * .13, 5))) - max(0, y - 9) * .9, -70, 70, -8, 12, 220, 70, gr); vs, fs = [], []; box(0, 3.8, 150, 2.2, -1, .24, vs, fs); mesh('path', vs, fs, wet(solidm('path', (.50, .24, .17), (.20, .10, .075)), .5)); rail3([(-70, 8.4, .1), (70, 8.4, .1)], 1.0, steel('rl', (.72, .72, .70) if DAY else (.42, .40, .38)), 2.2)
    trees(pick([(3.8, 7.6, 0, 4.4)], [(9.6, 7.2, 0, 5.2), (13.4, 7.6, 0, 4.2), (-13, 7.5, 0, 4.6)], [(22, 7.4, 0, 3.6), (26, 7.6, 0, 3.0), (-23, 7.4, 0, 3.6)])); [lamp(x, 6.2, .1, pick(4.8, 4.3, 3.0)) for x in pick([-3.6], [-6.6], [-11, 11])]
    boats(); fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.1), 32, 5.7), ((0, -5, 2.1), 23, 3.2), ((0, -5, 2.0), 21, 1.7))


# ── 林口：台地邊緣的坡地，後面整排住宅大樓 ──
def sc_linkou():
    gr = grassmat(); land(lambda x, y: .1 + 1.1 * noise.noise(Vector((x * .025, y * .025, 3))) * min(1, max(0, y - 9) / 20) + max(0, y - 20) * .035, -260, 260, -8, 210, 300, 180, gr); R = random.Random(21); C_ = [(.70, .64, .56), (.55, .43, .35), (.62, .63, .64)] if DAY else [(.165, .15, .13), (.13, .105, .09), (.125, .13, .15)]; ms = [cmat('lk%d' % q, 0 if q < 2 else 2, C_[q], .82) for q in range(3)]; V = [([], []) for _ in range(3)]; N, wd = pick((15, 230), (24, 480), (70, 1500))
    for r in range(2):
        for i in range(N):   # 住宅大樓：一棟三段、陽台凹下去、屋頂有斜頂或框架
            u = (i + R.uniform(.25, .75)) / N; x = wd * (u - .5) + r * 7; y = pick(250, 250, 560) + r * 95 + R.uniform(-16, 16); hh = R.uniform(46, 74) * (1 + .22 * r); w_ = R.uniform(11, 16); q = R.randrange(3); z0 = 4; box(x, y, w_, 13, z0, z0 + hh, *V[q]); box(x - w_ * .32, y - 7.4, w_ * .22, 2.4, z0, z0 + hh * .96, *V[(q + 1) % 3]); box(x + w_ * .32, y - 7.4, w_ * .22, 2.4, z0, z0 + hh * .96, *V[(q + 1) % 3]); box(x, y, w_ * .55, 7, z0 + hh, z0 + hh + 5, *V[q])
            if R.random() < .5: j = len(V[q][0]); prism(x, y, w_ * .36, 4, z0 + hh + 5, z0 + hh + 11, *V[q], n=4, top=.12)
    for v, m in zip(V, ms): mesh('lk', *v, m)
    B = [(R.uniform(-wd * .55, wd * .55), R.uniform(120, 205), 3 + R.random(), R.uniform(3.4, 6)) for _ in range(pick(150, 260, 420))]; bushes(B, 4); hills(-3000, 3000, 2600, 230, 9.3, (.12, .19, .12) if DAY else (.075, .095, .085), 900, .002)
    # 近處：往社區去的路、路樹、路燈
    pv = asphalt(); vs, fs = [], []; cv = lambda y: pick(-1.2, -4, -8) + .0016 * max(0, y) ** 2 * pick(1, 1.6, 2.4); Y = [-8 + i * 2 for i in range(90)]; w_ = 3.4
    zl = lambda y: .28 + max(0, y - 20) * .035
    for y in Y: vs += [(cv(y) - w_, y, zl(y)), (cv(y) + w_, y, zl(y))]
    mesh('rd', vs, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(Y) - 1)], pv); w = plain('paint', (.80, .80, .77), (.55, .52, .48), .6); vs, fs = [], []
    for s, a, b in ((-3.15, 0, 1), (3.05, 0, 1), (-.05, 0, .5)):
        for i in range(88):
            y = -8 + i * 2; j = len(vs)
            if b < 1 and i % 3: continue
            for yy in (y, y + 2 * (1 if b == 1 else .9)): vs += [(cv(yy) + s, yy, zl(yy) + .015), (cv(yy) + s + .10, yy, zl(yy) + .015)]
            fs.append((j, j + 1, j + 3, j + 2))
    mesh('ln', vs, fs, w); T_ = []
    for i in range(9): y = 11 + i * 13; T_ += [(cv(y) + 5.6, y, zl(y) - .2, R.uniform(4.4, 5.8)), (cv(y) - 5.8, y + 5, zl(y) - .2, R.uniform(4.2, 5.6))]
    trees(T_, 5); [lamp(cv(y) + 4.4, y, zl(y), pick(5.4, 5, 4)) for y in (9, 34)]; fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.6), 32, 7.0), ((0, -5, 2.6), 23, 4.4), ((0, -5, 2.6), 21, 2.4))


# ── 蘆洲：紅瓦燕尾的老宅院，前面一口半月池，後面是現在的大樓 ──
def roofC(cx, y, w, dp, z, h, tile, ridge, dx=0, end=1.3):   # 閩南式屋頂：兩面往下凹的紅瓦、中間往下彎兩頭翹起來的屋脊、瓦隴一條一條
    n, m_ = 60, 10; sag = lambda u: .42 * abs(2 * u - 1) ** 2.4; pf = lambda t: (1 - t) ** 1.25; vs, fs = [], []
    for s in (-1, 1):
        b = len(vs)
        for j in range(m_ + 1):
            for i in range(n + 1): u, t = i / n, j / m_; vs.append((cx + w * (u - .5), y + s * dp / 2 * t, z + h * pf(t) + sag(u) * (1 - .35 * t)))
        fs += [(b + j * (n + 1) + i, b + j * (n + 1) + i + 1, b + (j + 1) * (n + 1) + i + 1, b + (j + 1) * (n + 1) + i) for j in range(m_) for i in range(n)]
    mesh('roof', vs, fs, tile, True); N = int(w / .34); tube([[(cx + w * (i / N - .5), y - dp / 2 * t, z + h * pf(t) + sag(i / N) * (1 - .35 * t) + .03) for t in [q / m_ for q in range(m_ + 1)]] for i in range(N + 1)], .062, tile, 6)
    R_ = [(cx + (w + .5) * (u - .5), y, z + h + sag(u) + .16 + end * max(0, abs(2 * u - 1) - .78) ** 1.3 * 6 * .32) for u in [i / 60 for i in range(61)]]; tube([R_], .17, ridge, 8); tube([[(x, yy, zz - .22) for x, yy, zz in R_]], .15, solidm('rwall', (.86, .82, .74), (.36, .32, .27)), 8)
    for s in (0, -1): tube([[R_[s], (R_[s][0] + (.55 if s else -.55), y - .20, R_[s][2] + .42)], [R_[s], (R_[s][0] + (.55 if s else -.55), y + .20, R_[s][2] + .42)]], (.10, .02), ridge, 6)


def sc_luzhou():
    tile = solidm('tile', (.46, .135, .075), (.20, .062, .036), .62); ridge = solidm('ridge', (.52, .17, .10), (.24, .08, .05), .6); brick = mat('brick', (.40, .14, .085) if DAY else (.19, .068, .042), .8, (0, 0, 1)); t = NT(brick.node_tree); b = brick.node_tree.nodes['Principled BSDF']; bt = t.nd('ShaderNodeTexBrick'); uv = t.nd('ShaderNodeCombineXYZ'); px, py, pz = t.xyz(t.pos())[:3]; brick.node_tree.links.new(t.M('ADD', px, py), uv.inputs[0]); brick.node_tree.links.new(pz, uv.inputs[1]); brick.node_tree.links.new(uv.outputs[0], bt.inputs['Vector']); bt.inputs['Scale'].default_value = 3.2
    for i, c in enumerate(((.42, .145, .085), (.34, .11, .07), (.60, .50, .42))): bt.inputs[i + 1].default_value = (*(v * (1 if DAY else .48) for v in c), 1)
    bt.inputs['Mortar Size'].default_value = .012; brick.node_tree.links.new(bt.outputs[0], b.inputs['Base Color']); stone = solidm('stone', (.52, .49, .44), (.23, .21, .19)); wh = solidm('lime', (.84, .80, .72), (.36, .32, .27)); wood = solidm('door', (.30, .07, .04), (.14, .034, .022), .5); lit = led('wlit', (1, .60, .26), 0 if DAY and not WET else 5 if NIGHT else 2.2); X, Y0, k = pick((0, 21, 1), (2.2, 21, 1), (0, 24, 1))
    def hall(cx, y, w, dp, h, rh, doors, wings=False):
        vs, fs = [], []; box(cx, y, w, dp - 1.6, .5, h, vs, fs); mesh('hw', vs, fs, brick); vs, fs = [], []; box(cx, y - .3, w + .5, dp + .5, 0, .5, vs, fs); mesh('hb', vs, fs, stone); f = y - (dp - 1.6) / 2; D = [([], []) for _ in range(3)]
        for q, (x, kind) in enumerate(doors):
            if kind: box(cx + x, f - .03, 1.9, .10, .5, 3.0, *D[0]); box(cx + x - .40, f - .10, .77, .06, .55, 2.8, *D[1]); box(cx + x + .40, f - .10, .77, .06, .55, 2.8, *D[1])
            else:
                box(cx + x, f - .03, 1.5, .10, 1.3, 2.7, *D[0]); box(cx + x, f - .05, 1.24, .08, 1.42, 2.58, *D[2])
                for i in range(6): box(cx + x - .5 + i * .2, f - .12, .07, .07, 1.42, 2.58, *D[1])
        for (a, c), m in zip(D, (wh, wood, lit)):
            if a: mesh('dw', a, c, m)
        roofC(cx, y, w + 1.0, dp + .4, h - .1, rh, tile, ridge)
    hall(X, Y0 + 13, 15, 7, 4.6, 2.1, [(0, 1), (-3.6, 0), (3.6, 0)]); hall(X, Y0, 13, 5.6, 3.7, 1.7, [(0, 1), (-3.2, 0), (3.2, 0)])   # 後廳高、門廳低
    for s in (-1, 1): hall(X + s * 12.2, Y0 + 1.2, 8.2, 5.4, 3.2, 1.45, [(-1.9, 0), (1.9, 0)])
    if not DAY or WET:   # 門口兩盞紅燈籠、簷下的光
        rl = led('rl', (1, .16, .05), 5 if NIGHT else 2.5)
        for s in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.36, location=(X + s * 1.75, Y0 - 2.6, 3.0)); o = bpy.context.object; o.scale.z = .85; o.data.materials.append(rl); glow(X + s * 1.75, Y0 - 3.3, 2.9, 90 if NIGHT else 40, (1, .42, .20), .3)
        [glow(X + x, Y0 - 3.6, 2.6, 130 if NIGHT else 50) for x in (-12, -5, 5, 12)]
        [glow(X + x, 5.5, 3.4, 240 if NIGHT else 60) for x in pick((-4, 4), (-9, 0, 9), (-20, -7, 7, 20))]   # 近處的草地與池緣
    # 半月池：平靜的水、石頭池緣；埕是紅磚
    r = pick(9.5, 15, 24); wy = Y0 - 5.6; m = mat('water', WATER, .02, (1, 0, 0), IOR=1.333); t = NT(m.node_tree); m.node_tree.links.new(t.bump(t.noise(t.pos(), 2.2, 4, .5), .10, .05), m.node_tree.nodes['Principled BSDF'].inputs['Normal']); ar = [(X + r * math.cos(a), wy - .62 * r * math.sin(a)) for a in [math.pi * i / 48 for i in range(49)]]; mesh('pond', [(x, y, .02) for x, y in ar], [tuple(range(49))], m); tube([[(x, y, .12) for x, y in ar + [ar[0]]]], .26, stone, 8); fl = wet(solidm('yard', (.36, .16, .105), (.16, .075, .05), .8), .5); flat(.03, -900, 900, wy, Y0 + 900, fl)
    gr = grassmat(); vs = [(x, y, .05) for x, y in ar]; n0 = 49; vs += [(X + (r + 90) * math.cos(a), wy - (.62 * r + 60) * math.sin(a), .05) for a in [math.pi * i / 48 for i in range(49)]]; mesh('lw', vs, [(i, i + 1, n0 + i + 1, n0 + i) for i in range(48)], gr); trees(pick([(-7.6, Y0 - 3.4, 0, 6), (8, Y0 + 7, 0, 7.5)], [(-15.5, Y0 - 3.6, 0, 7), (21, Y0 + 1, 0, 8), (-21, Y0 + 5, 0, 8)], [(-26, Y0 - 3, 0, 7), (25, Y0 - 3, 0, 6.4), (-38, Y0, 0, 7.5), (39, Y0, 0, 7.5)]))
    blocks(*pick((0, 190), (0, 330), (0, 900)), pick(175, 175, 290), pick(12, 20, 44), 1.25, 31, 0, (18, 44)); boats_ = 0; fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.6), 32, 5.1), ((0, -5, 2.6), 24, 3.6), ((0, -5, 2.6), 21, 2.0))


# ── 樹林：大同山下的鐵路，電車從前面彎過去 ──
def sc_shulin():
    gr = grassmat(); land(lambda x, y: .05 + .10 * noise.noise(Vector((x * .13, y * .13, 5))), -200, 200, -8, 140, 260, 180, gr); A = pick(40, 42, 40); rl = steel('rail', (.45, .43, .41), .25); bal = mat('bal', (.36, .33, .30) if DAY else (.15, .14, .13), .95); t = NT(bal.node_tree); bal.node_tree.links.new(t.bump(t.noise(t.pos(), 14, 4, .8), 1, .12), bal.node_tree.nodes['Principled BSDF'].inputs['Normal']); cv = lambda s, o=0: (-150 + s, A + o + .0024 * (s - 150) ** 2)
    Q = [s * 2.5 for s in range(121)]; vs, fs = [], []
    for s in Q: x, y = cv(s); vs += [(x, y - 5.6, 0), (x, y - 4.6, .55), (x, y + 8.8, .55), (x, y + 9.8, 0)]
    for i in range(120): fs += [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for j in range(3)]
    mesh('bal', vs, fs, bal); tube([[(*cv(s, o), .78) for s in Q] for o in (-1.9, -.83, 2.6, 3.67)], .055, rl, 6); vs, fs = [], []
    for i in range(420): [box(*cv(i * .7 + 2, o), .24, 2.3, .52, .68, vs, fs) for o in (-1.36, 3.13)]
    mesh('slp', vs, fs, solidm('slp', (.44, .42, .38), (.19, .18, .165))); train(lambda s: cv(s + pick(132, 112, 104), -1.36), .1, (.86, .86, .85), (.10, .26, .58), pick(4, 5, 6)); pl = steel('pole', (.46, .48, .48) if DAY else (.22, .22, .22), .4); W_ = []
    for i in range(12): x, y = cv(i * 27 + 6, 6.2); W_ += [[(x, y, .4), (x, y, 7.6)], [(x, y, 6.9), (x, y - 8.6, 6.9)], [(x, y, 5.9), (x, y - 8.6, 6.9)]]
    tube(W_, .11, pl, 7); tube([[(*cv(s, o), z) for s in Q] for o in (-1.36, 3.13) for z in (5.5, 6.7)], .022, pl, 4)
    hills(*pick((-520, 560), (-900, 1000), (-1500, 1700)), 400, pick(185, 160, 115), 12.7, (.085, .16, .06) if DAY else (.05, .075, .045), 620, .0026); R = random.Random(4); trees([(R.uniform(-1, 1) * pick(60, 95, 170), A + 30 + R.uniform(0, 70), 0, R.uniform(5, 9)) for _ in range(pick(26, 40, 62))], 8); blocks(*pick((40, 130), (60, 260), (60, 520)), 190, pick(7, 12, 24), 1, 23, 0, (9, 24))
    vs, fs = [], []; box(0, 8.2, 200, 2.6, -1, .16, vs, fs); mesh('path', vs, fs, wet(solidm('path', (.40, .375, .335), (.24, .22, .20)), .5))
    rail3([(-120, A - 9, .05), (120, A - 9, .05)], 1.05, steel('fence', (.80, .80, .78) if DAY else (.40, .38, .36)), 2.0); trees(pick([(-4.6, 6.6, 0, 4.4)], [(-10.4, 5, 0, 5.2), (12.6, 4.8, 0, 4.4)], [(-23, 5, 0, 3.4), (24, 5, 0, 3.5)]), 6); [lamp(x, 5.4, .05, pick(4.8, 4.4, 3.0)) for x in pick([3.9], [7.6], [-9, 10])]; fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.4), 32, 5.9), ((0, -5, 2.4), 23, 3.6), ((0, -5, 2.3), 21, 2.0))


# ── 五股：溼地、蘆葦，上面是兩層的高架道路，後面觀音山 ──
def sc_wugu():
    sea(-6, scale=.10, wind=3); con = solidm('con', (.62, .61, .58), (.26, .25, .235)); gr = grassmat(); R = random.Random(9); guan(*pick((-820, 1500, 1500, 440), (-1300, 2500, 1700, 480), (-1700, 3900, 1900, 420)), 7.7, 900); far = pick(130, 130, 140)
    land(lambda x, y: -.6 + 1.1 * min(1, max(0, (y - far + 6 * noise.noise(Vector((x * .03, 1, 0)))) / 8)), -700, 700, far - 14, far + 160, 220, 40, gr)
    E_ = pick((62, 215), (90, 225), (110, 215)); C_ = [(-420 + i * 14, E_[1] - 46 * math.sin(math.pi * i / 60) ** 2 + (i - 30) * .35) for i in range(61)]; viaduct(C_, 17, 10, con, 32, 2.6, 2); viaduct([(x, y + 20) for x, y in C_], 17, 19, con, 32, 2.6, 2)
    if not DAY or WET:
        for z, o in ((11.3, -8.7), (20.3, 11.3)): tube([[(x, y + o, z) for x, y in C_]], .16, led('bled', (1, .68, .36), 7 if NIGHT else 3), 5)
    LP = [[(x, y + 11, 19), (x, y + 11, 28), (x, y + 9, 28.6)] for x, y in C_[::3]]; tube(LP, .16, steel('lp', (.55, .56, .56) if DAY else (.25, .25, .25)), 5)
    # 沙洲與蘆葦：一叢一叢，風吹往同一邊
    isl = [((-3.6, 12, 4.6, 2.0), (5.2, 20, 4.4, 2.4), (-9, 34, 9, 4), (9, 46, 12, 5)), ((-11, 10, 6.4, 2.6), (11.5, 14, 6.6, 3), (-15, 30, 13, 5), (17, 42, 17, 6), (2, 62, 13, 5)), ((-23, 12, 10, 2.4), (21, 12, 9, 2.2), (-34, 30, 20, 5), (30, 38, 22, 6), (0, 60, 18, 5))][{'m': 0, 'd': 1, 'w': 2}[FMT]]; H = lambda x, y: max(-1.2 + 1.65 * math.exp(-(((x - a) / c) ** 2 + ((y - b) / d) ** 2) ** 1.6) for a, b, c, d in isl); land(H, -70, 70, 2, 80, 280, 160, gr); vs, fs = [], []; V2, F2 = [], []
    for a, b, c, d in isl:
        for _ in range(int(150 * c * d / (1 + b * .05))):
            x, y = a + c * R.uniform(-1, 1), b + d * R.uniform(-1, 1); z = H(x, y)
            if z < .06: continue
            h = R.uniform(1.0, 2.3); ln = R.uniform(.12, .34) * h; w = .022 + b * .0008; j = len(vs); vs += [(x - w, y, z), (x + w, y, z), (x + ln * .4 + w * .7, y, z + h * .6), (x + ln * .4 - w * .7, y, z + h * .6), (x + ln, y, z + h)]; fs += [(j, j + 1, j + 2, j + 3), (j + 3, j + 2, j + 4)]
            if R.random() < .3: j = len(V2); q = w * 2.6; V2 += [(x + ln * .85, y, z + h * .92), (x + ln + q, y, z + h * 1.08), (x + ln * 1.4 + q, y, z + h * 1.22), (x + ln * 1.02 - q, y, z + h * 1.12)]; F2.append((j, j + 1, j + 2, j + 3))
    mesh('reed', vs, fs, mat('reed', (.20, .24, .07) if DAY else (.10, .10, .035), .8)); mesh('plume', V2, F2, mat('plume', (.62, .53, .38) if DAY else (.30, .22, .15), .9))
    wt = mat('egret', (.92, .92, .90) if DAY else (.55, .52, .50), .7)   # 三隻白鷺
    for x, y, s in pick([(1.2, 15, 1), (2.1, 16.5, .9)], [(-3.6, 13, 1), (-2.4, 14.4, .9), (4.2, 18, 1)], [(-10, 14, 1), (-8.6, 15, .9), (9, 16, 1)]): tube([[(x - .34 * s, y, .62 * s), (x - .1 * s, y, .74 * s), (x + .14 * s, y, .72 * s)]], (.05 * s, .13 * s), wt, 8); tube([[(x + .12 * s, y, .74 * s), (x + .26 * s, y, .90 * s), (x + .18 * s, y, 1.06 * s), (x + .27 * s, y, 1.20 * s)]], .032 * s, wt, 7); tube([[(x + .26 * s, y, 1.2 * s), (x + .46 * s, y, 1.17 * s)], [(x, y, .66 * s), (x, y, -.1)], [(x + .06 * s, y, .66 * s), (x + .08 * s, y, -.1)]], .012 * s, solidm('leg', (.10, .09, .05)), 5)
    blocks(*pick((-160, 520), (-240, 900), (-300, 1700)), 330, 50, 1.0, 41, 0, (9, 22)); boats(); [glow(x, 5, 3.4, 320 if NIGHT else 0) for x in pick((-3, 4), (-10, 10), (-22, 22)) if NIGHT]; fog(FOGD * .9); dusklight(); cam3(((0, -5, 2.3), 32, 5.6), ((0, -5, 2.3), 23, 3.4), ((0, -5, 2.2), 21, 1.9))


# ── 泰山：山邊的高架捷運，藍白色的車廂開過去，山坡上是住宅 ──
def sc_taishan():
    gr = grassmat(); land(lambda x, y: .05 + .10 * noise.noise(Vector((x * .13, y * .13, 8))) + max(0, y - 80) * .05, -240, 240, -8, 200, 260, 160, gr); con = solidm('con', (.68, .67, .64), (.29, .275, .26)); A, Z = pick((46, 9.0), (46, 8.2), (44, 7.0)); C_ = [(-220 + i * 5, A + .0030 * (-220 + i * 5) ** 2) for i in range(89)]; viaduct(C_, 9, Z, con, 27, 2.0, 1.6, .35); cv = lambda s: (-60 + s, A - 1.6 + .0030 * (-60 + s) ** 2); train(lambda s: cv(s + pick(28, 14, 6)), Z - .2, (.86, .87, .88), (.33, .12, .50), pick(4, 4, 5)); tube([[(x, y - 4.4, Z + 1.15) for x, y in C_]], .05, steel('hr', (.7, .7, .7)), 5)
    if not DAY or WET: tube([[(x, y - 4.62, Z + .1) for x, y in C_]], .08, led('bled', (.72, .60, 1) if NIGHT else (1, .74, .5), 5 if NIGHT else 2), 5)
    hills(*pick((-560, 460), (-1000, 800), (-1700, 1500)), 340, pick(240, 215, 145), 15.1, (.08, .155, .058) if DAY else (.05, .075, .045), 620, .0026); blocks(*pick((-10, 190), (-20, 330), (0, 640)), 170, pick(7, 10, 22), 1.0, 51, 4, (10, 26)); R = random.Random(14); trees([(R.uniform(-1, 1) * pick(62, 100, 180), A + R.uniform(30, 90), 0, R.uniform(5, 9)) for _ in range(pick(24, 38, 60))], 9)
    # 近處：路口、斑馬線旁的人行道、路樹
    pv = asphalt(); flat(.22, -120, 120, 5.0, 16, pv, 'rd'); w = plain('paint', (.80, .80, .77), (.55, .52, .48), .6); vs, fs = [], []; [box(i * 5, 10.5, 2.6, .12, .22, .235, vs, fs) for i in range(-22, 23)]; box(0, 5.5, 240, .12, .22, .235, vs, fs); box(0, 15.5, 240, .12, .22, .235, vs, fs); mesh('pt', vs, fs, w); vs, fs = [], []; box(0, 17.6, 240, 3.0, 0, .40, vs, fs); box(0, 3.4, 240, 3.0, 0, .40, vs, fs); mesh('sw', vs, fs, wet(solidm('sw', (.40, .385, .355), (.24, .225, .21)), .4))
    trees([(x, 17.6, .3, R.uniform(4.2, 5.2)) for x in pick([-9.5, -3.4, 8.6], [-23, -15, -6.5, 10, 18.5, 27], [-50, -40, -30, -20, -10, 10, 20, 30, 40, 50])], 10); [lamp(x, 16.6, .4, pick(6.2, 6, 5)) for x in pick([3.2], [2.4], [-15, 15])]; fog(FOGD * .8); dusklight(); cam3(((0, -5, 2.4), 32, 6.2), ((0, -5, 2.4), 23, 4.0), ((0, -5, 2.4), 21, 2.4))
