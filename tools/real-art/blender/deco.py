"""
白天、黃昏的跨年裝飾（使用者 2026/12/29「還是白天也有跨年版的?」→「好」）：金色鋁箔氣球排的年份、一束一束的氣球、彩旗。
scene.py ONLY=deco FEST=newyear 在場景擺好之後讀進來：只算裝飾，場景裡近的東西（椰子樹、路燈、欄杆）挖空，去背的圖疊在一般風景上就不用重算底圖。
  YEAR=年份（預設 2027）。輸出 deco.png。
"""
D_ = random.Random(27); YEAR = E('YEAR', '2027')
CAM = S.camera; bpy.context.view_layer.update(); FLYING = 'FLY' in globals() and FLY; ASP = SIZE[1] / SIZE[0]   # FLYING：intro.py 空拍讀進來，不挖空、不算圖


def at(u, v, d):   # 畫面上的位置（左右、上下 0～1）＋離鏡頭多遠 → 世界座標
    w = d * 36 / CAM.data.lens; return CAM.matrix_world @ Vector(((u - .5) * w, (.5 - v) * w * ASP, -d))


def unit(d): return d * 36 / CAM.data.lens   # 這個距離上，整張圖有幾公尺寬


R3 = CAM.matrix_world.to_3x3(); RIGHT, UP, BACK = R3 @ Vector((1, 0, 0)), R3 @ Vector((0, 1, 0)), R3 @ Vector((0, 0, 1))
GOLD = mat('foil', (.98, .66, .24), .20, Metallic=1.0); t_ = NT(GOLD.node_tree); GOLD.node_tree.links.new(t_.bump(t_.noise(t_.nd('ShaderNodeTexCoord').outputs['Object'], 5.5, 3, .5), .22, .05), GOLD.node_tree.nodes['Principled BSDF'].inputs['Normal'])
HUES = [(.86, .06, .30), (.98, .33, .05), (.98, .66, .10), (.03, .50, .52), (.92, .88, .82), (.45, .10, .55)]
LATEX = [mat('latex%d' % i, c, .16, Subsurface_Weight=.25, Coat_Weight=.6, Coat_Roughness=.08) for i, c in enumerate(HUES)]
CLOTH = [mat('cloth%d' % i, c, .8, Subsurface_Weight=.3) for i, c in enumerate(HUES[:5])]
CORD = mat('cord', (.85, .82, .76), .7)


def tube(name, P, r, m, res=10, caps=True):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True; c.resolution_u = 16; s = c.splines.new('POLY'); s.points.add(len(P) - 1)
    for q, p in zip(s.points, P): q.co = (*p, 1)
    s.use_smooth = True; o = bpy.data.objects.new(name, c); S.collection.objects.link(o); c.materials.append(m)
    if caps:
        for p in (P[0], P[-1]): ball_(p, r, m)
    return o


def ball_(p, r, m, sx=1, sz=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1, location=p); o = bpy.context.object; o.scale = (r * sx, r * sx, r * sz); o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o


