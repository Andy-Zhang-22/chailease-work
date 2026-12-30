"""各區首頁的會動影片用的場景（live.py 讀進來）。做法跟 areas.py 一樣，近景換成 nature.py 那一套。"""



def tubev(P, r, m, n=28, ref=(1, 0, -.3)):   # 粗的彎管：斷面方向固定，彎過去不會扭出一個疙瘩
    vs, fs = [], []; ref = Vector(ref)
    for i, p in enumerate(P):
        p = Vector(p); d = (Vector(P[min(len(P) - 1, i + 1)]) - Vector(P[max(0, i - 1)])).normalized(); u = (ref - d * ref.dot(d)).normalized(); w = d.cross(u)
        for q in range(n): a = 2 * math.pi * q / n; vs.append(tuple(p + (u * math.cos(a) + w * math.sin(a)) * r))
    for i in range(len(P) - 1): fs += [(i * n + q, i * n + (q + 1) % n, (i + 1) * n + (q + 1) % n, (i + 1) * n + q) for q in range(n)]
    return mesh('tubev', vs, fs, m, True)


def near_real(H_):   # 三重近景：掃描的草、雜草、藍花楹、榕樹樣子的老樹、石頭（素材 Poly Haven，CC0）
    R = random.Random(8); sturf(H_, -17, 17, -3.2, 11.6, lambda x, y: not 3.52 + .16 * noise.noise(Vector((x * 2, 1, 0))) < y < 5.72 + .16 * noise.noise(Vector((x * 2, 5, 0))), 170, 2)
    K = scan('namaqualand_boulders_01', 'namaqualand_boulders_01_a_LOD1', 'namaqualand_boulders_01_b_LOD1') + scan('rock_moss_set_01', *['rock_moss_set_01_rock0%d' % i for i in range(1, 7)])
    for _ in range(420):
        me = R.choice(K); r = max((Vector(v.co)).length for v in me.vertices) if me.name not in _nat else _nat[me.name]; _nat[me.name] = r; q = R.uniform(.16, .5)
        inst(me, Matrix.Translation((R.uniform(-19, 19), R.uniform(11.8, 13.6), -.55 - R.uniform(0, .6))) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Scale(q / r, 4))
    for t in pick([('jacaranda_tree', -6.2, 11, 7.6, 1.0), ('island_tree_01', 5.6, 10, 3.2, 2)], [('jacaranda_tree', -12.4, 9.4, 9.6, .6), ('island_tree_01', 10.8, 10.4, 3.6, 2.2), ('tree_small_02', -7.2, 10.6, 3.4, 1)], [('jacaranda_tree', -25, 10, 6.6, .6), ('jacaranda_tree', 29, 11, 6.2, 2)]):
        a, x, y, h, rot = t; stree(a, x, y, -.05 - max(0, y - 9.6) ** 1.25 * .34, h, {'jacaranda_tree': 19.47, 'island_tree_01': 5.03, 'tree_small_02': 4.56}[a], rot)


