# 車：自己設計的外型（不是任何真實品牌），一站一站的橫斷面長出車身，再挖輪拱、貼燈與進氣口。scene.py 的小工具在同一個命名空間
def _interp(xs, ys):
    xs, ys = np.array(xs, float), np.array(ys, float); h = np.diff(xs); d = np.diff(ys) / h; m = np.zeros(len(xs)); m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0); m[0], m[-1] = d[0], d[-1]
    def f(x):
        i = min(max(int(np.searchsorted(xs, x) - 1), 0), len(h) - 1); t = min(1, max(0, (x - xs[i]) / h[i])); return float((2 * t ** 3 - 3 * t * t + 1) * ys[i] + (t ** 3 - 2 * t * t + t) * h[i] * m[i] + (-2 * t ** 3 + 3 * t * t) * ys[i + 1] + (t ** 3 - t * t) * h[i] * m[i + 1])
    return f


def _cat(P, t):   # 通過每個控制點的平滑線，t 0～1
    n = len(P) - 1; u = min(n - 1e-6, t * n); i = int(u); f = u - i; a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n)]
    return tuple(.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3) for k in range(2))


SPEC = {   # 超跑：低、寬、前低後高；轎車：一般路上的車
    'super': dict(X=[-2.24, -2.05, -1.7, -1.32, -.8, -.2, .4, .9, 1.32, 1.75, 2.08, 2.22, 2.31], top=[.90, .945, .93, .92, .90, .86, .80, .74, .69, .585, .455, .385, .315], sh=[.86, .92, .955, .965, .88, .80, .765, .765, .845, .70, .48, .385, .31], w=[.90, .955, .985, .995, .945, .91, .915, .95, .975, .945, .85, .68, .36], bot=[.34, .24, .17, .13, .12, .12, .12, .12, .12, .13, .15, .175, .215],
        scoop=[0, 0, 0, .02, .10, .085, .03, 0, 0, 0, 0, 0, 0], cx=[-2.0, -1.5, -.9, -.35, .1, .5, .85, 1.16], ct=[.93, 1.0, 1.10, 1.155, 1.15, 1.03, .87, .735], cw=[.40, .52, .60, .635, .65, .68, .70, .70], roof=(-1.25, .22), ax=(-1.33, 1.32), R=.352, wide=.30, y=.80),
    'sedan': dict(X=[-2.36, -2.2, -1.9, -1.4, -.8, 0, .7, 1.1, 1.4, 1.8, 2.15, 2.31, 2.39], top=[.96, 1.03, 1.06, 1.06, 1.05, 1.02, .99, .965, .93, .86, .76, .66, .54], sh=[.90, .97, 1.0, 1.0, .98, .95, .94, .935, .915, .84, .74, .64, .52], w=[.80, .87, .90, .915, .91, .91, .91, .915, .915, .90, .84, .72, .45], bot=[.34, .26, .20, .17, .16, .16, .16, .16, .16, .17, .20, .23, .30],
        scoop=[0] * 13, cx=[-1.95, -1.5, -.9, -.3, .2, .6, .95, 1.22], ct=[1.06, 1.25, 1.42, 1.465, 1.45, 1.33, 1.13, .96], cw=[.60, .60, .59, .59, .60, .63, .66, .68], roof=(-1.2, .30), ax=(-1.38, 1.42), R=.335, wide=.215, y=.775),
}


