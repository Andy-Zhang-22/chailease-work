"""
公司卡片的行業小場景（使用者 2026/12/28 要的「工廠、倉庫、工地、店面」）：一小塊地上的真實比例模型，透明底。
OUT=資料夾 ONLY=factory,site SPP=64 SIZE=640x480 python trades.py
"""
import os, sys, math, random
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'icons.py'), encoding='utf8').read().split('def studio(n):')[0])
R = random.Random(4)
CONC, STEEL, DIRT, ASPH, ROOF = '#b9b4ab', '#8f98a3', '#a98660', '#5c5e66', '#6f7f92'
_k = {}


def P(c, ro=.8, metal=0., bump=0., scale=8., rib=0., em=0., vary=.25):   # 建材：深淺不勻、顆粒、浪板的直紋
    k = (c, ro, metal, bump, scale, rib, em, vary)
    if k in _k: return _k[k]
    m = bpy.data.materials.new('p'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = metal; tc = t.nodes.new('ShaderNodeTexCoord').outputs['Object']; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .65; t.links.new(tc, n.inputs['Vector'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - vary; r.inputs[4].default_value = 1 + vary * .6; t.links.new(n.outputs[0], r.inputs[0]); x = t.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs[0].default_value = lin(c); t.links.new(r.outputs[0], x.inputs['Scale']); t.links.new(x.outputs[0], b.inputs['Base Color'])
    if bump or rib:
        h = n.outputs[0]
        if rib: s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(tc, s.inputs[0]); a = t.nodes.new('ShaderNodeMath'); a.operation = 'ADD'; t.links.new(s.outputs[0], a.inputs[0]); t.links.new(s.outputs[1], a.inputs[1]); q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = rib; t.links.new(a.outputs[0], q.inputs[0]); w = t.nodes.new('ShaderNodeMath'); w.operation = 'SINE'; t.links.new(q.outputs[0], w.inputs[0]); h = w.outputs[0]
        u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .5 if rib else bump; u.inputs['Distance'].default_value = .012 if rib else .03; t.links.new(h, u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    if em: b.inputs['Emission Color'].default_value = (*lin(c), 1); b.inputs['Emission Strength'].default_value = em
    _k[k] = m; return m


def base(top, a=5.2, b=3.6):   # 一小塊地：上面是地面、側面看得到土
    box(0, 0, -.16, a, b, .30, P(DIRT, .95, bump=.6, scale=5), .06); box(0, 0, .0, a, b, .06, top, .02)


def shape(vs, fs, m):
    me = bpy.data.meshes.new('q'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('q', me); S.collection.objects.link(o); me.materials.append(m); return o


def tree(x, y, h=.62):   # 樹：一片一片的葉子
    cyl(x, y, h * .3, .022, h * .62, P('#5d4632'), 'z', 0, r2=.014); m = P('#4c7a30', .7, scale=5, vary=.5); vs, fs = [], []; Q = random.Random(int(x * 100 + y * 1000))
    for i in range(2600):
        d = Vector((Q.gauss(0, 1), Q.gauss(0, 1), Q.gauss(0, 1))).normalized(); k = .55 + .45 * Q.random() ** .4; c = Vector((x, y, h * .78)) + Vector((d.x * h * .34, d.y * h * .34, d.z * h * .40)) * k * (1 + .28 * math.sin(d.x * 5 + d.z * 4 + x * 9) * math.cos(d.y * 5)); u = Vector((Q.gauss(0, 1), Q.gauss(0, 1), Q.gauss(0, 1))).normalized() * .020; v = u.cross(d).normalized() * .012; n = len(vs); vs += [tuple(c - u), tuple(c + v), tuple(c + u), tuple(c - v)]; fs.append((n, n + 1, n + 2, n + 3))
    shape(vs, fs, m)


def truck(x, y, rz, c='#2f6db5', bed='box'):
    n0 = set(bpy.data.objects); dk = P('#23252b', .6); gl = M('#1b2a3a', .08); box(0, 0, .15, 1.25, .36, .05, dk, .01)
    box(.50, 0, .36, .30, .40, .36, M(c, .3), .05); box(.60, 0, .43, .13, .37, .15, gl, .02); box(.657, 0, .27, .02, .34, .10, dk, .005)
    if bed == 'box': box(-.16, 0, .46, .94, .42, .52, P('#eceae4', .5, rib=60, vary=.08), .015)
    else:
        for sy in (-.2, .2): box(-.16, sy, .33, .92, .025, .22, M(c, .4), .008)
        box(-.62, 0, .33, .025, .42, .22, M(c, .4), .008); box(-.16, 0, .22, .92, .40, .03, dk, .005); ball(-.16, 0, .30, .2, P(DIRT, .95, bump=.8, scale=12), (2.0, .92, .85))
    for wx in (.46, -.32, -.52):
        for sy in (-.19, .19): cyl(wx, sy, .10, .10, .07, P('#17181c', .8), 'y', .015); cyl(wx, sy * 1.17, .10, .05, .02, M('#c9ced8', .3, 1.), 'y', .005)
    e = bpy.data.objects.new('e', None); S.collection.objects.link(e)
    for o in set(bpy.data.objects) - n0 - {e}: o.parent = e
    e.location = (x, y, .03); e.rotation_euler = (0, 0, rz)


def win(x, y, z, w, h, n, warm=.7, ax='x'):   # 一排窗：有框，幾扇亮著
    for i in range(n):
        u = (i - (n - 1) / 2) * w * 1.18; q = (x + u, y, z) if ax == 'x' else (x, y + u, z); s = (w, .03, h) if ax == 'x' else (.03, w, h); box(*q, *[v * k for v, k in zip(s, (1.14, 1, 1.18) if ax == 'x' else (1, 1.14, 1.18))], M('#eef0f2', .5), .004)
        g = M('#ffd48a', .2, em=warm) if (i * 7 + int(z * 10)) % 5 < 2 else M('#2b4a63', .06); d = -.012; box(*((q[0], q[1] + d, q[2]) if ax == 'x' else (q[0] - d, q[1], q[2])), *s, g, .002)


def factory():   # 工廠：鋸齒天窗廠房、辦公棟、煙囪與槽、卸貨口停一輛貨車
    base(P(ASPH, .9, bump=.4, scale=16)); wall = P('#dcd8ce', .7, rib=70, vary=.12); W0, D = 3.0, 1.7; x0, y0 = -.75, .55
    box(x0, y0, .55, W0, D, 1.05, wall, .01); box(x0, y0 - D / 2 - .004, .13, W0 + .02, .02, .20, P('#3f6f9e', .6), .004)
    n = 4; s = W0 / n
    for i in range(n):   # 鋸齒屋頂：朝左的一面是玻璃
        a = x0 - W0 / 2 + i * s; v = [(a, y0 - D / 2, 1.07), (a + s, y0 - D / 2, 1.07), (a, y0 - D / 2, 1.50), (a, y0 + D / 2, 1.07), (a + s, y0 + D / 2, 1.07), (a, y0 + D / 2, 1.50)]
        shape(v, [(0, 1, 2), (3, 5, 4)], wall); shape(v, [(1, 4, 5, 2)], P('#7d8fa3', .45, .5, rib=60)); shape([(p[0] - .004, p[1], p[2]) for p in v], [(0, 2, 5, 3)], M('#9fd0e8', .1, em=.25))
    win(x0 + .35, y0 - D / 2 - .01, .78, .26, .22, 6)
    for i in (0, 1): box(x0 - .95 + i * .62, y0 - D / 2 - .012, .30, .46, .03, .52, P('#8b96a4', .5, .4, rib=0), .004); [box(x0 - .95 + i * .62, y0 - D / 2 - .032, .08 + q * .085, .46, .012, .012, M('#5f6873', .5), .001) for q in range(6)]; box(x0 - .95 + i * .62, y0 - D / 2 - .11, .62, .56, .22, .03, M('#e0662c', .5), .004)
    box(1.55, .72, .72, 1.1, 1.2, 1.40, P('#f1ede4', .75, vary=.08), .015); box(1.55, .72, 1.45, 1.16, 1.26, .06, P(CONC, .8), .01); [win(1.55, .115, z, .26, .24, 3) for z in (.55, .92, 1.24)]; box(1.55, .10, .20, .34, .04, .34, M('#23394f', .08), .004); box(1.55, .0, .40, .5, .26, .03, M('#3f6f9e', .4), .004); [win(2.115, .72, z, .26, .24, 3, ax='y') for z in (.55, .92, 1.24)]
    for x, h in ((-1.95, 2.5), (-1.6, 2.15)): cyl(x, 1.55, h / 2, .11, h, P('#c9c4ba', .7, vary=.2), 'z', .01, .085); cyl(x, 1.55, h - .16, .094, .14, M('#d8402f', .5), 'z', .002, .092); cyl(x, 1.55, h - .42, .099, .12, M('#d8402f', .5), 'z', .002, .097)
    for x in (.55, .98): cyl(x, 1.45, .98, .19, 1.5, P('#d5d9de', .35, .7, vary=.1), 'z', .02); ball(x, 1.45, 1.73, .19, P('#d5d9de', .35, .7, vary=.1), (1, 1, .45))
    tube([(.55, 1.40, 1.25), (.30, 1.35, 1.32), (.05, 1.30, 1.36)], .03, M('#b9c0c8', .3, .9)); truck(-1.25, -.95, .10); [tree(x, y) for x, y in ((2.32, -.55), (2.35, -1.2), (.55, -1.45), (-2.35, -1.45))]
    for i in range(5): box(.35 + i * .33, -.62, .035, .014, .46, .006, M('#f2efe6', .6), .001)


def site():   # 工地：RC 結構蓋到一半、鷹架、塔吊、怪手、砂石車
    base(P('#b08c62', .95, bump=1., scale=7, vary=.4)); cn = P(CONC, .85, bump=.25, scale=10); X, Y = (-1.75, -.95, -.15, .65), (-.05, .65, 1.35); F = 4; H = .52
    for f in range(F):
        z = .04 + f * H; box(-.55, .65, z + H - .03, 2.75, 1.72, .07, cn, .008) if f < 3 else None
        for i, x in enumerate(X):
            for y in Y:
                if f == 3: [cyl(x + dx, y + dy, z + .12, .008, .26, M('#7a4a34', .7, .4), 'z', 0, n=8) for dx in (-.035, .035) for dy in (-.035, .035)]; continue
                box(x, y, z + H / 2, .12, .12, H, cn, .006)
    for i in range(3): box(X[i] + .4, 1.40, .04 + H * 1.5, .70, .06, H * .9, P('#b5563c', .9, bump=.4, scale=20), .002)
    box(-1.35, 1.40, .04 + H * .5, .70, .06, H * .9, P('#b5563c', .9), .002); po = M('#e9b52a', .4, .5)
    for i in range(8): cyl(-1.92 + i * .392, -.36, .86, .012, 1.68, po, 'z', 0, n=10); cyl(-1.92 + i * .392, -.22, .86, .012, 1.68, po, 'z', 0, n=10)
    for q in range(1, 5):
        z = q * .40; [cyl(-.55, y, z, .010, 2.78, po, 'x', 0, n=8) for y in (-.36, -.22)]; box(-.55, -.29, z - .02, 2.76, .13, .018, P('#a87b4a', .8), .002)
    for i in range(0, 7, 2): tube([(-1.92 + i * .392, -.365, .46 * 1), (-1.53 + i * .392, -.365, .82)], .008, po, smooth=False)
    shape([(-1.92, -.375, .80), (.0, -.375, .80), (.0, -.375, 1.58), (-1.92, -.375, 1.58)], [(0, 1, 2, 3)], (lambda m: (setattr(m.node_tree.nodes['Principled BSDF'].inputs['Alpha'], 'default_value', .55), m)[1])(P('#3f9a63', .9, vary=.15, scale=6)))
    ye = M('#f0a81c', .4); cx, cy, ch = 1.35, 1.25, 3.15   # 塔吊：桁架一根一根
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): cyl(cx + a * .09, cy + b * .09, ch / 2, .014, ch, ye, 'z', 0, n=8)
    for i in range(13):
        z = .1 + i * .235; s = 1 if i % 2 else -1
        for y in (-.09, .09): tube([(cx - .09 * s, cy + y, z), (cx + .09 * s, cy + y, z + .235)], .008, ye, smooth=False)
        for x in (-.09, .09): tube([(cx + x, cy - .09 * s, z), (cx + x, cy + .09 * s, z + .235)], .008, ye, smooth=False)
    a0, a1 = cx + .85, cx - 2.75; z = ch + .05; box(cx + .02, cy - .16, ch - .08, .2, .16, .22, M('#eef0f2', .3), .02)
    for y in (-.07, .07): tube([(a0, cy + y, z), (a1, cy + y, z)], .012, ye, smooth=False)
    tube([(cx + .1, cy, z + .2), (a1 + .1, cy, z + .13)], .012, ye, smooth=False)
    for i in range(22): x = cx - .1 - i * .122; [tube([(x, cy + y, z), (x - .061, cy, z + .19 - .003 * i), (x - .122, cy + y, z)], .006, ye, smooth=False) for y in (-.07, .07)]
    tube([(cx, cy, z), (cx, cy, z + .62)], .022, ye, smooth=False); [tube([(cx, cy, z + .6), (x, cy, z + .12)], .006, M('#3a3d45', .5), smooth=False) for x in (a0 - .05, cx - 1.2, cx - 2.2)]; box(cx + .72, cy, z - .08, .26, .2, .3, cn, .01)
    hx = cx - 1.75; tube([(hx, cy, z), (hx, cy, 2.18)], .006, M('#3a3d45', .5), smooth=False); box(hx, cy, 2.06, .5, .07, .05, M('#c65a2e', .5, .3), .004); box(hx, cy, 2.13, .5, .07, .05, M('#c65a2e', .5, .3), .004)
    ox, oy = 1.55, -.45; dk = P('#26282e', .7)   # 怪手
    for y in (-.17, .17): box(ox, oy + y, .11, .66, .13, .16, dk, .07)
    box(ox + .02, oy, .32, .56, .40, .20, ye, .04); box(ox - .10, oy - .10, .52, .24, .20, .26, M('#1d2c3b', .08), .03); box(ox + .20, oy + .02, .46, .22, .34, .12, ye, .03)
    tube([(ox - .20, oy + .10, .40), (ox - .52, oy + .10, .86), (ox - .86, oy + .10, .78)], .045, ye); tube([(ox - .84, oy + .10, .80), (ox - 1.02, oy + .10, .34)], .034, ye, smooth=False); box(ox - 1.0, oy + .10, .24, .17, .22, .18, dk, .04, rot=.5)
    ball(.42, -.62, .02, .34, P('#9c7a50', .95, bump=1., scale=9, vary=.4), (1.1, .9, .75)); truck(-1.35, -1.12, .05, '#d8d2c4', 'dump')
    for i in range(6): tube([(-.15 + .0, -1.35 + i * .045, .075), (.95, -1.35 + i * .045, .075)], .018, M('#8a5a3f', .6, .6), smooth=False)


def office():   # 看不出行業的：一棟辦公大樓
    base(P('#c9c3b6', .85, bump=.2, scale=14)); box(0, -1.42, .035, 5.1, .62, .012, P(ASPH, .9, bump=.4, scale=16), .002)
    for x, y, w, d, n in ((-.55, .45, 1.7, 1.5, 9), (.95, .62, 1.2, 1.15, 5)):
        fr = P('#e9e4d8', .7, vary=.08); H = .34; box(x, y, .30, w - .12, d - .12, .52, M('#33526b', .06), .005)
        for f in range(n):
            z = .56 + f * H; box(x, y, z, w, d, .075, fr, .006); box(x, y, z + H / 2, w - .08, d - .08, H - .05, M('#5c89a8', .05, .35), .002)
            for i in range(int(w / .28) + 1): box(x - w / 2 + .03 + i * (w - .06) / int(w / .28), y - d / 2 + .02, z + H / 2, .028, .05, H, fr, .002)
            for i in range(int(d / .28) + 1): box(x + w / 2 - .02, y - d / 2 + .03 + i * (d - .06) / int(d / .28), z + H / 2, .05, .028, H, fr, .002)
            for i in range(5):
                if (i * 5 + f * 3 + n) % 7 < 2: box(x - w / 2 + .17 + i * (w - .06) / int(w / .28), y - d / 2 + .036, z + H / 2, .22, .01, H - .1, M('#ffd9a0', .3, em=.6), .002)
        z = .56 + n * H; box(x, y, z, w + .04, d + .04, .10, fr, .008); box(x + .2, y + .1, z + .16, .42, .36, .24, P(CONC, .8), .01); cyl(x - .35, y + .2, z + .17, .14, .26, P('#cfd4da', .35, .7), 'z', .02)
    box(-.55, -.42, .50, .9, .42, .05, P('#e9e4d8', .6), .01); [cyl(x, -.56, .25, .025, .46, M('#c9ced8', .3, 1.), 'z', .003) for x in (-.93, -.17)]; box(-.55, -.33, .24, .5, .03, .40, M('#ffe0b0', .2, em=.5), .004)
    [tree(x, y) for x, y in ((-2.2, -.6), (-1.75, .9), (.45, -.65), (1.25, -.65), (2.05, -.6), (2.15, .9))]; [box(x, -.72, .06, .9, .22, .08, P('#5f8a3c', .95, bump=1., scale=22, vary=.4), .02) for x in (-1.75, .95)]


def warehouse():   # 物流倉庫：大跨距鐵皮倉、一排卸貨門、兩輛貨車、棧板紙箱、堆高機
    base(P(ASPH, .9, bump=.4, scale=16)); wall = P('#e6e3dc', .65, rib=70, vary=.08); x0, y0, W0, D = -.1, .72, 4.3, 1.75; bl = M('#2c6fa8', .5); y1 = y0 - D / 2
    box(x0, y0, .62, W0, D, 1.18, wall, .01); v = [(x0 - W0 / 2 - .06, y1 - .08, 1.20), (x0 + W0 / 2 + .06, y1 - .08, 1.20), (x0 + W0 / 2 + .06, y0, 1.52), (x0 - W0 / 2 - .06, y0, 1.52), (x0 + W0 / 2 + .06, y0 + D / 2 + .08, 1.20), (x0 - W0 / 2 - .06, y0 + D / 2 + .08, 1.20)]
    shape(v, [(0, 1, 2, 3), (3, 2, 4, 5)], P('#8fa3b8', .4, .5, rib=50)); shape([(p[0] * .985, p[1], p[2] - .012) for p in v], [(1, 4, 2), (0, 3, 5)], wall); box(x0, y1 - .01, 1.10, W0 + .02, .03, .16, bl, .004)
    for i in range(5):
        x = x0 - 1.72 + i * .86; box(x, y1 - .012, .42, .60, .03, .70, P('#a9b2bc', .5, .4), .004); [box(x, y1 - .03, .12 + q * .085, .58, .012, .010, M('#6d7681', .5), .001) for q in range(8)]; box(x, y1 - .05, .12, .66, .08, .12, P('#2a2c32', .8), .01); box(x, y1 - .14, .84, .70, .30, .03, bl, .004)
        [box(x + s * .36, y1 - .55, .034, .014, .8, .006, M('#f3d23a', .6), .001) for s in (-1, 1)]
    for i in (0, 1, 2): box(x0 - 1.2 + i * 1.2, y0 - .45, 1.375, .5, .5, .02, M('#bfe0ef', .1, em=.2), .002, rot=0)
    truck(-1.82, -.78, -math.pi / 2 + .0, '#d8482f'); truck(-.10, -.78, -math.pi / 2, '#2f6db5')
    bx = P('#c08d56', .85, vary=.2)
    for x, y, h in ((.95, -.75, 3), (1.40, -.72, 2), (1.18, -1.15, 1)):
        box(x, y, .06, .36, .36, .05, P('#9a7446', .9), .004)
        for a in range(h): [box(x + dx, y + dy, .165 + a * .16, .165, .165, .15, bx, .004) for dx in (-.088, .088) for dy in (-.088, .088)]
    fx, fy = 2.05, -.80; ye = M('#f0a81c', .4); box(fx, fy, .20, .42, .28, .20, ye, .03); box(fx + .12, fy, .36, .14, .26, .14, P('#2a2c32', .7), .02); [tube([(fx - .16, fy + s, .28), (fx - .12, fy + s, .62), (fx + .14, fy + s, .62), (fx + .18, fy + s, .30)], .012, P('#2a2c32', .6), smooth=False) for s in (-.12, .12)]; [box(fx - .25, fy + s, .40, .03, .03, .72, P('#33363d', .5, .5), .003) for s in (-.10, .10)]; [box(fx - .40, fy + s, .09, .30, .05, .02, P('#8b919b', .4, .8), .002) for s in (-.08, .08)]; [cyl(fx + a, fy + s, .10, .08, .06, P('#17181c', .8), 'y', .01) for a in (-.13, .14) for s in (-.14, .14)]
    [tree(x, y) for x, y in ((-2.4, -1.45), (2.4, -1.5))]


def shop():   # 店面：騎樓、大片玻璃亮著燈、條紋遮陽棚、樓上住家窗
    base(P('#c2bcb0', .85, bump=.25, scale=14), 5.0, 3.6); box(0, -1.45, .035, 4.9, .58, .012, P(ASPH, .9, bump=.4, scale=16), .002); y1 = -.35
    for k, (x, w, c, aw, n) in enumerate(((-1.45, 1.45, '#d9b48f', '#c9402f', 3), (0, 1.42, '#e9e2d3', '#1f7d72', 4), (1.45, 1.45, '#b9705a', '#e0a02a', 3))):
        wl = P(c, .85, bump=.15, scale=18, vary=.12); h = .72 + n * .50; box(x, .55, .72 + n * .25, w, 1.8, n * .50, wl, .01); box(x, .75, .37, w, 1.4, .70, wl, .01); [box(x + s * (w / 2 - .06), y1 + .07, .37, .12, .14, .70, wl, .006) for s in (-1, 1)]
        box(x, .045, .36, w - .2, .02, .58, M('#ffdca0', .15, em=1.1), .002); [box(x + a, .02, .36, .022, .05, .60, P('#3a3330', .5), .002) for a in (-.6, -.2, .2, .6)]; [box(x - .42 + i * .21, -.02, .15 + (i % 2) * .05, .15, .08, .16 + (i % 2) * .1, M(q, .6), .01) for i, q in enumerate(('#d8482f', '#e8b23a', '#4a8a4c', '#e9e4d8', '#3f7fb5'))]
        m = 12; a0 = x - w / 2 + .04; ww = (w - .08) / m
        for i in range(m): shape([(a0 + i * ww, y1 + .0, .82), (a0 + (i + 1) * ww, y1, .82), (a0 + (i + 1) * ww, y1 - .42, .62), (a0 + i * ww, y1 - .42, .62), (a0 + (i + 1) * ww, y1 - .42, .55), (a0 + i * ww, y1 - .42, .55)], [(0, 3, 2, 1), (3, 5, 4, 2)], P(aw if i % 2 else '#f4efe4', .85, vary=.06))
        for f in range(n):
            z = 1.05 + f * .50 if f else 1.08; win(x, y1 - .005, z + .02, .30, .27, 3, ax='x')
            if f % 2 == k % 2: box(x, y1 - .10, z - .18, w * .82, .20, .03, P(CONC, .8), .004); [cyl(x - w * .39 + i * w * .078, y1 - .19, z - .09, .006, .16, P('#3a3330', .5), 'z', 0, n=8) for i in range(11)]; box(x, y1 - .19, z - .01, w * .82, .014, .014, P('#3a3330', .5), .002)
        box(x, .55, h + .03, w + .05, 1.86, .07, P(CONC, .85), .01); cyl(x + .3, .9, h + .24, .15, .34, P('#d5d9de', .3, .8), 'z', .03); box(x - .3, .6, h + .17, .34, .3, .22, P(CONC, .85), .01)
    [tree(x, -.98, .55) for x in (-2.2, -.72, .74, 2.2)]
    for x, c in ((-1.45, '#d8482f'), (1.35, '#e9e4d8')): box(x, -1.40, .16, .74, .32, .14, M(c, .25), .06); box(x + .02, -1.40, .27, .40, .28, .13, M('#22323f', .06), .05); [cyl(x + a, -1.40 + s, .09, .07, .05, P('#17181c', .8), 'y', .01) for a in (-.23, .23) for s in (-.15, .15)]


def light():
    S.render.engine = 'CYCLES'; S.cycles.samples = int(E('SPP', '64')); S.cycles.use_denoising = True; S.cycles.max_bounces = 6; S.render.film_transparent = True; w, h = [int(v) for v in E('SIZE', '640x480').split('x')]; S.render.resolution_x, S.render.resolution_y = w, h; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .30
    wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; b = wd.node_tree.nodes['Background']; b.inputs[0].default_value = (.62, .76, 1, 1); b.inputs[1].default_value = .62
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 6.4; l.color = (1, .86, .66); l.angle = .03; o = bpy.data.objects.new('s', l); S.collection.objects.link(o); o.rotation_euler = Vector((-.95, -.55, .85)).to_track_quat('Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.lens = 85; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; d = Vector((.52, -1, .56)).normalized(); o.location = d * 17 + Vector((0, 0, .9)); o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(q.type in ('MESH', 'CURVE')) for q in S.objects]; r = bpy.context.evaluated_depsgraph_get(); co = [v for q in S.objects if q.type in ('MESH', 'CURVE') for c_ in q.bound_box for v in (q.matrix_world @ Vector(c_))]; p, s = o.camera_fit_coords(r, co); o.location = p + (p - Vector((0, 0, .9))) * .02


T = {'factory': factory, 'site': site, 'warehouse': warehouse, 'shop': shop, 'office': office}
if __name__ == '__main__':
    os.makedirs(E('OUT'), exist_ok=True)
    for k in (E('ONLY') or ','.join(T)).split(','):
        bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); _k.clear(); S = bpy.context.scene; T[k](); light(); S.render.filepath = os.path.join(E('OUT'), k + '.png'); bpy.ops.render.render(write_still=True); print('RENDER', k, flush=True)
