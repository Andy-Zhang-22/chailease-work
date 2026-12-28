"""
成交大場面（使用者 2026/12/28 對「成交大場面」等四項回「都做」）：夜晚的海灣，遊艇慢慢靠過來停下，煙火一朵一朵照亮海面。字（公司名、金額）網頁上另外放。
  FMT=m|d SIZE=640x1388 FRAMES=156 FROM=0 TO=156 STEP=1 SPP=24 OUT=資料夾 python deal.py → 0000.png…；python deal.py post <算圖資料夾> <輸出資料夾> 調色
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) > 1 and sys.argv[1] == 'post':
    import glob; from PIL import Image; from post import tone; os.makedirs(sys.argv[3], exist_ok=True)
    for p in sorted(glob.glob(sys.argv[2] + '/*.png')): tone(Image.open(p).convert('RGB'), lift=1.22).save(os.path.join(sys.argv[3], os.path.basename(p)), compress_level=1)
    sys.exit()
os.environ.update(SC='city', TOD='night', NOPH='1')
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0]); exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read())
N = int(E('FRAMES', '156')); W, H = [int(v) for v in E('SIZE', '640x1388').split('x')]; TALL = H > W; FPS = 24
world(); sea(-6, scale=.42, wind=6); city(*((-60, 1500, 1500, 96, 1.05) if TALL else (0, 2600, 1700, 130, 1.1))); fog(FOGD * .4, 60); citystage(3)
camera((0, -4.2, 5.2), 40 if TALL else 34, 4.5 if TALL else .6); C = S.camera; C.data.clip_end = 200000; P0 = C.location.copy()
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100
OC = [o.modifiers['o'] for o in bpy.data.objects if o.type == 'MESH' and o.modifiers.get('o') and o.modifiers['o'].type == 'OCEAN']


# ── 遊艇：船身用一片一片的剖面連起來，上面三層甲板，窗一整條暖光 ──
def loft(name, secs, m, smooth=True):   # secs：每一片剖面的點（同樣多點），頭尾封起來
    n = len(secs[0]); vs = [p for s in secs for p in s]; fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(secs) - 1) for j in range(n)] + [tuple(range(n))[::-1], tuple((len(secs) - 1) * n + j for j in range(n))]; return mesh(name, vs, fs, m, smooth)


def slab(x0, x1, w, z0, z1, rake0, rake1, m, name, taper=.55, n=20):   # 甲板室：從上面看前面尖後面方，前後都往後斜
    P = []
    for k in range(n + 1): u = k / n; x = x0 + (x1 - x0) * u; P.append((x, w * (1 if u < .55 else 1 - taper * ((u - .55) / .45) ** 2.2)))
    ring = [(x, y) for x, y in P] + [(x, -y) for x, y in P[::-1]]; f = lambda x, z: x + (rake0 * (1 - (x - x0) / (x1 - x0)) - rake1 * (x - x0) / (x1 - x0)) * (z - z0)
    a = [(f(x, z0), y, z0) for x, y in ring]; b = [(f(x, z1), y * .965, z1) for x, y in ring]; k = len(ring)
    return mesh(name, a + b, [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [tuple(range(k, 2 * k)), tuple(range(k))[::-1]], m)


def yacht():
    white = mat('yhull', (.80, .80, .82), .16, (0, 0, 0), Coat_Weight=.6); dark = mat('yglass', (.012, .014, .02), .06); teak = mat('yteak', (.34, .20, .11), .55); nav = mat('ynavy', (.02, .035, .09), .12, (0, 0, 0), Coat_Weight=.8)
    warm = mat('ywarm', (0, 0, 0)); b = warm.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .60, .26, 1); b.inputs['Emission Strength'].default_value = 1.25; t = NT(warm.node_tree); px, _, pz = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object']); q = t.nd('ShaderNodeTexWhiteNoise', noise_dimensions='2D'); cb = t.nd('ShaderNodeCombineXYZ'); t.put(t.M('FLOOR', t.M('DIVIDE', px, 1.55)), cb.inputs[0]); t.put(t.M('FLOOR', t.M('DIVIDE', pz, 2.4)), cb.inputs[1]); warm.node_tree.links.new(cb.outputs[0], q.inputs['Vector']); warm.node_tree.links.new(t.M('MULTIPLY', t.M('GREATER_THAN', t.M('FRACT', t.M('DIVIDE', px, 1.55)), .07), t.M('ADD', .25, t.M('MULTIPLY', q.outputs[0], 1.5))), b.inputs['Emission Strength'])
    line = mat('yline', (0, 0, 0)); b = line.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .74, .44, 1); b.inputs['Emission Strength'].default_value = 4
    L = 44; o = []
    def sec(u, z0, z1, grow=1):   # u 0 船尾～1 船頭
        x = -L / 2 + L * u; w = 4.3 * (1 - max(0, (u - .42) / .58) ** 2.3) * (.90 + .10 * min(1, u * 5)) * grow; R = []
        for k in range(9): v = k / 8; z = z0 + (z1 - z0) * v; R.append((x + (z - 1) * 1.05 * max(0, u - .7) / .3, w * (.62 + .38 * v ** .55) if w > .02 else 0, z))
        return R + [(x_, -y_, z_) for x_, y_, z_ in R[::-1]]
    sheer = lambda u: 3.0 + 1.5 * max(0, u - .35) ** 1.5
    us = [i / 40 * .998 for i in range(41)]; o.append(loft('hull', [sec(u, -1.2, sheer(u) - .75) for u in us], nav)); o.append(loft('hull2', [sec(u, sheer(u) - .75, sheer(u), 1.012) for u in us], white))
    o.append(loft('gold', [sec(u, sheer(u) - .86, sheer(u) - .74, 1.02) for u in us], line))
    z = 3.05
    for i, (a, c, w, h_, r0, r1) in enumerate(((-15, 12.5, 3.7, 2.35, .1, 1.5), (-11.5, 7.5, 3.3, 2.2, .2, 1.7), (-7.5, 2.5, 2.5, 1.7, .3, 1.8))):   # 三層：玻璃裡面透出暖光，上面一片比較大的白色頂
        z += (.55 if i == 0 else 0); o.append(slab(a, c, w, z, z + h_, r0, r1, dark, 'cab%d' % i)); o.append(slab(a + .5, c - 1.2, w * 1.006, z + .75, z + h_ - .62, r0, r1, warm, 'win%d' % i))
        for k in range(int((c - a) / 2.1)):   # 窗柱
            x = a + 1 + k * 2.1; vs, fs = [], []; box(x, 0, .16, w * 2 * 1.03 if x < a + (c - a) * .55 else .01, z, z + h_, vs, fs); o.append(mesh('post', vs, fs, white))
        z += h_; o.append(slab(a - 3.6 + i, c + .2 - i * .3, w * 1.13, z, z + .24, 0, .8, white, 'roof%d' % i)); o.append(slab(a - 3.5 + i, c - .1 - i * .3, w * 1.10, z - .06, z - .01, 0, .8, line if i < 2 else white, 'glow%d' % i)); z += .24
    vs, fs = [], []; box(-3.5, 0, .5, 3.4, z, z + 1.9, vs, fs); box(-3.5, 0, 1.6, 4.2, z + 1.7, z + 1.95, vs, fs); box(-3.4, 0, .12, .12, z + 1.9, z + 4.2, vs, fs); o.append(mesh('mast', vs, fs, white))
    for y in (-1.3, 1.3): bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=.62, location=(-4.6, y, z + 2.3)); q = bpy.context.object; q.data.materials.append(white); o.append(q)
    vs, fs = [], []; box(-18.4, 0, 6, 7.4, 3.0, 3.08, vs, fs); box(14.5, 0, 9, 3, 3.6, 3.66, vs, fs); o.append(mesh('deck', vs, fs, teak))
    vs, fs = [], []
    for s in (-1, 1):   # 欄杆
        for k in range(30): u = .06 + k / 30 * .9; x, y, _ = sec(u, 0, sheer(u))[8]; box(x, s * y * .97, .05, .05, sheer(u), sheer(u) + .85, vs, fs)
        for k in range(60): u = .06 + k / 60 * .9; x, y, _ = sec(u, 0, sheer(u))[8]; box(x + .33, s * y * .97, .72, .05, sheer(u) + .82, sheer(u) + .88, vs, fs)
    o.append(mesh('rail', vs, fs, mat('ychrome', (.8, .8, .82), .15, Metallic=1.0)))
    e = bpy.data.objects.new('yacht', None); S.collection.objects.link(e); bpy.context.view_layer.update()
    for q in o: q.parent = e
    for x, zz, en in ((-17, 4.6, 45), (-13, 7.2, 30), (13, 6.0, 20)):   # 甲板燈照到木頭與水面
        l = bpy.data.lights.new('dl', 'POINT'); l.energy = en * 6; l.color = (1, .66, .34); l.shadow_soft_size = .5; q = bpy.data.objects.new('dl', l); S.collection.objects.link(q); q.location = (x, 0, zz); q.parent = e
    for y in (-3.4, 3.4): l = bpy.data.lights.new('ul', 'POINT'); l.energy = 2600; l.color = (.10, .55, 1); l.shadow_soft_size = 1.2; q = bpy.data.objects.new('ul', l); S.collection.objects.link(q); q.location = (-19.5, y * .6, .55); q.parent = e
    return e


Y = yacht(); A = (40, 104, 88, 0) if TALL else (52, 66, 62, 9)   # 起點 x、y；停的 y、x


def sail(t):   # 從右邊慢慢滑進來、轉一點側面、停下
    k = min(1, t / 3.9); e = 1 - (1 - k) ** 2.4; x = A[0] + (A[3] - A[0]) * e; y = A[1] + (A[2] - A[1]) * e; Y.location = (x, y, .12 * math.sin(t * 1.5)); Y.rotation_euler = (math.radians(.6 * math.sin(t * 1.2)), math.radians(-.5 * math.sin(t * 1.1 + 1)), math.radians(180 + 20 - 6 * e)); Y.scale = (1, 1, 1)


# ── 煙火：每一點是一條往外飛、往下掉的細線 ──
F = [(0.3, -.30, .55, 1.0, 0), (0.8, .34, .78, 1.15, 1), (1.3, -.12, .92, 1.35, 2), (1.8, .42, .45, .9, 3), (2.3, -.44, .80, 1.1, 4), (2.7, .08, .62, 1.6, 5), (3.1, .36, .88, 1.2, 0), (3.5, -.30, .62, 1.25, 1), (3.9, .10, .90, 1.3, 2)]   # 開始秒、左右、高低、大小、顏色
COLS = [((1, .50, .10), (1, .24, .05)), ((1, .10, .22), (1, .55, .20)), ((1, .66, .24), (1, .50, .12)), ((.16, .42, 1), (.55, .80, 1)), ((.62, .22, 1), (1, .30, .62)), ((1, .62, .20), (1, .42, .08))]
DIS = 620; WX_ = DIS * math.tan(math.atan(18 / C.data.lens)); HX = (450, 170) if TALL else (128, 62); R0 = 128 if TALL else 88
FW = []
for i, c in enumerate(COLS):
    for j in (0, 1): m = mat('fw%d%d' % (i, j), (0, 0, 0)); m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*c[j], 1); FW.append(m)
LI = []
for i in range(3): l = bpy.data.lights.new('fl%d' % i, 'POINT'); l.shadow_soft_size = 60; l.volume_factor = 0; q = bpy.data.objects.new('fl%d' % i, l); S.collection.objects.link(q); q.visible_glossy = False; q.visible_camera = False; LI.append(q)
LIVE = []


def fire(t):
    for o in LIVE: d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    LIVE.clear(); lit = []
    for n, (t0, u, v, s, ci) in enumerate(F):
        a = t - t0; R = R0 * s; cx, cz = u * WX_ * .82, HX[1] + (HX[0] - HX[1]) * v; life = 2.6
        if -.75 < a < 0:   # 往上竄的那一點
            k = (a + .75) / .75; z = cz * (1 - (1 - k) ** 2); p = Vector((cx + 5 * math.sin(k * 9 + n), DIS, z)); vs = [tuple(p + Vector(q)) for q in ((.9, 0, 0), (-.9, 0, 0), (0, 0, 2.5), (0, 0, -16))]; m = FW[4]; LIVE.append(mesh('up', vs, [(0, 2, 1), (0, 1, 3)], m)); continue
        if a < 0 or a > life: continue
        st = 7.5 * (math.exp(-a * 1.3) * .8 + .2) * (1 if a < life * .6 else max(0, 1 - (a - life * .6) / (life * .4)))
        if st < .35: continue   # 快熄的那幾格：再暗就變成黑線，直接收掉
        g = random.Random(40 + n); V = ([], []); G = ([], []); will = ci in (2, 5); pos = lambda d, q, tt: Vector((cx, DIS, cz)) + d * (R * (1.12 if will else 1) * q * (1 - math.exp(-(1.5 if will else 2.3) * max(0, tt)))) - Vector((0, 0, R * (.20 if will else .085) * max(0, tt) ** 2))
        for k in range(230 if not will else 170):
            d = Vector((g.gauss(0, 1), g.gauss(0, 1), g.gauss(0, 1))).normalized(); q = g.uniform(.80, 1.05); j = 1 if g.random() < .3 else 0; die = life * g.uniform(.55, 1); f = 1 - a / die
            if f <= 0 or (a > .9 and not will and g.random() < .25 + .3 * math.sin(a * 31 + k)): continue   # 尾段一閃一閃
            tl = (.62 if will else .26); wd = R * .0088 * min(1, st / 1.6) * (.35 + .65 * f); i0 = len(V[j]); M = 5
            for e in range(M + 1):
                tt = a - tl * e / M; p = pos(d, q, tt); w = wd * (1 - e / M * .88)
                for h_ in range(3): V[j].append(tuple(p + Vector((math.cos(h_ * 2.094), 0, math.sin(h_ * 2.094))) * w))
            for e in range(M):
                for h_ in range(3): G[j].append((i0 + e * 3 + h_, i0 + e * 3 + (h_ + 1) % 3, i0 + e * 3 + 3 + (h_ + 1) % 3, i0 + e * 3 + 3 + h_))
        for j in (0, 1):
            m = FW[ci * 2 + j]; m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = st
            if V[j]: LIVE.append(mesh('fw', V[j], G[j], m))
        lit.append((1.1e7 * s * s * math.exp(-a * 1.7), (cx, DIS, cz), COLS[ci][0]))
    lit.sort(reverse=True)
    for i, q in enumerate(LI):
        if i < len(lit): q.data.energy = lit[i][0]; q.location = lit[i][1]; q.data.color = [.35 + .65 * v for v in lit[i][2]]
        else: q.data.energy = 0


for f in range(int(E('FROM', '0')), min(N, int(E('TO', str(N)))), int(E('STEP', '1'))):
    p = os.path.join(OUT, '%04d.png' % f)
    if os.path.exists(p): continue
    t = f / FPS; sail(t); fire(t); C.location = P0 + Vector((0, 3.2 * (t / 6.5), .5 * (t / 6.5)))
    for d in OC: d.time = 4 + t * .8
    S.cycles.seed = f; S.render.filepath = p; w = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', f, round(time.time() - w, 1), flush=True)