def car(kind='super', col=(.75, .05, .02), at=(0, 0, 0), yaw=0, spin=0, lights=None, metal=.35):
    sp = SPEC[kind]; X = sp['X']; F = {k: _interp(X, sp[k]) for k in ('top', 'sh', 'w', 'bot', 'scoop')}; C = {k: _interp(sp['cx'], sp[k]) for k in ('ct', 'cw')}; lights = (not DAY) if lights is None else lights; n0 = set(bpy.data.objects)
    paint = mat('paint_' + kind, col, .32, Metallic=metal, Coat_Weight=1.0, Coat_Roughness=.03); well = mat('well', (.006, .006, .007), 1, Specular_IOR_Level=0.0); blk = mat('cblack', (.012, .012, .014), .35); glass = mat('cglass', (.008, .010, .013), .02, Specular_IOR_Level=1.0, Coat_Weight=1.0, Coat_Roughness=.0); rub = mat('rubber', (.018, .018, .019), .75); rim = mat('rim', (.50, .51, .54), .22, Metallic=1.0); disc = mat('disc', (.30, .30, .31), .35, Metallic=1.0); cal = mat('cal', (.75, .28, .02), .4)
    def em(name, c, e): m = mat(name, (.02, .02, .02), .1, Coat_Weight=1.0); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e; return m
    hl = em('hl', (1, .93, .80), 26 if lights else 1.4); tl = em('tl', (1, .035, .02), 9 if lights else .55)
    def sec(x):
        w, sh, tp, bt, sc = (F[k](x) for k in ('w', 'sh', 'top', 'bot', 'scoop')); h = sh - bt
        return [(0, bt), (w * .55, bt), (w * .90, bt + .012), (w * .975, bt + h * .13), (w * .972 - sc * .6, bt + h * .34), (w * .995 - sc, bt + h * .56), (w, bt + h * .76), (w * .965, bt + h * .93), (w * .86, sh + .004), (w * .62, (sh * .45 + tp * .55)), (w * .30, tp - .004), (0, tp)]
    def P(x, t, off=0):
        s = sec(x); y, z = _cat(s, t)
        if off:
            y2, z2 = _cat(s, min(1, t + .004)); y1, z1 = _cat(s, max(0, t - .004)); d = math.hypot(y2 - y1, z2 - z1) or 1; y, z = y + off * (z2 - z1) / d, z - off * (y2 - y1) / d
        return x, y, z
    x0, x1 = X[0], X[-1]; NX, NS = 150, 66; vs, fs = [], []
    xs = [x0 + (x1 - x0) * (.5 - .5 * math.cos(math.pi * i / NX)) for i in range(NX + 1)]
    ring = [i / NS for i in range(NS + 1)]
    for x in xs:
        q = [P(x, t) for t in ring]; vs += q + [(a, -b, c) for a, b, c in q[-2:0:-1]]
    K = 2 * NS
    for i in range(NX):
        for k in range(K): fs.append((i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k))
    fs += [tuple(range(K)), tuple(NX * K + k for k in reversed(range(K)))]
    body = mesh('body', vs, [tuple(reversed(f)) for f in fs], paint, True); bpy.context.view_layer.objects.active = body
    for ax in sp['ax']:   # 輪拱
        for s in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=sp['R'] + .04, depth=.62, location=(ax, s * (sp['y'] + .12), sp['R'] + .008), rotation=(math.pi / 2, 0, 0)); c = bpy.context.object; c.data.materials.append(well); md = body.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'EXACT'; md.material_mode = 'TRANSFER' if hasattr(md, 'material_mode') else md.material_mode; bpy.context.view_layer.objects.active = body; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(c)
    if hasattr(body.data, 'set_sharp_from_angle'): body.data.set_sharp_from_angle(angle=math.radians(38))
    def decal(name, x0, x1, t0, t1, m, off=.004, n=26, k=10, both=True, fx=None, th=0):   # 貼著車身表面的燈、進氣口、門縫；fx 讓邊緣斜
        for s in ((1, -1) if both else (1,)):
            vs, fs = [], []
            for i in range(n + 1):
                x = x0 + (x1 - x0) * i / n; a, b = (t0, t1) if not fx else fx(i / n)
                for j in range(k + 1): q = P(x, a + (b - a) * j / k, off + th * math.sin(math.pi * j / k)); vs.append((q[0], s * q[1], q[2]))
            for i in range(n):
                for j in range(k): a = i * (k + 1) + j; f = (a, a + 1, a + k + 2, a + k + 1); fs.append(f if s > 0 else tuple(reversed(f)))
            mesh(name, vs, fs, m, True)
    # 車艙：車頂同色、玻璃一圈黑亮
    c0, c1 = sp['cx'][0], sp['cx'][-1]; NX2, NS2 = 90, 40; V = {0: ([], []), 1: ([], [])}; vs = []
    def cab(x, t):   # t：0 右下、.5 車頂、1 左下
        a = math.pi * t; tp = C['ct'](x); wb = C['cw'](x) + (.08 if kind == 'super' else .16); base = min(F['top'](x), F['sh'](x)) - .03; wt = C['cw'](x) * (.80 if kind == 'super' else .90); s = math.sin(a) ** .58; ca = math.cos(a); ca = math.copysign(abs(ca) ** .62, ca); return x, ca * (wb + (wt - wb) * s), base + (tp - base) * s
    for i in range(NX2 + 1):
        x = c0 + (c1 - c0) * i / NX2; vs += [cab(x, j / NS2) for j in range(NS2 + 1)]
    for i in range(NX2):
        x = c0 + (c1 - c0) * (i + .5) / NX2
        for j in range(NS2):
            t = (j + .5) / NS2; r0, r1 = sp['roof']; top = r0 - .5 < x < r1 and .30 < t < .70 and not (kind == 'super' and x < -1.0 and .36 < t < .64); pil = kind == 'super' and x < -.62 and (t < .30 or t > .70) or kind == 'sedan' and (x < -1.28 or abs(x + .36) < .035) and (t < .30 or t > .70); post = r1 <= x < c1 - .06 and (.255 < t < .30 or .70 < t < .745) and kind == 'super'
            a = i * (NS2 + 1) + j; V[1 if top or pil or post else 0][1].append((a, a + NS2 + 1, a + NS2 + 2, a + 1))
    mesh('cglass', vs, [tuple(reversed(f)) for f in V[0][1]], glass, True); mesh('croof', vs, [tuple(reversed(f)) for f in V[1][1]], paint, True)
    if kind == 'super':
        decal('intake', -.98, -.42, .30, .62, blk, .003, fx=lambda u: (.34 + .06 * (1 - u), .37 + .22 * (1 - u) ** .7))                    # 車側進氣口
        decal('sill', -.86, .92, .205, .27, blk, .006); decal('line', -.44, .74, .485, .4875, blk, .002); decal('line', .735, .742, .28, .70, blk, .002); decal('line', -.42, -.413, .40, .70, blk, .002)
        decal('hl', 1.62, 2.10, .60, .68, hl, .006, fx=lambda u: (.655 - .06 * u, .675 - .035 * u)); decal('hlb', 1.56, 2.13, .56, .70, blk, .003, fx=lambda u: (.625 - .07 * u, .705 - .03 * u))
        decal('nose', 1.98, 2.30, .20, .44, blk, .004, fx=lambda u: (.215, .40 - .03 * u)); decal('vent', 1.15, 1.50, .86, .93, blk, .003); decal('split', 1.35, 2.25, .12, .205, blk, .010)
        vs, fs = [], []   # 尾翼
        for i in range(25): u = i / 24 * 2 - 1; y = u * .82; z = 1.04; vs += [(-1.96, y, z), (-2.31, y, z + .055), (-2.31, y, z + .035), (-1.96, y, z - .022)]
        for i in range(24): a = i * 4; fs += [(a + q, a + (q + 1) % 4, a + 4 + (q + 1) % 4, a + 4 + q) for q in range(4)]
        fs += [(0, 1, 2, 3), (96, 97, 98, 99)]; mesh('wing', vs, fs, paint); vs, fs = [], []
        for s in (1, -1):   # 兩片側板跟車身同色，從翼尾直接接進後葉子板：從旁邊看尾翼才不會像浮著
            k = len(vs); P = [(-1.62, .80), (-1.98, 1.03), (-2.30, 1.09), (-2.31, 1.03), (-2.12, .92), (-2.20, .70), (-1.7, .66)]
            for d in (-.018, .018): vs += [(px, s * (.80 if pz > .95 else .80) + d, pz) for px, pz in P]
            n = len(P); fs += [tuple(range(k, k + n)), tuple(range(k + 2 * n - 1, k + n - 1, -1))] + [(k + q, k + (q + 1) % n, k + n + (q + 1) % n, k + n + q) for q in range(n)]
        mesh('wingfin', vs, fs, paint)
    else:
        decal('line', -1.05, .86, .60, .6025, blk, .002)
        for x in (-1.04, -.36, .84): decal('line', x, x + .007, .26, .80, blk, .002)
        for x in (-.72, .14): decal('hnd', x, x + .17, .635, .655, rim, .012)
        decal('hl', 1.92, 2.28, .60, .72, hl, .006, fx=lambda u: (.62 - .02 * u, .73 - .02 * u)); decal('tls', -2.35, -2.05, .62, .73, tl, .006); decal('grille', 2.18, 2.325, .30, .52, blk, .004); decal('sill', -.98, 1.0, .20, .25, blk, .005)
    # 車尾：燈條、黑色後擾流、排氣管
    def rear(z0, z1, wf, m, d):
        vs, fs = [], []
        for i in range(41): u = i / 40 * 2 - 1; y = u * wf; x = x0 - d + .06 * abs(u) ** 5; vs += [(x, y, z0), (x, y, z1)]
        for i in range(40): fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        mesh('rear', vs, fs, m)
    if kind == 'super': rear(.70, .84, .86, blk, .004); rear(.755, .785, .84, tl, .010); rear(.34, .52, .84, blk, .004); [bpy.ops.mesh.primitive_torus_add(location=(x0 - .02, s * .16, .60), rotation=(0, math.pi / 2, 0), major_radius=.055, minor_radius=.010) or bpy.context.object.data.materials.append(rim) for s in (1, -1)]
    else: rear(.72, .82, .78, tl, .006); rear(.34, .50, .76, blk, .006)
    for s in (1, -1):   # 後照鏡
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, location=(c1 - (.42 if kind == 'super' else .36), s * (F['w'](.6) + .045), F['sh'](.6) + .13)); o = bpy.context.object; o.scale = (.075, .115, .058); o.data.materials.append(paint); bpy.ops.object.shade_smooth()
        mx, my, mz = o.location; vs = [(mx + dx * k, y, z + dz * k) for y, z, k in ((s * (F['w'](.6) - .16), F['sh'](.6) - .04, 1.5), (my, mz - .01, 1)) for dx, dz in ((-.030, -.014), (.030, -.014), (.030, .014), (-.030, .014))]   # 鏡座：接回車身，後照鏡才不會浮在旁邊
        mesh('mirleg', vs, [(q, (q + 1) % 4, 4 + (q + 1) % 4, 4 + q) for q in range(4)], paint)
    R = sp['R']; wheels = []
    for ax in sp['ax']:
        for s in (1, -1):
            K = 40; vs = [(ax + (R + .13) * math.cos(math.pi * k / K), s * (sp['y'] - .04), R + (R + .13) * math.sin(math.pi * k / K)) for k in range(K + 1)]; mesh('well', vs, [tuple(range(K + 1))], blk)   # 輪拱裡面：不要從縫看穿過去，也擋住車尾燈照進來的紅光
            vs, fs = [], []; prof = [(-.5, .60), (-.5, .90), (-.44, .975), (-.30, 1), (.30, 1), (.44, .975), (.5, .90), (.495, .70), (.42, .685), (.38, .66), (-.1, .60)]; K = 72; n = len(prof)   # 輪胎
            for a, r in prof:
                for k in range(K): g = 2 * math.pi * k / K; vs.append((R * r * math.cos(g), a * sp['wide'], R * r * math.sin(g)))
            tf = [(i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k) for i in range(n - 1) for k in range(K)]; tire = mesh('tire', vs, tf[:7 * K], rub, True); lip = mesh('lip', vs, tf[7 * K:], rim, True); obs = [tire, lip]
            vs, fs = [], []; ns = 10 if kind == 'super' else 5; o_ = .40 * sp['wide']   # 輪圈的輻條
            for q in range(ns):
                g0 = 2 * math.pi * q / ns
                for dg in ((-.10, .10) if kind == 'super' else (-.16, .16)):
                    c = []; wd = .016 if kind == 'super' else .024
                    for r, g, y in ((.12, g0 + dg * .5, o_ - .02), (.68, g0 + dg, o_)):
                        cx, cz = R * r * math.cos(g), R * r * math.sin(g); nx, nz = -math.sin(g) * wd, math.cos(g) * wd; c += [(cx - nx, y, cz - nz), (cx + nx, y, cz + nz), (cx + nx, y - .035, cz + nz), (cx - nx, y - .035, cz - nz)]
                    i = len(vs); vs += c; fs += [(i + a, i + (a + 1) % 4, i + 4 + (a + 1) % 4, i + 4 + a) for a in range(4)]
            obs.append(mesh('spoke', vs, fs, rim))
            for rr, y, d, m in ((.13, o_ - .01, .05, rim), (.50, .02, .02, disc)): bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R * rr, depth=d, location=(0, y, 0), rotation=(math.pi / 2, 0, 0)); obs.append(bpy.context.object); obs[-1].data.materials.append(m)
            bpy.ops.object.empty_add(location=(0, 0, 0)); e = bpy.context.object
            for o in obs: o.parent = e
            e.location = (ax, s * sp['y'], R); e.rotation_euler = (0, 0, 0 if s > 0 else math.pi); wheels.append((e, s)); vs, fs = [], []; box(ax - .19, s * (sp['y'] + .045), .09, .05, R - .11, R + .11, vs, fs); mesh('cal', vs, fs, cal)
            if spin:   # 輪子在轉：這一格的快門時間裡轉了 spin 度
                e.rotation_mode = 'YXZ'
                for fr, a in ((0, -spin), (2, spin)): e.rotation_euler = (0, math.radians(a) * s, 0 if s > 0 else math.pi); e.keyframe_insert('rotation_euler', frame=fr)
                for fc in (e.animation_data.action.fcurves if hasattr(e.animation_data.action, 'fcurves') else []):
                    for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    bpy.ops.object.empty_add(location=at); root = bpy.context.object; root.rotation_euler = (0, 0, math.radians(yaw))
    for o in set(bpy.data.objects) - n0 - {root}:
        if o.parent is None: o.parent = root
    if lights:
        for s in (1, -1): l = bpy.data.lights.new('hb', 'SPOT'); l.energy = 700; l.color = (1, .90, .74); l.spot_size = math.radians(62); l.spot_blend = .9; l.shadow_soft_size = .06; o = bpy.data.objects.new('hb', l); S.collection.objects.link(o); o.parent = root; o.location = (2.32, s * .66, .56); o.rotation_euler = (math.radians(90), math.radians(-7), math.radians(-90)); o.rotation_euler = Vector((1, 0, -.10)).to_track_quat('-Z', 'Y').to_euler()
    return root
