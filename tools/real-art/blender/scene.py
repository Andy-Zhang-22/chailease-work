"""
風景底圖：Blender Cycles 光線追蹤（使用者 2026/12/27 選的做法）。全部用程式建模，沒有外部素材。
  pip install bpy；python scene.py  環境變數：
  SC=road|drive|sea|city|hills|isles|palms  TOD=day|dusk|night  FMT=m（手機）|d（電腦三格）|w（長條）
  OUT=資料夾  SCALE=大小倍率（預覽 .5）  SPP=取樣  ONLY=base（只算底圖，預覽用）
輸出：base.png（矮城市、沒有船）、city1..3.png（只算城市那一條）、boats.png、mask.png／maskb.png（水＝紅、樹葉＝綠、城市＝藍）、info.json（位置）
"""
import bpy, os, sys, math, random, time, json
import numpy as np
from mathutils import noise, Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
E = os.environ.get
SC = E('SC', 'palms'); TOD = E('TOD', 'dusk'); FMT = E('FMT', 'm'); OUT = E('OUT', '/tmp/cg/out'); SCALE = float(E('SCALE', '1')); SPP = int(E('SPP', '40')); ONLY = E('ONLY', ''); CLD = E('CLD', '/tmp/cg/clouds')
MOON = E('MOON', '/tmp/cg/moon.jpg')
PHOTOS = E('PHOTOS', '/tmp/cg/ph')
PSKY = E('PSKY') or {('palms', 'dusk'): 'fire', ('drive', 'dusk'): 'fire2', ('city', 'dusk'): 'gold', ('palms', 'day'): 'puff', ('isles', 'day'): 'mack', ('city', 'day'): 'mack2', ('drive', 'day'): 'puff2', ('sea', 'day'): 'wisp'}.get((SC, TOD)) if 'NOPH' not in os.environ else None   # 哪幾景用照片裡的天空
HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = {'m': (1180, 1120), 'd': (1400, 690), 'w': (2520, 440), 'h': (3000, 200)}[FMT]
W, H = [int(v * SCALE) for v in SIZE]
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SPP; S.cycles.use_denoising = True
S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = .03; S.cycles.denoising_prefilter = 'ACCURATE'; S.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; S.cycles.max_bounces = 6; S.cycles.volume_bounces = 0; S.render.use_persistent_data = True
S.render.resolution_x = W; S.render.resolution_y = H; S.render.image_settings.file_format = 'PNG'
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
CLK = {'day': 1.0, 'dusk': .62, 'night': .30}[TOD]
PG = {'day': 1.05, 'dusk': .62, 'night': 1}[TOD]
NIGHT = TOD == 'night'; DAY = TOD == 'day'
FEST = E('FEST', '')   # 節慶版：fest.py 在場景擺好之後加東西
GALE = E('WX', '') == 'gale'   # 颱風天：下雨版再加大浪、白頭浪、往同一邊吹彎的椰子樹
WET = E('WX', '') in ('rain', 'gale')   # 下雨版：雨層雲、路面積水反光、路燈全天亮著、沒有月亮
# 太陽（晚上＝月亮）：高度、方位（0＝正前方）、色溫、強度、天空強度、曝光
EL, AZ, SUNC, SUNE, SKY, EXP, FOGD = {
    'day': (38, 52, (1, .92, .80), 5.4, .13, -.40, .00016),
    'dusk': (3.2, 9, (1, .50, .20), 1.7, .12, .55, .00055),
    'night': (12, 10, (1, .74, .42), .85, 1, .80, .00035),
}[TOD]
if NIGHT and SC == 'palms': AZ = -5 if FMT == 'm' else 0
if NIGHT and SC == 'road': AZ, EL = {'m': (4, 11), 'd': (6, 10)}.get(FMT, (AZ, EL))
AZ += {'road': 2, 'drive': 3, 'hills': -4, 'isles': 4}.get(SC, 0) if not DAY else 0
if FMT != 'm' and not DAY: AZ += 3
if DAY and SC == 'city': AZ = -98   # 白天的城市：太陽在鏡頭後面，樓的正面才亮
if NIGHT and FMT != 'm': EL = 11 if FMT == 'd' else 6.5
if DAY and E('SUNAZ'): AZ = float(E('SUNAZ'))   # 會動的各區影片：太陽從側後方照，樹和橋才有明暗
if WET: SUNE *= {'day': .30, 'dusk': .5, 'night': .5}[TOD]; EXP += {'day': .12, 'dusk': 1.0, 'night': .35}[TOD]; EXP += .45 * (GALE and NIGHT); FOGD *= {'day': 3, 'dusk': 1.3, 'night': 1.8}[TOD]
EL, AZ = math.radians(EL), math.radians(AZ); S.view_settings.exposure = EXP
SD = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))
MASK = {}   # 材質 → 遮罩顏色


