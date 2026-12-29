"""
成交大場面的白天、黃昏（使用者 2026/12/29「全做」；他說過白天不要看到夜景）：不放煙火，換成一大群氣球升空、金色彩帶飄下來、遊艇從船頭到船尾掛滿彩旗。
deal.py 讀進來：fire(t) 換成氣球與彩帶；白天下雨那一版天邊有一道彩虹。
"""
QD = random.Random(12); TALLK = 1 if TALL else .8
HUE = [(.86, .06, .30), (.98, .33, .05), (.98, .66, .10), (.03, .50, .52), (.92, .88, .82), (.45, .10, .55)]
LX = [mat('dlx%d' % i, c, .16, Subsurface_Weight=.25, Coat_Weight=.6, Coat_Roughness=.08) for i, c in enumerate(HUE)]; CORD = mat('dcord', (.85, .82, .76), .7); FOIL = [mat('dfoil%d' % i, c, .3, Metallic=.45, Emission_Color=(*c, 1), Emission_Strength=.22 if TOD == 'dusk' else .30) for i, c in enumerate(((1, .70, .26), (1, .84, .52), (.95, .42, .40)))]
for n_ in ('ywarm', 'yline'): bpy.data.materials[n_].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value *= 1 if TOD == 'dusk' else .12
bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1); B0 = bpy.context.object; bpy.ops.object.shade_smooth(); me = B0.data
for v in me.vertices:   # 氣球：上圓下尖
    z = v.co.z; k = 1 - .30 * max(0, -z) ** 2.2; v.co.x *= k; v.co.y *= k; v.co.z = z * 1.18
bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.10, radius2=.03, depth=.16, location=(0, 0, -1.24)); kn = bpy.context.object; B0.select_set(True); kn.select_set(True); bpy.context.view_layer.objects.active = B0
vs, fs = [], []
for i in range(14):
    a, b = -1.3 - i * .30, -1.3 - (i + 1) * .30; xa, xb = .14 * math.sin(i * .7), .14 * math.sin((i + 1) * .7); q = len(vs); vs += [(xa - .012, 0, a), (xa + .012, 0, a), (xb + .012, 0, b), (xb - .012, 0, b)]; fs.append((q, q + 1, q + 2, q + 3))
st_ = mesh('string', vs, fs, CORD); me.materials.append(LX[0]); st_.select_set(True); bpy.ops.object.join(); B0.hide_render = True; BL = []; BASE = B0.data; MI = [i for i, m in enumerate(BASE.materials) if m and m.name.startswith('dlx')][0]
for q in range(64 if TALL else 78):   # 從水面、遊艇後面升起來，越後面的越小；開始時間錯開
    d = BASE.copy() if q < len(LX) else BL[q % len(LX)][0].data
    if q < len(LX): d.materials[MI] = LX[q]
    o = bpy.data.objects.new('bln', d); S.collection.objects.link(o); y = QD.uniform(26, 150) if q % (5 if TALL else 9) else QD.uniform(15, 26); half = y * 18 / C.data.lens
    BL.append((o, QD.uniform(-1.05, 1.05) * half, y, QD.uniform(-.4, 3.6), QD.uniform(5.4, 8.6) * (y / 60) ** .55 * (1.25 if TALL else .72), QD.uniform(0, 6.28), QD.uniform(.85, 1.15) * (.75 if y < 26 else 1.25 if y < 70 else 1.6)))
CF = []
for i in range(3):   # 彩帶：一片一片的金屬紙，靠近鏡頭慢慢落下、一直翻
    CF.append([(QD.uniform(-1, 1), QD.uniform(4.5, 16), QD.uniform(0, 1), QD.uniform(0, 6.28), QD.uniform(2, 6), QD.uniform(.7, 1.3), QD.random()) for _ in range(120 if TALL else 130)])
CO = []
bpy.context.view_layer.update()


