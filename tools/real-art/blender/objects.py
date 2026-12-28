"""
物件：車、船、熱氣球、海鷗、貼紙小物，各自去背算好（白天、黃昏、晚上三種光）。
OB=物件 TOD=時段 PNG=檔名.png SIZE=寬x高 SPP=取樣 python objects.py
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.environ.setdefault('SC', 'obj')
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0]); exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read()); exec(open(os.path.join(HERE, 'cars.py'), encoding='utf8').read())
OB = E('OB', 'super'); W, H = [int(v) for v in E('SIZE', '900x320').split('x')]; S.render.resolution_x, S.render.resolution_y = W, H
COL = {'red': (.62, .025, .015), 'teal': (.0, .20, .22), 'pearl': (.72, .70, .66), 'gold': (.78, .30, .015), 'blue': (.012, .055, .30), 'silver': (.42, .44, .47), 'black': (.012, .013, .017)}


def ground(col=(.10, .10, .105), catch=True, z=0):
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, z)); o = bpy.context.object; o.data.materials.append(mat('gnd', col, .5)); o.is_shadow_catcher = catch; return o


def ob_car(kind, c):
    ground(); car(kind, COL[c], spin=float(E('SPIN', '8'))); S.render.use_motion_blur = True; S.render.motion_blur_shutter = 1; S.frame_set(1); v = E('VIEW', 'side'); r = [o for o in bpy.data.objects if o.type == 'EMPTY' and o.parent is None][0]
    if v == 'side': camera((0, -11.5, 1.55), 78, -4.6)
    elif v == 'q': camera((6.2, -6.6, 1.7), 62, -7.2, -43)
    elif v == 'away': r.rotation_euler = (0, 0, math.pi / 2); camera((-1.1, -14, 1.9), 150, -4.6, 4.5)   # 公路那景：往前開走、迎面開來
    elif v == 'come': r.rotation_euler = (0, 0, -math.pi / 2); camera((2.4, -14, 1.9), 150, -4.6, -9.8)
    elif v == 'rear': camera((-9.5, -1.6, 1.7), 70, -6.2, 80)


def grid(name, f, nu, nv, m):
    vs = [tuple(f(i / nu, j / nv)) for i in range(nu + 1) for j in range(nv + 1)]; return mesh(name, vs, [(i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j) for i in range(nu) for j in range(nv)], m, True)


def rod(a, b, r, m, n=10):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); vs = [tuple(p + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r) for p in (a, b) for k in range(n)]
    return mesh('rod', vs, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], m, True)


def ball(p, r, m, sc=(1, 1, 1), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=p); o = bpy.context.object; o.scale = sc; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o


def cloth(name, col, tr=.45, rough=.8):   # 布：會透光
    m = mat(name, col, rough); t = m.node_tree; a = t.nodes.new('ShaderNodeBsdfTranslucent'); a.inputs[0].default_value = (*[min(1, v * 1.1) for v in col], 1); x = t.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = tr; t.links.new(t.nodes['Principled BSDF'].outputs[0], x.inputs[1]); t.links.new(a.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], t.nodes['Material Output'].inputs[0]); return m


def glow(name, col, e): m = mat(name, (0, 0, 0)); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = e; return m


def sloop(photo=False):   # 帆船：船身、甲板、船艙、兩面鼓起來的帆、索具、小旗、燈
    white = mat('hullw', (.80, .79, .76), .18, Coat_Weight=1.0); navy = mat('navy', (.02, .05, .14), .2, Coat_Weight=1.0); teak = mat('teak', (.30, .17, .08), .5); metal = mat('mast', (.55, .56, .58), .25, Metallic=.9); sail = cloth('sailc', (.86, .83, .77), .5); stripe = cloth('stripe', (.75, .16, .09), .4); win = mat('cwin', (.01, .012, .016), .05); wire = mat('wire', (.25, .25, .26), .4, Metallic=.6)
    wd = _interp([0, .08, .35, .65, .88, 1], [.62, .74, .92, .82, .38, .01]); shr = _interp([0, .4, 1], [.62, .58, .92]); kl = _interp([0, .15, .5, .85, 1], [.06, -.22, -.42, -.18, .55]); X = lambda u: -2.7 + 5.7 * u
    def hull(u, v): a = (v * 2 - 1); s = math.copysign(1, a); a = abs(a); z = kl(u) + (shr(u) - kl(u)) * a ** 1.55; return X(u) - (.18 * (1 - a) if u < .02 else 0), s * wd(u) * a ** .52, z
    o = grid('hull', hull, 60, 40, white); o.data.materials.append(navy)
    t = NT(white.node_tree); q = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object']); z = t.M('SUBTRACT', t.M('ABSOLUTE', q[2]), t.M('MULTIPLY', q[0], .035)); white.node_tree.links.new(t.MX(t.M('MULTIPLY', t.M('GREATER_THAN', z, .37), t.M('LESS_THAN', z, .60 if False else .56)), (.80, .79, .76), (.02, .05, .14)), white.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    grid('deck', lambda u, v: (X(u), (v * 2 - 1) * wd(u) * .97, shr(u) - .03), 40, 8, teak); vs = [(X(0), hull(0, j / 40)[1], hull(0, j / 40)[2]) for j in range(41)]; mesh('tr', vs, [tuple(range(41))], white)
    grid('cabin', lambda u, v: (-.9 + 2.0 * u, (v * 2 - 1) * .46 * (1 - .35 * u) * (1 - .12 * math.sin(math.pi * v)), .58 + (.40 - .16 * u) * min(1, 6 * min(v, 1 - v)) * min(1, 9 * min(u, 1 - u))), 30, 24, white)
    for s in (1, -1): vs, fs = [], []; box(-.2, s * .425, .95, .02, .74, .84, vs, fs); mesh('cw', vs, fs, win)
    rod((.25, 0, .5), (.25, 0, 8.6), .055, metal); rod((.25, 0, 1.45), (-2.55, .28, 1.35), .045, metal); [rod(a, b, .012, wire, 6) for a, b in (((.25, 0, 8.5), (3.0, 0, .92)), ((.25, 0, 8.5), (-2.65, 0, .65)), ((.25, 0, 7), (.1, .85, .62)), ((.25, 0, 7), (.1, -.85, .62)))]
    if photo:   # 給照片用的：一面大方帆（網頁把照片貼在這塊帆上，再罩上這張的明暗）
        rods = sorted((o for o in bpy.data.objects if o.name.startswith('rod')), key=lambda o: o.name); rods[0].visible_shadow = False; [bpy.data.objects.remove(o, do_unlink=True) for o in rods[1:]]
        q = lambda u, v: (-2.15 + 4.75 * u + .35 * v * (1 - 2 * u), -.30 - .55 * math.sin(math.pi * u) * math.sin(math.pi * min(1, v * 1.05) ** .8), 1.62 + 6.3 * v + .30 * u * v); grid('main', q, 48, 60, sail); rod(q(0, 1), q(1, 1), .05, metal); rod(q(0, 0), q(1, 0), .045, metal); grid('flag', lambda u, v: (.25 - .6 * u, .06 * math.sin(u * 7), 8.45 + .28 * v), 12, 3, stripe); return
    def main(u, v): x0 = .18; x1 = -2.45 * (1 - v) ** .82 - .12 * math.sin(math.pi * v); return x0 + (x1 - x0) * u, .28 * u * (1 - v) + .42 * math.sin(math.pi * min(1, u * 1.1) ** .8) * (1 - v) ** .5 * (.35 + v), 1.55 + 6.75 * v - .10 * u * (1 - v)
    def jib(u, v): a = Vector((2.9, 0, 1.05)).lerp(Vector((.35, 0, 7.6)), v); b = Vector((-.15, .55, 1.25)).lerp(Vector((.35, 0, 7.6)), v); p = a.lerp(b, u); p.y += .40 * math.sin(math.pi * u ** .8) * (1 - v) ** .6 * (.4 + v); return p
    o = grid('main', main, 30, 60, sail); o.data.materials.append(stripe); j = grid('jib', jib, 24, 50, sail)
    t = NT(sail.node_tree); z = t.M('ABSOLUTE', t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]); x = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[0]; c = t.MX(t.M('MULTIPLY', t.M('MULTIPLY', t.M('GREATER_THAN', z, 5.75), t.M('LESS_THAN', z, 6.35)), t.M('LESS_THAN', x, .19)), (.86, .83, .77), (.75, .16, .09)); [sail.node_tree.links.new(c, sail.node_tree.nodes[n].inputs[0]) for n in ('Principled BSDF', 'Translucent BSDF')]
    for v in (.18, .36, .54, .72): p = [main(u, v) for u in (0, .33, .66, 1)]; [rod(p[i], p[i + 1], .012, wire, 5) for i in range(3)]
    grid('flag', lambda u, v: (.25 - .6 * u, .06 * math.sin(u * 7), 8.45 + .28 * v), 12, 3, stripe)
    if not DAY: ball((.25, 0, 8.72), .07, glow('l1', (1, .8, .5), 40)); ball((2.95, 0, 1.05), .05, glow('l2', (.2, 1, .5), 14)); vs, fs = [], []; [box(-.2, s * .44, .95, .012, .75, .83, vs, fs) for s in (1, -1)]; mesh('cwl', vs, fs, glow('l3', (1, .62, .28), 3.5))


def mirror_below():   # 水裡的倒影：整艘上下翻一份（合成時再淡掉、加水紋）
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name.split('.')[0] not in ('moon', 'sun') and o.location.length < 500: q = o.copy(); S.collection.objects.link(q); q.matrix_world = Matrix.Scale(-1, 4, (0, 0, 1)) @ o.matrix_world


def envelope(m, u, v):   # 熱氣球的球皮：一瓣一瓣鼓起來
    a = 2 * math.pi * u; z = v; r = math.sin(math.pi * min(1, z * .95 + .05) ** 1.42) ** .80 if z < .985 else .16; r = max(r, .20 * (1 - z) + .05); G = 24; r *= 1 + .022 * abs(math.cos(a * G / 2)) ** .7 * min(1, 6 * (1 - z)) * min(1, 5 * z); return 4.1 * r * math.cos(a), 4.1 * r * math.sin(a), -5.3 + 10.2 * z


def balloon(plain=False):
    C = [(.82, .10, .06), (.92, .47, .05), (.88, .80, .62), (.05, .32, .38)] if not plain else [(.80, .79, .76)]; ms = [cloth('env%d' % i, c, .38 if DAY else .55, .55) for i, c in enumerate(C)]
    if NIGHT:
        for m, c in zip(ms, C): b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*[min(1, v * 1.2) for v in c], 1); t = NT(m.node_tree); m.node_tree.links.new(t.rng(t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2], 3.5, -5.3, .10, .75), b.inputs['Emission Strength'])
    o = grid('env', lambda u, v: envelope(None, u, v), 192, 90, ms[0]); [o.data.materials.append(m) for m in ms[1:]]
    if not plain:   # 直條的顏色照瓣分，中間白帶、頂端藍綠用高度切（邊才會齊）
        for f in o.data.polygons: f.material_index = [0, 1, 0, 2][int((math.atan2(f.center.y, f.center.x) / (2 * math.pi) % 1) * 24) % 4]
        for m, c in zip(ms, C):
            t = NT(m.node_tree); z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]; q = t.MX(t.M('MULTIPLY', t.M('GREATER_THAN', z, -.7), t.M('LESS_THAN', z, .55)), c, C[2]); q = t.MX(t.M('GREATER_THAN', z, 3.7), q, C[3]); [m.node_tree.links.new(q, m.node_tree.nodes[n].inputs[0]) for n in ('Principled BSDF', 'Translucent BSDF')]
            if NIGHT: m.node_tree.links.new(q, m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'])
    rope = mat('rope', (.16, .12, .08), .9); wick = mat('wick', (.30, .17, .07), .85); t = NT(wick.node_tree); w = t.nd('ShaderNodeTexWave', bands_direction='Z'); w.inputs['Scale'].default_value = 6; wick.node_tree.links.new(t.pos(), w.inputs['Vector']); wick.node_tree.links.new(t.bump(w.outputs[1], .8, .03), wick.node_tree.nodes['Principled BSDF'].inputs['Normal']); lea = mat('lea', (.10, .045, .02), .5)
    for k in range(8): a = 2 * math.pi * (k + .5) / 8; rod((.80 * math.cos(a), .80 * math.sin(a), -5.25), (.55 * (1 if math.cos(a) > 0 else -1), .45 * (1 if math.sin(a) > 0 else -1), -7.0), .016, rope, 6)
    vs, fs = [], []; box(0, 0, 1.15, .95, -7.95, -7.02, vs, fs); mesh('basket', vs, fs, wick); vs, fs = [], []; [box(0, s * .47, 1.24, .09, -7.06, -6.96, vs, fs) for s in (1, -1)]; [box(s * .57, 0, .09, 1.0, -7.06, -6.96, vs, fs) for s in (1, -1)]; box(0, 0, 1.2, 1.0, -8.0, -7.86, vs, fs); mesh('trim', vs, fs, lea); ball((0, 0, -6.35), .10, mat('burn', (.4, .4, .42), .3, Metallic=1.0))
    if not DAY: ball((0, 0, -5.95), .10, glow('flame', (1, .55, .18), 60), (1, 1, 3)); l = bpy.data.lights.new('fl', 'POINT'); l.energy = 900 if NIGHT else 500; l.color = (1, .60, .25); l.shadow_soft_size = .3; q = bpy.data.objects.new('fl', l); S.collection.objects.link(q); q.location = (0, 0, -5.2)


def gull(p, ph, sc=1, yaw=0):   # 海鷗：身體、會拍的兩節翅膀
    n0 = set(bpy.data.objects); w = bpy.data.materials.get('gw') or cloth('gw', (.80, .80, .80), .25, .7); g = bpy.data.materials.get('gg') or cloth('gg', (.30, .33, .37), .2, .7); k = bpy.data.materials.get('gk') or mat('gk', (.03, .03, .035), .7); y = bpy.data.materials.get('gy') or mat('gy', (.75, .42, .04), .5)
    bd = _interp([0, .12, .3, .6, .85, 1], [.01, .055, .085, .075, .035, .004]); grid('gb', lambda u, v: (.30 - .62 * u, bd(u) * math.cos(2 * math.pi * v), bd(u) * .92 * math.sin(2 * math.pi * v) + .02 * u), 24, 16, w); ball((.335, 0, -.012), .022, y, (1.8, .6, .6), 10)
    grid('gt', lambda u, v: (-.26 - .16 * u, (v - .5) * (.07 + .13 * u), .02), 6, 8, w); a = math.sin(ph); a1, a2 = .18 + .55 * a, -.30 + .45 * math.sin(ph - .9)
    for s in (1, -1):
        def wing(u, v):
            r = u * .78; q = .34; z = math.sin(a1) * min(r, q) + math.sin(a1 + a2) * max(0, r - q); yy = math.cos(a1) * min(r, q) + math.cos(a1 + a2) * max(0, r - q); ch = .17 * (1 - .15 * u) * (1 - max(0, u - .62) ** 1.4 * 3.1); sw = .06 * math.sin(math.pi * min(1, u * 1.2)) - .26 * max(0, u - .42) ** 1.25; return .08 + sw - ch * v, s * (.05 + yy), .03 + z + .018 * math.sin(math.pi * v) * (1 - u)
        o = grid('gwg', wing, 34, 8, g); o.data.materials.append(k); o.data.materials.append(w)
        for f in o.data.polygons:
            if abs(f.center.y) > .60: f.material_index = 1
            elif f.center.x < -.045: f.material_index = 2
    T = Matrix.Translation(p) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(sc, 4)
    for o in set(bpy.data.objects) - n0: o.matrix_world = T @ o.matrix_world


def dune(rx=3.4, ry=2.2, h=.42):
    m = sandmat(); o = land(lambda x, y: h * (1 - (x / rx) ** 2 - (y / ry) ** 2) + .05 * noise.noise(Vector((x * 1.3, y * 1.3, 2))) - .02, -rx * 1.1, rx * 1.1, -ry * 1.1, ry * 1.1, 160, 110, m)
    import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < -.03], context='VERTS'); b.to_mesh(o.data); b.free(); return o


def parasol():   # 沙灘傘、躺椅
    a, b = cloth('pa', (.80, .13, .08), .5), cloth('pb', (.88, .85, .78), .5); wood = mat('pw', (.42, .26, .13), .5); dune(3.2, 2.0, .3); N = 16
    def top(u, v): g = 2 * math.pi * u; r = 1.75 * v * (1 - .045 * abs(math.sin(g * N / 4)) * v); return r * math.cos(g), r * math.sin(g), .62 * (1 - v ** 1.9) - .05 * abs(math.sin(g * N / 4)) * v * v
    o = grid('top', top, 160, 24, a); o.data.materials.append(b)
    for f in o.data.polygons: f.material_index = int((math.atan2(f.center.y, f.center.x) / (2 * math.pi) % 1) * 8) % 2
    p = rod((0, 0, -2.4), (0, 0, .75), .035, wood); ball((0, 0, .72), .06, wood)
    for q in (o, p, bpy.context.object): q.matrix_world = Matrix.Translation((-.25, .25, 2.35)) @ Matrix.Rotation(math.radians(-13), 4, 'Y') @ q.matrix_world
    for s in (1, -1): [rod(x, y, .03, wood) for x, y in (((-.1, -.35 + s * .32, .62), (1.55, -.35 + s * .32, .56)), ((-.1, -.35 + s * .32, .62), (-.75, -.35 + s * .32, 1.28)), ((.1, -.35 + s * .32, .62), (.1, -.35 + s * .32, .1)), ((1.4, -.35 + s * .32, .56), (1.4, -.35 + s * .32, .1)))]
    grid('seat', lambda u, v: ((1.55 - 1.65 * u / .7, -.35 + (v - .5) * .62, .60 - .035 * math.sin(math.pi * v) + .06 * u) if u < .7 else (-.1 - .65 * (u - .7) / .3, -.35 + (v - .5) * .62, .645 + .66 * (u - .7) / .3 - .03 * math.sin(math.pi * v))), 40, 8, b)


def coconut():   # 椰子水：剖開的青椰、吸管、小紙傘、花
    g = mat('cg', (.11, .22, .035), .35, Coat_Weight=.4); w = mat('cwh', (.86, .84, .76), .45); wa = mat('cwa', (.70, .72, .66), .03, Transmission_Weight=.6); t = NT(g.node_tree); g.node_tree.links.new(t.MX(t.rng(t.noise(t.pos(), 3, 7, .65), .35, .7), (.07, .16, .025), (.26, .34, .07)), g.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    prof = lambda v: (math.sin(math.pi * (.02 + .74 * v)) ** .72, -1.15 * math.cos(math.pi * (.02 + .74 * v)))
    o = grid('co', lambda u, v: (1.02 * prof(v)[0] * math.cos(2 * math.pi * u) * (1 + .03 * math.cos(6 * math.pi * u)), 1.02 * prof(v)[0] * math.sin(2 * math.pi * u) * (1 + .03 * math.cos(6 * math.pi * u)), prof(v)[1] + 1.1), 72, 40, g); r, z = prof(1); z += 1.1
    grid('rim', lambda u, v: ((1.02 * r - .17 * v) * math.cos(2 * math.pi * u), (1.02 * r - .17 * v) * math.sin(2 * math.pi * u), z + .03 * math.sin(math.pi * v)), 72, 6, w); grid('in', lambda u, v: ((1.02 * r - .17) * math.cos(2 * math.pi * u), (1.02 * r - .17) * math.sin(2 * math.pi * u), z - .22 * v), 72, 4, w); bpy.ops.mesh.primitive_circle_add(vertices=48, radius=r * 1.02 - .16, fill_type='NGON', location=(0, 0, z - .13)); bpy.context.object.data.materials.append(wa)
    st = [mat('s%d' % i, c, .4) for i, c in enumerate(((.80, .06, .10), (.85, .85, .82)))]; a, b = Vector((.10, 0, z - .2)), Vector((.62, -.1, z + 1.35)); [rod(a.lerp(b, i / 14), a.lerp(b, (i + 1) / 14), .048, st[i % 2], 14) for i in range(14)]
    pa = cloth('up', (.90, .30, .42), .55); o = grid('um', lambda u, v: (.62 * v * math.cos(2 * math.pi * u), .62 * v * math.sin(2 * math.pi * u), .22 * (1 - v ** 1.3) + .02 * math.cos(16 * math.pi * u) * v), 96, 10, pa); s = rod((0, 0, -1.0), (0, 0, .28), .014, mat('tp', (.55, .38, .2), .6)); M = Matrix.Translation((-.48, -.15, z + .62)) @ Matrix.Rotation(math.radians(-24), 4, 'Y')
    for q in (o, s): q.matrix_world = M @ q.matrix_world
    pt = cloth('pt', (.92, .88, .80), .4); [grid('pe', lambda u, v, k=k: (lambda R_, an: (.72 * r + R_ * math.cos(an) + .05, -.52 * r - .3 + .25 * R_ + 0 * v, z + .02 + R_ * math.sin(an)))(.30 * u, 2 * math.pi * k / 5 + (v - .5) * 1.15 * math.sin(math.pi * min(1, u * .9 + .08))), 10, 10, pt) for k in range(5)]; ball((.72 * r + .05, -.52 * r - .33, z + .02), .055, mat('py', (.85, .50, .05), .6))


def ob_boat(photo=False): sloop(); mirror_below(); camera((0, -26, 2.2), 66, 5.4, -1)
def ob_pboat(): sloop(True); mirror_below(); camera((0, -26, 2.2), 66, 5.4, -1)
def ob_balloon(): balloon(); camera((0, -34, -7), 92, 9.6)
def ob_bplain(): balloon(True); camera((0, -34, -7), 92, 9.6)
def ob_gulls():
    i = int(E('FR', '0')); R = random.Random(3)
    for k, (x, z, s, r) in enumerate(((0, .2, 1.25, 1), (1.7, -.35, 1.0, 1.1), (-1.5, .55, .95, .93), (-2.6, -.25, .8, 1), (2.9, .65, .75, 1))): gull((x, k * .5, z), 2 * math.pi * (i / 12 + k * .23), s, 28 + 8 * k)
    camera((0, -14, -1.2), 78, 6.0)
def ob_parasol(): ground(catch=True, z=-.02); parasol(); camera((.2, -9, 1.9), 50, -3.2)
def ob_drink(): ground(catch=True); coconut(); camera((0, -8, 2.6), 64, -8.4)
def ob_island():
    dune(3.0, 1.9, .5); palm(-.55, 0, 4.0, -1.1, 21, .4, .62); palm(.75, .3, 3.2, .9, 24, .4, .58); camera((0, -15, 3.2), 74, -2.0)
def ob_cboat():   # 行程小卡：帆船、熱氣球、超跑放進真的場景裡
    sea(-6, scale=.4, wind=6); n0 = set(bpy.data.objects); sloop(); T = Matrix.Translation((.6, 15, -.05)) @ Matrix.Rotation(math.radians(-16), 4, 'Z') @ Matrix.Rotation(math.radians(5), 4, 'X')
    for o in set(bpy.data.objects) - n0: o.matrix_world = T @ o.matrix_world
    city(-700, 760, 2600, 50, .9); citystage(2); fog(); camera((0, -5, 1.7), 45, 8)
def ob_cballoon():
    sea(-6, scale=.4, wind=6); n0 = set(bpy.data.objects); balloon()
    for o in set(bpy.data.objects) - n0: o.matrix_world = Matrix.Translation((2.5, 30, 14)) @ o.matrix_world
    city(-300, 900, 2300, 60, 1); citystage(2); fog(); camera((0, -5, 2.6), 50, 14)
def ob_ccar():
    sc_road(); car('super', COL['red'], at=(.2, .4, .008), yaw=0, spin=6); S.render.use_motion_blur = True; S.render.motion_blur_shutter = 1; S.frame_set(1); citystage(2); camera((2.6, -6.4, 1.35), 40, 1.5, -20)
def ob_board():   # 路邊看板：框是空的，網頁把使用者的照片貼在中間（2.1 × 2.7 公尺）。腳做高一點，車從前面過不會擋到照片
    U = .85; m = mat('bm', (.035, .028, .024), .32, Metallic=.6, Coat_Weight=.4); lip = mat('blip', (.62, .47, .24), .3, Metallic=.9); pa = mat('bpa', (.02, .02, .022), .5); vs, fs = [], []
    for x in (-1.11, 1.11): box(x, 0, .10, .16, .55 + U, 3.45 + U, vs, fs)
    for z in (.55 + U, 3.35 + U): box(0, 0, 2.32, .172, z, z + .10, vs, fs)
    for x in (-.62, .62): box(x, .06, .11, .11, 0, .56 + U, vs, fs); box(x, .05, .34, .26, 0, .05, vs, fs)
    mesh('fr', vs, fs, m); vs, fs = [], []
    for x in (-1.045, 1.045): box(x, -.06, .03, .06, .64 + U, 3.36 + U, vs, fs)
    for z in (.64 + U, 3.33 + U): box(0, -.06, 2.12, .068, z, z + .03, vs, fs)
    mesh('lip', vs, fs, lip); vs, fs = [], []; box(0, .05, 2.1, .02, .65 + U, 3.35 + U, vs, fs); mesh('pa', vs, fs, pa)
    camera((0, -30, 1.775 + U / 2), 50, 0); c = S.camera.data; c.type = 'ORTHO'; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = 2.4
def ob_tide():   # 換頁那道浪：一整排捲起來的浪頭，上緣是碎白的浪花（透明底）
    ns = lambda x, y, k, q=0: noise.noise(Vector((x * k, y * k, q))); crest = lambda x: .42 * math.sin(x * .55 + .6) + .30 * ns(x, 0, .5, 3) + .10 * ns(x, 0, 1.7, 5)
    m = mat('tide', (.012, .20, .22), .06, IOR=1.333, Transmission_Weight=0.0, Subsurface_Weight=.5); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Radius'].default_value = (.2, .9, .9); o = t.nd('ShaderNodeTexCoord').outputs['Object']; z = t.xyz(o)[2]; mp = t.nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, .6, .6); m.node_tree.links.new(o, mp.inputs[0])
    c = t.MX(t.rng(z, -2.6, .5), (.004, .085, .12), (.03, .42, .40)); fo = t.noise(o, 2.6, 10, .72, .6); f2 = t.noise(mp.outputs[0], 3.5, 8, .7, 1.2); fm = t.M('MULTIPLY', t.M('SUBTRACT', t.M('ADD', fo, t.rng(z, -1.5, .45, -.30, .42)), .56), 7, clamp=True); st = t.M('MULTIPLY', t.M('MULTIPLY', t.M('SUBTRACT', f2, .60), 8, clamp=True), .35); a = t.M('MAXIMUM', fm, st)
    m.node_tree.links.new(t.MX(a, c, (.88, .92, .92)), b.inputs['Base Color']); m.node_tree.links.new(t.rng(a, 0, 1, .06, .75), b.inputs['Roughness']); m.node_tree.links.new(t.bump(t.M('ADD', t.noise(mp.outputs[0], 5, 8, .62), t.M('MULTIPLY', a, .8)), .8, .10), b.inputs['Normal'])
    def w(u, v): x = -8.5 + 17 * u; k = v * 1.35; h = crest(x) + .06 * ns(x, 0, 6, 1); return x, -.55 * math.sin(math.pi * min(1, k * 2.2)) * .9 - 4.5 * max(0, k - .25) ** 1.2 + .25 * ns(x, k * 3, .9, 2), h - 3.6 * k ** 1.35 + .20 * ns(x * .6, k * 6, 1.5, 7) * min(1, k * 5) + .05 * ns(x, k * 12, 2.6, 9)
    grid('w', w, 700, 260, m); R = random.Random(4); wm = mat('drop', (.9, .94, .95), .3)
    for i in range(420): x = R.uniform(-7.5, 7.5); r = .012 + .035 * R.random() ** 3; ball((x, R.uniform(-.5, .1), crest(x) + .02 + R.random() ** 2.4 * .42 * (.5 + ns(x, 0, 1.1, 8))), r, wm, seg=8)
    camera((0, -13, .5), 36 * 13 / 14.0, -5.4)
# ── 貼紙簿的東西 ──
def tube(name, pts, r, m, n=20):   # 沿著點拉一根圓管（r 可以是每一點不同）
    vs, fs = [], []; pts = [Vector(p) for p in pts]; N = len(pts)
    for i, p in enumerate(pts):
        d = (pts[min(N - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); a = d.cross(Vector((0, 1, 0))).normalized() if abs(d.y) < .9 else d.cross(Vector((1, 0, 0))).normalized(); b = d.cross(a); q = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(n): g = 2 * math.pi * k / n; vs.append(tuple(p + a * q * math.cos(g) + b * q * math.sin(g)))
    for i in range(N - 1):
        for k in range(n): fs.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    fs += [tuple(range(n))[::-1], tuple(range((N - 1) * n, N * n))]; return mesh(name, vs, fs, m, True)
def place(n0, T):
    for o in set(bpy.data.objects) - n0: o.matrix_world = T @ o.matrix_world
R_ = lambda d, ax: Matrix.Rotation(math.radians(d), 4, ax)
def ob_ball():   # 海灘球
    ground(catch=True); m = mat('ball', (.9, .9, .88), .22, Coat_Weight=.6, Coat_Roughness=.05); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; x, y, z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object']); a = t.M('FRACT', t.M('ADD', t.M('DIVIDE', t.M('ARCTAN2', y, x), 2 * math.pi), 1.03))
    c = (.90, .89, .85)
    for k, q in ((0, (.80, .06, .05)), (2, (.95, .55, .03)), (4, (.02, .32, .55))): c = t.MX(t.M('MULTIPLY', t.M('GREATER_THAN', a, k / 6), t.M('LESS_THAN', a, (k + 1) / 6)), c, q)
    c = t.MX(t.M('GREATER_THAN', t.M('ABSOLUTE', z), .955), c, (.90, .89, .85)); m.node_tree.links.new(c, b.inputs['Base Color']); n0 = set(bpy.data.objects)
    grid('ball', lambda u, v: (lambda g, e, k: (k * math.cos(e) * math.cos(g), k * math.cos(e) * math.sin(g), k * math.sin(e)))(2 * math.pi * u, math.pi * (v - .5), 1 - .012 * max(0, 1 - abs((u * 6 + .5) % 1 - .5) * 14)), 192, 64, m); ball((0, 0, .995), .05, mat('val', (.8, .8, .78), .3)); place(n0, Matrix.Translation((0, 0, 1)) @ R_(24, 'X') @ R_(-20, 'Y') @ R_(-62, 'Z')); camera((0, -9, 2.6), 118, -10.5)
def ob_surf():   # 衝浪板，斜插在沙裡
    dune(1.5, 1.0, .22); m = mat('board', (.9, .88, .82), .12, Coat_Weight=1, Coat_Roughness=.03); t = NT(m.node_tree); x, y, z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object']); c = (.90, .87, .79); ax = t.M('ABSOLUTE', x)
    c = t.MX(t.M('MULTIPLY', t.M('GREATER_THAN', ax, .10), t.M('LESS_THAN', ax, .17)), c, (.02, .30, .33)); c = t.MX(t.M('LESS_THAN', ax, .018), c, (.30, .15, .06)); s2 = t.M('ADD', z, t.M('MULTIPLY', x, .55))
    for lo, hi, q in ((.62, .86, (.88, .16, .07)), (.92, 1.04, (.95, .52, .06))): c = t.MX(t.M('MULTIPLY', t.M('GREATER_THAN', s2, lo), t.M('LESS_THAN', s2, hi)), c, q)
    m.node_tree.links.new(c, m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); W_ = lambda v: .47 * max(0, math.sin(math.pi * v ** .86)) ** .62; n0 = set(bpy.data.objects)
    grid('b', lambda u, v: (W_(v) * math.cos(2 * math.pi * u), .075 * math.sin(2 * math.pi * u) * min(1, W_(v) * 5) + .12 * (v - .45) ** 2, -1.9 + 3.8 * v), 64, 120, m)
    place(n0, Matrix.Translation((0, 0, 1.92)) @ R_(-9, 'Y') @ R_(-8, 'X') @ R_(-14, 'Z')); camera((0, -11, 2.4), 80, -2.6)
def ob_pop():   # 冰棒
    m = mat('pop', (.9, .3, .3), .28, Coat_Weight=.8, Coat_Roughness=.08, Transmission_Weight=.15, Subsurface_Weight=.35); t = NT(m.node_tree); x, y, z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object']); w = t.M('ADD', z, t.M('MULTIPLY', t.noise(t.nd('ShaderNodeTexCoord').outputs['Object'], 3, 3, .6), .16)); c = t.MX(t.M('GREATER_THAN', w, .42), (.96, .62, .12), (.93, .17, .16)); c = t.MX(t.M('LESS_THAN', w, -.28), c, (.90, .86, .74)); m.node_tree.links.new(c, m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); m.node_tree.links.new(t.bump(t.noise(t.nd('ShaderNodeTexCoord').outputs['Object'], 18, 4, .6), .25, .02), m.node_tree.nodes['Principled BSDF'].inputs['Normal']); n0 = set(bpy.data.objects)
    def body(u, v):   # 圓角的長方塊，上端是圓的；兩道直溝
        g = 2 * math.pi * u; e = lambda q, p: math.copysign(abs(q) ** p, q); hz = -1 + 2.15 * v; r = .62 * (1 if hz < .5 else math.sqrt(max(0, 1 - ((hz - .5) / .65) ** 2))) * min(1, (v * 12) ** .4 if v > 0 else 0); X = r * e(math.cos(g), .45); dp = .05 * sum(math.exp(-((X - q) / .07) ** 2) for q in (-.22, .22)) * max(0, min(1, (.35 - hz) * 3)); return X, (.24 * min(1, r * 2.2) - dp) * e(math.sin(g), .6), hz
    grid('p', body, 160, 110, m); wd = mat('stk', (.72, .52, .30), .6); vs, fs = [], []; box(0, 0, .20, .07, -1.9, -.9, vs, fs); mesh('st', vs, fs, wd); [ball((0, 0, 0), .001, wd)]
    place(n0, Matrix.Translation((0, 0, 1.9)) @ R_(14, 'Y') @ R_(-22, 'Z')); camera((0, -9, 1.75), 74, 0)
def ob_shades():   # 太陽眼鏡
    ground(catch=True); fr = mat('sf', (.015, .012, .012), .12, Coat_Weight=1); gl = mat('sg', (.03, .012, .03), .03, Specular_IOR_Level=1, Coat_Weight=1); gd = mat('gd', (.75, .52, .20), .2, Metallic=1); n0 = set(bpy.data.objects)
    out = lambda g, s: (s * .60 + s * .50 * math.copysign(abs(math.cos(g)) ** .72, math.cos(g)) * (1 + .08 * math.sin(g)), -.02 + .10 * abs(s * .6) ** 2, .40 * math.copysign(abs(math.sin(g)) ** .8, math.sin(g)))
    for s in (-1, 1):
        P = [out(2 * math.pi * i / 72, s) for i in range(73)]; tube('r', P, .062, fr); grid('l', lambda u, v, s=s: (lambda p: (s * .6 + (p[0] - s * .6) * v, p[1] - .05 * (1 - v * v), p[2] * v))(out(2 * math.pi * u, s)), 72, 12, gl); tube('t', [(s * 1.10, .02, .20), (s * 1.16, .10, .20), (s * 1.17, .9, .18), (s * 1.14, 1.5, .10), (s * 1.10, 1.95, -.12)], [.055, .055, .045, .045, .05], fr); ball((s * 1.03, -.06, .22), .028, gd)
    tube('br', [(-.16, -.02, .12), (-.06, -.05, .17), (.06, -.05, .17), (.16, -.02, .12)], .05, fr); place(n0, Matrix.Translation((0, 0, .50)) @ R_(-7, 'X') @ R_(-20, 'Z')); camera((.12, -9, 2.4), 106, -11.5)
def ob_flamingo():   # 紅鶴泳圈
    sea(-6, scale=.12, wind=3) if E('WATER') else ground(catch=True); pk = mat('pk', (.90, .20, .30), .16, Coat_Weight=1, Coat_Roughness=.04, Subsurface_Weight=.2); wh = mat('fw', (.92, .90, .86), .2, Coat_Weight=.6); bk = mat('fb', (.012, .012, .014), .15, Coat_Weight=1); n0 = set(bpy.data.objects)
    grid('ring', lambda u, v: ((1.05 + .40 * math.cos(2 * math.pi * v)) * math.cos(2 * math.pi * u), (1.05 + .40 * math.cos(2 * math.pi * v)) * math.sin(2 * math.pi * u), .40 + .40 * math.sin(2 * math.pi * v)), 120, 40, pk); P = [(1.0, 0, .55), (1.32, 0, 1.0), (1.42, 0, 1.5), (1.22, 0, 2.0), (1.12, 0, 2.35), (1.24, 0, 2.66), (1.52, 0, 2.80)]
    q = [tuple(sum(c * p[k] for c, p in zip(((1 - f) ** 2 / 2, .5 + f * (1 - f), f * f / 2), (P[i], P[i + 1], P[i + 2]))) for k in range(3)) for i in range(len(P) - 2) for f in [j / 8 for j in range(8)]]; tube('nk', q, [.33 - .16 * min(1, i / 26) for i in range(len(q))], pk, 28); ball((1.52, 0, 2.72), .27, pk); tube('b1', [(1.70, 0, 2.68), (1.90, 0, 2.62), (2.02, 0, 2.50)], [.17, .13, .10], wh); tube('b2', [(2.0, 0, 2.53), (2.10, 0, 2.38), (2.10, 0, 2.20)], [.105, .08, .015], bk)
    for s in (-1, 1): ball((1.60, s * .235, 2.80), .045, bk); grid('w', lambda u, v, s=s: (-.15 - 1.0 * u, s * (1.36 + .12 * math.sin(math.pi * u) + .10 * math.cos(math.pi * v)), .52 + .62 * u * v + .22 * math.sin(math.pi * u) * (v - .2)), 30, 16, pk)
    tube('tl', [(-1.25, 0, .6), (-1.6, 0, .95), (-1.72, 0, 1.25)], [.22, .17, .03], pk); place(n0, R_(-28, 'Z')); camera((.12, -12, 3.6), 92, -10.6)
def ob_sun():   # 小太陽（貼紙）：霧面金色的球與一圈光芒
    g = mat('su', (.98, .62, .10), .25, Coat_Weight=.9, Coat_Roughness=.06, Subsurface_Weight=.3); h_ = mat('sr', (.98, .40, .06), .28, Coat_Weight=.8); g.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, .45, .05, 1); g.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .25; n0 = set(bpy.data.objects); ball((0, 0, 0), 1, g)
    for i in range(12): a = 2 * math.pi * i / 12; L = 1.78 if i % 2 else 1.95; tube('ry', [(q * math.cos(a), 0, q * math.sin(a)) for q in (1.16, 1.3, 1.6, L)], [.13, .16, .10, .02], h_)
    place(n0, Matrix.Translation((0, 0, 2)) @ R_(12, 'X') @ R_(-16, 'Z')); camera((0, -11, 2), 92, 0)
def ob_corner(): palm(1.6, 0, 6.2, -2.4, 61, 0, .95); camera((-1.0, -13, 3.2), 46, 8)


def flat(w, px=None):   # 正前方、沒有透視（垂飾要左右接得起來）
    camera((w / 2, -30, 0), 50, 0); c = S.camera.data; c.type = 'ORTHO'; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = w
def dark(): S.world = bpy.data.worlds.new('k'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1); S.render.film_transparent = False; S.view_settings.exposure = 0
def ob_season():   # 節日佈景：頁首下緣那排垂飾，一段 12 × 2.8（＝120 × 28 像素），左右接得起來。KIND=xmas|newyear|lunar
    kind = E('KIND', 'newyear'); top = 1.4; R = random.Random(5); sag = lambda x: top - .22 - .95 * (1 - (2 * ((x % 6) / 6) - 1) ** 2); X = [k * 12 for k in (-1, 0, 1)]
    wire = mat('wire', (.10, .075, .045) if kind != 'xmas' else (.03, .07, .035), .45, Metallic=.2)
    tube('wire', [(x / 8, 0, sag(x / 8)) for x in range(-96, 193)], .045, wire, 10); gold = mat('gd', (.83, .58, .22), .22, Metallic=1)
    if kind == 'xmas':
        C = [(1, .62, .22), (1, .80, .52), (1, .45, .28)]; gl = [mat('gl%d' % i, tuple(.35 + .65 * v for v in c), .02, Transmission_Weight=.55, Coat_Weight=1) for i, c in enumerate(C)]
        for m, c in zip(gl, C): b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = 1.5
        for x0 in X:
            for i, x in enumerate((.8, 2.0, 3.3, 4.7, 7.3, 8.7, 10.0, 11.2)):
                z = sag(x); rod((x0 + x, 0, z + .02), (x0 + x, 0, z - .24), .11, gold, 20); ball((x0 + x, 0, z - .56), .25, gl[i % 3], (1, 1, 1.38)); l = bpy.data.lights.new('b', 'POINT'); l.energy = 6; l.color = C[i % 3]; l.shadow_soft_size = .3; o = bpy.data.objects.new('b', l); S.collection.objects.link(o); o.location = (x0 + x, -.7, z - .6)
            P = [(math.sin(math.pi * k / 5) * (.52 if k % 2 == 0 else .22), math.cos(math.pi * k / 5) * (.52 if k % 2 == 0 else .22)) for k in range(10)]; vs = [(x0 + 6 + a, 0, sag(6) - .52 + b) for a, b in P] + [(x0 + 6, -.20, sag(6) - .52), (x0 + 6, .20, sag(6) - .52)]; mesh('star', vs, [(k, (k + 1) % 10, 10) for k in range(10)] + [((k + 1) % 10, k, 11) for k in range(10)], gold)
    elif kind == 'newyear':   # 三角旗：布，有一點飄起來的皺褶、上緣收邊
        C = [(.80, .53, .18), (.86, .80, .68), (.62, .06, .16), (.90, .42, .34), (.02, .27, .30), (.86, .80, .68)]; ms = [cloth('f%d' % i, c, .35, .55) for i, c in enumerate(C)]
        for x0 in X:
            for i in range(6):
                a, b, q = i * 2 + .16, i * 2 + 1.84, R.uniform(0, 6) if x0 == X[0] else PH[i]
                if x0 == X[0]: globals().setdefault('PH', []).append(q)
                grid('flag', lambda u, v: (x0 + (a + b) / 2 + (u - .5) * (b - a) * (1 - v), -.10 * math.sin(math.pi * v) + .10 * v * math.sin(u * 8 + q) + .05 * math.sin(v * 5 + q), (sag(a) + (sag(b) - sag(a)) * u) * (1 - v) + (sag((a + b) / 2) - 1.62) * v), 24, 24, ms[i])
                tube('hem', [(x0 + a + (b - a) * k / 12, -.03, sag(a + (b - a) * k / 12) - .02) for k in range(13)], .075, ms[i], 10)
    else:   # 紅燈籠：紙面透著裡面的光，金蓋與流蘇
        red = mat('lr', (.72, .025, .02), .5, Subsurface_Weight=.2); b = red.node_tree.nodes['Principled BSDF']; t = NT(red.node_tree); z = t.xyz(t.nd('ShaderNodeTexCoord').outputs['Object'])[2]; b.inputs['Emission Color'].default_value = (1, .13, .03, 1); red.node_tree.links.new(t.rng(t.M('ABSOLUTE', z), .55, 0, .15, 1.6), b.inputs['Emission Strength']); tas = mat('tas', (.80, .42, .08), .6); pk = cloth('pl', (.95, .55, .62), .4)
        for x0 in X:
            for x in (3, 9):
                z0 = sag(x) - 1.0 + .16; o = grid('ln', lambda u, v: (lambda g, e: (.70 * math.cos(e) * (1 - .05 * abs(math.sin(8 * g))) * math.cos(g), .70 * math.cos(e) * (1 - .05 * abs(math.sin(8 * g))) * math.sin(g), .52 * math.sin(e)))(2 * math.pi * u, (v - .5) * math.pi * .86), 128, 32, red); o.location = (x0 + x, 0, z0)
                rod((x0 + x, 0, z0 + .48), (x0 + x, 0, z0 + .62), .32, gold, 32); rod((x0 + x, 0, z0 - .48), (x0 + x, 0, z0 - .62), .32, gold, 32); rod((x0 + x, 0, z0 + .6), (x0 + x, 0, sag(x)), .03, gold)
                for k in range(7): rod((x0 + x + (k - 3) * .035, .02 * (k % 2), z0 - .6), (x0 + x + (k - 3) * .055, 0, z0 - 1.08), .022, tas, 6)
            for x in (.05, 6, 11.95) if False else (0, 6):
                for k in range(5): a = 2 * math.pi * k / 5 + .3; ball((x0 + x + .21 * math.cos(a), 0, sag(x) - .12 + .21 * math.sin(a)), .20, pk, (1, .35, 1))
                ball((x0 + x, -.10, sag(x) - .12), .085, gold)
    flat(12)
def ob_clear():   # 今天要打清空了：收工海灘（FMT=w）。傘和躺椅在左邊，右邊是椰子樹，中間空出來放吉祥物
    sc_palms(); n0 = set(bpy.data.objects); parasol(); place(n0, Matrix.Translation((-4.1, 6.2, .25)) @ R_(18, 'Z') @ Matrix.Scale(.8, 4)); citystage(2); camera((0, -6, 2.3), 30, -3)
def ob_flame():   # 連續紀錄的小火焰：一團會發光的氣體，雜訊往上流；FR 第幾格
    dark(); fr = int(E('FR', '0')); bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, 1)); o = bpy.context.object; o.scale = (.9, .9, 1.05); bpy.ops.object.transform_apply(location=True, scale=True); m = bpy.data.materials.new('fire'); m.use_nodes = True; m.node_tree.nodes.clear(); t = NT(m.node_tree); L_ = m.node_tree.links; M = t.M
    p = t.nd('ShaderNodeTexCoord').outputs['Object']; x, y, z = t.xyz(p)[:3]; mp = t.nd('ShaderNodeMapping'); L_.new(p, mp.inputs[0]); mp.inputs['Location'].default_value = (3, 1, -fr * .13); mp.inputs['Scale'].default_value = (1, 1, .62)
    n1, n2 = t.noise(mp.outputs[0], 1.5, 3, .5), t.noise(mp.outputs[0], 3.6, 4, .55); w = M('ADD', M('MULTIPLY', M('SUBTRACT', n1, .5), 1.5), M('MULTIPLY', M('SUBTRACT', n2, .5), .55)); q = M('MULTIPLY', w, M('MULTIPLY', z, .85)); X_ = M('ADD', x, q)
    zz = M('MAXIMUM', M('SUBTRACT', z, .06), .0001); rad = M('MULTIPLY', M('POWER', zz, .42), M('POWER', M('MAXIMUM', M('SUBTRACT', 1.0, M('DIVIDE', zz, 1.85)), 0), 1.05)); r = M('DIVIDE', M('SQRT', M('ADD', M('MULTIPLY', X_, X_), M('MULTIPLY', y, y))), M('MAXIMUM', M('MULTIPLY', rad, .98), .0001))
    d = M('MULTIPLY', M('SUBTRACT', 1.0, r), 3.2, clamp=True); hot = M('SUBTRACT', M('MULTIPLY', M('SUBTRACT', 1.0, r), 1.7), M('MULTIPLY', z, .42)); ra = t.nd('ShaderNodeValToRGB'); e = ra.color_ramp.elements; e[0].position = 0; e[0].color = (1, .06, .004, 1); e[1].position = .85; e[1].color = (1, .72, .28, 1); a = e.new(.38); a.color = (1, .25, .02, 1); t.put(hot, ra.inputs[0])
    v = t.nd('ShaderNodeEmission'); L_.new(ra.outputs[0], v.inputs[0]); L_.new(M('MULTIPLY', d, M('ADD', 1.3, M('MULTIPLY', M('MAXIMUM', hot, 0), 5))), v.inputs[1]); out = t.nd('ShaderNodeOutputMaterial'); L_.new(v.outputs[0], out.inputs['Volume']); o.data.materials.append(m); S.cycles.volume_step_rate = .3
    camera((0, -12, 1.0), 185 * .9, 0)


if E('LIGHTAZ'): AZ = math.radians(float(E('LIGHTAZ'))); SD = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))   # 貼紙：光從前面來
S.render.film_transparent = E('BG', '') == ''; world()
if 'moon' in bpy.data.materials: [setattr(o, 'visible_camera', False) for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'moon']
exec(E('RUN')) if E('RUN') else globals()['ob_' + OB]() if 'ob_' + OB in globals() else ob_car(*OB.split('-'))
S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = E('PNG', '/tmp/cg/ob.png'); t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', OB, TOD, round(time.time() - t, 1))