def mat(name, col, rough=.6, mask=(0, 0, 0), **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v
    MASK[m.name] = mask; return m


def mesh(name, vs, fs, m, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return ob


def box(x, y, w, dp, z0, z1, vs, fs):
    i = len(vs); a, b, c, d = x - w / 2, x + w / 2, y - dp / 2, y + dp / 2
    vs += [(a, c, z0), (b, c, z0), (b, d, z0), (a, d, z0), (a, c, z1), (b, c, z1), (b, d, z1), (a, d, z1)]
    fs += [(i, i + 1, i + 5, i + 4), (i + 1, i + 2, i + 6, i + 5), (i + 2, i + 3, i + 7, i + 6), (i + 3, i, i + 4, i + 7), (i + 4, i + 5, i + 6, i + 7)]


class NT:   # 節點小工具
    def __init__(s, t): s.t = t
    def nd(s, t, **k):
        x = s.t.nodes.new(t)
        for a, v in k.items(): setattr(x, a, v)
        return x
    def put(s, v, sock):
        if isinstance(v, (int, float)): sock.default_value = v
        elif isinstance(v, tuple): sock.default_value = (*v, 1)[:4] if len(v) == 3 else v
        else: s.t.links.new(v, sock)
    def M(s, op, a, b=None, c=None, clamp=False):
        x = s.nd('ShaderNodeMath', operation=op, use_clamp=clamp)
        for q, v in enumerate((a, b, c)):
            if v is not None: s.put(v, x.inputs[q])
        return x.outputs[0]
    def MX(s, f, a, b, mode='MIX'):
        x = s.nd('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True); s.put(f, x.inputs['Factor']); s.put(a, x.inputs[6]); s.put(b, x.inputs[7]); return x.outputs[2]
    def noise(s, vec, sc, det=8, ro=.6, dis=0):
        q = s.nd('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = sc; q.inputs['Detail'].default_value = det; q.inputs['Roughness'].default_value = ro; q.inputs['Distortion'].default_value = dis; s.t.links.new(vec, q.inputs['Vector']); return q.outputs[0]
    def bump(s, h, st, dist): 
        b = s.nd('ShaderNodeBump'); b.inputs['Strength'].default_value = st; b.inputs['Distance'].default_value = dist; s.t.links.new(h, b.inputs['Height']); return b.outputs[0]
    def rng(s, v, a, b, c=0, d=1):
        x = s.nd('ShaderNodeMapRange'); s.put(v, x.inputs[0])
        for i, q in enumerate((a, b, c, d)): x.inputs[i + 1].default_value = q
        return x.outputs[0]
    def pos(s): return s.nd('ShaderNodeNewGeometry').outputs['Position']
    def xyz(s, v): x = s.nd('ShaderNodeSeparateXYZ'); s.t.links.new(v, x.inputs[0]); return x.outputs


def sph(x, e): x, e = math.radians(x), math.radians(e); return Vector((math.sin(x) * math.cos(e), math.cos(x) * math.cos(e), math.sin(e)))


def pick_star():   # 七夕的兩顆亮星，在銀河兩側
    a = {'m': ((-13, 33), (12, 24)), 'd': ((-5, 16.5), (-20, 6.5)), 'w': ((-6, 9), (-27, 3.4)), 'h': ((-20, 8), (13, 7))}[FMT]; return [sph(*v) for v in a]


# ── 天空 ──
def world():
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; n = NT(w.node_tree); bg = w.node_tree.nodes['Background']; bg.inputs['Strength'].default_value = SKY
    gen = n.nd('ShaderNodeTexCoord').outputs['Generated']; sx, sy, sz = n.xyz(gen)[:3]
    vd = n.nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); w.node_tree.links.new(gen, vd.inputs[0]); vd.inputs[1].default_value = SD; dot = n.M('MAXIMUM', vd.outputs['Value'], 0)
    if NIGHT:
        g = n.nd('ShaderNodeValToRGB'); el = g.color_ramp.elements; n.put(n.M('POWER', n.M('MAXIMUM', sz, 0), .55), g.inputs[0])
        el[0].color = (.20, .165, .33, 1); el[1].color = (.008, .022, .090, 1); el[1].position = .95
        for p, c in ((.22, (.115, .125, .32, 1)), (.5, (.024, .047, .165, 1))): e = el.new(p); e.color = c
        glow = n.M('ADD', n.M('MULTIPLY', n.M('POWER', dot, 40), .30 if FEST != 'qixi' else .03), n.M('MULTIPLY', n.M('POWER', dot, 400), .5 if FEST != 'qixi' else 0)); base = n.MX(n.M('MINIMUM', glow, 1), g.outputs[0], (.95, .66, .42))
        st = n.nd('ShaderNodeTexVoronoi', feature='F1'); st.inputs['Scale'].default_value = 170; w.node_tree.links.new(gen, st.inputs['Vector']); cx = n.nd('ShaderNodeSeparateColor'); w.node_tree.links.new(st.outputs['Color'], cx.inputs[0])
        star = n.M('MULTIPLY', n.M('LESS_THAN', st.outputs['Distance'], .075), n.M('POWER', cx.outputs[0], 5)); star = n.M('MULTIPLY', star, n.rng(sz, .1, .35)); base = n.MX(star, base, (2.6, 2.7, 3.2))
    else:
        sky = n.nd('ShaderNodeTexSky'); ids = [i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items]; sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in ids else 'NISHITA'
        sky.sun_elevation = EL; sky.sun_rotation = AZ; sky.sun_disc = False; sky.sun_size = math.radians(.9); sky.sun_intensity = .35
        for a, v in (('air_density', 1.0 if DAY else 1.6), ('dust_density', .6 if DAY else 2.5), ('aerosol_density', .6 if DAY else 2.5), ('ozone_density', 2.0 if DAY else 2.5)):
            if hasattr(sky, a): setattr(sky, a, v)
        base = sky.outputs[0]
    # 雲：clouds.py 算好的有體積的雲（同一個太陽），貼在天空上
    seed = {'road': 7, 'drive': 12, 'sea': 21, 'city': 31, 'hills': 41, 'isles': 52, 'palms': 3, 'sky': 60}.get(SC, int(E('SKYSEED', '3'))); cw = 1600 if SCALE < .7 else 3200
    f = os.path.join(CLD, 'c-%s%s-%d-%.1f-%.1f-%d.npy' % (TOD, E('CWX', E('WX', '')), seed, math.degrees(EL), math.degrees(AZ), cw))
    if not os.path.exists(f) and not PSKY: os.makedirs(CLD, exist_ok=True); import subprocess, sys; subprocess.run([sys.executable, os.path.join(HERE, 'clouds.py'), f, TOD, str(math.degrees(EL)), str(math.degrees(AZ)), str(seed), str(cw), str(cw * 31 // 80)], check=True, env={**os.environ, 'WX': E('CWX', E('WX', ''))})
    if not PSKY: c = np.load(f).astype(np.float32)
    else:
        import sys; sys.path.insert(0, HERE); import skies; q = skies.make(PHOTOS, PSKY, FMT); c = np.concatenate([q * PG / CLK / SKY, np.ones(q.shape[:2] + (1,), np.float32)], 2).astype(np.float32)
    if WET and not PSKY:   # 下雨天不該看得到藍天和星星：雲的縫用旁邊雲的顏色補成薄薄一層
        from PIL import Image
        e = np.exp(-(np.arange(-42, 43) / 14.) ** 2 / 2); e /= e.sum(); k = 16; h_, w_ = c.shape[0] // k * k, c.shape[1] // k * k; q = c[:h_, :w_].reshape(h_ // k, k, w_ // k, k, 4).mean((1, 3)); g = np.clip((q[..., 3:] - .8) / .15, 0, 1) + 1e-4; cv = lambda v, ax: np.apply_along_axis(lambda x: np.convolve(np.pad(x, 42, 'edge'), e, 'valid'), ax, v); bl = lambda v: cv(cv(v, 0), 1)
        v = bl((q[..., :3] * g).astype('f4')) / bl(g.astype('f4')); v = np.stack([np.asarray(Image.fromarray(v[..., i]).resize((c.shape[1], c.shape[0]), Image.BICUBIC)) for i in range(3)], -1); r = (1 - c[..., 3:]) * .93; c = np.concatenate([c[..., :3] + v * 1.12 * r, c[..., 3:] + r], 2).astype(np.float32)
    im = bpy.data.images.new('cl', c.shape[1], c.shape[0], alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(c.ravel()); im.update()
    uv = n.nd('ShaderNodeCombineXYZ'); n.put(n.rng(n.M('ARCTAN2', sx, sy), -math.radians(80), math.radians(80)), uv.inputs[0]); n.put(n.M('DIVIDE', n.M('ARCSINE', n.M('MAXIMUM', sz, 0)), math.radians(62)), uv.inputs[1])
    tx = n.nd('ShaderNodeTexImage', extension='EXTEND', interpolation='Cubic'); tx.image = im; w.node_tree.links.new(uv.outputs[0], tx.inputs[0])
    if TOD == 'dusk': base = n.MX(n.M('MINIMUM', n.M('ADD', n.M('MULTIPLY', n.M('POWER', dot, 900), .5), n.M('MULTIPLY', n.M('POWER', dot, 90), .22)), 1), base, (20, 11, 5.5)); base = n.MX(n.rng(dot, math.cos(math.radians(.62)), math.cos(math.radians(.45))), base, (20, 11, 5.5) if WET else (95, 62, 30)); base = n.MX(1.0, base, n.MX(n.M('MULTIPLY', n.nd('ShaderNodeLightPath').outputs['Is Glossy Ray'], n.M('MINIMUM', n.M('POWER', dot, 700), 1)), (0, 0, 0), (230, 120, 44)), 'ADD')   # 海面照到的太陽比較寬、比較亮，碎光帶才出得來
    if FEST == 'qixi' and not WET:   # 七夕：雲收掉大半，銀河斜斜橫過天空，中間一條暗的塵埃帶；兩邊各一顆特別亮的星（織女、牛郎）
        U = Vector((.62, -.18, .76)).normalized() if FMT == 'm' else sph(*((-24, 17) if FMT == 'd' else (-30, 10))).cross(sph(*((8, 3) if FMT == 'd' else (12, 1.5)))).normalized() * -1; g_ = lambda v: n.nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); dd = g_(0); w.node_tree.links.new(gen, dd.inputs[0]); dd.inputs[1].default_value = U; q = n.M('ADD', dd.outputs['Value'], n.M('MULTIPLY', n.M('SUBTRACT', n.noise(gen, 3.0, 6, .6), .5), .16)); band = n.M('EXPONENT', n.M('MULTIPLY', n.M('POWER', n.M('DIVIDE', q, .15), 2), -1.0)); core = n.M('EXPONENT', n.M('MULTIPLY', n.M('POWER', n.M('DIVIDE', q, .055), 2), -1.0)); dust = n.rng(n.noise(gen, 7.5, 9, .66, .6), .44, .62); up = n.rng(sz, .02, .22)
        c_ = n.MX(core, (.10, .13, .34), (.62, .46, .44)); f_ = n.M('MULTIPLY', n.M('MULTIPLY', n.M('ADD', n.M('MULTIPLY', band, .26), n.M('MULTIPLY', core, .42)), n.M('SUBTRACT', 1.0, n.M('MULTIPLY', n.M('MULTIPLY', dust, band), .78))), up); base = n.MX(1.0, base, n.MX(f_, (0, 0, 0), c_), 'ADD')
        for sc_, th, am in ((420, .085, 1.5), (260, .075, 3.0)): v_ = n.nd('ShaderNodeTexVoronoi', feature='F1'); v_.inputs['Scale'].default_value = sc_; w.node_tree.links.new(gen, v_.inputs['Vector']); c2 = n.nd('ShaderNodeSeparateColor'); w.node_tree.links.new(v_.outputs['Color'], c2.inputs[0]); base = n.MX(1.0, base, n.MX(n.M('MULTIPLY', n.M('MULTIPLY', n.M('LESS_THAN', v_.outputs['Distance'], th), n.M('POWER', c2.outputs[0], 3)), n.M('MULTIPLY', up, n.M('ADD', .12, band))), (0, 0, 0), (am, am * 1.02, am * 1.15)), 'ADD')
        for d_ in pick_star(): dd = g_(0); w.node_tree.links.new(gen, dd.inputs[0]); dd.inputs[1].default_value = d_; k_ = n.M('MAXIMUM', dd.outputs['Value'], 0); base = n.MX(1.0, base, n.MX(n.M('ADD', n.rng(k_, math.cos(.0016), math.cos(.0008)), n.M('MULTIPLY', n.M('POWER', k_, 60000), .06), clamp=True), (0, 0, 0), (6, 6.4, 8)), 'ADD')
        s1 = n.MX(n.M('MULTIPLY', tx.outputs[1], .22), base, (0, 0, 0)); s2 = n.MX(.22, s1, n.MX(1.0, tx.outputs[0], (CLK, CLK, CLK), 'MULTIPLY'), 'ADD'); w.node_tree.links.new(s2, bg.inputs['Color'])
    else: s1 = n.MX(tx.outputs[1], base, (0, 0, 0)); s2 = n.MX(1.0, s1, n.MX(1.0, tx.outputs[0], (CLK, CLK, CLK), 'MULTIPLY'), 'ADD'); w.node_tree.links.new(s2, bg.inputs['Color'])
    sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = SUNE; sd.color = SUNC; sd.angle = math.radians({'day': 1.2, 'dusk': 3.6, 'night': 4.2}[TOD]); so = bpy.data.objects.new('sun', sd); S.collection.objects.link(so); so.rotation_euler = SD.to_track_quat('Z', 'Y').to_euler(); so.visible_glossy = DAY   # 黃昏、晚上的海面反光由天空裡的太陽、月亮自己照，才會碎、不會糊成一片白
    if NIGHT and not WET and FEST != 'qixi':   # 月亮：大、暖金、低低貼著海（使用者給的夜景照片的氣氛）；月面是 NASA 公有領域的圖
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=9000 * math.tan(math.radians((2.1 if FMT == 'm' else 1.7) * ((1.6 if FMT == 'w' else 2.3) if FEST == 'zhongqiu' else 1))), location=SD * 9000); mo = bpy.context.object; mo.rotation_euler = (math.radians(8), math.radians(-14), math.radians(-90) - AZ); m = mat('moon', (0, 0, 0)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = 0
        tx = t.nd('ShaderNodeTexImage', interpolation='Cubic'); tx.image = bpy.data.images.load(MOON); m.node_tree.links.new(t.nd('ShaderNodeTexCoord').outputs['UV'], tx.inputs[0]); v = t.nd('ShaderNodeRGBToBW'); m.node_tree.links.new(tx.outputs[0], v.inputs[0]); lw = t.nd('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .35
        m.node_tree.links.new(t.MX(t.M('POWER', t.rng(v.outputs[0], .12, .72), 1.15), (.34, .17, .05), (1, .66, .27)), b.inputs['Emission Color']); m.node_tree.links.new(t.M('MULTIPLY', t.rng(lw.outputs[1], 0, 1, .95, .6), t.M('ADD', 1.0, t.M('MULTIPLY', t.nd('ShaderNodeLightPath').outputs['Is Glossy Ray'], 3.2))), b.inputs['Emission Strength']); mo.data.materials.append(m); bpy.ops.object.shade_smooth(); mo.visible_diffuse = False


# ── 海 ──
WB = [float(v) for v in E('WB', '2.6,5,.55,.6,.10').split(',')]   # 細水波：大小、層數、粗細、強度、高度
WATER = {'day': (.004, .05, .075), 'dusk': (.004, .018, .03), 'night': (.006, .012, .045)}[TOD]


def sea(y0=-6, shallow=None, wind=7, scale=.55, z=0, x0=0):
    if GALE: wind, scale, z = 17, min(1.5, scale * (1.15 if SC == 'palms' else 1.6 if shallow else 2.7)), z + (.22 if SC == 'palms' else 0)
    m = mat('water', WATER, .045, (1, 0, 0), IOR=1.333); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']
    m.node_tree.links.new(t.bump(t.noise(t.pos(), WB[0], WB[1], WB[2]), WB[3], WB[4]), b.inputs['Normal'])
    if shallow: px, py, _ = t.xyz(t.pos())[:3]; shallow(t, b, px, py)
    bpy.ops.mesh.primitive_plane_add(); o = bpy.context.object; d = o.modifiers.new('o', 'OCEAN'); d.geometry_mode = 'GENERATE'; nx = {'m': 3, 'd': 5}.get(FMT, 6); d.repeat_x = nx; d.repeat_y = 3; d.resolution = 16; d.viewport_resolution = 16; d.spatial_size = 60
    d.wind_velocity = wind; d.wave_scale = scale; d.choppiness = 1.1; d.wave_scale_min = .01; d.wave_alignment = .35; d.wave_direction = math.radians(80); d.random_seed = 3; d.time = 4; d.use_normals = True
    if GALE:   # 浪頭翻白
        d.use_foam = True; d.foam_layer_name = 'foam'; d.foam_coverage = .62 if SC == 'palms' or shallow else .42; at = t.nd('ShaderNodeVertexColor', layer_name='foam'); sc_ = t.nd('ShaderNodeSeparateColor'); t.t.links.new(at.outputs[0], sc_.inputs[0]); f_ = t.M('MULTIPLY', t.rng(sc_.outputs[0], .05, .75), t.rng(t.noise(t.pos(), 2.6, 9, .75), .38, .62)); m.node_tree.links.new(t.MX(f_, (*WATER, 1), (.62, .66, .68)), b.inputs['Base Color']); m.node_tree.links.new(t.rng(f_, 0, 1, .06, .85), b.inputs['Roughness'])
    o.location = (x0 + 30 - 30 * nx, y0 + 30, z); o.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 4000 + y0 + 6, z - .05)); f = bpy.context.object; f.scale = (14000, 7700, 1); f.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 92, z - .38)); f = bpy.context.object; f.scale = (3000, 150, 1); f.data.materials.append(m)   # 兩側海浪蓋不到的地方
    return m


def land(h, x0, x1, y0, y1, nx, ny, m, name='land'):
    vs = [(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, 0) for j in range(ny + 1) for i in range(nx + 1)]; vs = [(x, y, h(x, y)) for x, y, _ in vs]
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]; return mesh(name, vs, fs, m, True)


def sandmat():
    m = mat('sand', (.42, .29, .19), .8); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; z = t.xyz(t.pos())[2]; f = t.rng(z, .02, .34)
    m.node_tree.links.new(t.MX(f, (.09, .055, .035) if not DAY else (.24, .17, .11), (.42, .29, .19) if not DAY else (.62, .50, .36)), b.inputs['Base Color']); m.node_tree.links.new(t.rng(f, 0, 1, .12, .95), b.inputs['Roughness'])
    p = t.pos(); h = t.M('ADD', t.M('MULTIPLY', t.noise(p, 1.9, 6, .62, .25), .8), t.M('MULTIPLY', t.noise(p, 38, 5, .7), .10)); m.node_tree.links.new(t.bump(h, .75, .16), b.inputs['Normal']); g = t.noise(p, 130, 2, .6); c = b.inputs['Base Color'].links[0].from_socket; m.node_tree.links.new(t.MX(1.0, c, t.MX(t.rng(g, .35, .65), (.72, .70, .68), (1.18, 1.17, 1.15)), 'MULTIPLY'), b.inputs['Base Color']); return m


def foam(edge, bh, off, wid, amp, seed, al, x0=-30, x1=30, lv=0):
    vs, fs, nx, ny = [], [], 700, 10
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx; e = edge(x) + off + .55 * noise.noise(Vector((x * .45, seed, 0))) + .16 * noise.noise(Vector((x * 2.1, seed, 1))); y = e + wid * j / ny; vs.append((x, y, max(bh(x, y), lv(x) if callable(lv) else lv) + .035 + amp * math.sin(math.pi * j / ny)))
    for j in range(ny):
        for i in range(nx): a = j * (nx + 1) + i; fs.append((a, a + 1, a + nx + 2, a + nx + 1))
    m = mat('foam%s' % seed, (.86, .82, .8), .55); ob = mesh('foam', vs, fs, m, True); me = ob.data; uv = me.uv_layers.new()
    for l in me.loops: v = l.vertex_index; uv.data[l.index].uv = ((v % (nx + 1)) / nx * 56, (v // (nx + 1)) / ny)
    t = NT(m.node_tree); u = t.nd('ShaderNodeTexCoord'); v = t.xyz(u.outputs['UV'])[1]; q = t.noise(u.outputs['Object'], 5, 9, .7); ed = t.M('SUBTRACT', 1.0, v)
    a = t.M('MULTIPLY', t.M('SUBTRACT', t.M('ADD', q, t.M('MULTIPLY', t.M('POWER', ed, 2.2), .42)), .62), 7, clamp=True); a = t.M('MULTIPLY', a, t.M('MULTIPLY', v, 14, clamp=True)); m.node_tree.links.new(t.M('MULTIPLY', a, al), m.node_tree.nodes['Principled BSDF'].inputs['Alpha'])


WETK = {}


def wet(m, puddle=.5, film=.16):   # 淋濕：整面變深變亮，低窪的地方是一攤一攤的積水（像鏡子，只留一點雨滴打出來的波紋）
    if not WET: return m
    t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; L = m.node_tree.links; p = t.pos(); g = lambda n: b.inputs[n].links[0].from_socket if b.inputs[n].links else None
    q = t.nd('ShaderNodeVectorMath', operation='MULTIPLY'); L.new(p, q.inputs[0]); q.inputs[1].default_value = (.55, 1.25, 1); k = t.rng(t.noise(q.outputs[0], .62, 5, .52, .4), puddle, puddle + .055); c = g('Base Color') or tuple(b.inputs['Base Color'].default_value)[:3]
    L.new(t.MX(k, t.MX(1.0, c, (.50, .50, .53), 'MULTIPLY'), t.MX(1.0, c, (.22, .23, .26), 'MULTIPLY')), b.inputs['Base Color']); L.new(t.M('ADD', t.M('MULTIPLY', t.M('SUBTRACT', 1.0, k), t.rng(t.noise(p, 2.2, 6, .65), .3, .7, film * .7, film * 1.9)), .018), b.inputs['Roughness'])
    n0 = g('Normal'); v = t.nd('ShaderNodeTexVoronoi', feature='F1'); v.inputs['Scale'].default_value = 3.4; L.new(p, v.inputs['Vector']); WETK[m.name] = k; d = v.outputs['Distance']; w = t.M('MULTIPLY', t.M('SINE', t.M('MULTIPLY', d, 95)), t.rng(d, .02, .30, 1, 0)); n1 = t.bump(w, .16, .004)
    if n0: x = t.nd('ShaderNodeMix', data_type='VECTOR'); t.put(k, x.inputs['Factor']); L.new(n0, x.inputs[4]); L.new(n1, x.inputs[5]); L.new(x.outputs[1], b.inputs['Normal'])
    b.inputs['Specular IOR Level'].default_value = .75; return m


# ── 棕櫚 ──
_leaf = None


def leafmats():
    global _leaf
    if not _leaf:
        leaf = mat('leaf', (.05, .10, .022) if not DAY else (.06, .15, .03), .42, (0, 1, 0)); t = leaf.node_tree; tr = t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (.30, .30, .045, 1) if not NIGHT else (.12, .16, .10, 1); ms = t.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value = .5
        lb = t.nodes['Principled BSDF']; t.links.new(lb.outputs[0], ms.inputs[1]); t.links.new(tr.outputs[0], ms.inputs[2]); t.links.new(ms.outputs[0], t.nodes['Material Output'].inputs[0])
        _leaf = (leaf, mat('bark', (.17, .115, .08) if not DAY else (.30, .22, .15), .9), mat('coco', (.09, .05, .02), .6))
    return _leaf


def palm(x, y, h, lean, seed, z0=0, big=1):
    if GALE: lean = -abs(lean) * .4 - h * .34
    leaf, bark, coco = leafmats(); R = random.Random(seed); vs, fs = [], []; N = int(h * 16); K = 14; ang = R.uniform(-.5, .5)
    tp = lambda t: Vector((x + lean * t * t + .25 * math.sin(t * 3 + seed), y + .3 * math.sin(ang + t * 2), z0 - .2 + h * t))
    for i in range(N + 1):
        t = i / N; c = tp(t); r = (.21 - .09 * t + .12 * math.exp(-t * 14)) * (1 + .09 * ((i % 4) / 3))
        for k in range(K): a = 2 * math.pi * k / K; vs.append((c.x + r * math.cos(a) * (1 + .04 * R.random()), c.y + r * math.sin(a), c.z))
    for i in range(N):
        for k in range(K): fs.append((i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k))
    mesh('trunk', vs, fs, bark); top = tp(1); vs, fs = [], []; M = 26
    for q in range(M):
        az = q * 2.39996 + R.uniform(-.2, .2); age = q / M; el = 1.2 - 1.75 * age + R.uniform(-.15, .15); L = big * R.uniform(3.4, 4.3) * (1 - .25 * abs(age - .5)) * (.8 + h * .025); d = Vector((math.cos(az), math.sin(az), 0))
        if GALE: d = Vector((math.cos(az) * .55 - .95, math.sin(az) * .62, 0)).normalized(); el = .75 * math.cos(az * 1.7) * (.4 + .6 * R.random()) + .12   # 葉子全部被吹到下風那一邊
        side = Vector((-d.y, d.x, 0)); P = top.copy(); seg = 46; e = el
        for s in range(seg):
            t = s / seg; T = d * math.cos(e) + Vector((0, 0, 1)) * math.sin(e); P2 = P + T * (L / seg); e -= (1.25 + .55 * age) / seg * (.3 + 1.6 * t); up = side.cross(T).normalized(); wd = .028 * (1 - t) + .004; i0 = len(vs)
            vs += [tuple(P - side * wd), tuple(P + side * wd), tuple(P2 + side * wd), tuple(P2 - side * wd)]; fs.append((i0, i0 + 1, i0 + 2, i0 + 3))
            if t > .1:
                ll = .95 * math.sin(math.pi * min(1, (t - .02) ** .62)) ** .7 * (L / 3.4) + .08
                for sg in (-1, 1):
                    for hh in (0, .5):
                        b0 = P.lerp(P2, hh); dr = (side * sg * (.86 - .35 * t) + T * (.45 + .5 * t) - up * R.uniform(-.12, .10) + Vector((0, 0, -1)) * R.uniform(.05, .38) + (Vector((-1.0, 0, 0)) if GALE else Vector((0, 0, 0)))).normalized(); l = ll * R.uniform(.85, 1.08); wv = (T * .9 + up * .45 * sg).normalized() * .026
                        mid = b0 + dr * l * .55; tip = b0 + dr * l + Vector((0, 0, -1)) * l * R.uniform(.12, .34); i0 = len(vs); vs += [tuple(b0 - wv * .6), tuple(b0 + wv * .6), tuple(mid + wv), tuple(mid - wv), tuple(tip)]; fs += [(i0, i0 + 1, i0 + 2, i0 + 3), (i0 + 3, i0 + 2, i0 + 4)]
            P = P2
    mesh('leaf', vs, fs, leaf)
    for i in range(5):
        a = i * 1.3; bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.13, location=(top.x + .22 * math.cos(a), top.y + .22 * math.sin(a), top.z - .25)); bpy.context.object.data.materials.append(coco); bpy.ops.object.shade_smooth()


def bushes(pts, seed=1):   # 灌木與矮樹：一叢葉子做三種，其他都是同一叢的分身
    R = random.Random(seed); leafmats(); lm = mat('bush', (.045, .085, .02) if not DAY else (.055, .13, .025), .6); base = []
    for q in range(3):
        vs, fs = [], []
        for i in range(1500):
            d = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(); c = d * (.62 + .38 * R.random() ** .5) * (1 + .35 * noise.noise(d * 2.1 + Vector((q * 7, 0, 0)))); c.z = c.z * .8 + .55; a = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(); b = a.cross(d).normalized() * .055; a = a * .1; k = len(vs); vs += [tuple(c - a), tuple(c + b), tuple(c + a), tuple(c - b)]; fs.append((k, k + 1, k + 2, k + 3))
        o = mesh('bush', vs, fs, lm); o.hide_render = True; base.append(o.data)
    for x, y, z, r in pts: o = bpy.data.objects.new('bi', base[R.randrange(3)]); S.collection.objects.link(o); o.location = (x, y, z - .15 * r); o.scale = (r, r, r * R.uniform(.7, 1.1)); o.rotation_euler = (0, 0, R.uniform(0, 6))


# ── 遠方城市：四個高度（本月進度），窗戶位置另外記 ──
CITY = [[], [], [], []]; WINS = [[], [], [], []]; TOPS = [[], [], [], []]


def cmat(name, kind, col, k):   # 立面：0 一格一格的窗、1 直條、2 橫帶
    m = mat(name, col, .28 if kind else .4, (0, 0, 1)); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; px, _, pz = t.xyz(t.pos())[:3]; W_, H_ = 3.4 * k, 3.9 * k; cx_, cz = t.M('DIVIDE', px, W_), t.M('DIVIDE', pz, H_)
    fx, fz = t.M('FRACT', cx_), t.M('FRACT', cz); gx, gz = t.M('GREATER_THAN', fx, .30), t.M('GREATER_THAN', fz, .34); g = [t.M('MULTIPLY', gx, gz), gx, gz][kind]; w = t.nd('ShaderNodeTexWhiteNoise', noise_dimensions='2D'); cb = t.nd('ShaderNodeCombineXYZ'); t.put(t.M('FLOOR', cx_), cb.inputs[0]); t.put(t.M('FLOOR', cz), cb.inputs[1]); m.node_tree.links.new(cb.outputs[0], w.inputs['Vector'])
    dk = tuple(v * .38 for v in col); m.node_tree.links.new(t.MX(t.M('MULTIPLY', g, .8), col, dk), b.inputs['Base Color'])
    if not DAY or WET:   # 零星、亮度不一、暖白冷白混著的窗；淡，數得到的那幾扇另外亮
        lit = t.M('MULTIPLY', t.M('MULTIPLY', gx, gz), t.M('GREATER_THAN', w.outputs[0], .80 if NIGHT else .92)); cc = t.nd('ShaderNodeSeparateColor'); m.node_tree.links.new(w.outputs[1], cc.inputs[0]); m.node_tree.links.new(t.MX(t.M('GREATER_THAN', cc.outputs[1], .72), (1, .62, .30), (.62, .78, 1)), b.inputs['Emission Color']); m.node_tree.links.new(t.M('MULTIPLY', lit, t.M('MULTIPLY', t.M('POWER', cc.outputs[2], 2), 1.5 if NIGHT else .55)), b.inputs['Emission Strength'])
    return m


def prism(x, y, rx, ry, z0, z1, vs, fs, n=22, tw=0, top=1.0, slant=0):   # 弧面高樓：橢圓柱，可以往上收、斜頂
    i = len(vs)
    for z, f in ((z0, 1), (z1, top)):
        for q in range(n): a = 2 * math.pi * q / n; vs.append((x + rx * f * math.cos(a), y + ry * f * math.sin(a), z + (slant * math.cos(a) if z == z1 else 0)))
    fs += [(i + q, i + (q + 1) % n, i + n + (q + 1) % n, i + n + q) for q in range(n)]; fs.append(tuple(i + n + q for q in range(n)))


def city(cx, wid, y=2200, n=70, k=1.0, z=-5):
    C = [(.30, .34, .40), (.44, .45, .46), (.40, .36, .32)] if DAY else [(.085, .10, .135), (.12, .12, .14), (.12, .10, .095)]; ms = [cmat('city%d' % q, q, C[q], k) for q in range(3)]
    for st in range(4):
        R = random.Random(11); V = [([], []) for _ in range(3)]; GR = [.34, .55, .78, 1][st]
        for i in range(n * 2):   # 沿岸的矮房子：一直都在，城市才不會東缺一塊西缺一塊
            u = R.random(); e = min(1, 7 * min(u, 1 - u) + .15); box(cx + wid * 1.08 * (u - .5), y - 230 * k + R.uniform(-40, 40), R.uniform(22, 60) * k, 24 * k, z, R.uniform(9, 30) * k * e, *V[(i % 5) // 2])
        for i in range(n):
            u = R.random(); x = cx + wid * (u - .5); env = math.exp(-((u - .42) / .22) ** 2) + .55 * math.exp(-((u - .8) / .1) ** 2); ht = (40 + R.random() ** 1.5 * 215 * env) * 1.15 * k; w_ = R.uniform(20, 38) * k; yy = y + R.uniform(-200, 160); order = R.random(); typ = R.random(); q = [R.random() for _ in range(26)]; vs, fs = V[int(q[24] * 2.99)]; sl = q[25]
            hh = max(26 * k, ht * min(1, max(0, GR * 1.35 - order * .35))); d = 30 * k; tp = hh
            if hh < 62 * k: box(x, yy, w_ * 1.2, d, z, hh, vs, fs); box(x + w_ * .2, yy, w_ * .25, d * .4, hh, hh + 5 * k, vs, fs)
            else:
                box(x, yy, w_ * 1.45, d * 1.2, z, (12 + 14 * sl) * k, vs, fs)   # 裙樓
                if typ < .30: prism(x, yy, w_ * .52, d * .55, z, hh, vs, fs, top=.86 + .1 * sl, slant=hh * .07 * (sl > .5)); 
                elif typ < .55: box(x, yy, w_, d, z, hh * .62, vs, fs); box(x, yy, w_ * .76, d * .8, hh * .62, hh * .85, vs, fs); box(x, yy, w_ * .48, d * .5, hh * .85, hh, vs, fs)
                elif typ < .72: box(x - w_ * .26, yy, w_ * .46, d, z, hh, vs, fs); box(x + w_ * .26, yy + 6, w_ * .44, d, z, hh * .84, vs, fs)
                elif typ < .86: box(x, yy, w_ * .82, d, z, hh * .9, vs, fs); prism(x, yy, w_ * .30, d * .3, hh * .9, hh * .97, vs, fs, top=.7); box(x, yy, 1.8 * k, 1.8 * k, hh * .97, hh * 1.2, vs, fs); tp = hh * 1.2
                else: j = len(vs); box(x, yy, w_ * .9, d, z, hh, vs, fs); vs[j + 5] = (vs[j + 5][0], vs[j + 5][1], hh * .86); vs[j + 6] = (vs[j + 6][0], vs[j + 6][1], hh * .86)
            if hh > 95 * k: TOPS[st].append((x, yy, tp + 2))
            for j in range(0, 24, 2):
                zz = (12 + q[j] * 200) * k
                if zz < hh * .66: WINS[st].append((q[j + 1] * 7 % 1, x + (q[j + 1] - .5) * w_ * .62, yy - d / 2 - 1, zz))
        WINS[st].sort()
        for q in range(3): o = mesh('city%d%d' % (st, q), *V[q], ms[q]); CITY[st].append(o); o.hide_render = st != 0


def citystage(k):
    for i in range(4):
        for o in CITY[i]: o.hide_render = i != k


BOATS = []


def boat(x, y, s=1, hd=0):
    sail = bpy.data.materials.get('sail') or mat('sail', (.8, .76, .7), .8); hull = bpy.data.materials.get('hull') or mat('hull', (.75, .72, .68), .3); wood = bpy.data.materials.get('wood') or mat('wood', (.2, .14, .1), .6)
    obs = [mesh('b', [(a * s, b * s, c * s) for a, b, c in [(-2.6, 0, .35), (-2.2, -.7, .55), (0, -.9, .6), (2.9, 0, .85), (0, .9, .6), (-2.2, .7, .55), (-2.0, 0, -.3), (1.8, 0, -.3)]], [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6), (0, 5, 4, 3, 2, 1)], hull)]
    for p in ([(.1, 0, 1.2), (.1, .12, 8.2), (-1.2, .35, 4), (-2.3, .3, 1.3)], [(.35, 0, 7), (2.8, 0, 1.0), (.5, .25, 1.3)]): obs.append(mesh('s', [(a * s, b * s, c * s) for a, b, c in p], [tuple(range(len(p)))], sail))
    bpy.ops.mesh.primitive_cylinder_add(radius=.05 * s, depth=8.2 * s, location=(.2 * s, 0, 4.5 * s)); obs.append(bpy.context.object); obs[-1].data.materials.append(wood); bpy.context.view_layer.update()
    if not DAY:   # 桅燈
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=.13 * s, location=(.2 * s, 0, 8.7 * s)); o = bpy.context.object; l = bpy.data.materials.get('lamp') or mat('lamp', (0, 0, 0)); b = l.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .72, .4, 1); b.inputs['Emission Strength'].default_value = 25; o.data.materials.append(l); obs.append(o); bpy.context.view_layer.update()
    T = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(hd), 4, 'Z') @ Matrix.Rotation(math.radians(4), 4, 'X')
    for o in obs: o.matrix_world = T @ o.matrix_world; o.hide_render = True
    BOATS.append((obs, (x, y, s)))


def fog(d=FOGD, top=44):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2300, top / 2 - 2)); o = bpy.context.object; o.name = 'fog'; o.scale = (9000, 4640, top); m = bpy.data.materials.new('fog'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeOutputMaterial'); v = t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Density'].default_value = d; v.inputs['Anisotropy'].default_value = .6 if not DAY else .2; v.inputs[0].default_value = (1, .92, .86, 1) if not NIGHT else (.75, .8, 1, 1); t.links.new(v.outputs[0], a.inputs['Volume']); o.data.materials.append(m)


