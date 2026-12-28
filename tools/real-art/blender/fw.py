"""
會動的煙火（deal.py 成交、intro.py 跨年和國慶讀進來）：F＝每一朵的（開始秒、左右、高低、大小、顏色）；LIFE 一朵亮幾秒；DIS 離鏡頭多遠；HX 高低的範圍；R0 半徑；WX_ 左右的範圍
"""
# ── 煙火：每一點是一條往外飛、往下掉的細線 ──
COLS = [((1, .50, .10), (1, .24, .05)), ((1, .10, .22), (1, .55, .20)), ((1, .66, .24), (1, .50, .12)), ((.16, .42, 1), (.55, .80, 1)), ((.62, .22, 1), (1, .30, .62)), ((1, .62, .20), (1, .42, .08))]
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
        a = t - t0; R = R0 * s; cx, cz = u * WX_ * .82, HX[1] + (HX[0] - HX[1]) * v; life = LIFE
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
