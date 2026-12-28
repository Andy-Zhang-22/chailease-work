"""
短片：海濱大道上跟著超跑跑。SHOT=load（載入中那條，首尾接得起來）｜booked（約到拜訪：鏡頭繞過車子升上去看煙火）
  SHOT=load|booked TOD=dusk SIZE=1280x144 FRAMES=72 FROM=0 STEP=1 OUT=資料夾 python film.py → 0000.png…，再用 post.py 調色、ffmpeg 接起來
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.environ['SC'] = 'road'; os.environ.setdefault('FMT', 'd')
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0]); exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read()); exec(open(os.path.join(HERE, 'cars.py'), encoding='utf8').read())
SHOT = E('SHOT', 'load'); N = int(E('FRAMES', '72')); W, H = [int(v) for v in E('SIZE', '1280x144').split('x')]; S.render.resolution_x, S.render.resolution_y = W, H
L = 60.0; V = 20.0; FPS = 24; LOOP = SHOT == 'load'   # 一段路 60 公尺（海浪也是 60 公尺重複一次），3 秒開完


def tile():   # 一段路：柏油、標線、人行道、沙灘、欄杆、椰子、路燈；左右各接三段
    n0 = set(bpy.data.objects); world_pos = NT.pos; NT.pos = lambda s: s.nd('ShaderNodeTexCoord').outputs['Object']
    vs, fs = [], []; box(0, 2.0, L, 8.4, -1, 0, vs, fs); mesh('road', vs, fs, asphalt()); w = plain('paint', (.75, .75, .72), (.62, .60, .56), .6); vs, fs = [], []
    for i in range(12): box(-L / 2 + 2.5 + i * 5, 2.1, 2.4, .13, 0, .008, vs, fs)
    box(0, 5.75, L, .12, 0, .008, vs, fs); box(0, -1.6, L, .12, 0, .008, vs, fs); mesh('paint', vs, fs, w); pm = plain('pave', (.52, .46, .40), (.34, .28, .25), .8); t = NT(pm.node_tree); pm.node_tree.links.new(t.bump(t.noise(t.pos(), 3, 8, .7), .5, .02), pm.node_tree.nodes['Principled BSDF'].inputs['Normal'])
    cb = plain('curb', (.6, .57, .52), (.42, .37, .34)); vs, fs = [], []; box(0, 8.3, L, 4.2, -1, .15, vs, fs); box(0, -9.4, L, 14.4, -1, .14, vs, fs); mesh('pave', vs, fs, pm); vs, fs = [], []; box(0, 6.12, L, .2, -.5, .17, vs, fs); box(0, 10.6, L, .4, -3, .32, vs, fs); box(0, -2.3, L, .22, -.5, .17, vs, fs); mesh('curb', vs, fs, cb)
    per = lambda x, y, k: noise.noise(Vector((3 * math.cos(2 * math.pi * x / L) * k, 3 * math.sin(2 * math.pi * x / L) * k, y * .5)))
    land(lambda x, y: -(y - 10.8) * .055 + .07 * per(x, y, 1.6), -L / 2, L / 2, 10.6, 24, 200, 50, sandmat()); rm = mat('rail', (.5, .46, .44) if not DAY else (.75, .74, .72), .35, Metallic=.3); vs, fs = [], []
    for z in (.62, .95, 1.28): box(0, 10.6, L, .05, z - .025, z + .025, vs, fs)
    for i in range(30): box(-L / 2 + 1 + i * 2, 10.6, .07, .07, .3, 1.32, vs, fs)
    mesh('rail', vs, fs, rm)
    for q, (x, l) in enumerate([(-26, .6), (-17.5, -.5), (-7, .4), (3.5, -.8), (12.5, .7), (22.5, -.4)]): palm(x, 9 + .3 * (q % 2), 6.1 + .5 * (q % 3), l, 31 + q, .15, .95)
    for x in (-12, 17): lamp(x, 7.0, .15, 5.6, True)
    NT.pos = world_pos; obs = [o for o in set(bpy.data.objects) - n0]; bpy.ops.object.empty_add(location=(0, 0, 0)); root = bpy.context.object
    for k in ((-2, -1, 0, 1, 2) if LOOP else (-3, -2, -1, 0, 1, 2, 3, 4)):
        for o in obs:
            c = o if k == 0 else o.copy()
            if k: S.collection.objects.link(c); c.location.x = o.location.x + k * L
            c.parent = root
    return root


def firework(x, y, z, R, col, t, seed):   # 一朵煙火：每顆火星一條往外的光，先快後慢、往下墜、越來越暗；海面真的會反光
    if t <= 0 or t > 2.6: return None
    Q = random.Random(seed); vs, fs = [], []; p = lambda d, q: Vector((x, y, z)) + d * (R * (1 - math.exp(-2.6 * q))) - Vector((0, 0, 26 * q * q)); w = 2.3 if DAY else 1.25; NS = 9; tr = .16 + .34 * min(1, t)
    for i in range(230):
        d = Vector((Q.gauss(0, 1), Q.gauss(0, 1), Q.gauss(0, 1))).normalized() * Q.uniform(.86, 1.04)
        for s in range(NS):
            a, b = p(d, max(0, t - tr * (1 - s / NS))), p(d, max(0, t - tr * (1 - (s + 1) / NS))); u = Vector((-(b - a).z, 0, (b - a).x)); u = u.normalized() * w * (.16 + .84 * ((s + 1) / NS) ** 1.6) if u.length > 1e-6 else Vector((w, 0, 0)); k = len(vs); vs += [tuple(a - u), tuple(a + u), tuple(b + u), tuple(b - u)]; fs.append((k, k + 1, k + 2, k + 3))
    m = bpy.data.materials.new('fw'); m.use_nodes = True; tr_ = m.node_tree; tr_.nodes.clear(); em = tr_.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (*col, 1); em.inputs[1].default_value = float(E('FWE', '3.2')) * min(1, t * 8) * max(0, 1 - t / 2.6) ** 1.3
    if DAY:   # 白天的天空亮，加光只會變白：改成有顏色、擋得住天空的火星
        em.inputs[0].default_value = (*[c ** 1.7 for c in col], 1); em.inputs[1].default_value = 2.1; mx = tr_.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = min(1, t * 8) * max(0, 1 - t / 2.6) ** .4
        tr_.links.new(tr_.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mx.inputs[1]); tr_.links.new(em.outputs[0], mx.inputs[2]); tr_.links.new(mx.outputs[0], tr_.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    else:
        ad = tr_.nodes.new('ShaderNodeAddShader'); tr_.links.new(em.outputs[0], ad.inputs[0]); tr_.links.new(tr_.nodes.new('ShaderNodeBsdfTransparent').outputs[0], ad.inputs[1]); tr_.links.new(ad.outputs[0], tr_.nodes.new('ShaderNodeOutputMaterial').inputs[0])   # 只加光、不擋後面：暗掉的火星不會變成黑線
    o = mesh('fw', vs, fs, m); l = bpy.data.lights.new('fw', 'POINT'); l.energy = 3e7 * math.exp(-t * 2.2); l.color = col; l.shadow_soft_size = 30; q = bpy.data.objects.new('fwl', l); S.collection.objects.link(q); q.location = (x, y - 60, z); return [o, q]


if SHOT == 'burst':   # 約到拜訪滿版煙火的一朵：白色、黑底，十六格；網頁照顏色染（fxpack.py 疊成一張）
    camera((0, 0, 0), 30, 0); S.world = bpy.data.worlds.new('k'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1); S.view_settings.exposure = 0; c = S.camera.data; c.type = 'ORTHO'; c.ortho_scale = 500; S.camera.location.z = -18
    for i in range(16):
        o = firework(0, 800, 0, 190, (1, 1, 1), .07 + i * .155, 21); S.frame_set(1); S.render.filepath = os.path.join(OUT, '%04d.png' % i); bpy.ops.render.render(write_still=True); [bpy.data.objects.remove(q, do_unlink=True) for q in o or []]
    sys.exit()
if SHOT == 'fw':   # 本月旅程終點的煙火：黑底上三層，之後把黑當透明
    camera((0, 0, 0), 30, 11); S.world = bpy.data.worlds.new('k'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1); S.view_settings.exposure = 0
    for q in ((-560, 1500, 330, 190, (1, .55, .16), .95, 3), (-260, 1500, 420, 130, (1, .16, .12), .70, 5), (60, 1500, 300, 170, (1, .80, .42), 1.1, 8), (330, 1500, 450, 140, (.25, .72, 1), .80, 11), (620, 1500, 330, 170, (1, .30, .60), 1.0, 14)): firework(*q)
    [setattr(o, 'hide_render', True) for o in bpy.data.objects if o.type == 'LIGHT']; S.render.filepath = os.path.join(OUT, 'fw.png'); bpy.ops.render.render(write_still=True); sys.exit()
world(); root = tile(); n1 = set(bpy.data.objects); sea(13, scale=.5, z=-.45); oc = [o for o in set(bpy.data.objects) - n1 if o.modifiers][0]; oc.location.x += L / 2
oc0 = oc.location.x; city(-900 if LOOP else -350, 1500, 2600, 74, 1.1); citystage(3); fog(FOGD * (.9 if LOOP else .45 if NIGHT else .3 if DAY else .9))
CAR = car('super', COL['red'] if 'COL' in globals() else (.62, .025, .015), at=(0, 2.0 if LOOP else 3.1, 0), spin=math.degrees(V / FPS / .352) * .5); S.render.use_motion_blur = True; S.render.motion_blur_shutter = .5; S.frame_set(1)
if LOOP: camera((0, -17, 1.75), 31, -2.7)
else: camera((0, -9, 1.7), 24, 2)
al = bpy.data.lights.new('fill', 'AREA'); al.energy = 420; al.size = 7; al.color = (1, .78, .60); fo = bpy.data.objects.new('fill', al); S.collection.objects.link(fo); fo.location = (1, -8, 5.5); fo.rotation_euler = (math.radians(52), 0, 0); fo.visible_glossy = False; fo.visible_camera = False   # 朝鏡頭這一側補一點光，車子才看得清楚
if NIGHT:   # 路燈照樹葉那顆小光會把燈臂照成一片白
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.data.name.startswith('u'): o.data.energy = 25
        if o.type == 'LIGHT' and o.data.type == 'SPOT': o.data.spot_size = math.radians(88)
    for m in bpy.data.materials:   # 隔著霧：月亮與樓的窗燈要再亮一點才看得出來
        k = 2.6 if m.name.startswith('moon') else 3 if m.name.startswith('city') else 0
        if not k or not m.use_nodes: continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b: continue
        z = b.inputs['Emission Strength']; t = m.node_tree
        if z.links: q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = k; t.links.new(z.links[0].from_socket, q.inputs[0]); t.links.new(q.outputs[0], z)
        else: z.default_value *= k
    S.view_settings.exposure += .1
    fo.data.energy = 1100
cam = S.camera; ease = lambda u: u * u * (3 - 2 * u); mixv = lambda a, b, u: [p + (q - p) * u for p, q in zip(a, b)]
FW = [(-330, 1500, 430, 215, (1, .55, .16), 1.55, 3), (300, 1600, 520, 250, (1, .16, .10), 2.0, 5), (-20, 1450, 400, 190, (.25, .75, 1), 2.5, 8), (620, 1550, 400, 200, (1, .78, .30), 2.85, 11), (-680, 1600, 500, 215, (1, .30, .55), 3.2, 14)]


def put(o, x0, x1):   # 快門前後各一個位置，中間就是動態模糊
    for f, x in ((0, x0), (2, x1)): o.location.x = x; o.keyframe_insert('location', index=0, frame=f)
    a = o.animation_data.action; cs = a.fcurves if hasattr(a, 'fcurves') else a.layers[0].strips[0].channelbags[0].fcurves
    for c in cs:
        for k in c.keyframe_points: k.interpolation = 'LINEAR'


def path(u):   # 約到拜訪的鏡頭：貼著車尾 → 繞到側面 → 升上去看海與煙火
    a, b = ease(min(1, u / .5)), ease(min(1, max(0, (u - .30) / .62)))
    loc = mixv(mixv((-6.6, -1.9, .75), (.8, -6.4, 1.05), a), (2.2, -12.0, 3.9), b); yaw = (50 * (1 - a) - 3) * (1 - b) - 2 * b; pit = (1.5 + 1.0 * a) * (1 - b) + 4.2 * b; return loc, pit, yaw


STEP = int(E('STEP', '1')); live = []
for i in range(int(E('FROM', '0')), int(E('TO', str(N))), STEP):
    f = os.path.join(OUT, '%04d.png' % i)
    if os.path.exists(f): continue
    d = V / FPS; x = -L * i / N if LOOP else -V * i / FPS + 40; d = L / N if LOOP else d
    put(root, x + d, x - d); k = oc0 + (x % L if LOOP else x % L) - (L if LOOP else 0); put(oc, k + d, k - d)
    if not LOOP:
        for o in live: bpy.data.objects.remove(o, do_unlink=True)
        live = []; t = i / FPS; u = i / max(1, N - 1); (loc, pit, yaw) = path(u); cam.location = loc; cam.rotation_euler = (math.radians(90 + pit), 0, math.radians(-yaw)); cam.data.lens = 25 - 2 * u
        for q in FW: live += firework(*q[:5], t - q[5], q[6]) or []
    S.frame_set(1); S.render.use_border = False; S.render.filepath = f; t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', SHOT, i, round(time.time() - t0, 1), flush=True)