def hills(x0, x1, y, h, seed, col, dep=900, fr=.0016, mask=(0, 0, 0), prof=None):   # prof(u)：山的輪廓（0～1），觀音山用
    m = mat('hill%s' % seed, col, .9, mask); t = NT(m.node_tree); b = m.node_tree.nodes['Principled BSDF']; n1 = t.noise(t.pos(), .02, 10, .65); m.node_tree.links.new(t.MX(t.rng(n1, .35, .65), tuple(v * .55 for v in col), tuple(min(1, v * 1.25) for v in col)), b.inputs['Base Color'])
    out = m.node_tree.nodes['Material Output']; em = t.nd('ShaderNodeEmission'); em.inputs[1].default_value = {'day': 1, 'dusk': 1 / (1 + max(0, y - 1500) / 2200), 'night': 1 / (1 + max(0, y - 1500) / 1500)}[TOD] if WET else 1; em.inputs[0].default_value = (*({'day': (.46, .54, .60), 'dusk': (.30, .165, .13), 'night': (.075, .066, .095)} if WET else {'day': (.50, .68, .92), 'dusk': (.62, .34, .27), 'night': (.13, .10, .25)})[TOD], 1); mx = t.nd('ShaderNodeMixShader'); mx.inputs[0].default_value = 1 - math.exp(-((y + dep * .4) / {'day': 5200, 'dusk': 3800, 'night': 4200}[TOD]) ** 1.25); m.node_tree.links.new(b.outputs[0], mx.inputs[1]); m.node_tree.links.new(em.outputs[0], mx.inputs[2]); m.node_tree.links.new(mx.outputs[0], out.inputs[0])
    def f(x, yy):
        u = (x - x0) / (x1 - x0); v = (yy - y) / dep; e = max(0, min(1, u * 4, (1 - u) * 4)); e = e * e * (3 - 2 * e); p = Vector((x * fr + seed, yy * fr, seed)); w = p + Vector((noise.noise(p * 1.7), noise.noise(p * 1.7 + Vector((5, 1, 2))), 0)) * .35
        r = noise.ridged_multi_fractal(w, .95, 2.1, 9, 1.0, 2.0) / 2.4; big = .5 + .5 * noise.noise(p * .55 + Vector((3, 0, 0))); v = min(1, max(0, v))
        if prof: return h * prof(u) * math.sin(math.pi * v ** .8) ** .9 * (.80 + .34 * r) - 6
        return h * e * (math.sin(math.pi * v ** .8) ** .9) * (.12 + 1.0 * r * (.3 + big)) - 6
    land(f, x0, x1, y, y + dep, 520, 130, m, 'hill')