def dress():   # 掛滿旗：船頭 → 桅杆 → 船尾
    P = [Vector((22.5, 0, 5.2)), Vector((-3.4, 0, 16.2)), Vector((-21.5, 0, 4.2))]; out = [[], [], [], [], []]; k = 0
    for a, b in zip(P, P[1:]):
        n = 17; L_ = [a.lerp(b, i / (n * 2)) - Vector((0, 0, 1.6 * (1 - (i / n - 1) ** 2))) for i in range(n * 2 + 1)]; cu = bpy.data.curves.new('dl', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .03; s = cu.splines.new('POLY'); s.points.add(len(L_) - 1); [setattr(p, 'co', (*q, 1)) for p, q in zip(s.points, L_)]; o = bpy.data.objects.new('dl', cu); S.collection.objects.link(o); cu.materials.append(CORD); o.parent = Y
        for i in range(n): p, q = L_[i * 2], L_[i * 2 + 1].lerp(L_[i * 2 + 2], .7); out[k % 5].append((p, q, (p + q) / 2 - Vector((0, .25 * math.sin(k), 1.35)))); k += 1
    for c, T in enumerate(out):
        vs = [tuple(p) for t in T for p in t]; m = mat('dfl%d' % c, HUE[c], .8, Subsurface_Weight=.2); o = mesh('dfl', vs, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(T))], m); o.parent = Y


dress()
if WET and DAY:   # 雨快停了：天邊一道彩虹（只加光，不擋後面）
    cx, D9, RR = (90, 5200, 1500) if TALL else (900, 5200, 1700); vs, fs = [], []; m = bpy.data.materials.new('bow'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); at_ = t.nodes.new('ShaderNodeVertexColor'); at_.layer_name = 'c'; em = t.nodes.new('ShaderNodeEmission'); em.inputs[1].default_value = .30; ad = t.nodes.new('ShaderNodeAddShader'); t.links.new(at_.outputs[0], em.inputs[0]); t.links.new(em.outputs[0], ad.inputs[0]); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    COL_ = [(0, 0, 0), (.20, .05, .42), (.05, .12, .85), (.03, .55, .35), (.45, .60, .04), (1, .42, .02), (.9, .05, .03), (0, 0, 0)]; NB = 21; NA = 120; cl = []
    for i in range(NA + 1):
        a = math.pi * i / NA
        for j in range(NB + 1): u = j / NB; r = RR + 210 * u; vs.append((cx + r * math.cos(a), D9, r * math.sin(a) - 60)); f_ = u * 7; k = min(6, int(f_)); w = f_ - k; e = math.sin(math.pi * min(1, i / NA * 1.0)) ** .4; cl.append([(COL_[k][q] * (1 - w) + COL_[k + 1][q] * w) * e for q in range(3)])
    fs = [(i * (NB + 1) + j, i * (NB + 1) + j + 1, (i + 1) * (NB + 1) + j + 1, (i + 1) * (NB + 1) + j) for i in range(NA) for j in range(NB)]; o = mesh('bow', vs, fs, m, True); lay = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); [setattr(lay.data[i], 'color', (*c, 1)) for i, c in enumerate(cl)]; o.visible_diffuse = False


def fire(t):
    for o, x, y, t0, sp, ph, r in BL:
        a = t - t0; o.hide_render = a < 0; z = -2.5 + sp * max(0, a) ** 1.06; o.location = (x + 1.1 * math.sin(a * .9 + ph) + a * .7, y, z); o.rotation_euler = (.10 * math.sin(a * 1.3 + ph), .13 * math.cos(a * 1.1 + ph), ph); o.scale = (r, r, r)
    for o in CO: d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    CO.clear(); cz = 5.2; p0 = math.tan(C.rotation_euler.x - math.pi / 2)
    for i, L_ in enumerate(CF):
        vs, fs = [], []
        for u, y, w, ph, sp, s, st in L_:
            a = t - 1.1 - st * 2.2
            if a < 0: continue
            half = y * 18 / C.data.lens; hh = half * H / W; top = cz + y * p0 + hh + .4; z = top - a * (.9 + .5 * s) * (y / 8) ** .5 * 1.25; x = u * half * 1.05 + .25 * math.sin(a * 2.1 + ph); q = .055 * s * (y / 8) ** .35; e1 = Vector((math.cos(a * sp + ph), math.sin(a * sp + ph) * .8, .3 * math.sin(a * sp * .7))).normalized() * q; e2 = Vector((.2 * math.sin(ph), math.sin(a * sp * .6 + ph), math.cos(a * sp * .6 + ph))).normalized() * q * 1.9; c_ = Vector((x, C.location.y + y, z)); k = len(vs); vs += [tuple(c_ - e1 - e2), tuple(c_ + e1 - e2), tuple(c_ + e1 + e2), tuple(c_ - e1 + e2)]; fs.append((k, k + 1, k + 2, k + 3))
        if vs: CO.append(mesh('cf', vs, fs, FOIL[i]))