def sc_sanchong():   # 三重：河濱公園，對岸是臺北，右邊那座黃纜索的斜張大橋
    sea(13.2, scale=.13, wind=3.6, z=-1.25); con = concrete('con', (.74, .73, .70), .70, .02); wht = concrete('towr', (.80, .80, .78), .80, .015); cab = steel('cab', (.80, .56, .10), .45); dk_ = concrete('under', (.42, .42, .41), .6, .03)
    n0 = set(bpy.data.objects); X, D, k = pick((20, 250, .82), (74, 270, .86), (150, 300, .66)); zd = 17 * k; vs, fs = [], []; V2, F2 = [], []
    box(X - 40 * k, D, 1500, 23 * k, zd - .9 * k, zd, vs, fs); [box(X - 40 * k, D + s * 11.3 * k, 1500, .45 * k, zd, zd + .75 * k, vs, fs) for s in (-1, 1)]; [box(X - 40 * k, D + q * k, 1500, 3.2 * k, zd - 3.1 * k, zd - .9 * k, V2, F2) for q in (-7.5, 0, 7.5)]
    for x in [X + i * 62 * k for i in range(1, 9)] + [X - (150 + i * 62) * k for i in range(6)]:
        for s in (-1, 1): prism(x, D + s * 5.4 * k, 1.9 * k, 1.9 * k, -5, zd - 4.6 * k, vs, fs, 18)
        box(x, D, 4.4 * k, 20 * k, zd - 5.4 * k, zd - 3.1 * k, vs, fs); box(x, D, 7 * k, 19 * k, -5, .3, V2, F2)
    mesh('dk', vs, fs, con); mesh('dk2', V2, F2, dk_); P = []   # 橋面、護欄、下面的梁、橋墩
    for i in range(-24, 24):
        x = X + i * 27 * k; P += [[(x, D - 11.2 * k, zd), (x, D - 11.2 * k, zd + 9 * k), (x + .2 * k, D - 9.4 * k, zd + 9.8 * k)]]
    tube(P, .13 * k, steel('pole2', (.42, .43, .44), .5), 5); arch = []
    for i in range(61): a = math.pi * i / 60; h = math.sin(a); arch.append((X + 26 * k * h, D - 19 * k * math.cos(a) * (1 - .10 * h), -3 + 94 * k * h ** .8))
    C = []
    if E('REAL'):   # 新北大橋真正的樣子：一根下寬上窄的水泥塔，白色的鋼索往兩邊扇形拉開
        vs, fs = [], []; HT = 104 * k
        for s in (-1, 1):
            n_ = len(vs); r_ = [(0, 7.4, 4.6), (zd, 6.4, 4.2), (HT * .55, 4.9, 3.0), (HT, 3.6, 1.9)]
            for z, w_, off in r_: y_ = D + s * off * k * (1.5 if z < HT else 1.0); [vs.append((X + a * w_ * .5 * k, y_ + b * 1.9 * k, z)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for j in range(3): fs += [tuple(n_ + v for v in (4 * j + q, 4 * j + (q + 1) % 4, 4 * j + 4 + (q + 1) % 4, 4 * j + 4 + q)) for q in range(4)]
            fs.append((n_ + 12, n_ + 13, n_ + 14, n_ + 15))
        mesh('pylon', vs, fs, pbr('pylon', 'concrete_wall_008', 9 * k, (1.25, 1.22, 1.15)))
        for i in range(17):
            z = HT * (.93 - .021 * i)
            for s in (-1, 1): C += [[(X - 1.5 * k, D + s * 3 * k, z), (X - (152 - i * 7.6) * k, D + s * 10 * k, zd)], [(X + 1.5 * k, D + s * 3 * k, z), (X + (152 - i * 7.6) * k, D + s * 10 * k, zd)]]
        cab = steel('cabw', (.78, .79, .78), .5)
    else:
        tubev(arch, 2.4 * k, wht); 
        for i in range(15):
            a = math.pi * (.5 - .022 * i); h = math.sin(a); top = (X + 26 * k * h, D - 19 * k * math.cos(a) * (1 - .10 * h), -3 + 94 * k * h ** .8)
            for s in (-1, 1): t_ = top if s < 0 else (top[0], 2 * D - top[1], top[2]); C += [[t_, (X - (26 + i * 8.6) * k, D + s * 10 * k, zd)], [t_, (X + (36 + i * 4.4) * k, D + s * 10 * k, zd)]]
    tube(C, .17 * k, cab, 5); L = 118; traffic(X - 420, X + 640, D - 7.6 * k, zd, L, 4, 1, 5, 1.15); traffic(X - 420, X + 640, D - 3.4 * k, zd, L * 1.12, 3, 1, 6, 1.15); traffic(X - 420, X + 640, D + 5 * k, zd, L, 4, -1, 7, 1.15)
    if not DAY or WET:
        e = 6 if NIGHT else 2.6; tube([[(X - 700, D - 11.6 * k, zd + .6), (X + 700, D - 11.6 * k, zd + .6)]], .5 * k, led('bled', (1, .68, .36), e), 5); tube([[(x, y - 2.8 * k, z) for x, y, z in arch[2:30]]], .4 * k, led('bled2', (.45, .62, 1) if NIGHT else (1, .75, .5), e * .8), 5)
    piv = bpy.data.objects.new('piv', None); S.collection.objects.link(piv); piv.location = (X, D, 0); bpy.context.view_layer.update()   # 整座橋轉一個角度：左邊從三重上橋、右邊往臺北去，看得出遠近，塔也看得到是拱形
    for o in set(bpy.data.objects) - n0 - {piv}: o.parent = piv; o.matrix_parent_inverse = Matrix.Translation((-X, -D, 0))
    piv.rotation_euler.z = math.radians(pick(26, 24, 16))
    # 對岸：堤防、樹帶、街市、後面的山
    vs, fs = [], []; box(0, 700, 2400, 12, -4, 5.2, vs, fs); mesh('dike', vs, fs, concrete('dike', (.50, .50, .47), .6, .04)); farwood(-760, 760, 684, -1.5, 420, 5.2, 3); skyline(-800, 800, 735, 12, .92, 0, .11); hills(-2600, 2600, 2700, 250, 6.4, (.12, .19, .12) if DAY else (.075, .095, .085), 900, .002)
    # 近處：草坡、柏油自行車道、護岸石頭、芒草、樹
    H_ = lambda x, y: .10 + .16 * noise.noise(Vector((x * .11, y * .16, 2))) * min(1, max(0, abs(y - 4.62) - 1.3) / 1.6) - max(0, y - 9.6) ** 1.25 * .34; gr = pbr('soil', 'leafy_grass', 2.0, (.42, .60, .26)) if E('REAL') else mat('soil', (.040, .062, .014), .95, (0, 0, 0)); land(H_, -70, 70, -8, 15, 220, 90, gr)
    e_ = lambda x, s: 3.45 + s * 2.35 + .09 * noise.noise(Vector((x * .9, s, 0))) + .04 * noise.noise(Vector((x * 4, s, 0))); n = 400; vs = [(-40 + 80 * i / n, e_(-40 + 80 * i / n, s), .104) for i in range(n + 1) for s in (0, 1)]; mesh('path', vs, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], pbr('path', 'asphalt_02', 2.2, (1.15, 1.13, 1.08)) if E('REAL') else asphalt()); pw = concrete('pline', (.62, .62, .58), .45, 2.0); vs, fs = [], []
    [box(x, 4.62, 1.5, .09, .1, .110, vs, fs) for x in range(-38, 40, 4)]; mesh('pline', vs, fs, pw)
    if E('REAL'): near_real(H_)
    else:
        R = random.Random(8); turf(H_, -17, 17, -3.4, 11.6, lambda x, y: not 3.60 < y < 5.66, .085, 2, .62, 1.0)
        stones([(R.uniform(-19, 19), R.uniform(11.9, 13.4), -.55 - R.uniform(.0, .6), R.uniform(.16, .5)) for _ in range(330)]); G = pick([(-3.4, 9), (4.3, 6)], [(-8.6, 16), (-1.2, 5), (9.6, 15), (13.8, 8)], [(-20, 10), (15, 10)])
        reeds([(gx + R.gauss(0, 1.15), R.uniform(10.2, 11.8), -.25 - R.uniform(0, .4), R.uniform(1.05, 1.75)) for gx, m in G for _ in range(m)])
        [tree2(*t) for t in pick([(-3.9, 8.6, 0, 5.6, 3), (4.9, 9.2, 0, 4.2, 5)], [(-10.4, 8.0, 0, 6.8, 3), (-6.9, 9.3, 0, 4.3, 5), (14.2, 8.4, 0, 5.8, 8)], [(-24, 8, 0, 4.4, 3), (30, 8, 0, 4.4, 5)])]
    fog(FOGD * 1.0); dusklight(); cam3(((0, -5, 2.0), 32, 5.7), ((0, -5, 1.95), 23, 3.6), ((0, -5, 2.0), 21, 1.7))