CAMS = {}


def camera(loc, lens, pitch, yaw=0):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; c.clip_end = 20000; c.sensor_width = 36; c.sensor_fit = 'HORIZONTAL'; o.location = loc; c.lens = lens; o.rotation_euler = (math.radians(90 + pitch), 0, math.radians(-yaw))


# ── 主程式 ──
exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read())
for a in ('areas', 'areas_tpe', 'areas_ntp', 'areas_tyc'):   # 北北基桃各區
    if os.path.exists(os.path.join(HERE, a + '.py')): exec(open(os.path.join(HERE, a + '.py'), encoding='utf8').read())
world(); globals()['sc_' + SC](); bpy.context.view_layer.update(); SEVEN = ('city', 'sea', 'palms', 'hills', 'isles', 'drive', 'road')
if SC not in SEVEN: [bpy.data.objects.remove(o) for obs, _ in BOATS for o in obs]; BOATS.clear()   # 各區的圖只用在三格，那裡不停船
if FEST: exec(open(os.path.join(HERE, 'fest.py'), encoding='utf8').read()); bpy.context.view_layer.update()


FWX = {'m': [-.62, .04, .56], 'd': [-.66, -.08, .52], 'w': [-.66, .04, .62]}   # 三個煙火位置：畫面左右、離鏡頭 1,350，高度見下