def smooth(P, n=10):   # 折線變圓
    out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(n): t = k / n; out.append(tuple(.5 * ((2 * b[j]) + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(2)))
    return out + [tuple(P[-1])]


arc = lambda cx, cy, rx, ry, a, b, n=16: [(cx + rx * math.cos(math.radians(a + (b - a) * i / n)), cy + ry * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
GLYPH = {   # 每個字高 1、寬約 .6 的中心線
    '0': [arc(.3, .5, .27, .47, 90, 450, 40)], '1': [[(.10, .74), (.32, .97), (.32, .03)]], '2': [arc(.30, .70, .26, .27, 165, -35, 22) + [(.05, .04)] + [(.05 + .52 * i / 6, .04) for i in range(1, 7)]],
    '3': [arc(.28, .73, .25, .24, 150, -80, 20) + arc(.28, .26, .28, .24, 80, -150, 22)], '4': [[(.44, .02), (.44, .97), (.03, .30), (.60, .30)]], '5': [[(.52, .96), (.12, .96), (.09, .56)] + arc(.28, .32, .27, .29, 115, -145, 22)],
    '6': [arc(.55, .52, .50, .46, 100, 180, 12) + arc(.31, .28, .26, .26, 180, 540, 30)], '7': [[(.03, .96), (.57, .96), (.42, .62), (.24, .03)]], '8': [arc(.3, .74, .22, .22, -90, 270, 28), arc(.3, .27, .27, .25, 90, 450, 32)], '9': [arc(.30, .70, .26, .26, 0, 360, 30) + arc(.05, .50, .51, .47, 25, -75, 14)],
}


def year(u, v, wid, d):   # 金色鋁箔氣球：一個字一個，高低、歪斜都不太一樣，底下垂一條線
    s = unit(d) * wid / (len(YEAR) * .80); tips = []
    for i, ch in enumerate(YEAR):
        o0 = at(u, v, d) + RIGHT * ((i - (len(YEAR) - 1) / 2) * .80 * s) + UP * (math.sin(i * 2.3 + .6) * .07 * s) + BACK * (.12 * s * (i % 2)); an = (-.10, .06, -.05, .11)[i % 4]; ca, sa = math.cos(an), math.sin(an)
        for G in GLYPH[ch]:
            P = [o0 + RIGHT * (((x - .3) * ca - (y - .5) * sa) * s) + UP * (((x - .3) * sa + (y - .5) * ca) * s) + BACK * (.05 * s * math.sin(y * 3)) for x, y in G]; tube('yr', P, .125 * s, GOLD, 12)
        lo = o0 - UP * (.60 * s); tube('ys', [lo - UP * (.045 * s * k) + RIGHT * (.035 * s * math.sin(k * .8 + i)) for k in range(16)], .006 * s, CORD, 2, False)


def balloon_(p, r, m, tail=3.0, seed=0):
    o = ball_(p, r, m, 1, 1.20); o.rotation_euler = (.12 * math.sin(seed), .14 * math.cos(seed * 1.7), 0)
    lo = p - Vector((0, 0, r * 1.22)); bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=r * .11, radius2=r * .03, depth=r * .16, location=lo); bpy.context.object.data.materials.append(m)
    if tail: tube('bs', [lo - Vector((r * .10 * math.sin(k * .55 + seed), 0, r * tail * k / 14)) for k in range(15)], r * .012, CORD, 1, False)


def bunch(u, v, d, r, n, seed):   # 一束：繩子收在一點
    R = random.Random(seed); c = at(u, v, d); r *= unit(d); knot = c - Vector((0, 0, r * 6.2)) + RIGHT * r * .5; pts = []
    for k in range(400):
        a, b, z = R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1); p = c + RIGHT * (a * r * 2.1) + BACK * (b * r * 1.4) + Vector((0, 0, z * r * 1.9))
        if a * a + b * b + z * z < 1 and all((p - q).length > r * 1.65 for q in pts): pts.append(p)
        if len(pts) >= n: break
    for k, p in enumerate(pts):
        balloon_(p, r * R.uniform(.88, 1.06), LATEX[(k + seed) % len(LATEX)], 0, k + seed); lo = p - Vector((0, 0, r * 1.25)); tube('bs', [lo.lerp(knot, i / 10) + RIGHT * (r * .10 * math.sin(i * .6 + k) * (1 - i / 10)) for i in range(11)], r * .014, CORD, 1, False)
    tube('bs', [knot - Vector((-r * .12 * math.sin(k * .5), 0, r * 2.2 * k / 10)) for k in range(11)], r * .02, CORD, 1, False)


def flags(a, b, sag, n, h, d, seed=0):   # 一條彩旗：兩頭在畫面上的位置、垂多少、幾面、旗多高（都佔圖寬）
    if FLYING: return
    w = unit(d); A, B = at(*a, d), at(*b, d); k = n * 6; P = [A.lerp(B, i / k) - UP * (sag * w * (1 - (2 * i / k - 1) ** 2)) for i in range(k + 1)]; tube('fl', P, w * (.0009 if FMT == 'm' else .0005), CORD, 3, False)
    for c in range(len(CLOTH)):
        vs, fs = [], []
        for i in range(n):
            if (i + seed) % len(CLOTH) != c: continue
            p, q = P[i * 6 + 0], P[i * 6 + 5]; b0 = len(vs); N_ = 6; ph = i * 1.7 + seed
            for y in range(N_ + 1):
                f = y / N_
                for x in range(N_ + 1): g = x / N_; e = p.lerp(q, .5 + (g - .5) * (1 - f * .97)); vs.append(tuple(e - UP * (h * w * f) + BACK * (h * w * .16 * f * math.sin(ph + g * 3.2 + f * 2)) + RIGHT * (h * w * .10 * f * f * math.sin(ph * .7))))
            fs += [(b0 + y * (N_ + 1) + x, b0 + y * (N_ + 1) + x + 1, b0 + (y + 1) * (N_ + 1) + x + 1, b0 + (y + 1) * (N_ + 1) + x) for y in range(N_) for x in range(N_)]
        if vs: mesh('flag', vs, fs, CLOTH[c], True)


# 場景：遠的拿掉，近的挖空
for o in [] if FLYING else list(bpy.data.objects):
    if o.type in ('LIGHT', 'CAMERA'): continue
    n = o.data.materials[0].name if o.data and getattr(o.data, 'materials', None) and o.data.materials and o.data.materials[0] else ''
    if o.name.startswith(('fog', 'hill', 'city')) or n.startswith(('water', 'foam', 'city', 'hill', 'moon', 'hull', 'sail')) or any(q.type == 'OCEAN' for q in o.modifiers): o.hide_render = True
    else: o.is_holdout = True
old = set(bpy.data.objects)
C_ = SC == 'city'   # 右邊有塔吊，讓開
N_D = 4 if SC == 'road' else 9   # 大道的年份擺在路燈、椰子樹前面，不要被切到
if FMT == 'm':
    year(.36, .315, .47, N_D); flags((-.08, .07), (.60, .00), .155, 13, .042, 7); flags((.52, .00), (1.10, .08), .150, 11, .042, 7.6, 2)
    bunch(.10, .43, 15, .021, 7, 3)
    for u, v, d, r in ((.60, .42, 20, .0135), (.27, .455, 26, .0105), (.655, .235, 24, .011)) + (() if C_ else ((.80, .37, 17, .018), (.90, .27, 22, .014), (.73, .24, 30, .010))): balloon_(at(u, v, d), r * unit(d), LATEX[int(u * 37) % 6], 4.5, u * 9)
    if not C_: bunch(.885, .44, 24, .0135, 6, 5)
elif FMT == 'd':
    year(.445 if SC == 'road' else .475, .255, .22 if SC == 'road' else .255, N_D); flags((-.03, .07), (.36, -.02), .045, 15, .021, 7); flags((.30, -.02), (.72, -.02), .035, 15, .021, 7.6, 2); flags((.66, -.02), (1.03, .08), .045, 14, .021, 7, 1)
    bunch(.085, .32, 15, .0125, 8, 3); bunch(.70, .37, 24, .0080, 6, 5)
    for u, v, d, r in ((.18, .20, 20, .0085), (.255, .42, 26, .0062), (.29, .19, 24, .0070), (.685, .17, 22, .0078)) + (() if C_ else ((.90, .28, 17, .0110), (.83, .40, 30, .0062))): balloon_(at(u, v, d), r * unit(d), LATEX[int(u * 37) % 6], 4.5, u * 9)
else:
    year({'road': .49, 'drive': .495}.get(SC, .405), .37, .105, N_D); flags((-.03, -.05), (.335, -.06), .044, 28, .0105, 7); flags((.325, -.06), (.675, -.06), .042, 27, .0105, 7.4, 2); flags((.665, -.06), (1.03, -.05), .044, 28, .0105, 7, 1)
    bunch(.285, .40, 18, .0052, 7, 3); bunch(.70, .37, 20, .0055, 8, 5)
    for u, v, d, r in ((.13, .33, 20, .0040), (.215, .29, 26, .0032), (.535, .37, 24, .0036), (.61, .29, 22, .0040), (.785, .32, 24, .0036)) + (() if C_ else ((.90, .36, 17, .0050), (.955, .27, 26, .0034))): balloon_(at(u, v, d), r * unit(d), LATEX[int(u * 97) % 6], 4.5, u * 9)
if not FLYING:
    S.render.film_transparent = True; S.render.image_settings.color_mode = 'RGBA'
    if DAY: S.view_settings.exposure += .15
l = bpy.data.lights.new('fill', 'SUN'); l.energy = 1.1 if DAY else 1.4; l.color = (1, .97, .92) if DAY else (1, .72, .52); l.angle = .5; o = bpy.data.objects.new('fill', l); S.collection.objects.link(o); o.rotation_euler = (math.radians(52), 0, math.radians(-28))   # 補光：天空是主光，正面不要死黑
if FLYING:   # 補光只照裝飾，不照風景
    c_ = bpy.data.collections.new('deco'); S.collection.children.link(c_); [c_.objects.link(q) for q in set(bpy.data.objects) - old if q.type != 'LIGHT']; o.light_linking.receiver_collection = c_
else: shot('deco')