def fwlight(i):   # 只留第 i 個煙火的光：天空、燈、窗全關，水面的倒影與樓面被照亮的那一層單獨出圖
    S.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    for o in list(bpy.data.objects):
        if o.type == 'LIGHT' or o.name.startswith('fog') or (o.data and getattr(o.data, 'materials', None) and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'moon'): o.hide_render = True
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
        if b:
            for l in list(b.inputs['Emission Strength'].links): m.node_tree.links.remove(l)
            b.inputs['Emission Strength'].default_value = 0
    D_ = 1350; x = FWX[FMT][i] * D_ * pick(.58, .74, .82); z = pick((560, 700, 500), (370, 440, 345), (150, 182, 146))[i]; R_ = pick(165, 120, 60); g = random.Random(5 + i); vs, fs = [], []
    for q in range(420):   # 一團火花：跟網站上會動的那朵一樣大
        d = Vector((g.gauss(0, 1), g.gauss(0, 1), g.gauss(0, 1))).normalized() * R_ * (.55 + .45 * g.random() ** .5); k = len(vs); r = R_ * .022; c = Vector((x, D_, z)) + d
        vs += [tuple(c + Vector(v) * r) for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]; fs += [tuple(k + e for e in f) for f in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
    m = mat('fw', (0, 0, 0)); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = 22; o = mesh('fw', vs, fs, m); o.visible_camera = False
    l = bpy.data.lights.new('fwl', 'POINT'); l.energy = 1.5e7 * (R_ / 85) ** 2; l.shadow_soft_size = R_; o = bpy.data.objects.new('fwl', l); S.collection.objects.link(o); o.location = (x, D_, z); o.visible_glossy = False; o.visible_camera = False
    bpy.context.view_layer.update(); return [*proj((x, D_, z))[:2], abs(proj((x + R_, D_, z))[0] - proj((x, D_, z))[0])]


def shot(name, border=None):
    if E('RESUME') and os.path.exists(os.path.join(OUT, name + '.png')): return   # 中斷過：算好的不重算
    S.render.use_border = bool(border); S.render.use_crop_to_border = False
    if border: S.render.border_min_x, S.render.border_max_x, S.render.border_min_y, S.render.border_max_y = border[0], border[2], 1 - border[3], 1 - border[1]
    S.render.filepath = os.path.join(OUT, name + '.png'); t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', SC, TOD, FMT, name, round(time.time() - t, 1), flush=True)


def proj(p):
    v = world_to_camera_view(S, S.camera, Vector(p)); return v.x, 1 - v.y, v.z


if ONLY == 'deco': exec(open(os.path.join(HERE, 'deco.py'), encoding='utf8').read()); sys.exit()   # 白天、黃昏的跨年裝飾：只算裝飾，去背
if ONLY == 'fg':   # 前景（樹、欄杆、路燈、沙灘、馬路、草坡）剪影＋車道、路燈、看板的位置：只跟構圖有關，三個時段共用
    S.view_settings.view_transform = 'Raw'; S.view_settings.look = 'None'; S.view_settings.exposure = 0; S.cycles.samples = 12; S.cycles.use_denoising = False
    if 'fog' in bpy.data.objects: bpy.data.objects['fog'].hide_render = True
    print('MATS', [m.name for m in bpy.data.materials])
    for m in bpy.data.materials:
        far = any(m.name.startswith(k) for k in ('water', 'foam', 'city', 'hill', 'moon', 'hull', 'sail', 'lamp', 'glass', 'Dots')) and m.name != 'lampglow' or SC in SEVEN and m.name in MASK and MASK[m.name][2] > .5   # 北北基桃各區：房子、橋、陽傘都算前景，船和鳥從後面經過
        t = m.node_tree; e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1) if far else (1, 1, 1, 1); [t.links.remove(k) for n in t.nodes if n.type == 'OUTPUT_MATERIAL' for k in list(n.inputs['Volume'].links)]; t.links.new(e.outputs[0], [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0].inputs[0])
    S.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    for o in bpy.data.objects:
        if o.type == 'LIGHT' or (o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith('steam')): o.hide_render = True   # 熱氣不算前景
    shot('fg'); g = {'lamps': [], 'lanes': {}}
    q = lambda *p: [round(v, 5) for v in proj(p)]
    for o in bpy.data.objects:
        if o.name.startswith('head'): v = [o.matrix_world @ c.co for c in o.data.vertices]; g['lamps'].append(q(*[sum(c[i] for c in v) / len(v) for i in range(3)]))
    if SC == 'road':   # 遠的車道往左、近的往右；[左緣的 x、右緣的 x、輪子的 y、一公尺佔寬度多少]
        for k, y in (('far', 3.9), ('near', .2)): a, b = q(-1, y, 0), q(1, y, 0); g['lanes'][k] = [(a[1] + b[1]) / 2, (b[0] - a[0]) / 2]
    if SC == 'drive':   # 順著車道的軌跡：[x, y, 一公尺佔寬度多少]
        cv = lambda y: .0022 * max(0, y - 14) ** 1.75
        for k, dx in (('go', 1.85), ('come', -1.85)):
            g['lanes'][k] = []
            for i in range(25): y = -3.5 + 115 * (i / 24) ** 1.7; a, b = q(cv(y) + dx - .5, y, 0), q(cv(y) + dx + .5, y, 0); g['lanes'][k].append([round((a[0] + b[0]) / 2, 5), round((a[1] + b[1]) / 2, 5), round(b[0] - a[0], 5)])
    if SC in ('road', 'drive'):   # 我的照片看板（objects.py board：2.4 × 4.5 公尺）大道立在對面人行道（車從前面開過，只會擋到腳、不擋照片），公路立在右邊人行道
        cx, y, k = ({'m': 2.5, 'd': 4.9, 'w': 4.6}[FMT], 6.7, {'m': 1.25, 'd': 1.2, 'w': .84}[FMT]) if SC == 'road' else ({'m': 4.6, 'd': 5.0, 'w': 5.7}[FMT], {'m': 4, 'd': 1.5, 'w': 7.3}[FMT], {'m': .9, 'd': .78, 'w': .8}[FMT]); a, b = q(cx - 1.2 * k, y, .1), q(cx + 1.2 * k, y, .1 + 4.5 * k); g['board'] = [a[0], b[1], b[0], a[1]]
    json.dump(g, open(os.path.join(OUT, 'geom.json'), 'w')); sys.exit()
if ONLY == 'fw':   # 跨年：三個煙火位置各一張「只有煙火的光」＋位置
    citystage(int(E('ST', '2'))); S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.view_settings.exposure = 0; pos_ = []
    for i in range(3):
        for o in [o for o in bpy.data.objects if o.name.startswith('fw')]: bpy.data.objects.remove(o)
        pos_.append(fwlight(i)); shot('fw%d' % i)
    json.dump(pos_, open(os.path.join(OUT, 'fw.json'), 'w')); sys.exit()
if ONLY == 'base' and E('ST'): citystage(int(E('ST')))
if E('PATCH'):   # 只重算路燈那幾條（燈臂、燈頭、地上的影子），其他照原本的圖；晚上燈光照得遠，整張重算：patch.py 再貼回去
    bs = sorted([p[0] - .055 if SC == 'drive' else p[0] - k, p[0] + .10 if SC == 'drive' else p[0] + k] for p, k in ((proj(o.matrix_world @ Vector((sum(c.co.x for c in o.data.vertices) / len(o.data.vertices), 0, 0))), {'m': .20, 'd': .17, 'w': .11}[FMT]) for o in bpy.data.objects if o.name.startswith('head')) if -.05 < p[0] < 1.05)
    b = [0, 0, 1, 1] if NIGHT else [max(0, min(v[0] for v in bs)), 0, min(1, max(v[1] for v in bs)), 1]; info = json.load(open(E('PATCH'))); json.dump(b, open(os.path.join(OUT, 'patch.json'), 'w')); shot('base', b); S.cycles.samples = max(12, SPP * 2 // 3); c = info['city']; c = [max(b[0], c[0]), c[1], min(b[2], c[2]), c[3]]
    if c[0] < c[2]:
        for st in (1, 2, 3): citystage(st); shot('city%d' % st, c)
    sys.exit()
MSK = ONLY == 'mask'   # 只算遮罩（颱風版的椰子樹彎了，樹葉的遮罩要另外一張）
cr = E('CROP')
if not MSK: shot('base', [float(v) for v in cr.split(',')] if cr else None)
if ONLY != 'base':
    S.cycles.samples = max(12, SPP * 2 // 3)
    info = {'w': W, 'h': H, 'boats': [], 'city': None, 'win': [], 'bcn': [], 'hor': proj((0, 9000, 0))[1]}
    for obs, (x, y, s) in BOATS:   # 船：帆頂到倒影
        a = [proj(o.matrix_world @ Vector(c)) for o in obs for c in o.bound_box]; x0, x1 = min(p[0] for p in a), max(p[0] for p in a); y0, y1 = min(p[1] for p in a), max(p[1] for p in a); info['boats'].append([x0 - .006, y0 - .01, x1 + .006, min(1, y1 + (y1 - y0) * .95)])
    if CITY[3] and not MSK:
        a = [proj(o.matrix_world @ Vector(c)) for o in CITY[3] for c in o.bound_box]; hz = proj((0, 9000, 0))[1]; info['hor'] = hz
        info['city'] = [max(0, min(p[0] for p in a) - .01), max(0, min(p[1] for p in a) - .02), min(1, max(p[0] for p in a) + .01), min(1, hz + (hz - min(p[1] for p in a)) * 1.1 + .02)]
        for st in range(4):
            info['win'].append([[round(v, 5) for v in proj(w[1:])[:2]] for w in WINS[st][:260]]); info['bcn'].append([[round(v, 5) for v in proj(t)[:2]] for t in TOPS[st]])
        for st in (1, 2, 3):
            citystage(st)
            shot('city%d' % st, info['city'])
        citystage(0)
    p = proj(SD * 9000); info['sun'] = [p[0], p[1]] if p[2] > 0 else None
    if BOATS and not MSK:
        for obs, _ in BOATS:
            for o in obs: o.hide_render = False
        b = info['boats']; shot('boats', [max(0, min(v[0] for v in b)), max(0, min(v[1] for v in b)), min(1, max(v[2] for v in b)), min(1, max(v[3] for v in b))])
    # 遮罩：每種材質換成單色發光，霧拿掉
    S.view_settings.view_transform = 'Raw'; S.view_settings.look = 'None'; S.view_settings.exposure = 0; S.cycles.samples = 8; S.cycles.use_denoising = False
    for o in bpy.data.objects:
        if o.name == 'fog' or (o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith('steam')): o.hide_render = True
    for m in bpy.data.materials:
        if m.name not in MASK: continue
        t = m.node_tree; out = t.nodes['Material Output']; e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*MASK[m.name], 1)
        if WET and not MSK and m.name in WETK: e.inputs[0].default_value = (1, 1, 1, 1); t.links.new(WETK[m.name], e.inputs[1])
        elif WET and not MSK: e.inputs[0].default_value = (0, 0, 0, 1)
        if m.name.startswith('foam'): tr = t.nodes.new('ShaderNodeBsdfTransparent'); t.links.new(tr.outputs[0], out.inputs[0])
        else: t.links.new(e.outputs[0], out.inputs[0])
    S.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.hide_render = True
    if WET and not MSK: shot('wet'); json.dump(info, open(os.path.join(OUT, 'info.json'), 'w')); sys.exit()   # 下雨版的水、樹、天空遮罩跟晴天同一張；這裡只多一張哪裡有積水
    if not MSK: shot('maskb')
    for obs, _ in BOATS:
        for o in obs: o.hide_render = True
    citystage(3)
    shot('mask'); json.dump(info, open(os.path.join(OUT, 'info.json'), 'w'))
